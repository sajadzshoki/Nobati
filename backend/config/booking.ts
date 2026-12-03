/**
 * Booking / payment policy constants confirmed for the real backend.
 * See docs/PRODUCT-DECISIONS.md.
 */
const bookingConfig = {
  pendingHoldMinutes: 15,
  defaultConcurrentCapacity: 1,
  defaultPaymentMode: 'online_zarinpal' as const,
  statusAfterPaid: 'confirmed' as const,
  keepPaymentStatusSeparate: true,
  cancelMinMinutesBeforeStart: 120,
  rescheduleHorizonDays: 14,
  notesMaxLength: 300,
  cancellableStatuses: ['pending', 'confirmed'] as const,
  reschedulableStatuses: ['pending', 'confirmed'] as const,
  liveStatuses: ['pending', 'confirmed'] as const,
} as const

export default bookingConfig
