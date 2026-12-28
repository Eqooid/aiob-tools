import { cell } from '../../../lib/export-file'
import type { ImageRecord } from './images'

export function plain(images: ImageRecord[]) {
  return images.map(image => image.url).join('\n')
}

export function csv(images: ImageRecord[]) {
  const rows = ['Position,Filename,URL,Original src,Source type,Hostname,Estimated format,Intrinsic width,Intrinsic height,Rendered width,Rendered height,Aspect ratio,Orientation,Alt attribute present,Alt text,Title,Loading,Load status,Inside picture,Srcset,Metadata truncated']
  for (const image of images) {
    rows.push([image.position, image.filename, image.url, image.originalSrc, image.sourceType, image.hostname,
      image.format, image.naturalWidth, image.naturalHeight, image.renderedWidth, image.renderedHeight,
      image.ratio, image.orientation, image.alt === null ? 'No' : 'Yes', image.alt, image.title, image.loading,
      image.status, image.insidePicture ? 'Yes' : 'No', image.srcset, image.truncated ? 'Yes' : 'No']
      .map(value => cell(String(value ?? ''))).join(','))
  }
  return rows.join('\r\n')
}
