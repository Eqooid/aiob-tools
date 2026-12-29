import { ImageOff, LoaderCircle } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { previewQueue, type Preview, type PreviewQueue } from './preview-queue'
import type { Results } from './images'

export function useImagePreviews(results: Results) {
  const [activation, setActivation] = useState<{ results: Results; queue: PreviewQueue }>()
  const queue = activation?.results === results ? activation.queue : undefined

  useLayoutEffect(() => {
    if (!queue) return
    function disable() {
      queue?.stop()
      setActivation(undefined)
    }
    function visibility() {
      if (document.hidden) disable()
    }
    window.addEventListener('pagehide', disable)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', disable)
      document.removeEventListener('visibilitychange', visibility)
      queue.stop()
    }
  }, [queue])

  function toggle(enabled: boolean) {
    setActivation(enabled ? { results, queue: previewQueue() } : undefined)
  }
  return { queue, toggle }
}

export function ImageThumbnail({ queue, url }: { queue: PreviewQueue; url: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<Preview>('pending')
  useLayoutEffect(() => {
    let unsubscribe: (() => void) | void
    let active = true
    // The panel document itself scrolls. Keep resources only within one row of view.
    const observer = new IntersectionObserver(entries => {
      if (!active) return
      if (entries.at(-1)?.isIntersecting) {
        unsubscribe ??= queue.subscribe(url, setState)
      } else {
        unsubscribe?.()
        unsubscribe = undefined
        setState('pending')
      }
    }, { rootMargin: '80px 0px' })
    observer.observe(ref.current!)
    return () => {
      active = false
      observer.disconnect()
      unsubscribe?.()
    }
  }, [queue, url])

  return <div ref={ref} className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-md bg-background text-muted-foreground">
    {typeof state === 'object'
      ? <img key={state.src} src={state.src} alt="" className="size-full object-contain"
          onError={() => queue.renderFailed(url, state.src)} />
      : state === 'loading' ? <LoaderCircle size={16} role="img" aria-label="Loading preview" className="motion-safe:animate-spin" />
      : state !== 'pending' && <ImageOff size={16} role="img"
          aria-label={state === 'unsupported' ? 'Preview unsupported' : 'Preview unavailable'} />}
  </div>
}
