import { useEffect, useState } from 'react'

/** `copied` holds the key of whatever was copied last, for a moment. */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  useEffect(() => {
    if (!copied) return
    const id = window.setTimeout(() => setCopied(null), 1600)
    return () => window.clearTimeout(id)
  }, [copied])
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
    } catch (e) {
      console.error('[copy]', e)
    }
  }
  return { copied, copy }
}
