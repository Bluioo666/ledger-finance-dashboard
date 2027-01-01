import React, { useMemo, useState } from 'react'
import { CalendarClock, Info, Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react'
import { useFinance } from '../context/FinanceContext'
import {
  estimateMonthlyAmount,
  FREQUENCY_LABELS,
  getNextDueDate,
  getRuleOccurrencesInRange,
  makeOccurrenceKey,
} from '../engine/recurring'
import type { RecurrenceFrequency, RecurringRule } from '../types/finance'
import { firstDayOfMonth, formatShortDate, isValidISODate, lastDayOfMonth } from '../utils/dates'
import { centsToInputValue, formatCurrency, parseDollarsToCents } from '../utils/money'
import { Modal } from '../components/Modal'

export function RecurringView() {
  const {
    state,
    todayISO,
    currentMonthKey,
    addRecurringRule,
    updateRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    postRecurringNow,
    envelopeMap,
  } = useFinance()

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<RecurringRule | null>(null)
  const [type, setType] = useState<'expense' | 'income'>('expense')
  const [payee, setPayee] = useState('')
  const [amountRaw, setAmountRaw] = useState('')
  const [envelopeId, setEnvelopeId] = useState('')
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly')
  const [startDate, setStartDate] = useState(todayISO)
  const [endDate, setEndDate] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const groupedEnvelopes = useMemo(() => {
    return [...state.groups]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g) => ({
        group: g,
        items: state.envelopes.filter((e) => e.groupId === g.id && !e.archived).sort((a, b) => a.sortOrder - b.sortOrder),
      }))
      .filter((entry) => entry.items.length > 0)
  }, [state.groups, state.envelopes])

  const defaultEnvId = groupedEnvelopes[0]?.items[0]?.id ?? ''

  const monthlyEstimates = useMemo(() => {
    let income = 0
    let expenses = 0
    for (const rule of state.recurringRules) {
      if (!rule.active) continue
      const monthly = estimateMonthlyAmount(rule.amountCents, rule.frequency)
      if (rule.type === 'income') income += monthly
      else expenses += monthly
    }
    return { income, expenses, net: income - expenses }
  }, [state.recurringRules])

  const currentMonthSchedule = useMemo(() => {
    const start = firstDayOfMonth(currentMonthKey)
    const end = lastDayOfMonth(currentMonthKey)
    const entries: { rule: RecurringRule; date: string; key: string; isPosted: boolean; isPast: boolean }[] = []
    for (const rule of state.recurringRules) {
      if (!rule.active) continue
      const dates = getRuleOccurrencesInRange(rule, start, end)
      for (const date of dates) {
        const key = makeOccurrenceKey(rule.id, date)
        entries.push({
          rule,
          date,
          key,
          isPosted: Boolean(state.postedOccurrences[key]),
          isPast: date <= todayISO,
        })
      }
    }
    entries.sort((a, b) => a.date.localeCompare(b.date) || a.rule.payee.localeCompare(b.rule.payee))
    return entries
  }, [state.recurringRules, state.postedOccurrences, currentMonthKey, todayISO])

  const openCreate = () => {
    setEditing(null)
    setType('expense')
    setPayee('')
    setAmountRaw('')
    setEnvelopeId(defaultEnvId)
    setFrequency('monthly')
    setStartDate(todayISO)
    setEndDate('')
    setNote('')
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (rule: RecurringRule) => {
    setEditing(rule)
    setType(rule.type)
    setPayee(rule.payee)
    setAmountRaw(centsToInputValue(rule.amountCents))
    setEnvelopeId(rule.envelopeId ?? defaultEnvId)
    setFrequency(rule.frequency)
    setStartDate(rule.startDate)
    setEndDate(rule.endDate ?? '')
    setNote(rule.note ?? '')
    setError(null)
    setModalOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!payee.trim()) {
      setError('Payee name is required.')
      return
    }
    const amountCents = parseDollarsToCents(amountRaw, { allowNegative: false })
    if (amountCents === null || amountCents <= 0) {
      setError('Enter a positive USD amount.')
      return
    }
    if (!isValidISODate(startDate)) {
      setError('Choose a valid start date.')
      return
    }
    if (endDate && !isValidISODate(endDate)) {
      setError('Choose a valid end date or leave it blank.')
      return
    }
    if (type === 'expense' && !envelopeId) {
      setError('Select an envelope for this recurring expense.')
      return
    }

    const payload = {
      payee: payee.trim(),
      type,
      envelopeId: type === 'income' ? null : envelopeId,
      amountCents,
      frequency,
      startDate,
      endDate: endDate || null,
      note: note.trim() || undefined,
      active: editing ? editing.active : true,
    }

    if (editing) {
      updateRecurringRule({ ...editing, ...payload })
    } else {
      addRecurringRule(payload)
    }
    setModalOpen(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Recurring
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Automate fixed bills, subscriptions, and regular income.
          </p>
        </div>
        <button type="button" id="recurring-new-btn" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          New Recurring Rule
        </button>
      </div>

      {/* Policy note */}
      <div className="panel-subtle flex items-start gap-2.5 px-4 py-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
        <Info className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--info-text)' }} />
        <p className="leading-relaxed">
          <strong style={{ color: 'var(--text-primary)' }}>Current-month auto-post only:</strong> On app load, due active items for the current calendar month (up to today) are automatically posted once. Missed occurrences from prior months are never backfilled, and deleting a posted entry won&apos;t re-post it.
        </p>
      </div>

      {/* Monthly Estimates */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Est. Monthly Income
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono-num" style={{ color: 'var(--positive-text)' }}>
            {formatCurrency(monthlyEstimates.income)}
          </div>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Est. Monthly Bills
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono-num" style={{ color: 'var(--danger-text)' }}>
            {formatCurrency(monthlyEstimates.expenses)}
          </div>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Est. Recurring Net
          </div>
          <div
            className="mt-2 text-2xl font-semibold font-mono-num"
            style={{ color: monthlyEstimates.net >= 0 ? 'var(--text-primary)' : 'var(--danger-text)' }}
          >
            {formatCurrency(monthlyEstimates.net, { showSign: true })}
          </div>
        </div>
      </div>

      {/* Main layout: Rules list + Current Month schedule */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="panel-card overflow-x-auto xl:col-span-2">
          <div className="border-b px-4 py-3 flex items-center justify-between" style={{ borderColor: 'var(--border-default)' }}>
            <h2 className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Repeat className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
              Recurring Rules ({state.recurringRules.length})
            </h2>
          </div>

          {state.recurringRules.length === 0 ? (
            <div className="p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No recurring rules configured yet.
            </div>
          ) : (
            <table className="w-full min-w-[600px] border-collapse">
              <thead>
                <tr
                  className="border-b text-[11px] font-semibold uppercase tracking-wider"
                  style={{
                    borderColor: 'var(--border-default)',
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <th className="py-2 pl-4 pr-3 text-left">Payee & Category</th>
                  <th className="py-2 px-3 text-left">Cadence</th>
                  <th className="py-2 px-3 text-left">Next Due</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                  <th className="py-2 pl-2 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {state.recurringRules.map((rule) => {
                  const nextDue = getNextDueDate(rule, state.postedOccurrences, todayISO)
                  return (
                    <tr
                      key={rule.id}
                      className="border-b transition-colors hover:bg-[var(--bg-hover)]"
                      style={{
                        borderColor: 'var(--border-default)',
                        opacity: rule.active ? 1 : 0.55,
                      }}
                    >
                      <td className="py-3 pl-4 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                            {rule.payee}
                          </span>
                          {!rule.active && (
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase"
                              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                            >
                              Paused
                            </span>
                          )}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {rule.type === 'income'
                            ? 'Ready to Assign'
                            : (envelopeMap[rule.envelopeId ?? '']?.name ?? 'Category')}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {FREQUENCY_LABELS[rule.frequency]}
                      </td>
                      <td className="py-3 px-3 text-xs font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                        {nextDue ? formatShortDate(nextDue) : '—'}
                      </td>
                      <td
                        className="py-3 px-3 text-right font-mono-num text-sm font-medium"
                        style={{
                          color: rule.type === 'income' ? 'var(--positive-text)' : 'var(--text-primary)',
                        }}
                      >
                        {rule.type === 'income' ? '+' : '-'}
                        {formatCurrency(rule.amountCents)}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {rule.active && nextDue && (
                            <button
                              type="button"
                              onClick={() => postRecurringNow(rule.id, nextDue)}
                              className="btn-secondary py-1 px-2 text-[11px]"
                              title={`Post ${formatShortDate(nextDue)} occurrence now`}
                            >
                              Post Now
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleRecurringRule(rule.id)}
                            aria-label={rule.active ? `Pause ${rule.payee}` : `Resume ${rule.payee}`}
                            title={rule.active ? 'Pause rule' : 'Resume rule'}
                            className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {rule.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(rule)}
                            aria-label={`Edit ${rule.payee}`}
                            className="rounded p-1.5 hover:bg-[var(--bg-subtle)]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteRecurringRule(rule.id)}
                            aria-label={`Delete ${rule.payee}`}
                            className="rounded p-1.5 hover:bg-[var(--danger-soft)]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* This month schedule */}
        <div className="panel-card p-4">
          <div className="flex items-center gap-2 mb-3">
            <CalendarClock className="h-4 w-4" style={{ color: 'var(--warning-text)' }} />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              This Month&apos;s Schedule
            </h2>
          </div>

          {currentMonthSchedule.length === 0 ? (
            <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No active recurring occurrences this month.
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border-default)' }}>
              {currentMonthSchedule.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between py-2.5 text-xs"
                  style={{ borderColor: 'var(--border-default)' }}
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {item.rule.payee}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                        {formatShortDate(item.date)}
                      </span>
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: item.isPosted ? 'var(--positive-soft)' : 'var(--warning-soft)',
                          color: item.isPosted ? 'var(--positive-text)' : 'var(--warning-text)',
                        }}
                      >
                        {item.isPosted ? 'Posted' : item.isPast ? 'Skipped' : 'Scheduled'}
                      </span>
                    </div>
                  </div>
                  <span
                    className="font-mono-num font-medium shrink-0"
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
      </div>

      {/* Add / Edit Recurring Rule Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Recurring Rule' : 'New Recurring Rule'}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div
            className="grid grid-cols-2 gap-1 rounded-lg p-1"
            style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-default)' }}
          >
            {(['expense', 'income'] as const).map((t) => {
              const active = type === t
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className="rounded-md py-1.5 text-xs font-medium capitalize"
                  style={{
                    backgroundColor: active
                      ? t === 'income'
                        ? 'var(--positive-soft)'
                        : 'var(--danger-soft)'
                      : 'transparent',
                    color: active
                      ? t === 'income'
                        ? 'var(--positive-text)'
                        : 'var(--danger-text)'
                      : 'var(--text-secondary)',
                  }}
                >
                  {t}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rec-payee-input" className="field-label">
                Payee
              </label>
              <input
                id="rec-payee-input"
                type="text"
                placeholder="e.g. Monthly Rent"
                value={payee}
                onChange={(e) => setPayee(e.target.value)}
                className="field-input"
                autoFocus
              />
            </div>
            <div>
              <label htmlFor="rec-amount-input" className="field-label">
                Amount (USD)
              </label>
              <input
                id="rec-amount-input"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                className="field-input font-mono-num"
              />
            </div>
          </div>

          {type === 'expense' && (
            <div>
              <label htmlFor="rec-envelope-select" className="field-label">
                Category / Goal Envelope
              </label>
              <select
                id="rec-envelope-select"
                value={envelopeId}
                onChange={(e) => setEnvelopeId(e.target.value)}
                className="field-input"
              >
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
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="rec-frequency-select" className="field-label">
                Frequency
              </label>
              <select
                id="rec-frequency-select"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                className="field-input"
              >
                {Object.entries(FREQUENCY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-start-date" className="field-label">
                Start Date
              </label>
              <input
                id="rec-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="field-input font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="rec-end-date" className="field-label">
                End (opt.)
              </label>
              <input
                id="rec-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="field-input font-mono-num"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rec-note-input" className="field-label">
              Note (optional)
            </label>
            <input
              id="rec-note-input"
              type="text"
              placeholder="Optional memo..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="field-input"
            />
          </div>

          {error && (
            <p className="text-xs font-medium" style={{ color: 'var(--danger-text)' }}>
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" id="rec-save-btn" className="btn-primary">
              {editing ? 'Save Changes' : 'Create Rule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
