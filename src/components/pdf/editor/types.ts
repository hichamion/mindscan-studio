export type Tool = 'select' | 'text' | 'pen' | 'highlight' | 'rect' | 'arrow' | 'redact' | 'image'

interface Base { id: string; page: number }
export interface PathAnn extends Base { type: 'path'; points: { x: number; y: number }[]; color: string; width: number; opacity: number }
export interface RectAnn extends Base { type: 'rect'; x: number; y: number; w: number; h: number; color: string; width: number }
export interface RedactAnn extends Base { type: 'redact'; x: number; y: number; w: number; h: number }
export interface ArrowAnn extends Base { type: 'arrow'; x1: number; y1: number; x2: number; y2: number; color: string; width: number }
export interface TextAnn extends Base { type: 'text'; x: number; y: number; w: number; h: number; text: string; size: number; color: string; bold: boolean }
export interface ImageAnn extends Base { type: 'image'; x: number; y: number; w: number; h: number; src: string }
export type Ann = PathAnn | RectAnn | RedactAnn | ArrowAnn | TextAnn | ImageAnn

export const TEXT_FONT = "Cairo, Tajawal, Inter, 'Segoe UI', Arial, sans-serif"
export const LINE_HEIGHT = 1.35
const AR = /[֐-ࣿיִ-﷿ﹰ-﻿]/
const LATIN = /[A-Za-z]/
export function isRtlLine(s: string) {
  for (const ch of s) { if (AR.test(ch)) return true; if (LATIN.test(ch)) return false }
  return false
}

let measureCtx: CanvasRenderingContext2D | null = null
export function measureText(text: string, size: number, bold: boolean) {
  measureCtx ??= document.createElement('canvas').getContext('2d')!
  measureCtx.font = `${bold ? '700' : '400'} ${size}px ${TEXT_FONT}`
  const lines = text.split('\n')
  const w = Math.max(size * 0.6, ...lines.map((l) => measureCtx!.measureText(l || ' ').width))
  return { w: Math.ceil(w + 2), h: Math.ceil(lines.length * size * LINE_HEIGHT) }
}

/** Rasterizes a text annotation (the browser handles Arabic shaping & bidi). */
export function rasterizeText(a: TextAnn, scale = 4): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(a.w * scale))
  c.height = Math.max(1, Math.ceil(a.h * scale))
  const ctx = c.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.font = `${a.bold ? '700' : '400'} ${a.size}px ${TEXT_FONT}`
  ctx.fillStyle = a.color
  ctx.textBaseline = 'middle'
  a.text.split('\n').forEach((line, i) => {
    const rtl = isRtlLine(line)
    ctx.direction = rtl ? 'rtl' : 'ltr'
    ctx.textAlign = rtl ? 'right' : 'left'
    ctx.fillText(line, rtl ? a.w - 1 : 1, (i + 0.5) * a.size * LINE_HEIGHT)
  })
  return c
}

export function annBounds(a: Ann): { x: number; y: number; w: number; h: number } {
  switch (a.type) {
    case 'path': {
      const xs = a.points.map((p) => p.x), ys = a.points.map((p) => p.y)
      const x = Math.min(...xs), y = Math.min(...ys)
      return { x: x - a.width / 2, y: y - a.width / 2, w: Math.max(...xs) - x + a.width, h: Math.max(...ys) - y + a.width }
    }
    case 'arrow': {
      const x = Math.min(a.x1, a.x2), y = Math.min(a.y1, a.y2)
      return { x: x - 6, y: y - 6, w: Math.abs(a.x2 - a.x1) + 12, h: Math.abs(a.y2 - a.y1) + 12 }
    }
    default:
      return { x: a.x, y: a.y, w: a.w, h: a.h }
  }
}

export function moveAnn(a: Ann, dx: number, dy: number): Ann {
  switch (a.type) {
    case 'path': return { ...a, points: a.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
    case 'arrow': return { ...a, x1: a.x1 + dx, y1: a.y1 + dy, x2: a.x2 + dx, y2: a.y2 + dy }
    default: return { ...a, x: a.x + dx, y: a.y + dy }
  }
}

export function arrowHead(x1: number, y1: number, x2: number, y2: number, width: number) {
  const ang = Math.atan2(y2 - y1, x2 - x1)
  const len = Math.max(10, width * 4)
  const a1 = ang + Math.PI * 0.85, a2 = ang - Math.PI * 0.85
  return [{ x: x2 + Math.cos(a1) * len, y: y2 + Math.sin(a1) * len }, { x: x2, y: y2 }, { x: x2 + Math.cos(a2) * len, y: y2 + Math.sin(a2) * len }]
}
