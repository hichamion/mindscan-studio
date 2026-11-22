import MindElixir, { generateUUID, type MindElixirData, type NodeObj } from 'mind-elixir'
import type { MapDoc } from '@/services/storage'
import type { Lang } from '@/i18n'

const AR_RE = /[؀-ۿݐ-ݿࢠ-ࣿ]/
export const hasArabic = (s: string) => AR_RE.test(s)

export function newMapDoc(title: string, nodeData?: NodeObj, direction: 0 | 1 | 2 | 3 = MindElixir.SIDE): MapDoc {
  const now = Date.now()
  const root: NodeObj = nodeData ?? { id: generateUUID(), topic: title, children: [] }
  return { id: generateUUID(), title: root.topic, data: { nodeData: root, arrows: [], summaries: [], direction }, createdAt: now, updatedAt: now }
}

const n = (topic: string, children?: NodeObj[], extra?: Partial<NodeObj>): NodeObj => ({ id: generateUUID(), topic, ...(children ? { children } : {}), ...extra })

export function welcomeMap(lang: Lang): MapDoc {
  if (lang === 'ar') {
    return newMapDoc('', n('مرحباً في MindScan', [
      n('اختصارات لوحة المفاتيح', [n('Tab: إضافة فرع'), n('Enter: إضافة شقيق'), n('Delete: حذف'), n('Ctrl+Z / Ctrl+Y: تراجع وإعادة'), n('F2: تعديل النص')]),
      n('الذكاء الاصطناعي', [n('ولّد خريطة كاملة من موضوع'), n('لخّص مقالاً إلى خريطة'), n('وسّع أي عقدة بفروع جديدة')], { note: 'أضف مفتاح Gemini من صفحة الإعدادات.' }),
      n('التنسيق', [n('الألوان وحجم الخط'), n('أيقونات ووسوم', undefined, { icons: ['🎯'], tags: ['جديد'] }), n('ملاحظات وروابط', undefined, { hyperLink: 'https://github.com/SSShooter/mind-elixir-core' })]),
      n('العرض والتصدير', [n('وضع العرض التقديمي'), n('PNG · SVG · PDF'), n('Markdown · JSON')]),
    ]))
  }
  return newMapDoc('', n('Welcome to MindScan', [
    n('Keyboard shortcuts', [n('Tab: add child'), n('Enter: add sibling'), n('Delete: remove'), n('Ctrl+Z / Ctrl+Y: undo & redo'), n('F2: edit text')]),
    n('AI assistant', [n('Generate a full map from a topic'), n('Summarize an article into a map'), n('Expand any node with new branches')], { note: 'Add your Gemini key in Settings.' }),
    n('Styling', [n('Colors & font size'), n('Icons & tags', undefined, { icons: ['🎯'], tags: ['new'] }), n('Notes & links', undefined, { hyperLink: 'https://github.com/SSShooter/mind-elixir-core' })]),
    n('Present & export', [n('Presentation mode'), n('PNG · SVG · PDF'), n('Markdown · JSON')]),
  ]))
}

/** Remove runtime-only fields (parent pointers, theme) so data is clean JSON. */
export function cleanData(data: MindElixirData): MindElixirData {
  const strip = (node: NodeObj): NodeObj => {
    const { parent: _p, children, ...rest } = node
    void _p
    return { ...rest, ...(children && children.length ? { children: children.map(strip) } : {}) }
  }
  return { nodeData: strip(data.nodeData), arrows: data.arrows ?? [], summaries: data.summaries ?? [], direction: data.direction ?? MindElixir.SIDE }
}

// ---------- Markdown ----------
export function toMarkdown(data: MindElixirData): string {
  const lines: string[] = []
  const decorate = (node: NodeObj) => {
    let s = `${(node.icons ?? []).join(' ')} ${node.topic}`.trim()
    if (node.hyperLink) s = `[${s}](${node.hyperLink})`
    const tags = (node.tags ?? []).map((tg) => (typeof tg === 'string' ? tg : tg.text)).filter(Boolean)
    if (tags.length) s += ` ${tags.map((tg) => `\`${tg}\``).join(' ')}`
    return s
  }
  const root = data.nodeData
  lines.push(`# ${decorate(root)}`, '')
  if (root.note) lines.push(`> ${root.note.replace(/\n/g, '\n> ')}`, '')
  const walk = (node: NodeObj, depth: number) => {
    for (const c of node.children ?? []) {
      if (depth === 0) {
        lines.push(`## ${decorate(c)}`, '')
        if (c.note) lines.push(`> ${c.note.replace(/\n/g, '\n> ')}`, '')
        walk(c, 1)
        lines.push('')
      } else {
        const pad = '  '.repeat(depth - 1)
        lines.push(`${pad}- ${decorate(c)}`)
        if (c.note) lines.push(`${pad}  > ${c.note.replace(/\n/g, ' ')}`)
        walk(c, depth + 1)
      }
    }
  }
  walk(root, 0)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

/** Parses headings (#, ##, ###…) and nested bullet lists into a tree. */
export function fromMarkdown(md: string, fallbackTitle = 'Imported'): NodeObj {
  const root: NodeObj = n(fallbackTitle, [])
  // stack of [level, node]; headings use level = hashes, bullets use 100 + indent
  const stack: { level: number; node: NodeObj }[] = [{ level: 0, node: root }]
  let sawH1 = false
  let last: NodeObj | null = null
  const clean = (s: string) => s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/[*_`]/g, '').trim()
  const linkOf = (s: string) => s.match(/\[[^\]]+\]\(([^)]+)\)/)?.[1]
  for (const raw of md.replace(/\r/g, '').split('\n')) {
    if (!raw.trim()) continue
    const h = raw.match(/^(#{1,6})\s+(.*)$/)
    const b = raw.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/)
    const q = raw.match(/^\s*>\s?(.*)$/)
    if (q && last) { last.note = last.note ? `${last.note}\n${q[1]}` : q[1]; continue }
    let level: number
    let text: string
    if (h) {
      level = h[1].length
      text = h[2]
      if (level === 1 && !sawH1 && stack.length === 1) {
        sawH1 = true
        root.topic = clean(text) || root.topic
        const l = linkOf(text); if (l) root.hyperLink = l
        last = root
        continue
      }
    } else if (b) {
      level = 100 + Math.floor(b[1].replace(/\t/g, '  ').length / 2)
      text = b[2]
    } else {
      // plain paragraph: attach as note to last node
      if (last) last.note = last.note ? `${last.note}\n${raw.trim()}` : raw.trim()
      continue
    }
    while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop()
    const parent = stack[stack.length - 1].node
    const node = n(clean(text) || '…')
    const l = linkOf(text); if (l) node.hyperLink = l
    ;(parent.children ??= []).push(node)
    stack.push({ level, node })
    last = node
  }
  return root
}

export function countNodes(node: NodeObj): number {
  return 1 + (node.children ?? []).reduce((s, c) => s + countNodes(c), 0)
}

export function nodePath(node: NodeObj): string[] {
  const path: string[] = []
  let cur: NodeObj | undefined = node
  while (cur) { path.unshift(cur.topic); cur = cur.parent }
  return path
}
