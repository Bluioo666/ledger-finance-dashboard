import React, { useEffect, useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { useFinance } from '../context/FinanceContext'
import { computeEnvelopeMetricsForMonth } from '../engine/budget'
import { formatMonthLabel } from '../utils/dates'
import { formatCurrency, parseDollarsToCents } from '../utils/money'
import { Modal } from './Modal'

export function MoveMoneyModal() {
  const { state, moveMoneyState, closeMoveMoney, moveMoney } = useFinance()
  const { open, monthKey, initialFrom, initialTo } = moveMoneyState

  const summary = useMemo(
    () => computeEnvelopeMetricsForMonth(state, monthKey),
    [state, monthKey],
  )

  const groupedEnvelopes = useMemo(() => {
    const groups = [...state.groups].sort((a, b) => a.sortOrder - b.sortOrder)
    return groups
      .map((g) => ({
        group: g,
        items: state.envelopes
          .filter((e) => e.groupId === g.id && !e.archived)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      }))
      .filter((entry) => entry.items.length > 0)
  }, [state.groups, state.envelopes])

  const defaultTo = groupedEnvelopes[0]?.items[0]?.id ?? ''

  const [fromId, setFromId] = useState<string>('rta')
  const [toId, setToId] = useState<string>(defaultTo)
  const [amountRaw, setAmountRaw] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setFromId(initialFrom ?? 'rta')
    const target = initialTo ?? defaultTo
    setToId(target === (initialFrom ?? 'rta') ? (groupedEnvelopes[0]?.items[1]?.id ?? target) : target)
    setAmountRaw('')
  }, [open, initialFrom, initialTo, defaultTo, groupedEnvelopes])

  const sourceAvailable =
    fromId === 'rta' ? summary.readyToAssign : (summary.byEnvelope[fromId]?.available ?? 0)
  const targetAvailable = summary.byEnvelope[toId]?.available ?? 0

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const cents = parseDollarsToCents(amountRaw, { allowNegative: false })
    if (cents === null || cents <= 0) {
      setError('Enter a positive amount to move.')
      return
    }
    if (!toId) {
      setError('Select a destination envelope.')
      return
    }
    if (fromId === toId) {
      setError('Source and destination must be different.')
      return
    }
    moveMoney(monthKey, fromId, toId, cents)
    closeMoveMoney()
  }

  return (
    <Modal
      open={open}
      title="Move Money"
      subtitle={`Reallocate budgeted funds for ${formatMonthLabel(monthKey)}.`}
      onClose={closeMoveMoney}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="move-from-select" className="field-label">
            From
          </label>
          <select
            id="move-from-select"
            value={fromId}
            onChange={(e) => {
              setFromId(e.target.value)
              setError(null)
            }}
            className="field-input"
          >
            <option value="rta">
              Ready to Assign ({formatCurrency(summary.readyToAssign)})
            </option>
            {groupedEnvelopes.map(({ group, items }) => (
              <optgroup key={group.id} label={group.name}>
                {items.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name} ({formatCurrency(summary.byEnvelope[env.id]?.available ?? 0)})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-center">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
          >
            <ArrowRight className="h-3.5 w-3.5 rotate-90" />
          </div>
        </div>

        <div>
          <label htmlFor="move-to-select" className="field-label">
            To
          </label>
          <select
            id="move-to-select"
            value={toId}
            onChange={(e) => {
              setToId(e.target.value)
              setError(null)
            }}
            className="field-input"
          >
            {groupedEnvelopes.map(({ group, items }) => (
              <optgroup key={group.id} label={group.name}>
                {items.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name} ({formatCurrency(summary.byEnvelope[env.id]?.available ?? 0)})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="move-amount-input" className="field-label mb-1">
              Amount (USD)
            </label>
            {sourceAvailable > 0 && (
              <button
                type="button"
                onClick={() => setAmountRaw((sourceAvailable / 100).toFixed(2))}
                className="text-[11px] font-medium mb-1 hover:underline"
                style={{ color: 'var(--accent-text)' }}
              >
                Use max ({formatCurrency(sourceAvailable)})
              </button>
            )}
          </div>
          <div className="relative">
            <span
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono-num text-sm"
              style={{ color: 'var(--text-muted)' }}
            >
              $
            </span>
            <input
              id="move-amount-input"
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

        {targetAvailable < 0 && (
          <button
            type="button"
            onClick={() => setAmountRaw((Math.abs(targetAvailable) / 100).toFixed(2))}
            className="w-full rounded-lg px-3 py-2 text-left text-xs transition-colors"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger-text)' }}
          >
            Cover overspending of <strong>{formatCurrency(Math.abs(targetAvailable))}</strong>
          </button>
        )}

        {error && (
          <p className="text-xs font-medium" style={{ color: 'var(--danger-text)' }}>
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button type="button" onClick={closeMoveMoney} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" id="move-money-submit-btn" className="btn-primary">
            Move Funds
          </button>
        </div>
      </form>
    </Modal>
  )
}
