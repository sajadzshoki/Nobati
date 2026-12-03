import type { Weekday } from '#config/availability'
import availabilityConfig from '#config/availability'

export type DayAvailabilityStatus =
  'available' | 'fully-booked' | 'closed' | 'not-configured' | 'past' | 'unavailable'

export interface AvailabilityInterval {
  start: string
  end: string
}

export interface AvailabilityDay {
  weekday: Weekday
  enabled: boolean
  intervals: AvailabilityInterval[]
}

export interface LiveBookingWindow {
  startMinutes: number
  endMinutes: number
}

export interface TimeSlot {
  start: string
  end: string
  isAvailable: boolean
}

export function timeToMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

export function minutesToTime(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function intervalsOverlap(a: AvailabilityInterval, b: AvailabilityInterval): boolean {
  const as = timeToMinutes(a.start)!
  const ae = timeToMinutes(a.end)!
  const bs = timeToMinutes(b.start)!
  const be = timeToMinutes(b.end)!
  return as < be && bs < ae
}

/** Adjacent (touching) intervals are allowed; overlapping are not. */
export function validateIntervals(intervals: AvailabilityInterval[]): string | null {
  if (intervals.length > availabilityConfig.maxIntervalsPerDay) {
    return `بیش از ${availabilityConfig.maxIntervalsPerDay} بازه در یک روز مجاز نیست.`
  }
  const normalized = [...intervals].sort(
    (x, y) => timeToMinutes(x.start)! - timeToMinutes(y.start)!
  )
  for (const iv of normalized) {
    const s = timeToMinutes(iv.start)
    const e = timeToMinutes(iv.end)
    if (s === null || e === null) return 'فرمت ساعت نامعتبر است.'
    if (e <= s) return 'ساعت پایان باید بعد از ساعت شروع باشد.'
    if (e - s < availabilityConfig.minIntervalMinutes) {
      return `هر بازه باید حداقل ${availabilityConfig.minIntervalMinutes} دقیقه باشد.`
    }
  }
  for (let i = 0; i < normalized.length; i++) {
    for (let j = i + 1; j < normalized.length; j++) {
      if (intervalsOverlap(normalized[i], normalized[j])) {
        return 'بازه‌های هم‌پوشان مجاز نیستند.'
      }
    }
  }
  return null
}

export function activeIntervals(days: AvailabilityDay[], weekday: Weekday): AvailabilityInterval[] {
  const day = days.find((d) => d.weekday === weekday)
  if (!day || !day.enabled) return []
  return [...day.intervals].sort((a, b) => timeToMinutes(a.start)! - timeToMinutes(b.start)!)
}

/** Employee custom intervals must sit inside business intervals (real windows, not outer hull). */
export function employeeInsideBusiness(
  employeeDays: AvailabilityDay[],
  businessDays: AvailabilityDay[]
): Weekday[] {
  const conflicts: Weekday[] = []
  for (const weekday of availabilityConfig.weekdayOrder) {
    const emp = activeIntervals(employeeDays, weekday)
    const biz = activeIntervals(businessDays, weekday)
    if (emp.length === 0) continue
    if (biz.length === 0) {
      conflicts.push(weekday)
      continue
    }
    for (const e of emp) {
      const es = timeToMinutes(e.start)!
      const ee = timeToMinutes(e.end)!
      const covered = biz.some((b) => {
        const bs = timeToMinutes(b.start)!
        const be = timeToMinutes(b.end)!
        return es >= bs && ee <= be
      })
      if (!covered) conflicts.push(weekday)
    }
  }
  return [...new Set(conflicts)]
}

export function intersectIntervals(
  a: AvailabilityInterval[],
  b: AvailabilityInterval[]
): AvailabilityInterval[] {
  const out: AvailabilityInterval[] = []
  for (const x of a) {
    for (const y of b) {
      const start = Math.max(timeToMinutes(x.start)!, timeToMinutes(y.start)!)
      const end = Math.min(timeToMinutes(x.end)!, timeToMinutes(y.end)!)
      if (end - start >= availabilityConfig.minIntervalMinutes) {
        out.push({ start: minutesToTime(start), end: minutesToTime(end) })
      }
    }
  }
  return out.sort((p, q) => timeToMinutes(p.start)! - timeToMinutes(q.start)!)
}

export function buildSlots(params: {
  intervals: AvailabilityInterval[]
  durationMinutes: number
  bookings: LiveBookingWindow[]
  capacity: number
  stepMinutes?: number
}): TimeSlot[] {
  const step = params.stepMinutes ?? availabilityConfig.minuteStep
  const slots: TimeSlot[] = []
  for (const iv of params.intervals) {
    const start = timeToMinutes(iv.start)!
    const end = timeToMinutes(iv.end)!
    for (let t = start; t + params.durationMinutes <= end; t += step) {
      const slotEnd = t + params.durationMinutes
      const overlaps = params.bookings.filter((b) => t < b.endMinutes && b.startMinutes < slotEnd)
      const isAvailable = overlaps.length < params.capacity
      slots.push({
        start: minutesToTime(t),
        end: minutesToTime(slotEnd),
        isAvailable,
      })
    }
  }
  return slots
}

export function weekdayFromDateKey(dateKey: string, timezone: string): Weekday | null {
  // dateKey is YYYY-MM-DD in the business local calendar
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return null
  // Use noon UTC-offset-safe: construct via Intl in timezone
  const probe = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
  const weekdayName = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    timeZone: timezone,
  }).format(probe)
  const map: Record<string, Weekday> = {
    Saturday: 'saturday',
    Sunday: 'sunday',
    Monday: 'monday',
    Tuesday: 'tuesday',
    Wednesday: 'wednesday',
    Thursday: 'thursday',
    Friday: 'friday',
  }
  return map[weekdayName] ?? null
}

export function resourceKeyForEmployee(employeeId: string | null | undefined): string {
  return employeeId ? employeeId : 'business'
}
