#!/bin/sh
# Read-only remote checks. Terraform init and npm install write local dependencies.
set -eu
cd "$(dirname "$0")/.."
export AWS_PROFILE=deploydock AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1
export AWS_PAGER="" GIT_TERMINAL_PROMPT=0 CHECKPOINT_DISABLE=1
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
failed=0
sh scripts/test-terraform.sh
if root=$(aws sts get-caller-identity --profile "$AWS_PROFILE" --region "$AWS_REGION" \
  --query 'ends_with(Arn, `":root"`)' --output text); then
  case "$root" in
    False) echo "STS accepted the non-root deploydock identity in us-east-1" ;;
    *) echo "Expected a non-root identity" >&2; failed=1 ;;
  esac
else
  echo "STS check failed" >&2
  failed=1
fi
if terraform -chdir=infra init -input=false -no-color; then
  terraform -chdir=infra validate -no-color || failed=1
else
  failed=1
fi
# Anonymous access is required for the CodeBuild source, even if local Git is authenticated.
if refs=$(git -c credential.helper= -c http.extraHeader= ls-remote --symref --exit-code \
  https://github.com/mithun-024/deploydock-test-app.git HEAD); then
  printf 'Test app default branch and commit\n%s\n' "$refs"
else
  echo "Could not resolve a public test app HEAD" >&2
  failed=1
fi
if refs=$(git ls-remote --symref https://github.com/mithun-024/deploydock.git HEAD); then
  printf 'Platform repository reachable. %s\n' "${refs:-No HEAD yet.}"
else
  failed=1
fi
if [ "$failed" -ne 0 ]; then exit 1; fi
if [ -f package-lock.json ]; then npm ci --ignore-scripts; else npm install --ignore-scripts; fi
npm run dock -- check
echo "Preflight passed. No resources provisioned."
