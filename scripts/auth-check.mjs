/**
 * Pre-flight for Google sign-in.
 *
 * Checks the things that actually break it — a blank secret, an AUTH_URL that
 * has drifted from the dev port, a malformed client id — and prints the exact
 * redirect URI to register. Run it after editing .env so a typo surfaces here
 * rather than as Google's "redirect_uri_mismatch" three clicks later.
 */
import { readFileSync } from 'node:fs'

const GREEN = '[32m'
const RED = '[31m'
const DIM = '[2m'
const RESET = '[0m'

function readEnv(path) {
  try {
    return Object.fromEntries(
      readFileSync(new URL(path, import.meta.url), 'utf8')
        .split('\n')
        .filter((line) => line.trim() && !line.trimStart().startsWith('#'))
        .map((line) => {
          const i = line.indexOf('=')
          return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^"|"$/g, '')]
        }),
    )
  } catch {
    return null
  }
}

const env = readEnv('../.env')
if (!env) {
  console.log(`${RED}x${RESET} No .env file — copy .env.example and fill it in.`)
  process.exit(1)
}

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
// The dev port is the source of truth for the redirect URI, so read it rather
// than assuming 3000.
const devPort = /-p\s+(\d+)/.exec(pkg.scripts.dev ?? '')?.[1] ?? '3000'

const checks = []
const ok = (label, detail) => checks.push([true, label, detail])
const bad = (label, detail) => checks.push([false, label, detail])

const id = env.AUTH_GOOGLE_ID ?? ''
id.endsWith('.apps.googleusercontent.com')
  ? ok('Client ID', `${id.slice(0, 26)}…`)
  : bad('Client ID', 'missing or malformed — expected …apps.googleusercontent.com')

const secret = env.AUTH_GOOGLE_SECRET ?? ''
if (!secret) {
  bad('Client secret', 'empty — paste it into .env')
} else if (!secret.startsWith('GOCSPX-')) {
  bad('Client secret', 'set, but does not look like a Google secret (GOCSPX-…)')
} else {
  ok('Client secret', 'present')
}

;(env.AUTH_SECRET ?? '').length >= 32
  ? ok('AUTH_SECRET', 'present')
  : bad('AUTH_SECRET', 'missing or too short — generate: openssl rand -base64 33')

const authUrl = env.AUTH_URL ?? ''
authUrl.endsWith(`:${devPort}`)
  ? ok('AUTH_URL', `${authUrl} matches dev port ${devPort}`)
  : bad('AUTH_URL', `${authUrl || '(unset)'} does not match dev port ${devPort}`)

;(env.DATABASE_URL ?? '').startsWith('postgres')
  ? ok('DATABASE_URL', env.DATABASE_URL.replace(/\/\/[^@]*@/, '//***@'))
  : bad('DATABASE_URL', 'missing')

for (const [pass, label, detail] of checks) {
  const mark = pass ? `${GREEN}v${RESET}` : `${RED}x${RESET}`
  console.log(`${mark} ${label.padEnd(14)} ${DIM}${detail}${RESET}`)
}

console.log(`\nRedirect URI to register (Google Cloud > Credentials > your OAuth client):`)
console.log(`  http://localhost:${devPort}/api/auth/callback/google`)

const failed = checks.filter(([pass]) => !pass).length
console.log(
  failed === 0
    ? `\n${GREEN}Ready${RESET} — start the dev server and sign in.`
    : `\n${failed} thing${failed === 1 ? '' : 's'} left to fix before sign-in works.`,
)
process.exit(failed === 0 ? 0 : 1)
