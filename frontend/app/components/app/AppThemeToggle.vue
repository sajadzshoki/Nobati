<script setup lang="ts">
/**
 * AppThemeToggle — دکمهٔ مستقیم جابه‌جایی بین حالت روشن و تیره.
 * فقط دو حالت (`light` ↔ `dark`) بدون حالت سیستم.
 */
const { isDark, toggle } = useThemePreference()

const label = computed(() =>
  isDark.value ? 'تغییر به حالت روشن' : 'تغییر به حالت تیره'
)
</script>

<template>
  <button
    type="button"
    class="pressable flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-foreground-secondary transition-colors hover:border-line-strong hover:text-foreground"
    :aria-label="label"
    :aria-pressed="isDark"
    :title="label"
    @click="toggle"
  >
    <ClientOnly>
      <UIcon
        :name="isDark ? 'i-lucide-sun' : 'i-lucide-moon'"
        class="size-5"
        aria-hidden="true"
      />
      <template #fallback>
        <UIcon name="i-lucide-moon" class="size-5" aria-hidden="true" />
      </template>
    </ClientOnly>
  </button>
</template>
