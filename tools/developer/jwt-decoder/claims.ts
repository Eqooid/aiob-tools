const labels = {
  iss: 'Issuer',
  sub: 'Subject',
  aud: 'Audience',
  exp: 'Expiration',
  nbf: 'Not Before',
  iat: 'Issued At',
  jti: 'JWT ID',
} as const

type Claim = keyof typeof labels
export type ClaimRow = {
  key: Claim
  label: string
  text: string
  warning?: boolean
  local?: string
  utc?: string
}

export function inspectClaims(payload: Record<string, unknown>, nowSeconds: number): ClaimRow[] {
  const rows: ClaimRow[] = []
  for (const key of Object.keys(labels) as Claim[]) {
    const label = labels[key]
    if (!Object.hasOwn(payload, key)) {
      if (key === 'exp') rows.push({ key, label, text: 'No expiration claim' })
      continue
    }

    const value = payload[key]
    const invalid = { key, label, text: 'Invalid ' + label.toLowerCase() + ' claim', warning: true }
    if (key === 'exp' || key === 'nbf' || key === 'iat') {
      if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 8.64e12) {
        rows.push(invalid)
        continue
      }
      const date = new Date(value * 1000)
      const future = value > nowSeconds
      const text = key === 'exp' ? (future ? 'Not expired' : 'Expired')
        : key === 'nbf' ? (future ? 'Not yet active' : 'Not-before time reached')
        : future ? 'Issued in the future' : 'Issued'
      rows.push({
        key, label, text,
        warning: key === 'exp' ? !future : future,
        local: date.toLocaleString(undefined, {
          year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
          second: '2-digit', fractionalSecondDigits: 3, timeZoneName: 'short',
        }),
        utc: date.toISOString(),
      })
    } else if (typeof value === 'string') {
      rows.push({ key, label, text: value || 'Empty string' })
    } else if (key === 'aud' && Array.isArray(value) && value.every(item => typeof item === 'string')) {
      rows.push({ key, label, text: value.length ? value.join('\n') : 'Empty list' })
    } else {
      rows.push(invalid)
    }
  }
  return rows
}
