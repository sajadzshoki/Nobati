import type { EntityId } from '~/types/common'
import type { Review } from '~/types/review'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { ReviewService } from './review-service'

export class ApiReviewService implements ReviewService {
  constructor(private readonly http: ApiHttpClient) {}

  async listForBusiness(businessId: EntityId): Promise<Review[]> {
    return this.http.request<Review[]>(`/businesses/${businessId}/reviews`)
  }

  async createForBusiness(
    businessId: EntityId,
    input: { rating: 1 | 2 | 3 | 4 | 5; comment: string; bookingId?: string | null }
  ): Promise<Review> {
    return this.http.request<Review>(`/businesses/${businessId}/reviews`, {
      method: 'POST',
      body: input
    })
  }
}
