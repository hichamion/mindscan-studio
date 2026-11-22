import MindElixir, { type Theme } from 'mind-elixir'

export type MapThemeId = 'turquoise' | 'ocean' | 'sunset' | 'forest' | 'berry' | 'mono' | 'pastel' | 'classic'

interface ThemeSpec {
  palette: string[]
  /** root background in light / dark mode */
  root: [string, string]
  rootText: [string, string]
  accent: [string, string]
  radius: string
  rootRadius: string
}

const SPECS: Record<MapThemeId, ThemeSpec> = {
  turquoise: { palette: ['#06b6d4', '#14b8a6', '#8b5cf6', '#f59e0b', '#ec4899', '#3b82f6', '#22c55e', '#f97316', '#6366f1', '#ef4444'], root: ['#0e7490', '#2dd4bf'], rootText: ['#ffffff', '#042f2e'], accent: ['#06c4b0', '#1fe0c8'], radius: '12px', rootRadius: '18px' },
  ocean: { palette: ['#0ea5e9', '#2563eb', '#0891b2', '#4f46e5', '#0284c7', '#06b6d4', '#1d4ed8', '#38bdf8'], root: ['#1e3a8a', '#60a5fa'], rootText: ['#ffffff', '#0b1a3a'], accent: ['#2563eb', '#60a5fa'], radius: '10px', rootRadius: '14px' },
  sunset: { palette: ['#f97316', '#ef4444', '#f59e0b', '#ec4899', '#e11d48', '#fb923c', '#d946ef', '#eab308'], root: ['#9a3412', '#fb923c'], rootText: ['#ffffff', '#3b1105'], accent: ['#f97316', '#fb923c'], radius: '14px', rootRadius: '22px' },
  forest: { palette: ['#16a34a', '#65a30d', '#0d9488', '#15803d', '#84cc16', '#059669', '#4d7c0f', '#10b981'], root: ['#14532d', '#4ade80'], rootText: ['#ffffff', '#052e16'], accent: ['#16a34a', '#4ade80'], radius: '8px', rootRadius: '12px' },
  berry: { palette: ['#a21caf', '#db2777', '#7c3aed', '#c026d3', '#e11d48', '#9333ea', '#be185d', '#6d28d9'], root: ['#581c87', '#d8b4fe'], rootText: ['#ffffff', '#2e1065'], accent: ['#9333ea', '#c084fc'], radius: '16px', rootRadius: '24px' },
  mono: { palette: ['#334155', '#475569', '#64748b', '#1e293b', '#52525b', '#3f3f46'], root: ['#0f172a', '#e2e8f0'], rootText: ['#ffffff', '#0f172a'], accent: ['#0f172a', '#e2e8f0'], radius: '6px', rootRadius: '8px' },
  pastel: { palette: ['#93c5fd', '#f9a8d4', '#86efac', '#fcd34d', '#c4b5fd', '#fdba74', '#5eead4', '#fca5a5'], root: ['#c4b5fd', '#a78bfa'], rootText: ['#2e1065', '#1e1036'], accent: ['#8b5cf6', '#a78bfa'], radius: '18px', rootRadius: '26px' },
  classic: { palette: ['#dc2626', '#2563eb', '#16a34a', '#ca8a04', '#9333ea', '#ea580c', '#0891b2', '#4b5563'], root: ['#1f2937', '#f3f4f6'], rootText: ['#ffffff', '#111827'], accent: ['#2563eb', '#60a5fa'], radius: '4px', rootRadius: '6px' },
}

export const MAP_THEMES = Object.keys(SPECS) as MapThemeId[]
export const isMapTheme = (v: unknown): v is MapThemeId => typeof v === 'string' && v in SPECS

export function themeSwatch(id: MapThemeId): { root: string; colors: string[] } {
  const s = SPECS[id]
  return { root: s.root[0], colors: s.palette.slice(0, 4) }
}

export function buildTheme(id: MapThemeId | undefined, dark: boolean): Theme {
  const key = isMapTheme(id) ? id : 'turquoise'
  const s = SPECS[key]
  const i = dark ? 1 : 0
  const base = dark ? MindElixir.DARK_THEME.cssVar : MindElixir.THEME.cssVar
  return {
    name: `mindscan-${key}-${dark ? 'dark' : 'light'}`,
    type: dark ? 'dark' : 'light',
    palette: s.palette,
    cssVar: {
      ...base,
      '--main-color': dark ? '#e2e8f0' : '#0f172a',
      '--main-bgcolor': dark ? '#1e293b' : '#ffffff',
      '--main-bgcolor-transparent': dark ? 'rgba(30,41,59,0.8)' : 'rgba(255,255,255,0.8)',
      '--color': dark ? '#cbd5e1' : '#334155',
      '--bgcolor': 'transparent',
      '--selected': s.accent[i],
      '--accent-color': s.accent[i],
      '--root-color': s.rootText[i],
      '--root-bgcolor': s.root[i],
      '--root-border-color': 'transparent',
      '--root-radius': s.rootRadius,
      '--main-radius': s.radius,
      '--panel-color': dark ? '#e2e8f0' : '#0f172a',
      '--panel-bgcolor': dark ? '#0f172a' : '#ffffff',
      '--panel-border-color': dark ? '#334155' : '#e2e8f0',
    },
  }
}

export const LIGHT_THEME = buildTheme('turquoise', false)
export const DARK_THEME = buildTheme('turquoise', true)
