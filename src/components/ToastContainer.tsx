import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useFinance } from '../context/FinanceContext'

export function ToastContainer() {
  const { toasts, dismissToast } = useFinance()
  if (toasts.length === 0) return null

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'warning'
              ? AlertTriangle
              : toast.tone === 'danger'
                ? XCircle
                : Info
        const iconColor =
          toast.tone === 'success'
            ? 'var(--positive-text)'
            : toast.tone === 'warning'
              ? 'var(--warning-text)'
              : toast.tone === 'danger'
                ? 'var(--danger-text)'
                : 'var(--info-text)'

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-2.5 rounded-lg px-3.5 py-2.5 text-sm animate-modal-in"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-modal)',
              color: 'var(--text-primary)',
            }}
          >
            <Icon className="h-4 w-4 shrink-0 mt-0.5" style={{ color: iconColor }} />
            <span className="flex-1 text-xs leading-relaxed">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
