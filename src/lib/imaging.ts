/** Pure canvas image processing used by the document scanner. */
export type Pt = { x: number; y: number }
export type Quad = [Pt, Pt, Pt, Pt] // TL, TR, BR, BL (normalized 0..1)
export type ScanFilter = 'original' | 'magic' | 'bw' | 'gray'

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

/** Draws an image into a canvas whose longest side is at most `max`. */
export function imageToCanvas(img: CanvasImageSource & { width: number; height: number }, max = 3000) {
  const w = (img as HTMLImageElement).naturalWidth || img.width
  const h = (img as HTMLImageElement).naturalHeight || img.height
  const k = Math.min(1, max / Math.max(w, h))
  const c = makeCanvas(w * k, h * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c
}

export const FULL_QUAD: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]

// ---------- homography ----------
function solve(A: number[][], b: number[]): number[] {
  const n = b.length
  const M = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    ;[M[c], M[p]] = [M[p], M[c]]
    const d = M[c][c] || 1e-12
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / d
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  return M.map((r, i) => r[n] / (r[i] || 1e-12))
}

/** Homography mapping `from` points to `to` points. */
function homography(from: Pt[], to: Pt[]): number[] {
  const A: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i]
    const { x: u, y: v } = to[i]
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u)
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v)
  }
  return [...solve(A, b), 1]
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** Output size that preserves the document's real proportions. */
export function quadOutputSize(q: Quad, srcW: number, srcH: number, maxSide = 2400) {
  const p = q.map((pt) => ({ x: pt.x * srcW, y: pt.y * srcH }))
  let w = Math.max(dist(p[0], p[1]), dist(p[3], p[2]))
  let h = Math.max(dist(p[0], p[3]), dist(p[1], p[2]))
  const k = Math.min(1, maxSide / Math.max(w, h))
  w *= k; h *= k
  return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) }
}

/** Perspective-correct the quad region of `src` into a w×h canvas (bilinear sampling). */
export function warpPerspective(src: HTMLCanvasElement, q: Quad, w: number, h: number): HTMLCanvasElement {
  const sw = src.width
  const sh = src.height
  const srcPts = q.map((p) => ({ x: p.x * (sw - 1), y: p.y * (sh - 1) }))
  const dstPts = [{ x: 0, y: 0 }, { x: w - 1, y: 0 }, { x: w - 1, y: h - 1 }, { x: 0, y: h - 1 }]
  const H = homography(dstPts, srcPts)
  const sd = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, sw, sh).data
  const out = makeCanvas(w, h)
  const octx = out.getContext('2d')!
  const od = octx.createImageData(w, h)
  const o = od.data
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const z = H[6] * x + H[7] * y + H[8]
      const sx = (H[0] * x + H[1] * y + H[2]) / z
      const sy = (H[3] * x + H[4] * y + H[5]) / z
      const oi = (y * w + x) * 4
      if (sx < 0 || sy < 0 || sx > sw - 1 || sy > sh - 1) { o[oi] = o[oi + 1] = o[oi + 2] = 255; o[oi + 3] = 255; continue }
      const x0 = Math.floor(sx), y0 = Math.floor(sy)
      const x1 = Math.min(x0 + 1, sw - 1), y1 = Math.min(y0 + 1, sh - 1)
      const fx = sx - x0, fy = sy - y0
      const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4
      for (let c = 0; c < 3; c++) {
        const top = sd[i00 + c] * (1 - fx) + sd[i10 + c] * fx
        const bot = sd[i01 + c] * (1 - fx) + sd[i11 + c] * fx
        o[oi + c] = top * (1 - fy) + bot * fy
      }
      o[oi + 3] = 255
    }
  }
  octx.putImageData(od, 0, 0)
  return out
}

export function rotateCanvas(src: HTMLCanvasElement, deg: number): HTMLCanvasElement {
  const r = ((deg % 360) + 360) % 360
  if (!r) return src
  const swap = r === 90 || r === 270
  const out = makeCanvas(swap ? src.height : src.width, swap ? src.width : src.height)
  const ctx = out.getContext('2d')!
  ctx.translate(out.width / 2, out.height / 2)
  ctx.rotate((r * Math.PI) / 180)
  ctx.drawImage(src, -src.width / 2, -src.height / 2)
  return out
}

// ---------- filters ----------
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b

/** Box-blurred luminance via integral image (fast, any radius). */
function integral(gray: Float32Array, w: number, h: number) {
  const I = new Float64Array((w + 1) * (h + 1))
  for (let y = 1; y <= h; y++) {
    let row = 0
    for (let x = 1; x <= w; x++) {
      row += gray[(y - 1) * w + (x - 1)]
      I[y * (w + 1) + x] = I[(y - 1) * (w + 1) + x] + row
    }
  }
  return I
}
function boxMean(I: Float64Array, w: number, h: number, x: number, y: number, r: number) {
  const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(w, x + r + 1), y1 = Math.min(h, y + r + 1)
  const W = w + 1
  const s = I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]
  return s / ((x1 - x0) * (y1 - y0))
}

export interface Adjust { filter: ScanFilter; brightness: number; contrast: number } // brightness -100..100, contrast -100..100

export function applyFilter(src: HTMLCanvasElement, adj: Adjust): HTMLCanvasElement {
  const w = src.width, h = src.height
  const out = makeCanvas(w, h)
  const ctx = out.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(src, 0, 0)
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const n = w * h

  if (adj.filter === 'gray' || adj.filter === 'bw' || adj.filter === 'magic') {
    const gray = new Float32Array(n)
    for (let i = 0; i < n; i++) gray[i] = lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])

    if (adj.filter === 'gray') {
      for (let i = 0; i < n; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = gray[i]
    } else {
      const I = integral(gray, w, h)
      const r = Math.max(8, Math.round(Math.max(w, h) / 24))
      if (adj.filter === 'bw') {
        // Bradley adaptive threshold -> crisp black text on white paper
        const C = 0.13
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x
          const v = gray[i] < boxMean(I, w, h, x, y, r) * (1 - C) ? 0 : 255
          d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v
        }
      } else {
        // "Magic color": divide by estimated paper illumination, then boost contrast & saturation
        const R = Math.max(12, Math.round(Math.max(w, h) / 12))
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x
          const bg = Math.max(boxMean(I, w, h, x, y, R), 1)
          const k = Math.min(3, 235 / bg)
          let rr = d[i * 4] * k, gg = d[i * 4 + 1] * k, bb = d[i * 4 + 2] * k
          const l = lum(rr, gg, bb)
          const sat = 1.35
          rr = l + (rr - l) * sat; gg = l + (gg - l) * sat; bb = l + (bb - l) * sat
          const c = 1.25
          d[i * 4] = (rr - 128) * c + 128; d[i * 4 + 1] = (gg - 128) * c + 128; d[i * 4 + 2] = (bb - 128) * c + 128
        }
      }
    }
  }

  if (adj.brightness || adj.contrast) {
    const b = adj.brightness * 1.28
    const c = (259 * (adj.contrast * 1.28 + 255)) / (255 * (259 - adj.contrast * 1.28))
    for (let i = 0; i < n * 4; i += 4) {
      d[i] = c * (d[i] - 128) + 128 + b
      d[i + 1] = c * (d[i + 1] - 128) + 128 + b
      d[i + 2] = c * (d[i + 2] - 128) + 128 + b
    }
  }
  ctx.putImageData(img, 0, 0)
  return out
}

// ---------- automatic document detection ----------
/**
 * Lightweight edge-free detector: Otsu-threshold a blurred, downscaled image,
 * keep the largest bright connected region (paper is usually lighter than the
 * background) and take its extreme points as corners.
 */
export function detectDocument(src: HTMLCanvasElement): Quad | null {
  const S = 320
  const k = S / Math.max(src.width, src.height)
  const w = Math.max(8, Math.round(src.width * k)), h = Math.max(8, Math.round(src.height * k))
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.filter = 'blur(2px)'
  ctx.drawImage(src, 0, 0, w, h)
  const d = ctx.getImageData(0, 0, w, h).data
  const n = w * h
  const g = new Uint8Array(n)
  const hist = new Array(256).fill(0)
  for (let i = 0; i < n; i++) { g[i] = lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); hist[g[i]]++ }
  // Otsu
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0, wB = 0, best = 0, thr = 128
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue
    const wF = n - wB; if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB, mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) { best = between; thr = t }
  }
  // largest connected bright component (4-neighbour flood fill)
  const label = new Int32Array(n).fill(-1)
  let bestId = -1, bestSize = 0
  const stack: number[] = []
  let id = 0
  for (let s = 0; s < n; s++) {
    if (g[s] <= thr || label[s] !== -1) continue
    let size = 0
    stack.push(s); label[s] = id
    while (stack.length) {
      const p = stack.pop()!
      size++
      const x = p % w, y = (p / w) | 0
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]
      for (const q of nb) if (q >= 0 && label[q] === -1 && g[q] > thr) { label[q] = id; stack.push(q) }
    }
    if (size > bestSize) { bestSize = size; bestId = id }
    id++
  }
  if (bestId < 0 || bestSize < n * 0.12 || bestSize > n * 0.97) return null
  let tl = { v: Infinity, x: 0, y: 0 }, br = { v: -Infinity, x: 0, y: 0 }, tr = { v: -Infinity, x: 0, y: 0 }, bl = { v: Infinity, x: 0, y: 0 }
  for (let p = 0; p < n; p++) {
    if (label[p] !== bestId) continue
    const x = p % w, y = (p / w) | 0
    if (x + y < tl.v) tl = { v: x + y, x, y }
    if (x + y > br.v) br = { v: x + y, x, y }
    if (x - y > tr.v) tr = { v: x - y, x, y }
    if (x - y < bl.v) bl = { v: x - y, x, y }
  }
  const N = (p: { x: number; y: number }): Pt => ({ x: Math.min(1, Math.max(0, p.x / (w - 1))), y: Math.min(1, Math.max(0, p.y / (h - 1))) })
  const raw: Quad = [N(tl), N(tr), N(br), N(bl)]
  // pull corners slightly inwards so the paper's edge/shadow is not included
  const cx = raw.reduce((s, p) => s + p.x, 0) / 4, cy = raw.reduce((s, p) => s + p.y, 0) / 4
  const q = raw.map((p) => ({ x: p.x + (cx - p.x) * 0.025, y: p.y + (cy - p.y) * 0.025 })) as Quad
  // reject degenerate shapes
  const area = Math.abs((q[0].x * q[1].y - q[1].x * q[0].y) + (q[1].x * q[2].y - q[2].x * q[1].y) + (q[2].x * q[3].y - q[3].x * q[2].y) + (q[3].x * q[0].y - q[0].x * q[3].y)) / 2
  return area > 0.1 ? q : null
}

/** Full pipeline: crop+warp -> filter -> rotate. */
export function processScan(src: HTMLCanvasElement, q: Quad, adj: Adjust, rotation: number, maxSide = 2400): HTMLCanvasElement {
  const { w, h } = quadOutputSize(q, src.width, src.height, maxSide)
  const warped = warpPerspective(src, q, w, h)
  return rotateCanvas(applyFilter(warped, adj), rotation)
}

/**
 * Prepares a photo or scan for OCR: upscales small images, converts to gray,
 * removes uneven lighting and shadows (divide by local paper brightness) and
 * stretches contrast. Keeps the image unbinarised so Tesseract can still
 * choose its own threshold.
 */
export function enhanceForOcr(src: HTMLCanvasElement): HTMLCanvasElement {
  const long = Math.max(src.width, src.height)
  const k = long < 1800 ? Math.min(2.5, 2200 / long) : long > 4000 ? 4000 / long : 1
  const w = Math.round(src.width * k), h = Math.round(src.height * k)
  const out = makeCanvas(w, h)
  const ctx = out.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, w, h)
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const n = w * h
  const gray = new Float32Array(n)
  for (let i = 0; i < n; i++) gray[i] = lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])
  const I = integral(gray, w, h)
  const R = Math.max(15, Math.round(Math.max(w, h) / 30))
  const norm = new Float32Array(n)
  const hist = new Uint32Array(256)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    const bg = Math.max(boxMean(I, w, h, x, y, R), 1)
    const v = Math.min(255, (gray[i] / bg) * 240)
    norm[i] = v
    hist[v | 0]++
  }
  // contrast stretch between the 1st and 99th percentile
  let lo = 0, hi = 255, acc = 0
  for (let t = 0; t < 256; t++) { acc += hist[t]; if (acc >= n * 0.01) { lo = t; break } }
  acc = 0
  for (let t = 255; t >= 0; t--) { acc += hist[t]; if (acc >= n * 0.01) { hi = t; break } }
  const span = Math.max(20, hi - lo)
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, Math.min(255, ((norm[i] - lo) / span) * 255))
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v
  }
  ctx.putImageData(img, 0, 0)
  return out
}
