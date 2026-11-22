/**
 * Google Gemini client (REST, called directly from the browser with the
 * user's own key). Output is constrained with a JSON response schema that
 * mirrors Mind-Elixir's node tree (topic + children), then converted into
 * Mind-Elixir NodeObj with fresh ids.
 */
import { generateUUID, type NodeObj } from 'mind-elixir'
import { prefs } from './storage'

export const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'] as const
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

export function getGeminiKey() { return prefs.get('gemini.key') ?? '' }
export function setGeminiKey(k: string | null) { prefs.set('gemini.key', k?.trim() || null) }
export function getGeminiModel() { return prefs.get('gemini.model') || 'gemini-2.5-flash' }
export function setGeminiModel(m: string) { prefs.set('gemini.model', m) }

export interface AiNode { topic: string; note?: string; children?: AiNode[] }

/** Builds a fixed-depth schema (Gemini's responseSchema does not allow recursion). */
function nodeSchema(depth: number): Record<string, unknown> {
  const props: Record<string, unknown> = {
    topic: { type: 'STRING', description: 'Short node label, 1-6 words' },
    note: { type: 'STRING', description: 'Optional one-sentence explanation' },
  }
  if (depth > 0) props.children = { type: 'ARRAY', items: nodeSchema(depth - 1) }
  return { type: 'OBJECT', properties: props, required: ['topic'], propertyOrdering: depth > 0 ? ['topic', 'note', 'children'] : ['topic', 'note'] }
}

export class GeminiError extends Error {
  constructor(message: string, public code: 'nokey' | 'http' | 'parse' | 'blocked') { super(message) }
}

async function callGemini(prompt: string, schema: Record<string, unknown>, signal?: AbortSignal, key = getGeminiKey()): Promise<unknown> {
  if (!key) throw new GeminiError('Missing Gemini API key', 'nokey')
  const res = await fetch(`${ENDPOINT}/${getGeminiModel()}:generateContent`, {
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

export async function generateMap(opts: { source: string; mode: 'topic' | 'text'; lang: 'ar' | 'en'; depth: number; signal?: AbortSignal }): Promise<NodeObj> {
  const depth = Math.max(2, Math.min(4, opts.depth))
  const prompt = [
    'You are an expert at structuring knowledge into clear, balanced mind maps.',
    opts.mode === 'topic'
      ? `Create a complete mind map about this topic: "${opts.source.slice(0, 500)}".`
      : `Summarize the following text into a mind map that captures its main ideas and supporting details.\n\n<text>\n${opts.source.slice(0, 30000)}\n</text>`,
    `The root node is the central topic. Give it 4 to 7 main branches. Go ${depth} levels deep below the root where it is meaningful, with 2 to 5 children per branch.`,
    'Keep each topic concise (1 to 6 words). Use "note" only for a short clarifying sentence when helpful.',
    langLine(opts.lang),
  ].join('\n')
  const out = (await callGemini(prompt, nodeSchema(depth), opts.signal)) as AiNode
  if (!out || typeof out.topic !== 'string') throw new GeminiError('Unexpected response shape', 'parse')
  return aiToNode(out)
}

export async function expandNode(opts: { path: string[]; existing: string[]; count: number; lang: 'ar' | 'en'; signal?: AbortSignal }): Promise<NodeObj[]> {
  const target = opts.path[opts.path.length - 1]
  const prompt = [
    'You are helping to grow a mind map.',
    `Path from the root to the selected node: ${opts.path.map((p) => `"${p}"`).join(' > ')}.`,
    `Generate ${opts.count} new, distinct sub-branches for the node "${target}". Each may have 0 to 3 children of its own.`,
    opts.existing.length ? `Do not repeat these existing children: ${opts.existing.map((e) => `"${e}"`).join(', ')}.` : '',
    'Keep each topic concise (1 to 6 words).',
    langLine(opts.lang),
  ].join('\n')
  const schema = { type: 'ARRAY', items: nodeSchema(1) }
  const out = (await callGemini(prompt, schema, opts.signal)) as AiNode[]
  if (!Array.isArray(out)) throw new GeminiError('Unexpected response shape', 'parse')
  return out.filter((n) => n && n.topic).slice(0, 8).map(aiToNode)
}

export async function testGeminiKey(key: string): Promise<void> {
  await callGemini('Reply with {"topic":"ok"}', nodeSchema(0), undefined, key)
}
