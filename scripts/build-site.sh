#!/usr/bin/env bash
# Builds every project into _site/ for GitHub Pages.
#  - Projects with a package.json "build" script (React/Vite, Angular, …): npm ci → npm test → npm run build → dist/
#  - Older static projects (no build script): copied as they are.
# Usage: scripts/build-site.sh [project-id …]   (no arguments = all projects)
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf _site && mkdir -p _site
cp index.html .nojekyll _site/
cp -r _ofis _site/_ofis

projects=("$@")
if [ ${#projects[@]} -eq 0 ]; then
  for d in */; do
    d=${d%/}
    case "$d" in _*|scripts|node_modules) continue ;; esac
    projects+=("$d")
  done
fi

for p in "${projects[@]}"; do
  echo "::group::$p"
  if [ -f "$p/package.json" ] && node -e "process.exit(require('./$p/package.json').scripts?.build ? 0 : 1)"; then
    (cd "$p" && npm ci --no-audit --no-fund && npm test --if-present && npm run build)
    [ -f "$p/dist/index.html" ] || { echo "::error::$p: npm run build must write dist/index.html"; exit 1; }
    cp -r "$p/dist" "_site/$p"
  else
    mkdir -p "_site/$p" && cp -r "$p"/. "_site/$p/"
  fi
  echo "::endgroup::"
done
echo "Site ready: $(ls _site | tr '\n' ' ')"
