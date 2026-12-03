export interface ReviewReply {
  text: string
  createdAt: ISODateTime
}

export interface Review {
  id: EntityId
  businessId: EntityId
  authorId?: EntityId
  userId?: EntityId
  authorName?: string
  /** امتیاز ۱ تا ۵ */
  rating: 1 | 2 | 3 | 4 | 5
  text?: string
  comment?: string
  status?: 'pending' | 'approved' | 'rejected'
  /** پاسخ کسب‌وکار به نظر */
  reply?: ReviewReply
  createdAt: ISODateTime
}

export interface Favorite {
  userId: EntityId
  businessId: EntityId
  createdAt: ISODateTime
}
