import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import { router } from '../engine/releases.js'

const id = 'a'.repeat(32)
const handle = runInNewContext(router(id, 'vite') + ';handler')
const server = createServer(async (req, res) => {
  const request = handle({ request: { uri: req.url } })
  if (!request.uri) return res.writeHead(request.statusCode).end()
  const path = request.uri.slice(('/releases/' + id + '/').length)
  try {
    const body = await readFile('fixture/dist/' + path)
    const type = { html: 'text/html', js: 'text/javascript', css: 'text/css' }[
      path.split('.').pop()
    ]
    res.writeHead(200, { 'content-type': type }).end(body)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(0, '127.0.0.1')
await new Promise((resolve) => server.once('listening', resolve))
try {
  for (const path of ['/', '/flight/check']) {
    const { stdout } = await promisify(execFile)(
      process.env.CHROME || 'chromium',
      [
        '--headless',
        '--disable-gpu',
        '--dump-dom',
        'http://127.0.0.1:' + server.address().port + path,
      ],
      { timeout: 15000 },
    )
    assert.ok(
      stdout.includes('Site online') &&
        stdout.includes('<code>' + path + '</code>'),
    )
    console.log('React rendered', path)
  }
} finally {
  server.close()
}
