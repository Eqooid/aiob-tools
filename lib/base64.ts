export type Base64Variant = 'base64' | 'base64url'

// Both callers supply unpadded data. Whitespace and padding policies belong to the caller.
export function isCanonicalBase64(data: string, variant: Base64Variant) {
  const alphabet = variant === 'base64url' ? /^[A-Za-z0-9_-]+$/ : /^[A-Za-z0-9+/]+$/
  if (!alphabet.test(data)) return false
  // Unused low bits in the final digit must be zero.
  switch (data.length % 4) {
    case 2: return /[AQgw]$/.test(data)
    case 3: return /[AEIMQUYcgkosw048]$/.test(data)
    default: return data.length % 4 === 0
  }
}

export function decodeBase64Text(data: string) {
  const binary = atob(data.replaceAll('-', '+').replaceAll('_', '/'))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  // Keep an explicit leading U+FEFF in the decoded text.
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
}
