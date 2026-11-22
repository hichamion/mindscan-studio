/**
 * Optional on-device AI built into some browsers (Chrome's Prompt API, which
 * runs a small model locally). Free, private and keyless, but only available
 * on supported desktop browsers; we feature-detect and fall back gracefully.
 */
import { aiToNode, expandPrompt, mapPrompt, nodeSchema, type AiNode, type ExpandPromptOpts, type MapPromptOpts } from './gemini'
import type { NodeObj } from 'mind-elixir'

type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available'
interface LMSession { prompt(input: string, opts?: { responseConstraint?: unknown; signal?: AbortSignal }): Promise<string>; destroy(): void }
interface LMStatic {
  availability(opts?: unknown): Promise<Availability>
  create(opts?: unknown): Promise<LMSession>
}

const api = (): LMStatic | undefined => (globalThis as unknown as { LanguageModel?: LMStatic }).LanguageModel

const langOpts = (lang: 'ar' | 'en') => ({
  expectedInputs: [{ type: 'text', languages: lang === 'ar' ? ['ar', 'en'] : ['en'] }],
  expectedOutputs: [{ type: 'text', languages: [lang] }],
})

/** Converts our Gemini-style schema (OBJECT/STRING…) to standard JSON Schema. */
function toJsonSchema(s: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(s)) {
    if (k === 'propertyOrdering') continue
    if (k === 'type' && typeof v === 'string') out.type = v.toLowerCase()
    else if (k === 'properties' && v && typeof v === 'object') out.properties = Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, toJsonSchema(pv as Record<string, unknown>)]))
    else if (k === 'items' && v && typeof v === 'object') out.items = toJsonSchema(v as Record<string, unknown>)
    else out[k] = v
  }
  return out
}

/** 'ready' = usable now, 'download' = usable after a one-time model download, 'none' = not supported. */
export async function browserAiStatus(): Promise<{ state: 'ready' | 'download' | 'none'; arabic: boolean }> {
  const LM = api()
  if (!LM) return { state: 'none', arabic: false }
  try {
    const ar = await LM.availability(langOpts('ar'))
    const a = ar === 'unavailable' ? await LM.availability(langOpts('en')) : ar
    return { state: a === 'available' ? 'ready' : a === 'unavailable' ? 'none' : 'download', arabic: ar !== 'unavailable' }
  } catch { return { state: 'none', arabic: false } }
}

async function run(prompt: string, schema: Record<string, unknown>, lang: 'ar' | 'en', signal?: AbortSignal, onDownload?: (p: number) => void): Promise<unknown> {
  const LM = api()
  if (!LM) throw new Error('This browser has no built-in AI')
  let opts: Record<string, unknown> = langOpts(lang)
  if (lang === 'ar' && (await LM.availability(opts).catch(() => 'unavailable')) === 'unavailable') opts = langOpts('en')
  const session = await LM.create({
    ...opts,
    signal,
    monitor(m: EventTarget) { m.addEventListener('downloadprogress', (e) => onDownload?.((e as unknown as { loaded: number }).loaded)) },
  })
  try {
    const raw = await session.prompt(prompt, { responseConstraint: toJsonSchema(schema), signal })
    return JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } finally { session.destroy() }
}

export async function browserGenerateMap(opts: MapPromptOpts, onDownload?: (p: number) => void): Promise<NodeObj> {
  const depth = Math.max(2, Math.min(3, opts.depth)) // small on-device models do better with shallower trees
  const out = (await run(mapPrompt({ ...opts, depth }, 6000), nodeSchema(depth), opts.lang, opts.signal, onDownload)) as AiNode
  if (!out || typeof out.topic !== 'string') throw new Error('Unexpected response')
  return aiToNode(out)
}

export async function browserExpandNode(opts: ExpandPromptOpts, onDownload?: (p: number) => void): Promise<NodeObj[]> {
  const out = (await run(expandPrompt(opts), { type: 'ARRAY', items: nodeSchema(1) }, opts.lang, opts.signal, onDownload)) as AiNode[]
  if (!Array.isArray(out)) throw new Error('Unexpected response')
  return out.filter((n) => n && n.topic).slice(0, 8).map(aiToNode)
}
