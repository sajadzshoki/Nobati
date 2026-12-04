export type NotificationType = 'booking' | 'payment' | 'campaign' | 'support' | 'review' | 'chat' | 'system'

export interface AppNotification {
  id: EntityId
  userId: EntityId
  type: NotificationType
  title: string
  body: string
  isRead: boolean
  readAt?: ISODateTime | null
  actionUrl?: string | null
  createdAt: ISODateTime
}
