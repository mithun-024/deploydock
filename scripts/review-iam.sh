#!/bin/sh
# Render only for the intended IAM user. Never create or attach a policy.
set -eu
cd "$(dirname "$0")/.."
umask 077
export AWS_PAGER=""
arn=$(aws sts get-caller-identity --profile deploydock --region us-east-1 --query Arn --output text)
case "$arn" in
  arn:aws:iam::*:user/deploydock-dev|arn:aws:iam::*:user/*/deploydock-dev) ;;
  *) echo 'Expected IAM user deploydock-dev. Stopping.' >&2; exit 1 ;;
esac
account=$(printf '%s' "$arn" | cut -d: -f5)
printf '%s\n' "$account" | grep -Eq '^[0-9]{12}$'
mkdir -p .local
out=$(mktemp -d .local/iam-review.XXXXXX)
echo "Drafts for review in $out"
failed=0
for name in provision-day1 build-boundary; do
  sed "s/123456789012/$account/g" "iam/$name.json" > "$out/$name.json"
  echo "IAM Access Analyzer findings for $name"
  if aws accessanalyzer validate-policy --region us-east-1 --profile "${REVIEW_PROFILE:-deploydock}" \
    --policy-type IDENTITY_POLICY --policy-document "file://$out/$name.json" \
    --output json --query 'findings[].{severity:findingType,code:issueCode,detail:findingDetails}' > "$out/$name.findings.json"; then
    cat "$out/$name.findings.json"
    node -e 'process.exit(JSON.parse(require("fs").readFileSync(process.argv[1])).length ? 1 : 0)' "$out/$name.findings.json" || failed=1
  else
    failed=1
  fi
done
exit "$failed"
