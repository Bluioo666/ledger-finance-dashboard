export type MonthKey = string // "YYYY-MM"
export type ISODate = string // "YYYY-MM-DD"

export type TransactionType = 'expense' | 'income' | 'refund'
export type RecurrenceFrequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'
export type NavView =
  | 'overview'
  | 'budget'
  | 'transactions'
  | 'goals'
  | 'recurring'
  | 'analytics'
  | 'settings'

export interface CategoryGroup {
  id: string
  name: string
  sortOrder: number
  isSavingsGroup?: boolean
}

export interface Envelope {
  id: string
  groupId: string
  name: string
  sortOrder: number
  archived?: boolean
  isGoal?: boolean
  targetCents?: number
  targetDate?: ISODate | null
}

export interface Transaction {
  id: string
  date: ISODate
  payee: string
  type: TransactionType
  envelopeId: string | null
  amountCents: number
  note?: string
  recurringRuleId?: string | null
  occurrenceKey?: string | null
}

export interface RecurringRule {
  id: string
  payee: string
  type: 'expense' | 'income'
  envelopeId: string | null
  amountCents: number
  note?: string
  frequency: RecurrenceFrequency
  startDate: ISODate
  endDate?: ISODate | null
  active: boolean
}

export type MonthlyAssignments = Record<MonthKey, Record<string, number>>

export interface FinanceState {
  schemaVersion: 1
  startingBalanceCents: number
  onboardingComplete: boolean
  groups: CategoryGroup[]
  envelopes: Envelope[]
  assignments: MonthlyAssignments
  transactions: Transaction[]
  recurringRules: RecurringRule[]
  postedOccurrences: Record<string, true>
}

export interface EnvelopeMonthMetric {
  envelopeId: string
  assigned: number
  activity: number
  carryover: number
  available: number
}

export interface MonthBudgetSummary {
  monthKey: MonthKey
  byEnvelope: Record<string, EnvelopeMonthMetric>
  totalAssigned: number
  totalActivity: number
  totalAvailable: number
  totalCarryover: number
  totalOverspent: number
  overspentCount: number
  readyToAssign: number
  globalReadyToAssign: number
  rtaThroughMonth: number
  futureAssignedCents: number
}

export interface GoalProgress {
  availableCents: number
  targetCents: number
  progressPct: number
  remainingCents: number
  monthsRemaining: number | null
  requiredMonthlyCents: number | null
  isFunded: boolean
  isPastDue: boolean
}

export interface MonthlyAnalyticsPoint {
  monthKey: MonthKey
  label: string
  income: number
  grossExpenses: number
  refunds: number
  expenses: number // net spending (gross - refunds, floored at 0)
  netCashFlow: number
  savingsRatePct: number
  byEnvelope: Record<string, number>
}

export interface TransactionPreset {
  type?: TransactionType
  envelopeId?: string | null
  date?: ISODate
  payee?: string
  amountCents?: number
  note?: string
}
