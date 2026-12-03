import type { Weekday } from '#config/availability'
import availabilityConfig from '#config/availability'
import {
  activeIntervals,
  intersectIntervals,
  type AvailabilityDay,
} from '#services/availability/availability_engine'

export interface ScheduleSummaryLine {
  label: string
  value: string
  muted?: boolean
}

export interface ScheduleSummary {
  lines: ScheduleSummaryLine[]
  openDays: number
  intervalCount: number
  headline: string
  timezone: string
}

export const WEEKDAY_LABELS_FA: Record<Weekday, string> = {
  saturday: 'شنبه',
  sunday: 'یک‌شنبه',
  monday: 'دوشنبه',
  tuesday: 'سه‌شنبه',
  wednesday: 'چهارشنبه',
  thursday: 'پنج‌شنبه',
  friday: 'جمعه',
}

export function weekdayLabelFa(weekday: Weekday): string {
  return WEEKDAY_LABELS_FA[weekday] ?? weekday
}

/** «شنبه، یک‌شنبه و جمعه» — short Persian list for note/conflict messages. */
export function listFa(items: string[]): string {
  if (items.length === 0) return ''
  if (items.length === 1) return `«${items[0]}»`
  return `${items
    .slice(0, -1)
    .map((i) => `«${i}»`)
    .join('، ')} و «${items[items.length - 1]}»`
}

function daySignature(intervals: { start: string; end: string }[]): string {
  return intervals.map((i) => `${i.start}-${i.end}`).join('|')
}

function formatIntervalFa(interval: { start: string; end: string }, separator = ' — '): string {
  return `${interval.start}${separator}${interval.end}`
}

function rangeLabel(order: readonly Weekday[], first: number, last: number): string {
  if (first === last) return weekdayLabelFa(order[first]!)
  if (last - first === 1) {
    return `${weekdayLabelFa(order[first]!)} و ${weekdayLabelFa(order[last]!)}`
  }
  return `${weekdayLabelFa(order[first]!)} تا ${weekdayLabelFa(order[last]!)}`
}

/**
 * One readable sentence per business/employee schedule — the same algorithm
 * the frontend mock uses (`app/utils/schedule-summary.ts`), ported so both
 * sides describe "5 days · 09:00–18:00" identically.
 */
export function buildScheduleSummary(days: AvailabilityDay[], timezone: string): ScheduleSummary {
  const order = availabilityConfig.weekdayOrder
  const shape = order.map((weekday) => {
    const intervals = activeIntervals(days, weekday)
    return { weekday, open: intervals.length > 0, intervals }
  })

  const lines: ScheduleSummaryLine[] = []
  let index = 0
  while (index < shape.length) {
    const current = shape[index]!
    let end = index
    while (
      end + 1 < shape.length &&
      shape[end + 1]!.open === current.open &&
      daySignature(shape[end + 1]!.intervals) === daySignature(current.intervals)
    ) {
      end += 1
    }
    const label = rangeLabel(order, index, end)
    if (!current.open) {
      lines.push({ label, value: 'تعطیل', muted: true })
    } else {
      lines.push({ label, value: current.intervals.map((i) => formatIntervalFa(i)).join('، ') })
    }
    index = end + 1
  }

  const openDays = shape.filter((d) => d.open).length
  const intervalCount = shape.reduce((sum, d) => sum + d.intervals.length, 0)
  const signatures = new Set(shape.filter((d) => d.open).map((d) => daySignature(d.intervals)))
  const single = signatures.size === 1 ? shape.find((d) => d.open) : undefined

  const headline =
    openDays === 0
      ? 'در هیچ روزی باز نیست'
      : single && single.intervals.length === 1
        ? `${openDays} روز · ${formatIntervalFa(single.intervals[0]!, '–')}`
        : `${openDays} روز · ${intervalCount} بازه زمانی`

  return { lines, openDays, intervalCount, headline, timezone }
}

/** Per-weekday intersection of two schedules — "what actually applies". */
export function intersectDays(a: AvailabilityDay[], b: AvailabilityDay[]): AvailabilityDay[] {
  return availabilityConfig.weekdayOrder.map((weekday) => {
    const intervals = intersectIntervals(activeIntervals(a, weekday), activeIntervals(b, weekday))
    return { weekday, enabled: intervals.length > 0, intervals }
  })
}
