import MindElixir, { type Theme } from 'mind-elixir'

const palette = ['#06b6d4', '#14b8a6', '#8b5cf6', '#f59e0b', '#ec4899', '#3b82f6', '#22c55e', '#f97316', '#6366f1', '#ef4444']

export const LIGHT_THEME: Theme = {
  name: 'MindScan Light',
  type: 'light',
  palette,
  cssVar: {
    ...MindElixir.THEME.cssVar,
    '--main-color': '#0f172a',
    '--main-bgcolor': '#ffffff',
    '--main-bgcolor-transparent': 'rgba(255,255,255,0.8)',
    '--color': '#334155',
    '--bgcolor': 'transparent',
    '--selected': '#06c4b0',
    '--accent-color': '#06c4b0',
    '--root-color': '#ffffff',
    '--root-bgcolor': '#0e7490',
    '--root-border-color': 'transparent',
    '--root-radius': '18px',
    '--main-radius': '12px',
    '--panel-color': '#0f172a',
    '--panel-bgcolor': '#ffffff',
    '--panel-border-color': '#e2e8f0',
  },
}

export const DARK_THEME: Theme = {
  name: 'MindScan Dark',
  type: 'dark',
  palette,
  cssVar: {
    ...MindElixir.DARK_THEME.cssVar,
    '--main-color': '#e2e8f0',
    '--main-bgcolor': '#1e293b',
    '--main-bgcolor-transparent': 'rgba(30,41,59,0.8)',
    '--color': '#cbd5e1',
    '--bgcolor': 'transparent',
    '--selected': '#1fe0c8',
    '--accent-color': '#1fe0c8',
    '--root-color': '#042f2e',
    '--root-bgcolor': '#2dd4bf',
    '--root-border-color': 'transparent',
    '--root-radius': '18px',
    '--main-radius': '12px',
    '--panel-color': '#e2e8f0',
    '--panel-bgcolor': '#0f172a',
    '--panel-border-color': '#334155',
  },
}
