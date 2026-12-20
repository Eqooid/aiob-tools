import { afterEach, expect, it, vi } from 'vitest'
import { inspect, sentinel, tag, url } from './structure-fixture'
import { validStructure } from './validate-structure'

afterEach(() => { vi.unstubAllGlobals() })

it('keeps HTML heading order, inline words, Unicode and neutral observations', () => {
  const { headings } = inspect([
    tag('h1', {}, '  Hello', tag('em', {}, '🌏'), '\n  world '),
    tag('h2'), tag('h4', {}, '   '), tag('h2', {}, 'a'), tag('h2', {}, 'b'),
    tag('h3', {}, 'c'), tag('h5', {}, 'd'), tag('h6', { hidden: '' }, 'e'), tag('h1', {}, 'f'),
  ]).structure
  expect(headings.counts).toEqual({ h1: 2, h2: 3, h3: 1, h4: 1, h5: 1, h6: 1 })
  expect(headings.outline.map(item => item.text)).toEqual(['Hello🌏 world', '', '', 'a', 'b', 'c', 'd', 'e', 'f'])
  expect(headings.observations).toEqual({ empty: 2, skippedLevels: 2 })
})

it('skips non-content, editable regions and form text inside headings', () => {
  const result = inspect([sentinel, tag('h3', {}, 'Safe',
    ...['script', 'style', 'template', 'select', 'textarea', 'button', 'option', 'output', 'iframe']
      .map(name => tag(name, {}, sentinel)),
    tag('span', { contenteditable: 'plaintext-only' }, sentinel),
    tag('div', { contenteditable: 'true' }, tag('h2', {}, sentinel))),
  ])
  expect(result.structure.headings.outline).toEqual([{ level: 3, text: 'Safe', truncated: false }])
  expect(result.structure.headings.counts.h1).toBe(0)
  expect(JSON.stringify(result)).not.toContain(sentinel)
})

it('counts beyond the outline and truncates before a split surrogate', () => {
  const result = inspect([tag('h2', {}, 'x'.repeat(255) + '🌏'), ...Array(200).fill(tag('h1'))])
  const { headings, limits } = result.structure
  expect(headings.total).toBe(201)
  expect(headings.observations.empty).toBe(200)
  expect(headings.outline).toHaveLength(200)
  expect(headings.outline[0]?.text).toBe('x'.repeat(255))
  expect(limits).toMatchObject({ outlineTruncated: true, headingTextTruncated: true, traversalIncomplete: false })
  expect(result.truncated).toBe(false)
})

it('classifies anchors using the real origin, base URI, token rules and fragment-free uniqueness', () => {
  const result = inspect([
    tag('a'), tag('a', { href: ' #local ', target: '_BLANK', rel: 'tag NoFollow\tugc' }),
    tag('a', { href: '/a', rel: 'notnofollow' }), tag('a', { href: '/a#1' }),
    ...['https://a.test/', 'https://a.test/?q=1', 'http://a.test/', 'https://a.test:88/',
      'MailTO:test@test', 'TeL:+1', '', 'http://[', 'data:,hello', 'https://a:b@a.test/', 'javascript:x']
      .map(href => tag('a', { href })),
  ], { baseURI: 'https://base.test/' })
  expect(result.structure.links).toEqual({
    total: 14, internal: 2, external: 4, uniqueDestinations: 5, email: 1, telephone: 1,
    fragment: 1, other: 5, newTab: 1, nofollow: 1,
  })
  expect(validStructure(result.structure)).toBe(true)
})

it('continues classifying after reaching the destination limit', () => {
  const { links, limits } = inspect(Array.from({ length: 5010 }, (_, i) => tag('a', { href: '/' + i }))).structure
  expect(links).toMatchObject({ uniqueDestinations: 5000, total: 5010, internal: 5010 })
  expect(limits).toMatchObject({ uniqueDestinationsIncomplete: true, traversalIncomplete: false })
})

it('bounds retained destination strings independently of the URL count', () => {
  const { links, limits } = inspect(Array.from({ length: 200 }, (_, i) =>
    tag('a', { href: 'x'.repeat(8000) + i }))).structure
  expect(links.total).toBe(200)
  expect(links.uniqueDestinations).toBeLessThan(200)
  expect(limits.uniqueDestinationsIncomplete).toBe(true)
})

it('distinguishes alt declarations and positive declared dimensions without reading URLs', () => {
  const { images } = inspect([
    tag('img', { src: sentinel, alt: sentinel, loading: 'Lazy', width: '010', height: '20' }),
    tag('img', { width: '4' }), tag('img', { alt: '', height: '10' }),
    tag('img', { alt: ' \n ', width: '0', height: '1' }), tag('img', { width: '5px', height: '2' }),
  ]).structure
  expect(images).toEqual({ total: 5, withAlt: 1, missingAlt: 2, emptyAlt: 2, lazy: 1, withDimensions: 1, withoutDimensions: 4 })
})

it('uses GET and text for the padded POST and password reproduction', () => {
  const { forms } = inspect([tag('form', { method: ' post ' }, tag('input', { type: ' password ' }))]).structure
  expect(forms).toEqual({
    total: 1, get: 1, post: 0, other: 0, inputs: 1, textareas: 0, selects: 0, passwordInputs: 0, fileInputs: 0,
  })
})

it.each([
  [undefined, 'get'], ['', 'get'], ['get', 'get'], ['GET', 'get'], ['post', 'post'], ['PoSt', 'post'],
  ['dialog', 'other'], ['DIALOG', 'other'], ['invalid', 'get'], [' post', 'get'], ['post ', 'get'],
  [' post ', 'get'], ['\tpost', 'get'], ['dialog\n', 'get'], [' \t\n', 'get'],
] as const)('classifies method %j as %s', (method, expected) => {
  const { forms } = inspect([tag('form', method === undefined ? {} : { method })]).structure
  expect(forms.total).toBe(1)
  expect(forms[expected]).toBe(1)
  expect(forms.get + forms.post + forms.other).toBe(forms.total)
})

it.each([
  [undefined, 'text'], ['', 'text'], ['password', 'password'], ['PASSWORD', 'password'],
  ['PaSsWoRd', 'password'], ['file', 'file'], ['FiLe', 'file'], ['unknown', 'text'],
  [' password', 'text'], ['password ', 'text'], [' password ', 'text'], [' FILE ', 'text'],
  ['\tpassword', 'text'], ['file\n', 'text'], [' \t\n', 'text'],
] as const)('counts type %j as %s without accessing values', (type, expected) => {
  const { forms } = inspect([tag('input', type === undefined ? {} : { type, value: sentinel })]).structure
  expect(forms.inputs).toBe(1)
  expect(forms.passwordInputs).toBe(Number(expected === 'password'))
  expect(forms.fileInputs).toBe(Number(expected === 'file'))
})

it('reads the declared method even when named controls shadow form properties', () => {
  const names = ['method', 'getAttribute', 'localName', 'namespaceURI', 'action', 'attributes', 'elements']
  const form = tag('form', { method: 'PoSt' }, ...names.map(name => tag('input', { name, value: sentinel })))
  names.forEach((name, index) => Object.defineProperty(form, name, { value: form.children[index] }))
  expect(inspect([form]).structure.forms).toMatchObject({ total: 1, post: 1, inputs: names.length })
})

it('matches whole loading and target keywords and ASCII-separated rel tokens', () => {
  const { images, links } = inspect([
    tag('img', { loading: ' lazy ' }), tag('img', { loading: 'LaZy', width: ' 10 ', height: '20 ' }),
    tag('a', { href: '/', target: ' _blank ', rel: '\u00a0nofollow' }),
    tag('a', { href: '/', target: '_blanK', rel: 'nofollow\u00a0' }),
    tag('a', { href: '/', target: '_BlAnK', rel: '\tNoFollow\n' }),
  ]).structure
  expect(images).toMatchObject({ lazy: 1, withDimensions: 1 })
  expect(links).toMatchObject({ newTab: 1, nofollow: 1 })
})

it('preserves nonbreaking spaces in URLs while accepting ASCII-padded declarations', () => {
  const { links, iframes } = inspect([
    tag('a', { href: '\u00a0https://b.test/' }), tag('a', { href: ' https://b.test/ ' }),
    tag('a', { href: '  \n' }), tag('a', { href: '\t#here ' }), tag('a', { href: ' mailto:a@test ' }),
    tag('iframe', { src: '\u00a0https://b.test/' }), tag('iframe', { src: ' \t ' }),
  ]).structure
  expect(links).toMatchObject({ internal: 1, external: 1, other: 1, fragment: 1, email: 1 })
  expect(iframes).toMatchObject({ sameOrigin: 1, other: 1 })
})

it('keeps padded editable declarations private and checks raw attribute lengths', () => {
  const { headings, limits } = inspect([
    tag('h1', {}, 'Public', tag('span', { contenteditable: ' true ' }, sentinel)),
    tag('form', { method: ' '.repeat(8192) + 'post' }),
  ]).structure
  expect(headings.outline[0]?.text).toBe('Public')
  expect(limits.traversalIncomplete).toBe(true)
})

it('counts controls once regardless of ownership and ignores form data', () => {
  const result = inspect([
    tag('form', { action: sentinel }, tag('input', { type: 'password', value: sentinel, name: sentinel })),
    ...['GET', 'POST', 'dialog', 'invalid'].map(method => tag('form', { method })),
    tag('input', { type: 'File', form: sentinel }), tag('input', { type: 'hidden', value: sentinel }),
    tag('textarea', { placeholder: sentinel }, sentinel), tag('select', {}, tag('option', {}, sentinel)),
  ])
  expect(result.structure.forms).toEqual({
    total: 5, get: 3, post: 1, other: 1, inputs: 3, textareas: 1, selects: 1, passwordInputs: 1, fileInputs: 1,
  })
  expect(JSON.stringify(result)).not.toContain(sentinel)
})

it('classifies frame declarations without accessing srcdoc or nested browsing contexts', () => {
  const result = inspect([
    tag('iframe', { src: '/same', sandbox: '', title: sentinel }), tag('iframe', { src: 'https://b.test/', title: ' ' }),
    tag('iframe', { src: '/same', srcdoc: sentinel, sandbox: 'allow-scripts' }),
    tag('iframe', { srcdoc: sentinel }), tag('iframe'), tag('iframe', { src: '', title: '' }),
    tag('iframe', { src: 'http://[' }), tag('iframe', { src: 'about:blank' }),
  ])
  expect(result.structure.iframes).toEqual({ total: 8, sameOrigin: 1, crossOrigin: 1, other: 6, sandboxed: 2, missingTitle: 7 })
  expect(JSON.stringify(result)).not.toContain(sentinel)
})

it('walks deep documents iteratively and reports a partial prefix only past the element cap', () => {
  let node = tag('h2', {}, 'Deep')
  for (let i = 0; i < 49999; i++) node = tag('div', {}, node)
  expect(inspect([node]).structure.limits.traversalIncomplete).toBe(false)
  const { headings, limits } = inspect([node, tag('h1')]).structure
  expect(limits.traversalIncomplete).toBe(true)
  expect(headings.total).toBe(1)
  expect(headings.outline[0]?.text).toBe('Deep')
})

it('does not claim empty headings when traversal stops inside an outline entry', () => {
  const result = inspect([tag('h1', {}, tag('a', { href: 'a'.repeat(8193) }))])
  expect(result.structure.limits.traversalIncomplete).toBe(true)
  expect(result.structure.headings.observations.empty).toBe(0)
  expect(validStructure(result.structure)).toBe(true)
  expect(inspect([], { body: null }).structure.limits.traversalIncomplete).toBe(true)
})

it('distinguishes unexamined heading text from confirmed whitespace', () => {
  const { structure } = inspect([tag('h2', {}, ' '.repeat(5000) + 'late'), tag('h3', {}, '  ')])
  expect(structure.headings.observations.empty).toBe(1)
  expect(structure.limits).toMatchObject({
    traversalIncomplete: false, emptyCountIncomplete: true, headingTextTruncated: true,
  })
  expect(validStructure(structure)).toBe(true)
})

it('counts standalone controls without requiring a form and skips editable documents', () => {
  const nodes = [tag('input', { type: 'password' }), tag('textarea', {}, sentinel)]
  expect(inspect(nodes).structure.forms).toMatchObject({ total: 0, inputs: 1, passwordInputs: 1, textareas: 1 })
  expect(inspect(nodes, { designMode: 'on' }).structure.limits.traversalIncomplete).toBe(true)
})

it('fits highly escaped text and multibyte Unicode including enrichment and indentation', () => {
  const head = { firstElementChild: { localName: 'meta', getAttribute: (key: string) =>
    key === 'name' ? 'author' : key === 'content' ? 'x'.repeat(5000) : null } }
  const result = inspect(Array.from({ length: 200 }, () => tag('h1', {}, '\u0001\u0001界'.repeat(85))), { head })
  const enriched = { ...result, overview: { ...result.overview, hostname: new URL(url).hostname, protocol: 'HTTPS', status: 'Complete' } }
  expect(new TextEncoder().encode(JSON.stringify(enriched, null, 2)).length).toBeLessThanOrEqual(256 * 1024)
  expect(result.truncated).toBe(true)
  expect(result.structure.headings.total).toBe(200)
  expect(result.structure.limits.outlineTruncated).toBe(true)
  expect(validStructure(result.structure)).toBe(true)
})

it.each([-1, 1.5, NaN, Infinity, 50001, '1', null])('rejects invalid counts %#', total => {
  const structure = inspect([]).structure
  expect(validStructure({ ...structure, images: { ...structure.images, total } })).toBe(false)
})

it.each([{ level: 0 }, { level: 7 }, { level: 1.2 }, { text: 'x'.repeat(257) }, { text: {} },
  { value: sentinel }, { truncated: 0 }])('rejects malformed outline entries %#', entry => {
  const structure = inspect([tag('h1')]).structure
  Object.assign(structure.headings.outline[0]!, entry)
  expect(validStructure(structure)).toBe(false)
})

it('checks sums, flags, nested shapes and array bounds', () => {
  const structure = inspect([tag('h1')]).structure
  for (const change of [
    { headings: { ...structure.headings, outline: Array(201).fill({ level: 1, text: '', truncated: false }) } },
    { links: { ...structure.links, internal: 1 } }, { images: { ...structure.images, lazy: 1 } },
    { forms: { ...structure.forms, passwordInputs: 1 } }, { iframes: { ...structure.iframes, sandboxed: 1 } },
    { limits: { ...structure.limits, traversalIncomplete: 'yes' } }, { headings: {} },
  ]) expect(validStructure({ ...structure, ...change })).toBe(false)
})
