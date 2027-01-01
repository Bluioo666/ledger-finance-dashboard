import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useFinance } from '../context/FinanceContext'
import type { TransactionType } from '../types/finance'
import { formatMonthLabel, formatShortDate, toMonthKey } from '../utils/dates'
import { formatCurrency } from '../utils/money'

type SortField = 'date' | 'amount'
type SortDir = 'asc' | 'desc'

export function TransactionsView() {
  const {
    state,
    txFilterSeed,
    clearTxFilterSeed,
    openQuickAdd,
    openEditTransaction,
    deleteTransaction,
    envelopeMap,
  } = useFinance()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<TransactionType | 'all'>('all')
  const [envelopeFilter, setEnvelopeFilter] = useState<string>('all')
  const [monthFilter, setMonthFilter] = useState<string>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sortField, setSortField] = useState<SortField>('date')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  // Apply filter seed when navigated from Budget Activity or Overview
  useEffect(() => {
    if (!txFilterSeed) return
    if (txFilterSeed.envelopeId !== undefined) setEnvelopeFilter(txFilterSeed.envelopeId)
    if (txFilterSeed.monthKey !== undefined) {
      setMonthFilter(txFilterSeed.monthKey)
      setDateFrom('')
      setDateTo('')
    }
    if (txFilterSeed.type !== undefined) setTypeFilter(txFilterSeed.type)
    clearTxFilterSeed()
  }, [txFilterSeed, clearTxFilterSeed])

  const availableMonths = useMemo(() => {
    const set = new Set<string>()
    for (const tx of state.transactions) set.add(toMonthKey(tx.date))
    return [...set].sort((a, b) => b.localeCompare(a))
  }, [state.transactions])

  const groupedEnvelopes = useMemo(() => {
    return [...state.groups]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g) => ({
        group: g,
        items: state.envelopes.filter((e) => e.groupId === g.id).sort((a, b) => a.sortOrder - b.sortOrder),
      }))
      .filter((entry) => entry.items.length > 0)
  }, [state.groups, state.envelopes])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = state.transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false
      if (envelopeFilter !== 'all') {
        if (envelopeFilter === 'rta') {
          if (tx.type !== 'income') return false
        } else if (tx.envelopeId !== envelopeFilter) {
          return false
        }
      }
      if (monthFilter !== 'all' && toMonthKey(tx.date) !== monthFilter) return false
      if (dateFrom && tx.date < dateFrom) return false
      if (dateTo && tx.date > dateTo) return false
      if (q) {
        const envName = tx.envelopeId ? (envelopeMap[tx.envelopeId]?.name ?? '').toLowerCase() : 'ready to assign'
        const hay = `${tx.payee} ${tx.note ?? ''} ${envName}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    rows.sort((a, b) => {
      if (sortField === 'date') {
        const cmp = a.date.localeCompare(b.date)
        return sortDir === 'desc' ? -cmp : cmp
      }
      const signedA = a.type === 'expense' ? -a.amountCents : a.amountCents
      const signedB = b.type === 'expense' ? -b.amountCents : b.amountCents
      return sortDir === 'desc' ? signedB - signedA : signedA - signedB
    })
    return rows
  }, [state.transactions, search, typeFilter, envelopeFilter, monthFilter, dateFrom, dateTo, sortField, sortDir, envelopeMap])

  const totals = useMemo(() => {
    let inflows = 0
    let outflows = 0
    for (const tx of filtered) {
      if (tx.type === 'income' || tx.type === 'refund') inflows += tx.amountCents
      else outflows += tx.amountCents
    }
    return { inflows, outflows, net: inflows - outflows }
  }, [filtered])

  const hasActiveFilters =
    search.trim() !== '' ||
    typeFilter !== 'all' ||
    envelopeFilter !== 'all' ||
    monthFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== ''

  const resetFilters = () => {
    setSearch('')
    setTypeFilter('all')
    setEnvelopeFilter('all')
    setMonthFilter('all')
    setDateFrom('')
    setDateTo('')
  }

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortField(field)
      setSortDir('desc')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Transactions
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Search, filter, edit, and reconcile your unified cash ledger.
          </p>
        </div>
        <button
          type="button"
          id="transactions-add-btn"
          onClick={() => openQuickAdd()}
          className="btn-primary"
        >
          <Plus className="h-4 w-4" />
          Add Transaction
        </button>
      </div>

      {/* Filters bar */}
      <div className="panel-card p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative xl:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              id="tx-search-input"
              type="text"
              placeholder="Search payee, category, or note..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="field-input pl-9"
            />
          </div>

          <select
            id="tx-filter-type"
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TransactionType | 'all')}
            className="field-input"
          >
            <option value="all">All Types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income (RTA)</option>
            <option value="refund">Refunds</option>
          </select>

          <select
            id="tx-filter-envelope"
            aria-label="Filter by category"
            value={envelopeFilter}
            onChange={(e) => setEnvelopeFilter(e.target.value)}
            className="field-input"
          >
            <option value="all">All Categories</option>
            <option value="rta">Ready to Assign</option>
            {groupedEnvelopes.map(({ group, items }) => (
              <optgroup key={group.id} label={group.name}>
                {items.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          <select
            id="tx-filter-month"
            aria-label="Filter by month"
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value)
              if (e.target.value !== 'all') {
                setDateFrom('')
                setDateTo('')
              }
            }}
            className="field-input"
          >
            <option value="all">All Months</option>
            {availableMonths.map((mk) => (
              <option key={mk} value={mk}>
                {formatMonthLabel(mk)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>Custom range:</span>
            <input
              type="date"
              aria-label="Start date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value)
                if (e.target.value) setMonthFilter('all')
              }}
              className="field-input py-1 px-2 text-xs w-36 font-mono-num"
            />
            <span style={{ color: 'var(--text-muted)' }}>to</span>
            <input
              type="date"
              aria-label="End date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value)
                if (e.target.value) setMonthFilter('all')
              }}
              className="field-input py-1 px-2 text-xs w-36 font-mono-num"
            />
            {hasActiveFilters && (
              <button type="button" onClick={resetFilters} className="btn-ghost text-xs">
                <X className="h-3.5 w-3.5" />
                Clear filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>
              {filtered.length} transaction{filtered.length === 1 ? '' : 's'}
            </span>
            <span style={{ color: 'var(--text-secondary)' }}>
              In:{' '}
              <strong className="font-mono-num" style={{ color: 'var(--positive-text)' }}>
                {formatCurrency(totals.inflows)}
              </strong>
            </span>
            <span style={{ color: 'var(--text-secondary)' }}>
              Out:{' '}
              <strong className="font-mono-num" style={{ color: 'var(--danger-text)' }}>
                {formatCurrency(totals.outflows)}
              </strong>
            </span>
            <span style={{ color: 'var(--text-secondary)' }}>
              Net:{' '}
              <strong
                className="font-mono-num"
                style={{ color: totals.net >= 0 ? 'var(--positive-text)' : 'var(--danger-text)' }}
              >
                {formatCurrency(totals.net, { showSign: true })}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="panel-card overflow-x-auto">
        <table className="w-full min-w-[700px] border-collapse">
          <thead>
            <tr
              className="border-b text-[11px] font-semibold uppercase tracking-wider"
              style={{
                borderColor: 'var(--border-default)',
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <th className="py-2.5 pl-4 pr-3 text-left w-32">
                <button
                  type="button"
                  onClick={() => toggleSort('date')}
                  className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-[var(--text-primary)]"
                >
                  Date
                  {sortField === 'date' &&
                    (sortDir === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
                </button>
              </th>
              <th className="py-2.5 px-3 text-left">Payee & Note</th>
              <th className="py-2.5 px-3 text-left w-48">Category / Goal</th>
              <th className="py-2.5 px-3 text-left w-28">Type</th>
              <th className="py-2.5 px-3 text-right w-36">
                <button
                  type="button"
                  onClick={() => toggleSort('amount')}
                  className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-[var(--text-primary)]"
                >
                  Amount
                  {sortField === 'amount' &&
                    (sortDir === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
                </button>
              </th>
              <th className="py-2.5 pl-2 pr-4 text-right w-20">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                  {hasActiveFilters
                    ? 'No transactions match your current filters.'
                    : 'No transactions recorded yet. Click Add Transaction to enter your first one.'}
                </td>
              </tr>
            ) : (
              filtered.map((tx) => {
                const isInflow = tx.type === 'income' || tx.type === 'refund'
                const badgeBg =
                  tx.type === 'income'
                    ? 'var(--positive-soft)'
                    : tx.type === 'refund'
                      ? 'var(--info-soft)'
                      : 'var(--bg-subtle)'
                const badgeColor =
                  tx.type === 'income'
                    ? 'var(--positive-text)'
                    : tx.type === 'refund'
                      ? 'var(--info-text)'
                      : 'var(--text-secondary)'

                return (
                  <tr
                    key={tx.id}
                    className="border-b transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ borderColor: 'var(--border-default)' }}
                  >
                    <td
                      className="py-2.5 pl-4 pr-3 font-mono-num text-xs whitespace-nowrap"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {formatShortDate(tx.date)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                        {tx.payee}
                      </div>
                      {tx.note && (
                        <div className="text-[11px] truncate max-w-md" style={{ color: 'var(--text-muted)' }}>
                          {tx.note}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {tx.type === 'income'
                        ? 'Ready to Assign'
                        : (envelopeMap[tx.envelopeId ?? '']?.name ?? 'Unknown')}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium capitalize"
                        style={{ backgroundColor: badgeBg, color: badgeColor }}
                      >
                        {tx.type}
                      </span>
                    </td>
                    <td
                      className="py-2.5 px-3 text-right font-mono-num text-sm font-medium whitespace-nowrap"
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
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditTransaction(tx)}
                          aria-label={`Edit ${tx.payee}`}
                          className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTransaction(tx.id)}
                          aria-label={`Delete ${tx.payee}`}
                          className="rounded p-1.5 hover:bg-[var(--danger-soft)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
