import { describe, expect, it } from 'vitest'
import {
  computeAllTimeEnvelopeBalances,
  computeEnvelopeMetricsForMonth,
  computeGoalProgress,
  computeMonthlyAnalytics,
  computeReadyToAssign,
  computeTotalCash,
} from './budget'
import { createSampleState } from '../data/sampleData'
import type { FinanceState } from '../types/finance'

function makeBaseState(overrides?: Partial<FinanceState>): FinanceState {
  return {
    schemaVersion: 1,
    startingBalanceCents: 100000, // $1,000.00
    onboardingComplete: true,
    groups: [
      { id: 'g1', name: 'Bills', sortOrder: 1 },
      { id: 'g-save', name: 'Savings Goals', sortOrder: 99, isSavingsGroup: true },
    ],
    envelopes: [
      { id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1 },
      { id: 'food', groupId: 'g1', name: 'Food', sortOrder: 2 },
      {
        id: 'goal-1',
        groupId: 'g-save',
        name: 'Emergency Fund',
        sortOrder: 1,
        isGoal: true,
        targetCents: 200000,
        targetDate: '2027-06-30',
      },
    ],
    assignments: {},
    transactions: [],
    recurringRules: [],
    postedOccurrences: {},
    ...overrides,
  }
}

describe('Zero-based budget engine', () => {
  it('maintains universal cash identity: Total Cash === globalRta + sum(latest available)', () => {
    const state = makeBaseState({
      startingBalanceCents: 250000,
      assignments: {
        '2026-11': { rent: 120000, food: 40000, 'goal-1': 30000 },
        '2026-12': { rent: 120000, food: 50000, 'goal-1': 20000 },
        '2027-01': { rent: 120000 },
      },
      transactions: [
        { id: 't1', date: '2026-11-05', payee: 'Landlord', type: 'expense', envelopeId: 'rent', amountCents: 120000 },
        { id: 't2', date: '2026-11-12', payee: 'Market', type: 'expense', envelopeId: 'food', amountCents: 48500 },
        { id: 't3', date: '2026-11-20', payee: 'Market Refund', type: 'refund', envelopeId: 'food', amountCents: 3500 },
        { id: 't4', date: '2026-12-01', payee: 'Employer', type: 'income', envelopeId: null, amountCents: 280000 },
        { id: 't5', date: '2026-12-10', payee: 'Unexpected repair', type: 'expense', envelopeId: 'goal-1', amountCents: 15000 },
      ],
    })

    const totalCash = computeTotalCash(state)
    const { globalReadyToAssign } = computeReadyToAssign(state, '2026-12')
    const latestBalances = computeAllTimeEnvelopeBalances(state)
    const sumAvailable = Object.values(latestBalances).reduce((s, v) => s + v, 0)

    expect(totalCash).toBe(globalReadyToAssign + sumAvailable)
  })

  it('maintains universal cash identity on realistic sample dataset', () => {
    const sample = createSampleState('2027-01-15')
    const totalCash = computeTotalCash(sample)
    const { globalReadyToAssign } = computeReadyToAssign(sample, '2027-01')
    const latestBalances = computeAllTimeEnvelopeBalances(sample)
    const sumAvailable = Object.values(latestBalances).reduce((s, v) => s + v, 0)

    expect(totalCash).toBe(globalReadyToAssign + sumAvailable)
    expect(totalCash).toBeGreaterThan(0)
  })

  it('carries negative overspending forward inside the exact same envelope', () => {
    const state = makeBaseState({
      startingBalanceCents: 100000,
      assignments: {
        '2026-11': { food: 30000 },
        '2026-12': { food: 30000 },
      },
      transactions: [
        { id: 't1', date: '2026-11-15', payee: 'Big Dinner', type: 'expense', envelopeId: 'food', amountCents: 42000 },
      ],
    })

    const nov = computeEnvelopeMetricsForMonth(state, '2026-11')
    expect(nov.byEnvelope.food.available).toBe(-12000)
    expect(nov.overspentCount).toBe(1)

    const dec = computeEnvelopeMetricsForMonth(state, '2026-12')
    expect(dec.byEnvelope.food.carryover).toBe(-12000)
    expect(dec.byEnvelope.food.assigned).toBe(30000)
    expect(dec.byEnvelope.food.available).toBe(18000)
    // RTA is NOT penalized by negative envelope carryover (only by assignments vs income)
    expect(dec.readyToAssign).toBe(40000)
  })

  it('allows temporary over-assigning with negative Ready to Assign', () => {
    const state = makeBaseState({
      startingBalanceCents: 50000,
      assignments: {
        '2026-12': { rent: 80000 },
      },
    })
    const summary = computeEnvelopeMetricsForMonth(state, '2026-12')
    expect(summary.readyToAssign).toBe(-30000)
  })

  it('guards against double-assigning money already committed in a future month', () => {
    const state = makeBaseState({
      startingBalanceCents: 100000,
      assignments: {
        '2026-12': { rent: 40000 },
        '2027-01': { rent: 50000 },
      },
    })
    const dec = computeReadyToAssign(state, '2026-12')
    expect(dec.rtaThroughMonth).toBe(60000)
    expect(dec.globalReadyToAssign).toBe(10000)
    expect(dec.futureAssignedCents).toBe(50000)
    expect(dec.readyToAssign).toBe(10000) // capped by global RTA
  })

  it('tracks savings goal funding and spending reducing progress plus monthly pace', () => {
    const state = makeBaseState({
      startingBalanceCents: 150000,
      assignments: {
        '2027-01': { 'goal-1': 100000 }, // $1,000 funded
      },
      transactions: [
        { id: 'w1', date: '2027-01-10', payee: 'Car Tire', type: 'expense', envelopeId: 'goal-1', amountCents: 20000 },
      ],
    })

    const balances = computeAllTimeEnvelopeBalances(state)
    expect(balances['goal-1']).toBe(80000) // $800 left

    const progress = computeGoalProgress(balances['goal-1'], 200000, '2027-06-30', '2027-01-01')
    expect(progress.progressPct).toBeCloseTo(40, 1)
    expect(progress.remainingCents).toBe(120000)
    expect(progress.monthsRemaining).toBe(6)
    expect(progress.requiredMonthlyCents).toBe(20000) // $200/mo
    expect(progress.isFunded).toBe(false)
  })

  it('nets category refunds against monthly spending in analytics', () => {
    const state = makeBaseState({
      transactions: [
        { id: 'i1', date: '2027-01-01', payee: 'Job', type: 'income', envelopeId: null, amountCents: 500000 },
        { id: 'e1', date: '2027-01-05', payee: 'Store', type: 'expense', envelopeId: 'food', amountCents: 100000 },
        { id: 'r1', date: '2027-01-08', payee: 'Store Return', type: 'refund', envelopeId: 'food', amountCents: 25000 },
      ],
    })

    const pts = computeMonthlyAnalytics(state, '2027-01', 1)
    expect(pts[0].income).toBe(500000)
    expect(pts[0].expenses).toBe(75000)
    expect(pts[0].netCashFlow).toBe(425000)
    expect(pts[0].savingsRatePct).toBe(85)
  })
})
