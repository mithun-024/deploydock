#!/bin/sh
# Publishes reviewed project sources only when the target has no refs.
set -eu
cd "$(dirname "$0")/.."
export GIT_TERMINAL_PROMPT=0
git config user.name >/dev/null
git config user.email >/dev/null
npm test
npm run integration
mkdir -p .local
for repo in deploydock-test-app deploydock; do
  url="https://github.com/mithun-024/$repo.git"
  refs=$(git ls-remote "$url")
  if [ -n "$refs" ]; then
    echo "$repo already contains refs. Skipping initialization."
    continue
  fi
  target=$(mktemp -d ".local/$repo.XXXXXX")
  if [ "$repo" = deploydock-test-app ]; then
    cp fixture/package.json fixture/package-lock.json fixture/index.html fixture/tsconfig.json "$target/"
    cp -R fixture/src "$target/src"
    printf 'node_modules/\ndist/\n.env*\n' > "$target/.gitignore"
  else
    # Explicit allowlist excludes credentials, state, plans and local artifacts.
    cp AGENTS.md README.md .gitignore package.json "$target/"
    [ ! -f package-lock.json ] || cp package-lock.json "$target/"
    for dir in docs engine tests scripts iam infra fixture; do mkdir -p "$target/$dir"; done
    cp docs/*.md "$target/docs/"
    cp engine/*.js "$target/engine/"
    cp tests/*.js tests/*.tftest.hcl "$target/tests/"
    cp scripts/*.sh "$target/scripts/"
    cp iam/*.json iam/*.md iam/*.tf "$target/iam/"
    cp infra/main.tf infra/inputs.tf infra/build.sh infra/router.js infra/.terraform.lock.hcl "$target/infra/"
    cp iam/day1_override.tf "$target/infra/"
    cp fixture/package.json fixture/package-lock.json fixture/index.html fixture/tsconfig.json "$target/fixture/"
    cp -R fixture/src "$target/fixture/src"
  fi
  git -C "$target" init -b main
  git -C "$target" add .
  git -C "$target" diff --cached --check
  git -C "$target" diff --cached --stat
  git -C "$target" commit -m "Initialize DeployDock Day 1 checkpoint"
  git -C "$target" remote add origin "$url"
  # Empty expected value prevents replacing a concurrently created main.
  git -C "$target" push --force-with-lease=refs/heads/main: origin HEAD:refs/heads/main
  git -C "$target" rev-parse HEAD
done
