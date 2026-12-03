<script setup lang="ts">
import type { AdminCategoryItem, AdminPaginated, AdminProfessionItem } from '~/types/admin'
import type { AdminColumn } from '~/components/admin/AdminDataTable.vue'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'حرفه‌ها | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()
const { state, setPage, setPerPage, applyFilter, resetFilters } = useAdminTableQuery({ isActive: '' })

const data = ref<AdminPaginated<AdminProfessionItem> | null>(null)
const categories = ref<AdminCategoryItem[]>([])
const loading = ref(true)

const modal = reactive({
  open: false,
  editId: '',
  name: '',
  slug: '',
  description: '',
  isActive: true,
  sortOrder: 0,
  categoryIds: [] as string[],
  saving: false
})

const deleteTarget = ref<AdminProfessionItem | null>(null)
const deleteOpen = ref(false)
const deleting = ref(false)

const columns: AdminColumn[] = [
  { key: 'name', label: 'عنوان حرفه' },
  { key: 'slug', label: 'اسلاگ' },
  { key: 'categoryNames', label: 'دسته‌بندی‌های مرتبط' },
  { key: 'isActive', label: 'وضعیت' },
  { key: 'actions', label: 'عملیات', align: 'end' }
]

async function fetchAll() {
  loading.value = true
  try {
    const [res, cats] = await Promise.all([
      services.admin.listProfessions({
        page: state.page,
        perPage: state.perPage,
        q: state.q || undefined,
        isActive: state.isActive === 'true' ? true : state.isActive === 'false' ? false : undefined
      }),
      categories.value.length ? Promise.resolve(null) : services.admin.listCategories({ perPage: 100 })
    ])
    data.value = res
    if (cats) categories.value = cats.items
  } finally {
    loading.value = false
  }
}

function openCreate() {
  Object.assign(modal, {
    open: true,
    editId: '',
    name: '',
    slug: '',
    description: '',
    isActive: true,
    sortOrder: (data.value?.meta.total ?? 0) + 1,
    categoryIds: [],
    saving: false
  })
}

function openEdit(p: AdminProfessionItem) {
  Object.assign(modal, {
    open: true,
    editId: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    isActive: p.isActive,
    sortOrder: p.sortOrder,
    categoryIds: [...p.categoryIds],
    saving: false
  })
}

async function saveProfession() {
  modal.saving = true
  try {
    const payload = {
      name: modal.name,
      slug: modal.slug,
      description: modal.description,
      isActive: modal.isActive,
      sortOrder: Number(modal.sortOrder),
      categoryIds: modal.categoryIds
    }
    if (modal.editId) {
      await services.admin.updateProfession(modal.editId, payload)
      toast.success('حرفه ویرایش شد.')
    } else {
      await services.admin.createProfession(payload)
      toast.success('حرفه ایجاد شد.')
    }
    modal.open = false
    await fetchAll()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در ذخیره حرفه')
  } finally {
    modal.saving = false
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await services.admin.deleteProfession(deleteTarget.value.id)
    toast.success('حرفه حذف شد.')
    deleteOpen.value = false
    await fetchAll()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در حذف')
  } finally {
    deleting.value = false
  }
}

watch(
  () => [state.page, state.perPage, state.q, state.isActive],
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
        <h1 class="text-xl font-bold">مدیریت حرفه‌ها</h1>
        <p class="mt-0.5 text-xs text-slate-500">تعریف تخصص‌ها و اتصال آن‌ها به دسته‌بندی‌ها</p>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white"
        @click="openCreate"
      >
        <Icon name="i-lucide-plus" class="size-4" />
        <span>حرفه جدید</span>
      </button>
    </div>

    <AdminFilterBar
      v-model="state.q"
      placeholder="جستجوی حرفه..."
      :has-active-filters="Boolean(state.isActive)"
      @submit="applyFilter"
      @reset="resetFilters"
    >
      <select
        v-model="state.isActive"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه وضعیت‌ها</option>
        <option value="true">فعال</option>
        <option value="false">غیرفعال</option>
      </select>
    </AdminFilterBar>

    <AdminDataTable
      :columns="columns"
      :rows="data?.items ?? []"
      :meta="data?.meta"
      :loading="loading"
      @update:page="setPage"
      @update:per-page="setPerPage"
    >
      <template #cell-categoryNames="{ row }">
        <span class="text-xs text-slate-500">{{ row.categoryNames?.join('، ') || '—' }}</span>
      </template>
      <template #cell-isActive="{ value }">
        <span
          :class="[
            'rounded-full px-2.5 py-0.5 text-xs font-medium',
            value ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
          ]"
        >
          {{ value ? 'فعال' : 'غیرفعال' }}
        </span>
      </template>
      <template #cell-actions="{ row }">
        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="rounded-lg border border-slate-200 px-2.5 py-1 text-xs dark:border-slate-700"
            @click.stop="openEdit(row as AdminProfessionItem)"
          >
            ویرایش
          </button>
          <button
            type="button"
            class="rounded-lg border border-rose-200 px-2.5 py-1 text-xs text-rose-600 dark:border-rose-900"
            @click.stop="deleteTarget = row as AdminProfessionItem; deleteOpen = true"
          >
            حذف
          </button>
        </div>
      </template>
    </AdminDataTable>

    <Teleport to="body">
      <div v-if="modal.open" dir="rtl" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
        <form
          class="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          @submit.prevent="saveProfession"
        >
          <h3 class="text-base font-bold">{{ modal.editId ? 'ویرایش حرفه' : 'حرفه جدید' }}</h3>
          <div>
            <label class="mb-1 block text-xs">عنوان</label>
            <input v-model="modal.name" required type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div>
            <label class="mb-1 block text-xs">اسلاگ یکتا</label>
            <input v-model="modal.slug" required type="text" dir="ltr" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div>
            <label class="mb-1 block text-xs">دسته‌بندی‌های مرتبط</label>
            <div class="grid max-h-36 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-700">
              <label v-for="c in categories" :key="c.id" class="flex items-center gap-1.5 text-xs">
                <input v-model="modal.categoryIds" type="checkbox" :value="c.id" >
                <span>{{ c.name }}</span>
              </label>
            </div>
          </div>
          <label class="flex items-center gap-2 text-xs">
            <input v-model="modal.isActive" type="checkbox" >
            <span>فعال</span>
          </label>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="rounded-xl border border-slate-200 px-4 py-2 text-xs" @click="modal.open = false">انصراف</button>
            <button type="submit" :disabled="modal.saving" class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              {{ modal.saving ? 'در حال ذخیره...' : 'ذخیره' }}
            </button>
          </div>
        </form>
      </div>
    </Teleport>

    <AdminConfirmModal
      v-model:open="deleteOpen"
      title="حذف حرفه"
      :description="`آیا از حذف حرفهٔ «${deleteTarget?.name ?? ''}» مطمئن هستید؟`"
      tone="danger"
      confirm-label="حذف"
      :loading="deleting"
      @confirm="confirmDelete"
    />
  </div>
</template>
