import type { ApiHttpClient } from '~/services/api/http-client'
import type { DiscountValidationResult, UserPackageItem } from '~/types/wave6'
import { ServiceError } from '~/utils/errors'

export interface DiscountService {
  validate(input: {
    code: string
    amountToman: number
    categoryId?: string | null
    businessId?: string | null
    serviceId?: string | null
  }): Promise<DiscountValidationResult>
  myPackages(): Promise<UserPackageItem[]>
}

export class ApiDiscountService implements DiscountService {
  constructor(private readonly http: ApiHttpClient) {}

  async validate(input: {
    code: string
    amountToman: number
    categoryId?: string | null
    businessId?: string | null
    serviceId?: string | null
  }): Promise<DiscountValidationResult> {
    return this.http.request<DiscountValidationResult>('/discounts/validate', {
      method: 'POST',
      body: input
    })
  }

  async myPackages(): Promise<UserPackageItem[]> {
    return this.http.request<UserPackageItem[]>('/users/me/packages')
  }
}

export class MockDiscountService implements DiscountService {
  async validate(input: {
    code: string
    amountToman: number
  }): Promise<DiscountValidationResult> {
    await delay(120)
    const normalized = input.code.trim().toUpperCase()
    if (normalized === 'NOBATI10' || normalized === 'WELCOME20') {
      const pct = normalized === 'WELCOME20' ? 20 : 10
      const discountAmountToman = Math.floor((input.amountToman * pct) / 100)
      return {
        valid: true,
        discountId: `disc_${normalized}`,
        code: normalized,
        title: `تخفیف ${pct} درصدی`,
        type: 'percent',
        value: pct,
        originalAmountToman: input.amountToman,
        discountAmountToman,
        finalAmountToman: Math.max(0, input.amountToman - discountAmountToman)
      }
    }
    throw new ServiceError('VALIDATION_ERROR', 'کد تخفیف معتبر نیست.', 422)
  }

  async myPackages(): Promise<UserPackageItem[]> {
    await delay(100)
    return []
  }
}
