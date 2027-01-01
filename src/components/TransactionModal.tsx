import React, { useEffect, useMemo, useState } from 'react'
import { useFinance } from '../context/FinanceContext'
import type { TransactionType } from '../types/finance'
import { isValidISODate } from '../utils/dates'
import { centsToInputValue, parseDollarsToCents } from '../utils/money'
import { Modal } from './Modal'

export function TransactionModal() {
  const {
    state,
    todayISO,
    txModalState,
    closeTxModal,
    addTransaction,
    updateTransaction,
    deleteTransaction,
  } = useFinance()

  const { open, editing, preset } = txModalState

  const [type, setType] = useState<TransactionType>('expense')
  const [amountRaw, setAmountRaw] = useState('')
  const [date, setDate] = useState(todayISO)
  const [payee, setPayee] = useState('')
  const [envelopeId, setEnvelopeId] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const groupedEnvelopes = useMemo(() => {
    const groups = [...state.groups].sort((a, b) => a.sortOrder - b.sortOrder)
    return groups
      .map((g) => ({
        group: g,
        items: state.envelopes
          .filter((e) => e.groupId === g.id && (!e.archived || e.id === editing?.envelopeId))
          .sort((a, b) => a.sortOrder - b.sortOrder),
      }))
      .filter((entry) => entry.items.length > 0)
  }, [state.groups, state.envelopes, editing?.envelopeId])

  const firstEnvelopeId = groupedEnvelopes[0]?.items[0]?.id ?? ''

  useEffect(() => {
    if (!open) return
    setError(null)
    if (editing) {
      setType(editing.type)
      setAmountRaw(centsToInputValue(editing.amountCents))
      setDate(editing.date)
      setPayee(editing.payee)
      setEnvelopeId(editing.envelopeId ?? firstEnvelopeId)
      setNote(editing.note ?? '')
    } else {
      setType(preset?.type ?? 'expense')
      setAmountRaw(preset?.amountCents ? centsToInputValue(preset.amountCents) : '')
      setDate(preset?.date ?? todayISO)
      setPayee(preset?.payee ?? '')
      setEnvelopeId(preset?.envelopeId ?? firstEnvelopeId)
      setNote(preset?.note ?? '')
    }
  }, [open, editing, preset, todayISO, firstEnvelopeId])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const amountCents = parseDollarsToCents(amountRaw, { allowNegative: false })
    if (amountCents === null || amountCents <= 0) {
      setError('Enter a positive USD amount.')
      return
    }
    if (!isValidISODate(date)) {
      setError('Choose a valid date.')
      return
    }
    if (!payee.trim()) {
      setError('Payee / description is required.')
      return
    }
    if (type !== 'income' && !envelopeId) {
      setError('Select a category or savings goal envelope.')
      return
    }

    const payload = {
      date,
      payee: payee.trim(),
      type,
      envelopeId: type === 'income' ? null : envelopeId,
      amountCents,
      note: note.trim() || undefined,
      recurringRuleId: editing?.recurringRuleId ?? null,
      occurrenceKey: editing?.occurrenceKey ?? null,
    }

    if (editing) {
      updateTransaction({ ...editing, ...payload })
    } else {
      addTransaction(payload)
    }
    closeTxModal()
  }

  return (
    <Modal
      open={open}
      title={editing ? 'Edit Transaction' : 'Add Transaction'}
      subtitle={
        type === 'income'
          ? 'Adds directly to Total Cash and Ready to Assign.'
          : type === 'refund'
            ? 'Adds back into Total Cash and the selected envelope.'
            : 'Subtracts from Total Cash and the selected envelope.'
      }
      onClose={closeTxModal}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type segmented control */}
        <div
          className="grid grid-cols-3 gap-1 rounded-lg p-1"
          style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-default)' }}
          role="group"
          aria-label="Transaction type"
        >
          {(
            [
              { id: 'expense', label: 'Expense' },
              { id: 'income', label: 'Income' },
              { id: 'refund', label: 'Refund' },
            ] as const
          ).map((opt) => {
            const active = type === opt.id
            const activeBg =
              opt.id === 'expense'
                ? 'var(--danger-soft)'
                : opt.id === 'income'
                  ? 'var(--positive-soft)'
                  : 'var(--info-soft)'
            const activeText =
              opt.id === 'expense'
                ? 'var(--danger-text)'
                : opt.id === 'income'
                  ? 'var(--positive-text)'
                  : 'var(--info-text)'

            return (
              <button
                key={opt.id}
                type="button"
                id={`tx-type-${opt.id}`}
                onClick={() => setType(opt.id)}
                className="rounded-md py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: active ? activeBg : 'transparent',
                  color: active ? activeText : 'var(--text-secondary)',
                }}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        {/* Amount + Date */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="tx-amount-input" className="field-label">
              Amount (USD)
            </label>
            <div className="relative">
              <span
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono-num text-sm"
                style={{ color: 'var(--text-muted)' }}
              >
                $
              </span>
              <input
                id="tx-amount-input"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={amountRaw}
                onChange={(e) => {
                  setAmountRaw(e.target.value)
                  setError(null)
                }}
                className="field-input pl-7 font-mono-num"
                autoFocus
              />
            </div>
          </div>
          <div>
            <label htmlFor="tx-date-input" className="field-label">
              Date
            </label>
            <input
              id="tx-date-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="field-input font-mono-num"
            />
          </div>
        </div>

        {/* Payee */}
        <div>
          <label htmlFor="tx-payee-input" className="field-label">
            Payee
          </label>
          <input
            id="tx-payee-input"
            type="text"
            placeholder={type === 'income' ? 'e.g. Employer Payroll' : 'e.g. Trader Market'}
            value={payee}
            onChange={(e) => {
              setPayee(e.target.value)
              setError(null)
            }}
            className="field-input"
          />
        </div>

        {/* Category / Goal envelope */}
        {type !== 'income' ? (
          <div>
            <label htmlFor="tx-envelope-select" className="field-label">
              Category / Goal Envelope
            </label>
            <select
              id="tx-envelope-select"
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
        ) : (
          <div className="panel-subtle px-3 py-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Inflow goes straight into <strong style={{ color: 'var(--positive-text)' }}>Ready to Assign</strong>.
          </div>
        )}

        {/* Note */}
        <div>
          <label htmlFor="tx-note-input" className="field-label">
            Note (optional)
          </label>
          <input
            id="tx-note-input"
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

        <div className="flex items-center justify-between gap-2 pt-2">
          {editing ? (
            <button
              type="button"
              id="tx-delete-btn"
              onClick={() => {
                deleteTransaction(editing.id)
                closeTxModal()
              }}
              className="btn-ghost"
              style={{ color: 'var(--danger-text)' }}
            >
              Delete
            </button>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={closeTxModal} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" id="tx-save-btn" className="btn-primary">
              {editing ? 'Save Changes' : 'Add Transaction'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
