export const DAY = 24 * 60

/** "9:30am : 5:30 PM", "from 6 am to 11 pm", "9:00 TO 18:00", "8:00 AM : 12:00 AM" → minutes from midnight. */
export function parseHours(text: string): [number, number] | null {
  const times = [...text.matchAll(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/gi)]
  if (times.length !== 2) return null
  const [open, close] = times.map(([, h, m, half]) => {
    const hour = Number(h)
    if (hour > (half ? 12 : 24) || Number(m ?? 0) > 59) return NaN
    return (half ? (hour % 12) + (half.toLowerCase() === 'pm' ? 12 : 0) : hour) * 60 + Number(m ?? 0)
  })
  const end = close === 0 ? DAY : close
  return open >= 0 && end > open && end <= DAY ? [open, end] : null
}

/** 570 → "9:30 ص" */
export function clock(minutes: number, am = 'ص', pm = 'م') {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? am : pm}`
}

const cairo = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export function cairoMinutes(at = new Date()) {
  const [h, m] = cairo.format(at).split(':').map(Number)
  return h * 60 + m
}

export const isOpenAt = (hours: [number, number], now: number) => now >= hours[0] && now < hours[1]
