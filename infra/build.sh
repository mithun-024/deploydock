set -eu
echo "$REVISION" | grep -Eq '^[a-f0-9]{40}$'
echo "$RELEASE" | grep -Eq '^[a-f0-9]{32}$'
export GIT_TERMINAL_PROMPT=0
git init source
cd source
git fetch --no-tags --depth=1 "https://github.com/$REPO.git" "$REVISION"
git checkout --detach FETCH_HEAD
test "$(git rev-parse HEAD)" = "$REVISION"
if [ "$MODE" = vite ]; then
  npm ci --no-audit --no-fund
  npm run build
  out=dist
else
  out=public
fi
test -s "$out/index.html"
test ! -L "$out"
test -z "$(find "$out" -type l -print -quit)"
aws s3 cp "$out/" "s3://$BUCKET/stage/$RELEASE/" --recursive --no-follow-symlinks --only-show-errors
