export const fields = {
  metadata: ['description', 'keywords', 'author', 'robots', 'googlebot', 'viewport', 'theme-color', 'generator'],
  openGraph: ['og:title', 'og:description', 'og:type', 'og:url', 'og:site_name', 'og:locale'],
  twitter: ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt', 'twitter:site', 'twitter:creator'],
} as const

type Values<K extends keyof typeof fields> = Partial<Record<typeof fields[K][number], string>>

export type ImageDeclaration = { url: string; alt?: string; width?: string; height?: string }

export type Heading = { level: number; text: string; truncated: boolean }

export type Structure = {
  headings: {
    total: number
    counts: Record<'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6', number>
    outline: Heading[]
    observations: { empty: number; skippedLevels: number }
  }
  links: {
    total: number; internal: number; external: number; fragment: number; email: number; telephone: number
    other: number; uniqueDestinations: number; newTab: number; nofollow: number
  }
  images: {
    total: number; withAlt: number; missingAlt: number; emptyAlt: number; lazy: number
    withDimensions: number; withoutDimensions: number
  }
  forms: {
    total: number; get: number; post: number; other: number; inputs: number; textareas: number
    selects: number; passwordInputs: number; fileInputs: number
  }
  iframes: {
    total: number; sameOrigin: number; crossOrigin: number; other: number; sandboxed: number; missingTitle: number
  }
  limits: {
    traversalIncomplete: boolean; outlineTruncated: boolean
    headingTextTruncated: boolean; emptyCountIncomplete: boolean; uniqueDestinationsIncomplete: boolean
  }
}

export type DocumentSnapshot = {
  structure: Structure
  overview: { url: string; title: string; language: string; charset: string; doctype: string }
  metadata: Values<'metadata'> & { canonical?: string; icon?: string }
  social: {
    openGraph: Values<'openGraph'> & { images: ImageDeclaration[] }
    twitter: Values<'twitter'>
  }
  truncated: boolean
  omittedUrls: boolean
}

export type PageInspection = DocumentSnapshot & {
  overview: { hostname: string; protocol: string; status: string }
}
