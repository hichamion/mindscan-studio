export interface NamedBlob { name: string; blob: Blob }

export async function zipFiles(files: NamedBlob[], name: string): Promise<NamedBlob> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  for (const f of files) zip.file(f.name, f.blob)
  return { name: `${name}.zip`, blob: await zip.generateAsync({ type: 'blob', compression: 'STORE' }) }
}
