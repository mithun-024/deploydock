import { readFile, readdir } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import { router, seal, verify } from '../engine/releases.js'

const id = 'b'.repeat(32)
const dist = 'fixture/dist/'
const files = new Map()
for (const item of await readdir(dist, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!item.isFile()) continue
  const file = item.parentPath + '/' + item.name
  const relative = file.replace(/^fixture\/dist\/+/, '')
  files.set('stage/' + id + '/' + relative, await readFile(file))
}
const manifest = await seal(
  {
    async list() {
      return [...files].map(([Key, body]) => ({ Key, Size: body.length }))
    },
    async read(key) {
      return { body: files.get(key) }
    },
    async create(key, body) {
      assert.ok(!files.has(key))
      files.set(key, body)
    },
  },
  { id, mode: 'vite', revision: '1'.repeat(40), status: 'SUCCEEDED' },
)

const handler = runInNewContext(router(id, 'vite') + ';handler')
const get = async (uri) => {
  const path = handler({ request: { uri } }).uri.slice(1)
  return files.has(path)
    ? new Response(files.get(path))
    : new Response(null, { status: 404 })
}
await verify('', manifest, get)
const html = await (await get('/flight/check')).text()
const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1])
assert.ok(
  assets.some((p) => p.endsWith('.css')) &&
    assets.some((p) => p.endsWith('.js')),
)
for (const path of assets) {
  const response = await get(path)
  assert.equal(response.status, 200)
  assert.ok(!(await response.text()).includes('<!doctype html>'))
}
assert.equal((await get('/assets/missing.js')).status, 404)
console.log('Local release verified at / and /flight/check with', assets)
