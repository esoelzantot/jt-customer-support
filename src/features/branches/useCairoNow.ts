import { useEffect, useState } from 'react'
import { cairoMinutes } from './hours.ts'

/** Minutes since midnight in Cairo, kept current. */
export function useCairoNow() {
  const [now, setNow] = useState(() => cairoMinutes())
  useEffect(() => {
    const id = window.setInterval(() => setNow(cairoMinutes()), 20_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}
