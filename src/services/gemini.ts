/**
 * Google Gemini client (REST, called directly from the browser with the
 * user's own key). Output is constrained with a JSON response schema that
 * mirrors Mind-Elixir's node tree (topic + children), then converted into
 * Mind-Elixir NodeObj with fresh ids.
 */
import { generateUUID, type NodeObj } from 'mind-elixir'
import { prefs } from './storage'

/** Suggested models; the Settings page can also load the live list for the user's key. */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'
export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.8-pro', 'gemini-2.5-flash', 'gemini-2.5-pro']
/** Tried in order when the selected model is retired or unavailable for this key. */
const FALLBACK_MODELS = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.8-flash-lite', 'gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-3.8-pro', 'gemini-pro-latest']
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

export function getGeminiKey() { return prefs.get('gemini.key') ?? '' }
export function setGeminiKey(k: string | null) { prefs.set('gemini.key', k?.trim() || null) }
export function getGeminiModel() { return prefs.get('gemini.model') || DEFAULT_GEMINI_MODEL }
export function setGeminiModel(m: string) { prefs.set('gemini.model', m) }

export interface AiNode { topic: string; note?: string; children?: AiNode[] }

/** Builds a fixed-depth schema (Gemini's responseSchema does not allow recursion). */
export function nodeSchema(depth: number): Record<string, unknown> {
  const props: Record<string, unknown> = {
    topic: { type: 'STRING', description: 'Short node label, 1-6 words' },
    note: { type: 'STRING', description: 'Optional one-sentence explanation' },
  }
  if (depth > 0) props.children = { type: 'ARRAY', items: nodeSchema(depth - 1) }
  return { type: 'OBJECT', properties: props, required: ['topic'], propertyOrdering: depth > 0 ? ['topic', 'note', 'children'] : ['topic', 'note'] }
}

export class GeminiError extends Error {
  constructor(message: string, public code: 'nokey' | 'http' | 'parse' | 'blocked' | 'busy') { super(message) }
}

class ModelUnavailable extends Error {
  constructor(message: string, public suggested?: string) { super(message) }
}
/** Temporary overload (503 / 429 / "high demand"): retry later or use another model. */
class ModelBusy extends Error {}

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((res, rej) => {
  const t = setTimeout(res, ms)
  signal?.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('Aborted', 'AbortError')) }, { once: true })
})

async function requestOnce(model: string, prompt: string, schema: Record<string, unknown>, key: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.7 },
    }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = (body as { error?: { message?: string } })?.error?.message || `HTTP ${res.status}`
    if (res.status === 429 || res.status >= 500 || /high demand|overloaded|try again later|unavailable|resource.?exhausted|rate limit/i.test(msg) && !/no longer available/i.test(msg)) {
      throw new ModelBusy(msg)
    }
    if (res.status === 404 || /no longer available|not found|is not supported|deprecated|retired/i.test(msg)) {
      const suggested = msg.match(/models\/(gemini[\w.-]+)/g)?.map((m) => m.slice(7)).find((m) => m !== model)
      throw new ModelUnavailable(msg, suggested)
    }
    throw new GeminiError(msg, 'http')
  }
  const cand = (body as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[] }).candidates?.[0]
  const text = cand?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  if (!text) throw new GeminiError(`Empty response (${cand?.finishReason ?? 'blocked'})`, 'blocked')
  try {
    return JSON.parse(text)
  } catch {
    const m = text.match(/[[{][\s\S]*[\]}]/)
    if (m) return JSON.parse(m[0])
    throw new GeminiError('The model returned invalid JSON', 'parse')
  }
}

/**
 * Calls the selected model. If Google reports it as retired/unavailable, switches
 * automatically to the model Google suggests (or the next fallback) and remembers it.
 */
async function callGemini(prompt: string, schema: Record<string, unknown>, signal?: AbortSignal, key = getGeminiKey()): Promise<unknown> {
  if (!key) throw new GeminiError('Missing Gemini API key', 'nokey')
  const tried = new Set<string>()
  const preferred = getGeminiModel()
  let model = preferred
  let lastErr: unknown
  let busy = false
  for (let hop = 0; hop < 5; hop++) {
    tried.add(model)
    // when overloaded: 3 attempts on the chosen model, 2 on each fallback, with growing pauses
    const maxAttempts = hop === 0 ? 3 : 2
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const out = await requestOnce(model, prompt, schema, key, signal)
        // remember a replacement only when the preferred model is retired, not when it was just busy
        if (model !== preferred && !busy) setGeminiModel(model)
        return out
      } catch (e) {
        lastErr = e
        if (e instanceof ModelBusy) {
          busy = true
          if (attempt < maxAttempts - 1) { await sleep(1500 * 2 ** attempt + Math.random() * 500, signal); continue }
          break
        }
        if (e instanceof ModelUnavailable) {
          const next = [e.suggested, ...FALLBACK_MODELS].find((m): m is string => !!m && !tried.has(m))
          if (!next) throw new GeminiError(e.message, 'http')
          model = next
          break
        }
        throw e
      }
    }
    if (lastErr instanceof ModelBusy) {
      const next = FALLBACK_MODELS.find((m) => !tried.has(m))
      if (!next) break
      model = next
    }
  }
  if (busy) throw new GeminiError((lastErr as Error)?.message ?? 'busy', 'busy')
  throw new GeminiError((lastErr as Error)?.message ?? 'No available Gemini model', 'http')
}

/** Lists models available to this key that support generateContent. */
export async function listGeminiModels(key = getGeminiKey()): Promise<string[]> {
  if (!key) throw new GeminiError('Missing Gemini API key', 'nokey')
  const out: string[] = []
  let pageToken = ''
  for (let i = 0; i < 5; i++) {
    const res = await fetch(`${ENDPOINT}?pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`, { headers: { 'x-goog-api-key': key } })
    const body = (await res.json().catch(() => ({}))) as { models?: { name: string; supportedGenerationMethods?: string[] }[]; nextPageToken?: string; error?: { message?: string } }
    if (!res.ok) throw new GeminiError(body.error?.message || `HTTP ${res.status}`, 'http')
    for (const m of body.models ?? []) {
      const id = m.name.replace(/^models\//, '')
      if (m.supportedGenerationMethods?.includes('generateContent') && /^gemini/.test(id)) out.push(id)
    }
    if (!body.nextPageToken) break
    pageToken = body.nextPageToken
  }
  return out.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
}

const langLine = (lang: 'ar' | 'en') =>
  lang === 'ar'
    ? 'Write every topic in Modern Standard Arabic unless the source text is clearly in another language, in which case match the source language.'
    : 'Write every topic in English unless the source text is clearly in another language, in which case match the source language.'

export function aiToNode(n: AiNode): NodeObj {
  const node: NodeObj = { id: generateUUID(), topic: String(n.topic ?? '').trim().slice(0, 200) || '…' }
  if (n.note && n.note.trim()) node.note = n.note.trim()
  if (Array.isArray(n.children) && n.children.length) node.children = n.children.filter((c) => c && c.topic).map(aiToNode)
  return node
}

export interface MapPromptOpts { source: string; mode: 'topic' | 'text'; lang: 'ar' | 'en'; depth: number; signal?: AbortSignal }
export interface ExpandPromptOpts { path: string[]; existing: string[]; count: number; lang: 'ar' | 'en'; signal?: AbortSignal }

export function mapPrompt(opts: MapPromptOpts, maxText = 30000): string {
  const depth = Math.max(2, Math.min(4, opts.depth))
  return [
    'You are an expert at structuring knowledge into clear, balanced mind maps.',
    opts.mode === 'topic'
      ? `Create a complete mind map about this topic: "${opts.source.slice(0, 500)}".`
      : `Summarize the following text into a mind map that captures its main ideas and supporting details.\n\n<text>\n${opts.source.slice(0, maxText)}\n</text>`,
    `The root node is the central topic. Give it 4 to 7 main branches. Go ${depth} levels deep below the root where it is meaningful, with 2 to 5 children per branch.`,
    'Keep each topic concise (1 to 6 words). Use "note" only for a short clarifying sentence when helpful.',
    langLine(opts.lang),
  ].join('\n')
}

export function expandPrompt(opts: ExpandPromptOpts): string {
  const target = opts.path[opts.path.length - 1]
  return [
    'You are helping to grow a mind map.',
    `Path from the root to the selected node: ${opts.path.map((p) => `"${p}"`).join(' > ')}.`,
    `Generate ${opts.count} new, distinct sub-branches for the node "${target}". Each may have 0 to 3 children of its own.`,
    opts.existing.length ? `Do not repeat these existing children: ${opts.existing.map((e) => `"${e}"`).join(', ')}.` : '',
    'Keep each topic concise (1 to 6 words).',
    langLine(opts.lang),
  ].join('\n')
}

export async function generateMap(opts: MapPromptOpts): Promise<NodeObj> {
  const depth = Math.max(2, Math.min(4, opts.depth))
  const out = (await callGemini(mapPrompt(opts), nodeSchema(depth), opts.signal)) as AiNode
  if (!out || typeof out.topic !== 'string') throw new GeminiError('Unexpected response shape', 'parse')
  return aiToNode(out)
}

export async function expandNode(opts: ExpandPromptOpts): Promise<NodeObj[]> {
  const schema = { type: 'ARRAY', items: nodeSchema(1) }
  const out = (await callGemini(expandPrompt(opts), schema, opts.signal)) as AiNode[]
  if (!Array.isArray(out)) throw new GeminiError('Unexpected response shape', 'parse')
  return out.filter((n) => n && n.topic).slice(0, 8).map(aiToNode)
}

export async function testGeminiKey(key: string): Promise<void> {
  await callGemini('Reply with {"topic":"ok"}', nodeSchema(0), undefined, key)
}
