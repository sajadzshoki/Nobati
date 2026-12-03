import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import PlatformConfigService from '#services/content/platform_config_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import type { BannerPlacement } from '#models/banner'

const bannerValidator = vine.compile(
  vine.object({
    title: vine.string().trim().minLength(2).maxLength(160),
    subtitle: vine.string().trim().maxLength(300).nullable().optional(),
    imageUrl: vine.string().trim().maxLength(512).nullable().optional(),
    linkUrl: vine.string().trim().maxLength(512).nullable().optional(),
    placement: vine.enum(['home_top', 'home_mid', 'search'] as const).optional(),
    sortOrder: vine.number().min(0).max(1000).optional(),
    isActive: vine.boolean().optional(),
  })
)

const bannerUpdateValidator = vine.compile(
  vine.object({
    title: vine.string().trim().minLength(2).maxLength(160).optional(),
    subtitle: vine.string().trim().maxLength(300).nullable().optional(),
    imageUrl: vine.string().trim().maxLength(512).nullable().optional(),
    linkUrl: vine.string().trim().maxLength(512).nullable().optional(),
    placement: vine.enum(['home_top', 'home_mid', 'search'] as const).optional(),
    sortOrder: vine.number().min(0).max(1000).optional(),
    isActive: vine.boolean().optional(),
  })
)

const settingUpsertValidator = vine.compile(
  vine.object({
    key: vine.string().trim().minLength(2).maxLength(100),
    value: vine.any(),
    description: vine.string().trim().maxLength(300).nullable().optional(),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip() ?? null,
    userAgent: request.header('user-agent')?.slice(0, 512) ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class AdminConfigController {
  private service = new PlatformConfigService()

  async listPublicBanners({ request, response }: HttpContext) {
    const placement = request.input('placement') as BannerPlacement | undefined
    return response.ok(await this.service.listActiveBanners(placement))
  }

  async listBanners({ response }: HttpContext) {
    return response.ok(await this.service.listAllBanners())
  }

  async createBanner({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const data = await request.validateUsing(bannerValidator)
    return response.created(await this.service.createBanner(actor.id, data, auditCtx(request)))
  }

  async updateBanner({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const data = await request.validateUsing(bannerUpdateValidator)
    return response.ok(
      await this.service.updateBanner(actor.id, params.id, data, auditCtx(request))
    )
  }

  async deleteBanner({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    return response.ok(await this.service.deleteBanner(actor.id, params.id, auditCtx(request)))
  }

  async listSettings({ response }: HttpContext) {
    return response.ok(await this.service.listSettings())
  }

  async upsertSetting({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const data = await request.validateUsing(settingUpsertValidator)
    return response.ok(
      await this.service.upsertSetting(
        actor.id,
        { key: data.key, value: data.value ?? null, description: data.description },
        auditCtx(request)
      )
    )
  }
}
