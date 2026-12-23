import { convertFileCdnUrl } from './convertFileCdnUrl'

export const SIGNED_URL_BUFFER_MS = 10 * 60 * 1000

export function signedExpiry(url) {
  if (typeof url !== 'string' || !url.includes('expirationTimestamp='))
    return Infinity
  try {
    const value = new URL(url).searchParams.get('expirationTimestamp')
    return value && Number.isFinite(Number(value)) ? Number(value) : Infinity
  } catch {
    return Infinity
  }
}

// Image blocks using mapImgUrl resolve file.notion.com back to attachment:.
// Files, media players and direct links can still consume the signed URL.
export function earliestExpiry(recordMap) {
  let earliest = Infinity
  const inspect = (url, block) => {
    const expiry = signedExpiry(url)
    if (expiry >= earliest) return
    if (block?.type === 'image' && convertFileCdnUrl(url)) return
    earliest = expiry
  }
  for (const [id, url] of Object.entries(recordMap?.signed_urls || {})) {
    const block = recordMap.block?.[id]?.value
    inspect(url, block?.value || block)
  }
  for (const entry of Object.values(recordMap?.block || {})) {
    const block = entry?.value?.value || entry?.value
    if (!block) continue
    inspect(block.format?.page_cover)
    inspect(block.properties?.source?.[0]?.[0], block)
    inspect(block.file?.url, block)
  }
  return earliest
}
