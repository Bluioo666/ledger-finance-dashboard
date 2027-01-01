import type { FinanceState } from '../types/finance'
import { createInitialState } from '../data/defaults'
import { isValidISODate, isValidMonthKey } from '../utils/dates'

export const STORAGE_KEY = 'ledger_finance_state_v1'
export const THEME_KEY = 'ledger_theme_v1'

export type ThemeMode = 'dark' | 'light'

export interface BackupValidationResult {
  ok: true
  state: FinanceState
  summary: {
    groupCount: number
    envelopeCount: number
    goalCount: number
    transactionCount: number
    recurringCount: number
    startingBalanceCents: number
  }
}

export interface BackupValidationError {
  ok: false
  error: string
}

function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
}

function isFiniteInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && Number.isInteger(val)
}

export function validateBackupPayload(raw: unknown): BackupValidationResult | BackupValidationError {
  if (!isObject(raw)) {
    return { ok: false, error: 'Backup file must contain a JSON object.' }
  }
  if (raw.schemaVersion !== 1) {
    return { ok: false, error: `Unsupported schema version: ${String(raw.schemaVersion)}. Expected 1.` }
  }
  if (!isFiniteInt(raw.startingBalanceCents)) {
    return { ok: false, error: 'Invalid startingBalanceCents (must be an integer).' }
  }
  if (!Array.isArray(raw.groups) || !Array.isArray(raw.envelopes) || !Array.isArray(raw.transactions) || !Array.isArray(raw.recurringRules)) {
    return { ok: false, error: 'Backup must include groups, envelopes, transactions, and recurringRules arrays.' }
  }
  if (!isObject(raw.assignments)) {
    return { ok: false, error: 'Backup must include an assignments object.' }
  }
  if (raw.postedOccurrences !== undefined && !isObject(raw.postedOccurrences)) {
    return { ok: false, error: 'postedOccurrences must be an object if provided.' }
  }

  // Validate groups
  const groupIds = new Set<string>()
  for (const g of raw.groups) {
    if (!isObject(g) || typeof g.id !== 'string' || !g.id || typeof g.name !== 'string' || !g.name) {
      return { ok: false, error: 'Every category group must have a non-empty string id and name.' }
    }
    groupIds.add(g.id)
  }

  // Validate envelopes
  const envIds = new Set<string>()
  let goalCount = 0
  for (const e of raw.envelopes) {
    if (!isObject(e) || typeof e.id !== 'string' || !e.id || typeof e.name !== 'string' || !e.name || typeof e.groupId !== 'string') {
      return { ok: false, error: 'Every envelope must have a valid id, name, and groupId.' }
    }
    if (!groupIds.has(e.groupId)) {
      return { ok: false, error: `Envelope "${e.name}" references missing group "${e.groupId}".` }
    }
    if (e.isGoal) {
      goalCount += 1
      if (e.targetCents !== undefined && !isFiniteInt(e.targetCents)) {
        return { ok: false, error: `Goal "${e.name}" has an invalid targetCents value.` }
      }
      if (e.targetDate !== undefined && e.targetDate !== null && !isValidISODate(e.targetDate)) {
        return { ok: false, error: `Goal "${e.name}" has an invalid targetDate value.` }
      }
    }
    envIds.add(e.id)
  }

  // Validate assignments
  const sanitizedAssignments: FinanceState['assignments'] = {}
  for (const [mk, envMap] of Object.entries(raw.assignments)) {
    if (!isValidMonthKey(mk)) {
      return { ok: false, error: `Invalid month key "${mk}" in assignments.` }
    }
    if (!isObject(envMap)) {
      return { ok: false, error: `Assignments for month "${mk}" must be an object.` }
    }
    sanitizedAssignments[mk] = {}
    for (const [envId, cents] of Object.entries(envMap)) {
      if (!isFiniteInt(cents)) {
        return { ok: false, error: `Invalid assignment amount for "${envId}" in ${mk}.` }
      }
      sanitizedAssignments[mk][envId] = cents
    }
  }

  // Validate transactions
  for (const tx of raw.transactions) {
    if (!isObject(tx) || typeof tx.id !== 'string' || !tx.id) {
      return { ok: false, error: 'Every transaction must have a non-empty id.' }
    }
    if (!isValidISODate(tx.date)) {
      return { ok: false, error: `Transaction "${tx.id}" has an invalid date.` }
    }
    if (typeof tx.payee !== 'string') {
      return { ok: false, error: `Transaction "${tx.id}" must have a payee string.` }
    }
    if (tx.type !== 'expense' && tx.type !== 'income' && tx.type !== 'refund') {
      return { ok: false, error: `Transaction "${tx.id}" has an invalid type "${String(tx.type)}".` }
    }
    if (!isFiniteInt(tx.amountCents) || tx.amountCents < 0) {
      return { ok: false, error: `Transaction "${tx.id}" has an invalid amountCents.` }
    }
    if (tx.type !== 'income' && (typeof tx.envelopeId !== 'string' || !envIds.has(tx.envelopeId))) {
      return { ok: false, error: `Transaction "${tx.id}" references a missing envelope.` }
    }
  }

  // Validate recurring rules
  const validFreqs = new Set(['weekly', 'biweekly', 'monthly', 'quarterly', 'yearly'])
  for (const rule of raw.recurringRules) {
    if (!isObject(rule) || typeof rule.id !== 'string' || !rule.id || typeof rule.payee !== 'string') {
      return { ok: false, error: 'Every recurring rule must have a valid id and payee.' }
    }
    if (rule.type !== 'expense' && rule.type !== 'income') {
      return { ok: false, error: `Recurring rule "${rule.payee}" has an invalid type.` }
    }
    if (!isFiniteInt(rule.amountCents) || rule.amountCents < 0) {
      return { ok: false, error: `Recurring rule "${rule.payee}" has an invalid amountCents.` }
    }
    if (typeof rule.frequency !== 'string' || !validFreqs.has(rule.frequency)) {
      return { ok: false, error: `Recurring rule "${rule.payee}" has an invalid frequency.` }
    }
    if (!isValidISODate(rule.startDate)) {
      return { ok: false, error: `Recurring rule "${rule.payee}" has an invalid startDate.` }
    }
    if (rule.endDate !== undefined && rule.endDate !== null && !isValidISODate(rule.endDate)) {
      return { ok: false, error: `Recurring rule "${rule.payee}" has an invalid endDate.` }
    }
    if (rule.type === 'expense' && (typeof rule.envelopeId !== 'string' || !envIds.has(rule.envelopeId))) {
      return { ok: false, error: `Recurring rule "${rule.payee}" references a missing envelope.` }
    }
  }

  const sanitizedPosted: Record<string, true> = {}
  if (isObject(raw.postedOccurrences)) {
    for (const [key, val] of Object.entries(raw.postedOccurrences)) {
      if (val) sanitizedPosted[key] = true
    }
  }

  const state: FinanceState = {
    schemaVersion: 1,
    startingBalanceCents: raw.startingBalanceCents,
    onboardingComplete: Boolean(raw.onboardingComplete ?? true),
    groups: raw.groups as FinanceState['groups'],
    envelopes: raw.envelopes as FinanceState['envelopes'],
    assignments: sanitizedAssignments,
    transactions: raw.transactions as FinanceState['transactions'],
    recurringRules: raw.recurringRules as FinanceState['recurringRules'],
    postedOccurrences: sanitizedPosted,
  }

  return {
    ok: true,
    state,
    summary: {
      groupCount: state.groups.length,
      envelopeCount: state.envelopes.length,
      goalCount,
      transactionCount: state.transactions.length,
      recurringCount: state.recurringRules.length,
      startingBalanceCents: state.startingBalanceCents,
    },
  }
}

export function loadState(): FinanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createInitialState()
    const parsed: unknown = JSON.parse(raw)
    const validated = validateBackupPayload(parsed)
    if (validated.ok) return validated.state
    return createInitialState()
  } catch {
    return createInitialState()
  }
}

export function saveState(state: FinanceState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage quota or privacy mode failure — silently ignore so UI stays responsive
  }
}

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    return saved === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Ignore storage errors
  }
}
