import { cell } from '../../../lib/export-file'
import { validOriginalSrc, validSrcset, type ImageRecord } from './images'

export function plain(images: ImageRecord[]) {
  return images.map(image => image.url).join('\n')
}

export function csv(images: ImageRecord[]) {
  const rows = ['Position,Filename,URL,Original src,Source type,Hostname,Estimated format,Intrinsic width,Intrinsic height,Rendered width,Rendered height,Aspect ratio,Orientation,Alt attribute present,Alt text,Title,Loading,Load status,Inside picture,Srcset,Metadata truncated,Srcset status,Original src status']
  for (const image of images) {
    const status = validSrcset(image.srcset, image.srcsetStatus) ? image.srcsetStatus : 'omitted'
    const original = validOriginalSrc(image.originalSrc, image.originalSrcStatus) ? image.originalSrcStatus : 'omitted'
    rows.push([image.position, image.filename, image.url, original === 'available' ? image.originalSrc : null,
      image.sourceType, image.hostname,
      image.format, image.naturalWidth, image.naturalHeight, image.renderedWidth, image.renderedHeight,
      image.ratio, image.orientation, image.alt === null ? 'No' : 'Yes', image.alt, image.title, image.loading,
      image.status, image.insidePicture ? 'Yes' : 'No', status === 'available' ? image.srcset : null,
      image.truncated ? 'Yes' : 'No', status, original]
      .map(value => cell(String(value ?? ''))).join(','))
  }
  return rows.join('\r\n')
}
