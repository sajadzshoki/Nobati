import { test } from '@japa/runner'
import fs from 'node:fs'
import path from 'node:path'
import { DateTime } from 'luxon'
import { escapeCsvCell, rowsToCsv } from '#controllers/admin_reports_controller'
import { toBookingDto, toBusinessDto } from '#transformers/domain_transformers'
import type Business from '#models/business'
import type Booking from '#models/booking'

test.group('Wave 8 M6 — CSV sanitization, DTO policy fields & seeder hygiene', () => {
  test('escapeCsvCell neutralizes spreadsheet formula-injection prefixes', ({ assert }) => {
    assert.equal(
      escapeCsvCell('=CMD|"/C calc"!A0'),
      '\'=CMD|"/C calc"!A0'.replace(/"/g, '""').replace(/^/, '"').replace(/$/, '"')
    )
    assert.equal(escapeCsvCell('+1+1'), "'+1+1")
    assert.equal(escapeCsvCell('-100'), "'-100")
    assert.equal(escapeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)")
    assert.equal(escapeCsvCell('\t123'), "'\t123")
    assert.equal(escapeCsvCell('normal-text'), 'normal-text')
    assert.equal(escapeCsvCell('a,b'), '"a,b"')

    const csv = rowsToCsv(['col1', 'col2'], [['=HYPERLINK("http://x","y")', 'ok']])
    assert.isTrue(csv.startsWith('\uFEFFcol1,col2\r\n'))
    assert.include(csv, `"'=HYPERLINK(""http://x"",""y"")"`)
  })

  test('toBusinessDto and toBookingDto expose cancelMinMinutesBeforeStart & bookingHorizonDays', ({
    assert,
  }) => {
    const now = DateTime.now()
    const fakeBusiness = {
      id: 'biz_1',
      slug: 'salon-1',
      name: 'سالن نمونه',
      categoryId: 'cat_1',
      description: 'توضیح',
      phone: null,
      city: 'تهران',
      district: 'ونک',
      street: null,
      geoLat: null,
      geoLng: null,
      coverImageUrl: null,
      logoUrl: null,
      gallery: [],
      ratingAverage: '4.8',
      ratingCount: 5,
      isVerified: true,
      status: 'active',
      cancelMinMinutesBeforeStart: 240,
      createdAt: now,
    } as unknown as Business

    const bizDto = toBusinessDto(fakeBusiness)
    assert.equal(bizDto.cancelMinMinutesBeforeStart, 240)
    assert.isAbove(bizDto.bookingHorizonDays, 0)

    const fakeBooking = {
      id: 'bk_1',
      customerId: 'usr_1',
      businessId: 'biz_1',
      serviceId: 'svc_1',
      employeeId: null,
      startAt: now.plus({ days: 1 }),
      endAt: now.plus({ days: 1, minutes: 45 }),
      status: 'confirmed',
      priceToman: 200_000,
      serviceNameSnapshot: 'کوتاهی',
      serviceDurationSnapshot: 45,
      employeeNameSnapshot: null,
      notes: null,
      cancelledBy: null,
      cancellationReason: null,
      paymentStatus: 'paid',
      createdAt: now,
    } as unknown as Booking

    const bkDto = toBookingDto(fakeBooking, {
      businessName: 'سالن نمونه',
      cancelMinMinutesBeforeStart: 240,
    })
    assert.equal(bkDto.cancelMinMinutesBeforeStart, 240)
  })

  test('main_seeder links EmployeeService and uses local static SVG assets', ({ assert }) => {
    const seederSrc = fs.readFileSync(
      path.resolve(import.meta.dirname, '../../database/seeders/main_seeder.ts'),
      'utf8'
    )
    assert.include(seederSrc, 'EmployeeService')
    assert.notInclude(seederSrc, 'images.unsplash.com')
    assert.include(seederSrc, '/images/demo-cover.svg')
  })
})
