import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { PDF_TOOLS } from './tools'

const TOOL_COMPONENTS: Record<string, LazyExoticComponent<ComponentType>> = {
  scan: lazy(() => import('./scanner/ScannerTool')),
  edit: lazy(() => import('./editor/EditorTool')),
  organize: lazy(() => import('./organize/OrganizeTool')),
  merge: lazy(() => import('./organize/MergeTool')),
  split: lazy(() => import('./organize/SplitTool')),
  img2pdf: lazy(() => import('./convert/ImagesToPdf')),
  pdf2img: lazy(() => import('./convert/PdfToImages')),
  pdf2word: lazy(() => import('./convert/PdfToWord')),
  word2pdf: lazy(() => import('./convert/DocToPdf')),
  compress: lazy(() => import('./optimize/CompressTool')),
}

export default function PdfHub({ tool }: { tool?: string }) {
  const { t, dir } = useI18n()
  const meta = PDF_TOOLS.find((x) => x.id === tool)
  const Tool = tool ? TOOL_COMPONENTS[tool] : undefined

  if (meta && Tool) {
    const Icon = meta.icon
    return (
      <div className="mx-auto w-full max-w-7xl px-3 py-5 sm:px-5">
        <div className="mb-5 flex items-center gap-3">
          <a href="#/pdf" className="btn-icon btn-ghost" title={t('pdf.allTools')}><ArrowLeft size={18} className={dir === 'rtl' ? 'rotate-180' : ''} /></a>
          <div className={`rounded-xl bg-gradient-to-br ${meta.gradient} p-2 text-white`}><Icon size={20} /></div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold">{t(meta.title)}</h1>
            <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">{t(meta.desc)}</p>
          </div>
        </div>
        <Suspense fallback={<div className="flex h-64 items-center justify-center text-slate-400"><Loader2 className="animate-spin" /></div>}>
          <Tool />
        </Suspense>
      </div>
    )
  }

  const groups = ['scan', 'edit', 'organize', 'convert', 'optimize'] as const
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-bold sm:text-3xl">{t('pdf.hub.title')}</h1>
      <p className="mt-1 text-slate-500 dark:text-slate-400">{t('pdf.hub.sub')}</p>
      {groups.map((g) => (
        <section key={g} className="mt-7">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">{t(`pdf.group.${g}`)}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PDF_TOOLS.filter((x) => x.group === g).map((x) => {
              const Icon = x.icon
              return (
                <a key={x.id} href={`#/pdf/${x.id}`} className="card group flex gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
                  <div className={`h-fit rounded-2xl bg-gradient-to-br ${x.gradient} p-3 text-white shadow-sm transition group-hover:scale-105`}><Icon size={22} /></div>
                  <div className="min-w-0">
                    <h3 className="font-semibold">{t(x.title)}</h3>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(x.desc)}</p>
                  </div>
                </a>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
