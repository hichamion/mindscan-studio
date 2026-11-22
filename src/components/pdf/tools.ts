import { Combine, FileArchive, FileImage, FileType2, Images, PenLine, ScanLine, Scissors, LayoutGrid, FileInput, type LucideIcon } from 'lucide-react'
import type { DictKey } from '@/i18n/en'

export interface PdfToolMeta {
  id: string
  icon: LucideIcon
  title: DictKey
  desc: DictKey
  gradient: string
  group: 'scan' | 'edit' | 'organize' | 'convert' | 'optimize'
}

export const PDF_TOOLS: PdfToolMeta[] = [
  { id: 'scan', icon: ScanLine, title: 'tool.scan.title', desc: 'tool.scan.desc', gradient: 'from-brand-400 to-teal-600', group: 'scan' },
  { id: 'edit', icon: PenLine, title: 'tool.edit.title', desc: 'tool.edit.desc', gradient: 'from-violet-400 to-fuchsia-600', group: 'edit' },
  { id: 'organize', icon: LayoutGrid, title: 'tool.organize.title', desc: 'tool.organize.desc', gradient: 'from-amber-400 to-orange-600', group: 'organize' },
  { id: 'merge', icon: Combine, title: 'tool.merge.title', desc: 'tool.merge.desc', gradient: 'from-orange-400 to-rose-500', group: 'organize' },
  { id: 'split', icon: Scissors, title: 'tool.split.title', desc: 'tool.split.desc', gradient: 'from-rose-400 to-pink-600', group: 'organize' },
  { id: 'img2pdf', icon: Images, title: 'tool.img2pdf.title', desc: 'tool.img2pdf.desc', gradient: 'from-sky-400 to-blue-600', group: 'convert' },
  { id: 'pdf2img', icon: FileImage, title: 'tool.pdf2img.title', desc: 'tool.pdf2img.desc', gradient: 'from-cyan-400 to-sky-600', group: 'convert' },
  { id: 'pdf2word', icon: FileType2, title: 'tool.pdf2word.title', desc: 'tool.pdf2word.desc', gradient: 'from-blue-400 to-indigo-600', group: 'convert' },
  { id: 'word2pdf', icon: FileInput, title: 'tool.word2pdf.title', desc: 'tool.word2pdf.desc', gradient: 'from-indigo-400 to-violet-600', group: 'convert' },
  { id: 'compress', icon: FileArchive, title: 'tool.compress.title', desc: 'tool.compress.desc', gradient: 'from-emerald-400 to-green-600', group: 'optimize' },
]
