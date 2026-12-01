import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Content Security Policy for production builds.
 * Scripts and frames are limited to the four provider hosts used for playback. Requests from the page
 * are limited to the app, the search proxy, and HTTPS URLs the user explicitly pastes as direct media files.
 * Dev builds skip this because Vite's
 * dev tooling relies on inline scripts.
 *
 * Meta-tag CSP cannot set frame-ancestors or report-uri. Send those as HTTP headers from the host (Phase 9).
 */
function buildContentSecurityPolicy(proxyUrl: string | undefined): string {
  let proxyOrigin: string | null = null
  try {
    if (proxyUrl) proxyOrigin = new URL(proxyUrl).origin
  } catch {
    proxyOrigin = null
  }
  const connectSources = ["'self'", ...(proxyOrigin ? [proxyOrigin] : [])].join(' ')
  return [
    "default-src 'self'",
    "script-src 'self' https://www.youtube.com https://s.ytimg.com https://player.vimeo.com https://player.twitch.tv https://geo.dailymotion.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    'frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://player.twitch.tv https://www.twitch.tv https://www.dailymotion.com',
    `connect-src ${connectSources} https:`,
    "media-src 'self' blob: https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

function contentSecurityPolicyPlugin(proxyUrl: string | undefined): Plugin {
  return {
    name: 'streamfree-content-security-policy',
    apply: 'build',
    transformIndexHtml(html) {
      const policy = buildContentSecurityPolicy(proxyUrl)
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
    },
  }
}


export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    base: '/StreamFree/',
    plugins: [react(), contentSecurityPolicyPlugin(env.VITE_SEARCH_PROXY_URL)],
    server: { host: '0.0.0.0', port: 5173 },
  }
})