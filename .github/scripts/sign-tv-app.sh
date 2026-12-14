#!/usr/bin/env bash
# Signs the TV app (app/) at one commit for one channel and publishes the signature on the
# "signatures" branch as <channel>.json. Samsung and Fire TVs only take an update whose signature
# checks out (app/nxverify.js and WebTvActivity), and download its files from that exact commit.
#
#   sign-tv-app.sh beta|stable <commit>        (needs NEXUS_RELEASE_KEY and a full checkout)
set -euo pipefail
CH="$1"; C=$(git rev-parse "$2^{commit}")
V=$(git show "$C:app/version.json" | python3 -c "import json,sys;print(json.load(sys.stdin)['version'])")
T=$(mktemp -d); trap 'rm -rf "$T"; git worktree prune' EXIT
FILES=()
for f in index.html app.js style.css nxverify.js version.json; do
  if git show "$C:app/$f" > "$T/$f" 2>/dev/null; then FILES+=("$T/$f"); fi
done
node .github/scripts/sign-release.mjs --product tv-web --version "$V" --channel "$CH" --commit "$C" --out "$T/$CH.json" "${FILES[@]}"

git config user.name "Eoinknd16"; git config user.email "42419154+Eoinknd16@users.noreply.github.com"
for attempt in 1 2 3; do
  rm -rf "$T/sigs"
  if git fetch -q origin signatures 2>/dev/null; then
    git worktree add -q -B signatures "$T/sigs" FETCH_HEAD
  else
    git worktree add -q --detach "$T/sigs"
    (cd "$T/sigs" && git checkout -q --orphan signatures && git rm -rfq . && printf '%s\n' \
      'Signatures for the Nexus TV app. Written by the "Sign TV app" workflow; the TVs check them before using an update.' > README.md && git add README.md)
  fi
  cp "$T/$CH.json" "$T/sigs/$CH.json"
  (cd "$T/sigs" && git add "$CH.json" && git commit -qm "Sign TV app $V for $CH (${C:0:7})" && git push -q origin signatures) && break
  git worktree remove --force "$T/sigs"; sleep 3
done
echo "Signed TV app $V (${C:0:7}) for $CH." | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
