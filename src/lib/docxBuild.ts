import { isRtlLine } from '@/components/pdf/editor/types'

/** Builds a .docx from plain text pages. Arabic paragraphs are marked right-to-left. */
export async function textToDocx(pages: string[], title: string): Promise<Blob> {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = await import('docx')
  const children: InstanceType<typeof Paragraph>[] = []
  pages.forEach((text, pi) => {
    const paras = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    if (!paras.length) paras.push('')
    paras.forEach((para, i) => {
      const lines = para.split('\n')
      const rtl = isRtlLine(para)
      children.push(new Paragraph({
        pageBreakBefore: pi > 0 && i === 0,
        bidirectional: rtl,
        alignment: rtl ? AlignmentType.START : undefined,
        spacing: { after: 160, line: 300 },
        children: lines.map((line, li) => new TextRun({
          text: line,
          break: li > 0 ? 1 : undefined,
          rightToLeft: isRtlLine(line) || undefined,
          font: { ascii: 'Calibri', hAnsi: 'Calibri', cs: 'Arial' },
          size: 24,
          sizeComplexScript: 26,
          language: isRtlLine(line) ? { bidirectional: 'ar-SA' } : undefined,
        })),
      }))
    })
  })
  const doc = new Document({
    creator: 'MindScan Studio',
    title,
    sections: [{ properties: {}, children: children.length ? children : [new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(title)] })] }],
  })
  return Packer.toBlob(doc)
}
