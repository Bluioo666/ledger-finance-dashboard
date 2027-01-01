const standardFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const wholeDollarFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const compactFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
})

export function formatCurrency(
  cents: number,
  opts?: { showSign?: boolean; compact?: boolean; hideDecimalsWhenWhole?: boolean },
): string {
  const safeCents = Object.is(cents, -0) ? 0 : Math.round(cents)
  const isNegative = safeCents < 0
  const absDollars = Math.abs(safeCents) / 100

  let formatted: string
  if (opts?.compact) {
    formatted = compactFormatter.format(absDollars)
  } else if (opts?.hideDecimalsWhenWhole && safeCents % 100 === 0) {
    formatted = wholeDollarFormatter.format(absDollars)
  } else {
    formatted = standardFormatter.format(absDollars)
  }

  if (isNegative) return `-${formatted}`
  if (opts?.showSign && safeCents > 0) return `+${formatted}`
  return formatted
}

export function centsToInputValue(cents: number): string {
  if (!Number.isFinite(cents)) return '0.00'
  return (Math.round(cents) / 100).toFixed(2)
}

/**
 * Parses a user-entered dollar string into integer cents.
 * Supports optional leading $, commas, spaces, and optional minus sign (when allowNegative is true).
 * Returns null if the input is empty or invalid.
 */
export function parseDollarsToCents(raw: string, opts?: { allowNegative?: boolean }): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, '')
  if (!cleaned) return null
  if (!/^-?\d*(\.\d{0,2})?$/.test(cleaned)) return null
  if (cleaned === '-' || cleaned === '.' || cleaned === '-.') return null

  const value = Number(cleaned)
  if (!Number.isFinite(value)) return null

  const cents = Math.round(value * 100)
  if (!opts?.allowNegative && cents < 0) return null
  return Object.is(cents, -0) ? 0 : cents
}

/**
 * Parses an inline budget assignment expression supporting direct entry (e.g. "250", "250.50", "-20")
 * or relative adjustment (e.g. "+50", "-25").
 */
export function parseAssignmentInput(raw: string, currentCents: number): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return 0
  if (trimmed.startsWith('+') || trimmed.startsWith('-')) {
    const delta = parseDollarsToCents(trimmed, { allowNegative: true })
    if (delta === null) return null
    return Math.max(0, currentCents + delta)
  }
  return parseDollarsToCents(trimmed, { allowNegative: false })
}
