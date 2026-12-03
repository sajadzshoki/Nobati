import Business from '#models/business'
import AppException from '#exceptions/app_exception'

/**
 * The one place "is this business mine?" is answered for the owner
 * workspace (services, employees, availability, dashboard, …).
 *
 * Order matters: existence first, ownership second — so "no such business"
 * never leaks as "not yours" and vice versa, and no other owner's data is
 * ever exposed through a mistaken id.
 */
export async function assertOwnedBusiness(userId: string, businessId: string): Promise<Business> {
  const business = await Business.query().where('id', businessId).whereNull('deleted_at').first()
  if (!business) {
    throw AppException.notFound('چنین کسب‌وکاری در وقتینو ثبت نشده است.')
  }
  if (business.ownerUserId !== userId) {
    throw AppException.forbidden(
      'شما مدیر این کسب‌وکار نیستید؛ فقط کسب‌وکارهای خودتان قابل مدیریت‌اند.'
    )
  }
  return business
}
