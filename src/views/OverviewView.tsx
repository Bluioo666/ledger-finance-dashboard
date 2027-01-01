import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Plus,
  Target,
  Wallet,
} from 'lucide-react'
import { useFinance } from '../context/FinanceContext'
import {
  computeAllTimeEnvelopeBalances,
  computeEnvelopeMetricsForMonth,
  computeGoalProgress,
  computeMonthlyAnalytics,
  computeMonthlyCashSummary,
  computeTotalCash,
} from '../engine/budget'
import { getUpcomingOccurrences } from '../engine/recurring'
import { CATEGORY_CHART_COLORS, getChartPalette } from '../utils/chartTheme'
import { formatMonthLabel, formatShortDate } from '../utils/dates'
import { formatCurrency } from '../utils/money'

export function OverviewView() {
  const {
    state,
    todayISO,
    currentMonthKey,
    theme,
    setActiveView,
    openQuickAdd,
    openEditTransaction,
    jumpToTransactions,
    envelopeMap,
  } = useFinance()

  const palette = getChartPalette(theme)

  const totalCash = useMemo(() => computeTotalCash(state), [state])
  const monthBudget = useMemo(
    () => computeEnvelopeMetricsForMonth(state, currentMonthKey),
    [state, currentMonthKey],
  )
  const monthCash = useMemo(
    () => computeMonthlyCashSummary(state, currentMonthKey),
    [state, currentMonthKey],
  )
  const allTimeBalances = useMemo(() => computeAllTimeEnvelopeBalances(state), [state])

  // 6-month Income vs Spending bar chart
  const sixMonthSeries = useMemo(
    () =>
      computeMonthlyAnalytics(state, currentMonthKey, 6).map((pt) => ({
        name: pt.label,
        monthKey: pt.monthKey,
        income: pt.income / 100,
        expenses: pt.expenses / 100,
        net: pt.netCashFlow / 100,
      })),
    [state, currentMonthKey],
  )

  // Current month spending by category (top 6 + Other)
  const categoryBreakdown = useMemo(() => {
    const entries = Object.entries(monthCash.spendingByEnvelope)
      .map(([envId, cents]) => ({
        id: envId,
        name: envelopeMap[envId]?.name ?? 'Uncategorized',
        value: cents,
      }))
      .sort((a, b) => b.value - a.value)

    if (entries.length <= 6) return entries
    const top = entries.slice(0, 5)
    const restSum = entries.slice(5).reduce((sum, e) => sum + e.value, 0)
    return [...top, { id: 'other', name: 'Other', value: restSum }]
  }, [monthCash.spendingByEnvelope, envelopeMap])

  const upcoming = useMemo(
    () => getUpcomingOccurrences(state.recurringRules, state.postedOccurrences, todayISO, 30).slice(0, 6),
    [state.recurringRules, state.postedOccurrences, todayISO],
  )

  const goals = useMemo(() => {
    return state.envelopes
      .filter((e) => e.isGoal && !e.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 4)
      .map((goal) => {
        const balance = allTimeBalances[goal.id] ?? 0
        const progress = computeGoalProgress(balance, goal.targetCents ?? 0, goal.targetDate, todayISO)
        return { goal, progress }
      })
  }, [state.envelopes, allTimeBalances, todayISO])

  const recentTransactions = useMemo(
    () =>
      [...state.transactions]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6),
    [state.transactions],
  )

  const isOverassigned = monthBudget.readyToAssign < 0

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Overview
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Cash flow and envelope snapshot for {formatMonthLabel(currentMonthKey)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            id="overview-budget-btn"
            onClick={() => setActiveView('budget')}
            className="btn-secondary"
          >
            Open Budget
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            id="overview-add-tx-btn"
            onClick={() => openQuickAdd()}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Add Transaction
          </button>
        </div>
      </div>

      {/* Overassigned alert banner */}
      {isOverassigned && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
          style={{
            backgroundColor: 'var(--danger-soft)',
            border: '1px solid var(--border-default)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: 'var(--danger-text)' }} />
            <p className="text-sm font-medium" style={{ color: 'var(--danger-text)' }}>
              Overassigned by <span className="font-mono-num">{formatCurrency(Math.abs(monthBudget.readyToAssign))}</span>. Reduce an envelope assignment or log income.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('budget')}
            className="btn-secondary text-xs"
          >
            Fix in Budget
          </button>
        </div>
      )}

      {/* Top KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="panel-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              {isOverassigned ? 'Overassigned' : 'Ready to Assign'}
            </span>
            <Wallet
              className="h-4 w-4"
              style={{ color: isOverassigned ? 'var(--danger-text)' : 'var(--accent-text)' }}
            />
          </div>
          <div
            className="mt-2 text-2xl font-semibold font-mono-num tracking-tight"
            style={{
              color: isOverassigned
                ? 'var(--danger-text)'
                : monthBudget.readyToAssign > 0
                  ? 'var(--positive-text)'
                  : 'var(--text-primary)',
            }}
          >
            {formatCurrency(monthBudget.readyToAssign)}
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            {monthBudget.overspentCount > 0
              ? `${monthBudget.overspentCount} overspent envelope${monthBudget.overspentCount === 1 ? '' : 's'} carrying over`
              : monthBudget.futureAssignedCents > 0
                ? `${formatCurrency(monthBudget.futureAssignedCents)} assigned in future months`
                : 'Unassigned cash available to budget'}
          </p>
        </div>

        <div className="panel-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Total Cash
            </span>
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              Unified Ledger
            </span>
          </div>
          <div
            className="mt-2 text-2xl font-semibold font-mono-num tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            {formatCurrency(totalCash)}
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Starting balance {formatCurrency(state.startingBalanceCents)}
          </p>
        </div>

        <div className="panel-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Income ({formatMonthLabel(currentMonthKey, 'short')})
            </span>
            <ArrowUpRight className="h-4 w-4" style={{ color: 'var(--positive-text)' }} />
          </div>
          <div
            className="mt-2 text-2xl font-semibold font-mono-num tracking-tight"
            style={{ color: 'var(--positive-text)' }}
          >
            {formatCurrency(monthCash.income)}
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Net cash flow{' '}
            <span
              className="font-mono-num font-medium"
              style={{ color: monthCash.net >= 0 ? 'var(--positive-text)' : 'var(--danger-text)' }}
            >
              {formatCurrency(monthCash.net, { showSign: true })}
            </span>
          </p>
        </div>

        <div className="panel-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Spending ({formatMonthLabel(currentMonthKey, 'short')})
            </span>
            <ArrowDownRight className="h-4 w-4" style={{ color: 'var(--danger-text)' }} />
          </div>
          <div
            className="mt-2 text-2xl font-semibold font-mono-num tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            {formatCurrency(monthCash.expenses)}
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Savings rate{' '}
            <span className="font-mono-num font-medium" style={{ color: 'var(--text-secondary)' }}>
              {monthCash.income > 0 ? `${monthCash.savingsRatePct.toFixed(1)}%` : '—'}
            </span>
          </p>
        </div>
      </div>

      {/* Main charts row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* 6-month Income vs Spending */}
        <div className="panel-card p-5 xl:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Cash Flow (Last 6 Months)
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Monthly income vs. net spending
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: palette.income }} />
                Income
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: palette.expense }} />
                Spending
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sixMonthSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={4}>
                <CartesianGrid stroke={palette.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: palette.axisText, fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: palette.axisText, fontSize: 11 }}
                  tickFormatter={(v: number) => (v === 0 ? '$0' : `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`)}
                />
                <Tooltip
                  cursor={{ fill: palette.cursorFill }}
                  contentStyle={{
                    backgroundColor: palette.tooltipBg,
                    border: `1px solid ${palette.tooltipBorder}`,
                    borderRadius: 8,
                    color: palette.tooltipText,
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    formatCurrency(Math.round(Number(value ?? 0) * 100)),
                    name === 'income' ? 'Income' : 'Spending',
                  ]}
                />
                <Bar dataKey="income" fill={palette.income} radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="expenses" fill={palette.expense} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* This month spending by category */}
        <div className="panel-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Spending by Category
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {formatMonthLabel(currentMonthKey)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('analytics')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--accent-text)' }}
            >
              Analytics
            </button>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                No spending recorded this month yet.
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-3">
              <div className="h-[168px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={74}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categoryBreakdown.map((entry, idx) => (
                        <Cell
                          key={entry.id}
                          fill={CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: palette.tooltipBg,
                        border: `1px solid ${palette.tooltipBorder}`,
                        borderRadius: 8,
                        color: palette.tooltipText,
                        fontSize: 12,
                      }}
                      formatter={(val: unknown) => [formatCurrency(Number(val ?? 0)), 'Spent']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5">
                {categoryBreakdown.map((item, idx) => (
                  <div key={item.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length] }}
                      />
                      <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                        {item.name}
                      </span>
                    </div>
                    <span className="font-mono-num font-medium ml-2" style={{ color: 'var(--text-primary)' }}>
                      {formatCurrency(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom 3-column summary row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Upcoming recurring */}
        <div className="panel-card p-5">
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4" style={{ color: 'var(--warning-text)' }} />
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Upcoming (30 Days)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('recurring')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--accent-text)' }}
            >
              Manage
            </button>
          </div>
          {upcoming.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No upcoming recurring items in the next 30 days.
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border-default)' }}>
              {upcoming.map((item) => (
                <div
                  key={item.occurrenceKey}
                  className="flex items-center justify-between py-2.5 text-sm"
                  style={{ borderColor: 'var(--border-default)' }}
                >
                  <div className="min-w-0 pr-3">
                    <div className="truncate font-medium text-xs" style={{ color: 'var(--text-primary)' }}>
                      {item.rule.payee}
                    </div>
                    <div className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {formatShortDate(item.date)}
                      {item.rule.envelopeId && envelopeMap[item.rule.envelopeId]
                        ? ` · ${envelopeMap[item.rule.envelopeId].name}`
                        : ''}
                    </div>
                  </div>
                  <span
                    className="font-mono-num text-xs font-medium shrink-0"
                    style={{
                      color: item.rule.type === 'income' ? 'var(--positive-text)' : 'var(--text-primary)',
                    }}
                  >
                    {item.rule.type === 'income' ? '+' : '-'}
                    {formatCurrency(item.rule.amountCents)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Savings Goals snapshot */}
        <div className="panel-card p-5">
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Savings Goals
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('goals')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--accent-text)' }}
            >
              View all
            </button>
          </div>
          {goals.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Create a savings goal to track progress toward a target.
            </p>
          ) : (
            <div className="space-y-4">
              {goals.map(({ goal, progress }) => (
                <div key={goal.id}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {goal.name}
                    </span>
                    <span className="font-mono-num shrink-0 ml-2" style={{ color: 'var(--text-secondary)' }}>
                      {formatCurrency(progress.availableCents, { hideDecimalsWhenWhole: true })} /{' '}
                      {formatCurrency(progress.targetCents, { hideDecimalsWhenWhole: true })}
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(0, Math.min(100, progress.progressPct))}%`,
                        backgroundColor: progress.isFunded ? 'var(--positive)' : 'var(--accent)',
                      }}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    <span className="font-mono-num">{progress.progressPct.toFixed(0)}%</span>
                    <span>
                      {progress.isFunded
                        ? 'Funded'
                        : progress.requiredMonthlyCents !== null
                          ? `${formatCurrency(progress.requiredMonthlyCents, { hideDecimalsWhenWhole: true })}/mo pace`
                          : `${formatCurrency(progress.remainingCents, { hideDecimalsWhenWhole: true })} left`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent transactions */}
        <div className="panel-card p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Recent Transactions
            </h2>
            <button
              type="button"
              onClick={() => jumpToTransactions({ monthKey: 'all', envelopeId: 'all', type: 'all' })}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--accent-text)' }}
            >
              View ledger
            </button>
          </div>
          {recentTransactions.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No transactions yet. Click Add Transaction or press N.
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border-default)' }}>
              {recentTransactions.map((tx) => {
                const isInflow = tx.type === 'income' || tx.type === 'refund'
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => openEditTransaction(tx)}
                    className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] -mx-2 px-2 rounded-md"
                    style={{ borderColor: 'var(--border-default)' }}
                  >
                    <div className="min-w-0 pr-3">
                      <div className="truncate font-medium text-xs" style={{ color: 'var(--text-primary)' }}>
                        {tx.payee}
                      </div>
                      <div className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                        {formatShortDate(tx.date)} ·{' '}
                        {tx.type === 'income'
                          ? 'Ready to Assign'
                          : (envelopeMap[tx.envelopeId ?? '']?.name ?? 'Category')}
                      </div>
                    </div>
                    <span
                      className="font-mono-num text-xs font-medium shrink-0"
                      style={{
                        color:
                          tx.type === 'income'
                            ? 'var(--positive-text)'
                            : tx.type === 'refund'
                              ? 'var(--info-text)'
                              : 'var(--text-primary)',
                      }}
                    >
                      {isInflow ? '+' : '-'}
                      {formatCurrency(tx.amountCents)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
