import type { AppNotification } from '~/types/notification'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { NotificationService } from './notification-service'

export class ApiNotificationService implements NotificationService {
  constructor(private readonly http: ApiHttpClient) {}

  async listMine(): Promise<AppNotification[]> {
    const res = await this.http.request<{ items: AppNotification[] }>('/notifications', {
      query: { page: 1, perPage: 50 }
    })
    return res.items ?? []
  }

  async unreadCount(): Promise<number> {
    const res = await this.http.request<{ count: number }>('/notifications/unread-count')
    return res.count ?? 0
  }

  async markRead(id: string): Promise<void> {
    await this.http.request(`/notifications/${id}/read`, { method: 'POST' })
  }

  async markAllRead(): Promise<void> {
    await this.http.request('/notifications/read-all', { method: 'POST' })
  }
}
