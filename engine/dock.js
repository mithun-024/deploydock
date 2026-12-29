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

export async function connectDock({ operator } = {}) {
  const identity = await new STS(options).getCallerIdentity({})
  if (identity.Arn.endsWith(':root')) throw Error('Use a non-root AWS profile')
  if (operator && !(identity.Arn.startsWith('arn:aws:iam::') &&
      identity.Arn.includes(':user/') && identity.Arn.endsWith('/' + operator))) {
    throw Error('Unexpected AWS operator')
  }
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
  let historyCache = new Map()
  async function releases() {
    const files = await store.list('history/')
    const next = new Map()
    for (const file of files.sort((a, b) => b.LastModified - a.LastModified)) {
      const cached = historyCache.get(file.Key)
      const manifest = cached && cached.etag === file.ETag
        ? cached.manifest
        : await history(file.Key.slice(8, -5))
      next.set(file.Key, { etag: file.ETag, manifest })
    }
    historyCache = next
    return [...next.values()].map(entry => entry.manifest)
  }
  async function activeRelease() {
    const { FunctionCode } = await cf.getFunction({ Name: name, Stage: 'LIVE' })
    const code = Buffer.from(FunctionCode).toString()
    return /var release = '([a-f0-9]{32})'/.exec(code)?.[1] ?? null
  }
  async function execute(command, arg, report = () => {}, releaseId) {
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
      const id = releaseId ? checkId(releaseId) : randomUUID().replaceAll('-', '')
      const result = await builds.startBuild({
        projectName: name,
        idempotencyToken: id,
        environmentVariablesOverride: [
          { name: 'REVISION', value: arg },
          { name: 'RELEASE', value: id },
        ],
      })
      report({ type: 'build', id: result.build.id, release: id })
      for (let i = 0; i < 330; i++) {
        const {
          builds: [build],
        } = await builds.batchGetBuilds({ ids: [result.build.id] })
        report({ type: 'phase', build })
        if (build.buildStatus !== 'IN_PROGRESS') {
          if (build.buildStatus === 'SUCCEEDED') report({ type: 'validate' })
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
      report({ type: 'publish' })
      const updated = await cf.updateFunction({
        Name: name,
        IfMatch: initial.ETag,
        FunctionConfig: initial.FunctionSummary.FunctionConfig,
        FunctionCode: Buffer.from(router(manifest.id, manifest.mode)),
      })
      await cf.publishFunction({ Name: name, IfMatch: updated.ETag })
      report({ type: 'verify', url })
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
    return manifest
  }
  return { name, url, repository, mode, releases, activeRelease, execute }
}
