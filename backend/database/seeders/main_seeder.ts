import { BaseSeeder } from '@adonisjs/lucid/seeders'
import env from '#start/env'
import { DateTime } from 'luxon'
import User from '#models/user'
import BusinessCategory from '#models/business_category'
import Business from '#models/business'
import Service from '#models/service'
import Employee from '#models/employee'
import EmployeeService from '#models/employee_service'
import BusinessMember from '#models/business_member'
import BusinessAvailability from '#models/business_availability'
import Banner from '#models/banner'
import { newId } from '#utils/id'
import { normalizeIranianMobile } from '#utils/phone'

/**
 * Development seed — idempotent find-or-create. Safe to re-run.
 * Does not create live payments or OTP challenges.
 */
export default class MainSeeder extends BaseSeeder {
  async run() {
    const adminPhone =
      normalizeIranianMobile(env.get('SYSTEM_ADMIN_PHONES')?.split(',')[0]?.trim() || '') ||
      '09120000000'
    const ownerPhone = '09121111111'
    const customerPhone = '09123333333'

    const admin = await this.ensureUser(adminPhone, 'مدیر', 'سیستم', true)
    const owner = await this.ensureUser(ownerPhone, 'مالک', 'نمونه', false)
    await this.ensureUser(customerPhone, 'مشتری', 'نمونه', false)

    let category = await BusinessCategory.findBy('slug', 'barber')
    if (!category) {
      category = await BusinessCategory.create({
        id: newId(),
        slug: 'barber',
        name: 'آرایشگاه',
        icon: 'i-lucide-scissors',
        sortOrder: 1,
      })
    } else if (category.icon === 'scissors' || !category.icon?.startsWith('i-')) {
      // Align with Nuxt UI / Lucide icon names expected by the frontend.
      category.icon = 'i-lucide-scissors'
      await category.save()
    }

    const demoCover = '/images/demo-cover.svg'
    const demoGallery = ['/images/demo-gallery.svg']

    let business = await Business.findBy('slug', 'demo-barber')
    if (!business) {
      business = await Business.create({
        id: newId(),
        slug: 'demo-barber',
        name: 'آرایشگاه نمونه نوبتی',
        categoryId: category.id,
        description: 'کسب‌وکار نمونه برای توسعه',
        phone: ownerPhone,
        city: 'تهران',
        district: 'ونک',
        street: null,
        geoLat: '35.7575',
        geoLng: '51.4095',
        coverImageUrl: demoCover,
        logoUrl: null,
        gallery: demoGallery,
        ratingAverage: '4.5',
        ratingCount: 12,
        isVerified: true,
        status: 'active',
        ownerUserId: owner.id,
        timezone: 'Asia/Tehran',
        concurrentCapacity: 1,
        paymentMode: 'online_zarinpal',
        cancelMinMinutesBeforeStart: null,
        isFeatured: true,
        isPopular: true,
        deletedAt: null,
      })
    } else if (!business.coverImageUrl) {
      // Existing API-mode DBs were seeded without cover/gallery — backfill once.
      business.coverImageUrl = demoCover
      business.gallery = demoGallery
      await business.save()
    }

    const existingMember = await BusinessMember.query()
      .where('business_id', business.id)
      .where('user_id', owner.id)
      .where('role', 'owner')
      .first()
    if (!existingMember) {
      await BusinessMember.create({
        id: newId(),
        businessId: business.id,
        userId: owner.id,
        role: 'owner',
        employeeId: null,
      })
    }

    let service = await Service.query()
      .where('business_id', business.id)
      .where('name', 'کوتاهی مو')
      .first()
    if (!service) {
      service = await Service.create({
        id: newId(),
        businessId: business.id,
        name: 'کوتاهی مو',
        description: null,
        priceToman: 250_000,
        durationMinutes: 45,
        status: 'active',
        paymentMode: 'inherit',
        deletedAt: null,
      })
    }

    let employee = await Employee.query()
      .where('business_id', business.id)
      .where('first_name', 'علی')
      .first()
    if (!employee) {
      employee = await Employee.create({
        id: newId(),
        businessId: business.id,
        userId: null,
        firstName: 'علی',
        lastName: 'رضایی',
        title: 'آرایشگر',
        phone: null,
        avatarUrl: null,
        status: 'active',
        deletedAt: null,
      })
    }

    const existingEmployeeService = await EmployeeService.query()
      .where('employee_id', employee.id)
      .where('service_id', service.id)
      .first()
    if (!existingEmployeeService) {
      await EmployeeService.create({
        id: newId(),
        employeeId: employee.id,
        serviceId: service.id,
      })
    }

    const avail = await BusinessAvailability.findBy('business_id', business.id)
    if (!avail) {
      const days = [
        'saturday',
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
      ].map((weekday) => ({
        weekday,
        enabled: weekday !== 'friday',
        intervals: weekday === 'friday' ? [] : [{ start: '09:00', end: '18:00' }],
      }))
      await BusinessAvailability.create({
        id: newId(),
        businessId: business.id,
        timezone: 'Asia/Tehran',
        days,
      })
    }

    const existingBanners = await Banner.query().limit(1)
    if (existingBanners.length === 0) {
      await Banner.create({
        id: newId(),
        imageUrl: '/images/banners/nobati-promo.png',
        title: 'نوبتت رو آنلاین و بی‌معطلی رزرو کن',
        linkUrl: '/search',
        placement: 'home_top',
        sortOrder: 1,
        isActive: true,
      })
    }

    // Touch admin so seed logs are useful; flag already set in ensureUser.
    void admin
    void DateTime.now()
  }

  private async ensureUser(
    phone: string,
    firstName: string,
    lastName: string,
    isSystemAdmin: boolean
  ) {
    let user = await User.findBy('phone', phone)
    if (!user) {
      user = await User.create({
        id: newId(),
        phone,
        firstName,
        lastName,
        avatarUrl: null,
        avatarStorageKey: null,
        isSystemAdmin,
      })
    } else if (isSystemAdmin && !user.isSystemAdmin) {
      user.isSystemAdmin = true
      await user.save()
    }
    return user
  }
}
