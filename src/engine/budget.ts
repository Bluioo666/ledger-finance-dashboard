import type {
  EnvelopeMonthMetric,
  FinanceState,
  GoalProgress,
  ISODate,
  MonthBudgetSummary,
  MonthKey,
  MonthlyAnalyticsPoint,
} from '../types/finance'
import { addMonths, diffMonths, formatMonthLabel, getMonthSequence, toMonthKey } from '../utils/dates'

export function computeTotalCash(state: FinanceState): number {
  let cash = state.startingBalanceCents
  for (const tx of state.transactions) {
    if (tx.type === 'income' || tx.type === 'refund') {
      cash += tx.amountCents
    } else if (tx.type === 'expense') {
      cash -= tx.amountCents
    }
  }
  return cash
}

export function getEarliestMonth(state: FinanceState, fallbackMonth: MonthKey): MonthKey {
  let earliest = fallbackMonth
  for (const tx of state.transactions) {
    const mk = toMonthKey(tx.date)
    if (mk < earliest) earliest = mk
  }
  for (const mk of Object.keys(state.assignments)) {
    if (mk < earliest) earliest = mk
  }
  return earliest
}

export function getLatestMonth(state: FinanceState, fallbackMonth: MonthKey): MonthKey {
  let latest = fallbackMonth
  for (const tx of state.transactions) {
    const mk = toMonthKey(tx.date)
    if (mk > latest) latest = mk
  }
  for (const mk of Object.keys(state.assignments)) {
    if (mk > latest) latest = mk
  }
  return latest
}

/**
 * Computes Ready to Assign metrics for a target month:
 * - globalReadyToAssign = startingBalance + sum(all income) - sum(all assignments)
 * - rtaThroughMonth     = startingBalance + sum(income <= monthKey) - sum(assignments <= monthKey)
 * - readyToAssign       = Math.min(rtaThroughMonth, globalReadyToAssign)
 *
 * This guarantees you cannot double-assign money already budgeted into future months,
 * while permitting temporary negative over-assignment (displayed as an alert banner).
 */
export function computeReadyToAssign(
  state: FinanceState,
  monthKey: MonthKey,
): {
  readyToAssign: number
  globalReadyToAssign: number
  rtaThroughMonth: number
  futureAssignedCents: number
} {
  let totalIncome = 0
  let incomeThroughMonth = 0
  for (const tx of state.transactions) {
    if (tx.type !== 'income') continue
    totalIncome += tx.amountCents
    if (toMonthKey(tx.date) <= monthKey) {
      incomeThroughMonth += tx.amountCents
    }
  }

  let totalAssignedAll = 0
  let assignedThroughMonth = 0
  let futureAssignedCents = 0

  for (const [mk, envMap] of Object.entries(state.assignments)) {
    let monthSum = 0
    for (const val of Object.values(envMap)) {
      monthSum += val
    }
    totalAssignedAll += monthSum
    if (mk <= monthKey) {
      assignedThroughMonth += monthSum
    } else {
      futureAssignedCents += monthSum
    }
  }

  const globalReadyToAssign = state.startingBalanceCents + totalIncome - totalAssignedAll
  const rtaThroughMonth = state.startingBalanceCents + incomeThroughMonth - assignedThroughMonth
  const readyToAssign = Math.min(rtaThroughMonth, globalReadyToAssign)

  return {
    readyToAssign,
    globalReadyToAssign,
    rtaThroughMonth,
    futureAssignedCents,
  }
}

/**
 * Computes envelope Assigned / Activity / Carryover / Available for `monthKey`.
 * Negative balances carry forward inside the exact same envelope into the next month
 * (never deducted from Ready to Assign).
 */
export function computeEnvelopeMetricsForMonth(
  state: FinanceState,
  monthKey: MonthKey,
): MonthBudgetSummary {
  const earliest = getEarliestMonth(state, monthKey)
  const months = getMonthSequence(earliest, monthKey)

  // Group envelope activity by monthKey -> envelopeId -> net activity cents
  const activityByMonth: Record<string, Record<string, number>> = {}
  for (const tx of state.transactions) {
    if (!tx.envelopeId) continue
    if (tx.type === 'income') continue
    const mk = toMonthKey(tx.date)
    if (mk > monthKey) continue
    if (!activityByMonth[mk]) activityByMonth[mk] = {}
    const delta = tx.type === 'refund' ? tx.amountCents : -tx.amountCents
    activityByMonth[mk][tx.envelopeId] = (activityByMonth[mk][tx.envelopeId] ?? 0) + delta
  }

  // Track running available balances across all envelopes referenced anywhere
  const runningAvailable: Record<string, number> = {}
  for (const env of state.envelopes) {
    runningAvailable[env.id] = 0
  }

  let byEnvelope: Record<string, EnvelopeMonthMetric> = {}

  for (const mk of months) {
    const monthAssign = state.assignments[mk] ?? {}
    const monthAct = activityByMonth[mk] ?? {}
    const isTarget = mk === monthKey

    if (isTarget) {
      byEnvelope = {}
    }

    const envIds = new Set<string>([
      ...Object.keys(runningAvailable),
      ...Object.keys(monthAssign),
      ...Object.keys(monthAct),
    ])

    for (const envId of envIds) {
      const carryover = runningAvailable[envId] ?? 0
      const assigned = monthAssign[envId] ?? 0
      const activity = monthAct[envId] ?? 0
      const available = carryover + assigned + activity
      runningAvailable[envId] = available

      if (isTarget) {
        byEnvelope[envId] = {
          envelopeId: envId,
          assigned,
          activity,
          carryover,
          available,
        }
      }
    }
  }

  let totalAssigned = 0
  let totalActivity = 0
  let totalAvailable = 0
  let totalCarryover = 0
  let totalOverspent = 0
  let overspentCount = 0

  for (const metric of Object.values(byEnvelope)) {
    totalAssigned += metric.assigned
    totalActivity += metric.activity
    totalAvailable += metric.available
    totalCarryover += metric.carryover
    if (metric.available < 0) {
      totalOverspent += metric.available
      overspentCount += 1
    }
  }

  const rta = computeReadyToAssign(state, monthKey)

  return {
    monthKey,
    byEnvelope,
    totalAssigned,
    totalActivity,
    totalAvailable,
    totalCarryover,
    totalOverspent,
    overspentCount,
    ...rta,
  }
}

/**
 * Computes the latest available balance for every envelope across the entire ledger
 * (used for universal cash identity checks and Savings Goals global balance).
 */
export function computeAllTimeEnvelopeBalances(state: FinanceState): Record<string, number> {
  const balances: Record<string, number> = {}
  for (const env of state.envelopes) {
    balances[env.id] = 0
  }
  for (const envMap of Object.values(state.assignments)) {
    for (const [envId, cents] of Object.entries(envMap)) {
      balances[envId] = (balances[envId] ?? 0) + cents
    }
  }
  for (const tx of state.transactions) {
    if (!tx.envelopeId || tx.type === 'income') continue
    const delta = tx.type === 'refund' ? tx.amountCents : -tx.amountCents
    balances[tx.envelopeId] = (balances[tx.envelopeId] ?? 0) + delta
  }
  return balances
}

export function computeGoalProgress(
  availableCents: number,
  targetCents: number,
  targetDate: ISODate | null | undefined,
  todayISO: ISODate,
): GoalProgress {
  const safeTarget = Math.max(0, targetCents)
  const remainingCents = Math.max(0, safeTarget - availableCents)
  const isFunded = safeTarget > 0 ? availableCents >= safeTarget : availableCents > 0
  const progressPct =
    safeTarget > 0 ? Math.max(0, Math.min(100, (availableCents / safeTarget) * 100)) : isFunded ? 100 : 0

  let monthsRemaining: number | null = null
  let requiredMonthlyCents: number | null = null
  let isPastDue = false

  if (targetDate) {
    const todayMonth = toMonthKey(todayISO)
    const targetMonth = toMonthKey(targetDate)
    const rawDiff = diffMonths(todayMonth, targetMonth)
    if (remainingCents === 0) {
      monthsRemaining = Math.max(0, rawDiff)
      requiredMonthlyCents = 0
    } else if (rawDiff < 0 || (rawDiff === 0 && targetDate < todayISO)) {
      isPastDue = true
      monthsRemaining = 0
      requiredMonthlyCents = remainingCents
    } else {
      monthsRemaining = Math.max(1, rawDiff + 1)
      requiredMonthlyCents = Math.ceil(remainingCents / monthsRemaining)
    }
  }

  return {
    availableCents,
    targetCents: safeTarget,
    progressPct,
    remainingCents,
    monthsRemaining,
    requiredMonthlyCents,
    isFunded,
    isPastDue,
  }
}

export function computeMonthlyAnalytics(
  state: FinanceState,
  endMonth: MonthKey,
  monthCount: number | 'all',
): MonthlyAnalyticsPoint[] {
  let startMonth: MonthKey
  if (monthCount === 'all') {
    startMonth = getEarliestMonth(state, endMonth)
  } else {
    startMonth = addMonths(endMonth, -(monthCount - 1))
  }
  const months = getMonthSequence(startMonth, endMonth)

  const bucket: Record<
    MonthKey,
    {
      income: number
      grossExpenses: number
      refunds: number
      byEnvelope: Record<string, number>
    }
  > = {}

  for (const mk of months) {
    bucket[mk] = { income: 0, grossExpenses: 0, refunds: 0, byEnvelope: {} }
  }

  for (const tx of state.transactions) {
    const mk = toMonthKey(tx.date)
    const entry = bucket[mk]
    if (!entry) continue
    if (tx.type === 'income') {
      entry.income += tx.amountCents
    } else if (tx.type === 'expense') {
      entry.grossExpenses += tx.amountCents
      if (tx.envelopeId) {
        entry.byEnvelope[tx.envelopeId] = (entry.byEnvelope[tx.envelopeId] ?? 0) + tx.amountCents
      }
    } else if (tx.type === 'refund') {
      entry.refunds += tx.amountCents
      if (tx.envelopeId) {
        entry.byEnvelope[tx.envelopeId] = (entry.byEnvelope[tx.envelopeId] ?? 0) - tx.amountCents
      }
    }
  }

  return months.map((mk) => {
    const entry = bucket[mk]
    const netExpenses = Math.max(0, entry.grossExpenses - entry.refunds)
    const netCashFlow = entry.income - netExpenses
    const savingsRatePct =
      entry.income > 0 ? Math.round(((entry.income - netExpenses) / entry.income) * 1000) / 10 : 0

    // Floor per-envelope net spending at 0 for chart consistency
    const flooredByEnvelope: Record<string, number> = {}
    for (const [envId, val] of Object.entries(entry.byEnvelope)) {
      if (val > 0) flooredByEnvelope[envId] = val
    }

    return {
      monthKey: mk,
      label: months.length > 9 ? formatMonthLabel(mk, 'shortYear') : formatMonthLabel(mk, 'short'),
      income: entry.income,
      grossExpenses: entry.grossExpenses,
      refunds: entry.refunds,
      expenses: netExpenses,
      netCashFlow,
      savingsRatePct,
      byEnvelope: flooredByEnvelope,
    }
  })
}

export function computeMonthlyCashSummary(
  state: FinanceState,
  monthKey: MonthKey,
): { income: number; expenses: number; net: number; savingsRatePct: number; spendingByEnvelope: Record<string, number> } {
  let income = 0
  let grossExpenses = 0
  let refunds = 0
  const rawByEnv: Record<string, number> = {}

  for (const tx of state.transactions) {
    if (toMonthKey(tx.date) !== monthKey) continue
    if (tx.type === 'income') {
      income += tx.amountCents
    } else if (tx.type === 'expense') {
      grossExpenses += tx.amountCents
      if (tx.envelopeId) rawByEnv[tx.envelopeId] = (rawByEnv[tx.envelopeId] ?? 0) + tx.amountCents
    } else if (tx.type === 'refund') {
      refunds += tx.amountCents
      if (tx.envelopeId) rawByEnv[tx.envelopeId] = (rawByEnv[tx.envelopeId] ?? 0) - tx.amountCents
    }
  }

  const expenses = Math.max(0, grossExpenses - refunds)
  const net = income - expenses
  const savingsRatePct = income > 0 ? Math.round((net / income) * 1000) / 10 : 0

  const spendingByEnvelope: Record<string, number> = {}
  for (const [envId, val] of Object.entries(rawByEnv)) {
    if (val > 0) spendingByEnvelope[envId] = val
  }

  return { income, expenses, net, savingsRatePct, spendingByEnvelope }
}
