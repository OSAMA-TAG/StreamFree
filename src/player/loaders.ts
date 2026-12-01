/**
 * Loads official provider SDK scripts from their documented first-party URLs.
 * Each script is injected at most once; the promise is cached so concurrent
 * mounts share one request. No API secrets are used or required here.
 */

const scriptPromises = new Map<string, Promise<void>>()

export function loadScript(src: string, globalCheck: () => boolean): Promise<void> {
  if (globalCheck()) return Promise.resolve()

  const cached = scriptPromises.get(src)
  if (cached) return cached

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.onload = () => {
      if (globalCheck()) resolve()
      else {
        scriptPromises.delete(src)
        reject(new Error(`SDK loaded but global was not defined: ${src}`))
      }
    }
    script.onerror = () => {
      script.remove()
      scriptPromises.delete(src)
      reject(new Error(`Failed to load SDK: ${src}`))
    }
    document.head.appendChild(script)
  })

  scriptPromises.set(src, promise)
  return promise
}

/** Test seam: clears cached loads. */
export function __resetLoaderCacheForTests() {
  scriptPromises.clear()
}
