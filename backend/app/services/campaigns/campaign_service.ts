import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Campaign, {
  type CampaignRewardType,
  type CampaignRuleSpec,
  type CampaignStatus,
} from '#models/campaign'
import CampaignExecution from '#models/campaign_execution'
import Notification from '#models/notification'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'
import SegmentationService from '#services/campaigns/segmentation_service'
import PackageService from '#services/campaigns/package_service'

export interface CampaignInput {
  name: string
  description?: string
  ruleSpec: CampaignRuleSpec
  rewardType: CampaignRewardType
  rewardRefId?: string | null
  requiresAdminApproval?: boolean
}

export default class CampaignService {
  async list(filter: PaginationInput & { status?: CampaignStatus; q?: string } = {}) {
    const q = Campaign.query().orderBy('created_at', 'desc')
    if (filter.status) q.where('status', filter.status)
    if (filter.q?.trim()) q.whereILike('name', `%${filter.q.trim()}%`)
    return paginateQuery(q, filter, (c) => this.serialize(c))
  }

  async create(actorUserId: string, input: CampaignInput, ctx?: AuditRequestContext) {
    const created = await Campaign.create({
      id: newId(),
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      ruleSpec: input.ruleSpec ?? {},
      rewardType: input.rewardType,
      rewardRefId: input.rewardRefId ?? null,
      status: 'draft',
      requiresAdminApproval: input.requiresAdminApproval ?? true,
      approvedByUserId: null,
      approvedAt: null,
      lastDryRunCount: null,
    })

    await AuditLogger.record({
      actorUserId,
      action: 'admin.campaign.create',
      targetType: 'campaign',
      targetId: created.id,
      afterState: this.serialize(created),
      ...ctx,
    })
    return this.serialize(created)
  }

  async update(
    actorUserId: string,
    id: string,
    input: Partial<CampaignInput>,
    ctx?: AuditRequestContext
  ) {
    const campaign = await Campaign.find(id)
    if (!campaign) throw AppException.notFound('کمپین پیدا نشد.')
    if (campaign.status !== 'draft' && campaign.status !== 'paused') {
      throw AppException.conflict(
        'INVALID_STATUS',
        'فقط کمپین‌های پیش‌نویس یا متوقف قابل ویرایش‌اند.'
      )
    }
    const beforeState = this.serialize(campaign)

    if (input.name !== undefined) campaign.name = input.name.trim()
    if (input.description !== undefined) campaign.description = input.description.trim()
    if (input.ruleSpec !== undefined) campaign.ruleSpec = input.ruleSpec
    if (input.rewardType !== undefined) campaign.rewardType = input.rewardType
    if (input.rewardRefId !== undefined) campaign.rewardRefId = input.rewardRefId

    await campaign.save()
    await AuditLogger.record({
      actorUserId,
      action: 'admin.campaign.update',
      targetType: 'campaign',
      targetId: campaign.id,
      beforeState,
      afterState: this.serialize(campaign),
      ...ctx,
    })
    return this.serialize(campaign)
  }

  async dryRun(actorUserId: string, id: string, ctx?: AuditRequestContext) {
    const campaign = await Campaign.find(id)
    if (!campaign) throw AppException.notFound('کمپین پیدا نشد.')

    const preview = await new SegmentationService().preview(campaign.ruleSpec)
    campaign.lastDryRunCount = preview.totalMatched
    await campaign.save()

    await AuditLogger.record({
      actorUserId,
      action: 'admin.campaign.dry_run',
      targetType: 'campaign',
      targetId: campaign.id,
      payload: { totalMatched: preview.totalMatched },
      ...ctx,
    })

    return {
      campaign: this.serialize(campaign),
      ...preview,
    }
  }

  async approveAndExecute(actorUserId: string, id: string, ctx?: AuditRequestContext) {
    const result = await db.transaction(async (trx) => {
      const campaign = await Campaign.query({ client: trx }).where('id', id).forUpdate().first()
      if (!campaign) throw AppException.notFound('کمپین پیدا نشد.')
      if (campaign.lastDryRunCount === null) {
        throw AppException.conflict(
          'DRY_RUN_REQUIRED',
          'پیش از تایید و اجرا، باید پیش‌نمایش جامعه هدف (Dry Run) انجام شود.'
        )
      }
      if (campaign.rewardType === 'package' && !campaign.rewardRefId) {
        throw AppException.validation('شناسهٔ بستهٔ پاداش الزامی است.', 'rewardRefId')
      }

      const seg = new SegmentationService()
      const pkgSvc = new PackageService()
      const userIds = await seg.matchingUserIds(campaign.ruleSpec, trx)

      const existingExecs = await CampaignExecution.query({ client: trx })
        .where('campaign_id', campaign.id)
        .select('user_id')
      const alreadyDone = new Set(existingExecs.map((e) => e.userId))

      let grantedCount = 0
      let skippedCount = 0

      for (const userId of userIds) {
        if (alreadyDone.has(userId)) {
          skippedCount += 1
          continue
        }

        if (campaign.rewardType === 'package' && campaign.rewardRefId) {
          await pkgSvc.grantToUser(trx, {
            userId,
            packageId: campaign.rewardRefId,
            source: 'campaign_grant',
            campaignId: campaign.id,
          })
        }

        await Notification.create(
          {
            id: newId(),
            userId,
            type: 'campaign',
            title: campaign.name,
            body: campaign.description || 'یک پاداش ویژه برای حساب شما فعال شد.',
            actionUrl: '/bookings',
            isRead: false,
            readAt: null,
          },
          { client: trx }
        )

        await CampaignExecution.create(
          {
            id: newId(),
            campaignId: campaign.id,
            userId,
            rewardType: campaign.rewardType,
            rewardRefId: campaign.rewardRefId,
            status: campaign.rewardType === 'notification_only' ? 'notified' : 'granted',
            errorMessage: null,
          },
          { client: trx }
        )
        grantedCount += 1
      }

      const beforeState = {
        status: campaign.status,
        approvedAt: campaign.approvedAt?.toISO() ?? null,
      }
      campaign.approvedByUserId = actorUserId
      campaign.approvedAt = DateTime.now()
      campaign.status = 'completed'
      await campaign.save()

      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.campaign.execute',
          targetType: 'campaign',
          targetId: campaign.id,
          payload: { totalMatched: userIds.length, grantedCount, skippedCount },
          beforeState,
          afterState: { status: campaign.status, approvedAt: campaign.approvedAt.toISO() },
          ...ctx,
        },
        trx
      )

      return {
        campaign: this.serialize(campaign),
        totalMatched: userIds.length,
        grantedCount,
        skippedCount,
      }
    })

    return result
  }

  serialize(c: Campaign) {
    return {
      id: c.id,
      name: c.name,
      description: c.description,
      ruleSpec: c.ruleSpec,
      rewardType: c.rewardType,
      rewardRefId: c.rewardRefId,
      status: c.status,
      requiresAdminApproval: Boolean(c.requiresAdminApproval),
      approvedByUserId: c.approvedByUserId,
      approvedAt: c.approvedAt?.toISO() ?? null,
      lastDryRunCount: c.lastDryRunCount,
      createdAt: c.createdAt.toISO(),
    }
  }
}
