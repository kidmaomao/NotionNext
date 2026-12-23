import { createHmac, timingSafeEqual } from 'node:crypto'

export const pageEvents = new Set([
  'page.created',
  'page.properties_updated',
  'page.content_updated',
  'page.deleted',
  'page.undeleted',
  'page.moved'
])

export function validNotionSignature(raw, signature, secret) {
  if (
    !secret ||
    typeof signature !== 'string' ||
    !/^sha256=[a-f0-9]{64}$/.test(signature)
  )
    return false
  const expected = createHmac('sha256', secret).update(raw).digest()
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))
}

export function notionId(value) {
  return typeof value === 'string' &&
    /^(?:[a-f\d]{32}|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/i.test(value)
    ? value.toLowerCase().replace(/-/g, '')
    : null
}

export async function readNotionBody(req) {
  const chunks = []
  let length = 0
  for await (const part of req) {
    const chunk = Buffer.from(part)
    length += chunk.length
    if (length > 256 * 1024) throw new Error('Payload too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
