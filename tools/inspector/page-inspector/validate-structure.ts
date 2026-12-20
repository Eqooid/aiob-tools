import type { Structure } from './types'

function shape<K extends string>(value: unknown, ...keys: K[]): value is Record<K, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 50000
}

function counts<K extends string>(value: unknown, ...keys: K[]): value is Record<K, number> {
  return shape(value, ...keys) && keys.every(key => count(value[key]))
}

function validHeadings(value: unknown, limits: Structure['limits']): value is Structure['headings'] {
  if (!shape(value, 'total', 'counts', 'outline', 'observations')) return false
  const { total, counts: levels, outline, observations } = value
  if (!count(total) || !counts(levels, 'h1', 'h2', 'h3', 'h4', 'h5', 'h6') ||
      Object.values(levels).reduce((sum, n) => sum + n, 0) !== total ||
      !counts(observations, 'empty', 'skippedLevels') || observations.empty > total ||
      observations.skippedLevels > Math.max(0, total - 1) ||
      !Array.isArray(outline) || outline.length > Math.min(total, 200) ||
      limits.outlineTruncated !== (outline.length < total)) return false

  const remaining = { ...levels }
  let skipped = 0
  let previous = 0
  let empty = 0
  let truncated = false
  for (const item of outline) {
    if (!shape(item, 'level', 'text', 'truncated') || !count(item.level) || item.level < 1 || item.level > 6 ||
        typeof item.text !== 'string' || item.text.length > 256 || typeof item.truncated !== 'boolean') return false
    const key = ('h' + item.level) as keyof typeof levels
    if (--remaining[key] < 0) return false
    if (previous && item.level > previous + 1) skipped++
    previous = item.level
    if (!item.text && !item.truncated) empty++
    if (item.truncated) truncated = true
  }
  const unseen = total - outline.length
  return empty <= observations.empty && observations.empty <= empty + unseen &&
    skipped <= observations.skippedLevels && observations.skippedLevels <= skipped + unseen &&
    (!truncated || limits.headingTextTruncated) && (unseen > 0 || truncated === limits.headingTextTruncated)
}

function validLimits(value: unknown): value is Structure['limits'] {
  return shape(value, 'traversalIncomplete', 'outlineTruncated', 'headingTextTruncated', 'emptyCountIncomplete', 'uniqueDestinationsIncomplete') &&
    Object.values(value).every(flag => typeof flag === 'boolean') &&
    (!value.traversalIncomplete || (value.uniqueDestinationsIncomplete === true && value.emptyCountIncomplete === true)) &&
    (!value.emptyCountIncomplete || value.traversalIncomplete === true || value.headingTextTruncated === true)
}

export function validStructure(value: unknown): value is Structure {
  if (!shape(value, 'headings', 'links', 'images', 'forms', 'iframes', 'limits')) return false
  const { headings, links, images, forms, iframes, limits } = value
  if (!validLimits(limits) || !validHeadings(headings, limits)) return false

  if (!counts(links, 'total', 'internal', 'external', 'fragment', 'email', 'telephone', 'other',
    'uniqueDestinations', 'newTab', 'nofollow')) return false
  const http = links.internal + links.external
  if (http + links.fragment + links.email + links.telephone + links.other !== links.total ||
      links.uniqueDestinations > Math.min(5000, http) || (http > 0 && !links.uniqueDestinations) ||
      links.newTab > links.total || links.nofollow > links.total ||
      (!limits.traversalIncomplete && limits.uniqueDestinationsIncomplete && links.uniqueDestinations === http)) return false

  if (!counts(images, 'total', 'withAlt', 'missingAlt', 'emptyAlt', 'lazy', 'withDimensions', 'withoutDimensions') ||
      images.withAlt + images.missingAlt + images.emptyAlt !== images.total ||
      images.withDimensions + images.withoutDimensions !== images.total || images.lazy > images.total) return false

  if (!counts(forms, 'total', 'get', 'post', 'other', 'inputs', 'textareas', 'selects', 'passwordInputs', 'fileInputs') ||
      forms.get + forms.post + forms.other !== forms.total || forms.passwordInputs + forms.fileInputs > forms.inputs) return false

  if (!counts(iframes, 'total', 'sameOrigin', 'crossOrigin', 'other', 'sandboxed', 'missingTitle') ||
      iframes.sameOrigin + iframes.crossOrigin + iframes.other !== iframes.total ||
      iframes.sandboxed > iframes.total || iframes.missingTitle > iframes.total) return false

  return headings.total + links.total + images.total + forms.total + forms.inputs + forms.textareas +
    forms.selects + iframes.total <= 50000
}
