import type { FinanceState, ISODate, MonthKey, RecurringRule, Transaction } from '../types/finance'
import { SAVINGS_GROUP_ID } from './defaults'
import { addMonths, clampDayOfMonth, formatISODate, parseISODate, parseMonthKey, toMonthKey } from '../utils/dates'
import { makeOccurrenceKey } from '../engine/recurring'

function dateInMonth(monthKey: MonthKey, day: number): ISODate {
  const { year, month } = parseMonthKey(monthKey)
  return formatISODate(year, month, clampDayOfMonth(year, month, day))
}

/**
 * Generates 3 full months of realistic zero-based personal finance data ending in todayISO's month.
 * Ensures clean balances, one slightly overspent envelope demonstrating negative carryover,
 * one category refund, 3 savings goals at different stages, and 5 active recurring rules.
 */
export function createSampleState(todayISO: ISODate): FinanceState {
  const m0 = toMonthKey(todayISO) // current month
  const m1 = addMonths(m0, -1)
  const m2 = addMonths(m0, -2)
  const m3 = addMonths(m0, -3)

  const { day: todayDay } = parseISODate(todayISO)
  const safeDay = (targetDay: number) => Math.min(targetDay, todayDay)

  const futureMonth = (offset: number): ISODate => {
    const mk = addMonths(m0, offset)
    return dateInMonth(mk, 28)
  }

  const groups = [
    { id: 'group-bills', name: 'Fixed Bills', sortOrder: 1 },
    { id: 'group-living', name: 'Everyday Living', sortOrder: 2 },
    { id: 'group-discretionary', name: 'Discretionary', sortOrder: 3 },
    { id: SAVINGS_GROUP_ID, name: 'Savings Goals', sortOrder: 99, isSavingsGroup: true },
  ]

  const envelopes = [
    { id: 'env-rent', groupId: 'group-bills', name: 'Rent & Housing', sortOrder: 1 },
    { id: 'env-utilities', groupId: 'group-bills', name: 'Utilities & Internet', sortOrder: 2 },
    { id: 'env-insurance', groupId: 'group-bills', name: 'Insurance', sortOrder: 3 },
    { id: 'env-subscriptions', groupId: 'group-bills', name: 'Subscriptions', sortOrder: 4 },
    { id: 'env-groceries', groupId: 'group-living', name: 'Groceries', sortOrder: 1 },
    { id: 'env-transport', groupId: 'group-living', name: 'Transportation', sortOrder: 2 },
    { id: 'env-health', groupId: 'group-living', name: 'Health & Wellness', sortOrder: 3 },
    { id: 'env-dining', groupId: 'group-discretionary', name: 'Dining Out', sortOrder: 1 },
    { id: 'env-entertainment', groupId: 'group-discretionary', name: 'Entertainment', sortOrder: 2 },
    { id: 'env-shopping', groupId: 'group-discretionary', name: 'Shopping', sortOrder: 3 },
    {
      id: 'goal-emergency',
      groupId: SAVINGS_GROUP_ID,
      name: 'Emergency Fund',
      sortOrder: 1,
      isGoal: true,
      targetCents: 1000000,
      targetDate: futureMonth(10),
    },
    {
      id: 'goal-vacation',
      groupId: SAVINGS_GROUP_ID,
      name: 'Summer Trip',
      sortOrder: 2,
      isGoal: true,
      targetCents: 280000,
      targetDate: futureMonth(6),
    },
    {
      id: 'goal-laptop',
      groupId: SAVINGS_GROUP_ID,
      name: 'Workstation Upgrade',
      sortOrder: 3,
      isGoal: true,
      targetCents: 180000,
      targetDate: futureMonth(3),
    },
  ]

  // Balanced assignments across the 4 months (m3..m0)
  // Starting cash: $6,200.00 (already includes an emergency cushion + working buffer)
  const assignments = {
    [m3]: {
      'env-rent': 185000,
      'env-utilities': 21000,
      'env-insurance': 16500,
      'env-subscriptions': 5800,
      'env-groceries': 56000,
      'env-transport': 22000,
      'env-health': 14000,
      'env-dining': 30000,
      'env-entertainment': 15000,
      'env-shopping': 20000,
      'goal-emergency': 360000,
      'goal-vacation': 80000,
      'goal-laptop': 70000,
    },
    [m2]: {
      'env-rent': 185000,
      'env-utilities': 21500,
      'env-insurance': 16500,
      'env-subscriptions': 5800,
      'env-groceries': 58000,
      'env-transport': 21000,
      'env-health': 12000,
      'env-dining': 32000,
      'env-entertainment': 16000,
      'env-shopping': 22000,
      'goal-emergency': 90000,
      'goal-vacation': 35000,
      'goal-laptop': 30000,
    },
    [m1]: {
      'env-rent': 185000,
      'env-utilities': 22000,
      'env-insurance': 16500,
      'env-subscriptions': 5800,
      'env-groceries': 56000,
      'env-transport': 22000,
      'env-health': 13000,
      'env-dining': 26000, // intentionally underfunded slightly to demonstrate negative carryover
      'env-entertainment': 14000,
      'env-shopping': 18000,
      'goal-emergency': 100000,
      'goal-vacation': 35000,
      'goal-laptop': 35000,
    },
    [m0]: {
      'env-rent': 185000,
      'env-utilities': 21500,
      'env-insurance': 16500,
      'env-subscriptions': 5800,
      'env-groceries': 56000,
      'env-transport': 20000,
      'env-health': 12000,
      'env-dining': 20000,
      'env-entertainment': 12000,
      'env-shopping': 15000,
      'goal-emergency': 50000,
      'goal-vacation': 25000,
      'goal-laptop': 25000,
    },
  }

  const recurringRules: RecurringRule[] = [
    {
      id: 'rec-salary',
      payee: 'Acme Corp Payroll',
      type: 'income',
      envelopeId: null,
      amountCents: 280000,
      note: 'Bi-weekly net paycheck',
      frequency: 'biweekly',
      startDate: dateInMonth(m0, Math.max(1, Math.min(todayDay + 14, 28))),
      active: true,
    },
    {
      id: 'rec-rent',
      payee: 'Harborview Apartments',
      type: 'expense',
      envelopeId: 'env-rent',
      amountCents: 185000,
      note: 'Monthly rent',
      frequency: 'monthly',
      startDate: dateInMonth(m3, 1),
      active: true,
    },
    {
      id: 'rec-internet',
      payee: 'FiberNet ISP',
      type: 'expense',
      envelopeId: 'env-utilities',
      amountCents: 7500,
      note: 'Gigabit fiber plan',
      frequency: 'monthly',
      startDate: dateInMonth(m3, 12),
      active: true,
    },
    {
      id: 'rec-insurance',
      payee: 'ClearPath Auto & Renters',
      type: 'expense',
      envelopeId: 'env-insurance',
      amountCents: 16500,
      note: 'Combined policy',
      frequency: 'monthly',
      startDate: dateInMonth(m3, 18),
      active: true,
    },
    {
      id: 'rec-streaming',
      payee: 'StreamBox Bundle',
      type: 'expense',
      envelopeId: 'env-subscriptions',
      amountCents: 2499,
      note: 'Video & music subscription',
      frequency: 'monthly',
      startDate: dateInMonth(m3, 22),
      active: true,
    },
  ]

  const postedOccurrences: Record<string, true> = {}
  const markPosted = (ruleId: string, date: ISODate) => {
    const key = makeOccurrenceKey(ruleId, date)
    postedOccurrences[key] = true
    return key
  }

  const transactions: Transaction[] = [
    // Current month (m0)
    {
      id: 'tx-m0-rent',
      date: dateInMonth(m0, 1),
      payee: 'Harborview Apartments',
      type: 'expense',
      envelopeId: 'env-rent',
      amountCents: 185000,
      note: 'Monthly rent',
      recurringRuleId: 'rec-rent',
      occurrenceKey: markPosted('rec-rent', dateInMonth(m0, 1)),
    },
    {
      id: 'tx-m0-salary-1',
      date: dateInMonth(m0, 1),
      payee: 'Acme Corp Payroll',
      type: 'income',
      envelopeId: null,
      amountCents: 280000,
      note: 'Paycheck',
    },
    // Month -1 (m1)
    {
      id: 'tx-m1-sal1',
      date: dateInMonth(m1, 3),
      payee: 'Acme Corp Payroll',
      type: 'income',
      envelopeId: null,
      amountCents: 280000,
    },
    {
      id: 'tx-m1-sal2',
      date: dateInMonth(m1, 17),
      payee: 'Acme Corp Payroll',
      type: 'income',
      envelopeId: null,
      amountCents: 280000,
    },
    {
      id: 'tx-m1-bonus',
      date: dateInMonth(m1, 24),
      payee: 'Design Advisory Side Project',
      type: 'income',
      envelopeId: null,
      amountCents: 42000,
      note: 'Freelance consult',
    },
    {
      id: 'tx-m1-rent',
      date: dateInMonth(m1, 1),
      payee: 'Harborview Apartments',
      type: 'expense',
      envelopeId: 'env-rent',
      amountCents: 185000,
      recurringRuleId: 'rec-rent',
      occurrenceKey: markPosted('rec-rent', dateInMonth(m1, 1)),
    },
    {
      id: 'tx-m1-util1',
      date: dateInMonth(m1, 9),
      payee: 'Metro Electric & Gas',
      type: 'expense',
      envelopeId: 'env-utilities',
      amountCents: 14200,
    },
    {
      id: 'tx-m1-util2',
      date: dateInMonth(m1, 12),
      payee: 'FiberNet ISP',
      type: 'expense',
      envelopeId: 'env-utilities',
      amountCents: 7500,
      recurringRuleId: 'rec-internet',
      occurrenceKey: markPosted('rec-internet', dateInMonth(m1, 12)),
    },
    {
      id: 'tx-m1-ins',
      date: dateInMonth(m1, 18),
      payee: 'ClearPath Auto & Renters',
      type: 'expense',
      envelopeId: 'env-insurance',
      amountCents: 16500,
      recurringRuleId: 'rec-insurance',
      occurrenceKey: markPosted('rec-insurance', dateInMonth(m1, 18)),
    },
    {
      id: 'tx-m1-sub1',
      date: dateInMonth(m1, 22),
      payee: 'StreamBox Bundle',
      type: 'expense',
      envelopeId: 'env-subscriptions',
      amountCents: 2499,
    },
    {
      id: 'tx-m1-sub2',
      date: dateInMonth(m1, 25),
      payee: 'CloudBackup Pro',
      type: 'expense',
      envelopeId: 'env-subscriptions',
      amountCents: 3100,
    },
    {
      id: 'tx-m1-groc1',
      date: dateInMonth(m1, 4),
      payee: 'Trader Market',
      type: 'expense',
      envelopeId: 'env-groceries',
      amountCents: 17840,
    },
    {
      id: 'tx-m1-groc2',
      date: dateInMonth(m1, 14),
      payee: 'Fresh Fields Grocery',
      type: 'expense',
      envelopeId: 'env-groceries',
      amountCents: 19260,
    },
    {
      id: 'tx-m1-groc3',
      date: dateInMonth(m1, 24),
      payee: 'Trader Market',
      type: 'expense',
      envelopeId: 'env-groceries',
      amountCents: 16420,
    },
    {
      id: 'tx-m1-trans1',
      date: dateInMonth(m1, 6),
      payee: 'City Transit Pass',
      type: 'expense',
      envelopeId: 'env-transport',
      amountCents: 9800,
    },
    {
      id: 'tx-m1-trans2',
      date: dateInMonth(m1, 20),
      payee: 'Shell Fuel Station',
      type: 'expense',
      envelopeId: 'env-transport',
      amountCents: 6850,
    },
    {
      id: 'tx-m1-health',
      date: dateInMonth(m1, 15),
      payee: 'Peak Fitness Gym',
      type: 'expense',
      envelopeId: 'env-health',
      amountCents: 7500,
    },
    {
      id: 'tx-m1-din1',
      date: dateInMonth(m1, 7),
      payee: 'Bistro Verde',
      type: 'expense',
      envelopeId: 'env-dining',
      amountCents: 11200,
    },
    {
      id: 'tx-m1-din2',
      date: dateInMonth(m1, 19),
      payee: 'Ramen House',
      type: 'expense',
      envelopeId: 'env-dining',
      amountCents: 8400,
    },
    {
      id: 'tx-m1-din3',
      date: dateInMonth(m1, 27),
      payee: 'Harbor Steakhouse',
      type: 'expense',
      envelopeId: 'env-dining',
      amountCents: 14850,
      note: 'Birthday dinner (overspent envelope)',
    },
    {
      id: 'tx-m1-ent',
      date: dateInMonth(m1, 16),
      payee: 'Civic Symphony Tickets',
      type: 'expense',
      envelopeId: 'env-entertainment',
      amountCents: 11800,
    },
    {
      id: 'tx-m1-shop',
      date: dateInMonth(m1, 21),
      payee: 'Northwind Apparel',
      type: 'expense',
      envelopeId: 'env-shopping',
      amountCents: 16400,
    },
    {
      id: 'tx-m1-refund',
      date: dateInMonth(m1, 26),
      payee: 'Northwind Apparel Refund',
      type: 'refund',
      envelopeId: 'env-shopping',
      amountCents: 4900,
      note: 'Returned jacket size',
    },

    // Month -2 (m2)
    {
      id: 'tx-m2-sal1',
      date: dateInMonth(m2, 2),
      payee: 'Acme Corp Payroll',
      type: 'income',
      envelopeId: null,
      amountCents: 280000,
    },
    {
      id: 'tx-m2-sal2',
      date: dateInMonth(m2, 16),
      payee: 'Acme Corp Payroll',
      type: 'income',
      envelopeId: null,
      amountCents: 280000,
    },
    {
      id: 'tx-m2-rent',
      date: dateInMonth(m2, 1),
      payee: 'Harborview Apartments',
      type: 'expense',
      envelopeId: 'env-rent',
      amountCents: 185000,
    },
    {
      id: 'tx-m2-util1',
      date: dateInMonth(m2, 8),
      payee: 'Metro Electric & Gas',
      type: 'expense',
      envelopeId: 'env-utilities',
      amountCents: 12900,
    },
    {
      id: 'tx-m2-util2',
      date: dateInMonth(m2, 12),
      payee: 'FiberNet ISP',
      type: 'expense',
      envelopeId: 'env-utilities',
      amountCents: 7500,
    },
    {
      id: 'tx-m2-ins',
      date: dateInMonth(m2, 18),
      payee: 'ClearPath Auto & Renters',
      type: 'expense',
      envelopeId: 'env-insurance',
      amountCents: 16500,
    },
    {
      id: 'tx-m2-sub',
      date: dateInMonth(m2, 22),
      payee: 'StreamBox & Cloud',
      type: 'expense',
      envelopeId: 'env-subscriptions',
      amountCents: 5599,
    },
    {
      id: 'tx-m2-groc1',
      date: dateInMonth(m2, 5),
      payee: 'Fresh Fields Grocery',
      type: 'expense',
      envelopeId: 'env-groceries',
      amountCents: 21400,
    },
    {
      id: 'tx-m2-groc2',
      date: dateInMonth(m2, 15),
      payee: 'Trader Market',
      type: 'expense',
      envelopeId: 'env-groceries',
      amountCents: 18950,
    },
    {
      id: 'tx-m2-groc3',
      date: dateInMonth(m2, 25),
      payee: 'Corner Co-op',
      type: 'expense',
      envelopeId: 'env-groceries',
      amountCents: 15800,
    },
    {
      id: 'tx-m2-trans',
      date: dateInMonth(m2, 11),
      payee: 'City Transit & Fuel',
      type: 'expense',
      envelopeId: 'env-transport',
      amountCents: 18400,
    },
    {
      id: 'tx-m2-health',
      date: dateInMonth(m2, 15),
      payee: 'Peak Fitness Gym',
      type: 'expense',
      envelopeId: 'env-health',
      amountCents: 11200,
      note: 'Membership + pharmacy',
    },
    {
      id: 'tx-m2-din',
      date: dateInMonth(m2, 14),
      payee: 'Osteria Luna & Cafes',
      type: 'expense',
      envelopeId: 'env-dining',
      amountCents: 26800,
    },
    {
      id: 'tx-m2-ent',
      date: dateInMonth(m2, 20),
      payee: 'Indie Cinema & Books',
      type: 'expense',
      envelopeId: 'env-entertainment',
      amountCents: 13400,
    },
    {
      id: 'tx-m2-shop',
      date: dateInMonth(m2, 23),
      payee: 'HomeGoods Studio',
      type: 'expense',
      envelopeId: 'env-shopping',
      amountCents: 19600,
    },

    // Month -3 (m3)
    {
      id: 'tx-m3-sal1',
      date: dateInMonth(m3, 3),
      payee: 'Acme Corp Payroll',
      type: 'income',
      envelopeId: null,
      amountCents: 280000,
    },
    {
      id: 'tx-m3-sal2',
      date: dateInMonth(m3, 17),
      payee: 'Acme Corp Payroll',
      type: 'income',
      envelopeId: null,
      amountCents: 280000,
    },
    {
      id: 'tx-m3-rent',
      date: dateInMonth(m3, 1),
      payee: 'Harborview Apartments',
      type: 'expense',
      envelopeId: 'env-rent',
      amountCents: 185000,
    },
    {
      id: 'tx-m3-util',
      date: dateInMonth(m3, 10),
      payee: 'Metro Electric & FiberNet',
      type: 'expense',
      envelopeId: 'env-utilities',
      amountCents: 19800,
    },
    {
      id: 'tx-m3-ins',
      date: dateInMonth(m3, 18),
      payee: 'ClearPath Auto & Renters',
      type: 'expense',
      envelopeId: 'env-insurance',
      amountCents: 16500,
    },
    {
      id: 'tx-m3-sub',
      date: dateInMonth(m3, 22),
      payee: 'StreamBox & Cloud',
      type: 'expense',
      envelopeId: 'env-subscriptions',
      amountCents: 5599,
    },
    {
      id: 'tx-m3-groc',
      date: dateInMonth(m3, 14),
      payee: 'Trader Market & Co-op',
      type: 'expense',
      envelopeId: 'env-groceries',
      amountCents: 52400,
    },
    {
      id: 'tx-m3-trans',
      date: dateInMonth(m3, 19),
      payee: 'City Transit & Fuel',
      type: 'expense',
      envelopeId: 'env-transport',
      amountCents: 17600,
    },
    {
      id: 'tx-m3-health',
      date: dateInMonth(m3, 15),
      payee: 'Peak Fitness Gym',
      type: 'expense',
      envelopeId: 'env-health',
      amountCents: 7500,
    },
    {
      id: 'tx-m3-din',
      date: dateInMonth(m3, 21),
      payee: 'Local Kitchens & Coffee',
      type: 'expense',
      envelopeId: 'env-dining',
      amountCents: 24900,
    },
    {
      id: 'tx-m3-ent',
      date: dateInMonth(m3, 24),
      payee: 'Concert & Streaming',
      type: 'expense',
      envelopeId: 'env-entertainment',
      amountCents: 11200,
    },
    {
      id: 'tx-m3-shop',
      date: dateInMonth(m3, 26),
      payee: 'Everyday Goods',
      type: 'expense',
      envelopeId: 'env-shopping',
      amountCents: 17500,
    },
  ]

  // Add a couple of current-month transactions if today isn't the 1st, otherwise just keep day 1 entries
  if (todayDay >= 2) {
    transactions.unshift(
      {
        id: 'tx-m0-groc',
        date: dateInMonth(m0, safeDay(3)),
        payee: 'Trader Market',
        type: 'expense',
        envelopeId: 'env-groceries',
        amountCents: 9420,
        note: 'Weekly groceries',
      },
      {
        id: 'tx-m0-coffee',
        date: dateInMonth(m0, safeDay(2)),
        payee: 'Bluebird Roasters',
        type: 'expense',
        envelopeId: 'env-dining',
        amountCents: 1450,
      },
    )
  }

  return {
    schemaVersion: 1,
    startingBalanceCents: 620000,
    onboardingComplete: true,
    groups,
    envelopes,
    assignments,
    transactions,
    recurringRules,
    postedOccurrences,
  }
}
