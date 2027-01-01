import type { FinanceState, ISODate, RecurrenceFrequency, RecurringRule, Transaction } from '../types/finance'
import {
  addDays,
  clampDayOfMonth,
  firstDayOfMonth,
  formatISODate,
  parseISODate,
  toMonthKey,
} from '../utils/dates'
import { createId } from '../utils/ids'

export interface RecurringOccurrence {
  rule: RecurringRule
  date: ISODate
  occurrenceKey: string
}

export function makeOccurrenceKey(ruleId: string, date: ISODate): string {
  return `${ruleId}:${date}`
}

function advanceMonthAnchored(
  startYear: number,
  startMonth: number,
  startDay: number,
  stepIndex: number,
  monthsPerStep: number,
): ISODate {
  const totalMonths = startYear * 12 + (startMonth - 1) + stepIndex * monthsPerStep
  const year = Math.floor(totalMonths / 12)
  const month = ((totalMonths % 12) + 12) % 12 + 1
  const day = clampDayOfMonth(year, month, startDay)
  return formatISODate(year, month, day)
}

/**
 * Generates all occurrence dates for a recurring rule within [rangeStart, rangeEnd] inclusive.
 * Honors rule.startDate and optional rule.endDate, with month-end clamping for monthly/quarterly/yearly.
 */
export function getRuleOccurrencesInRange(
  rule: RecurringRule,
  rangeStart: ISODate,
  rangeEnd: ISODate,
): ISODate[] {
  if (rangeStart > rangeEnd) return []
  const effectiveEnd = rule.endDate && rule.endDate < rangeEnd ? rule.endDate : rangeEnd
  if (rule.startDate > effectiveEnd) return []

  const results: ISODate[] = []

  if (rule.frequency === 'weekly' || rule.frequency === 'biweekly') {
    const stepDays = rule.frequency === 'weekly' ? 7 : 14
    let current = rule.startDate

    if (current < rangeStart) {
      // Jump close to rangeStart efficiently
      const startParts = parseISODate(rule.startDate)
      const rangeParts = parseISODate(rangeStart)
      const diffMs =
        Date.UTC(rangeParts.year, rangeParts.month - 1, rangeParts.day) -
        Date.UTC(startParts.year, startParts.month - 1, startParts.day)
      const diffDays = Math.floor(diffMs / 86_400_000)
      const stepsToJump = Math.max(0, Math.floor(diffDays / stepDays))
      current = addDays(rule.startDate, stepsToJump * stepDays)
      while (current < rangeStart) {
        current = addDays(current, stepDays)
      }
    }

    while (current <= effectiveEnd) {
      if (current >= rangeStart) {
        results.push(current)
      }
      current = addDays(current, stepDays)
      if (results.length > 500) break
    }
    return results
  }

  // Monthly, quarterly, or yearly — anchored to startDate's day of month with clamping
  const { year: startYear, month: startMonth, day: startDay } = parseISODate(rule.startDate)
  const monthsPerStep =
    rule.frequency === 'monthly' ? 1 : rule.frequency === 'quarterly' ? 3 : 12

  let stepIndex = 0
  if (rule.startDate < rangeStart) {
    const rp = parseISODate(rangeStart)
    const monthsDiff = (rp.year - startYear) * 12 + (rp.month - startMonth)
    stepIndex = Math.max(0, Math.floor(monthsDiff / monthsPerStep) - 1)
  }

  while (true) {
    const candidate = advanceMonthAnchored(startYear, startMonth, startDay, stepIndex, monthsPerStep)
    if (candidate > effectiveEnd) break
    if (candidate >= rule.startDate && candidate >= rangeStart) {
      results.push(candidate)
    }
    stepIndex += 1
    if (stepIndex > 2000) break
  }

  return results
}

/**
 * Auto-posts due active recurring rules ONLY within the current calendar month up to todayISO.
 * Never backfills missed occurrences from prior months.
 * Tracks postedOccurrences by `${rule.id}:${date}` so edits/deletes never cause duplicates.
 */
export function autoPostCurrentMonthRecurring(
  state: FinanceState,
  todayISO: ISODate,
): { nextState: FinanceState; postedTransactions: Transaction[] } {
  const monthStart = firstDayOfMonth(toMonthKey(todayISO))
  const postedTransactions: Transaction[] = []
  let nextPostedOccurrences = state.postedOccurrences
  let didMutate = false

  for (const rule of state.recurringRules) {
    if (!rule.active) continue
    const dates = getRuleOccurrencesInRange(rule, monthStart, todayISO)
    for (const date of dates) {
      const key = makeOccurrenceKey(rule.id, date)
      if (nextPostedOccurrences[key]) continue

      if (!didMutate) {
        nextPostedOccurrences = { ...state.postedOccurrences }
        didMutate = true
      }

      const tx: Transaction = {
        id: createId('tx'),
        date,
        payee: rule.payee,
        type: rule.type,
        envelopeId: rule.type === 'income' ? null : rule.envelopeId,
        amountCents: rule.amountCents,
        note: rule.note ? `${rule.note} (Recurring)` : 'Auto-posted recurring',
        recurringRuleId: rule.id,
        occurrenceKey: key,
      }
      postedTransactions.push(tx)
      nextPostedOccurrences[key] = true
    }
  }

  if (!didMutate) {
    return { nextState: state, postedTransactions: [] }
  }

  return {
    nextState: {
      ...state,
      transactions: [...postedTransactions, ...state.transactions],
      postedOccurrences: nextPostedOccurrences,
    },
    postedTransactions,
  }
}

export function getUpcomingOccurrences(
  rules: RecurringRule[],
  postedOccurrences: Record<string, true>,
  todayISO: ISODate,
  horizonDays = 30,
): RecurringOccurrence[] {
  const rangeEnd = addDays(todayISO, horizonDays)
  const items: RecurringOccurrence[] = []

  for (const rule of rules) {
    if (!rule.active) continue
    const dates = getRuleOccurrencesInRange(rule, todayISO, rangeEnd)
    for (const date of dates) {
      const occurrenceKey = makeOccurrenceKey(rule.id, date)
      if (postedOccurrences[occurrenceKey]) continue
      items.push({ rule, date, occurrenceKey })
    }
  }

  items.sort((a, b) => a.date.localeCompare(b.date) || a.rule.payee.localeCompare(b.rule.payee))
  return items
}

export function getNextDueDate(
  rule: RecurringRule,
  postedOccurrences: Record<string, true>,
  fromISO: ISODate,
): ISODate | null {
  if (!rule.active) return null
  const rangeEnd = addDays(fromISO, 400)
  const dates = getRuleOccurrencesInRange(rule, fromISO, rangeEnd)
  for (const date of dates) {
    const key = makeOccurrenceKey(rule.id, date)
    if (!postedOccurrences[key]) return date
  }
  return null
}

export function estimateMonthlyAmount(amountCents: number, frequency: RecurrenceFrequency): number {
  switch (frequency) {
    case 'weekly':
      return Math.round((amountCents * 52) / 12)
    case 'biweekly':
      return Math.round((amountCents * 26) / 12)
    case 'monthly':
      return amountCents
    case 'quarterly':
      return Math.round(amountCents / 3)
    case 'yearly':
      return Math.round(amountCents / 12)
  }
}

export const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  weekly: 'Weekly',
  biweekly: 'Bi-weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
}
