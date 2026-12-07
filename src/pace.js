const HOUR = 60 * 60 * 1000

/**
 * Next occurrence (strictly after `now`) of the weekly reset, in local time.
 * dayOfWeek: 0 = Sunday ... 6 = Saturday. time: "HH:MM" (24h).
 */
export function nextReset(dayOfWeek, time, now = new Date()) {
  const [h, m] = time.split(':').map(Number)
  const d = new Date(now)
  d.setHours(h, m, 0, 0)
  d.setDate(d.getDate() + ((dayOfWeek - now.getDay() + 7) % 7))
  if (d <= now) d.setDate(d.getDate() + 7)
  return d
}

/**
 * Compare actual usage with a steady (linear) pace across the 7-day window.
 *
 * Status:
 *   'reached'  – already at/over 100%
 *   'early'    – window just started; projection unreliable
 *   'ok'       – projected to finish the week at <= 85%
 *   'close'    – projected 85–100% (or up to 115% in the first half of the week)
 *   'warn'     – projected to run out before the reset
 */
export function analyzePace({ usage, dayOfWeek, time, now = new Date() }) {
  const reset = nextReset(dayOfWeek, time, now)
  const start = new Date(reset)
  start.setDate(start.getDate() - 7) // calendar math keeps DST correct
  const windowMs = reset - start
  const elapsedMs = now - start
  const remainingMs = reset - now

  const elapsedFrac = elapsedMs / windowMs
  const expected = elapsedFrac * 100 // usage % if spread evenly
  const projected = elapsedFrac > 0 ? usage / elapsedFrac : 0
  const remainingDays = remainingMs / (24 * HOUR)
  const dailyBudget = remainingDays > 0 ? Math.max(0, 100 - usage) / remainingDays : 0

  // When would 100% be hit at the current average rate?
  let runOutAt = null
  if (usage > 0 && usage < 100) {
    const msPerPct = elapsedMs / usage
    runOutAt = new Date(now.getTime() + (100 - usage) * msPerPct)
    if (runOutAt >= reset) runOutAt = null
  }

  let status
  if (usage >= 100) status = 'reached'
  else if (elapsedMs < 6 * HOUR && usage < 25) status = 'early'
  else if (projected <= 85) status = 'ok'
  else if (projected <= 100) status = 'close'
  // Early in the week usage is bursty, so a small overshoot is only a caution.
  else if (projected <= 115 && elapsedFrac < 0.5) status = 'close'
  else status = 'warn'

  return {
    reset,
    start,
    remainingMs,
    elapsedFrac,
    expected,
    projected,
    dailyBudget,
    runOutAt,
    status,
  }
}

export function formatDuration(ms) {
  const totalMin = Math.max(0, Math.round(ms / 60000))
  const d = Math.floor(totalMin / 1440)
  const h = Math.floor((totalMin % 1440) / 60)
  const m = totalMin % 60
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}
