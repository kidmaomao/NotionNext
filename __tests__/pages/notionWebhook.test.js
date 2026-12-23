/** @jest-environment node */
import { createHmac } from 'node:crypto'
import { Readable } from 'node:stream'
import {
  validNotionSignature,
  readNotionBody,
  notionId
} from '@/lib/server/notionWebhook'

const id = '12345678-1234-4321-8111-123456789abc'
const raw = Buffer.from(
  JSON.stringify({
    id,
    type: 'page.content_updated',
    entity: { type: 'page', id }
  })
)
const signature =
  'sha256=' + createHmac('sha256', 'fixture').update(raw).digest('hex')
it('authenticates the exact bytes sent by Notion', async () => {
  const actual = await readNotionBody(
    Readable.from([raw.subarray(0, 8), raw.subarray(8)])
  )
  expect(validNotionSignature(actual, signature, 'fixture')).toBe(true)
  expect(
    validNotionSignature(
      Buffer.concat([raw, Buffer.from(' ')]),
      signature,
      'fixture'
    )
  ).toBe(false)
  for (const value of [undefined, '', signature.slice(1), 'sha256=123']) {
    expect(validNotionSignature(raw, value, 'fixture')).toBe(false)
  }
  expect(validNotionSignature(raw, signature, 'other')).toBe(false)
  expect(validNotionSignature(raw, signature, undefined)).toBe(false)
})
it('accepts compact and dashed ids and bounds incoming event data', async () => {
  expect(notionId(id)).toBe(id.replace(/-/g, ''))
  expect(notionId(id.replace(/-/g, ''))).toBe(notionId(id))
  expect(notionId('../foo')).toBeNull()
  await expect(
    readNotionBody(Readable.from([Buffer.alloc(256 * 1024 + 1)]))
  ).rejects.toThrow('too large')
})
