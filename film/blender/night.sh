#!/usr/bin/env bash
# Chama Line 3D stills, laptop night (RENDER-NIGHT.md). Start at 22:00; everything is over by the 00:50 hard stop.
#   bash film/blender/night.sh                 all 13 stills in priority order (skips those already in film/blender/out)
#   bash film/blender/night.sh a-back b-plate  only these
set -u
cd "$(git rev-parse --show-toplevel)"
B="${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.0/blender.exe}"
LOCK=C:/Users/phant/Desktop/hackathons-jan/film-studio/lock.sh
RSTOP="${RSTOP:-00:42}"     # last moment a still may END (render_layers.py skips any still that would end later)
KILL="${KILL:-00:44}"       # Blender is stopped here whatever happens
HARD="${HARD:-00:50}"       # the post step is skipped if it cannot finish by now

at() { local t; t=$(date -d "$(date +%F) $1" +%s); [ "$t" -le "$(date +%s)" ] && t=$(date -d "tomorrow $1" +%s); echo "$t"; }

bash "$LOCK" take chama-3d
trap 'bash "$LOCK" drop chama-3d' EXIT
echo "$(date +%H:%M:%S) night start; free memory: $(powershell.exe -NoProfile -Command '[math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1MB,1)' 2>/dev/null) GB"

left=$(( $(at "$KILL") - $(date +%s) ))
timeout --kill-after=30 "$left" "$B" -b --factory-startup --python-exit-code 1 \
  -P film/blender/render_layers.py -- --stop "$RSTOP" "$@"
echo "$(date +%H:%M:%S) blender exit $?"

if [ $(( $(at "$HARD") - $(date +%s) )) -gt 300 ]; then
  python film/blender/blur_layers.py final film/blender/out film/hf/assets/3d
  echo "$(date +%H:%M:%S) post done"
else
  echo "$(date +%H:%M:%S) post skipped (less than 5 min to $HARD): run it tomorrow:"
  echo "  python film/blender/blur_layers.py final film/blender/out film/hf/assets/3d"
fi
cat film/blender/out/skipped.txt 2>/dev/null | sed 's/^/for the January redo night: /'
