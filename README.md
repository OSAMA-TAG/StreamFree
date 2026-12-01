# StreamFree

A React + TypeScript + Vite foundation for a multi-provider streaming companion.

## Requirements
- Node.js 20.19+ or 22.12+
- npm

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite (normally http://localhost:5173).

## Checks
```bash
npm run typecheck
npm test
npm run build
```

## Phase 1 + 2 scope
- Responsive premium application shell and design system
- Home, Watch, Live, History, Favorites and Settings routes
- Provider adapter registry for YouTube, Twitch, Vimeo and Dailymotion
- URL parsing, provider recognition, media ID extraction and route hints
- Rejects unsupported protocols, credentials, unexpected ports and lookalike hosts
- Unit tests for common supported and malformed URL cases
- Local browser persistence for history, favorites and theme preference

## Important URL-processing boundary
A recognized URL only means its structure matches a supported public link format. It does not confirm that the content exists, is public, is live, is available in the user's region, or allows embedding. Those checks require provider-approved APIs or the official player response.

StreamFree does not extract, proxy, download, strip ads from, or bypass restrictions on third-party streams. Phase 3 will use official embeds/APIs and respect provider requirements, content permissions and embedding eligibility.

### Direct media downloads
- Pasted direct HTTPS `.mp4` and `.mp3` file URLs open in the native browser player.
- A download is offered only for those direct file URLs after the user confirms they have permission. The original file is saved unchanged; there is no format conversion or selectable quality.
- Embedded platform videos and live streams never show a download option. StreamFree does not extract their media streams.
- Downloads are fetched by the browser from the URL the user pasted. The file host must allow cross-origin access (CORS); files over 250 MB are rejected.

## Phase 3 — Official player integrations
Playback uses each provider's official embed or SDK. Scripts are loaded from first-party URLs only; no API keys are required or shipped.

| Provider | Official integration | Play/Pause | Mute | Fullscreen |
|---|---|---|---|---|
| YouTube | IFrame Player API | Yes | Yes | Yes |
| Twitch | Embed v1 (`player.twitch.tv`) | Yes | Yes | Yes (player container) |
| Vimeo | Player SDK | Yes | Yes | Yes |
| Dailymotion | Player SDK | Yes | Yes | Yes (player container) |

Only the controls a provider supports are shown. There is no fake volume slider where the SDK has no volume API.

### Architecture
- `src/player/types.ts`: shared lifecycle states, error codes, capabilities and the `PlayerAdapter` contract.
- `src/player/adapters/*`: one adapter per provider. Each mounts the official player, maps its errors to user messages, and cleans up on destroy.
- `src/player/loaders.ts`: injects each SDK once, caches the promise, and allows retry after a failed load.
- `src/player/playerRegistry.ts`: provider-to-adapter lookup.
- `src/components/ProviderPlayer.tsx`: mounts the adapter, tracks status, and aborts/destroys on unmount or media change.

### Provider requirements
- **Twitch:** the embed must be served from a domain listed in its `parent` parameter. StreamFree passes the current hostname, so a deployment domain must be the page's own host. Localhost works for development.
- **YouTube:** videos with embedding disabled by the owner, or private/removed videos, return an error that is shown to the user.
- **Vimeo:** password-protected and privacy-restricted videos cannot be embedded and show a clear error.
- **Dailymotion:** restricted or unavailable videos show a clear error.

## Known limitations
- Playback status for Twitch and Dailymotion is based on the events their SDKs expose. Some transitions (for example buffering) are not reported by those providers.
- Live channels that are offline are detected from Twitch's offline event only after the embed loads.
- Dailymotion does not document all error codes, so unrecognised codes show a generic message.
- A recognized URL is not proof of availability; the official player is the source of truth.
- Video titles and provider thumbnails are fetched through the configured metadata proxy and saved with watch history. If lookup is unavailable, the provider/type fallback title remains.

## Deployment
`npm run build` produces a static `dist/` folder. Serve it over HTTPS. For Twitch, the deployed hostname must match the page host the embed is served from. No environment variables are required for Phase 3.

## Phase 4 — User experience & personalization
StreamFree has no accounts, no sign-in and no cloud sync. Watch history stays in this browser. When a saved item needs a title or thumbnail, the app sends only its provider, media ID and content type to the configured proxy, which requests public metadata from that provider. It does not send the full URL or history list.

### What you can do
- **Watch history:** every opened link is recorded, newest first (capped at 50). Turn recording off in Settings.
- **Continue watching:** on-demand YouTube and Vimeo videos remember where you stopped and offer to resume. Finished videos are removed from the list. Live streams are never saved.
- **Favorites:** saved streams act as bookmarks. Clearing them is separate from clearing history.
- **Playlists:** create, rename and delete playlists (up to 50, with 200 items each). Reorder items, open them, add them to the queue, or play a whole playlist.
- **Playback queue:** add streams from any watch page. When a video ends, the next queued stream can start automatically (toggle in Settings).
- **Preferences:** resume playback, play next in queue, and record watch history. Each is saved on this device.
- **Clear and reset controls:** clear history, favorites, playlists, queue or saved positions individually; reset preferences; or delete all local data.
- **Backup and restore:** export everything to one JSON file you keep, and import it later. Imports are validated first and replace existing data only after you confirm.

### Storage design
- Lightweight data (preferences, playlists, queue, history, favorites, saved positions) is stored in `localStorage` under versioned keys. These collections are small and capped, so IndexedDB would add async complexity without a clear benefit. The storage layer can be switched to IndexedDB later without changing the stores.
- `src/storage/safeStorage.ts` is the single storage abstraction. It catches blocked, full and corrupt storage. Corrupt data is reset to defaults, and a copy is kept under a `:corrupt-backup` key so nothing is silently lost. The Settings page shows storage problems.
- Every stored value is re-validated on load and on import. Links are re-parsed with the same URL parser used everywhere else, so only supported public URLs enter the app, and unknown fields are dropped.

### Where the code lives
- `src/storage/safeStorage.ts`: storage adapter, status reporting, corrupt-data recovery.
- `src/personal/types.ts`: data types, defaults and size limits.
- `src/personal/validators.ts`: sanitisers used for storage reads and imports.
- `src/personal/logic.ts`: pure rules for playlists, queue and resume positions (unit tested).
- `src/personal/usePersonalStore.ts`: playlists, queue, saved positions and preferences.
- `src/personal/dataTransfer.ts`: export and import file format.
- `src/personal/recordOpened.ts`: the one place history is written, so the history preference is always respected.
- `src/store/useAppStore.ts`: history, favorites and theme (same storage key as before, so existing data is kept).
- `src/components/ContinueWatching.tsx`, `QueuePanel.tsx`, `PersonalActions.tsx`, `src/features/PlaylistsPage.tsx`, `src/features/SettingsPage.tsx`.

### Resume support by provider
| Provider | Resume | Notes |
|---|---|---|
| YouTube | Yes | Uses the IFrame API `start` parameter and `getCurrentTime()`. Progress is sampled every 2 seconds while playing. |
| Vimeo | Yes | Uses the Player SDK `timeupdate` event and `setCurrentTime()`. |
| Twitch | No | Live channels have no resume position. Resume for VODs is not implemented; it would need a position API that has been verified against Twitch's current embed documentation. |
| Dailymotion | No | Not tracked, since its SDK position API is not relied on here. |

Positions are saved at most every 5 seconds while playing, and again when the player is closed.

### Privacy notes
- Turning off **Resume playback** stops all position saving, and existing saved positions can be cleared.
- Turning off **Record watch history** stops new history entries. Existing entries stay until you clear them.
- Export files contain personal data in plain JSON. Store them carefully.

## Known limitations (Phase 4)
- Playlists and queues are per device. They do not sync between browsers, which is by design.
- Browser storage size limits apply. Settings shows a warning when storage is full.

## Phase 5 — Advanced player experience

### Feature availability by provider
Only controls a provider's documented API supports are shown. Features it cannot honour are hidden rather than faked.

| Feature | YouTube | Vimeo | Twitch | Dailymotion |
|---|---|---|---|---|
| Play / pause | Yes | Yes | Yes | Yes |
| Mute | Yes | Yes | Yes | Yes |
| Fullscreen (player container) | Yes | Yes | Yes | Yes |
| Theater mode | Yes | Yes | Yes | Yes |
| Keyboard shortcuts | Yes | Yes | Play/pause, mute, fullscreen, theater | Play/pause, mute, fullscreen, theater |
| Seek ±5 s / ±10 s | Yes (on-demand only) | Yes (on-demand only) | No | No |
| Playback speed | Yes (on-demand only) | Yes (on-demand only) | No | No |
| Buffering indicator | Yes | Yes | No | No |
| Picture-in-Picture | No | No | No | No |
| Quality selection | No | No | No | No |

**Picture-in-Picture is not offered.** The browser's PiP API works only on `<video>` elements. All four providers render inside cross-origin iframes, which the browser does not allow to be picture-in-picture. This is a platform limit, not a missing feature.

**Quality selection is not offered.** The providers' APIs do not guarantee that a requested quality will be used, so a quality menu would mislead users.

### Controls and shortcuts
| Key | Action |
|---|---|
| K or Space | Play or pause |
| J / L | Back or forward 10 seconds |
| ← / → | Back or forward 5 seconds |
| M | Mute or unmute |
| < / > | Slower or faster (YouTube and Vimeo) |
| T | Theater mode |
| F | Fullscreen |
| ? | Show or hide the shortcut list |

Shortcuts are ignored while typing in a text field, when a modifier key is held, or when focus is on a button, link or select (so Space still activates a focused control). The shortcut list shows only the keys the current provider responds to.

### Other changes
- **Fullscreen** applies to StreamFree's player container, not the provider iframe. This lets Twitch and Dailymotion go fullscreen, and keeps the StreamFree controls visible.
- **Theater mode** is a persisted preference (Settings › Playback & personalization). It widens the player and hides the details and notice panels.
- **Buffering** is a separate indicator. It no longer disables the controls, which Phase 3 did.
- **Retry:** errors offer "Try again", and a load that takes longer than 20 seconds shows a note with a retry option. Loading is not treated as failure.
- **Offline:** if the browser is offline, the player reports that and does not attempt to load.

### Code
- `src/player/shortcuts.ts`: key mapping, speed stepping and the shortcut reference (pure, unit tested).
- `src/components/ProviderPlayer.tsx`: controls, keyboard handling, fullscreen, retry and buffering state.
- `src/components/ShortcutHelp.tsx`: provider-aware shortcut list.
- `src/player/types.ts`: `PLAYBACK_RATES`, capability fields `speed` and `seek`, and the `normaliseRate` helper.

## Known limitations
- Twitch and Dailymotion have no speed, seek, resume or buffering controls in this version. Their position and rate APIs were not verified against current documentation.
- Vimeo buffering uses the `bufferstart` and `bufferend` events. Confirm those against the current Vimeo Player SDK event list before release.
- Playlists and queues are per device. They do not sync, by design.
- Browser storage size limits apply. Settings shows a warning when storage is full.

## Phase 6 — Search & content discovery
Search uses each platform's official API through a small server-side proxy. Provider credentials never reach the browser.

### Architecture
```
Browser (Vite app) ──GET /api/search|featured|metadata──▶ Search proxy (server/discoveryProxy.mjs) ──▶ YouTube / Twitch / Vimeo / Dailymotion APIs
        ▲                                             │ holds keys, validates, caches, rate limits
        └──────────── normalised, re-validated results ┘
```
- The app knows only `VITE_SEARCH_PROXY_URL`, a public address. If it is unset, search is disabled and metadata titles cannot be resolved; the rest of the app still works with fallback titles.
- Metadata requests contain the provider, validated media ID and content type only. The proxy constructs provider URLs itself, returns a bounded title and an HTTPS thumbnail, and caches the result.
- Each result is re-validated in the browser. Its URL must pass the same URL parser used for pasted links, the provider must match, and thumbnails must be https.

### Running locally
```bash
# Terminal 1: the proxy (Twitch metadata needs credentials; YouTube, Vimeo and Dailymotion use public metadata endpoints)
ALLOWED_ORIGIN=http://localhost:5173 YOUTUBE_API_KEY=... node server/discoveryProxy.mjs

# Terminal 2: the app
echo "VITE_SEARCH_PROXY_URL=http://localhost:8787" > .env.local
npm run dev
```
Run `node --version` first. The proxy uses built-in `fetch` and needs Node 20 or later.

### Provider credentials
| Provider | Server variable | Used for | Notes |
|---|---|---|---|
| YouTube | `YOUTUBE_API_KEY` (+ optional `YOUTUBE_REGION`) | Search and most-popular list | Search costs 100 quota units per request; the default daily quota is limited, so caching matters. |
| Twitch | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | Channel search and live streams | App access token is fetched with the client-credentials flow and reused until it expires. |
| Vimeo | `VIMEO_ACCESS_TOKEN` | Video search | Search only; no trending list is offered. |
| Dailymotion | none | Video search | Public endpoint. Field names should be checked against the current API reference. |

Providers without credentials return a clear "not configured" response for their results only. Other providers still work.

### What the proxy protects
- Only GET requests are accepted. Requests from any origin other than `ALLOWED_ORIGIN` are refused, and it is never set to `*`.
- Queries are limited to 100 characters with no control characters. Limits are 1–20 results. Unknown providers and parameters are rejected.
- Result URLs and metadata requests are built only from IDs that match each provider's format. Thumbnails must be https.
- Each client address gets 30 requests per minute. Responses are cached for 5 minutes, which reduces quota use.
- Upstream error bodies and keys are never returned. Quota and auth failures are reported as temporarily unavailable.

### What the browser does
- Sends only the query, provider and limit. It sends no cookies and no referrer.
- Caches results for 5 minutes in memory, and times out after 10 seconds.
- "All" searches every provider in parallel, interleaves the results so no provider dominates, and reports any that failed.
- Search history is stored on the device with the other personal data. Suggestions come from that local history and do not send any request.

### Features
- **Unified search** across all four platforms, with a platform filter.
- **Content categories** (All, Videos, Live, Clips), filtered in the browser from the results.
- **Trending** for YouTube and Twitch, from their official popular and live lists.
- **Search history and suggestions**, with a "Clear searches" option in Settings.
- Results open in the watch page and can be added to the queue.
- The top bar search and the sidebar both open the search page.

### Testing
- `server/discoveryProxy.test.ts` tests validation, origin control, rate limiting, caching, Twitch token reuse, result normalisation and error hiding, using mocked upstream responses.
- `src/discovery/discovery.test.ts` tests result validation, proxy URL configuration, the client, and search history helpers.

**Important:** the sandbox used to build this phase cannot reach the provider APIs, so no live search has been run. The upstream requests follow each provider's documented endpoints, but they must be confirmed against live responses and the current documentation before release. The Dailymotion field names are the least certain.

## Known limitations (Phase 6)
- Search needs the proxy running (locally) or deployed (Phase 9). Without it, search is disabled and the app still works.
- Trending is not offered for Vimeo or Dailymotion, because this build has no verified official list for them.
- Results come from each provider's own ranking. StreamFree does not add ads, rank by popularity, or filter by region beyond YouTube's trending region.
- The proxy's rate limit uses the connection's address. Behind a load balancer, it needs configuration to read the real client address (Phase 9).
- The proxy keeps its cache and rate-limit counters in memory, so they reset on restart and do not share across instances.

## Phase 7 — Premium UI and interactions

### What changed
- **Toast notifications** replace the inline status messages for actions such as queueing, saving to a playlist, renaming, exporting, importing and clearing data. They appear bottom-right (full width on phones), announce through a polite live region, and dismiss automatically (errors stay longer). Up to three are shown at once. Toasts are held in memory only and never stored.
- **Form errors stay inline** next to their inputs, because they relate to a field the user is editing.
- **Quick actions** on the home page: Search, Playlists, Favorites and Live, each with a live count from the user's own data.
- **Sidebar count badges** for saved favorites and playlists. Badges appear only when the count is above zero.
- **Navigation focus:** each route change moves focus to the page content, and a "Skip to content" link appears on keyboard focus.
- **Microinteractions:** buttons and cards give a subtle press response, and cards and quick actions lift on hover. Page content fades in on each route change.
- **Reduced motion:** a global rule shortens all animations and transitions when the operating system asks for reduced motion. Spinners then stop animating, but the loading text remains.
- **Branding and footer** updated to Phase 7.

### Accessibility checks carried out in code
- The document language is set, and the main landmark has an id for the skip link.
- Sidebar navigation has labelled landmarks, and the active page is marked by the router's current-page state.
- Icon-only buttons have text labels. Toast dismiss buttons are labelled.
- Focus rings use a visible outline for keyboard users.

### Testing
- `src/lib/toast.test.ts` covers the toast rules: tones, the on-screen limit, automatic dismissal, and manual dismissal.
- The route smoke tests cover the skip link, quick-action counts, a real queue click producing a toast, and sidebar badges.

**Not verified visually.** The sandbox used to build this phase could not download a headless browser, so layouts, contrast and motion have not been checked on screen. Test the home page, watch page, search and settings on a phone-width screen and in light and dark themes before release.

## Known limitations (Phase 7)
- Only the features above are included. Some items in the roadmap, such as a fully redesigned dashboard, depend on visual review that could not be done here.
- Contrast ratios have not been measured with a tool. The palette is unchanged from earlier phases, and the light theme has had less attention than the dark theme.
- Toasts for successful bulk actions use short messages. Long-running operations such as search still use their own loading states.

## Next phase
Phase 8: security, performance and optimisation (input and URL validation review, dependency review, React performance, lazy-loaded routes, memory-leak review, cross-browser and mobile testing, and unit and integration coverage).

## Phase 8 — Security, performance and testing

### Dependency review
- `npm audit --omit=dev` reported two moderate advisories in `react-router-dom` 6.x. Both fixes required 7.x. The app was upgraded to `react-router-dom` 7.18.7. Its public API for this app (routes, links, hooks) is unchanged, and the full test suite passes. The audit now reports 0 vulnerabilities.
- The first advisory is an open redirect that needs a user-controlled path. Every navigation in this app is built from constants or `watchPath(...)`. The second is in server-side rendering, which the app does not use. The upgrade was still applied.
- Runtime dependencies are `react`, `react-dom`, `react-router-dom`, `zustand` and `lucide-react`. Dev-only tooling is Vite, Vitest, jsdom and type definitions.

### Input and data validation
- **Pasted links and search results** are validated before use. Provider links must match supported hosts and ID formats; direct media links are limited to HTTPS MP4/MP3 file paths.
- **Search results** are re-validated in the browser: the provider must match, the URL must parse, and thumbnails must be https.
- **Stored data and imports** are re-validated on every load and every import. Unknown fields are dropped, text is length-capped, and control characters are stripped from search terms.
- **Import files** are capped at 2 MB before parsing, and a tampered file is rejected without changing current data.
- **No raw HTML rendering.** The codebase has no `innerHTML`, `dangerouslySetInnerHTML` or `eval`. All text is rendered through React, which escapes it.
- **Storage** is checked for corrupt JSON before it reaches the state store. Corrupt values are backed up, not silently overwritten.

### Secrets and configuration
- The only `VITE_` variable is `VITE_SEARCH_PROXY_URL`, a public address. A build check confirmed that no provider key, client secret or token appears in the production bundle.
- Provider credentials are read only by `server/discoveryProxy.mjs`. The proxy's own requests and responses never expose them.

### Content Security Policy (production builds)
A `Content-Security-Policy` meta tag is injected into `dist/index.html` only:
- **Scripts** may load from self and the four provider script hosts only.
- **Frames** may load from the provider player hosts only.
- **Requests from the page** may go to self, the proxy's origin, and HTTPS destinations for user-pasted direct media files.
- **Objects are blocked**, and **base URI and form targets** are restricted to self.
- **Styles** allow inline styles (React uses them) and Google Fonts.

**Verify before release.** The provider host lists were taken from the players' documented embed URLs. The YouTube and Twitch SDKs can load additional script or frame hosts that are not documented, and these would be blocked. A blocked host shows as a silent player load failure. Check the browser console on each provider after deploying, and add any host it reports. Browsers ignore `frame-ancestors` and `report-uri` in meta tags, so set those as HTTP headers on the host (Phase 9).

### Performance
- **Lazy routes:** Settings, Search, Playlists, History, Favorites and Live now load as separate chunks. Measured sizes: Settings 13.5 KB, Search 11.4 KB, Playlists 6.3 KB, Library pages 3.0 KB.
- **Main bundle:** 274 KB → 260 KB raw, 83 KB → 82 KB gzipped. Most of what remains is React, the router, state and icons, which every page needs.
- **Not profiled:** React rendering was not measured with a profiler, and no component memoisation was added without evidence. Zustand selectors are narrow, so updates stay local.

### Memory leaks reviewed
- Player: event listeners, timers, the YouTube progress ticker, and the player instance are cleared on unmount or media change. Late callbacks are ignored.
- Keyboard and fullscreen listeners are removed on unmount.
- Search requests are aborted when the query changes or the page unmounts.
- In-memory caches are bounded: 100 entries on the client, 300 on the proxy.
- **Fixed:** the proxy's per-client rate table grew without limit. It now prunes stale clients when it reaches 10,000 entries. A test confirms it stays bounded.

### Mobile and accessibility
- Touch screens get 44px targets for icon buttons, outline buttons and chips.
- **Fixed:** the fullscreen button is hidden where the browser reports fullscreen as unavailable, which includes iPhone Safari for non-video elements.
- The viewport meta tag and the `lang` attribute were already set.

### Testing
- **191 tests** pass across 15 files, including:
  - a round-trip integration test (export, delete, import, and rejection of a tampered backup) using the real stores and no mocks
  - proxy tests for validation, origin control, rate limiting, caching, token reuse, error hiding and table pruning
  - route smoke tests that render the real app, including lazily loaded pages
- **Coverage** (`npm run test:coverage`): 72.9% of statements, 76.5% of branches, 60.1% of functions. Lower coverage is in the page components, which are tested through the smoke tests rather than in isolation.

### Not done in this phase
- **Cross-browser testing** (Chrome, Firefox, Safari, Edge) needs a real browser and was not possible in this environment.
- **Live provider tests** need credentials and network access, which this environment does not have.
- **Visual and mobile testing** on real devices is still needed.
- **Error logging** belongs with deployment in Phase 9. The proxy logs error types only, not messages.

## Phase 9 — Production and deployment

Full instructions are in [DEPLOYMENT.md](DEPLOYMENT.md). This phase adds:

- **`render.yaml`**: a Blueprint for the static web app and the search proxy, with secrets marked `sync: false`.
- **`Dockerfile.proxy`**: a container image for the proxy on other hosts.
- **Platform port support**: the proxy listens on `PORT`, which platforms set, and exposes `/healthz` for health checks.
- **Error boundary**: a render error shows a recovery screen instead of a blank page.
- **Error reporting**: uncaught errors and unhandled rejections are sanitised (URLs and email addresses removed, query strings dropped, capped length) and sent only if `VITE_ERROR_REPORT_URL` is set, at most 10 per session.
- **Release gate**: `npm run release:check` runs typecheck, tests, the production build, dependency audit, and checks the output for the CSP, absence of credentials, and absence of source maps.
- **Security headers** for the web app: `frame-ancestors`, `Permissions-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `Strict-Transport-Security`, and long-lived caching for hashed assets.

**Not done here:** deploying to a live host, configuring a real domain, running live provider tests, and cross-browser and device testing. These need access this environment does not have. The release checklist in DEPLOYMENT.md covers them.
