import { Images } from 'lucide-react'
import type { ToolDefinition } from '@/core/registry/types'

export const imageExtractor = {
  id: 'image-extractor',
  name: 'Image Extractor',
  category: 'content',
  description: 'Extract, inspect, filter and export image URLs from the active page.',
  icon: Images,
  keywords: ['image', 'images', 'img', 'picture', 'photo', 'gallery', 'extract', 'extractor', 'resolution',
    'dimensions', 'width', 'height', 'src', 'srcset', 'alt', 'png', 'jpg', 'jpeg', 'webp', 'avif', 'gif'],
  interfaces: ['sidepanel'],
  panelShortcut: true,
  loadComponent: () => import('./ImageExtractor'),
} satisfies ToolDefinition
