import type { AppNotification } from '~/types/notification'
import type { NotificationService } from './notification-service'

/**
 * حالت api وقتی بک‌اند هنوز اعلان ندارد — بدون دادهٔ ساختگی.
 * UI فعلی `/notifications` سرویس را صدا نمی‌زند؛ اگر جایی صدا بزند،
 * فهرست خالی + شمارندهٔ صفر برمی‌گردد.
 */
export class UnavailableNotificationService implements NotificationService {
  async listMine(): Promise<AppNotification[]> {
    return []
  }

  async unreadCount(): Promise<number> {
    return 0
  }

  async markRead(_id: string): Promise<void> {}

  async markAllRead(): Promise<void> {}
}
