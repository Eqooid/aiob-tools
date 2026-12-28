import { imageExtractor } from '../../tools/content/image-extractor/definition'
import { tabManager } from '../../tools/browser/tab-manager/definition'
import { linkExtractor } from '../../tools/content/link-extractor/definition'
import { base64Converter } from '../../tools/developer/base64-converter/definition'
import { jsonFormatter } from '../../tools/developer/json-formatter/definition'
import { textDiff } from '../../tools/developer/text-diff/definition'
import { timestampConverter } from '../../tools/developer/timestamp-converter/definition'
import { regexTester } from '../../tools/developer/regex-tester/definition'
import { jwtDecoder } from '../../tools/developer/jwt-decoder/definition'
import { uuidGenerator } from '../../tools/developer/uuid-generator/definition'
import { pageInspector } from '../../tools/inspector/page-inspector/definition'
import { urlParser } from '../../tools/network/url-parser/definition'
import type { ToolCategory, ToolDefinition, ToolInterface } from './types'

export function createToolRegistry(definitions: readonly ToolDefinition[]) {
  const tools = Object.freeze([...definitions])
  const ids = new Set<string>()

  for (const { id } of tools) {
    if (ids.has(id)) {
      throw new Error(`Duplicate tool ID: ${id}`)
    }
    ids.add(id)
  }

  return {
    getAllTools(): readonly ToolDefinition[] {
      return tools
    },

    getToolById(id: string) {
      return tools.find(tool => tool.id === id)
    },

    getToolsByCategory(category: ToolCategory): readonly ToolDefinition[] {
      return tools.filter(tool => tool.category === category)
    },

    getToolsByInterface(target: ToolInterface): readonly ToolDefinition[] {
      return tools.filter(tool => tool.interfaces.includes(target))
    },

    searchTools(query: string): readonly ToolDefinition[] {
      const term = query.trim().toLowerCase()
      if (!term) return tools

      return tools.filter(tool =>
        tool.name.toLowerCase().includes(term) ||
        tool.keywords.some(keyword => keyword.toLowerCase().includes(term)),
      )
    },
  }
}

const registeredTools: readonly ToolDefinition[] = [
  jsonFormatter, jwtDecoder, base64Converter, uuidGenerator, textDiff, timestampConverter, regexTester,
  tabManager, pageInspector, urlParser, linkExtractor, imageExtractor,
]

export const toolRegistry = createToolRegistry(registeredTools)
