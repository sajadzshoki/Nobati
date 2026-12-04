import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import Banner from '#models/banner'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'

const createBannerValidator = vine.compile(
  vine.object({
    image: vine.string().trim().minLength(1),
    active: vine.boolean(),
    title: vine.string().trim().maxLength(200).optional().nullable(),
    link: vine.string().trim().maxLength(500).optional().nullable(),
    order: vine.number().withoutDecimals().optional().nullable(),
  })
)

const updateBannerValidator = vine.compile(
  vine.object({
    image: vine.string().trim().minLength(1).optional(),
    active: vine.boolean().optional(),
    title: vine.string().trim().maxLength(200).optional().nullable(),
    link: vine.string().trim().maxLength(500).optional().nullable(),
    order: vine.number().withoutDecimals().optional().nullable(),
  })
)

function toBannerDto(b: Banner) {
  return {
    id: b.id,
    image: b.image,
    active: Boolean(b.active),
    ...(b.title ? { title: b.title } : {}),
    ...(b.link ? { link: b.link } : {}),
    ...(b.order !== null && b.order !== undefined ? { order: b.order } : {}),
    createdAt: b.createdAt.toISO()!,
    ...(b.updatedAt ? { updatedAt: b.updatedAt.toISO()! } : {}),
  }
}

export default class BannersController {
  /** Public GET /banners — active banners sorted by `order` ascending (nulls last). */
  async listActive({ response }: HttpContext) {
    const rows = await Banner.query()
      .where('active', true)
      .orderByRaw('sort_order ASC NULLS LAST, created_at ASC')
    return response.ok(rows.map(toBannerDto))
  }

  /** Admin GET /admin/banners — all banners sorted by `order`. */
  async index({ response }: HttpContext) {
    const rows = await Banner.query().orderByRaw('sort_order ASC NULLS LAST, created_at ASC')
    return response.ok(rows.map(toBannerDto))
  }

  /** Admin POST /admin/banners */
  async store({ request, response }: HttpContext) {
    const payload = await request.validateUsing(createBannerValidator)
    const banner = await Banner.create({
      id: newId(),
      image: payload.image,
      active: payload.active,
      title: payload.title?.trim() || null,
      link: payload.link?.trim() || null,
      order: payload.order ?? null,
    })
    return response.created(toBannerDto(banner))
  }

  /** Admin PATCH /admin/banners/:id */
  async update({ params, request, response }: HttpContext) {
    const banner = await Banner.find(params.id)
    if (!banner) {
      throw new AppException('NOT_FOUND', 'بنر پیدا نشد.', 404)
    }

    const payload = await request.validateUsing(updateBannerValidator)
    if (payload.image !== undefined) banner.image = payload.image
    if (payload.active !== undefined) banner.active = payload.active
    if (payload.title !== undefined) banner.title = payload.title?.trim() || null
    if (payload.link !== undefined) banner.link = payload.link?.trim() || null
    if (payload.order !== undefined) banner.order = payload.order ?? null

    await banner.save()
    return response.ok(toBannerDto(banner))
  }

  /** Admin DELETE /admin/banners/:id */
  async destroy({ params, response }: HttpContext) {
    const banner = await Banner.find(params.id)
    if (!banner) {
      throw new AppException('NOT_FOUND', 'بنر پیدا نشد.', 404)
    }
    await banner.delete()
    return response.noContent()
  }
}
