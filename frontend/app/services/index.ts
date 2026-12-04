import type { AuthService } from './auth/auth-service'
import { MockAuthService } from './auth/mock-auth-service'
import { ApiAuthService } from './auth/api-auth-service'
import type { UserService } from './users/user-service'
import { MockUserService } from './users/mock-user-service'
import { ApiUserService } from './users/api-user-service'
import type { BusinessService } from './businesses/business-service'
import { MockBusinessService } from './businesses/mock-business-service'
import { ApiBusinessService } from './businesses/api-business-service'
import type { BookingService } from './bookings/booking-service'
import { MockBookingService } from './bookings/mock-booking-service'
import { ApiBookingService } from './bookings/api-booking-service'
import type { NotificationService } from './notifications/notification-service'
import { MockNotificationService } from './notifications/mock-notification-service'
import { ApiNotificationService } from './notifications/api-notification-service'
import type { FavoriteService } from './favorites/favorite-service'
import { MockFavoriteService } from './favorites/mock-favorite-service'
import { ApiFavoriteService } from './favorites/api-favorite-service'
import type { ReviewService } from './reviews/review-service'
import { MockReviewService } from './reviews/mock-review-service'
import { ApiReviewService } from './reviews/api-review-service'
import { ApiSupportService, MockSupportService, type SupportService } from './content/support-service'
import { ApiDiscountService, MockDiscountService, type DiscountService } from './content/discount-service'
import { ApiBannerService, MockBannerService, type BannerService } from './content/banner-service'
import type { ChatService } from './chat/chat-service'
import { MockChatService } from './chat/mock-chat-service'
import { UnavailableChatService } from './chat/unavailable-chat-service'
import type { AvailabilityService } from './availability/availability-service'
import { MockAvailabilityService } from './availability/mock-availability-service'
import { ApiAvailabilityService } from './availability/api-availability-service'
import type { AvatarService } from './avatars/avatar-service'
import { MockAvatarService } from './avatars/mock-avatar-service'
import { ApiAvatarService } from './avatars/api-avatar-service'
import type { OwnerService } from './owner/owner-service'
import { MockOwnerService } from './owner/mock-owner-service'
import { ApiOwnerService } from './owner/api-owner-service'
import type { ServiceManagementService } from './owner/service-management-service'
import { MockServiceManagementService } from './owner/mock-service-management-service'
import { ApiServiceManagementService } from './owner/api-service-management-service'
import type { EmployeeManagementService } from './owner/employee-management-service'
import { MockEmployeeManagementService } from './owner/mock-employee-management-service'
import { ApiEmployeeManagementService } from './owner/api-employee-management-service'
import type { AvailabilityManagementService } from './owner/availability-management-service'
import { MockAvailabilityManagementService } from './owner/mock-availability-management-service'
import { ApiAvailabilityManagementService } from './owner/api-availability-management-service'
import type { PaymentService } from './payments/payment-service'
import { MockPaymentService } from './payments/mock-payment-service'
import { ApiPaymentService } from './payments/api-payment-service'
import type { EmployeeWorkspaceService } from './employee/employee-workspace-service'
import { MockEmployeeWorkspaceService } from './employee/mock-employee-workspace-service'
import { ApiEmployeeWorkspaceService } from './employee/api-employee-workspace-service'
import type { AdminService } from './admin/admin-service'
import { MockAdminService } from './admin/mock-admin-service'
import { ApiAdminService } from './admin/api-admin-service'
import { ApiHttpClient } from './api/http-client'
import { ApiTokenStore } from './api/token-store'
import { isNativePlatform } from '~/utils/capacitor'

/**
 * کارخانهٔ سرویس‌ها — تنها نقطهٔ تصمیم «mock یا API واقعی».
 *
 *   Page → Composable → AppServices → (Mock | Api)
 *
 * حالت `api` روی همان AdonisJS واقعی وصل می‌شود. سه دامنهٔ
 * (`notifications`/`reviews`/`chat`) هنوز endpoint بک‌اند ندارند و در حالت
 * api پیاده‌سازی *خالی/غیرموجود* می‌گیرند — نه mock با دادهٔ ساختگی.
 */
export interface AppServices {
  auth: AuthService
  users: UserService
  businesses: BusinessService
  bookings: BookingService
  notifications: NotificationService
  /** کسب‌وکارهای نشان‌شده — منبع‌واحد‌حقیقت صفحهٔ «نشان‌شده‌ها» و همهٔ دکمه‌های Save */
  favorites: FavoriteService
  /** استراتژی آواتار (mock: پیش‌نمایش محلی + آواتارهای آماده / api: آپلود واقعی) */
  avatars: AvatarService
  /** فضای کاری صاحب کسب‌وکار: مالکیت، فهرست کسب‌وکارها و دادهٔ داشبورد */
  owner: OwnerService
  /** چرخهٔ حیات سرویس‌های یک کسب‌وکار (فاز ۹): فهرست/ساخت/ویرایش/وضعیت/حذف */
  serviceManagement: ServiceManagementService
  /** چرخهٔ حیات پرسنل یک کسب‌وکار (فاز ۱۰): فهرست/ساخت/ویرایش/اختصاص سرویس/وضعیت/حذف */
  employeeManagement: EmployeeManagementService
  /** ساعات کاری: نوشتن برنامهٔ هفتهٔ کسب‌وکار و پرسنل (فاز ۱۱) */
  availabilityManagement: AvailabilityManagementService
  reviews: ReviewService
  chat: ChatService
  /** خواندن دسترس‌پذیری: پنجرهٔ کاری + مدت سرویس + نوبت‌ها → اسلات‌ها (فاز ۱۱) */
  availability: AvailabilityService
  /** پرداخت آنلاین (زرین‌پال) — فقط حالت api واقعی است؛ mock خطای صریح می‌دهد */
  payments: PaymentService
  /** فضای کاری کارمند و پذیرش دعوت‌نامهٔ همکاری */
  employeeWorkspace: EmployeeWorkspaceService
  /** پنل مدیریت متمرکز سیستم */
  admin: AdminService
  /** تیکت‌های پشتیبانی مشتری */
  support: SupportService
  /** اعتبارسنجی کد تخفیف و بسته‌های کاربر */
  discounts: DiscountService
  /** بنرهای تبلیغاتی و اطلاع‌رسانی */
  banners: BannerService
}

export function createServices(): AppServices {
  const config = useRuntimeConfig()

  if (config.public.apiMode === 'api') {
    const tokenStore = new ApiTokenStore()
    const ssrCookieHeaders = import.meta.server ? useRequestHeaders(['cookie']) : undefined
    const http = new ApiHttpClient(
      import.meta.server
        ? (config.apiInternalBaseUrl || config.public.apiBaseUrl)
        : config.public.apiBaseUrl,
      () => tokenStore.getToken(),
      () => tokenStore.clear(),
      () => ({
        'X-Client-Platform': isNativePlatform() ? 'native' : 'web',
        ...(ssrCookieHeaders?.cookie ? { cookie: ssrCookieHeaders.cookie } : {}),
      })
    )

    const auth = new ApiAuthService(http, tokenStore)
    const avatars = new ApiAvatarService(http)

    return {
      auth,
      users: new ApiUserService(http, auth, avatars),
      businesses: new ApiBusinessService(http),
      bookings: new ApiBookingService(http),
      notifications: new ApiNotificationService(http),
      favorites: new ApiFavoriteService(http),
      avatars,
      owner: new ApiOwnerService(http),
      serviceManagement: new ApiServiceManagementService(http),
      employeeManagement: new ApiEmployeeManagementService(http),
      availabilityManagement: new ApiAvailabilityManagementService(http),
      reviews: new ApiReviewService(http),
      chat: new UnavailableChatService(),
      availability: new ApiAvailabilityService(http),
      payments: new ApiPaymentService(http),
      employeeWorkspace: new ApiEmployeeWorkspaceService(http),
      admin: new ApiAdminService(http),
      support: new ApiSupportService(http),
      discounts: new ApiDiscountService(http),
      banners: new ApiBannerService(http)
    }
  }

  const auth = new MockAuthService(config.public.mockOtpCode)
  const avatars = new MockAvatarService()

  return {
    auth,
    // سرویس‌های کاربر-محور نشست را می‌شناسند تا «دادهٔ کاربر جاری» خدمت دهند
    // و خطای نشست نامعتبر (۴۰۱) از همان یک نقطه بیرون بیاید.
    users: new MockUserService(auth, avatars),
    businesses: new MockBusinessService(),
    bookings: new MockBookingService(),
    notifications: new MockNotificationService(),
    favorites: new MockFavoriteService(auth),
    avatars,
    owner: new MockOwnerService(auth),
    serviceManagement: new MockServiceManagementService(auth),
    employeeManagement: new MockEmployeeManagementService(auth),
    availabilityManagement: new MockAvailabilityManagementService(auth),
    reviews: new MockReviewService(),
    chat: new MockChatService(),
    availability: new MockAvailabilityService(),
    payments: new MockPaymentService(),
    employeeWorkspace: new MockEmployeeWorkspaceService(auth),
    admin: new MockAdminService(auth),
    support: new MockSupportService(),
    discounts: new MockDiscountService(),
    banners: new MockBannerService(auth)
  }
}
