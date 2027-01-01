import { describe, expect, it } from 'vitest'
import { autoPostCurrentMonthRecurring, getRuleOccurrencesInRange, getUpcomingOccurrences } from './recurring'
import type { FinanceState, RecurringRule } from '../types/finance'

function makeStateWithRules(rules: RecurringRule[], postedOccurrences: Record<string, true> = {}): FinanceState {
  return {
    schemaVersion: 1,
    startingBalanceCents: 500000,
    onboardingComplete: true,
    groups: [{ id: 'g1', name: 'Bills', sortOrder: 1 }],
    envelopes: [{ id: 'e1', groupId: 'g1', name: 'Rent', sortOrder: 1 }],
    assignments: {},
    transactions: [],
    recurringRules: rules,
    postedOccurrences,
  }
}

describe('Recurring engine', () => {
  it('supports weekly, biweekly, monthly (clamped), quarterly, and yearly frequencies', () => {
    const weekly: RecurringRule = {
      id: 'w',
      payee: 'Coffee',
      type: 'expense',
      envelopeId: 'e1',
      amountCents: 500,
      frequency: 'weekly',
      startDate: '2027-01-01',
      active: true,
    }
    expect(getRuleOccurrencesInRange(weekly, '2027-01-01', '2027-01-22')).toEqual([
      '2027-01-01',
      '2027-01-08',
      '2027-01-15',
      '2027-01-22',
    ])

    const biweekly: RecurringRule = { ...weekly, id: 'bw', frequency: 'biweekly' }
    expect(getRuleOccurrencesInRange(biweekly, '2027-01-01', '2027-02-05')).toEqual([
      '2027-01-01',
      '2027-01-15',
      '2027-01-29',
    ])

    // Month-end clamping: Jan 31 -> Feb 28 (2027 non-leap) -> Mar 31 -> Apr 30
    const monthly: RecurringRule = { ...weekly, id: 'm', frequency: 'monthly', startDate: '2027-01-31' }
    expect(getRuleOccurrencesInRange(monthly, '2027-01-01', '2027-04-30')).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ])

    // Quarterly clamping: Jan 31 -> Apr 30 -> Jul 31
    const quarterly: RecurringRule = { ...weekly, id: 'q', frequency: 'quarterly', startDate: '2027-01-31' }
    expect(getRuleOccurrencesInRange(quarterly, '2027-01-01', '2027-08-01')).toEqual([
      '2027-01-31',
      '2027-04-30',
      '2027-07-31',
    ])

    // Yearly leap day clamping: 2024-02-29 -> 2025-02-28 -> 2028-02-29
    const yearly: RecurringRule = { ...weekly, id: 'y', frequency: 'yearly', startDate: '2024-02-29' }
    expect(getRuleOccurrencesInRange(yearly, '2024-01-01', '2028-12-31')).toEqual([
      '2024-02-29',
      '2025-02-28',
      '2026-02-28',
      '2027-02-28',
      '2028-02-29',
    ])
  })

  it('auto-posts ONLY current-month due items and never backfills prior months', () => {
    const rule: RecurringRule = {
      id: 'rent',
      payee: 'Landlord',
      type: 'expense',
      envelopeId: 'e1',
      amountCents: 180000,
      frequency: 'monthly',
      startDate: '2026-09-01', // 4 prior months missed
      active: true,
    }
    const state = makeStateWithRules([rule])
    const { nextState, postedTransactions } = autoPostCurrentMonthRecurring(state, '2027-01-15')

    expect(postedTransactions).toHaveLength(1)
    expect(postedTransactions[0].date).toBe('2027-01-01')
    expect(nextState.postedOccurrences['rent:2027-01-01']).toBe(true)
    expect(nextState.postedOccurrences['rent:2026-12-01']).toBeUndefined()
  })

  it('is idempotent even if the auto-posted transaction is later deleted', () => {
    const rule: RecurringRule = {
      id: 'sub',
      payee: 'Music',
      type: 'expense',
      envelopeId: 'e1',
      amountCents: 1500,
      frequency: 'monthly',
      startDate: '2027-01-03',
      active: true,
    }
    const first = autoPostCurrentMonthRecurring(makeStateWithRules([rule]), '2027-01-10')
    expect(first.postedTransactions).toHaveLength(1)

    // Simulate user deleting the posted transaction while postedOccurrences retains the key
    const afterDelete: FinanceState = { ...first.nextState, transactions: [] }
    const second = autoPostCurrentMonthRecurring(afterDelete, '2027-01-12')
    expect(second.postedTransactions).toHaveLength(0)
    expect(second.nextState.transactions).toHaveLength(0)
  })

  it('lists upcoming unposted active occurrences sorted chronologically', () => {
    const rules: RecurringRule[] = [
      {
        id: 'r1',
        payee: 'Electric',
        type: 'expense',
        envelopeId: 'e1',
        amountCents: 11000,
        frequency: 'monthly',
        startDate: '2027-01-20',
        active: true,
      },
      {
        id: 'r2',
        payee: 'Salary',
        type: 'income',
        envelopeId: null,
        amountCents: 300000,
        frequency: 'biweekly',
        startDate: '2027-01-15',
        active: true,
      },
      {
        id: 'r3',
        payee: 'Paused Sub',
        type: 'expense',
        envelopeId: 'e1',
        amountCents: 999,
        frequency: 'monthly',
        startDate: '2027-01-16',
        active: false,
      },
    ]
    const upcoming = getUpcomingOccurrences(rules, { 'r2:2027-01-15': true }, '2027-01-15', 20)
    expect(upcoming.map((u) => `${u.rule.id}:${u.date}`)).toEqual(['r1:2027-01-20', 'r2:2027-01-29'])
  })
})
