/**
 * بنرهای تبلیغاتی صفحهٔ خانه — قابل مدیریت در پنل ادمین.
 *
 * فیلدهای اجباری: `image` و `active`
 * فیلدهای اختیاری: `title`، `link` و `order`
 */
export interface Banner {
  id: EntityId
  image: string
  active: boolean
  title?: string
  link?: string
  order?: number
  createdAt?: ISODateTime
  updatedAt?: ISODateTime
}

export interface CreateBannerInput {
  image: string
  active: boolean
  title?: string
  link?: string
  order?: number
}

export interface UpdateBannerInput {
  image?: string
  active?: boolean
  title?: string | null
  link?: string | null
  order?: number | null
}
