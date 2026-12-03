import type {
  CreateBusinessInput,
  OwnedBusiness,
  OwnerBookingFilter,
  OwnerBookingItem,
  OwnerDashboard,
  UpdateBusinessInput
} from '~/types/owner'
import type { EntityId, Paginated } from '~/types/common'

/**
 * قرارداد فضای کاری «صاحب کسب‌وکار».
 */
export interface OwnerService {
  /** کسب‌وکارهایی که کاربر جاری مدیر آن‌هاست (با شمارش‌های خلاصه). */
  listOwnedBusinesses(): Promise<OwnedBusiness[]>
  /** یک کسب‌وکارِ متعلق به کاربر جاری (`NOT_FOUND` / `FORBIDDEN`). */
  getOwnedBusiness(businessId: EntityId): Promise<OwnedBusiness>
  /** دادهٔ آمادهٔ رندر داشبورد برای یک کسب‌وکار. */
  getDashboard(businessId: EntityId): Promise<OwnerDashboard>
  /** ثبت کسب‌وکار جدید در فضای کاری مدیر. */
  createBusiness(input: CreateBusinessInput): Promise<OwnedBusiness>
  /** ویرایش مشخصات و تنظیمات کسب‌وکار. */
  updateBusiness(businessId: EntityId, input: UpdateBusinessInput): Promise<OwnedBusiness>
  /** فهرست صفحه‌بندی‌شدهٔ نوبت‌های یک کسب‌وکار برای مدیر. */
  listBookings(businessId: EntityId, filter?: OwnerBookingFilter): Promise<Paginated<OwnerBookingItem>>
  /** تأیید نوبت در انتظار. */
  confirmBooking(businessId: EntityId, bookingId: EntityId): Promise<OwnerBookingItem>
  /** لغو نوبت توسط مدیر. */
  cancelBooking(businessId: EntityId, bookingId: EntityId, reason?: string): Promise<OwnerBookingItem>
  /** ثبت پایان موفقیت‌آمیز نوبت تأییدشده. */
  completeBooking(businessId: EntityId, bookingId: EntityId): Promise<OwnerBookingItem>
  /** ثبت عدم حضور مشتری برای نوبت تأییدشده. */
  markNoShowBooking(businessId: EntityId, bookingId: EntityId): Promise<OwnerBookingItem>
}
