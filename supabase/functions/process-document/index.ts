import { encodeBase64 } from '@std/encoding/base64'
import { createClient } from '@supabase/supabase-js'
import { explanationLanguages, extractPhoto, type ExplanationLanguage } from './extract.ts'

const projectUrl = Deno.env.get('SUPABASE_URL')!
const browserKey = Deno.env.get('SUPABASE_ANON_KEY')!
const adminKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const origins = new Set([
  'http://localhost:5173', 'http://127.0.0.1:5173',
  ...(Deno.env.get('APP_ALLOWED_ORIGINS') || '').split(',').map((origin) => origin.trim()).filter(Boolean),
])
const columns = 'id,circle_id,storage_path,status,extracted_json,summary_language'

function mimeType(bytes: Uint8Array) {
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return 'image/png'
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  return null
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin')
  const headers = new Headers({ Vary: 'Origin', 'Cache-Control': 'no-store' })
  function reply(body: unknown, status = 200) {
    return Response.json(body, { status, headers })
  }
  if (origin && !origins.has(origin)) return reply({ error: 'Origin unavailable' }, 403)
  if (origin) headers.set('Access-Control-Allow-Origin', origin)
  headers.set('Access-Control-Allow-Headers', 'authorization, apikey, content-type, x-client-info')
  headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return reply({ error: 'Use POST' }, 405)

  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return reply({ error: 'Sign in required' }, 401)
  const client = createClient(projectUrl, browserKey, { global: { headers: { Authorization: 'Bearer ' + token } } })
  const { data: user, error: authError } = await client.auth.getUser(token)
  if (authError || !user.user) return reply({ error: 'Sign in required' }, 401)

  const body = await request.json().catch(() => null)
  const id = body?.document_id
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return reply({ error: 'Invalid document ID' }, 400)
  }
  const { data: document, error: documentError } = await client.from('documents').select(columns).eq('id', id).maybeSingle()
  if (documentError || !document) return reply({ error: 'Document unavailable' }, 404)
  if (document.status === 'ready') return reply({ extraction: document.extracted_json, language: document.summary_language })
  if (!document.storage_path || document.status === 'confirmed') return reply({ extraction: null })

  const { data: circle } = await client.from('care_circles').select('elder_language').eq('id', document.circle_id).maybeSingle()
  const language = circle?.elder_language as ExplanationLanguage | undefined
  if (!language || !Object.hasOwn(explanationLanguages, language)) return reply({ error: 'Circle unavailable' }, 404)

  const admin = createClient(projectUrl, adminKey)
  const started = new Date().toISOString()
  const cutoff = new Date(Date.now() - 60_000).toISOString()
  const { data: claimed, error: claimError } = await admin.from('documents')
    .update({ status: 'processing', processing_started_at: started })
    .eq('id', id).eq('circle_id', document.circle_id).in('status', ['processing', 'failed'])
    .or('processing_started_at.is.null,processing_started_at.lt.' + cutoff)
    .select('id').maybeSingle()
  if (claimError) return reply({ error: 'Could not start processing' }, 500)
  if (!claimed) return reply({ error: 'Document is already being processed' }, 409)

  let reason = 'extraction_failed'
  let result = null
  try {
    const key = Deno.env.get('OPENAI_API_KEY')
    if (/\.hei[cf]$/.test(document.storage_path)) {
      reason = 'unsupported_format'
    } else if (!key) {
      reason = 'ai_unavailable'
    } else {
      const { data: url } = await client.storage.from('documents').createSignedUrl(document.storage_path, 60)
      if (url) {
        const photo = await fetch(url.signedUrl, { signal: AbortSignal.timeout(8_000) })
        if (photo.ok) {
          const bytes = new Uint8Array(await photo.arrayBuffer())
          const type = mimeType(bytes)
          if (type && bytes.length <= 10_000_000) {
            result = await extractPhoto('data:' + type + ';base64,' + encodeBase64(bytes), language, key)
          } else {
            reason = 'unsupported_format'
          }
        }
      }
    }
  } catch {
    // The response uses a generic fallback without recording document details.
  }

  const { data: saved, error: saveError } = await admin.from('documents').update({
    status: result ? 'ready' : 'failed',
    processing_started_at: null,
    doc_type: result?.doc_type ?? 'other',
    extracted_json: result,
    summary_en: result?.summary_en,
    summary_translated: result?.summary_translated,
    summary_language: result ? language : null,
  }).eq('id', id).eq('circle_id', document.circle_id).eq('status', 'processing').eq('processing_started_at', started)
    .select('id').maybeSingle()
  if (saveError) return reply({ error: 'Could not save review' }, 500)
  if (!saved) return reply({ error: 'Document changed while processing' }, 409)
  return reply(result ? { extraction: result, language } : { extraction: null, reason })
})
