import type { EntityId, ISODateTime, Toman } from './common'

export interface DiscountValidationResult {
  valid: boolean
  discountId: EntityId
  code: string
  title: string
  type: 'percent' | 'fixed_toman'
  value: number
  originalAmountToman: Toman
  discountAmountToman: Toman
  finalAmountToman: Toman
}

export interface UserPackageItem {
  id: EntityId
  packageId: EntityId
  packageName: string
  source: 'purchase' | 'campaign_grant' | 'admin_grant'
  remainingUses: number
  expiresAt: ISODateTime | null
  createdAt: ISODateTime
}

export type SupportTicketCategory = 'booking' | 'payment' | 'account' | 'business' | 'other'
export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'

export interface SupportTicketItem {
  id: EntityId
  userId: EntityId
  subject: string
  category: SupportTicketCategory
  message: string
  status: SupportTicketStatus
  adminReply: string | null
  repliedAt: ISODateTime | null
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export type BannerPlacement = 'home_top' | 'home_mid' | 'search'

export interface BannerItem {
  id: EntityId
  title: string
  subtitle: string | null
  imageUrl: string | null
  linkUrl: string | null
  placement: BannerPlacement
  sortOrder: number
  isActive: boolean
  createdAt: ISODateTime
}
