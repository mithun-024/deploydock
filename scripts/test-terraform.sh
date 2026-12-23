#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export CHECKPOINT_DISABLE=1
terraform -chdir=infra fmt -check -recursive
terraform -chdir=infra providers
sh -n infra/build.sh
mkdir -p .local
tmp=$(mktemp -d .local/inputs.XXXXXX)
trap 'rm -f "$tmp/inputs.tf" "$tmp/build.sh" "$tmp/inputs.tftest.hcl"; rmdir "$tmp"' EXIT
cp infra/inputs.tf infra/build.sh tests/inputs.tftest.hcl "$tmp/"
echo "Testing provider-independent inputs and buildspec only"
terraform -chdir="$tmp" validate -no-color
terraform -chdir="$tmp" test -no-color
