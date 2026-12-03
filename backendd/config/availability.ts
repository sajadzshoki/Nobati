const availabilityConfig = {
  weekdayOrder: [
    'saturday',
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
  ] as const,
  maxIntervalsPerDay: 4,
  minuteStep: 15,
  minIntervalMinutes: 15,
  horizonDays: 14,
  defaultTimezone: 'Asia/Tehran',
} as const

export type Weekday = (typeof availabilityConfig.weekdayOrder)[number]

export default availabilityConfig
