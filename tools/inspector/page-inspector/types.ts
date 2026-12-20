export const fields = {
  metadata: ['description', 'keywords', 'author', 'robots', 'googlebot', 'viewport', 'theme-color', 'generator'],
  openGraph: ['og:title', 'og:description', 'og:type', 'og:url', 'og:site_name', 'og:locale'],
  twitter: ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt', 'twitter:site', 'twitter:creator'],
} as const

type Values<K extends keyof typeof fields> = Partial<Record<typeof fields[K][number], string>>

export type ImageDeclaration = { url: string; alt?: string; width?: string; height?: string }

export type DocumentSnapshot = {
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
