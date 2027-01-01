import type { FinanceState } from '../types/finance'

export const SAVINGS_GROUP_ID = 'group-savings'

export function createInitialState(): FinanceState {
  return {
    schemaVersion: 1,
    startingBalanceCents: 0,
    onboardingComplete: false,
    groups: [
      { id: 'group-bills', name: 'Fixed Bills', sortOrder: 1 },
      { id: 'group-living', name: 'Everyday Living', sortOrder: 2 },
      { id: 'group-discretionary', name: 'Discretionary', sortOrder: 3 },
      { id: SAVINGS_GROUP_ID, name: 'Savings Goals', sortOrder: 99, isSavingsGroup: true },
    ],
    envelopes: [
      { id: 'env-rent', groupId: 'group-bills', name: 'Rent & Housing', sortOrder: 1 },
      { id: 'env-utilities', groupId: 'group-bills', name: 'Utilities & Internet', sortOrder: 2 },
      { id: 'env-insurance', groupId: 'group-bills', name: 'Insurance', sortOrder: 3 },
      { id: 'env-subscriptions', groupId: 'group-bills', name: 'Subscriptions', sortOrder: 4 },
      { id: 'env-groceries', groupId: 'group-living', name: 'Groceries', sortOrder: 1 },
      { id: 'env-transport', groupId: 'group-living', name: 'Transportation', sortOrder: 2 },
      { id: 'env-health', groupId: 'group-living', name: 'Health & Wellness', sortOrder: 3 },
      { id: 'env-dining', groupId: 'group-discretionary', name: 'Dining Out', sortOrder: 1 },
      { id: 'env-entertainment', groupId: 'group-discretionary', name: 'Entertainment', sortOrder: 2 },
      { id: 'env-shopping', groupId: 'group-discretionary', name: 'Shopping', sortOrder: 3 },
      {
        id: 'goal-emergency',
        groupId: SAVINGS_GROUP_ID,
        name: 'Emergency Fund',
        sortOrder: 1,
        isGoal: true,
        targetCents: 500000,
        targetDate: null,
      },
    ],
    assignments: {},
    transactions: [],
    recurringRules: [],
    postedOccurrences: {},
  }
}
