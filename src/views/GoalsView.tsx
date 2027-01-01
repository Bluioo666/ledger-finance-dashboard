import React, { useMemo, useState } from 'react'
import { Calendar, CheckCircle2, Pencil, Plus, Target, Trash2, Wallet } from 'lucide-react'
import { useFinance } from '../context/FinanceContext'
import { computeAllTimeEnvelopeBalances, computeGoalProgress, computeReadyToAssign } from '../engine/budget'
import type { Envelope } from '../types/finance'
import { formatShortDate } from '../utils/dates'
import { centsToInputValue, formatCurrency, parseDollarsToCents } from '../utils/money'
import { Modal } from '../components/Modal'

export function GoalsView() {
  const {
    state,
    todayISO,
    selectedMonthKey,
    addGoal,
    updateEnvelope,
    deleteEnvelope,
    openMoveMoney,
    openQuickAdd,
  } = useFinance()

  const [modalOpen, setModalOpen] = useState(false)
  const [editingGoal, setEditingGoal] = useState<Envelope | null>(null)
  const [name, setName] = useState('')
  const [targetRaw, setTargetRaw] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [error, setError] = useState<string | null>(null)

  const balances = useMemo(() => computeAllTimeEnvelopeBalances(state), [state])
  const rta = useMemo(
    () => computeReadyToAssign(state, selectedMonthKey).readyToAssign,
    [state, selectedMonthKey],
  )

  const goals = useMemo(() => {
    return state.envelopes
      .filter((e) => e.isGoal && !e.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((goal) => {
        const balance = balances[goal.id] ?? 0
        const progress = computeGoalProgress(balance, goal.targetCents ?? 0, goal.targetDate, todayISO)
        return { goal, progress }
      })
  }, [state.envelopes, balances, todayISO])

  const totals = useMemo(() => {
    let saved = 0
    let target = 0
    let fundedCount = 0
    for (const g of goals) {
      saved += g.progress.availableCents
      target += g.progress.targetCents
      if (g.progress.isFunded) fundedCount += 1
    }
    const pct = target > 0 ? Math.max(0, Math.min(100, (saved / target) * 100)) : 0
    return { saved, target, pct, fundedCount }
  }, [goals])

  const openCreate = () => {
    setEditingGoal(null)
    setName('')
    setTargetRaw('')
    setTargetDate('')
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (goal: Envelope) => {
    setEditingGoal(goal)
    setName(goal.name)
    setTargetRaw(goal.targetCents ? centsToInputValue(goal.targetCents) : '')
    setTargetDate(goal.targetDate ?? '')
    setError(null)
    setModalOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Goal name is required.')
      return
    }
    const targetCents = parseDollarsToCents(targetRaw, { allowNegative: false })
    if (targetCents === null || targetCents <= 0) {
      setError('Enter a positive target amount.')
      return
    }
    if (editingGoal) {
      updateEnvelope(editingGoal.id, {
        name: name.trim(),
        targetCents,
        targetDate: targetDate || null,
      })
    } else {
      addGoal(name.trim(), targetCents, targetDate || null)
    }
    setModalOpen(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Savings Goals
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Each goal is a special envelope funded from Ready to Assign — spending from a goal reduces its progress directly.
          </p>
        </div>
        <button type="button" id="goals-new-btn" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          New Goal
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Total Saved Across Goals
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono-num" style={{ color: 'var(--positive-text)' }}>
            {formatCurrency(totals.saved)}
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            {totals.pct.toFixed(1)}% of {formatCurrency(totals.target)} combined target
          </p>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Funded Goals
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono-num" style={{ color: 'var(--text-primary)' }}>
            {totals.fundedCount} / {goals.length}
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Active target envelopes
          </p>
        </div>
        <div className="panel-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Available Ready to Assign
          </div>
          <div
            className="mt-2 text-2xl font-semibold font-mono-num"
            style={{ color: rta < 0 ? 'var(--danger-text)' : 'var(--accent-text)' }}
          >
            {formatCurrency(rta)}
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Ready to allocate into goals
          </p>
        </div>
      </div>

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <div className="panel-card p-12 text-center">
          <Target className="mx-auto h-8 w-8 mb-3" style={{ color: 'var(--text-muted)' }} />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            No savings goals yet
          </h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Create a goal like an Emergency Fund, Vacation, or New Laptop.
          </p>
          <button type="button" onClick={openCreate} className="btn-primary mt-4">
            <Plus className="h-4 w-4" />
            Create First Goal
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map(({ goal, progress }) => (
            <div key={goal.id} className="panel-card p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {goal.name}
                      </h2>
                      {progress.isFunded && (
                        <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--positive-text)' }} />
                      )}
                    </div>
                    {goal.targetDate && (
                      <div
                        className="mt-1 flex items-center gap-1.5 text-xs"
                        style={{ color: progress.isPastDue ? 'var(--danger-text)' : 'var(--text-muted)' }}
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        <span>
                          Target {formatShortDate(goal.targetDate)}
                          {progress.isPastDue ? ' (past due)' : ''}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(goal)}
                      aria-label={`Edit ${goal.name}`}
                      className="rounded p-1.5 hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteEnvelope(goal.id)}
                      aria-label={`Delete ${goal.name}`}
                      className="rounded p-1.5 hover:bg-[var(--danger-soft)]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xl font-semibold font-mono-num" style={{ color: 'var(--text-primary)' }}>
                      {formatCurrency(progress.availableCents)}
                    </span>
                    <span className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      of {formatCurrency(progress.targetCents)}
                    </span>
                  </div>

                  <div
                    className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full"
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

                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="font-mono-num font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {progress.progressPct.toFixed(1)}%
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {progress.isFunded ? (
                        <strong style={{ color: 'var(--positive-text)' }}>Goal reached</strong>
                      ) : (
                        <>
                          <span className="font-mono-num">{formatCurrency(progress.remainingCents)}</span> to go
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {!progress.isFunded && progress.requiredMonthlyCents !== null && (
                  <div
                    className="mt-3 rounded-lg px-3 py-2 text-xs flex items-center justify-between"
                    style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                  >
                    <span>Required pace</span>
                    <span className="font-mono-num font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {formatCurrency(progress.requiredMonthlyCents)}/mo
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  id={`fund-goal-${goal.id}`}
                  onClick={() => openMoveMoney(selectedMonthKey, 'rta', goal.id)}
                  className="btn-primary flex-1 text-xs py-2"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Fund Goal
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openQuickAdd({
                      type: 'expense',
                      envelopeId: goal.id,
                      payee: `${goal.name} Withdrawal`,
                    })
                  }
                  className="btn-secondary text-xs py-2"
                >
                  Spend
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Goal CRUD Modal */}
      <Modal
        open={modalOpen}
        title={editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
        subtitle="Tracked as an envelope inside Savings Goals."
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="goal-name-input" className="field-label">
              Goal Name
            </label>
            <input
              id="goal-name-input"
              type="text"
              placeholder="e.g. Emergency Fund"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
              className="field-input"
              autoFocus
            />
          </div>
          <div>
            <label htmlFor="goal-target-input" className="field-label">
              Target Amount (USD)
            </label>
            <div className="relative">
              <span
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono-num text-sm"
                style={{ color: 'var(--text-muted)' }}
              >
                $
              </span>
              <input
                id="goal-target-input"
                type="text"
                inputMode="decimal"
                placeholder="5000.00"
                value={targetRaw}
                onChange={(e) => {
                  setTargetRaw(e.target.value)
                  setError(null)
                }}
                className="field-input pl-7 font-mono-num"
              />
            </div>
          </div>
          <div>
            <label htmlFor="goal-date-input" className="field-label">
              Target Date (optional)
            </label>
            <input
              id="goal-date-input"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="field-input font-mono-num"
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
            <button type="submit" id="goal-save-btn" className="btn-primary">
              {editingGoal ? 'Save Changes' : 'Create Goal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
