<script setup lang="ts">
import type { AdminBusinessItem, AdminEmployeeItem, AdminPaginated } from '~/types/admin'
import type { EmployeeStatus } from '~/types/employee'
import type { AdminColumn } from '~/components/admin/AdminDataTable.vue'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'مدیریت پرسنل | پنل مدیریت' })

const services = useServices()
const router = useRouter()
const toast = useAppToast()
const { state, setPage, setPerPage, applyFilter, resetFilters } = useAdminTableQuery({
  businessId: '',
  status: '',
  linked: ''
})

const data = ref<AdminPaginated<AdminEmployeeItem> | null>(null)
const businesses = ref<AdminBusinessItem[]>([])
const loading = ref(true)

const createOpen = ref(false)
const creating = ref(false)
const createForm = reactive({
  businessId: '',
  firstName: '',
  lastName: '',
  title: '',
  phone: ''
})

const columns: AdminColumn[] = [
  { key: 'displayName', label: 'نام پرسنل' },
  { key: 'businessName', label: 'کسب‌وکار' },
  { key: 'title', label: 'عنوان / سمت' },
  { key: 'linked', label: 'اتصال حساب' },
  { key: 'status', label: 'وضعیت' },
  { key: 'actions', label: 'عملیات', align: 'end' }
]

async function fetchAll() {
  loading.value = true
  try {
    const [res, biz] = await Promise.all([
      services.admin.listEmployees({
        page: state.page,
        perPage: state.perPage,
        q: state.q || undefined,
        businessId: state.businessId || undefined,
        status: (state.status || undefined) as EmployeeStatus | undefined,
        linked: state.linked === 'true' ? true : state.linked === 'false' ? false : undefined
      }),
      businesses.value.length ? Promise.resolve(null) : services.admin.listBusinesses({ perPage: 100 })
    ])
    data.value = res
    if (biz) {
      businesses.value = biz.items
      if (!createForm.businessId && biz.items[0]) createForm.businessId = biz.items[0].id
    }
  } finally {
    loading.value = false
  }
}

async function createEmployee() {
  creating.value = true
  try {
    const created = await services.admin.createEmployee({
      businessId: createForm.businessId,
      firstName: createForm.firstName,
      lastName: createForm.lastName,
      title: createForm.title || null,
      phone: createForm.phone || null
    })
    toast.success('پرسنل اضافه شد.')
    createOpen.value = false
    await router.push(`/admin/employees/${created.id}`)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در ایجاد پرسنل')
  } finally {
    creating.value = false
  }
}

watch(
  () => [state.page, state.perPage, state.q, state.businessId, state.status, state.linked],
  () => {
    void fetchAll()
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold">مدیریت پرسنل</h1>
        <p class="mt-0.5 text-xs text-slate-500">پرسنل همه کسب‌وکارها، وضعیت اتصال حساب و اختصاص سرویس</p>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white"
        @click="createOpen = true"
      >
        <Icon name="i-lucide-plus" class="size-4" />
        <span>افزودن پرسنل</span>
      </button>
    </div>

    <AdminFilterBar
      v-model="state.q"
      placeholder="جستجو با نام، عنوان یا تلفن..."
      :has-active-filters="Boolean(state.businessId || state.status || state.linked)"
      @submit="applyFilter"
      @reset="resetFilters"
    >
      <select
        v-model="state.businessId"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه کسب‌وکارها</option>
        <option v-for="b in businesses" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>

      <select
        v-model="state.status"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه وضعیت‌ها</option>
        <option value="active">فعال</option>
        <option value="inactive">غیرفعال</option>
      </select>

      <select
        v-model="state.linked"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">اتصال حساب (همه)</option>
        <option value="true">متصل به کاربر</option>
        <option value="false">بدون حساب متصل</option>
      </select>
    </AdminFilterBar>

    <AdminDataTable
      :columns="columns"
      :rows="data?.items ?? []"
      :meta="data?.meta"
      :loading="loading"
      @update:page="setPage"
      @update:per-page="setPerPage"
      @row-click="(row) => router.push(`/admin/employees/${row.id}`)"
    >
      <template #cell-linked="{ row }">
        <span
          :class="[
            'rounded-full px-2 py-0.5 text-xs font-medium',
            row.userId
              ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300'
              : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
          ]"
        >
          {{ row.userId ? 'متصل' : 'بدون حساب' }}
        </span>
      </template>
      <template #cell-status="{ value }">
        <span
          :class="[
            'rounded-full px-2.5 py-0.5 text-xs font-medium',
            value === 'active'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
          ]"
        >
          {{ value === 'active' ? 'فعال' : 'غیرفعال' }}
        </span>
      </template>
      <template #cell-actions="{ row }">
        <NuxtLink
          :to="`/admin/employees/${row.id}`"
          class="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
          @click.stop
        >
          مدیریت
        </NuxtLink>
      </template>
    </AdminDataTable>

    <Teleport to="body">
      <div v-if="createOpen" dir="rtl" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
        <form
          class="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          @submit.prevent="createEmployee"
        >
          <h3 class="text-base font-bold">افزودن پرسنل جدید</h3>
          <div>
            <label class="mb-1 block text-xs">کسب‌وکار</label>
            <select v-model="createForm.businessId" required class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option v-for="b in businesses" :key="b.id" :value="b.id">{{ b.name }}</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="mb-1 block text-xs">نام</label>
              <input v-model="createForm.firstName" required type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
            </div>
            <div>
              <label class="mb-1 block text-xs">نام خانوادگی</label>
              <input v-model="createForm.lastName" required type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
            </div>
          </div>
          <div>
            <label class="mb-1 block text-xs">عنوان شغلی</label>
            <input v-model="createForm.title" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div>
            <label class="mb-1 block text-xs">تلفن</label>
            <input v-model="createForm.phone" type="text" dir="ltr" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="rounded-xl border border-slate-200 px-4 py-2 text-xs" @click="createOpen = false">انصراف</button>
            <button type="submit" :disabled="creating" class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              {{ creating ? 'در حال ثبت...' : 'ایجاد' }}
            </button>
          </div>
        </form>
      </div>
    </Teleport>
  </div>
</template>
