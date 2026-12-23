import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { router, seal, verify } from '../engine/releases.js'

const id = 'a'.repeat(32)
const build = {
  id,
  status: 'SUCCEEDED',
  revision: '1'.repeat(40),
  mode: 'vite',
}
const route = (path, mode = 'vite', release = id) =>
  runInNewContext(router(release, mode) + ';handler')({
    request: { uri: path },
  })
function storage(entries) {
  const objects = new Map()
  return {
    objects,
    list: async (prefix) =>
      entries.map((name) => ({ Key: prefix + name, Size: 1 })),
    read: async (key) => ({ body: Buffer.from(key) }),
    create: async (key, body) => {
      if (objects.has(key)) throw Error('Duplicate')
      objects.set(key, body)
    },
  }
}
test('viewer routing preserves assets and distinguishes static directories from SPA routes', () => {
  for (const path of ['/', '/foo', '/a/b/'])
    assert.equal(route(path).uri, '/releases/' + id + '/index.html')
  assert.equal(
    route('/a/b/', 'static').uri,
    '/releases/' + id + '/a/b/index.html',
  )
  assert.equal(
    route('/assets/main.js').uri,
    '/releases/' + id + '/assets/main.js',
  )
  for (const path of ['/../a', '/%2E%2e/x', '/%252e/x', '/a%2fb'])
    assert.equal(route(path).statusCode, 400)
  assert.throws(() => router('../', 'vite'))
})
test('failed or unsafe builds never receive history records', async () => {
  for (const files of [[], ['index.html', '../key'], ['index.html', '.env']]) {
    const store = storage(files)
    await assert.rejects(seal(store, build))
    assert.ok(!store.objects.has('history/' + id + '.json'))
  }
  await assert.rejects(
    seal(storage(['index.html']), { ...build, status: 'FAILED' }),
  )
  await assert.rejects(
    seal({ ...storage([]), list: async () => [{ Size: 60e6 }] }, build),
  )
})
test('release A → B → A selects immutable bytes and rejects stale responses', async () => {
  const store = storage(['index.html', 'assets/main.js', 'assets/main.css'])
  const a = await seal(store, build)
  const b = await seal(store, { ...build, id: 'b'.repeat(32) })
  await assert.rejects(seal(store, build), /Duplicate/)
  let active = a
  const get = async (path) =>
    new Response(store.objects.get(route(path, 'vite', active.id).uri.slice(1)))
  await verify('', a, get)
  active = b
  await assert.rejects(verify('', a, get), /mismatch/)
  await verify('', b, get)
  active = a
  await verify('', a, get)
})
