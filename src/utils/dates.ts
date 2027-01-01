import type { ISODate, MonthKey } from '../types/finance'

const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_NAMES_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function getTodayISO(): ISODate {
  const now = new Date()
  return formatISODate(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

export function parseISODate(iso: ISODate): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number)
  return { year: y, month: m, day: d }
}

export function isValidISODate(raw: unknown): raw is ISODate {
  if (typeof raw !== 'string') return false
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false
  const { year, month, day } = parseISODate(raw)
  if (month < 1 || month > 12) return false
  if (day < 1 || day > daysInMonth(year, month)) return false
  return true
}

export function isValidMonthKey(raw: unknown): raw is MonthKey {
  if (typeof raw !== 'string') return false
  if (!/^\d{4}-\d{2}$/.test(raw)) return false
  const [, m] = raw.split('-').map(Number)
  return m >= 1 && m <= 12
}

export function formatISODate(year: number, month: number, day: number): ISODate {
  return `${year}-${pad2(month)}-${pad2(day)}`
}

export function toMonthKey(iso: ISODate): MonthKey {
  return iso.slice(0, 7)
}

export function parseMonthKey(monthKey: MonthKey): { year: number; month: number } {
  const [y, m] = monthKey.split('-').map(Number)
  return { year: y, month: m }
}

export function addMonths(monthKey: MonthKey, delta: number): MonthKey {
  const { year, month } = parseMonthKey(monthKey)
  const totalMonths = year * 12 + (month - 1) + delta
  const nextYear = Math.floor(totalMonths / 12)
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1
  return `${nextYear}-${pad2(nextMonth)}`
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export function clampDayOfMonth(year: number, month: number, day: number): number {
  return Math.max(1, Math.min(day, daysInMonth(year, month)))
}

export function addDays(iso: ISODate, days: number): ISODate {
  const { year, month, day } = parseISODate(iso)
  const dt = new Date(year, month - 1, day + days)
  return formatISODate(dt.getFullYear(), dt.getMonth() + 1, dt.getDate())
}

export function firstDayOfMonth(monthKey: MonthKey): ISODate {
  return `${monthKey}-01`
}

export function lastDayOfMonth(monthKey: MonthKey): ISODate {
  const { year, month } = parseMonthKey(monthKey)
  return formatISODate(year, month, daysInMonth(year, month))
}

export function getMonthSequence(startMonth: MonthKey, endMonth: MonthKey): MonthKey[] {
  if (startMonth > endMonth) return []
  const out: MonthKey[] = []
  let current = startMonth
  while (current <= endMonth) {
    out.push(current)
    current = addMonths(current, 1)
    if (out.length > 600) break
  }
  return out
}

export function diffMonths(fromMonth: MonthKey, toMonth: MonthKey): number {
  const a = parseMonthKey(fromMonth)
  const b = parseMonthKey(toMonth)
  return (b.year - a.year) * 12 + (b.month - a.month)
}

export function formatMonthLabel(monthKey: MonthKey, style: 'long' | 'short' | 'shortYear' = 'long'): string {
  const { year, month } = parseMonthKey(monthKey)
  if (style === 'short') return MONTH_NAMES_SHORT[month - 1]
  if (style === 'shortYear') return `${MONTH_NAMES_SHORT[month - 1]} '${String(year).slice(2)}`
  return `${MONTH_NAMES_LONG[month - 1]} ${year}`
}

export function formatShortDate(iso: ISODate): string {
  const { year, month, day } = parseISODate(iso)
  const currentYear = new Date().getFullYear()
  if (year === currentYear) {
    return `${MONTH_NAMES_SHORT[month - 1]} ${day}`
  }
  return `${MONTH_NAMES_SHORT[month - 1]} ${day}, ${year}`
}

export function daysBetweenISO(fromISO: ISODate, toISO: ISODate): number {
  const a = parseISODate(fromISO)
  const b = parseISODate(toISO)
  const utcA = Date.UTC(a.year, a.month - 1, a.day)
  const utcB = Date.UTC(b.year, b.month - 1, b.day)
  return Math.round((utcB - utcA) / 86_400_000)
}
