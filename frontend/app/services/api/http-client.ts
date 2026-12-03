import { ServiceError } from '~/utils/errors'

/**
 * شکل استاندارد خطای بک‌اند AdonisJS (`docs/API-IMPLEMENTATION.md`):
 *   `{ error: { code, message, field } }`
 */
export interface ApiErrorBody {
  error?: {
    code?: string
    message?: string
    field?: string | null
  }
}

export type ApiHttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export interface ApiRequestOptions {
  method?: ApiHttpMethod
  query?: Record<string, unknown>
  /** بدنهٔ JSON — نادیده گرفته می‌شود اگر `form` هم داده شده باشد. */
  body?: unknown
  /** بدنهٔ multipart (مثلاً آپلود آواتار) — اولویت با این است. */
  form?: FormData
  headers?: Record<string, string>
}

/**
 * نگاشت پاسخ خطای HTTP به `ServiceError` — قرارداد یکسان لایهٔ سرویس
 * (mock و api یک شکل خطا برمی‌گردانند). خارج از کلاس نگه داشته شده تا
 * بدون نیاز به کانتکست Nuxt/`$fetch` قابل تست باشد (واحد آزمون
 * `tests/unit/api-http-error-map.spec.ts`).
 */
export function mapHttpError(status: number | undefined, body?: ApiErrorBody): ServiceError {
  const message = body?.error?.message
  const code = body?.error?.code

  if (status === undefined) {
    // نه پاسخی رسید، نه statusی — یعنی اصلاً به سرور نرسیدیم (قطعی شبکه/CORS)
    return ServiceError.network()
  }

  switch (status) {
    case 401:
      return ServiceError.unauthorized(message)
    case 403:
      return ServiceError.forbidden(message)
    case 404:
      return ServiceError.notFound(message)
    case 409:
      return ServiceError.conflict(message ?? 'تعارض در پردازش درخواست.')
    case 422:
      return ServiceError.validation(message ?? 'اطلاعات واردشده معتبر نیست.')
    default:
      return new ServiceError(
        code ?? 'SERVER_ERROR',
        message ?? 'خطای داخلی رخ داد. لطفاً دوباره تلاش کنید.',
        status
      )
  }
}

/** شکل کمینه‌ای که از خطاهای `ofetch` لازم داریم — بدون وابستگی به تایپ دقیق آن پکیج. */
interface OfetchLikeError {
  data?: ApiErrorBody
  response?: { status?: number, _data?: ApiErrorBody }
  status?: number
  statusCode?: number
}

/**
 * کارخواه HTTP مشترک همهٔ `Api*Service`ها.
 *
 *   Api*Service → ApiHttpClient.request() → $fetch (روی apiBaseUrl) → ServiceError
 *
 * چرا یک کلاس کوچک به‌جای صدازدن مستقیم `$fetch` در هر سرویس؟ چون سه قاعده
 * باید *همیشه* یک‌جا اجرا شوند، نه در هر فایل جدا:
 *   ۱) هدر `Authorization: Bearer <token>` وقتی توکنی هست
 *   ۲) نگاشت خطای HTTP → `ServiceError` (کد بک‌اند → کد قراردادی لایهٔ سرویس)
 *   ۳) واکنش مرکزی به ۴۰۱ (`onUnauthorized`) — همان نقطه‌ای که نشست را پاک می‌کند
 */
export class ApiHttpClient {
  constructor(
    private readonly baseUrl: string,
    private readonly getToken: () => Promise<string | null>,
    private readonly onUnauthorized?: () => Promise<void>,
    private readonly getExtraHeaders?: () => Record<string, string>
  ) {}

  async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const token = await this.getToken()
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(this.getExtraHeaders ? this.getExtraHeaders() : {}),
      ...options.headers
    }
    if (token) headers.Authorization = `Bearer ${token}`

    try {
      const data = await $fetch<T>(path, {
        baseURL: this.baseUrl,
        method: options.method ?? 'GET',
        query: options.query,
        body: options.form ?? (options.body as BodyInit | Record<string, unknown> | undefined),
        headers,
        credentials: 'include'
      })
      // پاسخ ۲۰۴ (مثلاً `POST /auth/logout`) — بدنه‌ای برای پارس‌کردن نیست
      return (data ?? undefined) as T
    }
    catch (error) {
      const serviceError = this.toServiceError(error)
      if (serviceError.code === 'UNAUTHORIZED' && this.onUnauthorized) {
        await this.onUnauthorized()
      }
      throw serviceError
    }
  }

  private toServiceError(error: unknown): ServiceError {
    if (error instanceof ServiceError) return error
    const err = error as OfetchLikeError
    const status = err.response?.status ?? err.statusCode ?? err.status
    const body = err.data ?? err.response?._data
    return mapHttpError(status, body)
  }
}
