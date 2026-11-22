import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type MindElixir from 'mind-elixir'
import type { MindElixirData, NodeObj } from 'mind-elixir'
import {
  ArrowLeftRight, ArrowLeftToLine, ArrowRightToLine, Check, ChevronDown, CloudUpload, Crosshair, Download, FileJson, FileText, FileType, GitFork,
  Image as ImageIcon, Keyboard, Loader2, Maximize2, Minus, PanelLeft, PanelRight, Plus, Presentation, Redo2, Search, Sparkles, Trash2,
  Undo2, Upload, ListTree, CornerDownRight, ZoomIn, ZoomOut, Focus, Network, Palette, Link2,
} from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { useCloud } from '@/store/cloud'
import { deleteMap, getMap, importBackup, isMapDoc, listMaps, onMapsChanged, prefs, putMap, type MapDoc } from '@/services/storage'
import { pushMap, removeCloudMap } from '@/services/firebase'
import { cn, errorMessage } from '@/lib/utils'
import { MindCanvas, getFullData } from './MindCanvas'
import { NodeInspector } from './NodeInspector'
import { AiModal } from './AiModal'
import { Presenter } from './Presenter'
import { exportMap, type ExportFormat } from './exporters'
import { countNodes, fromMarkdown, hasArabic, newMapDoc, welcomeMap } from './model'
import { MAP_THEMES, isMapTheme, themeSwatch, type MapThemeId } from './theme'
import { buildTemplate, type MapTemplate } from './templates'
import { TemplateGallery } from './TemplateGallery'
import { ShareDialog } from './ShareDialog'

function useClickOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const on = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close() }
    window.addEventListener('mousedown', on)
    return () => window.removeEventListener('mousedown', on)
  }, [open, close])
  return ref
}

function TB({ title, onClick, children, active, disabled, className }: { title: string; onClick?: () => void; children: React.ReactNode; active?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} disabled={disabled}
      className={cn('btn h-9 min-w-9 shrink-0 px-2 text-slate-600 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10', active && 'bg-brand-500/15 text-brand-700 dark:text-brand-300', className)}>
      {children}
    </button>
  )
}
const Sep = () => <div className="mx-1 h-6 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />

export default function MindMapStudio({ mapId }: { mapId?: string }) {
  const { t, lang } = useI18n()
  const { theme, toast } = useApp()
  const cloud = useCloud()
  const dark = theme === 'dark'

  const [maps, setMaps] = useState<MapDoc[]>([])
  const [doc, setDoc] = useState<MapDoc | null>(null)
  const docRef = useRef<MapDoc | null>(null)
  const [mind, setMind] = useState<MindElixir | null>(null)
  const [selected, setSelected] = useState<NodeObj | null>(null)
  const [version, setVersion] = useState(0)
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved')
  const [focused, setFocused] = useState(false)
  const [direction, setDirection] = useState<number>(2)
  const [sidebar, setSidebar] = useState(() => window.innerWidth >= 1024)
  const [inspector, setInspector] = useState(() => window.innerWidth >= 1280)
  const [query, setQuery] = useState('')
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const [aiGen, setAiGen] = useState(false)
  const [aiNode, setAiNode] = useState<NodeObj | null>(null)
  const [presenting, setPresenting] = useState<MindElixirData | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [layoutOpen, setLayoutOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [showKeys, setShowKeys] = useState(false)
  const [themeOpen, setThemeOpen] = useState(false)
  const [gallery, setGallery] = useState(false)
  const [sharing, setSharing] = useState<MindElixirData | null>(null)
  const saveTimer = useRef<number>(0)
  const cloudTimer = useRef<number>(0)
  const importRef = useRef<HTMLInputElement>(null)
  const exportRef = useClickOutside(exportOpen, useCallback(() => setExportOpen(false), []))
  const layoutRef = useClickOutside(layoutOpen, useCallback(() => setLayoutOpen(false), []))
  const themeRef = useClickOutside(themeOpen, useCallback(() => setThemeOpen(false), []))
  const userRef = useRef(cloud.user)
  userRef.current = cloud.user

  // ---------- persistence ----------
  const persist = useCallback(async (m: MindElixir) => {
    const cur = docRef.current
    if (!cur) return
    const data = getFullData(m)
    const next: MapDoc = { ...cur, data, title: data.nodeData.topic || t('mm.untitled'), updatedAt: Date.now() }
    docRef.current = next
    await putMap(next)
    setSaveState('saved')
    if (userRef.current) {
      window.clearTimeout(cloudTimer.current)
      cloudTimer.current = window.setTimeout(() => { if (docRef.current) pushMap(docRef.current).catch((e) => console.warn('cloud push failed', e)) }, 2500)
    }
  }, [t])

  const scheduleSave = useCallback(() => {
    const m = mindRefLatest.current
    if (!m) return
    setSaveState('saving')
    setVersion((v) => v + 1)
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => { void persist(m) }, 500)
  }, [persist])
  const mindRefLatest = useRef<MindElixir | null>(null)

  const flush = useCallback(() => {
    if (saveTimer.current && mindRefLatest.current) {
      window.clearTimeout(saveTimer.current)
      saveTimer.current = 0
      void persist(mindRefLatest.current)
    }
  }, [persist])

  useEffect(() => {
    const onHide = () => flush()
    window.addEventListener('beforeunload', onHide)
    return () => { window.removeEventListener('beforeunload', onHide); flush() }
  }, [flush])

  // ---------- loading ----------
  const open = useCallback(async (id: string) => {
    flush()
    const m = await getMap(id)
    if (!m) return false
    docRef.current = m
    setDoc(m)
    setSelected(null)
    setFocused(false)
    setDirection(m.data.direction ?? 2)
    prefs.set('mm.last', id)
    if (window.location.hash !== `#/mindmap/${id}`) window.history.replaceState(null, '', `#/mindmap/${id}`)
    return true
  }, [flush])

  useEffect(() => {
    let alive = true
    const refresh = () => listMaps().then((l) => { if (alive) setMaps(l) })
    ;(async () => {
      let list = await listMaps()
      if (!list.length) {
        const w = welcomeMap(lang)
        await putMap(w, true)
        list = [w]
      }
      if (!alive) return
      setMaps(list)
      const target = (mapId && list.find((m) => m.id === mapId)?.id) || (docRef.current?.id) || list.find((m) => m.id === prefs.get('mm.last'))?.id || list[0].id
      if (target !== docRef.current?.id) await open(target)
    })()
    const off = onMapsChanged(refresh)
    return () => { alive = false; off() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapId])

  const createMap = async (root?: NodeObj, opts?: { theme?: MapThemeId; direction?: 0 | 1 | 2 | 3 }) => {
    const d = newMapDoc(t('mm.untitled'), root, opts?.direction)
    if (opts?.theme) d.theme = opts.theme
    await putMap(d)
    await open(d.id)
    if (window.innerWidth < 1024) setSidebar(false)
    return d
  }

  const removeMap = async (id: string) => {
    await deleteMap(id)
    if (cloud.user) removeCloudMap(id).catch(() => {})
    toast(t('mm.deleted'))
    setPendingDelete(null)
    if (docRef.current?.id === id) {
      docRef.current = null
      setDoc(null)
      const rest = (await listMaps()).filter((m) => m.id !== id)
      if (rest.length) await open(rest[0].id)
      else await createMap()
    }
  }

  // ---------- canvas events ----------
  const getCanvasData = useCallback(() => (docRef.current as MapDoc).data, [])
  const onDispose = useCallback((m: MindElixir) => {
    if (saveTimer.current) { window.clearTimeout(saveTimer.current); saveTimer.current = 0; void persist(m) }
  }, [persist])
  const onReady = useCallback((m: MindElixir) => { mindRefLatest.current = m; setMind(m) }, [])
  const onSelect = useCallback((n: NodeObj | null) => setSelected(n), [])
  const onFocusChange = useCallback((f: boolean) => setFocused(f), [])
  const openAiExpand = useCallback(() => {
    const m = mindRefLatest.current
    const n = m?.currentNode?.nodeObj
    if (!n) { toast(t('mm.selectFirst')); return }
    setAiNode(n)
  }, [toast, t])

  useEffect(() => () => { mindRefLatest.current = null }, [])
  // when the canvas remounts (doc or language change) drop the stale instance
  const canvasKey = doc ? `${doc.id}:${lang}` : 'none'
  useEffect(() => { setMind(null); mindRefLatest.current = null; setSelected(null) }, [canvasKey])

  // ---------- actions ----------
  const act = (fn: (m: MindElixir) => void, needsNode = false) => () => {
    if (!mind) return
    if (needsNode && !mind.currentNode) { toast(t('mm.selectFirst')); return }
    fn(mind)
    mind.container.focus()
  }
  const setLayout = (d: 0 | 1 | 2 | 3) => {
    if (!mind) return
    if (d === 0) mind.initLeft(); else if (d === 1) mind.initRight(); else if (d === 2) mind.initSide(); else mind.initDown()
    setDirection(d)
    setLayoutOpen(false)
    scheduleSave()
  }
  const fromTemplate = (tpl: MapTemplate) => {
    setGallery(false)
    void createMap(tpl.id === 'blank' ? undefined : buildTemplate(tpl, lang), { theme: tpl.theme, direction: tpl.direction })
  }
  const setMapTheme = async (id: MapThemeId) => {
    setThemeOpen(false)
    const cur = docRef.current
    if (!cur) return
    if (mindRefLatest.current) flush()
    const next = { ...(docRef.current ?? cur), theme: id, updatedAt: Date.now() }
    docRef.current = next
    setDoc(next)
    await putMap(next)
  }
  const mapTheme: MapThemeId | undefined = isMapTheme(doc?.theme) ? doc.theme : undefined
  const doExport = async (fmt: ExportFormat) => {
    if (!mind) return
    setExportOpen(false)
    setExporting(true)
    try {
      await exportMap(mind, fmt)
      toast(t('mm.exported', { fmt: fmt.toUpperCase() }), 'success')
    } catch (e) {
      toast(t('common.error', { msg: errorMessage(e) }), 'error')
    } finally { setExporting(false) }
  }
  const doImport = async (file?: File) => {
    if (!file) return
    try {
      const text = await file.text()
      let root: NodeObj | null = null
      let dir: 0 | 1 | 2 | 3 | undefined
      if (/\.json$/i.test(file.name) || text.trim().startsWith('{')) {
        const j = JSON.parse(text)
        if (j?.app === 'mindscan-studio' && Array.isArray(j.maps)) {
          const n = await importBackup(j)
          toast(t('settings.backup.imported', { n }), 'success')
          return
        }
        const data: MindElixirData | undefined = j?.data?.nodeData ? j.data : j?.nodeData ? j : isMapDoc(j) ? j.data : undefined
        if (!data) throw new Error('invalid')
        root = data.nodeData
        dir = data.direction
      } else {
        root = fromMarkdown(text, file.name.replace(/\.[^.]+$/, ''))
      }
      const d = newMapDoc('', root, dir)
      await putMap(d)
      await open(d.id)
      toast(t('mm.importDone', { name: d.title }), 'success')
    } catch {
      toast(t('mm.importInvalid'), 'error')
    }
  }
  const onExpanded = async (kids: NodeObj[]) => {
    const m = mindRefLatest.current
    const target = aiNode
    if (!m || !target) return
    let parent
    try { parent = m.findEle(target.id) } catch { return }
    for (const k of kids) await m.addChild(m.findEle(target.id), k)
    try { parent = m.findEle(target.id); m.selectNode(parent); m.scrollIntoView(parent) } catch { /* ignore */ }
  }

  const filtered = useMemo(() => maps.filter((m) => m.title.toLowerCase().includes(query.trim().toLowerCase())), [maps, query])
  const nodeCount = useMemo(() => (doc ? countNodes(docRef.current?.data.nodeData ?? doc.data.nodeData) : 0), [doc, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const rtlMap = lang === 'ar' || (doc ? hasArabic(doc.data.nodeData.topic) : false)

  const layouts = [
    { d: 2 as const, label: t('mm.layout.both'), icon: ArrowLeftRight },
    { d: 1 as const, label: t('mm.layout.right'), icon: ArrowRightToLine },
    { d: 0 as const, label: t('mm.layout.left'), icon: ArrowLeftToLine },
    { d: 3 as const, label: t('mm.layout.down'), icon: GitFork },
  ]
  const CurLayout = layouts.find((l) => l.d === direction)?.icon ?? ArrowLeftRight

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-0 flex-1">
      {/* Sidebar */}
      {sidebar && (
        <aside className="glass absolute inset-y-14 start-0 z-30 flex w-72 flex-col border-y-0 border-s-0 lg:static lg:inset-auto lg:z-auto">
          <div className="flex items-center gap-2 p-3">
            <h2 className="flex-1 text-sm font-semibold">{t('mm.myMaps')}</h2>
            <button className="btn-primary px-2.5 py-1.5 text-xs" onClick={() => setGallery(true)}><Plus size={15} />{t('mm.newMap')}</button>
          </div>
          <div className="px-3 pb-2">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="input ps-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('mm.search')} />
            </div>
          </div>
          <ul className="scrollbar-thin flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
            {filtered.map((m) => (
              <li key={m.id} className="group relative">
                <button onClick={() => { void open(m.id); if (window.innerWidth < 1024) setSidebar(false) }}
                  className={cn('flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-sm transition', doc?.id === m.id ? 'bg-brand-500/10 text-brand-800 dark:text-brand-200' : 'hover:bg-slate-900/5 dark:hover:bg-white/5')}>
                  <Network size={15} className="shrink-0 text-brand-500" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium" dir="auto">{m.title}</span>
                    <span className="block text-[11px] text-slate-400">{new Date(m.updatedAt).toLocaleString(lang === 'ar' ? 'ar' : 'en', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  </span>
                </button>
                <button
                  onClick={() => (pendingDelete === m.id ? void removeMap(m.id) : setPendingDelete(m.id))}
                  onMouseLeave={() => pendingDelete === m.id && setPendingDelete(null)}
                  title={pendingDelete === m.id ? t('mm.deleteConfirm', { name: m.title }) : t('common.delete')}
                  className={cn('absolute end-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 transition', pendingDelete === m.id ? 'bg-rose-500 text-white' : 'text-slate-400 opacity-0 hover:bg-rose-500/10 hover:text-rose-500 group-hover:opacity-100 focus:opacity-100')}
                ><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
          <div className="border-t border-slate-200/70 p-3 dark:border-slate-700/60">
            <button className="btn-outline w-full" onClick={() => importRef.current?.click()} title={t('mm.importHint')}><Upload size={15} />{t('mm.import')}</button>
            <input ref={importRef} type="file" accept=".json,.md,.markdown,.txt,application/json,text/markdown,text/plain" hidden onChange={(e) => { void doImport(e.target.files?.[0]); e.target.value = '' }} />
          </div>
        </aside>
      )}

      {/* Main */}
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="glass relative z-20 flex items-center gap-0.5 border-x-0 border-t-0 px-2 py-1.5">
          <div className="scrollbar-thin flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
            <TB title={t('mm.myMaps')} onClick={() => setSidebar((s) => !s)} active={sidebar}><PanelLeft size={18} /></TB>
            <Sep />
            <TB title={t('common.undo')} onClick={act((m) => m.undo())}><Undo2 size={18} /></TB>
            <TB title={t('common.redo')} onClick={act((m) => m.redo())}><Redo2 size={18} /></TB>
            <Sep />
            <TB title={t('mm.addChild')} onClick={act((m) => void m.addChild(), true)}><CornerDownRight size={18} className="rtl:-scale-x-100" /></TB>
            <TB title={t('mm.addSibling')} onClick={act((m) => void m.insertSibling('after'), true)}><ListTree size={18} /></TB>
            <TB title={t('mm.removeNode')} onClick={act((m) => void m.removeNodes(m.currentNodes), true)}><Trash2 size={17} /></TB>
            <Sep />
            <TB title={t('mm.zoomOut')} onClick={act((m) => m.scale(Math.max(0.15, m.scaleVal / 1.2)))}><ZoomOut size={18} /></TB>
            <TB title={t('mm.zoomIn')} onClick={act((m) => m.scale(Math.min(3, m.scaleVal * 1.2)))}><ZoomIn size={18} /></TB>
            <TB title={t('mm.fit')} onClick={act((m) => { m.scaleFit() })}><Maximize2 size={17} /></TB>
            <TB title={t('mm.center')} onClick={act((m) => m.toCenter())}><Crosshair size={17} /></TB>
            <TB
              title={focused ? t('mm.unfocus') : t('mm.focus')}
              active={focused}
              onClick={act((m) => { if (m.isFocusMode) m.cancelFocus(); else if (m.currentNode) m.focusNode(m.currentNode); else toast(t('mm.selectFirst')); setFocused(m.isFocusMode) })}
            ><Focus size={17} /></TB>
            <Sep />
            <div ref={layoutRef} className="relative shrink-0">
              <TB title={t('mm.layout')} onClick={() => setLayoutOpen((o) => !o)}><CurLayout size={17} /><ChevronDown size={13} /></TB>
              {layoutOpen && (
                <div className="card fixed z-50 mt-1 w-44 bg-white/95 p-1 dark:bg-slate-900/95">
                  {layouts.map((l) => (
                    <button key={l.d} onClick={() => setLayout(l.d)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-900/5 dark:hover:bg-white/10">
                      <l.icon size={16} />{l.label}{direction === l.d && <Check size={14} className="ms-auto text-brand-500" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div ref={themeRef} className="relative shrink-0">
              <TB title={t('mm.theme')} onClick={() => setThemeOpen((o) => !o)} active={themeOpen}><Palette size={17} /><ChevronDown size={13} /></TB>
              {themeOpen && (
                <div className="card fixed z-50 mt-1 grid w-56 grid-cols-2 gap-1 bg-white/95 p-1.5 dark:bg-slate-900/95">
                  {MAP_THEMES.map((id) => {
                    const sw = themeSwatch(id)
                    return (
                      <button key={id} onClick={() => void setMapTheme(id)} className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-900/5 dark:hover:bg-white/10', (mapTheme ?? 'turquoise') === id && 'bg-brand-500/10 font-semibold')}>
                        <span className="flex shrink-0 -space-x-1 rtl:space-x-reverse">
                          <span className="h-4 w-4 rounded-full ring-2 ring-white dark:ring-slate-900" style={{ background: sw.root }} />
                          {sw.colors.slice(0, 2).map((c) => <span key={c} className="h-4 w-4 rounded-full ring-2 ring-white dark:ring-slate-900" style={{ background: c }} />)}
                        </span>
                        {t(`mm.theme.${id}` as 'mm.theme.turquoise')}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <TB title={t('mm.shortcuts')} onClick={() => setShowKeys((s) => !s)} active={showKeys}><Keyboard size={17} /></TB>
          </div>

          <div className="flex shrink-0 items-center gap-1 ps-1">
            <button className="btn bg-gradient-to-r from-brand-500 to-cyan-600 px-3 text-white hover:opacity-95" onClick={() => setAiGen(true)} title={t('mm.ai')}>
              <Sparkles size={16} /><span className="hidden lg:inline">{t('mm.ai')}</span>
            </button>
            <button className="btn-outline px-3" disabled={!mind} onClick={() => { flush(); if (mind) setSharing(getFullData(mind)) }} title={t('mm.share')}>
              <Link2 size={16} /><span className="hidden xl:inline">{t('mm.share')}</span>
            </button>
            <button className="btn-outline px-3" disabled={!mind} onClick={() => { flush(); if (mind) setPresenting(getFullData(mind)) }} title={t('mm.present')}>
              <Presentation size={16} /><span className="hidden xl:inline">{t('mm.present')}</span>
            </button>
            <div ref={exportRef} className="relative">
              <button className="btn-outline px-3" disabled={!mind || exporting} onClick={() => setExportOpen((o) => !o)} title={t('mm.export')}>
                {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                <span className="hidden xl:inline">{t('mm.export')}</span>
              </button>
              {exportOpen && (
                <div className="card absolute end-0 z-50 mt-1 w-48 bg-white/95 p-1 dark:bg-slate-900/95">
                  {([['png', 'PNG', ImageIcon], ['svg', 'SVG', ImageIcon], ['pdf', 'PDF', FileType], ['md', 'Markdown', FileText], ['json', 'JSON', FileJson]] as const).map(([f, label, Icon]) => (
                    <button key={f} onClick={() => void doExport(f)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-900/5 dark:hover:bg-white/10"><Icon size={16} className="text-slate-400" />{label}</button>
                  ))}
                </div>
              )}
            </div>
            <TB title={t('mm.panel')} onClick={() => setInspector((s) => !s)} active={inspector}><PanelRight size={18} /></TB>
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          {doc && (
            <MindCanvas
              key={canvasKey}
              getData={getCanvasData}
              dark={dark}
              rtl={rtlMap}
              themeId={mapTheme}
              aiLabel={t('mm.aiExpand')}
              onReady={onReady}
              onChange={scheduleSave}
              onSelect={onSelect}
              onFocusChange={onFocusChange}
              onAiExpand={openAiExpand}
              onDispose={onDispose}
            />
          )}
          <div className="pointer-events-none absolute bottom-3 start-3 flex flex-wrap items-center gap-2">
            <span className="chip pointer-events-auto bg-white/80 backdrop-blur dark:bg-slate-900/70">
              {saveState === 'saving' ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} className="text-emerald-500" />}
              {saveState === 'saving' ? t('mm.saving') : t('mm.saved')}
              {cloud.user && <CloudUpload size={12} className="text-brand-500" />}
            </span>
            <span className="chip bg-white/80 backdrop-blur dark:bg-slate-900/70">{t('mm.nodes', { n: nodeCount })}</span>
            {focused && <button className="chip pointer-events-auto bg-brand-500 text-white" onClick={act((m) => { m.cancelFocus(); setFocused(false) })}><Minus size={12} />{t('mm.unfocus')}</button>}
          </div>
          {showKeys && (
            <div className="card absolute inset-x-3 top-3 z-10 mx-auto max-w-3xl bg-white/90 p-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-900/90 dark:text-slate-300">{t('mm.shortcuts.list')}</div>
          )}
        </div>
      </section>

      {/* Inspector */}
      {inspector && (
        <aside className="glass absolute inset-y-14 end-0 z-30 w-80 border-y-0 border-e-0 lg:static lg:inset-auto lg:z-auto">
          <div className="flex items-center justify-between border-b border-slate-200/70 px-4 py-2.5 dark:border-slate-700/60">
            <h2 className="text-sm font-semibold">{t('mm.insp.title')}</h2>
          </div>
          <div className="h-[calc(100%-2.75rem)]">
            <NodeInspector mind={mind} node={selected} version={version} onAiExpand={openAiExpand} />
          </div>
        </aside>
      )}

      {aiGen && <AiModal mode="generate" onClose={() => setAiGen(false)} onGenerated={(root) => { void createMap(root) }} />}
      {aiNode && <AiModal mode="expand" node={aiNode} onClose={() => setAiNode(null)} onExpanded={(k) => { void onExpanded(k) }} />}
      {presenting && <Presenter data={presenting} dark={dark} rtl={rtlMap} themeId={mapTheme} onClose={() => setPresenting(null)} />}
      {gallery && <TemplateGallery onPick={fromTemplate} onClose={() => setGallery(false)} />}
      {sharing && <ShareDialog data={sharing} theme={mapTheme} onClose={() => setSharing(null)} />}
      {!doc && <div className="absolute inset-0 flex items-center justify-center text-slate-400"><Loader2 className="animate-spin" /></div>}
    </div>
  )
}
