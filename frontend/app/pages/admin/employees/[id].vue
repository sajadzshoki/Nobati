<script setup lang="ts">
import type { AdminBusinessItem, AdminEmployeeDetail, AdminServiceItem } from '~/types/admin'
import type { EmployeeStatus } from '~/types/employee'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'جزئیات پرسنل | پنل مدیریت' })

const route = useRoute()
const services = useServices()
const toast = useAppToast()

const employeeId = computed(() => String(route.params.id))
const detail = ref<AdminEmployeeDetail | null>(null)
const businesses = ref<AdminBusinessItem[]>([])
const bizServices = ref<AdminServiceItem[]>([])
const selectedServiceIds = ref<string[]>([])
const loading = ref(true)
const saving = ref(false)
const savingServices = ref(false)

const form = reactive({
  businessId: '',
  firstName: '',
  lastName: '',
  title: '',
  phone: '',
  status: 'active' as EmployeeStatus
})

async function load() {
  loading.value = true
  try {
    const [d, biz] = await Promise.all([
      services.admin.getEmployee(employeeId.value),
      services.admin.listBusinesses({ perPage: 100 })
    ])
    detail.value = d
    businesses.value = biz.items
    form.businessId = d.businessId
    form.firstName = d.firstName
    form.lastName = d.lastName
    form.title = d.title ?? ''
    form.phone = d.phone ?? ''
    form.status = d.status
    selectedServiceIds.value = [...d.serviceIds]

    const svcs = await services.admin.listBusinessServices(d.businessId, { perPage: 100 })
    bizServices.value = svcs.items
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'پرسنل پیدا نشد.')
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  try {
    await services.admin.updateEmployee(employeeId.value, {
      businessId: form.businessId,
      firstName: form.firstName,
      lastName: form.lastName,
      title: form.title || null,
      phone: form.phone || null,
      status: form.status
    })
    toast.success('اطلاعات پرسنل ذخیره شد.')
    await load()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در ذخیره')
  } finally {
    saving.value = false
  }
}

async function saveServices() {
  savingServices.value = true
  try {
    await services.admin.assignEmployeeServices(employeeId.value, selectedServiceIds.value)
    toast.success('سرویس‌های پرسنل بروزرسانی شد.')
    await load()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در تخصیص سرویس')
  } finally {
    savingServices.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center gap-2">
      <NuxtLink to="/admin/employees" class="rounded-xl border border-slate-200 p-2 text-slate-600 dark:border-slate-700 dark:text-slate-300">
        <Icon name="i-lucide-arrow-right" class="size-4" />
      </NuxtLink>
      <div>
        <h1 class="text-xl font-bold">{{ detail?.displayName || 'جزئیات پرسنل' }}</h1>
        <p v-if="detail" class="text-xs text-slate-500">
          {{ detail.businessName }} · {{ toFaDigits(detail.bookingCount) }} نوبت
          <span v-if="detail.linkedUserPhone">· حساب متصل: {{ detail.linkedUserPhone }}</span>
        </p>
      </div>
    </div>

    <div v-if="loading" class="p-8 text-center text-sm text-slate-400">در حال بارگذاری...</div>

    <template v-else-if="detail">
      <form
        class="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"
        @submit.prevent="save"
      >
        <div>
          <label class="mb-1 block text-xs">نام</label>
          <input v-model="form.firstName" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs">نام خانوادگی</label>
          <input v-model="form.lastName" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs">عنوان شغلی</label>
          <input v-model="form.title" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs">تلفن</label>
          <input v-model="form.phone" type="text" dir="ltr" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs">کسب‌وکار</label>
          <select v-model="form.businessId" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
            <option v-for="b in businesses" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
        </div>
        <div>
          <label class="mb-1 block text-xs">وضعیت</label>
          <select v-model="form.status" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
            <option value="active">فعال</option>
            <option value="inactive">غیرفعال</option>
          </select>
        </div>
        <div class="flex justify-end sm:col-span-2">
          <button type="submit" :disabled="saving" class="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white">
            {{ saving ? 'در حال ذخیره...' : 'ذخیره اطلاعات' }}
          </button>
        </div>
      </form>

      <!-- Assign Services -->
      <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-bold">سرویس‌های قابل ارائه</h2>
          <button
            type="button"
            :disabled="savingServices"
            class="rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white"
            @click="saveServices"
          >
            {{ savingServices ? 'در حال ذخیره...' : 'ذخیره سرویس‌ها' }}
          </button>
        </div>
        <p v-if="!bizServices.length" class="text-xs text-slate-400">این کسب‌وکار هنوز سرویسی ندارد.</p>
        <div v-else class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label
            v-for="svc in bizServices"
            :key="svc.id"
            class="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-slate-800"
          >
            <span class="flex items-center gap-2">
              <input v-model="selectedServiceIds" type="checkbox" :value="svc.id" >
              <span class="font-medium">{{ svc.name }}</span>
            </span>
            <span class="text-slate-400">{{ formatToman(svc.price) }}</span>
          </label>
        </div>
      </section>
    </template>
  </div>
</template>
