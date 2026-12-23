import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = name => readFileSync('iam/' + name, 'utf8')
const policy = JSON.parse(read('provision-day1.json'))
const boundary = JSON.parse(read('build-boundary.json'))
const name = 'deploydock-day1-123456789012'
const role = 'arn:aws:iam::123456789012:role/' + name
const actions = p => p.Statement.flatMap(s => s.Action)
const byAction = a => policy.Statement.filter(s => [s.Action].flat().includes(a))

test('no deployment, delete, or unrestricted service permissions', () => {
  assert.ok(JSON.stringify(policy).length <= 6144)
  for (const a of actions(policy)) {
    assert.doesNotMatch(a, /\*|:Delete|:StartBuild|:PutObject|:GetObject|:UpdateFunction|:Attach|:CreatePolicy|:PutRolePermissionsBoundary/)
  }
  for (const s of policy.Statement) {
    assert.equal(s.Effect, 'Allow')
    if ([s.Resource].flat().includes('*')) {
      for (const a of [s.Action].flat()) assert.match(a, /^(logs:DescribeLogGroups|cloudfront:(CreateFunction|CreateDistribution|CreateOriginAccessControl|ListCachePolicies))$/)
    }
  }
})
test('one role, mandatory boundary and CodeBuild-only passing', () => {
  for (const a of actions(policy).filter(a => a.startsWith('iam:'))) {
    for (const s of byAction(a)) assert.equal(s.Resource, role)
  }
  for (const a of ['iam:CreateRole','iam:PutRolePolicy']) {
    assert.equal(byAction(a)[0].Condition.ArnEquals['iam:PermissionsBoundary'], 'arn:aws:iam::123456789012:policy/DeployDockDay1BuildBoundary')
  }
  assert.equal(byAction('iam:PassRole')[0].Condition.StringEquals['iam:PassedToService'], 'codebuild.amazonaws.com')
  assert.match(read('day1_override.tf'), /permissions_boundary = .*policy\/DeployDockDay1BuildBoundary"/)
})
test('build boundary only allows staging writes and build log streams', () => {
  assert.deepEqual(actions(boundary).sort(), ['logs:CreateLogStream','logs:PutLogEvents','s3:PutObject'])
  assert.equal(boundary.Statement[0].Resource, 'arn:aws:s3:::' + name + '/stage/*')
  assert.equal(boundary.Statement[1].Resource, 'arn:aws:logs:us-east-1:123456789012:log-group:/aws/codebuild/' + name + ':log-stream:*')
})
