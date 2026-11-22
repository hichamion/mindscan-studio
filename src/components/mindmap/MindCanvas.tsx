import { useEffect, useRef } from 'react'
import MindElixir, { type MindElixirData, type NodeObj } from 'mind-elixir'
import { ar as arLocale, en as enLocale } from 'mind-elixir/i18n'
import 'mind-elixir/style.css'
import { DARK_THEME, LIGHT_THEME } from './theme'
import { cleanData } from './model'

export interface CanvasEvents {
  onReady: (mind: MindElixir) => void
  onChange: () => void
  onSelect: (node: NodeObj | null) => void
  onFocusChange: (focused: boolean) => void
  onAiExpand: () => void
  onDispose: (mind: MindElixir) => void
  aiLabel: string
}

interface Props extends CanvasEvents {
  /** Read at mount time, so the latest saved data is used after a remount. */
  getData: () => MindElixirData
  dark: boolean
  rtl: boolean
}

/** Snapshot of the full document, even while in focus mode. */
export function getFullData(mind: MindElixir): MindElixirData {
  const d = mind.getData()
  if (mind.isFocusMode && mind.nodeDataBackup) {
    d.nodeData = JSON.parse(mind.stringifyData(mind.nodeDataBackup))
    d.direction = (mind.tempDirection ?? mind.direction) as 0 | 1 | 2 | 3
  }
  return cleanData(d)
}

export function MindCanvas({ getData, dark, rtl, ...events }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const mindRef = useRef<MindElixir | null>(null)
  const ev = useRef(events)
  ev.current = events

  useEffect(() => {
    if (!el.current) return
    const data = getData()
    const mind = new MindElixir({
      el: el.current,
      direction: data.direction ?? MindElixir.SIDE,
      rtl,
      editable: true,
      toolBar: false,
      keypress: true,
      allowUndo: true,
      contextMenu: {
        focus: true,
        link: true,
        locale: rtl ? arLocale : enLocale,
        extend: [{ name: `✨ ${ev.current.aiLabel}`, onclick: () => ev.current.onAiExpand() }],
      },
      theme: dark ? DARK_THEME : LIGHT_THEME,
      scaleMin: 0.15,
      scaleMax: 3,
      newTopicName: rtl ? 'فكرة جديدة' : 'New idea',
    })
    mindRef.current = mind
    let alive = true
    const initData: MindElixirData = { ...cleanData(data), theme: dark ? DARK_THEME : LIGHT_THEME }
    void mind.init(initData).then(() => {
      if (!alive) return
      mind.scaleFit()
      if (mind.scaleVal < 0.7 && mind.container.offsetWidth > 700) mind.scale(0.7)
      mind.toCenter()
      ev.current.onReady(mind)
    })
    const onOp = () => ev.current.onChange()
    const onSel = (nodes: NodeObj[]) => ev.current.onSelect(nodes[nodes.length - 1] ?? null)
    const onNew = (node: NodeObj) => ev.current.onSelect(node)
    const onUnsel = () => ev.current.onSelect(mind.currentNodes?.length ? mind.currentNodes[mind.currentNodes.length - 1].nodeObj : null)
    const onRefresh = () => ev.current.onFocusChange(mind.isFocusMode)
    const onDir = () => ev.current.onChange()
    mind.bus.addListener('operation', onOp)
    mind.bus.addListener('selectNodes', onSel)
    mind.bus.addListener('selectNewNode', onNew)
    mind.bus.addListener('unselectNodes', onUnsel)
    mind.bus.addListener('refresh', onRefresh)
    mind.bus.addListener('changeDirection', onDir)
    return () => {
      alive = false
      mindRef.current = null
      try { ev.current.onDispose(mind) } catch { /* ignore */ }
      try { mind.destroy() } catch { /* already gone */ }
    }
    // The instance is created once per mount; parent remounts with a `key` when the doc or language changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const mind = mindRef.current
    if (mind?.theme && mind.theme.name !== (dark ? DARK_THEME : LIGHT_THEME).name) mind.changeTheme(dark ? DARK_THEME : LIGHT_THEME)
  }, [dark])

  return <div ref={el} className="mindscan-canvas h-full w-full" />
}
