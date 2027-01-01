import React, { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderPlus,
  Plus,
  Target,
  Trash2,
} from 'lucide-react'
import { useFinance } from '../context/FinanceContext'
import { computeEnvelopeMetricsForMonth } from '../engine/budget'
import { addMonths, formatMonthLabel } from '../utils/dates'
import { formatCurrency, parseAssignmentInput } from '../utils/money'
import { Modal } from '../components/Modal'

export function BudgetView() {
  const {
    state,
    currentMonthKey,
    selectedMonthKey,
    setSelectedMonthKey,
    setAssignment,
    copyLastMonthAssignments,
    openMoveMoney,
    jumpToTransactions,
    addGroup,
    renameGroup,
    deleteGroup,
    addEnvelope,
    updateEnvelope,
    deleteEnvelope,
    addGoal,
  } = useFinance()

  const [editingCell, setEditingCell] = useState<{ envId: string; draft: string } | null>(null)
  const [groupModalOpen, setGroupModalOpen] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [addingEnvGroupId, setAddingEnvGroupId] = useState<string | null>(null)
  const [newEnvName, setNewEnvName] = useState('')
  const [editingGroupId, setEditingGroupId] = useState<{ id: string; draft: string } | null>(null)
  const [editingEnvName, setEditingEnvName] = useState<{ id: string; draft: string } | null>(null)
  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const [newGoalName, setNewGoalName] = useState('')
  const [newGoalTarget, setNewGoalTarget] = useState('')
  const [newGoalDate, setNewGoalDate] = useState('')

  const summary = useMemo(
    () => computeEnvelopeMetricsForMonth(state, selectedMonthKey),
    [state, selectedMonthKey],
  )

  const sortedGroups = useMemo(() => {
    const regular = state.groups
      .filter((g) => !g.isSavingsGroup)
      .sort((a, b) => a.sortOrder - b.sortOrder)
    const savings = state.groups.filter((g) => g.isSavingsGroup)
    return [...regular, ...savings]
  }, [state.groups])

  const startEditAssigned = (envId: string, currentCents: number) => {
    setEditingCell({
      envId,
      draft: currentCents === 0 ? '' : (currentCents / 100).toFixed(2),
    })
  }

  const commitEditAssigned = () => {
    if (!editingCell) return
    const current = summary.byEnvelope[editingCell.envId]?.assigned ?? 0
    const parsed = parseAssignmentInput(editingCell.draft, current)
    if (parsed !== null) {
      setAssignment(selectedMonthKey, editingCell.envId, parsed)
    }
    setEditingCell(null)
  }

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newGroupName.trim()) return
    addGroup(newGroupName)
    setNewGroupName('')
    setGroupModalOpen(false)
  }

  const handleCreateEnvelope = (groupId: string) => {
    if (!newEnvName.trim()) {
      setAddingEnvGroupId(null)
      return
    }
    addEnvelope(groupId, newEnvName)
    setNewEnvName('')
    setAddingEnvGroupId(null)
  }

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newGoalName.trim()) return
    const parsed = Math.round(Number(newGoalTarget.replace(/[$,\s]/g, '') || '0') * 100)
    addGoal(newGoalName, Number.isFinite(parsed) && parsed > 0 ? parsed : 0, newGoalDate || null)
    setNewGoalName('')
    setNewGoalTarget('')
    setNewGoalDate('')
    setGoalModalOpen(false)
  }

  const isOverassigned = summary.readyToAssign < 0
  const isZero = summary.readyToAssign === 0

  return (
    <div className="space-y-5">
      {/* Header + Month Picker */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Budget
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Assign every dollar across spending categories and savings goals. Negative balances carry forward in the same category.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center rounded-lg border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
          >
            <button
              type="button"
              id="budget-prev-month"
              onClick={() => setSelectedMonthKey(addMonths(selectedMonthKey, -1))}
              aria-label="Previous month"
              className="p-2 hover:bg-[var(--bg-hover)] rounded-l-lg"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span
              className="min-w-[144px] text-center text-sm font-semibold px-2"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatMonthLabel(selectedMonthKey)}
            </span>
            <button
              type="button"
              id="budget-next-month"
              onClick={() => setSelectedMonthKey(addMonths(selectedMonthKey, 1))}
              aria-label="Next month"
              className="p-2 hover:bg-[var(--bg-hover)] rounded-r-lg"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {selectedMonthKey !== currentMonthKey && (
            <button
              type="button"
              onClick={() => setSelectedMonthKey(currentMonthKey)}
              className="btn-secondary"
            >
              Today
            </button>
          )}
        </div>
      </div>

      {/* Ready to Assign hero banner + quick toolbar */}
      <div
        className="panel-card flex flex-wrap items-center justify-between gap-4 p-4"
        style={{
          backgroundColor: isOverassigned ? 'var(--danger-soft)' : 'var(--bg-surface)',
        }}
      >
        <div className="flex items-center gap-3.5">
          {isOverassigned && (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: 'rgba(244,63,94,0.18)', color: 'var(--danger-text)' }}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
          )}
          <div>
            <div
              className="text-xs font-medium uppercase tracking-wider"
              style={{
                color: isOverassigned
                  ? 'var(--danger-text)'
                  : isZero
                    ? 'var(--text-muted)'
                    : 'var(--positive-text)',
              }}
            >
              {isOverassigned
                ? `Overassigned by ${formatCurrency(Math.abs(summary.readyToAssign))}`
                : isZero
                  ? 'All Dollars Assigned'
                  : 'Ready to Assign'}
            </div>
            <div className="flex items-baseline gap-3 mt-0.5">
              <span
                id="budget-rta-amount"
                className="text-2xl font-semibold font-mono-num tracking-tight"
                style={{
                  color: isOverassigned
                    ? 'var(--danger-text)'
                    : isZero
                      ? 'var(--text-primary)'
                      : 'var(--positive-text)',
                }}
              >
                {formatCurrency(summary.readyToAssign)}
              </span>
              {summary.futureAssignedCents > 0 && (
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  ({formatCurrency(summary.futureAssignedCents)} budgeted in future months)
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="budget-move-money-btn"
            onClick={() => openMoveMoney(selectedMonthKey, 'rta')}
            className="btn-secondary"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Move Money
          </button>
          <button
            type="button"
            id="budget-copy-last-month-btn"
            onClick={() => copyLastMonthAssignments(selectedMonthKey)}
            className="btn-secondary"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Last Month
          </button>
          <button
            type="button"
            id="budget-add-group-btn"
            onClick={() => setGroupModalOpen(true)}
            className="btn-secondary"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Add Group
          </button>
        </div>
      </div>

      {/* Month summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="panel-subtle px-3.5 py-2.5">
          <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Assigned
          </div>
          <div className="mt-0.5 text-sm font-semibold font-mono-num" style={{ color: 'var(--text-primary)' }}>
            {formatCurrency(summary.totalAssigned)}
          </div>
        </div>
        <div className="panel-subtle px-3.5 py-2.5">
          <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Activity
          </div>
          <div
            className="mt-0.5 text-sm font-semibold font-mono-num"
            style={{ color: summary.totalActivity < 0 ? 'var(--danger-text)' : 'var(--text-primary)' }}
          >
            {formatCurrency(summary.totalActivity)}
          </div>
        </div>
        <div className="panel-subtle px-3.5 py-2.5">
          <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Total Available
          </div>
          <div className="mt-0.5 text-sm font-semibold font-mono-num" style={{ color: 'var(--positive-text)' }}>
            {formatCurrency(summary.totalAvailable)}
          </div>
        </div>
        <div className="panel-subtle px-3.5 py-2.5">
          <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Overspent
          </div>
          <div
            className="mt-0.5 text-sm font-semibold font-mono-num"
            style={{ color: summary.totalOverspent < 0 ? 'var(--danger-text)' : 'var(--text-secondary)' }}
          >
            {summary.totalOverspent < 0
              ? `${formatCurrency(summary.totalOverspent)} (${summary.overspentCount})`
              : '$0.00'}
          </div>
        </div>
      </div>

      {/* Grouped Envelope Table */}
      <div className="panel-card overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr
              className="border-b text-[11px] font-semibold uppercase tracking-wider"
              style={{
                borderColor: 'var(--border-default)',
                color: 'var(--text-muted)',
                backgroundColor: 'var(--bg-subtle)',
              }}
            >
              <th className="py-2.5 pl-4 pr-3 text-left">Category / Envelope</th>
              <th className="py-2.5 px-3 text-right w-40">Assigned</th>
              <th className="py-2.5 px-3 text-right w-36">Activity</th>
              <th className="py-2.5 pl-3 pr-4 text-right w-40">Available</th>
            </tr>
          </thead>
          <tbody>
            {sortedGroups.map((group) => {
              const groupEnvelopes = state.envelopes
                .filter((e) => e.groupId === group.id && !e.archived)
                .sort((a, b) => a.sortOrder - b.sortOrder)

              const gAssigned = groupEnvelopes.reduce(
                (s, e) => s + (summary.byEnvelope[e.id]?.assigned ?? 0),
                0,
              )
              const gActivity = groupEnvelopes.reduce(
                (s, e) => s + (summary.byEnvelope[e.id]?.activity ?? 0),
                0,
              )
              const gAvailable = groupEnvelopes.reduce(
                (s, e) => s + (summary.byEnvelope[e.id]?.available ?? 0),
                0,
              )

              return (
                <React.Fragment key={group.id}>
                  {/* Group header row */}
                  <tr
                    className="border-b"
                    style={{
                      borderColor: 'var(--border-default)',
                      backgroundColor: 'var(--bg-subtle)',
                    }}
                  >
                    <td className="py-2 pl-4 pr-3">
                      <div className="flex items-center gap-2">
                        {group.isSavingsGroup && (
                          <Target className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} />
                        )}
                        {editingGroupId?.id === group.id ? (
                          <input
                            type="text"
                            value={editingGroupId.draft}
                            onChange={(e) => setEditingGroupId({ id: group.id, draft: e.target.value })}
                            onBlur={() => {
                              renameGroup(group.id, editingGroupId.draft)
                              setEditingGroupId(null)
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                renameGroup(group.id, editingGroupId.draft)
                                setEditingGroupId(null)
                              } else if (e.key === 'Escape') {
                                setEditingGroupId(null)
                              }
                            }}
                            className="field-input py-0.5 px-2 text-xs font-semibold max-w-[200px]"
                            autoFocus
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              !group.isSavingsGroup && setEditingGroupId({ id: group.id, draft: group.name })
                            }
                            className="text-xs font-semibold tracking-wide"
                            style={{ color: 'var(--text-primary)' }}
                            title={group.isSavingsGroup ? 'Savings Goals envelopes' : 'Click to rename group'}
                          >
                            {group.name}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (group.isSavingsGroup) {
                              setGoalModalOpen(true)
                            } else {
                              setAddingEnvGroupId(group.id)
                              setNewEnvName('')
                            }
                          }}
                          className="rounded p-1 hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--text-muted)' }}
                          title={group.isSavingsGroup ? 'Add savings goal' : 'Add category'}
                          aria-label={group.isSavingsGroup ? 'Add savings goal' : `Add category to ${group.name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        {!group.isSavingsGroup && (
                          <button
                            type="button"
                            onClick={() => deleteGroup(group.id)}
                            className="rounded p-1 hover:bg-[var(--bg-hover)]"
                            style={{ color: 'var(--text-muted)' }}
                            title="Delete group"
                            aria-label={`Delete group ${group.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      {formatCurrency(gAssigned)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      {formatCurrency(gActivity)}
                    </td>
                    <td className="py-2 pl-3 pr-4 text-right font-mono-num text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {formatCurrency(gAvailable)}
                    </td>
                  </tr>

                  {/* Envelope rows */}
                  {groupEnvelopes.map((env) => {
                    const m = summary.byEnvelope[env.id] ?? {
                      assigned: 0,
                      activity: 0,
                      carryover: 0,
                      available: 0,
                    }
                    const isEditing = editingCell?.envId === env.id

                    const pillBg =
                      m.available < 0
                        ? 'var(--danger-soft)'
                        : m.available > 0
                          ? 'var(--positive-soft)'
                          : 'var(--bg-subtle)'
                    const pillColor =
                      m.available < 0
                        ? 'var(--danger-text)'
                        : m.available > 0
                          ? 'var(--positive-text)'
                          : 'var(--text-muted)'

                    return (
                      <tr
                        key={env.id}
                        className="group border-b transition-colors hover:bg-[var(--bg-hover)]"
                        style={{ borderColor: 'var(--border-default)' }}
                      >
                        <td className="py-2.5 pl-6 pr-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              {editingEnvName?.id === env.id ? (
                                <input
                                  type="text"
                                  value={editingEnvName.draft}
                                  onChange={(e) => setEditingEnvName({ id: env.id, draft: e.target.value })}
                                  onBlur={() => {
                                    if (editingEnvName.draft.trim()) {
                                      updateEnvelope(env.id, { name: editingEnvName.draft.trim() })
                                    }
                                    setEditingEnvName(null)
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      if (editingEnvName.draft.trim()) {
                                        updateEnvelope(env.id, { name: editingEnvName.draft.trim() })
                                      }
                                      setEditingEnvName(null)
                                    } else if (e.key === 'Escape') {
                                      setEditingEnvName(null)
                                    }
                                  }}
                                  className="field-input py-0.5 px-2 text-sm max-w-[200px]"
                                  autoFocus
                                />
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setEditingEnvName({ id: env.id, draft: env.name })}
                                  className="text-sm font-medium text-left hover:underline"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {env.name}
                                </button>
                              )}
                              {env.isGoal && env.targetCents ? (
                                <span
                                  className="ml-2 text-[11px] font-mono-num"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  Target {formatCurrency(env.targetCents, { hideDecimalsWhenWhole: true })}
                                </span>
                              ) : null}
                            </div>

                            <button
                              type="button"
                              onClick={() => deleteEnvelope(env.id)}
                              className="opacity-0 group-hover:opacity-100 rounded p-1 transition-opacity hover:bg-[var(--bg-hover)]"
                              style={{ color: 'var(--text-muted)' }}
                              title="Delete category"
                              aria-label={`Delete ${env.name}`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </td>

                        {/* Assigned inline cell */}
                        <td className="py-2 px-3 text-right">
                          {isEditing ? (
                            <input
                              id={`assign-input-${env.id}`}
                              type="text"
                              inputMode="decimal"
                              value={editingCell.draft}
                              onChange={(e) => setEditingCell({ envId: env.id, draft: e.target.value })}
                              onBlur={commitEditAssigned}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEditAssigned()
                                else if (e.key === 'Escape') setEditingCell(null)
                              }}
                              placeholder="0.00 or +50"
                              className="field-input py-1 px-2 text-right font-mono-num text-sm w-32 ml-auto"
                              autoFocus
                            />
                          ) : (
                            <button
                              type="button"
                              id={`assign-cell-${env.id}`}
                              onClick={() => startEditAssigned(env.id, m.assigned)}
                              className="w-32 rounded-md px-2 py-1 text-right font-mono-num text-sm transition-colors hover:bg-[var(--bg-subtle)]"
                              style={{
                                color: m.assigned === 0 ? 'var(--text-muted)' : 'var(--text-primary)',
                                border: '1px solid transparent',
                              }}
                              title="Click to edit assigned amount (supports +50 / -25)"
                            >
                              {formatCurrency(m.assigned)}
                            </button>
                          )}
                        </td>

                        {/* Activity cell (click jumps to Transactions filtered to this envelope & month) */}
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              jumpToTransactions({
                                monthKey: selectedMonthKey,
                                envelopeId: env.id,
                                type: 'all',
                              })
                            }
                            className="font-mono-num text-sm hover:underline"
                            style={{
                              color:
                                m.activity < 0
                                  ? 'var(--text-secondary)'
                                  : m.activity > 0
                                    ? 'var(--info-text)'
                                    : 'var(--text-muted)',
                            }}
                            title="View transactions for this envelope"
                          >
                            {formatCurrency(m.activity)}
                          </button>
                        </td>

                        {/* Available pill */}
                        <td className="py-2 pl-3 pr-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              m.available < 0
                                ? openMoveMoney(selectedMonthKey, 'rta', env.id)
                                : openMoveMoney(selectedMonthKey, env.id)
                            }
                            className="inline-flex items-center justify-end rounded-full px-2.5 py-0.5 font-mono-num text-xs font-semibold min-w-[84px]"
                            style={{ backgroundColor: pillBg, color: pillColor }}
                            title={
                              m.carryover !== 0
                                ? `Includes ${formatCurrency(m.carryover)} carried over from previous month. Click to move money.`
                                : 'Click to move money'
                            }
                          >
                            {formatCurrency(m.available)}
                          </button>
                        </td>
                      </tr>
                    )
                  })}

                  {/* Inline new category row */}
                  {addingEnvGroupId === group.id && (
                    <tr className="border-b" style={{ borderColor: 'var(--border-default)' }}>
                      <td colSpan={4} className="py-2 pl-6 pr-4">
                        <div className="flex items-center gap-2 max-w-md">
                          <input
                            type="text"
                            placeholder="New category name..."
                            value={newEnvName}
                            onChange={(e) => setNewEnvName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCreateEnvelope(group.id)
                              else if (e.key === 'Escape') setAddingEnvGroupId(null)
                            }}
                            className="field-input py-1.5 text-sm"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => handleCreateEnvelope(group.id)}
                            className="btn-primary py-1.5 text-xs shrink-0"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingEnvGroupId(null)}
                            className="btn-ghost py-1.5 text-xs shrink-0"
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Add Group Modal */}
      <Modal
        open={groupModalOpen}
        title="Add Category Group"
        onClose={() => setGroupModalOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div>
            <label htmlFor="new-group-name" className="field-label">
              Group Name
            </label>
            <input
              id="new-group-name"
              type="text"
              placeholder="e.g. Home Maintenance"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              className="field-input"
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setGroupModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Create Group
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Goal Modal (quick create from Savings Goals group header) */}
      <Modal
        open={goalModalOpen}
        title="New Savings Goal"
        subtitle="Goals appear as envelopes so funding never double-counts."
        onClose={() => setGoalModalOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div>
            <label htmlFor="budget-new-goal-name" className="field-label">
              Goal Name
            </label>
            <input
              id="budget-new-goal-name"
              type="text"
              placeholder="e.g. House Down Payment"
              value={newGoalName}
              onChange={(e) => setNewGoalName(e.target.value)}
              className="field-input"
              autoFocus
            />
          </div>
          <div>
            <label htmlFor="budget-new-goal-target" className="field-label">
              Target Amount (USD)
            </label>
            <input
              id="budget-new-goal-target"
              type="text"
              inputMode="decimal"
              placeholder="5000.00"
              value={newGoalTarget}
              onChange={(e) => setNewGoalTarget(e.target.value)}
              className="field-input font-mono-num"
            />
          </div>
          <div>
            <label htmlFor="budget-new-goal-date" className="field-label">
              Target Date (optional)
            </label>
            <input
              id="budget-new-goal-date"
              type="date"
              value={newGoalDate}
              onChange={(e) => setNewGoalDate(e.target.value)}
              className="field-input font-mono-num"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setGoalModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Create Goal
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
