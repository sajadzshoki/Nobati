import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export type CampaignRewardType = 'package' | 'discount' | 'notification_only'
export type CampaignStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'completed'

export interface CampaignRuleSpec {
  maxRegistrationSeq?: number
  minRegistrationSeq?: number
  registeredFrom?: string
  registeredTo?: string
  bookingStatus?: 'never_booked' | 'has_completed' | 'any'
  minCompletedBookings?: number
  marketingOptInOnly?: boolean
  inactiveDays?: number
}

export default class Campaign extends BaseModel {
  static table = 'campaigns'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare name: string

  @column()
  declare description: string

  @column({
    prepare: (v: CampaignRuleSpec) => JSON.stringify(v ?? {}),
    consume: (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : (v ?? {})),
  })
  declare ruleSpec: CampaignRuleSpec

  @column()
  declare rewardType: CampaignRewardType

  @column()
  declare rewardRefId: string | null

  @column()
  declare status: CampaignStatus

  @column()
  declare requiresAdminApproval: boolean

  @column()
  declare approvedByUserId: string | null

  @column.dateTime()
  declare approvedAt: DateTime | null

  @column()
  declare lastDryRunCount: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
