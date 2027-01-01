import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useFinance } from '../context/FinanceContext'
import { computeMonthlyAnalytics } from '../engine/budget'
import { CATEGORY_CHART_COLORS, getChartPalette } from '../utils/chartTheme'
import { formatCurrency } from '../utils/money'

type TimeframeOption = '3m' | '6m' | '12m' | 'all'

export function AnalyticsView() {
  const { state, currentMonthKey, theme, envelopeMap } = useFinance()
  const palette = getChartPalette(theme)
  const [timeframe, setTimeframe] = useState<TimeframeOption>('6m')

  const monthCount: number | 'all' =
    timeframe === '3m' ? 3 : timeframe === '6m' ? 6 : timeframe === '12m' ? 12 : 'all'

  const series = useMemo(
    () => computeMonthlyAnalytics(state, currentMonthKey, monthCount),
    [state, currentMonthKey, monthCount],
  )

  const summary = useMemo(() => {
    const activeMonths = series.filter((m) => m.income > 0 || m.expenses > 0)
    const denom = Math.max(1, activeMonths.length)
    const totalIncome = series.reduce((s, m) => s + m.income, 0)
    const totalExpenses = series.reduce((s, m) => s + m.expenses, 0)
    const totalNet = totalIncome - totalExpenses
    const avgIncome = Math.round(totalIncome / denom)
    const avgExpenses = Math.round(totalExpenses / denom)
    const avgNet = Math.round(totalNet / denom)
    const savingsRatePct =
      totalIncome > 0 ? Math.round((totalNet / totalIncome) * 1000) / 10 : 0

    return { totalIncome, totalExpenses, totalNet, avgIncome, avgExpenses, avgNet, savingsRatePct }
  }, [series])

  const cashFlowChartData = useMemo(
    () =>
      series.map((pt) => ({
        name: pt.label,
        income: pt.income / 100,
        expenses: pt.expenses / 100,
        net: pt.netCashFlow / 100,
        savingsRate: pt.savingsRatePct,
      })),
    [series],
  )

  const categoryTotals = useMemo(() => {
    const map: Record<string, number> = {}
    for (const pt of series) {
      for (const [envId, cents] of Object.entries(pt.byEnvelope)) {
        map[envId] = (map[envId] ?? 0) + cents
      }
    }
    const grandTotal = Object.values(map).reduce((s, v) => s + v, 0)
    return Object.entries(map)
      .map(([envId, cents]) => ({
        id: envId,
        name: envelopeMap[envId]?.name ?? 'Uncategorized',
        cents,
        dollars: cents / 100,
        sharePct: grandTotal > 0 ? (cents / grandTotal) * 100 : 0,
      }))
      .sort((a, b) => b.cents - a.cents)
  }, [series, envelopeMap])

  const top5Categories = useMemo(() => categoryTotals.slice(0, 5), [categoryTotals])

  const categoryTrendData = useMemo(() => {
    return series.map((pt) => {
      const row: Record<string, string | number> = { name: pt.label }
      for (const cat of top5Categories) {
        row[cat.id] = (pt.byEnvelope[cat.id] ?? 0) / 100
      }
      return row
    })
  }, [series, top5Categories])

  return (
    <div className="space-y-6">
      {/* Header + Timeframe switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Analytics
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Multi-month cash flow trends, savings rate, and category spending patterns.
          </p>
        </div>

        <div
          className="inline-flex rounded-lg p-1"
          style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-default)' }}
          role="group"
          aria-label="Analytics timeframe"
        >
          {(
            [
              { id: '3m', label: '3M' },
              { id: '6m', label: '6M' },
              { id: '12m', label: '12M' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((opt) => {
            const active = timeframe === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                id={`analytics-tf-${opt.id}`}
                onClick={() => setTimeframe(opt.id)}
                className="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Period Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Avg. Monthly Income
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono-num" style={{ color: 'var(--positive-text)' }}>
            {formatCurrency(summary.avgIncome)}
          </div>
          <p className="mt-1 text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
            Total {formatCurrency(summary.totalIncome)}
          </p>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Avg. Monthly Spending
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono-num" style={{ color: 'var(--text-primary)' }}>
            {formatCurrency(summary.avgExpenses)}
          </div>
          <p className="mt-1 text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
            Total {formatCurrency(summary.totalExpenses)}
          </p>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Avg. Net Savings
          </div>
          <div
            className="mt-2 text-2xl font-semibold font-mono-num"
            style={{ color: summary.avgNet >= 0 ? 'var(--info-text)' : 'var(--danger-text)' }}
          >
            {formatCurrency(summary.avgNet, { showSign: true })}
          </div>
          <p className="mt-1 text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
            Period net {formatCurrency(summary.totalNet, { showSign: true })}
          </p>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Overall Savings Rate
          </div>
          <div
            className="mt-2 text-2xl font-semibold font-mono-num"
            style={{
              color:
                summary.savingsRatePct >= 20
                  ? 'var(--positive-text)'
                  : summary.savingsRatePct < 0
                    ? 'var(--danger-text)'
                    : 'var(--accent-text)',
            }}
          >
            {summary.totalIncome > 0 ? `${summary.savingsRatePct.toFixed(1)}%` : '—'}
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Net cash flow ÷ income
          </p>
        </div>
      </div>

      {/* Charts 1 & 2 */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="panel-card p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Income vs. Spending & Net Cash Flow
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Bars show monthly totals; sky line traces net cash flow
            </p>
          </div>
          <div className="h-[280px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={cashFlowChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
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
                  tickFormatter={(v: number) => `$${Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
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
                    name === 'income' ? 'Income' : name === 'expenses' ? 'Spending' : 'Net Cash Flow',
                  ]}
                />
                <ReferenceLine y={0} stroke={palette.grid} />
                <Bar dataKey="income" fill={palette.income} radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="expenses" fill={palette.expense} radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Line
                  type="monotone"
                  dataKey="net"
                  stroke={palette.net}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: palette.net }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-card p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Savings Rate Trend (%)
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Percentage of monthly income retained after net spending
            </p>
          </div>
          <div className="h-[280px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cashFlowChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="savingsRateGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.savingsRate} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={palette.savingsRate} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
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
                  tickFormatter={(v: number) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: palette.tooltipBg,
                    border: `1px solid ${palette.tooltipBorder}`,
                    borderRadius: 8,
                    color: palette.tooltipText,
                    fontSize: 12,
                  }}
                  formatter={(value: unknown) => [`${Number(value ?? 0).toFixed(1)}%`, 'Savings Rate']}
                />
                <ReferenceLine y={0} stroke={palette.grid} />
                <Area
                  type="monotone"
                  dataKey="savingsRate"
                  stroke={palette.savingsRate}
                  strokeWidth={2.5}
                  fill="url(#savingsRateGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts 3 & 4: Category Totals + Top 5 Category Monthly Trends */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="panel-card p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Spending by Category
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Net spending totals across selected timeframe
            </p>
          </div>

          {categoryTotals.length === 0 ? (
            <p className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No spending recorded in this period.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="h-[240px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={categoryTotals.slice(0, 7)}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid stroke={palette.grid} strokeDasharray="3 3" horizontal={false} />
                    <XAxis
                      type="number"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: palette.axisText, fontSize: 11 }}
                      tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      width={118}
                      tick={{ fill: palette.axisText, fontSize: 11 }}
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
                      formatter={(val: unknown) => [
                        formatCurrency(Math.round(Number(val ?? 0) * 100)),
                        'Net Spent',
                      ]}
                    />
                    <Bar dataKey="dollars" radius={[0, 4, 4, 0]} maxBarSize={20}>
                      {categoryTotals.slice(0, 7).map((entry, idx) => (
                        <Cell
                          key={entry.id}
                          fill={CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="border-t pt-3 space-y-1.5" style={{ borderColor: 'var(--border-default)' }}>
                {categoryTotals.slice(0, 8).map((cat, idx) => (
                  <div key={cat.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length] }}
                      />
                      <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                        {cat.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 font-mono-num shrink-0">
                      <span style={{ color: 'var(--text-muted)' }}>{cat.sharePct.toFixed(1)}%</span>
                      <span className="font-medium w-20 text-right" style={{ color: 'var(--text-primary)' }}>
                        {formatCurrency(cat.cents)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="panel-card p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Top 5 Category Trends
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Month-over-month net spending for largest categories
            </p>
          </div>
          {top5Categories.length === 0 ? (
            <p className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Not enough category spending data yet.
            </p>
          ) : (
            <>
              <div className="h-[280px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={categoryTrendData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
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
                      tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: palette.tooltipBg,
                        border: `1px solid ${palette.tooltipBorder}`,
                        borderRadius: 8,
                        color: palette.tooltipText,
                        fontSize: 12,
                      }}
                      formatter={(val: unknown, name: unknown) => [
                        formatCurrency(Math.round(Number(val ?? 0) * 100)),
                        envelopeMap[String(name)]?.name ?? String(name),
                      ]}
                    />
                    {top5Categories.map((cat, idx) => (
                      <Line
                        key={cat.id}
                        type="monotone"
                        dataKey={cat.id}
                        stroke={CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length]}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                {top5Categories.map((cat, idx) => (
                  <span key={cat.id} className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length] }}
                    />
                    {cat.name}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
