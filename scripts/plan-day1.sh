#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
export AWS_PROFILE=deploydock AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1 AWS_PAGER=""
export CHECKPOINT_DISABLE=1 TF_VAR_repository=mithun-024/deploydock-test-app TF_VAR_mode=vite
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
identity=$(aws sts get-caller-identity --query 'ends_with(Arn, `"/deploydock-dev"`)' --output text)
test "$identity" = True
if [ ! -f infra/day1_override.tf ]; then
  echo "Install the reviewed iam/day1_override.tf as infra/day1_override.tf for the new stack first." >&2
  exit 1
fi
terraform -chdir=infra init -input=false -lockfile=readonly
terraform -chdir=infra fmt -check
terraform -chdir=infra validate
mkdir -p .local
out=$(mktemp -d "$PWD/.local/day1-plan.XXXXXX")
if ! terraform -chdir=infra plan -input=false -no-color -out="$out/day1.tfplan" > "$out/plan.txt" 2> "$out/plan-errors.txt"; then
  echo "Plan failed. Inspect $out/plan-errors.txt locally." >&2
  exit 1
fi
terraform -chdir=infra show -json "$out/day1.tfplan" > "$out/plan.json"
node --input-type=module - "$out/plan.json" <<'JS'
import {readFileSync} from 'node:fs'
const plan = JSON.parse(readFileSync(process.argv[2]))
const changes = (plan.resource_changes ?? []).filter(r => r.mode === 'managed')
for (const r of changes) console.log(r.change.actions.join(', '), r.address)
if (changes.some(r => r.change.actions.some(a => !['create','no-op'].includes(a)))) {
  console.error('Plan includes changes beyond initial creation. Review before proceeding.')
  process.exitCode = 1
}
console.log('Created resources', changes.filter(r => r.change.actions.includes('create')).length)
JS
echo "Private saved plan and review files in $out"
echo "No apply performed."
