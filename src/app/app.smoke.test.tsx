import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { usePersonalStore } from '../personal/usePersonalStore'
import { useAppStore } from '../store/useAppStore'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
// jsdom does not implement scrolling; the app scrolls to top on navigation.
window.scrollTo = () => {}

let container: HTMLDivElement
let root: Root

async function renderAt(path: string) {
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>,
    )
  })
  await settle()
  return container.textContent ?? ''
}

/** Lets lazily loaded routes finish resolving. */
async function settle() {
  // Keep yielding until no route is still loading (bounded so a stuck route fails instead of hanging).
  for (let i = 0; i < 200 && container.querySelector('.route-loading'); i++) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)) })
  }
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
}

describe('app routes (smoke)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    usePersonalStore.getState().clearEverything()
    useAppStore.getState().clearHistory()
    useAppStore.getState().clearFavorites()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('renders the playlists list', async () => {
    expect(await renderAt('/playlists')).toContain('No playlists yet')
  })

  it('shows a clear message for a playlist that does not exist', async () => {
    expect(await renderAt('/playlists/does-not-exist')).toContain('Playlist not found')
  })

  it('renders history with the continue-watching section hidden when empty', async () => {
    const text = await renderAt('/history')
    expect(text).toContain('Watch history')
    expect(text).not.toContain('Continue watching')
  })

  it('renders the watch page for a supported link and shows queue actions', async () => {
    const text = await renderAt('/watch?url=' + encodeURIComponent('https://vimeo.com/123456789'))
    expect(text).toContain('Vimeo video')
    expect(text).toContain('Add to queue')
  })

  it('renders settings and toggles a preference through the real switch', async () => {
    await renderAt('/settings')
    const toggle = container.querySelector<HTMLButtonElement>('button[role="switch"][aria-labelledby="pref-recordHistory"]')
    expect(toggle).not.toBeNull()
    expect(toggle!.getAttribute('aria-checked')).toBe('true')
    act(() => toggle!.click())
    expect(usePersonalStore.getState().preferences.recordHistory).toBe(false)
    expect(container.querySelector('button[role="switch"][aria-labelledby="pref-recordHistory"]')!.getAttribute('aria-checked')).toBe('false')
  })

  it('toggles theater mode with the T key and reflects it on the watch page', async () => {
    await renderAt('/watch?url=' + encodeURIComponent('https://vimeo.com/123456789'))
    expect(container.querySelector('.watch-page')!.classList.contains('is-theater')).toBe(false)
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true })) })
    expect(usePersonalStore.getState().preferences.theaterMode).toBe(true)
    expect(container.querySelector('.watch-page')!.classList.contains('is-theater')).toBe(true)
  })

  it('ignores shortcuts while typing in a text field', async () => {
    await renderAt('/watch?url=' + encodeURIComponent('https://vimeo.com/123456789'))
    const field = document.createElement('input')
    document.body.appendChild(field)
    act(() => { field.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true })) })
    expect(usePersonalStore.getState().preferences.theaterMode).toBe(false)
    field.remove()
  })

  it('shows a clear setup message on search when no search proxy is configured', async () => {
    expect(await renderAt('/search')).toContain('Search is not set up yet')
  })

  it('provides a skip link to the main content', async () => {
    await renderAt('/')
    const link = container.querySelector<HTMLAnchorElement>('a.skip-link')
    expect(link?.getAttribute('href')).toBe('#main-content')
    expect(container.querySelector('main#main-content')).not.toBeNull()
  })

  it('shows quick actions on the home page with live counts', async () => {
    usePersonalStore.getState().createPlaylist('Mix')
    const text = await renderAt('/')
    expect(text).toContain('Playlists')
    expect(text).toContain('1 saved')
  })

  it('announces a queue action with a toast', async () => {
    await renderAt('/watch?url=' + encodeURIComponent('https://vimeo.com/123456789'))
    const queueButton = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Add to queue'))
    expect(queueButton).toBeDefined()
    act(() => queueButton!.click())
    expect(document.querySelector('.toaster')?.textContent).toContain('Added to your queue.')
  })

  it('shows a count badge in the sidebar for saved playlists', async () => {
    usePersonalStore.getState().createPlaylist('A')
    usePersonalStore.getState().createPlaylist('B')
    await renderAt('/')
    const badge = container.querySelector('.nav-badge')
    expect(badge?.textContent).toBe('2')
  })

  it('does not record history for a watch page when history recording is off', async () => {
    usePersonalStore.getState().setPreference('recordHistory', false)
    await renderAt('/watch?url=' + encodeURIComponent('https://vimeo.com/123456789'))
    expect(useAppStore.getState().history).toHaveLength(0)
  })

  it('records history for a watch page when history recording is on', async () => {
    await renderAt('/watch?url=' + encodeURIComponent('https://vimeo.com/123456789'))
    expect(useAppStore.getState().history).toHaveLength(1)
  })
})
