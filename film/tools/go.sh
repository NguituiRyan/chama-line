#!/usr/bin/env bash
# Commit only the named paths, push them, then start the matching render BY HAND (workflow_dispatch).
# A push starts nothing (house rule since 22 Dec 17:15). One kind of render per call.
# Before calling: cloud lock held, cloud-free.sh says FREE, expected runner-hours written in film/RUNS.md (10 h cap per film).
# usage: film/tools/go.sh "message" path [path...]
set -e; cd "$(git rev-parse --show-toplevel)"; M="$1"; shift
BL=""; K=0
for p in "$@"; do case "$p" in
  film/hf.render.json) W=film-hyperframes.yml; K=$((K+1));;
  film/upscale.json) W=film-upscale.yml; K=$((K+1));;
  film/*.blender.json) BL="$BL $p";;
esac; done
[ -n "$BL" ] && { W=film-blender.yml; K=$((K+1)); }
[ "$K" -gt 1 ] && { echo "go.sh: one render at a time. Name hf.render.json, upscale.json or blender configs, not several kinds."; exit 1; }
until mkdir .git/film.lock 2>/dev/null; do sleep 1; done; trap 'rmdir .git/film.lock' EXIT
git add -- "$@" 2>/dev/null; git commit -qm "$M" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- "$@" || echo "go.sh: nothing new to commit"
git push -q origin film 2>&1 | grep -v remote: || true
[ "$K" = 0 ] && { echo "go.sh: pushed; no render started (no render config named)"; exit 0; }
R=$(gh repo view --json nameWithOwner -q .nameWithOwner)
if [ "$W" = film-blender.yml ]; then gh workflow run "$W" -R "$R" --ref film -f configs="${BL# }"; else gh workflow run "$W" -R "$R" --ref film; fi
sleep 8
gh run list -R "$R" --workflow "$W" --event workflow_dispatch -L 1 --json databaseId,workflowName,status --jq '.[]|"\(.databaseId) \(.workflowName) \(.status)"'
