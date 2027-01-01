import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react'
import type {
  CategoryGroup,
  Envelope,
  FinanceState,
  ISODate,
  MonthKey,
  NavView,
  RecurringRule,
  Transaction,
  TransactionPreset,
} from '../types/finance'
import { createInitialState, SAVINGS_GROUP_ID } from '../data/defaults'
import { createSampleState } from '../data/sampleData'
import { autoPostCurrentMonthRecurring, makeOccurrenceKey } from '../engine/recurring'
import { loadState, loadTheme, saveState, saveTheme, type ThemeMode } from '../storage/persistence'
import { addMonths, getTodayISO, toMonthKey } from '../utils/dates'
import { createId } from '../utils/ids'

export interface ToastMessage {
  id: string
  tone: 'info' | 'success' | 'warning' | 'danger'
  message: string
}

export interface TransactionFilterSeed {
  envelopeId?: string | 'all'
  monthKey?: MonthKey | 'all'
  type?: Transaction['type'] | 'all'
}

type Action =
  | { type: 'COMPLETE_ONBOARDING'; startingBalanceCents: number }
  | { type: 'SET_STARTING_BALANCE'; cents: number }
  | { type: 'SET_ASSIGNMENT'; monthKey: MonthKey; envelopeId: string; cents: number }
  | { type: 'ADJUST_ASSIGNMENT'; monthKey: MonthKey; envelopeId: string; deltaCents: number }
  | { type: 'MOVE_MONEY'; monthKey: MonthKey; fromId: string | 'rta'; toId: string; cents: number }
  | { type: 'COPY_LAST_MONTH_ASSIGNMENTS'; monthKey: MonthKey }
  | { type: 'ADD_TRANSACTION'; tx: Omit<Transaction, 'id'> }
  | { type: 'UPDATE_TRANSACTION'; tx: Transaction }
  | { type: 'DELETE_TRANSACTION'; id: string }
  | { type: 'ADD_GROUP'; name: string }
  | { type: 'RENAME_GROUP'; id: string; name: string }
  | { type: 'DELETE_GROUP'; id: string }
  | { type: 'ADD_ENVELOPE'; groupId: string; name: string }
  | { type: 'UPDATE_ENVELOPE'; id: string; patch: Partial<Pick<Envelope, 'name' | 'groupId' | 'archived' | 'targetCents' | 'targetDate'>> }
  | { type: 'ADD_GOAL'; name: string; targetCents: number; targetDate: ISODate | null }
  | { type: 'DELETE_ENVELOPE'; id: string }
  | { type: 'ADD_RECURRING_RULE'; rule: Omit<RecurringRule, 'id'> }
  | { type: 'UPDATE_RECURRING_RULE'; rule: RecurringRule }
  | { type: 'TOGGLE_RECURRING_RULE'; id: string }
  | { type: 'DELETE_RECURRING_RULE'; id: string }
  | { type: 'POST_RECURRING_NOW'; ruleId: string; date: ISODate }
  | { type: 'LOAD_SAMPLE_DATA'; todayISO: ISODate }
  | { type: 'IMPORT_STATE'; state: FinanceState }
  | { type: 'RESET_ALL' }

function reducer(state: FinanceState, action: Action): FinanceState {
  switch (action.type) {
    case 'COMPLETE_ONBOARDING':
      return {
        ...state,
        startingBalanceCents: action.startingBalanceCents,
        onboardingComplete: true,
      }

    case 'SET_STARTING_BALANCE':
      return {
        ...state,
        startingBalanceCents: action.cents,
      }

    case 'SET_ASSIGNMENT': {
      const prevMonth = state.assignments[action.monthKey] ?? {}
      const nextMonth = { ...prevMonth }
      const safeCents = Math.max(0, Math.round(action.cents))
      if (safeCents === 0) {
        delete nextMonth[action.envelopeId]
      } else {
        nextMonth[action.envelopeId] = safeCents
      }
      const nextAssignments = { ...state.assignments }
      if (Object.keys(nextMonth).length === 0) {
        delete nextAssignments[action.monthKey]
      } else {
        nextAssignments[action.monthKey] = nextMonth
      }
      return { ...state, assignments: nextAssignments }
    }

    case 'ADJUST_ASSIGNMENT': {
      const current = state.assignments[action.monthKey]?.[action.envelopeId] ?? 0
      const next = Math.max(0, current + Math.round(action.deltaCents))
      return reducer(state, {
        type: 'SET_ASSIGNMENT',
        monthKey: action.monthKey,
        envelopeId: action.envelopeId,
        cents: next,
      })
    }

    case 'MOVE_MONEY': {
      const amount = Math.round(action.cents)
      if (amount <= 0 || action.fromId === action.toId) return state
      const monthMap = { ...(state.assignments[action.monthKey] ?? {}) }
      if (action.fromId !== 'rta') {
        const fromCurrent = monthMap[action.fromId] ?? 0
        monthMap[action.fromId] = fromCurrent - amount
      }
      monthMap[action.toId] = (monthMap[action.toId] ?? 0) + amount
      return {
        ...state,
        assignments: {
          ...state.assignments,
          [action.monthKey]: monthMap,
        },
      }
    }

    case 'COPY_LAST_MONTH_ASSIGNMENTS': {
      const prevMonthKey = addMonths(action.monthKey, -1)
      const prevMonth = state.assignments[prevMonthKey]
      if (!prevMonth) return state
      const existingIds = new Set(state.envelopes.filter((e) => !e.archived).map((e) => e.id))
      const copied: Record<string, number> = {}
      for (const [envId, cents] of Object.entries(prevMonth)) {
        if (existingIds.has(envId) && cents > 0) {
          copied[envId] = cents
        }
      }
      return {
        ...state,
        assignments: {
          ...state.assignments,
          [action.monthKey]: copied,
        },
      }
    }

    case 'ADD_TRANSACTION': {
      const newTx: Transaction = {
        ...action.tx,
        id: createId('tx'),
        envelopeId: action.tx.type === 'income' ? null : action.tx.envelopeId,
      }
      return {
        ...state,
        transactions: [newTx, ...state.transactions].sort((a, b) => b.date.localeCompare(a.date)),
      }
    }

    case 'UPDATE_TRANSACTION': {
      const normalized: Transaction = {
        ...action.tx,
        envelopeId: action.tx.type === 'income' ? null : action.tx.envelopeId,
      }
      return {
        ...state,
        transactions: state.transactions
          .map((t) => (t.id === normalized.id ? normalized : t))
          .sort((a, b) => b.date.localeCompare(a.date)),
      }
    }

    case 'DELETE_TRANSACTION':
      return {
        ...state,
        transactions: state.transactions.filter((t) => t.id !== action.id),
      }

    case 'ADD_GROUP': {
      const maxOrder = state.groups
        .filter((g) => !g.isSavingsGroup)
        .reduce((max, g) => Math.max(max, g.sortOrder), 0)
      const newGroup: CategoryGroup = {
        id: createId('group'),
        name: action.name.trim(),
        sortOrder: maxOrder + 1,
      }
      return { ...state, groups: [...state.groups, newGroup] }
    }

    case 'RENAME_GROUP':
      return {
        ...state,
        groups: state.groups.map((g) => (g.id === action.id ? { ...g, name: action.name.trim() } : g)),
      }

    case 'DELETE_GROUP': {
      const group = state.groups.find((g) => g.id === action.id)
      if (!group || group.isSavingsGroup) return state
      const envIds = new Set(state.envelopes.filter((e) => e.groupId === action.id).map((e) => e.id))
      const hasTx = state.transactions.some((t) => t.envelopeId && envIds.has(t.envelopeId))
      const hasRule = state.recurringRules.some((r) => r.envelopeId && envIds.has(r.envelopeId))
      if (hasTx || hasRule) return state
      const nextAssignments = { ...state.assignments }
      for (const mk of Object.keys(nextAssignments)) {
        const cleaned = { ...nextAssignments[mk] }
        for (const id of envIds) delete cleaned[id]
        nextAssignments[mk] = cleaned
      }
      return {
        ...state,
        groups: state.groups.filter((g) => g.id !== action.id),
        envelopes: state.envelopes.filter((e) => e.groupId !== action.id),
        assignments: nextAssignments,
      }
    }

    case 'ADD_ENVELOPE': {
      const maxOrder = state.envelopes
        .filter((e) => e.groupId === action.groupId)
        .reduce((max, e) => Math.max(max, e.sortOrder), 0)
      const newEnv: Envelope = {
        id: createId('env'),
        groupId: action.groupId,
        name: action.name.trim(),
        sortOrder: maxOrder + 1,
      }
      return { ...state, envelopes: [...state.envelopes, newEnv] }
    }

    case 'ADD_GOAL': {
      const hasSavingsGroup = state.groups.some((g) => g.id === SAVINGS_GROUP_ID)
      const groups = hasSavingsGroup
        ? state.groups
        : [...state.groups, { id: SAVINGS_GROUP_ID, name: 'Savings Goals', sortOrder: 99, isSavingsGroup: true }]
      const maxOrder = state.envelopes
        .filter((e) => e.isGoal)
        .reduce((max, e) => Math.max(max, e.sortOrder), 0)
      const newGoal: Envelope = {
        id: createId('goal'),
        groupId: SAVINGS_GROUP_ID,
        name: action.name.trim(),
        sortOrder: maxOrder + 1,
        isGoal: true,
        targetCents: Math.max(0, Math.round(action.targetCents)),
        targetDate: action.targetDate,
      }
      return { ...state, groups, envelopes: [...state.envelopes, newGoal] }
    }

    case 'UPDATE_ENVELOPE':
      return {
        ...state,
        envelopes: state.envelopes.map((e) => (e.id === action.id ? { ...e, ...action.patch } : e)),
      }

    case 'DELETE_ENVELOPE': {
      const hasTx = state.transactions.some((t) => t.envelopeId === action.id)
      const hasRule = state.recurringRules.some((r) => r.envelopeId === action.id)
      if (hasTx || hasRule) return state
      const nextAssignments = { ...state.assignments }
      for (const mk of Object.keys(nextAssignments)) {
        if (action.id in nextAssignments[mk]) {
          const cleaned = { ...nextAssignments[mk] }
          delete cleaned[action.id]
          nextAssignments[mk] = cleaned
        }
      }
      return {
        ...state,
        envelopes: state.envelopes.filter((e) => e.id !== action.id),
        assignments: nextAssignments,
      }
    }

    case 'ADD_RECURRING_RULE': {
      const rule: RecurringRule = {
        ...action.rule,
        id: createId('rec'),
        envelopeId: action.rule.type === 'income' ? null : action.rule.envelopeId,
      }
      return { ...state, recurringRules: [...state.recurringRules, rule] }
    }

    case 'UPDATE_RECURRING_RULE': {
      const normalized: RecurringRule = {
        ...action.rule,
        envelopeId: action.rule.type === 'income' ? null : action.rule.envelopeId,
      }
      return {
        ...state,
        recurringRules: state.recurringRules.map((r) => (r.id === normalized.id ? normalized : r)),
      }
    }

    case 'TOGGLE_RECURRING_RULE':
      return {
        ...state,
        recurringRules: state.recurringRules.map((r) => (r.id === action.id ? { ...r, active: !r.active } : r)),
      }

    case 'DELETE_RECURRING_RULE':
      return {
        ...state,
        recurringRules: state.recurringRules.filter((r) => r.id !== action.id),
      }

    case 'POST_RECURRING_NOW': {
      const rule = state.recurringRules.find((r) => r.id === action.ruleId)
      if (!rule) return state
      const key = makeOccurrenceKey(rule.id, action.date)
      if (state.postedOccurrences[key]) return state
      const tx: Transaction = {
        id: createId('tx'),
        date: action.date,
        payee: rule.payee,
        type: rule.type,
        envelopeId: rule.type === 'income' ? null : rule.envelopeId,
        amountCents: rule.amountCents,
        note: rule.note ? `${rule.note} (Recurring)` : 'Posted from recurring rule',
        recurringRuleId: rule.id,
        occurrenceKey: key,
      }
      return {
        ...state,
        transactions: [tx, ...state.transactions].sort((a, b) => b.date.localeCompare(a.date)),
        postedOccurrences: { ...state.postedOccurrences, [key]: true },
      }
    }

    case 'LOAD_SAMPLE_DATA':
      return createSampleState(action.todayISO)

    case 'IMPORT_STATE':
      return { ...action.state, onboardingComplete: true }

    case 'RESET_ALL':
      return createInitialState()

    default:
      return state
  }
}

interface FinanceContextValue {
  state: FinanceState
  todayISO: ISODate
  currentMonthKey: MonthKey
  selectedMonthKey: MonthKey
  setSelectedMonthKey: (mk: MonthKey) => void
  activeView: NavView
  setActiveView: (view: NavView) => void
  theme: ThemeMode
  toggleTheme: () => void
  setTheme: (theme: ThemeMode) => void
  toasts: ToastMessage[]
  pushToast: (message: string, tone?: ToastMessage['tone']) => void
  dismissToast: (id: string) => void
  // Navigation helper with filter seed
  jumpToTransactions: (seed: TransactionFilterSeed) => void
  txFilterSeed: TransactionFilterSeed | null
  clearTxFilterSeed: () => void
  // Quick-add modal
  txModalState: { open: boolean; editing: Transaction | null; preset?: TransactionPreset }
  openQuickAdd: (preset?: TransactionPreset) => void
  openEditTransaction: (tx: Transaction) => void
  closeTxModal: () => void
  // Move money modal
  moveMoneyState: { open: boolean; monthKey: MonthKey; initialFrom?: string | 'rta'; initialTo?: string }
  openMoveMoney: (monthKey: MonthKey, initialFrom?: string | 'rta', initialTo?: string) => void
  closeMoveMoney: () => void
  // Actions
  completeOnboarding: (startingBalanceCents: number) => void
  setStartingBalance: (cents: number) => void
  setAssignment: (monthKey: MonthKey, envelopeId: string, cents: number) => void
  adjustAssignment: (monthKey: MonthKey, envelopeId: string, deltaCents: number) => void
  moveMoney: (monthKey: MonthKey, fromId: string | 'rta', toId: string, cents: number) => void
  copyLastMonthAssignments: (monthKey: MonthKey) => void
  addTransaction: (tx: Omit<Transaction, 'id'>) => void
  updateTransaction: (tx: Transaction) => void
  deleteTransaction: (id: string) => void
  addGroup: (name: string) => void
  renameGroup: (id: string, name: string) => void
  deleteGroup: (id: string) => boolean
  addEnvelope: (groupId: string, name: string) => void
  updateEnvelope: (id: string, patch: Partial<Pick<Envelope, 'name' | 'groupId' | 'archived' | 'targetCents' | 'targetDate'>>) => void
  addGoal: (name: string, targetCents: number, targetDate: ISODate | null) => void
  deleteEnvelope: (id: string) => boolean
  addRecurringRule: (rule: Omit<RecurringRule, 'id'>) => void
  updateRecurringRule: (rule: RecurringRule) => void
  toggleRecurringRule: (id: string) => void
  deleteRecurringRule: (id: string) => void
  postRecurringNow: (ruleId: string, date: ISODate) => void
  loadSampleData: () => void
  importState: (state: FinanceState) => void
  resetAllData: () => void
  envelopeMap: Record<string, Envelope>
}

const FinanceContext = createContext<FinanceContextValue | null>(null)

function initializeState(): { state: FinanceState; postedCount: number } {
  const loaded = loadState()
  const todayISO = getTodayISO()
  const { nextState, postedTransactions } = autoPostCurrentMonthRecurring(loaded, todayISO)
  if (postedTransactions.length > 0) {
    saveState(nextState)
  }
  return { state: nextState, postedCount: postedTransactions.length }
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const todayISO = useMemo(() => getTodayISO(), [])
  const currentMonthKey = useMemo(() => toMonthKey(todayISO), [todayISO])

  const [initResult] = useState(initializeState)
  const [state, dispatch] = useReducer(reducer, initResult.state)
  const [selectedMonthKey, setSelectedMonthKey] = useState<MonthKey>(currentMonthKey)
  const [activeView, setActiveView] = useState<NavView>('overview')
  const [theme, setThemeState] = useState<ThemeMode>(() => loadTheme())
  const [toasts, setToasts] = useState<ToastMessage[]>(() =>
    initResult.postedCount > 0
      ? [
          {
            id: createId('toast'),
            tone: 'info',
            message: `Auto-posted ${initResult.postedCount} due recurring transaction${initResult.postedCount === 1 ? '' : 's'} for this month.`,
          },
        ]
      : [],
  )
  const [txFilterSeed, setTxFilterSeed] = useState<TransactionFilterSeed | null>(null)
  const [txModalState, setTxModalState] = useState<{
    open: boolean
    editing: Transaction | null
    preset?: TransactionPreset
  }>({ open: false, editing: null })
  const [moveMoneyState, setMoveMoneyState] = useState<{
    open: boolean
    monthKey: MonthKey
    initialFrom?: string | 'rta'
    initialTo?: string
  }>({ open: false, monthKey: currentMonthKey })

  // Sync state to localStorage
  useEffect(() => {
    saveState(state)
  }, [state])

  // Sync theme to document root & localStorage
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    saveTheme(theme)
  }, [theme])

  const pushToast = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = createId('toast')
    setToasts((prev) => [...prev, { id, tone, message }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4500)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  // Keyboard shortcut: 'n' opens quick-add transaction modal when not focused on an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (e.key === 'n' && state.onboardingComplete && !txModalState.open && !moveMoneyState.open) {
        e.preventDefault()
        setTxModalState({ open: true, editing: null })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state.onboardingComplete, txModalState.open, moveMoneyState.open])

  const envelopeMap = useMemo(() => {
    const map: Record<string, Envelope> = {}
    for (const env of state.envelopes) map[env.id] = env
    return map
  }, [state.envelopes])

  const value: FinanceContextValue = useMemo(
    () => ({
      state,
      todayISO,
      currentMonthKey,
      selectedMonthKey,
      setSelectedMonthKey,
      activeView,
      setActiveView,
      theme,
      toggleTheme: () => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')),
      setTheme: setThemeState,
      toasts,
      pushToast,
      dismissToast,
      jumpToTransactions: (seed) => {
        setTxFilterSeed(seed)
        setActiveView('transactions')
      },
      txFilterSeed,
      clearTxFilterSeed: () => setTxFilterSeed(null),
      txModalState,
      openQuickAdd: (preset) => setTxModalState({ open: true, editing: null, preset }),
      openEditTransaction: (tx) => setTxModalState({ open: true, editing: tx }),
      closeTxModal: () => setTxModalState({ open: false, editing: null }),
      moveMoneyState,
      openMoveMoney: (monthKey, initialFrom, initialTo) =>
        setMoveMoneyState({ open: true, monthKey, initialFrom, initialTo }),
      closeMoveMoney: () => setMoveMoneyState((prev) => ({ ...prev, open: false })),
      completeOnboarding: (startingBalanceCents) => {
        dispatch({ type: 'COMPLETE_ONBOARDING', startingBalanceCents })
        pushToast('Workspace ready. Assign your cash into envelopes to get started.', 'success')
      },
      setStartingBalance: (cents) => {
        dispatch({ type: 'SET_STARTING_BALANCE', cents })
        pushToast('Starting cash balance updated.', 'success')
      },
      setAssignment: (monthKey, envelopeId, cents) =>
        dispatch({ type: 'SET_ASSIGNMENT', monthKey, envelopeId, cents }),
      adjustAssignment: (monthKey, envelopeId, deltaCents) =>
        dispatch({ type: 'ADJUST_ASSIGNMENT', monthKey, envelopeId, deltaCents }),
      moveMoney: (monthKey, fromId, toId, cents) => {
        dispatch({ type: 'MOVE_MONEY', monthKey, fromId, toId, cents })
        pushToast('Money moved successfully.', 'success')
      },
      copyLastMonthAssignments: (monthKey) => {
        const prevKey = addMonths(monthKey, -1)
        if (!state.assignments[prevKey]) {
          pushToast('No assignments found in the previous month.', 'warning')
          return
        }
        dispatch({ type: 'COPY_LAST_MONTH_ASSIGNMENTS', monthKey })
        pushToast('Copied previous month assignments.', 'success')
      },
      addTransaction: (tx) => {
        dispatch({ type: 'ADD_TRANSACTION', tx })
        pushToast(`Added ${tx.payee || tx.type}.`, 'success')
      },
      updateTransaction: (tx) => {
        dispatch({ type: 'UPDATE_TRANSACTION', tx })
        pushToast('Transaction updated.', 'success')
      },
      deleteTransaction: (id) => {
        dispatch({ type: 'DELETE_TRANSACTION', id })
        pushToast('Transaction deleted.', 'info')
      },
      addGroup: (name) => {
        if (!name.trim()) return
        dispatch({ type: 'ADD_GROUP', name })
        pushToast(`Created group "${name.trim()}".`, 'success')
      },
      renameGroup: (id, name) => {
        if (!name.trim()) return
        dispatch({ type: 'RENAME_GROUP', id, name })
      },
      deleteGroup: (id) => {
        const envIds = new Set(state.envelopes.filter((e) => e.groupId === id).map((e) => e.id))
        const inUse =
          state.transactions.some((t) => t.envelopeId && envIds.has(t.envelopeId)) ||
          state.recurringRules.some((r) => r.envelopeId && envIds.has(r.envelopeId))
        if (inUse) {
          pushToast('Cannot delete group while its categories have transactions or recurring rules.', 'warning')
          return false
        }
        dispatch({ type: 'DELETE_GROUP', id })
        pushToast('Category group deleted.', 'info')
        return true
      },
      addEnvelope: (groupId, name) => {
        if (!name.trim()) return
        dispatch({ type: 'ADD_ENVELOPE', groupId, name })
        pushToast(`Added category "${name.trim()}".`, 'success')
      },
      updateEnvelope: (id, patch) => {
        dispatch({ type: 'UPDATE_ENVELOPE', id, patch })
      },
      addGoal: (name, targetCents, targetDate) => {
        if (!name.trim()) return
        dispatch({ type: 'ADD_GOAL', name, targetCents, targetDate })
        pushToast(`Created savings goal "${name.trim()}".`, 'success')
      },
      deleteEnvelope: (id) => {
        const inUse =
          state.transactions.some((t) => t.envelopeId === id) ||
          state.recurringRules.some((r) => r.envelopeId === id)
        if (inUse) {
          pushToast('Cannot delete a category/goal that has transactions or recurring rules.', 'warning')
          return false
        }
        dispatch({ type: 'DELETE_ENVELOPE', id })
        pushToast('Removed category.', 'info')
        return true
      },
      addRecurringRule: (rule) => {
        dispatch({ type: 'ADD_RECURRING_RULE', rule })
        pushToast(`Saved recurring rule "${rule.payee}".`, 'success')
      },
      updateRecurringRule: (rule) => {
        dispatch({ type: 'UPDATE_RECURRING_RULE', rule })
        pushToast(`Updated "${rule.payee}".`, 'success')
      },
      toggleRecurringRule: (id) => {
        dispatch({ type: 'TOGGLE_RECURRING_RULE', id })
      },
      deleteRecurringRule: (id) => {
        dispatch({ type: 'DELETE_RECURRING_RULE', id })
        pushToast('Recurring rule deleted.', 'info')
      },
      postRecurringNow: (ruleId, date) => {
        dispatch({ type: 'POST_RECURRING_NOW', ruleId, date })
        pushToast('Recurring transaction posted to ledger.', 'success')
      },
      loadSampleData: () => {
        dispatch({ type: 'LOAD_SAMPLE_DATA', todayISO })
        setSelectedMonthKey(currentMonthKey)
        pushToast('Loaded 3 months of sample budget data.', 'success')
      },
      importState: (nextState) => {
        dispatch({ type: 'IMPORT_STATE', state: nextState })
        setSelectedMonthKey(currentMonthKey)
        pushToast('Backup imported successfully.', 'success')
      },
      resetAllData: () => {
        dispatch({ type: 'RESET_ALL' })
        setSelectedMonthKey(currentMonthKey)
        pushToast('All data cleared.', 'info')
      },
      envelopeMap,
    }),
    [
      state,
      todayISO,
      currentMonthKey,
      selectedMonthKey,
      activeView,
      theme,
      toasts,
      pushToast,
      dismissToast,
      txFilterSeed,
      txModalState,
      moveMoneyState,
      envelopeMap,
    ],
  )

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext)
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider')
  return ctx
}
