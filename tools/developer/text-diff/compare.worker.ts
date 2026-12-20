import { compare } from './compare'
import type { Request, Response } from './text'

self.onmessage = ({ data }: MessageEvent<Request>) => {
  self.postMessage({ id: data.id, result: compare(data) } satisfies Response)
}
