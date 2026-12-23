import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { checkId, router, seal, verify } from './releases.js'
import { CloudFront } from '@aws-sdk/client-cloudfront'
import { CodeBuild } from '@aws-sdk/client-codebuild'
import { S3 } from '@aws-sdk/client-s3'
import { STS } from '@aws-sdk/client-sts'

const options = { region: 'us-east-1' }
const s3 = new S3(options)
const cf = new CloudFront(options)
const builds = new CodeBuild(options)
const [command, arg] = process.argv.slice(2)

async function main() {
  const identity = await new STS(options).getCallerIdentity({})
  if (identity.Arn.endsWith(':root')) throw Error('Use a non-root AWS profile')
  if (command === 'check') return console.log('STS authenticated in us-east-1')
  const { name, url, repository, mode } = JSON.parse(
    execFileSync('terraform', ['-chdir=infra', 'output', '-json', 'dock']),
  )
  const bucket = { Bucket: name, ExpectedBucketOwner: identity.Account }
  const store = {
    async list(Prefix) {
      const page = await s3.listObjectsV2({ ...bucket, Prefix })
      if (page.IsTruncated) throw Error('Prefix exceeds 1000 entries')
      return page.Contents ?? []
    },
    async read(Key, IfMatch) {
      const obj = await s3.getObject({ ...bucket, Key, IfMatch })
      return {
        body: Buffer.from(await obj.Body.transformToByteArray()),
        type: obj.ContentType,
      }
    },
    async create(Key, Body, ContentType) {
      await s3.putObject({
        ...bucket,
        Key,
        Body,
        ContentType,
        IfNoneMatch: '*',
        CacheControl: 'no-cache',
      })
    },
  }
  const history = async (id) =>
    JSON.parse((await store.read('history/' + checkId(id) + '.json')).body)
  if (command === 'history') {
    const files = await store.list('history/')
    for (const f of files.sort((a, b) => b.LastModified - a.LastModified)) {
      const m = await history(f.Key.slice(8, -5))
      console.log(m.created, m.id, m.repository, m.revision)
    }
    return
  }
  if (!['deploy', 'rollback', 'verify'].includes(command))
    throw Error(
      'Use check, deploy <sha>, history, rollback <id> or verify <id>',
    )
  const initial = await cf.describeFunction({
    Name: name,
    Stage: 'DEVELOPMENT',
  })
  let manifest
  if (command === 'deploy') {
    if (!/^[a-f0-9]{40}$/.test(arg))
      throw Error('Supply a full trusted commit SHA')
    const id = randomUUID().replaceAll('-', '')
    const result = await builds.startBuild({
      projectName: name,
      idempotencyToken: id,
      environmentVariablesOverride: [
        { name: 'REVISION', value: arg },
        { name: 'RELEASE', value: id },
      ],
    })
    console.log('Build', result.build.id, 'Release', id)
    for (let i = 0; i < 330; i++) {
      const {
        builds: [build],
      } = await builds.batchGetBuilds({ ids: [result.build.id] })
      console.log(build.currentPhase, build.buildStatus)
      if (build.buildStatus !== 'IN_PROGRESS') {
        manifest = await seal(store, {
          id,
          mode,
          repository,
          revision: arg,
          status: build.buildStatus,
          build: build.id,
        })
        break
      }
      await sleep(5000)
    }
    if (!manifest) throw Error('Build polling timed out')
  } else manifest = await history(arg)
  if (manifest.repository !== repository || manifest.status !== 'SUCCEEDED')
    throw Error('Release unavailable')
  if (command !== 'verify') {
    const updated = await cf.updateFunction({
      Name: name,
      IfMatch: initial.ETag,
      FunctionConfig: initial.FunctionSummary.FunctionConfig,
      FunctionCode: Buffer.from(router(manifest.id, manifest.mode)),
    })
    await cf.publishFunction({ Name: name, IfMatch: updated.ETag })
    console.log('Published router, waiting for HTTPS verification', url)
  }
  for (let attempt = 0; ; attempt++) {
    try {
      await verify(url, manifest)
      break
    } catch (error) {
      if (attempt >= 24 || command === 'verify') throw error
      await sleep(5000)
    }
  }
  console.log('Verified', url, manifest.id)
}

main().catch((error) => {
  console.error(
    error.name === 'Error' && !error.$metadata ? error.message : error.name,
  )
  process.exitCode = 1
})
