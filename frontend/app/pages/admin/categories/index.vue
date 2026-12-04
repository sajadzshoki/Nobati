<script setup lang="ts">
import type { AdminCategoryItem, AdminPaginated } from '~/types/admin'
import type { AdminColumn } from '~/components/admin/AdminDataTable.vue'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'دسته‌بندی‌ها | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()
const { state, setPage, setPerPage, applyFilter, resetFilters } = useAdminTableQuery({ isActive: '' })

const data = ref<AdminPaginated<AdminCategoryItem> | null>(null)
const loading = ref(true)

const modal = reactive({
  open: false,
  editId: '' as string,
  name: '',
  slug: '',
  icon: 'i-lucide-sparkles',
  sortOrder: 0,
  parentId: '',
  isActive: true,
  saving: false
})

const deleteTarget = ref<AdminCategoryItem | null>(null)
const deleteOpen = ref(false)
const deleting = ref(false)

const columns: AdminColumn[] = [
  { key: 'sortOrder', label: 'ترتیب' },
  { key: 'name', label: 'نام دسته‌بندی' },
  { key: 'slug', label: 'اسلاگ' },
  { key: 'parentName', label: 'والد' },
  { key: 'businessCount', label: 'تعداد کسب‌وکار' },
  { key: 'isActive', label: 'وضعیت' },
  { key: 'actions', label: 'عملیات', align: 'end' }
]

async function fetchCategories() {
  loading.value = true
  try {
    data.value = await services.admin.listCategories({
      page: state.page,
      perPage: state.perPage,
      q: state.q || undefined,
      isActive: state.isActive === 'true' ? true : state.isActive === 'false' ? false : undefined
    })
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
    icon: 'i-lucide-sparkles',
    sortOrder: (data.value?.meta.total ?? 0) + 1,
    parentId: '',
    isActive: true,
    saving: false
  })
}

function openEdit(cat: AdminCategoryItem) {
  Object.assign(modal, {
    open: true,
    editId: cat.id,
    name: cat.name,
    slug: cat.slug,
    icon: cat.icon,
    sortOrder: cat.sortOrder,
    parentId: cat.parentId ?? '',
    isActive: cat.isActive,
    saving: false
  })
}

async function saveCategory() {
  modal.saving = true
  try {
    const payload = {
      name: modal.name,
      slug: modal.slug,
      icon: modal.icon,
      sortOrder: Number(modal.sortOrder),
      parentId: modal.parentId || null,
      isActive: modal.isActive
    }
    if (modal.editId) {
      await services.admin.updateCategory(modal.editId, payload)
      toast.success('دسته‌بندی ویرایش شد.')
    } else {
      await services.admin.createCategory(payload)
      toast.success('دسته‌بندی ایجاد شد.')
    }
    modal.open = false
    await fetchCategories()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در ذخیره دسته‌بندی')
  } finally {
    modal.saving = false
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await services.admin.deleteCategory(deleteTarget.value.id)
    toast.success('دسته‌بندی حذف شد.')
    deleteOpen.value = false
    await fetchCategories()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'امکان حذف نیست.')
  } finally {
    deleting.value = false
  }
}

watch(
  () => [state.page, state.perPage, state.q, state.isActive],
  () => {
    void fetchCategories()
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold">مدیریت دسته‌بندی‌ها</h1>
        <p class="mt-0.5 text-xs text-slate-500">ایجاد، ویرایش سلسله‌مراتبی، ترتیب نمایش و حذف ایمن</p>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white"
        @click="openCreate"
      >
        <Icon name="i-lucide-plus" class="size-4" />
        <span>دسته‌بندی جدید</span>
      </button>
    </div>

    <AdminFilterBar
      v-model="state.q"
      placeholder="جستجوی دسته‌بندی..."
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
      <template #cell-sortOrder="{ value }">
        <span class="font-mono text-xs">{{ toFaDigits(value) }}</span>
      </template>
      <template #cell-businessCount="{ value }">
        <span class="text-xs">{{ toFaDigits(value) }}</span>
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
            @click.stop="openEdit(row as AdminCategoryItem)"
          >
            ویرایش
          </button>
          <button
            type="button"
            class="rounded-lg border border-rose-200 px-2.5 py-1 text-xs text-rose-600 dark:border-rose-900"
            @click.stop="deleteTarget = row as AdminCategoryItem; deleteOpen = true"
          >
            حذف
          </button>
        </div>
      </template>
    </AdminDataTable>

    <!-- Create / Edit Modal -->
    <Teleport to="body">
      <div v-if="modal.open" dir="rtl" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
        <form
          class="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          @submit.prevent="saveCategory"
        >
          <h3 class="text-base font-bold">{{ modal.editId ? 'ویرایش دسته‌بندی' : 'دسته‌بندی جدید' }}</h3>
          <div>
            <label class="mb-1 block text-xs">نام</label>
            <input v-model="modal.name" required type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div>
            <label class="mb-1 block text-xs">اسلاگ یکتا (لاتین)</label>
            <input v-model="modal.slug" required type="text" dir="ltr" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="mb-1 block text-xs">آیکون</label>
              <input v-model="modal.icon" type="text" dir="ltr" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
            </div>
            <div>
              <label class="mb-1 block text-xs">ترتیب</label>
              <input v-model.number="modal.sortOrder" type="number" min="0" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
            </div>
          </div>
          <div>
            <label class="mb-1 block text-xs">دسته‌بندی والد (اختیاری)</label>
            <select v-model="modal.parentId" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option value="">بدون والد (ریشه)</option>
              <option
                v-for="c in (data?.items ?? []).filter((x) => x.id !== modal.editId)"
                :key="c.id"
                :value="c.id"
              >
                {{ c.name }}
              </option>
            </select>
          </div>
          <label class="flex items-center gap-2 text-xs">
            <input v-model="modal.isActive" type="checkbox" >
            <span>فعال در کشف کسب‌وکارها</span>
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
      title="حذف دسته‌بندی"
      :description="`آیا از حذف دسته‌بندی «${deleteTarget?.name ?? ''}» مطمئن هستید؟ در صورت اتصال کسب‌وکار یا زیرمجموعه، حذف مسدود می‌شود.`"
      tone="danger"
      confirm-label="حذف"
      :loading="deleting"
      @confirm="confirmDelete"
    />
  </div>
</template>
