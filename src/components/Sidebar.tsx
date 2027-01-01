import React from 'react'
import {
  ArrowLeftRight,
  BarChart3,
  Layers,
  LayoutDashboard,
  Moon,
  Plus,
  Repeat,
  Settings,
  Sun,
  Target,
  X,
} from 'lucide-react'
import { useFinance } from '../context/FinanceContext'
import { computeReadyToAssign } from '../engine/budget'
import type { NavView } from '../types/finance'
import { formatCurrency } from '../utils/money'

const NAV_ITEMS: { id: NavView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'budget', label: 'Budget', icon: Layers },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'goals', label: 'Savings Goals', icon: Target },
  { id: 'recurring', label: 'Recurring', icon: Repeat },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
]

interface SidebarProps {
  mobileOpen: boolean
  onCloseMobile: () => void
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const {
    state,
    selectedMonthKey,
    activeView,
    setActiveView,
    theme,
    toggleTheme,
    openQuickAdd,
  } = useFinance()

  const rta = computeReadyToAssign(state, selectedMonthKey).readyToAssign
  const isOver = rta < 0
  const isAssignedZero = rta === 0

  const handleNav = (view: NavView) => {
    setActiveView(view)
    onCloseMobile()
  }

  const sidebarContent = (
    <aside
      className="flex h-full w-64 flex-col border-r"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border-default)',
      }}
    >
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg font-semibold text-sm text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            L
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight leading-none" style={{ color: 'var(--text-primary)' }}>
              Ledger
            </div>
            <div className="text-[11px] mt-1 leading-none" style={{ color: 'var(--text-muted)' }}>
              Zero-Based Finance
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 lg:hidden hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Live Ready to Assign indicator */}
      <div className="px-3 pb-3">
        <button
          type="button"
          id="sidebar-rta-indicator"
          onClick={() => handleNav('budget')}
          className="w-full rounded-lg px-3 py-2.5 text-left transition-colors"
          style={{
            backgroundColor: isOver
              ? 'var(--danger-soft)'
              : isAssignedZero
                ? 'var(--bg-subtle)'
                : 'var(--positive-soft)',
            border: '1px solid var(--border-default)',
          }}
        >
          <div
            className="text-[11px] font-medium uppercase tracking-wider"
            style={{
              color: isOver
                ? 'var(--danger-text)'
                : isAssignedZero
                  ? 'var(--text-muted)'
                  : 'var(--positive-text)',
            }}
          >
            {isOver ? 'Overassigned' : 'Ready to Assign'}
          </div>
          <div
            className="mt-0.5 text-lg font-semibold font-mono-num tracking-tight"
            style={{
              color: isOver
                ? 'var(--danger-text)'
                : isAssignedZero
                  ? 'var(--text-primary)'
                  : 'var(--positive-text)',
            }}
          >
            {formatCurrency(rta)}
          </div>
        </button>
      </div>

      {/* Primary action */}
      <div className="px-3 pb-4">
        <button
          type="button"
          id="sidebar-add-transaction-btn"
          onClick={() => {
            onCloseMobile()
            openQuickAdd()
          }}
          className="btn-primary w-full"
        >
          <Plus className="h-4 w-4" />
          Add Transaction
          <span
            className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-mono-num"
            style={{ backgroundColor: 'rgba(255,255,255,0.18)', color: '#ffffff' }}
          >
            N
          </span>
        </button>
      </div>

      {/* Nav links */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeView === item.id
          return (
            <button
              key={item.id}
              type="button"
              id={`nav-${item.id}`}
              onClick={() => handleNav(item.id)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
              style={{
                backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Footer theme toggle */}
      <div
        className="border-t px-3 py-3"
        style={{ borderColor: 'var(--border-default)' }}
      >
        <button
          type="button"
          id="sidebar-theme-toggle"
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span className="flex items-center gap-2">
            {theme === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
          </span>
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
          >
            {theme === 'dark' ? 'Switch' : 'Switch'}
          </span>
        </button>
      </div>
    </aside>
  )

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onCloseMobile} />
          <div className="relative h-full w-64">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
