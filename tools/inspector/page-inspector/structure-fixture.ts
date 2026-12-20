import { vi } from 'vitest'
import { inspectDocument } from './inspect-document'
import { fields } from './types'

export const sentinel = 'PRIVATE_SENTINEL'

class FixtureText {
  constructor(private raw: string) {}
  get length() { return this.raw.length }
  substringData(offset: number, count: number) {
    if (this.raw.includes(sentinel)) throw Error('Read private text')
    return this.raw.substring(offset, offset + count)
  }
}

class FixtureElement {
  namespaceURI = 'http://www.w3.org/1999/xhtml'
  children: (FixtureElement | FixtureText)[]
  constructor(public localName: string, private attrs: Record<string, string>, nodes: Child[]) {
    this.children = nodes.map(node => typeof node === 'string' ? new FixtureText(node) : node)
  }
  getAttribute(key: string) {
    if (['value', 'name', 'id', 'placeholder', 'action', 'srcdoc'].includes(key) ||
        (key === 'src' && (this.localName === 'img' || this.hasAttribute('srcdoc')))) {
      throw Error('Read forbidden attribute')
    }
    return this.attrs[key] ?? null
  }
  hasAttribute(key: string) { return Object.hasOwn(this.attrs, key) }
  get value(): never { throw Error('Read value') }
  get defaultValue(): never { throw Error('Read default value') }
  get files(): never { throw Error('Read files') }
  get textContent(): never { throw Error('Read subtree') }
  get contentDocument(): never { throw Error('Read frame document') }
  get contentWindow(): never { throw Error('Read frame window') }
}

class FixtureForm extends FixtureElement {}

type Child = FixtureElement | string
export function tag(name: string, attrs: Record<string, string> = {}, ...children: Child[]) {
  const ElementClass = name === 'form' ? FixtureForm : FixtureElement
  return new ElementClass(name, attrs, children)
}

// Only implement the cursor operations used by the injected reader.
function createTreeWalker(root: FixtureElement) {
  const stack: { parent: FixtureElement; index: number }[] = []
  return {
    currentNode: root as FixtureElement | FixtureText,
    firstChild() {
      const parent = this.currentNode
      if (!(parent instanceof FixtureElement) || !parent.children.length) return null
      stack.push({ parent, index: 0 })
      return this.currentNode = parent.children[0]!
    },
    nextSibling() {
      const cursor = stack.at(-1)!
      const sibling = cursor.parent.children[++cursor.index]
      return sibling ? this.currentNode = sibling : null
    },
    parentNode() { return this.currentNode = stack.pop()!.parent },
  }
}

export const url = 'https://a.test/'
export function inspect(children: Child[], overrides = {}) {
  vi.stubGlobal('Element', FixtureElement)
  vi.stubGlobal('HTMLFormElement', FixtureForm)
  vi.stubGlobal('Text', FixtureText)
  vi.stubGlobal('document', {
    URL: url, baseURI: url, body: tag('body', {}, ...children), createTreeWalker, ...overrides,
  })
  return inspectDocument(url, fields)!
}
