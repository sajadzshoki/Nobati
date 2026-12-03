import type { EntityId } from '~/types/common'
import type { Review } from '~/types/review'
import type { ReviewService } from './review-service'

/** حالت api بدون endpoint نظر — بدون دادهٔ ساختگی mock. */
export class UnavailableReviewService implements ReviewService {
  async listForBusiness(_businessId: EntityId): Promise<Review[]> {
    return []
  }
}
