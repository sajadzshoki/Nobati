import type { EntityId } from '~/types/common'
import type { Review } from '~/types/review'

/** قرارداد سرویس نظرها و امتیازها. */
export interface ReviewService {
  /** نظرهای تأییدشدهٔ یک کسب‌وکار — جدیدترین اول */
  listForBusiness(businessId: EntityId): Promise<Review[]>
  /** ثبت نظر جدید برای یک کسب‌وکار */
  createForBusiness(
    businessId: EntityId,
    input: { rating: 1 | 2 | 3 | 4 | 5; comment: string; bookingId?: string | null }
  ): Promise<Review>
}
