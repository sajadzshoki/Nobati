import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import DiscountService from '#services/campaigns/discount_service'
import PackageService from '#services/campaigns/package_service'

const validateDiscountValidator = vine.compile(
  vine.object({
    code: vine.string().trim().minLength(2).maxLength(64),
    amountToman: vine.number().min(0),
    categoryId: vine.string().trim().maxLength(64).optional(),
    businessId: vine.string().trim().maxLength(64).optional(),
    serviceId: vine.string().trim().maxLength(64).optional(),
  })
)

export default class DiscountsController {
  async validate({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(validateDiscountValidator)
    const result = await new DiscountService().validateForOrder(user.id, payload.code, {
      amountToman: payload.amountToman,
      categoryId: payload.categoryId,
      businessId: payload.businessId,
      serviceId: payload.serviceId,
    })

    return response.ok({
      discountId: result.discount.id,
      code: result.discount.code,
      title: result.discount.title,
      discountAmountToman: result.discountAmountToman,
      finalAmountToman: result.finalAmountToman,
    })
  }

  async myPackages({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new PackageService().listForUser(user.id))
  }
}
