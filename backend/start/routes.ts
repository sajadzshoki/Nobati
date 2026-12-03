/*
|--------------------------------------------------------------------------
| Routes
|--------------------------------------------------------------------------
*/

import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const HealthController = () => import('#controllers/health_controller')
const AuthController = () => import('#controllers/auth_controller')
const BusinessesController = () => import('#controllers/businesses_controller')
const HistoryController = () => import('#controllers/history_controller')
const BookingsController = () => import('#controllers/bookings_controller')
const PaymentsController = () => import('#controllers/payments_controller')
const UsersController = () => import('#controllers/users_controller')
const FavoritesController = () => import('#controllers/favorites_controller')
const OwnerController = () => import('#controllers/owner_controller')
const OwnerServicesController = () => import('#controllers/owner_services_controller')
const OwnerEmployeesController = () => import('#controllers/owner_employees_controller')
const OwnerAvailabilityController = () => import('#controllers/owner_availability_controller')
const MediaController = () => import('#controllers/media_controller')
const EmployeeInvitesController = () => import('#controllers/employee_invites_controller')
const EmployeeWorkspaceController = () => import('#controllers/employee_workspace_controller')
const AnalyticsController = () => import('#controllers/analytics_controller')
const DiscountsController = () => import('#controllers/discounts_controller')
const NotificationsController = () => import('#controllers/notifications_controller')
const ReviewsController = () => import('#controllers/reviews_controller')
const SupportController = () => import('#controllers/support_controller')
const AdminConfigController = () => import('#controllers/admin_config_controller')
import { registerAdminRoutes } from '#start/routes/admin'

router.get('/health', [HealthController, 'handle'])
router.get('/ready', [HealthController, 'ready'])

router
  .group(() => {
    router.post('/request-otp', [AuthController, 'requestOtp'])
    router.post('/verify-otp', [AuthController, 'verifyOtp'])
    router.get('/me', [AuthController, 'me']).use(middleware.auth())
    router.patch('/me', [AuthController, 'updateProfile']).use(middleware.auth())
    router.post('/logout', [AuthController, 'logout']).use(middleware.auth())
  })
  .prefix('/auth')

/** Dev/test-only: serves bytes out of the in-memory fake object storage. */
router.get('/media/*', [MediaController, 'show'])

router.get('/categories', [BusinessesController, 'categories'])
router.get('/businesses', [BusinessesController, 'index'])
router.get('/businesses/featured', [BusinessesController, 'featured'])
router.get('/businesses/popular', [BusinessesController, 'popular'])
router.get('/businesses/nearby', [BusinessesController, 'nearby'])
router.get('/businesses/:id', [BusinessesController, 'show'])
router.get('/businesses/:id/services', [BusinessesController, 'services'])
router.get('/businesses/:id/employees', [BusinessesController, 'employees'])
router.get('/businesses/:id/availability', [BusinessesController, 'availability'])
router.get('/businesses/:id/availability/range', [BusinessesController, 'availabilityRange'])
router.get('/businesses/:id/slots', [BusinessesController, 'slots'])
router.get('/businesses/:id/reviews', [ReviewsController, 'listForBusiness'])
router
  .post('/businesses/:id/reviews', [ReviewsController, 'createForBusiness'])
  .use(middleware.auth())
router.get('/banners', [AdminConfigController, 'listPublicBanners'])
router
  .get('/services/:id/history-snapshot', [HistoryController, 'serviceSnapshot'])
  .use(middleware.auth())
router
  .get('/employees/:id/history-snapshot', [HistoryController, 'employeeSnapshot'])
  .use(middleware.auth())

router
  .group(() => {
    router.get('/mine', [BookingsController, 'mine'])
    router.get('/:id', [BookingsController, 'show'])
    router.post('/validate', [BookingsController, 'validate'])
    router.post('/', [BookingsController, 'store'])
    router.post('/:id/cancel', [BookingsController, 'cancel'])
    router.post('/:id/reschedule', [BookingsController, 'reschedule'])
  })
  .prefix('/bookings')
  .use(middleware.auth())

router.get('/payments/zarinpal/callback', [PaymentsController, 'callback'])
router.get('/payments/zarinpal/fake-checkout', [PaymentsController, 'fakeCheckout'])

router
  .group(() => {
    router.post('/zarinpal/request', [PaymentsController, 'request'])
    router.post('/:id/verify', [PaymentsController, 'verify'])
    router.get('/:id', [PaymentsController, 'show'])
  })
  .prefix('/payments')
  .use(middleware.auth())

router
  .group(() => {
    router.delete('/me', [UsersController, 'destroyMe'])
    router.post('/me/avatar', [UsersController, 'uploadAvatar'])
    router.delete('/me/avatar', [UsersController, 'deleteAvatar'])
    router.get('/me/packages', [DiscountsController, 'myPackages'])
  })
  .prefix('/users')
  .use(middleware.auth())

router.post('/discounts/validate', [DiscountsController, 'validate']).use(middleware.auth())

router
  .group(() => {
    router.get('/', [NotificationsController, 'listMine'])
    router.get('/unread-count', [NotificationsController, 'unreadCount'])
    router.post('/read-all', [NotificationsController, 'markAllRead'])
    router.post('/:id/read', [NotificationsController, 'markRead'])
  })
  .prefix('/notifications')
  .use(middleware.auth())

router
  .group(() => {
    router.get('/tickets', [SupportController, 'listMine'])
    router.post('/tickets', [SupportController, 'create'])
  })
  .prefix('/support')
  .use(middleware.auth())

router
  .group(() => {
    router.get('/', [FavoritesController, 'mine'])
    router.get('/:businessId', [FavoritesController, 'isSaved'])
    router.post('/:businessId', [FavoritesController, 'add'])
    router.delete('/:businessId', [FavoritesController, 'remove'])
    router.post('/:businessId/toggle', [FavoritesController, 'toggle'])
  })
  .prefix('/favorites')
  .use(middleware.auth())

router
  .group(() => {
    router.get('/', [OwnerController, 'index'])
    router.post('/', [OwnerController, 'store'])
    router.get('/:id', [OwnerController, 'show'])
    router.patch('/:id', [OwnerController, 'update'])
    router.get('/:id/dashboard', [OwnerController, 'dashboard'])
    router.get('/:id/bookings', [OwnerController, 'bookings'])
    router.post('/:id/bookings/:bookingId/confirm', [OwnerController, 'confirmBooking'])
    router.post('/:id/bookings/:bookingId/cancel', [OwnerController, 'cancelBooking'])
    router.post('/:id/bookings/:bookingId/complete', [OwnerController, 'completeBooking'])
    router.post('/:id/bookings/:bookingId/no-show', [OwnerController, 'noShowBooking'])

    router
      .group(() => {
        router.get('/', [OwnerServicesController, 'index'])
        router.post('/', [OwnerServicesController, 'store'])
        router.get('/:id', [OwnerServicesController, 'show'])
        router.patch('/:id', [OwnerServicesController, 'update'])
        router.patch('/:id/status', [OwnerServicesController, 'setStatus'])
        router.delete('/:id', [OwnerServicesController, 'destroy'])
      })
      .prefix('/:businessId/services')

    router
      .group(() => {
        router.get('/', [OwnerEmployeesController, 'index'])
        router.post('/', [OwnerEmployeesController, 'store'])
        router.get('/:id', [OwnerEmployeesController, 'show'])
        router.patch('/:id', [OwnerEmployeesController, 'update'])
        router.patch('/:id/status', [OwnerEmployeesController, 'setStatus'])
        router.put('/:id/services', [OwnerEmployeesController, 'assignServices'])
        router.post('/:id/link', [OwnerEmployeesController, 'link'])
        router.delete('/:id/link', [OwnerEmployeesController, 'unlink'])
        router.get('/:employeeId/invites', [EmployeeInvitesController, 'index'])
        router.post('/:employeeId/invites', [EmployeeInvitesController, 'store'])
        router.delete('/:employeeId/invites/:id', [EmployeeInvitesController, 'destroy'])
        router.delete('/:id', [OwnerEmployeesController, 'destroy'])
      })
      .prefix('/:businessId/employees')

    router
      .group(() => {
        router.get('/', [OwnerAvailabilityController, 'getBusiness'])
        router.put('/', [OwnerAvailabilityController, 'saveBusiness'])
        router.get('/employees', [OwnerAvailabilityController, 'listEmployees'])
        router.get('/employees/:employeeId', [OwnerAvailabilityController, 'getEmployee'])
        router.put('/employees/:employeeId', [OwnerAvailabilityController, 'saveEmployee'])
        router.delete('/employees/:employeeId/override', [
          OwnerAvailabilityController,
          'resetEmployee',
        ])
      })
      .prefix('/:businessId/availability')
  })
  .prefix('/owner/businesses')
  .use(middleware.auth())

/** Invitee-facing employee invite endpoints (after OTP login). */
router
  .group(() => {
    router.get('/mine', [EmployeeInvitesController, 'mine'])
    router.post('/:token/accept', [EmployeeInvitesController, 'accept'])
  })
  .prefix('/employee-invites')
  .use(middleware.auth())

/** Employee self-service workspace — strictly scoped to `employee.user_id === auth.user.id`. */
router
  .group(() => {
    router.get('/dashboard', [EmployeeWorkspaceController, 'dashboard'])
    router.get('/schedule', [EmployeeWorkspaceController, 'schedule'])
    router.get('/bookings', [EmployeeWorkspaceController, 'bookings'])
    router.post('/bookings/:id/confirm', [EmployeeWorkspaceController, 'confirmBooking'])
    router.post('/bookings/:id/complete', [EmployeeWorkspaceController, 'completeBooking'])
    router.post('/bookings/:id/no-show', [EmployeeWorkspaceController, 'noShowBooking'])
  })
  .prefix('/employee')
  .use(middleware.auth())

/** Client-side sanitized activity ingestion (allowlisted + rate-limited). */
router.post('/analytics/events', [AnalyticsController, 'store']).use(middleware.auth())

/** Centralized System Admin API — never conflated with business ownership. */
registerAdminRoutes()
