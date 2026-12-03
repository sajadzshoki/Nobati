import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export type CampaignExecutionStatus = 'granted' | 'notified' | 'skipped' | 'failed'

export default class CampaignExecution extends BaseModel {
  static table = 'campaign_executions'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare campaignId: string

  @column()
  declare userId: string

  @column()
  declare rewardType: string

  @column()
  declare rewardRefId: string | null

  @column()
  declare status: CampaignExecutionStatus

  @column()
  declare errorMessage: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
