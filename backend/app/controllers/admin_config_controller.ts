import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import PlatformConfigService from '#services/content/platform_config_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import type { BannerPlacement } from '#models/banner'
import AppException from '#exceptions/app_exception'

const bannerValidator = vine.compile(
  vine.object({
    image: vine.string().trim().minLength(1).optional(),
    imageUrl: vine.string().trim().minLength(1).nullable().optional(),
    active: vine.boolean().optional(),
    isActive: vine.boolean().optional(),
    title: vine.string().trim().maxLength(200).nullable().optional(),
    subtitle: vine.string().trim().maxLength(300).nullable().optional(),
    link: vine.string().trim().maxLength(512).nullable().optional(),
    linkUrl: vine.string().trim().maxLength(512).nullable().optional(),
    placement: vine.enum(['home_top', 'home_mid', 'search'] as const).optional(),
    order: vine.number().withoutDecimals().nullable().optional(),
    sortOrder: vine.number().withoutDecimals().nullable().optional(),
  })
)

const bannerUpdateValidator = vine.compile(
  vine.object({
    image: vine.string().trim().minLength(1).optional(),
    imageUrl: vine.string().trim().minLength(1).nullable().optional(),
    active: vine.boolean().optional(),
    isActive: vine.boolean().optional(),
    title: vine.string().trim().maxLength(200).nullable().optional(),
    subtitle: vine.string().trim().maxLength(300).nullable().optional(),
    link: vine.string().trim().maxLength(512).nullable().optional(),
    linkUrl: vine.string().trim().maxLength(512).nullable().optional(),
    placement: vine.enum(['home_top', 'home_mid', 'search'] as const).optional(),
    order: vine.number().withoutDecimals().nullable().optional(),
    sortOrder: vine.number().withoutDecimals().nullable().optional(),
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
    const imageUrl = (data.image ?? data.imageUrl)?.trim() || ''
    if (!imageUrl) {
      throw AppException.validation('تصویر بنر الزامی است.', 'image')
    }
    const isActive = data.active ?? data.isActive
    if (isActive === undefined) {
      throw AppException.validation('وضعیت فعال/غیرفعال بنر الزامی است.', 'active')
    }

    return response.created(
      await this.service.createBanner(
        actor.id,
        {
          title: data.title ?? null,
          subtitle: data.subtitle ?? null,
          imageUrl,
          linkUrl: data.link !== undefined ? data.link : data.linkUrl,
          placement: data.placement,
          sortOrder: data.order !== undefined ? data.order : data.sortOrder,
          isActive,
        },
        auditCtx(request)
      )
    )
  }

  async updateBanner({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const data = await request.validateUsing(bannerUpdateValidator)
    const imageUrl = data.image !== undefined ? data.image : data.imageUrl
    if (imageUrl !== undefined && !(imageUrl ?? '').trim()) {
      throw AppException.validation('تصویر بنر نمی‌تواند خالی باشد.', 'image')
    }

    return response.ok(
      await this.service.updateBanner(
        actor.id,
        params.id,
        {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.subtitle !== undefined ? { subtitle: data.subtitle } : {}),
          ...(imageUrl !== undefined ? { imageUrl } : {}),
          ...(data.link !== undefined || data.linkUrl !== undefined
            ? { linkUrl: data.link !== undefined ? data.link : data.linkUrl }
            : {}),
          ...(data.placement !== undefined ? { placement: data.placement } : {}),
          ...(data.order !== undefined || data.sortOrder !== undefined
            ? { sortOrder: data.order !== undefined ? data.order : data.sortOrder }
            : {}),
          ...(data.active !== undefined || data.isActive !== undefined
            ? { isActive: data.active ?? data.isActive }
            : {}),
        },
        auditCtx(request)
      )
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
