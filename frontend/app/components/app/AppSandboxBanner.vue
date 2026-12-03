<script setup lang="ts">
import { resolveDevBannerState } from '~/utils/build-guard'

/**
 * بنر شفاف وضعیت آزمایشی/Mock — فقط وقتی در حالت mock یا API محلی/sandbox هستیم.
 * در تولید با API واقعی HTTPS مخفی است.
 */
const config = useRuntimeConfig()
const banner = computed(() =>
  resolveDevBannerState(config.public.apiMode, config.public.apiBaseUrl)
)
</script>

<template>
  <div
    v-if="banner.visible"
    role="status"
    data-testid="sandbox-mode-banner"
    class="border-b border-warning-border bg-warning-soft px-4 py-1.5 text-center"
  >
    <p class="t-caption mx-auto flex max-w-(--wq-content-max) items-center justify-center gap-1.5 text-foreground-secondary">
      <UIcon name="i-lucide-flask-conical" class="size-3.5 shrink-0 text-warning" aria-hidden="true" />
      <span>{{ banner.message }}</span>
    </p>
  </div>
</template>
