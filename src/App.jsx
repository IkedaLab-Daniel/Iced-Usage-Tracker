import { useEffect, useMemo, useState } from 'react'
import { analyzePace, formatDuration } from './pace.js'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const STORAGE_KEY = 'claude-usage-pace'

const STATUS = {
  early: { label: 'Too early to tell', tone: 'neutral' },
  ok: { label: 'On track', tone: 'good' },
  close: { label: 'Slightly ahead', tone: 'caution' },
  warn: { label: 'Slow down', tone: 'bad' },
  reached: { label: 'Limit reached', tone: 'bad' },
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved) return saved
  } catch {}
  return { dayOfWeek: 6, time: '16:00', usage: 12 }
}

const fmtWhen = (d) =>
  d.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  const update = (patch) => setSettings((s) => ({ ...s, ...patch }))
  const usage = Math.min(100, Math.max(0, Number(settings.usage) || 0))
  const r = useMemo(
    () => analyzePace({ usage, dayOfWeek: settings.dayOfWeek, time: settings.time, now }),
    [usage, settings.dayOfWeek, settings.time, now],
  )
  const s = STATUS[r.status]
  const diff = usage - r.expected

  return (
    <main className="wrap">
      <header>
        <h1>Claude usage pace</h1>
        <p className="sub">Is your weekly usage on track to last until the reset?</p>
      </header>

      <section className="card inputs">
        <label>
          <span>Weekly limit resets</span>
          <div className="row">
            <select
              value={settings.dayOfWeek}
              onChange={(e) => update({ dayOfWeek: Number(e.target.value) })}
            >
              {DAYS.map((d, i) => (
                <option key={d} value={i}>{d}</option>
              ))}
            </select>
            <input
              type="time"
              value={settings.time}
              onChange={(e) => e.target.value && update({ time: e.target.value })}
            />
          </div>
        </label>

        <label>
          <span>Current weekly usage</span>
          <div className="row">
            <input
              type="range"
              min="0"
              max="100"
              value={usage}
              onChange={(e) => update({ usage: Number(e.target.value) })}
            />
            <div className="pct-input">
              <input
                type="number"
                min="0"
                max="100"
                value={settings.usage}
                onChange={(e) => update({ usage: e.target.value })}
              />
              <span>%</span>
            </div>
          </div>
        </label>
      </section>

      <section className={`card verdict tone-${s.tone}`}>
        <div className="badge">{s.label}</div>
        <p className="headline">{headline(r, usage, diff)}</p>

        <div className="bar" aria-label="Usage versus steady pace">
          <div className="fill" style={{ width: `${usage}%` }} />
          <div className="marker" style={{ left: `${r.expected}%` }}>
            <span>pace {r.expected.toFixed(0)}%</span>
          </div>
        </div>
        <div className="bar-legend">
          <span>0%</span>
          <span>100%</span>
        </div>
      </section>

      <section className="stats">
        <Stat label="Resets in" value={formatDuration(r.remainingMs)} hint={fmtWhen(r.reset)} />
        <Stat label="Week elapsed" value={`${(r.elapsedFrac * 100).toFixed(0)}%`} hint="steady-pace target" />
        <Stat
          label="Projected at reset"
          value={r.status === 'early' ? '—' : `${Math.round(r.projected)}%`}
          hint="at your current rate"
        />
        <Stat
          label="Daily budget left"
          value={`${r.dailyBudget.toFixed(1)}%`}
          hint="per day to last the week"
        />
      </section>

      <footer>
        Pace assumes usage spread evenly across the 7-day window. Check your current % in
        Claude under Settings → Usage, then update it here. Values are saved in this browser.
      </footer>
    </main>
  )
}

function headline(r, usage, diff) {
  const ahead = Math.abs(diff).toFixed(0)
  switch (r.status) {
    case 'reached':
      return `You've hit your weekly limit. It resets ${fmtWhen(r.reset)}.`
    case 'early':
      return `The week just started — check back in a few hours for a reliable projection.`
    case 'ok':
      return diff <= 0
        ? `${usage}% is fine — you're ${ahead} pts under a steady pace.`
        : `${usage}% is fine — slightly ahead of pace, but projected to finish around ${Math.round(r.projected)}%.`
    case 'close':
      if (r.projected > 100)
        return `${usage}% is a bit ahead of pace (on track for ~${Math.round(r.projected)}%). Not a problem yet — ease to ≤ ${r.dailyBudget.toFixed(1)}%/day and you'll make it.`
      return `You're projected to finish around ${Math.round(r.projected)}%. Fine if you ease off a little; aim for ≤ ${r.dailyBudget.toFixed(1)}%/day.`
    case 'warn':
      return r.runOutAt
        ? `At this rate you'll hit 100% around ${fmtWhen(r.runOutAt)} — ${formatDuration(r.reset - r.runOutAt)} before the reset. Keep it to ${r.dailyBudget.toFixed(1)}%/day to make it.`
        : `You're ahead of pace. Keep it to ${r.dailyBudget.toFixed(1)}%/day to make it to the reset.`
  }
}

function Stat({ label, value, hint }) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-hint">{hint}</div>
    </div>
  )
}
