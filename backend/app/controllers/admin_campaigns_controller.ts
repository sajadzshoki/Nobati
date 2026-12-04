import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import db from '@adonisjs/lucid/services/db'
import SegmentationService from '#services/campaigns/segmentation_service'
import CampaignService from '#services/campaigns/campaign_service'
import DiscountService from '#services/campaigns/discount_service'
import PackageService from '#services/campaigns/package_service'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'
import { MAX_PER_PAGE } from '#utils/pagination'

const ruleSpecValidator = vine.object({
  minRegistrationSeq: vine.number().min(1).optional(),
  maxRegistrationSeq: vine.number().min(1).optional(),
  registeredFrom: vine.string().trim().maxLength(32).optional(),
  registeredTo: vine.string().trim().maxLength(32).optional(),
  bookingStatus: vine.enum(['never_booked', 'has_completed', 'any'] as const).optional(),
  minCompletedBookings: vine.number().min(0).optional(),
  marketingOptInOnly: vine.boolean().optional(),
  inactiveDays: vine.number().min(1).max(3650).optional(),
})

const segmentPreviewValidator = vine.compile(
  vine.object({
    ruleSpec: ruleSpecValidator,
    sampleLimit: vine.number().min(1).max(50).optional(),
  })
)

const campaignCreateValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(160),
    description: vine.string().trim().maxLength(1000).optional(),
    ruleSpec: ruleSpecValidator,
    rewardType: vine.enum(['package', 'discount', 'notification_only'] as const),
    rewardRefId: vine.string().trim().maxLength(64).optional().nullable(),
    requiresAdminApproval: vine.boolean().optional(),
  })
)

const campaignUpdateValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(160).optional(),
    description: vine.string().trim().maxLength(1000).optional(),
    ruleSpec: ruleSpecValidator.optional(),
    rewardType: vine.enum(['package', 'discount', 'notification_only'] as const).optional(),
    rewardRefId: vine.string().trim().maxLength(64).optional().nullable(),
  })
)

const packageValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(160),
    description: vine.string().trim().maxLength(1000).optional(),
    priceToman: vine.number().min(0).optional(),
    isFreeGrant: vine.boolean().optional(),
    validDays: vine.number().min(1).max(3650).optional(),
    includedCredits: vine.number().min(1).max(1000).optional(),
    scopeCategoryId: vine.string().trim().maxLength(64).optional().nullable(),
    scopeBusinessId: vine.string().trim().maxLength(64).optional().nullable(),
    isActive: vine.boolean().optional(),
  })
)

const discountCreateValidator = vine.compile(
  vine.object({
    code: vine.string().trim().minLength(2).maxLength(64),
    title: vine.string().trim().minLength(2).maxLength(160),
    type: vine.enum(['percent', 'fixed_toman'] as const),
    value: vine.number().min(1),
    maxDiscountToman: vine.number().min(1).optional().nullable(),
    minOrderToman: vine.number().min(0).optional(),
    usageLimitTotal: vine.number().min(1).optional().nullable(),
    usageLimitPerUser: vine.number().min(1).optional(),
    scopeType: vine.enum(['global', 'category', 'business', 'service'] as const).optional(),
    scopeId: vine.string().trim().maxLength(64).optional().nullable(),
    startsAt: vine.string().trim().maxLength(64).optional().nullable(),
    endsAt: vine.string().trim().maxLength(64).optional().nullable(),
    isActive: vine.boolean().optional(),
  })
)

const discountUpdateValidator = vine.compile(
  vine.object({
    code: vine.string().trim().minLength(2).maxLength(64).optional(),
    title: vine.string().trim().minLength(2).maxLength(160).optional(),
    type: vine.enum(['percent', 'fixed_toman'] as const).optional(),
    value: vine.number().min(1).optional(),
    maxDiscountToman: vine.number().min(1).optional().nullable(),
    minOrderToman: vine.number().min(0).optional(),
    usageLimitTotal: vine.number().min(1).optional().nullable(),
    usageLimitPerUser: vine.number().min(1).optional(),
    scopeType: vine.enum(['global', 'category', 'business', 'service'] as const).optional(),
    scopeId: vine.string().trim().maxLength(64).optional().nullable(),
    startsAt: vine.string().trim().maxLength(64).optional().nullable(),
    endsAt: vine.string().trim().maxLength(64).optional().nullable(),
    isActive: vine.boolean().optional(),
  })
)

const listQueryValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    status: vine.enum(['draft', 'scheduled', 'active', 'paused', 'completed'] as const).optional(),
    isActive: vine.boolean().optional(),
  })
)

const grantPackageValidator = vine.compile(
  vine.object({
    userId: vine.string().trim().minLength(2).maxLength(64),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip(),
    userAgent: request.header('user-agent') ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class AdminCampaignsController {
  async previewSegment({ request, response }: HttpContext) {
    const payload = await request.validateUsing(segmentPreviewValidator)
    return response.ok(
      await new SegmentationService().preview(payload.ruleSpec, payload.sampleLimit ?? 10)
    )
  }

  async listCampaigns({ request, response }: HttpContext) {
    const query = await request.validateUsing(listQueryValidator)
    return response.ok(await new CampaignService().list(query))
  }

  async storeCampaign({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(campaignCreateValidator)
    return response.created(
      await new CampaignService().create(actor.id, payload, auditCtx(request))
    )
  }

  async updateCampaign({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(campaignUpdateValidator)
    return response.ok(
      await new CampaignService().update(actor.id, params.id, payload, auditCtx(request))
    )
  }

  async dryRunCampaign({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    return response.ok(await new CampaignService().dryRun(actor.id, params.id, auditCtx(request)))
  }

  async executeCampaign({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    return response.ok(
      await new CampaignService().approveAndExecute(actor.id, params.id, auditCtx(request))
    )
  }

  async listPackages({ request, response }: HttpContext) {
    const query = await request.validateUsing(listQueryValidator)
    return response.ok(await new PackageService().list(query))
  }

  async storePackage({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(packageValidator)
    return response.created(await new PackageService().create(actor.id, payload, auditCtx(request)))
  }

  async updatePackage({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(packageValidator)
    return response.ok(
      await new PackageService().update(actor.id, params.id, payload, auditCtx(request))
    )
  }

  async destroyPackage({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    return response.ok(
      await new PackageService().softDelete(actor.id, params.id, auditCtx(request))
    )
  }

  async grantPackage({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { userId } = await request.validateUsing(grantPackageValidator)
    const granted = await db.transaction(async (trx) => {
      const up = await new PackageService().grantToUser(trx, {
        userId,
        packageId: params.id,
        source: 'admin_grant',
      })
      await AuditLogger.record(
        {
          actorUserId: actor.id,
          action: 'admin.package.grant',
          targetType: 'user_package',
          targetId: up.id,
          payload: { userId, packageId: params.id },
          ...auditCtx(request),
        },
        trx
      )
      return up
    })
    return response.created({
      id: granted.id,
      userId: granted.userId,
      packageId: granted.packageId,
    })
  }

  async listDiscounts({ request, response }: HttpContext) {
    const query = await request.validateUsing(listQueryValidator)
    return response.ok(await new DiscountService().list(query))
  }

  async storeDiscount({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(discountCreateValidator)
    return response.created(
      await new DiscountService().create(actor.id, payload, auditCtx(request))
    )
  }

  async updateDiscount({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(discountUpdateValidator)
    return response.ok(
      await new DiscountService().update(actor.id, params.id, payload, auditCtx(request))
    )
  }

  async destroyDiscount({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    return response.ok(
      await new DiscountService().softDelete(actor.id, params.id, auditCtx(request))
    )
  }
}
