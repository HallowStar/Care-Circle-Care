import { deepStrictEqual, equal, match } from 'node:assert/strict'
import { extractPhoto } from './extract.ts'

const fixture = {
  doc_type: 'medication_label',
  medications: [{
    name: 'Sample medication',
    dose: null,
    frequency_per_day: 1,
    times: [],
    instructions: null,
  }],
  appointments: [],
  summary_en: 'The label is unclear.',
  summary_translated: '标签上的说明不清楚。',
  confidence: 'low',
}

function providerResponse(text: string) {
  return Response.json({
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
  })
}

async function extractWithResponses(responses: Response[]) {
  const originalFetch = globalThis.fetch
  let attempts = 0
  globalThis.fetch = (_input, options) => {
    const body = JSON.parse(String(options?.body))
    equal(body.store, false)
    equal(body.text.format.strict, true)
    match(body.instructions, /Mandarin Chinese/)
    return Promise.resolve(responses[attempts++])
  }
  try {
    const result = await extractPhoto('data:image/png;base64,c3ludGhldGlj', 'zh', 'test-key')
    return { result, attempts }
  } finally {
    globalThis.fetch = originalFetch
  }
}

Deno.test('retries malformed provider envelopes and preserves missing fields', async () => {
  for (const malformed of [new Response('{'), Response.json({ status: 'completed', output: [null] })]) {
    const { result, attempts } = await extractWithResponses([malformed, providerResponse(JSON.stringify(fixture))])
    equal(attempts, 2)
    deepStrictEqual(result, fixture)
  }
})

Deno.test('falls back to manual entry after two invalid extractions', async () => {
  const invalid = { ...fixture, unexpected: 'field' }
  const { result, attempts } = await extractWithResponses([
    providerResponse(JSON.stringify(invalid)),
    providerResponse('{'),
  ])
  equal(attempts, 2)
  equal(result, null)
})
