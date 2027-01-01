import React, { useState } from 'react'
import { ArrowRight, Sparkles, Wallet } from 'lucide-react'
import { useFinance } from '../context/FinanceContext'
import { parseDollarsToCents } from '../utils/money'
import { Modal } from './Modal'

export function OnboardingModal() {
  const { state, completeOnboarding, loadSampleData } = useFinance()
  const [balanceInput, setBalanceInput] = useState('0.00')
  const [error, setError] = useState<string | null>(null)

  if (state.onboardingComplete) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const cents = parseDollarsToCents(balanceInput || '0', { allowNegative: true })
    if (cents === null) {
      setError('Enter a valid USD amount (e.g. 2500 or 2500.00).')
      return
    }
    completeOnboarding(cents)
  }

  return (
    <Modal
      open={!state.onboardingComplete}
      title="Welcome to Ledger"
      subtitle="Zero-based envelope budgeting stored privately in your browser."
      onClose={() => completeOnboarding(0)}
      dismissible={false}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="panel-subtle flex items-start gap-3 p-3.5">
          <Wallet className="h-5 w-5 shrink-0 mt-0.5" style={{ color: 'var(--accent-text)' }} />
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Enter your current available cash balance. We&apos;ve created default category groups and an
            Emergency Fund goal that you can edit anytime.
          </p>
        </div>

        <div>
          <label htmlFor="onboarding-starting-balance" className="field-label">
            Starting Cash Balance (USD)
          </label>
          <div className="relative">
            <span
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono-num text-sm"
              style={{ color: 'var(--text-muted)' }}
            >
              $
            </span>
            <input
              id="onboarding-starting-balance"
              type="text"
              inputMode="decimal"
              value={balanceInput}
              onChange={(e) => {
                setBalanceInput(e.target.value)
                setError(null)
              }}
              placeholder="0.00"
              className="field-input pl-7 font-mono-num text-base"
              autoFocus
            />
          </div>
          {error && (
            <p className="mt-1.5 text-xs" style={{ color: 'var(--danger-text)' }}>
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button type="submit" id="onboarding-start-btn" className="btn-primary w-full py-2.5">
            Start Budgeting
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            id="onboarding-load-sample-btn"
            onClick={loadSampleData}
            className="btn-secondary w-full py-2.5"
          >
            <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            Load 3 Months of Sample Data
          </button>
        </div>

        <p className="text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
          100% browser-local storage. Export a JSON backup anytime from Settings.
        </p>
      </form>
    </Modal>
  )
}
