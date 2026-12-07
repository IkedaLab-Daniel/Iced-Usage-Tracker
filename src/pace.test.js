import { describe, it, expect } from 'vitest'
import { nextReset, analyzePace, formatDuration } from './pace.js'

// Sat = 6, reset at 16:00 local
const SAT = 6
const TIME = '16:00'

describe('nextReset', () => {
  it('finds the upcoming Saturday 4 PM from a Sunday', () => {
    const now = new Date(2026, 11, 6, 10, 0) // Sun Dec 6 2026, 10:00
    const r = nextReset(SAT, TIME, now)
    expect(r.getDay()).toBe(6)
    expect(r.getDate()).toBe(12)
    expect(r.getHours()).toBe(16)
  })

  it('rolls to next week when it is Saturday after the reset time', () => {
    const now = new Date(2026, 11, 12, 17, 0) // Sat Dec 12, 17:00
    expect(nextReset(SAT, TIME, now).getDate()).toBe(19)
  })

  it('uses today when it is Saturday before the reset time', () => {
    const now = new Date(2026, 11, 12, 15, 0)
    expect(nextReset(SAT, TIME, now).getDate()).toBe(12)
  })
})

describe('analyzePace', () => {
  // Window: Sat Dec 5 16:00 -> Sat Dec 12 16:00
  it('12% one day in is slightly ahead but still OK', () => {
    const now = new Date(2026, 11, 6, 16, 0) // exactly 1/7 elapsed (~14.3%)
    const r = analyzePace({ usage: 12, dayOfWeek: SAT, time: TIME, now })
    expect(r.expected).toBeCloseTo(100 / 7, 1)
    expect(r.projected).toBeCloseTo(84, 0)
    expect(r.status).toBe('ok')
    expect(r.runOutAt).toBeNull()
  })

  it('warns when on pace to run out before reset', () => {
    const now = new Date(2026, 11, 6, 16, 0) // 1/7 elapsed
    const r = analyzePace({ usage: 30, dayOfWeek: SAT, time: TIME, now })
    expect(r.status).toBe('warn')
    expect(r.projected).toBeCloseTo(210, 0)
    expect(r.runOutAt).toBeInstanceOf(Date)
    expect(r.runOutAt < r.reset).toBe(true)
  })

  it('flags "close" between 85% and 100% projected', () => {
    const now = new Date(2026, 11, 9, 4, 0) // 3.5 days in = 50%
    const r = analyzePace({ usage: 46, dayOfWeek: SAT, time: TIME, now })
    expect(r.status).toBe('close')
  })

  it('only cautions (not warns) on a small overshoot early in the week', () => {
    const now = new Date(2026, 11, 6, 10, 35) // ~11% elapsed
    const r = analyzePace({ usage: 12, dayOfWeek: SAT, time: TIME, now })
    expect(r.projected).toBeGreaterThan(100)
    expect(r.status).toBe('close')
  })

  it('warns on a small overshoot late in the week', () => {
    const now = new Date(2026, 11, 11, 4, 0) // ~79% elapsed
    const r = analyzePace({ usage: 85, dayOfWeek: SAT, time: TIME, now })
    expect(r.status).toBe('warn')
  })

  it('treats the first few hours as too early to judge', () => {
    const now = new Date(2026, 11, 5, 18, 0) // 2h into window
    const r = analyzePace({ usage: 3, dayOfWeek: SAT, time: TIME, now })
    expect(r.status).toBe('early')
  })

  it('reports reached at 100%', () => {
    const now = new Date(2026, 11, 8, 12, 0)
    const r = analyzePace({ usage: 100, dayOfWeek: SAT, time: TIME, now })
    expect(r.status).toBe('reached')
  })

  it('computes a daily budget for the rest of the week', () => {
    const now = new Date(2026, 11, 8, 16, 0) // 4 days left
    const r = analyzePace({ usage: 40, dayOfWeek: SAT, time: TIME, now })
    expect(r.dailyBudget).toBeCloseTo(15, 5)
  })
})

describe('formatDuration', () => {
  it('formats days/hours/minutes', () => {
    expect(formatDuration(26 * 3600e3)).toBe('1d 2h')
    expect(formatDuration(90 * 60e3)).toBe('1h 30m')
    expect(formatDuration(5 * 60e3)).toBe('5m')
  })
})
