import MindElixir, { generateUUID, type NodeObj } from 'mind-elixir'
import type { Lang } from '@/i18n'
import type { MapThemeId } from './theme'

type L = [en: string, ar: string]
interface Spec { t: L; c?: Spec[]; note?: L; icon?: string }

export interface MapTemplate {
  id: string
  name: L
  desc: L
  icon: string
  theme: MapThemeId
  direction: 0 | 1 | 2 | 3
  root: Spec
}

const s = (en: string, ar: string, c?: Spec[], extra?: Partial<Spec>): Spec => ({ t: [en, ar], c, ...extra })

export const TEMPLATES: MapTemplate[] = [
  {
    id: 'blank', icon: '✨', theme: 'turquoise', direction: MindElixir.SIDE,
    name: ['Blank map', 'خريطة فارغة'], desc: ['Start from a single central idea.', 'ابدأ من فكرة مركزية واحدة.'],
    root: s('Central idea', 'الفكرة المركزية'),
  },
  {
    id: 'brainstorm', icon: '💡', theme: 'pastel', direction: MindElixir.SIDE,
    name: ['Brainstorm', 'عصف ذهني'], desc: ['Collect ideas freely, then group them.', 'اجمع الأفكار بحرية ثم صنّفها.'],
    root: s('Main question', 'السؤال الرئيسي', [
      s('Wild ideas', 'أفكار جريئة', [s('Idea 1', 'فكرة ١'), s('Idea 2', 'فكرة ٢')]),
      s('Quick wins', 'مكاسب سريعة', [s('Idea 1', 'فكرة ١')]),
      s('Questions', 'أسئلة', [s('What if…?', 'ماذا لو…؟')]),
      s('Resources', 'موارد', [s('People', 'أشخاص'), s('Tools', 'أدوات')]),
      s('Next steps', 'الخطوات التالية', [s('Pick the top 3 ideas', 'اختر أفضل ٣ أفكار')]),
    ]),
  },
  {
    id: 'swot', icon: '🧭', theme: 'classic', direction: MindElixir.SIDE,
    name: ['SWOT analysis', 'تحليل سوات SWOT'], desc: ['Strengths, weaknesses, opportunities and threats.', 'نقاط القوة والضعف والفرص والتهديدات.'],
    root: s('Project / company', 'المشروع / المؤسسة', [
      s('Strengths', 'نقاط القوة', [s('What do we do well?', 'ما الذي نتقنه؟'), s('Unique resources', 'موارد مميزة')], { icon: '💪' }),
      s('Weaknesses', 'نقاط الضعف', [s('What can improve?', 'ما الذي يحتاج تحسيناً؟'), s('Missing skills', 'مهارات ناقصة')], { icon: '⚠️' }),
      s('Opportunities', 'الفرص', [s('Market trends', 'اتجاهات السوق'), s('Partnerships', 'شراكات')], { icon: '🚀' }),
      s('Threats', 'التهديدات', [s('Competitors', 'المنافسون'), s('Regulations & risks', 'القوانين والمخاطر')], { icon: '🛡️' }),
    ]),
  },
  {
    id: 'project', icon: '📋', theme: 'ocean', direction: MindElixir.RIGHT,
    name: ['Project plan', 'خطة مشروع'], desc: ['Goals, scope, timeline, team and risks.', 'الأهداف والنطاق والجدول الزمني والفريق والمخاطر.'],
    root: s('Project name', 'اسم المشروع', [
      s('Goals', 'الأهداف', [s('Main goal', 'الهدف الرئيسي'), s('Success metrics', 'مؤشرات النجاح')], { icon: '🎯' }),
      s('Scope', 'النطاق', [s('In scope', 'ضمن النطاق'), s('Out of scope', 'خارج النطاق')]),
      s('Timeline', 'الجدول الزمني', [s('Phase 1: planning', 'المرحلة ١: التخطيط'), s('Phase 2: execution', 'المرحلة ٢: التنفيذ'), s('Phase 3: delivery', 'المرحلة ٣: التسليم')], { icon: '📅' }),
      s('Team', 'الفريق', [s('Owner', 'المسؤول'), s('Members & roles', 'الأعضاء والأدوار')], { icon: '👥' }),
      s('Budget & resources', 'الميزانية والموارد'),
      s('Risks', 'المخاطر', [s('Risk → mitigation', 'الخطر ← طريقة المعالجة')], { icon: '⚠️' }),
    ]),
  },
  {
    id: 'meeting', icon: '🗓️', theme: 'turquoise', direction: MindElixir.RIGHT,
    name: ['Meeting notes', 'محضر اجتماع'], desc: ['Agenda, decisions and action items.', 'جدول الأعمال والقرارات والمهام.'],
    root: s('Meeting: topic & date', 'اجتماع: الموضوع والتاريخ', [
      s('Attendees', 'الحضور'),
      s('Agenda', 'جدول الأعمال', [s('Item 1', 'البند ١'), s('Item 2', 'البند ٢')]),
      s('Discussion', 'النقاش', [s('Key points', 'أهم النقاط')]),
      s('Decisions', 'القرارات', [s('Decision 1', 'القرار ١')], { icon: '✅' }),
      s('Action items', 'المهام', [s('Task: owner, deadline', 'مهمة: المسؤول، الموعد')], { icon: '📌' }),
      s('Next meeting', 'الاجتماع القادم'),
    ]),
  },
  {
    id: 'lesson', icon: '🎓', theme: 'berry', direction: MindElixir.SIDE,
    name: ['Lesson summary', 'تلخيص درس'], desc: ['Concepts, definitions, examples and review questions.', 'المفاهيم والتعاريف والأمثلة وأسئلة المراجعة.'],
    root: s('Lesson title', 'عنوان الدرس', [
      s('Definitions', 'التعاريف', [s('Term: meaning', 'المصطلح: معناه')], { icon: '📖' }),
      s('Key ideas', 'الأفكار الأساسية', [s('Idea 1', 'الفكرة ١'), s('Idea 2', 'الفكرة ٢'), s('Idea 3', 'الفكرة ٣')]),
      s('Rules & formulas', 'القواعد والقوانين'),
      s('Examples', 'الأمثلة', [s('Example 1', 'مثال ١')]),
      s('Common mistakes', 'أخطاء شائعة'),
      s('Review questions', 'أسئلة المراجعة', [s('Question 1', 'سؤال ١')], { icon: '❓' }),
    ]),
  },
  {
    id: 'book', icon: '📚', theme: 'sunset', direction: MindElixir.SIDE,
    name: ['Book summary', 'تلخيص كتاب'], desc: ['Main idea, chapters, quotes and lessons.', 'الفكرة الرئيسية والفصول والاقتباسات والدروس.'],
    root: s('Book title', 'عنوان الكتاب', [
      s('About the author', 'عن المؤلف'),
      s('Main idea', 'الفكرة الرئيسية', undefined, { icon: '💡' }),
      s('Chapters', 'الفصول', [s('Chapter 1', 'الفصل ١'), s('Chapter 2', 'الفصل ٢'), s('Chapter 3', 'الفصل ٣')]),
      s('Key quotes', 'اقتباسات مهمة', undefined, { icon: '❝' }),
      s('Lessons learned', 'دروس مستفادة'),
      s('How I will apply it', 'كيف سأطبّقه'),
      s('My rating', 'تقييمي', [s('★★★★☆', '★★★★☆')]),
    ]),
  },
  {
    id: 'decision', icon: '⚖️', theme: 'mono', direction: MindElixir.SIDE,
    name: ['Decision making', 'اتخاذ قرار'], desc: ['Compare options with pros, cons and criteria.', 'قارن الخيارات بالإيجابيات والسلبيات والمعايير.'],
    root: s('The decision', 'القرار المطلوب', [
      s('Option A', 'الخيار أ', [s('Pros', 'الإيجابيات', [s('+', '+')]), s('Cons', 'السلبيات', [s('−', '−')])]),
      s('Option B', 'الخيار ب', [s('Pros', 'الإيجابيات', [s('+', '+')]), s('Cons', 'السلبيات', [s('−', '−')])]),
      s('Criteria', 'المعايير', [s('Cost', 'التكلفة'), s('Time', 'الوقت'), s('Impact', 'الأثر')]),
      s('Final decision & why', 'القرار النهائي وسببه', undefined, { icon: '✅' }),
    ]),
  },
  {
    id: 'rootcause', icon: '🔍', theme: 'forest', direction: MindElixir.RIGHT,
    name: ['Problem solving', 'حل مشكلة'], desc: ['Find root causes, then plan solutions.', 'اكتشف الأسباب الجذرية ثم خطط للحلول.'],
    root: s('The problem', 'المشكلة', [
      s('Symptoms', 'الأعراض'),
      s('Causes', 'الأسباب', [s('People', 'الأشخاص'), s('Process', 'الإجراءات'), s('Tools', 'الأدوات'), s('Environment', 'البيئة'), s('Materials', 'المواد'), s('Measurement', 'القياس')]),
      s('Root cause', 'السبب الجذري', [s('Ask “why?” five times', 'اسأل «لماذا؟» خمس مرات')], { icon: '🎯' }),
      s('Solutions', 'الحلول', [s('Solution 1', 'الحل ١'), s('Solution 2', 'الحل ٢')]),
      s('Action plan', 'خطة العمل', [s('Who, what, when', 'من، ماذا، متى')]),
    ]),
  },
  {
    id: 'goals', icon: '🏁', theme: 'turquoise', direction: MindElixir.SIDE,
    name: ['SMART goal', 'هدف ذكي SMART'], desc: ['Turn a wish into a clear, trackable goal.', 'حوّل الأمنية إلى هدف واضح قابل للمتابعة.'],
    root: s('My goal', 'هدفي', [
      s('Specific', 'محدد', [s('What exactly?', 'ما المطلوب بالضبط؟')]),
      s('Measurable', 'قابل للقياس', [s('How will I measure it?', 'كيف أقيس التقدم؟')]),
      s('Achievable', 'قابل للتحقيق', [s('Resources I have', 'الموارد المتاحة')]),
      s('Relevant', 'مهم وذو صلة', [s('Why does it matter?', 'لماذا يهمني؟')]),
      s('Time-bound', 'محدد بوقت', [s('Deadline', 'الموعد النهائي'), s('Milestones', 'المحطات')]),
      s('Obstacles & solutions', 'العقبات وحلولها'),
    ]),
  },
  {
    id: 'week', icon: '📅', theme: 'pastel', direction: MindElixir.RIGHT,
    name: ['Weekly planner', 'مخطط أسبوعي'], desc: ['Plan tasks for each day of the week.', 'وزّع مهامك على أيام الأسبوع.'],
    root: s('This week', 'هذا الأسبوع', [
      s('Top priorities', 'الأولويات', [s('Priority 1', 'الأولوية ١')], { icon: '⭐' }),
      s('Monday', 'الاثنين'), s('Tuesday', 'الثلاثاء'), s('Wednesday', 'الأربعاء'), s('Thursday', 'الخميس'),
      s('Friday', 'الجمعة'), s('Saturday', 'السبت'), s('Sunday', 'الأحد'),
    ]),
  },
  {
    id: 'research', icon: '🧪', theme: 'ocean', direction: MindElixir.RIGHT,
    name: ['Research plan', 'خطة بحث'], desc: ['Structure a paper, thesis or report.', 'نظّم بحثاً أو مذكرة تخرج أو تقريراً.'],
    root: s('Research title', 'عنوان البحث', [
      s('Introduction', 'المقدمة', [s('Problem statement', 'إشكالية البحث'), s('Questions & hypotheses', 'الأسئلة والفرضيات'), s('Objectives', 'الأهداف')]),
      s('Literature review', 'الدراسات السابقة', [s('Source 1', 'المصدر ١')]),
      s('Methodology', 'المنهجية', [s('Approach', 'المنهج'), s('Sample & tools', 'العينة والأدوات')]),
      s('Results', 'النتائج'),
      s('Discussion', 'المناقشة'),
      s('Conclusion & recommendations', 'الخاتمة والتوصيات'),
      s('References', 'المراجع'),
    ]),
  },
]

export function buildTemplate(tpl: MapTemplate, lang: Lang): NodeObj {
  const i = lang === 'ar' ? 1 : 0
  const make = (sp: Spec): NodeObj => ({
    id: generateUUID(),
    topic: sp.t[i],
    ...(sp.icon ? { icons: [sp.icon] } : {}),
    ...(sp.note ? { note: sp.note[i] } : {}),
    ...(sp.c?.length ? { children: sp.c.map(make) } : {}),
  })
  return make(tpl.root)
}
