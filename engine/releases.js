import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const template = readFileSync(
  new URL('../infra/router.js', import.meta.url),
  'utf8',
)
export const digest = (body) => createHash('sha256').update(body).digest('hex')

export function checkId(id) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw Error('Expected a release ID')
  return id
}

export function router(id, mode) {
  checkId(id)
  if (!['static', 'vite'].includes(mode)) throw Error('Invalid mode')
  return template
    .replace("'UNPUBLISHED'", "'" + id + "'")
    .replace('spa = false', 'spa = ' + (mode === 'vite'))
}

export async function seal(store, build) {
  const { id, status, mode, revision } = build
  checkId(id)
  if (status !== 'SUCCEEDED' || !/^[a-f0-9]{40}$/.test(revision))
    throw Error('Incomplete build')
  router(id, mode)
  const prefix = 'stage/' + id + '/'
  const files = await store.list(prefix)
  if (
    files.length > 1000 ||
    files.reduce((n, f) => n + f.Size, 0) > 50 * 1024 * 1024
  )
    throw Error('Site exceeds 1000 files or 50 MiB')
  if (!files.some((f) => f.Key === prefix + 'index.html' && f.Size))
    throw Error('Missing index.html')
  const hashes = {}
  for (const file of files) {
    const path = file.Key.slice(prefix.length)
    if (
      !file.Key.startsWith(prefix) ||
      !path.split('/').every((p) => /^[a-zA-Z0-9_~-][a-zA-Z0-9_.~-]*$/.test(p))
    )
      throw Error('Unsupported output path')
    const { body, type } = await store.read(file.Key, file.ETag)
    await store.create('releases/' + id + '/' + path, body, type)
    hashes['/' + path] = digest(body)
  }
  const manifest = { ...build, hashes, created: new Date().toISOString() }
  await store.create(
    'history/' + id + '.json',
    JSON.stringify(manifest),
    'application/json',
  )
  return manifest
}

export async function verify(url, manifest, fetcher = fetch) {
  const paths = Object.keys(manifest.hashes)
  const checks = [
    '/index.html',
    ...['.js', '.css']
      .map((ext) => paths.find((p) => p.endsWith(ext)))
      .filter(Boolean),
  ]
  if (manifest.mode === 'vite') checks.push('/flight/check')
  for (const path of checks) {
    const expected = manifest.hashes[path] ?? manifest.hashes['/index.html']
    const response = await fetcher(
      url + (path === '/index.html' ? '/' : path),
      { redirect: 'error', signal: AbortSignal.timeout(10000) },
    )
    if (
      !response.ok ||
      digest(Buffer.from(await response.arrayBuffer())) !== expected
    )
      throw Error('Release mismatch at ' + path)
  }
}
