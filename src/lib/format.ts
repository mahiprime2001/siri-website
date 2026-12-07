import { format, parseISO } from 'date-fns'

export function fmtMoney(n: number | null | undefined): string {
  const v = Number(n ?? 0)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(v)
}

export function fmtDate(s: string | null | undefined, withTime = true): string {
  if (!s) return '—'
  try {
    const d = typeof s === 'string' ? parseISO(s) : new Date(s)
    return format(d, withTime ? 'dd MMM yyyy, hh:mm a' : 'dd MMM yyyy')
  } catch {
    return '—'
  }
}

export function fmtDateInput(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}

/** "Siri Art Jewellery - Kurnool" -> "Kurnool", "Sharanya Arts Jewelry - Kurnool South" -> "Kurnool South". */
export function shopName(name: string | null | undefined, code = ''): string {
  const full = (name ?? '').trim()
  const cut = full.replace(/^.*?jewel+e?ry\s*[-–:]?\s*/i, '').trim()
  return cut || code || full
}

/** ₹1,250 (no ".00"). */
export function rupees(n: number | null | undefined): string {
  return fmtMoney(n).replace(/\.00$/, '')
}

/** "2026-12-07T20:55:52" -> "8:55 pm". */
export function fmtTime(at: string | null | undefined): string {
  if (!at) return ''
  try {
    return format(parseISO(at), 'h:mm a').toLowerCase()
  } catch {
    return ''
  }
}

/** "2026-12-07T20:55:52" -> "7 Dec, 8:55 pm" (or "8:55 pm" when only one day is shown). */
export function fmtWhen(at: string | null | undefined, withDay = true): string {
  if (!at) return ''
  try {
    const d = parseISO(at)
    return withDay ? `${format(d, 'd MMM')}, ${format(d, 'h:mm a').toLowerCase()}` : format(d, 'h:mm a').toLowerCase()
  } catch {
    return ''
  }
}
