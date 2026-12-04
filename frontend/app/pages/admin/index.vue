<script setup lang="ts">
/**
 * پیشخوان پنل ادمین سیستم.
 */
definePageMeta({ access: 'auth', admin: true, tabbar: false })
useHead({ title: 'پنل ادمین' })

const { allBanners, loadAll } = useBanners()

onMounted(() => {
  void loadAll()
})

const activeCount = computed(() => allBanners.value.filter(b => b.active).length)
</script>

<template>
  <div class="pb-8">
    <AppBackHeader title="پنل ادمین" subtitle="مدیریت محتوای پلتفرم نوبتی" to="/profile" />

    <SettingsSection
      title="محتوای صفحهٔ خانه"
      description="بنرها و بخش‌های تبلیغاتی صفحهٔ اول"
    >
      <SettingsRow
        to="/admin/banners"
        icon="i-lucide-images"
        title="مدیریت بنرهای صفحهٔ خانه"
        subtitle="افزودن، ویرایش، ترتیب (order)، لینک و وضعیت نمایش"
        :value="allBanners.length ? `${toFaDigits(activeCount)} فعال` : undefined"
      />
    </SettingsSection>

    <SettingsSection title="دسترسی سریع">
      <SettingsRow
        to="/"
        icon="i-lucide-house"
        title="مشاهدهٔ صفحهٔ خانه"
        subtitle="بررسی نمایش زندهٔ کاروسل بنرها"
      />
    </SettingsSection>
  </div>
</template>
