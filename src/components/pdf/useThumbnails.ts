import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { renderPageNo } from '@/services/pdf'

export interface ThumbReq { id: string; doc: PDFDocumentProxy; page: number }

/** Renders thumbnails one at a time, keyed by "id:page" (page is 0-based). */
export function useThumbnails(wanted: ThumbReq[], width = 200) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const busy = useRef(false)
  const done = useRef(new Set<string>())
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (busy.current) return
    const next = wanted.find((w) => !done.current.has(`${w.id}:${w.page}`))
    if (!next) return
    busy.current = true
    const key = `${next.id}:${next.page}`
    done.current.add(key)
    renderPageNo(next.doc, next.page + 1, { maxWidth: width * Math.min(2, window.devicePixelRatio || 1) })
      .then((c) => setThumbs((t) => ({ ...t, [key]: c.toDataURL('image/jpeg', 0.75) })))
      .catch(() => setThumbs((t) => ({ ...t, [key]: '' })))
      .finally(() => { busy.current = false; setTick((x) => x + 1) })
  }, [wanted, width, tick])

  return thumbs
}
