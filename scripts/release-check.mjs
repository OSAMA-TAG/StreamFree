#!/usr/bin/env node
/**
 * Release gate. Runs the checks a release must pass and inspects the production output.
 * Exit code is non-zero if anything fails, so this can run in CI.
 *
 *   npm run release:check
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const failures = []
const notes = []

function run(label, command) {
  process.stdout.write(`\n▶ ${label}\n`)
  const result = spawnSync(command, { shell: true, stdio: 'inherit' })
  if (result.status !== 0) failures.push(`${label} failed (exit ${result.status})`)
}

function walk(dir) {
  const files = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) files.push(...walk(path))
    else files.push(path)
  }
  return files
}

run('TypeScript', 'npx tsc -b')
run('Tests', 'npm test')
run('Production build', 'npm run build')

const distIndex = join('dist', 'index.html')
if (!existsSync(distIndex)) {
  failures.push('dist/index.html is missing')
} else {
  const html = readFileSync(distIndex, 'utf8')
  if (!html.includes('http-equiv="Content-Security-Policy"')) failures.push('Content-Security-Policy meta tag is missing from dist/index.html')
  if (!html.includes("object-src 'none'")) failures.push("CSP does not block objects (object-src 'none')")
  if (html.includes("'unsafe-eval'")) failures.push("CSP allows 'unsafe-eval'")

  const files = walk('dist')
  const secretPattern = /YOUTUBE_API_KEY|TWITCH_CLIENT_SECRET|VIMEO_ACCESS_TOKEN|SECRET-YT/
  for (const file of files) {
    if (!/\.(js|css|html|json|txt)$/.test(file)) continue
    if (secretPattern.test(readFileSync(file, 'utf8'))) failures.push(`credential-like text found in ${file}`)
  }
  if (files.some((f) => f.endsWith('.map'))) failures.push('source maps are present in dist/ (they expose source code)')
  if (!process.env.VITE_SEARCH_PROXY_URL) notes.push('VITE_SEARCH_PROXY_URL was not set for this build, so search will be disabled in the release.')
}

run('Dependency audit (production, high and above)', 'npm audit --omit=dev --audit-level=high')

process.stdout.write('\n──── release check ────\n')
for (const note of notes) process.stdout.write(`note: ${note}\n`)
if (failures.length) {
  for (const failure of failures) process.stdout.write(`FAIL: ${failure}\n`)
  process.exit(1)
}
process.stdout.write('PASS: all release checks succeeded.\n')
