<script setup lang="ts">
import type { AdminBusinessItem, AdminCategoryItem, AdminPaginated } from '~/types/admin'
import type { BusinessStatus } from '~/types/business'
import type { AdminColumn } from '~/components/admin/AdminDataTable.vue'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'مدیریت کسب‌وکارها | پنل مدیریت' })

const services = useServices()
const router = useRouter()
const toast = useAppToast()
const { state, setPage, setPerPage, applyFilter, resetFilters } = useAdminTableQuery({
  status: '',
  categoryId: '',
  city: ''
})

const data = ref<AdminPaginated<AdminBusinessItem> | null>(null)
const categories = ref<AdminCategoryItem[]>([])
const loading = ref(true)

const createOpen = ref(false)
const creating = ref(false)
const createForm = reactive({
  ownerUserId: '',
  name: '',
  categoryId: '',
  city: 'تهران',
  district: '',
  phone: '',
  status: 'active' as BusinessStatus
})

const columns: AdminColumn[] = [
  { key: 'name', label: 'نام کسب‌وکار' },
  { key: 'categoryName', label: 'دسته‌بندی' },
  { key: 'city', label: 'شهر / محله' },
  { key: 'ownerName', label: 'مالک' },
  { key: 'status', label: 'وضعیت' },
  { key: 'actions', label: 'عملیات', align: 'end' }
]

const STATUS_MAP: Record<BusinessStatus, { label: string; cls: string }> = {
  active: { label: 'فعال', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' },
  pending_review: { label: 'در انتظار تایید', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
  suspended: { label: 'تعلیق‌شده', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' }
}

async function fetchAll() {
  loading.value = true
  try {
    const [res, cats] = await Promise.all([
      services.admin.listBusinesses({
        page: state.page,
        perPage: state.perPage,
        q: state.q || undefined,
        status: (state.status || undefined) as BusinessStatus | undefined,
        categoryId: state.categoryId || undefined,
        city: state.city || undefined
      }),
      categories.value.length ? Promise.resolve(null) : services.admin.listCategories({ perPage: 100 })
    ])
    data.value = res
    if (cats) {
      categories.value = cats.items
      if (!createForm.categoryId && cats.items[0]) createForm.categoryId = cats.items[0].id
    }
  } finally {
    loading.value = false
  }
}

async function createBusiness() {
  creating.value = true
  try {
    const created = await services.admin.createBusiness({
      ownerUserId: createForm.ownerUserId,
      name: createForm.name,
      categoryId: createForm.categoryId,
      city: createForm.city,
      district: createForm.district,
      phone: createForm.phone || null,
      status: createForm.status
    })
    toast.success('کسب‌وکار ایجاد شد.')
    createOpen.value = false
    await router.push(`/admin/businesses/${created.id}`)
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در ایجاد کسب‌وکار')
  } finally {
    creating.value = false
  }
}

watch(
  () => [state.page, state.perPage, state.q, state.status, state.categoryId, state.city],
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
        <h1 class="text-xl font-bold">مدیریت کسب‌وکارها</h1>
        <p class="mt-0.5 text-xs text-slate-500">بررسی درخواست‌ها، تایید، تعلیق و مدیریت کسب‌وکارها</p>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        @click="createOpen = true"
      >
        <Icon name="i-lucide-plus" class="size-4" />
        <span>ایجاد کسب‌وکار</span>
      </button>
    </div>

    <AdminFilterBar
      v-model="state.q"
      placeholder="جستجو با نام، شهر یا شناسه..."
      :has-active-filters="Boolean(state.status || state.categoryId || state.city)"
      @submit="applyFilter"
      @reset="resetFilters"
    >
      <select
        v-model="state.status"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه وضعیت‌ها</option>
        <option value="pending_review">در انتظار تایید</option>
        <option value="active">فعال</option>
        <option value="suspended">تعلیق‌شده</option>
      </select>

      <select
        v-model="state.categoryId"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه دسته‌ها</option>
        <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
    </AdminFilterBar>

    <AdminDataTable
      :columns="columns"
      :rows="data?.items ?? []"
      :meta="data?.meta"
      :loading="loading"
      @update:page="setPage"
      @update:per-page="setPerPage"
      @row-click="(row) => router.push(`/admin/businesses/${row.id}`)"
    >
      <template #cell-name="{ row }">
        <div class="font-semibold text-slate-900 dark:text-white">{{ row.name }}</div>
        <div class="text-xs text-slate-400">{{ row.slug }}</div>
      </template>
      <template #cell-city="{ row }">
        <span class="text-xs">{{ row.address?.city }} · {{ row.address?.district }}</span>
      </template>
      <template #cell-ownerName="{ row }">
        <div class="text-xs font-medium">{{ row.ownerName || '—' }}</div>
        <div class="font-mono text-[11px] text-slate-400" dir="ltr">{{ row.ownerPhone }}</div>
      </template>
      <template #cell-status="{ value }">
        <span :class="['rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS_MAP[value as BusinessStatus]?.cls]">
          {{ STATUS_MAP[value as BusinessStatus]?.label ?? value }}
        </span>
      </template>
      <template #cell-actions="{ row }">
        <NuxtLink
          :to="`/admin/businesses/${row.id}`"
          class="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
          @click.stop
        >
          مدیریت
        </NuxtLink>
      </template>
    </AdminDataTable>

    <!-- Create Business Modal -->
    <Teleport to="body">
      <div v-if="createOpen" dir="rtl" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
        <form
          class="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          @submit.prevent="createBusiness"
        >
          <h3 class="text-base font-bold">ایجاد کسب‌وکار جدید</h3>
          <div>
            <label class="mb-1 block text-xs">شناسه کاربر مالک (User ID)</label>
            <input v-model="createForm.ownerUserId" required type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div>
            <label class="mb-1 block text-xs">نام کسب‌وکار</label>
            <input v-model="createForm.name" required type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="mb-1 block text-xs">دسته‌بندی</label>
              <select v-model="createForm.categoryId" required class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>
            <div>
              <label class="mb-1 block text-xs">وضعیت اولیه</label>
              <select v-model="createForm.status" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="active">فعال</option>
                <option value="pending_review">در انتظار تایید</option>
              </select>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="mb-1 block text-xs">شهر</label>
              <input v-model="createForm.city" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
            </div>
            <div>
              <label class="mb-1 block text-xs">محله</label>
              <input v-model="createForm.district" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="rounded-xl border border-slate-200 px-4 py-2 text-xs" @click="createOpen = false">انصراف</button>
            <button type="submit" :disabled="creating" class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              {{ creating ? 'در حال ثبت...' : 'ثبت کسب‌وکار' }}
            </button>
          </div>
        </form>
      </div>
    </Teleport>
  </div>
</template>
