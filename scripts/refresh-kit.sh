#!/usr/bin/env bash
set -euo pipefail
ref=${1:?Supply a Banneret Hub release tag or full commit SHA}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git -C "$tmp" init -q
git -C "$tmp" fetch -q --depth 1 https://github.com/CoreosG/banneret-hub.git "$ref"
kit=packages/banneret-plugin-kit
profiles=$(git -C "$tmp" ls-tree -r --name-only FETCH_HEAD "$kit/src/providerProfile" |
  sed "s|^$kit/||" | grep -v '\.test\.ts$')
for path in src/{index,tasks,memory,company,setupAdapter}.ts checker/{cli,checks}.mjs $profiles; do
  mkdir -p "$tmp/kit/$(dirname "$path")"
  git -C "$tmp" show "FETCH_HEAD:$kit/$path" > "$tmp/kit/$path"
done
git -C "$tmp" show FETCH_HEAD:LICENSE > "$tmp/kit/LICENSE"
git -C "$tmp" rev-parse FETCH_HEAD > "$tmp/kit/REVISION"
cp -R "$tmp/kit/." vendor/kit/
