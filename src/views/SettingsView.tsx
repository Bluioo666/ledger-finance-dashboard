import React, { useRef, useState } from 'react'
import {
  AlertTriangle,
  Download,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Upload,
  Wallet,
} from 'lucide-react'
import { useFinance } from '../context/FinanceContext'
import { validateBackupPayload, type BackupValidationResult } from '../storage/persistence'
import { centsToInputValue, formatCurrency, parseDollarsToCents } from '../utils/money'
import { Modal } from '../components/Modal'

export function SettingsView() {
  const {
    state,
    todayISO,
    theme,
    setTheme,
    setStartingBalance,
    loadSampleData,
    importState,
    resetAllData,
    pushToast,
  } = useFinance()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [balanceRaw, setBalanceRaw] = useState(centsToInputValue(state.startingBalanceCents))
  const [balanceError, setBalanceError] = useState<string | null>(null)

  const [importPreview, setImportPreview] = useState<BackupValidationResult | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)
  const [confirmSampleOpen, setConfirmSampleOpen] = useState(false)

  const handleSaveBalance = (e: React.FormEvent) => {
    e.preventDefault()
    const cents = parseDollarsToCents(balanceRaw, { allowNegative: true })
    if (cents === null) {
      setBalanceError('Enter a valid USD amount.')
      return
    }
    setBalanceError(null)
    setStartingBalance(cents)
  }

  const handleExportJson = () => {
    const json = JSON.stringify(state, null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ledger-backup-${todayISO}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    pushToast(`Exported ledger-backup-${todayISO}.json`, 'success')
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImportError(null)
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      const result = validateBackupPayload(parsed)
      if (!result.ok) {
        setImportError(result.error)
        return
      }
      setImportPreview(result)
    } catch {
      setImportError('Could not parse file as valid JSON.')
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Settings & Backup
        </h1>
        <p className="mt-0.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
          Configure your starting cash balance, appearance, and browser-local JSON backups.
        </p>
      </div>

      {/* Starting Balance */}
      <section className="panel-card p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Wallet className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Starting Cash Balance
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Base cash balance before your logged transactions. Changing this updates Total Cash and Ready to Assign immediately.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveBalance} className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <label htmlFor="settings-starting-balance" className="field-label">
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
                id="settings-starting-balance"
                type="text"
                inputMode="decimal"
                value={balanceRaw}
                onChange={(e) => {
                  setBalanceRaw(e.target.value)
                  setBalanceError(null)
                }}
                className="field-input pl-7 font-mono-num"
              />
            </div>
          </div>
          <button type="submit" id="settings-save-balance-btn" className="btn-primary">
            Update Balance
          </button>
        </form>
        {balanceError && (
          <p className="text-xs" style={{ color: 'var(--danger-text)' }}>
            {balanceError}
          </p>
        )}
      </section>

      {/* Appearance */}
      <section className="panel-card p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Appearance
          </h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Switch between the dark-first cockpit and light mode. Saved locally.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 max-w-sm">
          <button
            type="button"
            id="settings-theme-dark"
            onClick={() => setTheme('dark')}
            className="flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors"
            style={{
              backgroundColor: theme === 'dark' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              borderColor: theme === 'dark' ? 'var(--accent)' : 'var(--border-default)',
              color: theme === 'dark' ? 'var(--accent-text)' : 'var(--text-secondary)',
            }}
          >
            <Moon className="h-4 w-4" />
            Dark Mode
          </button>
          <button
            type="button"
            id="settings-theme-light"
            onClick={() => setTheme('light')}
            className="flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors"
            style={{
              backgroundColor: theme === 'light' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              borderColor: theme === 'light' ? 'var(--accent)' : 'var(--border-default)',
              color: theme === 'light' ? 'var(--accent-text)' : 'var(--text-secondary)',
            }}
          >
            <Sun className="h-4 w-4" />
            Light Mode
          </button>
        </div>
      </section>

      {/* JSON Backup & Restore */}
      <section className="panel-card p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            JSON Backup & Restore
          </h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            All data lives solely in this browser&apos;s localStorage. Export a full JSON backup regularly to safeguard or move your budget.
          </p>
        </div>

        <div className="panel-subtle grid grid-cols-2 gap-3 p-3.5 text-xs sm:grid-cols-4">
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Groups</div>
            <div className="mt-0.5 font-mono-num font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
              {state.groups.length}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Envelopes & Goals</div>
            <div className="mt-0.5 font-mono-num font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
              {state.envelopes.length}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Transactions</div>
            <div className="mt-0.5 font-mono-num font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
              {state.transactions.length}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Recurring Rules</div>
            <div className="mt-0.5 font-mono-num font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
              {state.recurringRules.length}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            id="settings-export-json-btn"
            onClick={handleExportJson}
            className="btn-primary"
          >
            <Download className="h-4 w-4" />
            Export JSON Backup
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            id="settings-import-json-btn"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary"
          >
            <Upload className="h-4 w-4" />
            Import JSON Backup
          </button>
        </div>

        {importError && (
          <div
            className="flex items-start gap-2 rounded-lg px-3 py-2.5 text-xs"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger-text)' }}
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{importError}</span>
          </div>
        )}
      </section>

      {/* Sample Data & Reset */}
      <section className="panel-card p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Sample Data & Reset
          </h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Preview the dashboard with 3 months of realistic data, or clear everything and start fresh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            id="settings-load-sample-btn"
            onClick={() => setConfirmSampleOpen(true)}
            className="btn-secondary"
          >
            <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            Load Sample Data
          </button>
          <button
            type="button"
            id="settings-reset-all-btn"
            onClick={() => setConfirmResetOpen(true)}
            className="btn-ghost"
            style={{ color: 'var(--danger-text)' }}
          >
            <RotateCcw className="h-4 w-4" />
            Reset All Data
          </button>
        </div>
      </section>

      {/* Import Preview Confirmation Modal */}
      <Modal
        open={Boolean(importPreview)}
        title="Confirm JSON Restore"
        subtitle="Importing this backup will replace all current data in your browser."
        onClose={() => setImportPreview(null)}
        maxWidthClass="max-w-sm"
      >
        {importPreview && (
          <div className="space-y-4">
            <div className="panel-subtle space-y-1.5 p-3.5 text-xs">
              <div className="flex justify-between">
                <span style={{ color: 'var(--text-muted)' }}>Starting Balance</span>
                <span className="font-mono-num font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {formatCurrency(importPreview.summary.startingBalanceCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--text-muted)' }}>Category Groups</span>
                <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                  {importPreview.summary.groupCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--text-muted)' }}>Envelopes & Goals</span>
                <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                  {importPreview.summary.envelopeCount} ({importPreview.summary.goalCount} goals)
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--text-muted)' }}>Transactions</span>
                <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                  {importPreview.summary.transactionCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--text-muted)' }}>Recurring Rules</span>
                <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                  {importPreview.summary.recurringCount}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setImportPreview(null)} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                id="confirm-import-btn"
                onClick={() => {
                  importState(importPreview.state)
                  setBalanceRaw(centsToInputValue(importPreview.state.startingBalanceCents))
                  setImportPreview(null)
                }}
                className="btn-primary"
              >
                Replace & Restore
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Load Sample Data */}
      <Modal
        open={confirmSampleOpen}
        title="Load Sample Data?"
        subtitle="This replaces your current local budget data with 3 months of demo entries."
        onClose={() => setConfirmSampleOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={() => setConfirmSampleOpen(false)} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              loadSampleData()
              setBalanceRaw('6200.00')
              setConfirmSampleOpen(false)
            }}
            className="btn-primary"
          >
            Load Sample Data
          </button>
        </div>
      </Modal>

      {/* Confirm Reset All */}
      <Modal
        open={confirmResetOpen}
        title="Reset All Data?"
        subtitle="This permanently clears your localStorage budget, transactions, goals, and rules."
        onClose={() => setConfirmResetOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={() => setConfirmResetOpen(false)} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              resetAllData()
              setBalanceRaw('0.00')
              setConfirmResetOpen(false)
            }}
            className="btn-danger"
          >
            Reset Everything
          </button>
        </div>
      </Modal>
    </div>
  )
}
