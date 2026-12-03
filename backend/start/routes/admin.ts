import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const AdminController = () => import('#controllers/admin_controller')
const AdminUsersController = () => import('#controllers/admin_users_controller')
const AdminBusinessesController = () => import('#controllers/admin_businesses_controller')
const AdminEmployeesController = () => import('#controllers/admin_employees_controller')
const AdminCategoriesController = () => import('#controllers/admin_categories_controller')
const AdminProfessionsController = () => import('#controllers/admin_professions_controller')
const AdminBookingsController = () => import('#controllers/admin_bookings_controller')
const AdminServicesController = () => import('#controllers/admin_services_controller')
const AdminPaymentsController = () => import('#controllers/admin_payments_controller')
const AdminCampaignsController = () => import('#controllers/admin_campaigns_controller')
const NotificationsController = () => import('#controllers/notifications_controller')
const ReviewsController = () => import('#controllers/reviews_controller')
const SupportController = () => import('#controllers/support_controller')
const AdminConfigController = () => import('#controllers/admin_config_controller')
const AdminReportsController = () => import('#controllers/admin_reports_controller')

/** Centralized System Admin API — strictly isolated behind `auth` + `systemAdmin`. */
export function registerAdminRoutes() {
  router
    .group(() => {
      router.get('/overview', [AdminController, 'overview'])

      // Users (U-26 + Admin access grant)
      router
        .group(() => {
          router.post('/admin-access', [AdminUsersController, 'grantAdmin'])
          router.get('/', [AdminUsersController, 'index'])
          router.get('/:id', [AdminUsersController, 'show'])
          router.patch('/:id', [AdminUsersController, 'update'])
          router.post('/:id/status', [AdminUsersController, 'setStatus'])
          router.delete('/:id', [AdminUsersController, 'destroy'])
          router.get('/:id/activity', [AdminUsersController, 'activity'])
          router.get('/:id/bookings', [AdminUsersController, 'bookings'])
          router.get('/:id/payments', [AdminUsersController, 'payments'])
        })
        .prefix('/users')
        .use(middleware.systemAdmin({ roles: ['ops_support', 'moderator'] }))

      // Businesses (U-27) + existing reviewBusiness compat
      router
        .group(() => {
          router.get('/', [AdminBusinessesController, 'index'])
          router.post('/', [AdminBusinessesController, 'store'])
          router.get('/:id', [AdminBusinessesController, 'show'])
          router.patch('/:id', [AdminBusinessesController, 'update'])
          router.post('/:id/status', [AdminBusinessesController, 'setStatus'])
          router.post('/:id/review', [AdminController, 'reviewBusiness'])
          router.delete('/:id', [AdminBusinessesController, 'destroy'])
          router.get('/:id/employees', [AdminBusinessesController, 'employees'])
          router.get('/:id/services', [AdminBusinessesController, 'services'])
          router.get('/:id/schedules', [AdminBusinessesController, 'schedules'])
          router.get('/:id/bookings', [AdminBusinessesController, 'bookings'])
          router.get('/:id/activity', [AdminBusinessesController, 'activity'])
        })
        .prefix('/businesses')
        .use(middleware.systemAdmin({ roles: ['ops_support', 'moderator'] }))

      // Employees (U-28)
      router
        .group(() => {
          router.get('/', [AdminEmployeesController, 'index'])
          router.post('/', [AdminEmployeesController, 'store'])
          router.get('/:id', [AdminEmployeesController, 'show'])
          router.patch('/:id', [AdminEmployeesController, 'update'])
          router.post('/:id/status', [AdminEmployeesController, 'setStatus'])
          router.put('/:id/services', [AdminEmployeesController, 'assignServices'])
          router.get('/:id/schedules', [AdminEmployeesController, 'schedules'])
          router.get('/:id/bookings', [AdminEmployeesController, 'bookings'])
        })
        .prefix('/employees')
        .use(middleware.systemAdmin({ roles: ['ops_support', 'moderator'] }))

      // Categories & Professions (U-29)
      router
        .group(() => {
          router.get('/', [AdminCategoriesController, 'index'])
          router.post('/', [AdminCategoriesController, 'store'])
          router.post('/reorder', [AdminCategoriesController, 'reorder'])
          router.patch('/:id', [AdminCategoriesController, 'update'])
          router.post('/:id/status', [AdminCategoriesController, 'setStatus'])
          router.delete('/:id', [AdminCategoriesController, 'destroy'])
        })
        .prefix('/categories')
        .use(middleware.systemAdmin({ roles: ['moderator', 'ops_support'] }))

      router
        .group(() => {
          router.get('/', [AdminProfessionsController, 'index'])
          router.post('/', [AdminProfessionsController, 'store'])
          router.patch('/:id', [AdminProfessionsController, 'update'])
          router.post('/:id/status', [AdminProfessionsController, 'setStatus'])
          router.delete('/:id', [AdminProfessionsController, 'destroy'])
        })
        .prefix('/professions')
        .use(middleware.systemAdmin({ roles: ['moderator', 'ops_support'] }))

      // Bookings (U-30)
      router
        .group(() => {
          router.get('/', [AdminBookingsController, 'index'])
          router.get('/:id', [AdminBookingsController, 'show'])
          router.post('/:id/cancel', [AdminBookingsController, 'cancel'])
          router.post('/:id/reschedule', [AdminBookingsController, 'reschedule'])
        })
        .prefix('/bookings')
        .use(middleware.systemAdmin({ roles: ['ops_support'] }))

      // Services (U-30)
      router
        .group(() => {
          router.get('/', [AdminServicesController, 'index'])
          router.patch('/:id', [AdminServicesController, 'update'])
          router.post('/:id/status', [AdminServicesController, 'setStatus'])
        })
        .prefix('/services')
        .use(middleware.systemAdmin({ roles: ['moderator', 'ops_support'] }))

      // Payments & Refunds (U-30 + existing ops endpoints)
      router
        .group(() => {
          router.get('/', [AdminPaymentsController, 'index'])
          router
            .get('/needs-refund', [AdminController, 'listNeedsRefund'])
            .use(middleware.systemAdmin({ roles: ['finance_ops', 'ops_support'] }))
          router.get('/:id', [AdminPaymentsController, 'show'])
          router
            .post('/:id/refund', [AdminController, 'attemptRefund'])
            .use(middleware.systemAdmin({ roles: ['finance_ops'] }))
          router
            .post('/:id/notes', [AdminController, 'addRefundNote'])
            .use(middleware.systemAdmin({ roles: ['finance_ops', 'ops_support'] }))
        })
        .prefix('/payments')
        .use(middleware.systemAdmin({ roles: ['finance_ops', 'ops_support'] }))

      // Immutable Audit Logs (U-30)
      router.get('/audit', [AdminController, 'listAudit'])

      // Segmentation & Campaigns (U-34 / U-35)
      router
        .post('/segments/preview', [AdminCampaignsController, 'previewSegment'])
        .use(middleware.systemAdmin({ roles: ['ops_support', 'moderator'] }))

      router
        .group(() => {
          router.get('/', [AdminCampaignsController, 'listCampaigns'])
          router.post('/', [AdminCampaignsController, 'storeCampaign'])
          router.patch('/:id', [AdminCampaignsController, 'updateCampaign'])
          router.post('/:id/dry-run', [AdminCampaignsController, 'dryRunCampaign'])
          router.post('/:id/execute', [AdminCampaignsController, 'executeCampaign'])
        })
        .prefix('/campaigns')
        .use(middleware.systemAdmin({ roles: ['ops_support'] }))

      // Packages (U-34)
      router
        .group(() => {
          router.get('/', [AdminCampaignsController, 'listPackages'])
          router.post('/', [AdminCampaignsController, 'storePackage'])
          router.patch('/:id', [AdminCampaignsController, 'updatePackage'])
          router.delete('/:id', [AdminCampaignsController, 'destroyPackage'])
          router.post('/:id/grant', [AdminCampaignsController, 'grantPackage'])
        })
        .prefix('/packages')
        .use(middleware.systemAdmin({ roles: ['finance_ops', 'ops_support'] }))

      // Discounts (U-34)
      router
        .group(() => {
          router.get('/', [AdminCampaignsController, 'listDiscounts'])
          router.post('/', [AdminCampaignsController, 'storeDiscount'])
          router.patch('/:id', [AdminCampaignsController, 'updateDiscount'])
          router.delete('/:id', [AdminCampaignsController, 'destroyDiscount'])
        })
        .prefix('/discounts')
        .use(middleware.systemAdmin({ roles: ['finance_ops', 'ops_support'] }))

      // Notifications Broadcast (U-36)
      router
        .post('/notifications/broadcast', [NotificationsController, 'adminBroadcast'])
        .use(middleware.systemAdmin({ roles: ['ops_support', 'moderator'] }))

      // Reviews Moderation (U-36)
      router
        .group(() => {
          router.get('/', [ReviewsController, 'listAdmin'])
          router.post('/:id/moderate', [ReviewsController, 'moderate'])
        })
        .prefix('/reviews')
        .use(middleware.systemAdmin({ roles: ['moderator', 'ops_support'] }))

      // Support Tickets (U-36)
      router
        .group(() => {
          router.get('/', [SupportController, 'listAdmin'])
          router.post('/:id/reply', [SupportController, 'reply'])
        })
        .prefix('/support')
        .use(middleware.systemAdmin({ roles: ['ops_support'] }))

      // Banners (U-36)
      router
        .group(() => {
          router.get('/', [AdminConfigController, 'listBanners'])
          router.post('/', [AdminConfigController, 'createBanner'])
          router.patch('/:id', [AdminConfigController, 'updateBanner'])
          router.delete('/:id', [AdminConfigController, 'deleteBanner'])
        })
        .prefix('/banners')
        .use(middleware.systemAdmin({ roles: ['moderator', 'ops_support'] }))

      // Platform Settings (U-36)
      router
        .group(() => {
          router.get('/', [AdminConfigController, 'listSettings'])
          router.put('/', [AdminConfigController, 'upsertSetting'])
        })
        .prefix('/settings')
        .use(middleware.systemAdmin({ roles: ['super_admin'] }))

      // Reports & CSV Export (U-52)
      router
        .group(() => {
          router.get('/summary', [AdminReportsController, 'summary'])
          router.get('/export', [AdminReportsController, 'export'])
        })
        .prefix('/reports')
        .use(middleware.systemAdmin({ roles: ['finance_ops', 'ops_support', 'super_admin'] }))
    })
    .prefix('/admin')
    .use([middleware.auth(), middleware.systemAdmin()])
}
