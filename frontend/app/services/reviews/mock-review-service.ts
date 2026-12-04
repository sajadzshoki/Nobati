import type { EntityId } from '~/types/common'
import type { Review } from '~/types/review'
import type { AuthSession } from '~/types/user'
import { MOCK_REVIEWS } from '~/services/mocks/extras'
import type { ReviewService } from './review-service'

export class MockReviewService implements ReviewService {
  private readonly sessionCookie = tryUseNuxtApp()
    ? useCookie<AuthSession | null>('wq_session')
    : null

  async listForBusiness(businessId: EntityId): Promise<Review[]> {
    await delay()
    return MOCK_REVIEWS.filter(r => r.businessId === businessId && r.status !== 'rejected').sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  }

  async createForBusiness(
    businessId: EntityId,
    input: { rating: 1 | 2 | 3 | 4 | 5; comment: string; bookingId?: string | null }
  ): Promise<Review> {
    await delay(150)
    const user = this.sessionCookie?.value?.user
    const created: Review = {
      id: `rev_${Date.now()}`,
      businessId,
      authorId: user?.id ?? 'guest',
      authorName: user ? `${user.firstName} ${user.lastName}`.trim() || 'کاربر نوبتی' : 'کاربر نوبتی',
      rating: input.rating,
      comment: input.comment.trim(),
      text: input.comment.trim(),
      status: 'pending',
      createdAt: new Date().toISOString()
    }
    MOCK_REVIEWS.unshift(created)
    return created
  }
}
