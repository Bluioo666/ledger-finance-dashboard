import { useState } from 'react'
import { Menu, Plus } from 'lucide-react'
import { FinanceProvider, useFinance } from './context/FinanceContext'
import { Sidebar } from './components/Sidebar'
import { OnboardingModal } from './components/OnboardingModal'
import { TransactionModal } from './components/TransactionModal'
import { MoveMoneyModal } from './components/MoveMoneyModal'
import { ToastContainer } from './components/ToastContainer'
import { OverviewView } from './views/OverviewView'
import { BudgetView } from './views/BudgetView'
import { TransactionsView } from './views/TransactionsView'
import { GoalsView } from './views/GoalsView'
import { RecurringView } from './views/RecurringView'
import { AnalyticsView } from './views/AnalyticsView'
import { SettingsView } from './views/SettingsView'

function AppShell() {
  const { activeView, openQuickAdd } = useFinance()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const renderView = () => {
    switch (activeView) {
      case 'overview':
        return <OverviewView />
      case 'budget':
        return <BudgetView />
      case 'transactions':
        return <TransactionsView />
      case 'goals':
        return <GoalsView />
      case 'recurring':
        return <RecurringView />
      case 'analytics':
        return <AnalyticsView />
      case 'settings':
        return <SettingsView />
    }
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}>
      <Sidebar mobileOpen={mobileMenuOpen} onCloseMobile={() => setMobileMenuOpen(false)} />

      {/* Mobile top bar */}
      <header
        className="sticky top-0 z-20 flex items-center justify-between border-b px-4 py-3 lg:hidden"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-default)',
        }}
      >
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-primary)' }}
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="text-sm font-semibold tracking-tight">Ledger</span>
        <button
          type="button"
          onClick={() => openQuickAdd()}
          aria-label="Add transaction"
          className="rounded-lg p-1.5 text-white"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          <Plus className="h-4 w-4" />
        </button>
      </header>

      {/* Main workspace */}
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {renderView()}
        </div>
      </main>

      <OnboardingModal />
      <TransactionModal />
      <MoveMoneyModal />
      <ToastContainer />
    </div>
  )
}

export default function App() {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  )
}
