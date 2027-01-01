import type { ThemeMode } from '../storage/persistence'

export const CATEGORY_CHART_COLORS = [
  '#14b8a6', // teal
  '#0ea5e9', // sky
  '#10b981', // emerald
  '#f59e0b', // amber
  '#f43f5e', // rose
  '#64748b', // slate
  '#06b6d4', // cyan
  '#84cc16', // lime
]

export function getChartPalette(theme: ThemeMode) {
  if (theme === 'light') {
    return {
      grid: '#e2e8f0',
      axisText: '#64748b',
      tooltipBg: '#ffffff',
      tooltipBorder: '#cbd5e1',
      tooltipText: '#0f172a',
      income: '#059669',
      expense: '#e11d48',
      net: '#0284c7',
      savingsRate: '#0d9488',
      cursorFill: 'rgba(15, 23, 42, 0.04)',
    }
  }
  return {
    grid: 'rgba(148, 163, 184, 0.12)',
    axisText: '#94a3b8',
    tooltipBg: '#17212c',
    tooltipBorder: 'rgba(148, 163, 184, 0.24)',
    tooltipText: '#f1f5f9',
    income: '#10b981',
    expense: '#f43f5e',
    net: '#38bdf8',
    savingsRate: '#14b8a6',
    cursorFill: 'rgba(148, 163, 184, 0.07)',
  }
}
