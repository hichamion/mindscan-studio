import type MindElixir from 'mind-elixir'
import { cleanData, toMarkdown } from './model'
import { downloadBlob, safeFileName } from '@/lib/utils'

export type ExportFormat = 'png' | 'svg' | 'pdf' | 'md' | 'json'

/** Render the map content (nodes + lines) at scale 1, without selection, to a capture. */
async function capture(mind: MindElixir, scale: number) {
  const { snapdom } = await import('@zumer/snapdom')
  const map = mind.map
  const prevTransform = map.style.transform
  const prevTransition = map.style.transition
  const selected = [...(mind.currentNodes ?? [])]
  if (selected.length) mind.unselectNodes(selected)
  map.style.transition = 'none'
  map.style.transform = 'none'
  const isDark = document.documentElement.classList.contains('dark')
  try {
    return await snapdom(mind.nodes, { scale, backgroundColor: isDark ? '#0f172a' : '#ffffff', embedFonts: true })
  } finally {
    map.style.transform = prevTransform
    // restore after paint so no animation plays
    requestAnimationFrame(() => { map.style.transition = prevTransition })
    if (selected.length) mind.selectNodes(selected)
  }
}

export async function exportMap(mind: MindElixir, format: ExportFormat) {
  const data = cleanData(mind.getData())
  const name = safeFileName(data.nodeData.topic)
  switch (format) {
    case 'json':
      downloadBlob(JSON.stringify({ app: 'mindscan-studio', type: 'mindmap', version: 1, data }, null, 2), `${name}.json`, 'application/json')
      return
    case 'md':
      downloadBlob(toMarkdown(data), `${name}.md`, 'text/markdown;charset=utf-8')
      return
    case 'svg': {
      const snap = await capture(mind, 1)
      downloadBlob(await snap.toBlob({ format: 'svg' }), `${name}.svg`)
      return
    }
    case 'png': {
      const snap = await capture(mind, 2)
      downloadBlob(await snap.toBlob({ format: 'png' }), `${name}.png`)
      return
    }
    case 'pdf': {
      const snap = await capture(mind, 2)
      const png = await snap.toBlob({ format: 'png' })
      const { PDFDocument } = await import('pdf-lib')
      const pdf = await PDFDocument.create()
      pdf.setTitle(data.nodeData.topic)
      pdf.setCreator('MindScan Studio')
      const img = await pdf.embedPng(await png.arrayBuffer())
      // 2x capture -> 0.5pt per px keeps true size; clamp to PDF's 14400pt limit
      let w = img.width / 2
      let h = img.height / 2
      const k = Math.min(1, 14400 / Math.max(w, h))
      w *= k; h *= k
      const margin = 24
      const page = pdf.addPage([w + margin * 2, h + margin * 2])
      page.drawImage(img, { x: margin, y: margin, width: w, height: h })
      downloadBlob(await pdf.save(), `${name}.pdf`, 'application/pdf')
      return
    }
  }
}
