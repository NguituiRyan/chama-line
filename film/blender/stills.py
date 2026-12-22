"""Chama Line film: cloud entry for the Blender stills (look-dev and finals).

film/tools/run_blender.py runs:  blender -b --factory-startup -P film/blender/stills.py -P film/tools/render_frames.py -- <still names>
Frame k (1-based) renders the k-th still name given after "--" (all 13 in sets.ORDER if none are given).
A frame_change_pre handler switches camera, layer modes, transparency and the tracked anchors for each still, so one
job renders any mix of stills from one Blender scene. Tracked points come back as <scene>-track.json (pixels at 1920x1080).
"""
import bpy, os, sys

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.path.join(os.getcwd(), "film", "blender")
if HERE not in sys.path: sys.path.insert(0, HERE)
import lib, sets

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
NAMES = [a for a in argv if a in sets.STILLS] or list(sets.ORDER)

sets.build_all()
sc = bpy.context.scene
sc.frame_start, sc.frame_end = 1, len(NAMES)


def pick(scene, *_):
    name = NAMES[(scene.frame_current - 1) % len(NAMES)]
    sets.apply_still(scene, name)
    scene["track"] = sets.track_json(name)
    scene.render.use_persistent_data = False      # visibility and holdout flags change between stills: rebuild each time
    print(f"STILL {scene.frame_current} = {name}", flush=True)


bpy.app.handlers.frame_change_pre.append(pick)
pick(sc)
