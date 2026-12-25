'use client'
import { useState } from 'react'
import { decimal, loose } from '@/lib/format'

/** A number box that lets people type "1.5" in peace: the text is theirs while typing, tidied when they leave the box. */
export function QtyInput({ value, onChange, unit = 'kg', label = 'Quantity', places, className }: {
  value: number; onChange: (n: number) => void; unit?: string; label?: string; places?: number; className?: string
}) {
  const [text, setText] = useState<string | null>(null)
  const dp = places ?? (loose(unit) ? 3 : 0)
  return <input value={text ?? String(value)} inputMode={dp ? 'decimal' : 'numeric'} aria-label={label} className={className}
    onFocus={(e) => e.target.select()} onBlur={() => setText(null)}
    onChange={(e) => { const t = e.target.value.replace(dp ? /[^\d.]/g : /\D/g, ''); setText(t); const n = decimal(t, dp); if (n > 0 || places) onChange(n) }} />
}
