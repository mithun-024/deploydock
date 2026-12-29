import { STS } from '@aws-sdk/client-sts'
import { connectDock } from './dock.js'

const [command, arg] = process.argv.slice(2)

async function main() {
  if (command === 'check') {
    const identity = await new STS({ region: 'us-east-1' }).getCallerIdentity({})
    if (identity.Arn.endsWith(':root')) throw Error('Use a non-root AWS profile')
    console.log('STS authenticated in us-east-1')
    return
  }
  const dock = await connectDock()
  if (command === 'history') {
    for (const m of await dock.releases()) console.log(m.created, m.id, m.repository, m.revision)
    return
  }
  const release = await dock.execute(command, arg, event => {
    if (event.type === 'build') console.log('Build', event.id, 'Release', event.release)
    if (event.type === 'phase') console.log(event.build.currentPhase, event.build.buildStatus)
    if (event.type === 'verify') console.log('Published router, waiting for HTTPS verification', event.url)
  })
  console.log('Verified', dock.url, release.id)
}

main().catch(error => {
  console.error(error.name === 'Error' && !error.$metadata ? error.message : error.name)
  process.exitCode = 1
})
