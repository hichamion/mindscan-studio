/**
 * Serverless sharing: the whole map is compressed (deflate) and stored in the
 * link itself, after the “#”. The part after “#” is never sent to any server,
 * so the shared map stays private between you and whoever has the link.
 */
import type { MindElixirData } from 'mind-elixir'
import { cleanData } from './model'
import { isMapTheme, type MapThemeId } from './theme'

export interface SharePayload { data: MindElixirData; theme?: MapThemeId }

const toB64Url = (bytes: Uint8Array) => {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const fromB64Url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const body = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(body).arrayBuffer())
}

export async function encodeShare(p: SharePayload): Promise<string> {
  const json = JSON.stringify({ v: 1, t: p.theme, d: cleanData(p.data) })
  return toB64Url(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')))
}

export async function decodeShare(code: string): Promise<SharePayload> {
  const json = new TextDecoder().decode(await pipe(fromB64Url(code), new DecompressionStream('deflate-raw')))
  const o = JSON.parse(json)
  if (!o?.d?.nodeData?.topic) throw new Error('invalid share link')
  return { data: cleanData(o.d), theme: isMapTheme(o.t) ? o.t : undefined }
}

export function shareUrl(code: string) {
  return `${location.origin}${location.pathname}#/view/${code}`
}
