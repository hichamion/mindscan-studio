/**
 * Keyless, offline mind-map builder. It does not "invent" content like an AI
 * model; it restructures what the user gives it:
 *  - outlines (Markdown headings, bullets, numbered or indented lines) map 1:1;
 *  - prose is split into sections (paragraphs or groups of sentences), each
 *    labelled by its opening clause, with its most informative sentences as
 *    children and a "key terms" branch from word frequencies;
 *  - a bare topic gets a thinking-framework outline (what, why, how…).
 * Works for Arabic and English.
 */
import { generateUUID, type NodeObj } from 'mind-elixir'
import { fromMarkdown, hasArabic } from './model'

const node = (topic: string, children?: NodeObj[], note?: string): NodeObj => ({
  id: generateUUID(),
  topic,
  ...(children?.length ? { children } : {}),
  ...(note ? { note } : {}),
})

// ---------- text helpers ----------
const AR_DIACRITICS = /[ً-ٰٟـ]/g
const normAr = (w: string) => w.replace(AR_DIACRITICS, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')

const STOP_EN = new Set('a an the and or but if then else of to in on at by for with from as is are was were be been being it its this that these those there here which who whom whose what when where why how not no nor so than too very can could should would will shall may might must do does did done have has had having i you he she we they me him her us them my your his our their also just only more most other some such into over under about after before between through during without within again further once both each few all any same own up down out off s t don now one two three first second new use used using like get make'.split(' '))
const STOP_AR = new Set('في من على الى إلى عن مع هذا هذه ذلك تلك التي الذي الذين اللذين اللتين هو هي هم هن انا أنا نحن انت أنت انتم كان كانت يكون تكون كانوا ما ماذا لماذا كيف متى أين اين لا لم لن قد ثم او أو ام أم بل لكن لكنه كل بعض غير بين عند عندما حيث حتى إذا اذا إن ان أن إنه انه أنه لأن لان كما أيضا ايضا أي اي فقط مثل منذ خلال بعد قبل فوق تحت هناك هنا وهو وهي وقد وفي ومن وعلى والى وإلى وأن وان ولا وما ذات ذو به بها له لها لهم منه منها فيه فيها عليه عليها اليه إليه التى الى يتم تم ليس ليست جدا جداً عدة عدد أكثر اكثر أقل اقل أول اول ثاني يمكن يجب بشكل خاصة عام تستخدم يستخدم تحتاج يحتاج تعد يعد تعتبر يعتبر تصبح يصبح توجد يوجد تواجه يواجه نحصل يتوقع'.split(' ').map(normAr))

const tokenize = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const isStop = (w: string) => (hasArabic(w) ? STOP_AR.has(normAr(w)) || STOP_AR.has(normAr(w).replace(/^(و|ف|ب|ل|ال|وال|بال|لل|فال|كال)/, '')) : STOP_EN.has(w.toLowerCase()))
const keyOf = (w: string) => (hasArabic(w) ? normAr(w).replace(/^(وال|بال|فال|كال|لل|ال|و)/, '') : w.toLowerCase().replace(/(ies|es|s)$/, ''))

function splitSentences(p: string): string[] {
  return p
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?؟。!])\s+|(?<=[؛;])\s+/u)
    .map((x) => x.trim())
    .filter((x) => tokenize(x).length >= 2)
}

const LEAD_EN = /^(and|but|so|also|however|moreover|furthermore|therefore|thus|then|in addition|additionally|for example|for instance|in fact|finally|first(ly)?|second(ly)?|third(ly)?|lastly)[,\s]+/i
const LEAD_AR = /^(و|ف)?(كما أن|كذلك فإن|كذلك|لكن|كما|ثم|لذلك|لذا|ولذلك|بالإضافة إلى ذلك|إضافة إلى ذلك|علاوة على ذلك|أيضا|أيضاً|مثلا|مثلاً|فمثلا|على سبيل المثال|في الواقع|أخيرا|أخيراً|أولا|أولاً|ثانيا|ثانياً|ثالثا|ثالثاً|إذن|وبالتالي|بالتالي)[،,\s]+/

function clip(s: string, maxWords: number): { text: string; cut: boolean } {
  const words = s.split(/\s+/)
  if (words.length <= maxWords) return { text: s.replace(/[.؛;،,:]+$/u, ''), cut: false }
  return { text: words.slice(0, maxWords).join(' ').replace(/[.؛;،,:]+$/u, '') + '…', cut: true }
}

function label(sentence: string, maxWords = 7): string {
  const s = sentence.replace(LEAD_EN, '').replace(LEAD_AR, '')
  // prefer the first clause as a heading
  const clause = s.split(/\s*[,،:;؛—–]\s*|\s+-\s+/u)[0]
  const base = tokenize(clause).length >= 2 ? clause : s
  return clip(base, maxWords).text
}

function keywordScores(text: string) {
  const freq = new Map<string, { n: number; form: string }>()
  for (const w of tokenize(text)) {
    if (w.length < 3 || /^\d+$/.test(w) || isStop(w)) continue
    const k = keyOf(w)
    const cur = freq.get(k)
    if (cur) cur.n++
    else freq.set(k, { n: 1, form: hasArabic(w) ? w.replace(AR_DIACRITICS, '') : w })
  }
  return freq
}

// ---------- outline detection ----------
function looksLikeOutline(text: string): boolean {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim())
  if (lines.length < 3) return false
  const structured = lines.filter((l) => /^\s*(#{1,6}\s|[-*+•▪●◦]\s|\d+[.)-]\s|[٠-٩]+[.)-]\s)/u.test(l) || /^\s{2,}\S/.test(l)).length
  const shortLines = lines.filter((l) => tokenize(l).length <= 8).length
  return structured / lines.length >= 0.4 || (shortLines / lines.length >= 0.7 && lines.some((l) => /^\s+\S/.test(l)))
}

function normaliseOutline(text: string): string {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/^(\s*)[•▪●◦]\s/u, '$1- ').replace(/^(\s*)[٠-٩]+[.)-]\s/u, '$1- ').replace(/^(\s*)\d+-\s/, '$1- '))
    .map((l, i, all) => {
      if (/^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s)/.test(l) || !l.trim()) return l
      if (/^\s+/.test(l)) return l.replace(/^(\s+)/, '$1- ')
      // a plain line among bullets: the first one is the title, later ones are section headings
      return i === all.findIndex((x) => x.trim()) ? `# ${l.trim()}` : `## ${l.trim().replace(/[:：]$/, '')}`
    })
    .join('\n')
}

// ---------- prose ----------
function sections(text: string): { heading?: string; body: string }[] {
  const paras = text.replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const out: { heading?: string; body: string }[] = []
  let pendingHeading: string | undefined
  for (const p of paras) {
    const lines = p.split('\n')
    const first = lines[0].trim()
    const isHeading = (l: string) => tokenize(l).length <= 9 && !/[.!?؟]$/.test(l.trim())
    if (lines.length === 1 && isHeading(first)) { pendingHeading = first.replace(/^#+\s*/, '').replace(/[:：]$/, ''); continue }
    if (lines.length > 1 && isHeading(first)) out.push({ heading: first.replace(/^#+\s*/, '').replace(/[:：]$/, ''), body: lines.slice(1).join(' ') })
    else out.push({ heading: pendingHeading, body: p.replace(/\n/g, ' ') })
    pendingHeading = undefined
  }
  // one long block: group sentences into chunks of about 3
  if (out.length === 1 && !out[0].heading) {
    const sents = splitSentences(out[0].body)
    if (sents.length > 4) {
      const size = Math.max(2, Math.ceil(sents.length / Math.min(6, Math.ceil(sents.length / 3))))
      const chunks: { body: string }[] = []
      for (let i = 0; i < sents.length; i += size) chunks.push({ body: sents.slice(i, i + size).join(' ') })
      return chunks
    }
  }
  return out
}

export function textToMap(text: string, opts: { title?: string; lang: 'ar' | 'en'; maxBranches?: number; maxChildren?: number }): NodeObj {
  const clean = text.trim()
  const fallbackTitle = (hasArabic(clean) ? 'ar' : opts.lang) === 'ar' ? 'خريطة من النص' : 'Map from text'
  if (looksLikeOutline(clean)) {
    const root = fromMarkdown(normaliseOutline(clean), opts.title || fallbackTitle)
    // a single top-level item usually is the real root
    if (!opts.title && root.children?.length === 1 && root.topic === fallbackTitle) return root.children[0]
    return root
  }

  // a short first line without final punctuation is the document title
  let title = opts.title?.trim()
  let body = clean
  const firstLine = clean.split('\n')[0].trim().replace(/^#+\s*/, '')
  if (tokenize(firstLine).length <= 10 && !/[.!?؟]$/.test(firstLine) && clean.includes('\n')) {
    if (!title) title = firstLine
    body = clean.slice(clean.indexOf('\n') + 1).trim()
  }
  const ar = hasArabic(clean)

  const maxBranches = opts.maxBranches ?? 7
  const maxChildren = opts.maxChildren ?? 4
  const freq = keywordScores(clean)
  const score = (s: string) => {
    const ks = tokenize(s).filter((w) => !isStop(w)).map(keyOf)
    if (!ks.length) return 0
    return ks.reduce((a, k) => a + Math.log(1 + (freq.get(k)?.n ?? 0)), 0) / Math.sqrt(ks.length)
  }

  let secs = sections(body)
  if (secs.length > maxBranches) {
    // keep the most informative sections, in their original order
    const ranked = secs.map((s, i) => ({ i, v: score(s.body) + (s.heading ? 2 : 0) })).sort((a, b) => b.v - a.v).slice(0, maxBranches).map((x) => x.i).sort((a, b) => a - b)
    secs = ranked.map((i) => secs[i])
  }

  const branches = secs.map((sec) => {
    const sents = splitSentences(sec.body)
    const head = sec.heading ? clip(sec.heading, 8).text : label(sents[0] ?? sec.body)
    const rest = sec.heading ? sents : sents.slice(1)
    const picked = rest
      .map((s, i) => ({ s, i, v: score(s) }))
      .sort((a, b) => b.v - a.v)
      .slice(0, maxChildren)
      .sort((a, b) => a.i - b.i)
      .map(({ s }) => {
        const c = clip(s.replace(LEAD_EN, '').replace(LEAD_AR, ''), 12)
        return node(c.text, undefined, c.cut ? s : undefined)
      })
    const fullNote = !sec.heading && sents[0] && label(sents[0]) !== sents[0] ? sents[0] : undefined
    return node(head, picked, fullNote)
  })

  const inTitle = new Set(tokenize(title ?? '').map(keyOf))
  const top = [...freq.entries()].filter(([k, x]) => x.n >= 2 && !inTitle.has(k)).sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([, x]) => x)
  if (top.length >= 3) branches.push(node(ar ? 'مصطلحات مفتاحية' : 'Key terms', top.map((x) => node(x.form))))
  if (!title) title = [...freq.values()].sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.form).join(' · ') || (ar ? 'خريطة من النص' : 'Map from text')
  return node(clip(title, 10).text, branches)
}

// ---------- topic framework ----------
const FRAME: Record<'ar' | 'en', [string, string[]][]> = {
  en: [
    ['Definition', ['What is it?', 'Key terms']],
    ['Why it matters', ['Benefits', 'Who is affected?']],
    ['Main parts', ['Component 1', 'Component 2', 'Component 3']],
    ['How it works', ['Step 1', 'Step 2', 'Step 3']],
    ['Examples', ['Real-world example', 'Case study']],
    ['Challenges', ['Risks', 'Common mistakes']],
    ['Next steps', ['Questions to explore', 'Resources to read']],
  ],
  ar: [
    ['التعريف', ['ما هو؟', 'مصطلحات أساسية']],
    ['الأهمية', ['الفوائد', 'من يتأثر به؟']],
    ['المكوّنات', ['العنصر الأول', 'العنصر الثاني', 'العنصر الثالث']],
    ['طريقة العمل', ['الخطوة ١', 'الخطوة ٢', 'الخطوة ٣']],
    ['أمثلة', ['مثال من الواقع', 'دراسة حالة']],
    ['التحديات', ['المخاطر', 'أخطاء شائعة']],
    ['الخطوات التالية', ['أسئلة للبحث', 'مصادر للقراءة']],
  ],
}

export function topicFramework(topic: string, lang: 'ar' | 'en', depth = 2): NodeObj {
  return node(topic.trim() || (lang === 'ar' ? 'الموضوع' : 'Topic'), FRAME[lang].map(([h, kids]) => node(h, depth >= 2 ? kids.map((k) => node(k)) : undefined)))
}

const EXPAND: Record<'ar' | 'en', string[]> = {
  en: ['Definition', 'Causes', 'Effects', 'Examples', 'Advantages', 'Disadvantages', 'Steps', 'Questions'],
  ar: ['التعريف', 'الأسباب', 'النتائج', 'أمثلة', 'المزايا', 'العيوب', 'الخطوات', 'أسئلة'],
}

export function frameworkChildren(existing: string[], count: number, lang: 'ar' | 'en'): NodeObj[] {
  const have = new Set(existing.map((e) => e.trim()))
  return EXPAND[lang].filter((x) => !have.has(x)).slice(0, count).map((x) => node(x))
}
