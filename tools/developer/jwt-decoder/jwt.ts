import { decodeBase64Text, isCanonicalBase64 } from '../../../lib/base64'
import { inspectJsonObject } from '../../../lib/json'
import { inspectClaims, type ClaimRow } from './claims'

export type DecodedJwt = {
  header: string
  payload: string
  signature: string
  unsecured: boolean
  claims: ClaimRow[]
  evaluatedAt: string
}

type Failure = { ok: false; error: string }
const fail = (error: string): Failure => ({ ok: false, error })

function decodeObject(segment: string, part: 'header' | 'payload') {
  if (!isCanonicalBase64(segment, 'base64url')) return fail('Invalid Base64URL encoding in the ' + part + '.')
  let text: string
  try {
    text = decodeBase64Text(segment)
  } catch {
    return fail('The ' + part + ' contains invalid UTF-8.')
  }
  const object = inspectJsonObject(text)
  if (!object.ok) return fail((part === 'header' ? 'Header' : 'Payload') + ' — ' + object.error)
  return object
}

export function decodeJwt(input: string, now = Date.now()): Failure | { ok: true; decoded: DecodedJwt } {
  if (input.length > 4 * 1024 * 1024) return fail('Token too large. Use up to 4 MiB of compact text.')
  const compact = input.trim().replace(/^Bearer(?:\s+|$)/i, '')
  if (!compact) return fail('Enter a JWT to continue.')
  if (/\s/.test(compact)) return fail('Enter one token without internal whitespace.')
  const parts = compact.split('.', 6)
  if (parts.length === 5) return fail('Encrypted tokens are not supported.')
  if (parts.length !== 3) return fail('Expected three JWT segments.')
  const [protectedHeader, body, signature = ''] = parts
  if (!protectedHeader) return fail('Missing protected header.')
  const header = decodeObject(protectedHeader, 'header')
  if (!header.ok) return header
  const { alg, cty, b64, crit, enc } = header.value
  if (enc !== undefined) return fail('Encrypted tokens are not supported.')
  if (typeof cty === 'string' && /^(application\/)?jwt$/i.test(cty)) {
    return fail('Nested tokens are not supported.')
  }
  if (b64 !== undefined && b64 !== true) return fail('Unencoded payloads are not supported.')
  if (crit !== undefined) return fail('Critical header extensions are not supported.')
  if (!body) return fail('Missing payload. Detached payloads are not supported.')
  if (typeof alg !== 'string' || !alg.trim()) return fail('Expected an algorithm in the header.')
  const unsecured = alg === 'none'
  if (unsecured && signature) return fail('The none algorithm requires an empty signature.')
  if (!unsecured && !signature) return fail('The declared algorithm requires a signature segment.')
  if (signature && !isCanonicalBase64(signature, 'base64url')) {
    return fail('Invalid Base64URL encoding in the signature.')
  }
  const payload = decodeObject(body, 'payload')
  if (!payload.ok) return payload

  return {
    ok: true,
    decoded: {
      header: header.output,
      payload: payload.output,
      signature,
      unsecured,
      claims: inspectClaims(payload.value, now / 1000),
      evaluatedAt: new Date(now).toISOString(),
    },
  }
}
