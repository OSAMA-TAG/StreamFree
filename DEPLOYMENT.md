# Deploying StreamFree

StreamFree is two deployable parts:

1. **The web app**: a static site (`dist/` from `npm run build`), served over HTTPS.
2. **The search and metadata proxy** (`server/discoveryProxy.mjs`): a small Node service that holds provider credentials. Needed for search and actual video titles; Twitch metadata also requires Twitch credentials.

The app works without the proxy. Search is disabled and saved items keep their provider/type fallback titles.

## Before you deploy

```bash
npm ci
npm run release:check   # typecheck, tests, production build, CSP and credential checks, dependency audit
```

Every check must pass. The script exits non-zero on failure.

## Variables

| Where | Variable | Set when | Purpose |
|---|---|---|---|
| Web (build) | `VITE_SEARCH_PROXY_URL` | Build time | Public URL of the proxy. Also added to the CSP `connect-src`. Changing it needs a new build. |
| Web (build) | `VITE_ERROR_REPORT_URL` | Build time, optional | HTTPS endpoint that receives sanitised error reports. Off if unset. |
| Web (build) | `VITE_APP_RELEASE` | Build time | Release label included in error reports. |
| Proxy | `ALLOWED_ORIGIN` | Runtime | Exact public origin of the web app, e.g. `https://streamfree.example.com`. Never `*`. |
| Proxy | `YOUTUBE_API_KEY`, `YOUTUBE_REGION` | Runtime | YouTube Data API key (server only). Region defaults to `US`. |
| Proxy | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | Runtime | Twitch app credentials (server only). |
| Proxy | `VIMEO_ACCESS_TOKEN` | Runtime | Vimeo API token (server only). |
| Proxy | `PORT` | Set by platform | The proxy listens on `PORT`, then `DISCOVERY_PORT`, then 8787. |

Never put a provider key, secret or token in a `VITE_` variable. Those values are compiled into the public JavaScript.

## Render (recommended)

The repository includes `render.yaml`, which defines both services.

1. Push the repository to GitHub, GitLab or Bitbucket.
2. In Render, choose **New → Blueprint** and select the repository.
3. Enter the `sync: false` values when prompted.
4. **Deploy the proxy first.** Copy its public URL (for example `https://streamfree-search-proxy.onrender.com`).
5. On the web service, set `VITE_SEARCH_PROXY_URL` to that URL. Set `VITE_ERROR_REPORT_URL` only if you run an endpoint.
6. On the proxy, set `ALLOWED_ORIGIN` to the web service's public URL. Set the provider credentials you have.
7. **Redeploy the web service.** `VITE_` values are fixed at build time, so the first build will not include them.
8. Check `https://<proxy>/healthz` returns `{"status":"ok"}`, then run a search in the app.

Plans: choose plans in the Render dashboard. The free web service tier sleeps when idle, so the first request after a pause is slow. Give the proxy a paid plan if search should respond promptly.

## Custom domain

1. In the web service settings, add your domain and create the DNS record Render shows (usually a CNAME to the `onrender.com` hostname).
2. Wait for Render to issue the certificate. HTTPS is required for the player integrations.
3. Update `ALLOWED_ORIGIN` on the proxy to the new `https://` origin. Redeploy the proxy.
4. Twitch requires its embed to run on a domain it is allowed to use. StreamFree passes the current hostname as the Twitch `parent`, so the deployed domain must be the one users open. Test a Twitch link on the final domain, not on the default hostname.

## Other hosts

- **Web app**: any static host works. Configure two things the Render Blueprint does for you:
  - Rewrite every path to `/index.html`, so direct links to `/watch` and `/search` load the app.
  - Send the response headers listed under `headers:` in `render.yaml`, at least `frame-ancestors 'none'` and `Permissions-Policy`.
- **Proxy**: build with `docker build -f Dockerfile.proxy -t streamfree-proxy .` and run with the variables above. Put it behind HTTPS.

## Release checklist

- [ ] `npm run release:check` passes
- [ ] Built with `VITE_SEARCH_PROXY_URL` set to the production proxy
- [ ] `ALLOWED_ORIGIN` matches the production web origin exactly
- [ ] `/healthz` on the proxy returns 200
- [ ] A search returns results on the production domain, or the not-set-up message appears if search is intentionally off
- [ ] Each provider plays one public video on the production domain, with no console errors. Check Content-Security-Policy violations in the console. If a provider's script or frame is blocked, add its host to `vite.config.ts` and rebuild.
- [ ] A Twitch channel plays on the production domain
- [ ] Resume, queue, playlists, theater mode and export/import work on a phone-width screen
- [ ] Opening `/watch`, `/search` and `/playlists` directly (not via the home page) loads the page
- [ ] The app loads with the operating system set to reduced motion
- [ ] Credentials are rotated if they were ever committed or shared

## Rollback

Render keeps previous deploys. Open the web or proxy service, choose the last good deploy, and roll back. For a bad build, redeploy the previous commit.

## Privacy and logging

- The app stores personal data (history, favourites, playlists, queue, saved positions, search history) only on the user's device. No personal data is sent to StreamFree servers.
- The app sends search requests to the proxy. Those requests put the search terms in the URL.
- **Platform access logs can record those URLs.** The proxy does not log queries, and the proxy logs only error types. Render's request logs, and any proxy or CDN in front of the service, may still record full URLs including search terms. Check your host's log retention settings and set them to match what you have promised users before launch.
- Error reports (if enabled) contain the release label, error name, a sanitised message and the route path. They never contain query strings or personal data. Keep the endpoint under your control.
