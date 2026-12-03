import { test } from '@japa/runner'
import {
  buildSlots,
  employeeInsideBusiness,
  intervalsOverlap,
  validateIntervals,
  type AvailabilityDay,
} from '#services/availability/availability_engine'
import { normalizeIranianMobile } from '#utils/phone'

test.group('Phone normalization', () => {
  test('accepts persian digits and +98', ({ assert }) => {
    assert.equal(normalizeIranianMobile('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789')
    assert.equal(normalizeIranianMobile('+989123456789'), '09123456789')
    assert.isNull(normalizeIranianMobile('12345'))
  })
})

test.group('Availability engine', () => {
  test('rejects overlapping intervals but allows adjacent', ({ assert }) => {
    assert.isNotNull(
      validateIntervals([
        { start: '09:00', end: '12:00' },
        { start: '11:00', end: '14:00' },
      ])
    )
    assert.isNull(
      validateIntervals([
        { start: '09:00', end: '12:00' },
        { start: '12:00', end: '14:00' },
      ])
    )
    assert.isTrue(
      intervalsOverlap({ start: '09:00', end: '12:00' }, { start: '11:00', end: '13:00' })
    )
  })

  test('rejects end before start', ({ assert }) => {
    assert.isNotNull(validateIntervals([{ start: '18:00', end: '09:00' }]))
  })

  test('employee override must sit inside business windows', ({ assert }) => {
    const business: AvailabilityDay[] = [
      {
        weekday: 'saturday',
        enabled: true,
        intervals: [
          { start: '09:00', end: '13:00' },
          { start: '15:00', end: '19:00' },
        ],
      },
    ]
    const bad: AvailabilityDay[] = [
      {
        weekday: 'saturday',
        enabled: true,
        intervals: [{ start: '09:00', end: '19:00' }],
      },
    ]
    assert.deepEqual(employeeInsideBusiness(bad, business), ['saturday'])
  })

  test('capacity blocks overlapping slots', ({ assert }) => {
    const slots = buildSlots({
      intervals: [{ start: '09:00', end: '12:00' }],
      durationMinutes: 60,
      capacity: 1,
      bookings: [{ startMinutes: 9 * 60, endMinutes: 10 * 60 }],
      stepMinutes: 60,
    })
    const nine = slots.find((s) => s.start === '09:00')
    const ten = slots.find((s) => s.start === '10:00')
    assert.isFalse(nine?.isAvailable)
    assert.isTrue(ten?.isAvailable)
  })

  test('capacity 2 allows one overlap', ({ assert }) => {
    const slots = buildSlots({
      intervals: [{ start: '09:00', end: '11:00' }],
      durationMinutes: 60,
      capacity: 2,
      bookings: [{ startMinutes: 9 * 60, endMinutes: 10 * 60 }],
      stepMinutes: 60,
    })
    assert.isTrue(slots.find((s) => s.start === '09:00')?.isAvailable)
  })
})
