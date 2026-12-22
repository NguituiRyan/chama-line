"""Chama Line film: the four Blender sets and the 13 layered stills (STORYBOARD.md section 4).

One Blender scene holds every set, each in its own corner of the world and its own collection:
  D1  top-down ledger page (ruled, blank)            -> d1-ruled, d1-blank
  D2  the old way: exercise book + basic phone        -> d2-oldbooks
  A   the desk: laptop with a screen hole, book, phone -> a-back, a-laptop, a-front, a-glare
  B   two calls, one line: phones on the open book    -> b-plate, b-phone1, b-phone2-live, b-phone2-ring, b-line-green, b-line-rust
apply_still(scene, name) switches the camera and every object's layer mode (lib.set_mode) for one still.
anchors(name) returns the JSON the motion designer reads (normalised 0-1 coordinates, depths in metres).
"""
import bpy, math, json
from mathutils import Vector, Matrix
import lib
from lib import PAL, lin

OFF = {"D1": Vector((0, 0, 0)), "D2": Vector((4, 0, 0)), "A": Vector((8, 0, 0)), "B": Vector((12, 0, 0))}
PAGE_W, PAGE_H = 0.21, 0.297          # one page of the counter book (A4); the spread is 0.42 x 0.297
COVER_T = 0.0016
W = {}                                 # built objects and facts, filled by build_all()


# ---------------------------------------------------------------- small modelling helpers
def empty(name, coll, loc, rot=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None); o.location = loc; o.rotation_euler = rot
    return lib.link(o, coll, parent)


def join(name, objs, coll, grp, parent=None):
    """Merge mesh objects (same parent space) into one mesh; keeps materials."""
    V, F, MI, mats = [], [], [], []
    for o in objs:
        me = o.data; M = Matrix.LocRotScale(o.location, o.rotation_euler.to_quaternion(), o.scale); n = len(V)
        V += [M @ v.co for v in me.vertices]; ix = []
        for m in me.materials:
            if m not in mats: mats.append(m)
            ix.append(mats.index(m))
        for p in me.polygons: F.append([n + i for i in p.vertices]); MI.append(ix[p.material_index] if ix else 0)
    out = bpy.data.meshes.new(name); out.from_pydata(V, [], F)
    for m in mats: out.materials.append(m)
    out.polygons.foreach_set("material_index", MI); out.shade_smooth(); out.set_sharp_from_angle(angle=math.radians(35))
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    o = bpy.data.objects.new(name, out); return lib.link(o, coll, parent, grp)


def rrect(name, w, d, r, mat, coll, grp, loc, parent=None):
    pts = lib.outline(w, d, r, 8); V = [(0, 0, 0)] + [(x, y, 0) for x, y in pts]; n = len(pts)
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    return lib.mesh_obj(name, V, F, mat, coll, grp, loc, (0, 0, 0), parent, smooth=0)


def lathe(name, prof, mat, coll, grp, loc, rot, parent=None, seg=24):
    V, F = [], []; m = len(prof)
    for r, z in prof: V += [(max(r, 1e-5) * math.cos(2 * math.pi * i / seg), max(r, 1e-5) * math.sin(2 * math.pi * i / seg), z) for i in range(seg)]
    for k in range(m - 1):
        for i in range(seg):
            j = (i + 1) % seg; F.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
    return lib.mesh_obj(name, V, F, mat, coll, grp, loc, rot, parent, smooth=40)


def handset(size, rot_deg=-40.0, ring=False):
    """A plain handset glyph (no text, no UI) as closed 2D loops, centred, `size` metres across."""
    loops = []; R = 0.5; a0, a1 = math.radians(205), math.radians(335); n = 40; up, dn = [], []
    for i in range(n + 1):
        s = i / n; a = a0 + (a1 - a0) * s
        cup = max(0.0, 1 - min(s, 1 - s) / 0.24); t = 0.15 + 0.17 * cup ** 0.6
        c = Vector((R * math.cos(a), R * math.sin(a) + 0.15)); nrm = Vector((math.cos(a), math.sin(a)))
        up.append(c + nrm * t / 2); dn.append(c - nrm * t / 2)
    loops.append(up + list(reversed(dn)))
    if ring:
        for rr in (0.78, 0.98):
            b0, b1 = math.radians(25), math.radians(75); out, inn = [], []
            for i in range(13):
                a = b0 + (b1 - b0) * i / 12; out.append(Vector((rr * math.cos(a), rr * math.sin(a) - 0.05)))
                inn.append(Vector(((rr - 0.08) * math.cos(a), (rr - 0.08) * math.sin(a) - 0.05)))
            loops.append(out + list(reversed(inn)))
    rm = Matrix.Rotation(math.radians(rot_deg), 2)
    return [[(rm @ p) * size for p in lp] for lp in loops]


# ---------------------------------------------------------------- props
def book_h(a):
    """Height of the page surface above the desk at distance a from the gutter (pages rise, then dip into the gutter)."""
    a = min(abs(a), PAGE_W)
    return COVER_T + 0.0035 + 0.0075 * (1 - math.exp(-a / 0.018)) - 0.005 * (a / PAGE_W) ** 2


def surface_z(x, y):
    """Book-local height of whatever a line lying at (x, y) rests on: page, cover or desk."""
    d = max(abs(x) - PAGE_W, abs(y) - PAGE_H / 2)
    if d <= 0: return book_h(x)
    if d <= 0.005: return COVER_T
    return 0.0


def page(name, x0, x1, mat, edge, coll, grp, parent, nx=70, ny=50):
    """One page block: curved top grid plus side walls down to the cover."""
    V, F, MI = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x = x0 + (x1 - x0) * i / nx; y = -PAGE_H / 2 + PAGE_H * j / ny; V.append((x, y, book_h(x)))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i; F.append((a, a + 1, a + nx + 2, a + nx + 1)); MI.append(0)
    idx = lambda i, j: j * (nx + 1) + i
    ring = [idx(i, 0) for i in range(nx + 1)] + [idx(nx, j) for j in range(1, ny + 1)] + [idx(i, ny) for i in range(nx - 1, -1, -1)] + [idx(0, j) for j in range(ny - 1, 0, -1)]
    base = len(V)
    for k in ring: x, y, z = V[k]; V.append((x, y, COVER_T))
    for q in range(len(ring)):
        a, b = ring[q], ring[(q + 1) % len(ring)]; F.append((b, a, base + q, base + (q + 1) % len(ring))); MI.append(1)
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.validate(); me.materials.append(mat); me.materials.append(edge)
    me.polygons.foreach_set("material_index", MI[:len(me.polygons)]); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(50))
    o = bpy.data.objects.new(name, me); return lib.link(o, coll, parent, grp)


def book(tag, coll, loc, rot_z, entries=(True, True), seed=1.0, entry_rows=None, rule_off=0.003, grp="book"):
    """The counter book, open: kraft cover, ruled pages (green 35% every 8 mm, rust double margin), pen entries."""
    root = empty(tag + "_book", coll, loc, (0, 0, rot_z))
    lib.slab(tag + "_cover", 2 * PAGE_W + 0.012, PAGE_H + 0.01, COVER_T, 0.004, 0.0006, lib.principled("kraft", PAL["kraft"], 0.75, tone=0.08, bump=0.02),
             coll, grp, parent=root)
    edge = lib.principled("pageedge", "#e6dccb", 0.9, tone=0.03)
    rows = (-PAGE_H / 2 + 0.012, PAGE_H / 2 - 0.03)
    for side, (x0, x1) in (("L", (-PAGE_W, 0.0)), ("R", (0.0, PAGE_W))):
        ent = None
        want = entries[0] if side == "L" else entries[1]
        if want:
            ylo, yhi = entry_rows or (rows[0] + 0.02, rows[1])
            ent = dict(x0=x0 + 0.03, x1=x1 - 0.012, y0=ylo, y1=yhi, seed=seed + (0 if side == "L" else 41))
        mat = lib.paper_mat(f"{tag}_page{side}", ruled=True, spacing=0.008, rule_off=rule_off, margin=x0 + 0.025, entries=ent, rows=rows)
        page(f"{tag}_page{side}", x0, x1, mat, edge, coll, grp, root)
    return root


def basic_phone(tag, coll, loc, rot_z, screen, grp="phone1", sgrp="phone1_screen"):
    """Candy-bar keypad phone, 12 x 5 x 1.4 cm, ink body, 12 cream keys plus call keys; screen = flat colour + glyph."""
    root = empty(tag + "_phone", coll, loc, (0, 0, rot_z))
    body = lib.principled("inkbody", PAL["ink"], 0.42, tone=0.05, coat=0.2, coat_rough=0.25)
    keym = lib.principled("creamkeys", PAL["keys"], 0.55, tone=0.04)
    lib.slab(tag + "_body", 0.05, 0.12, 0.014, 0.009, 0.003, body, coll, grp, parent=root)
    lib.slab(tag + "_bezel", 0.042, 0.041, 0.0007, 0.004, 0.0003, lib.principled("bezel", "#0f1512", 0.3), coll, grp, loc=(0, 0.031, 0.0138), parent=root)
    keys = []
    for r in range(4):
        for c in range(3):
            keys.append(lib.slab(f"{tag}_k{r}{c}", 0.0125, 0.0078, 0.0022, 0.0032, 0.0009, keym, coll, grp, loc=((c - 1) * 0.0148, -0.017 - r * 0.0108, 0.0128), parent=root))
    for c in (-1, 1):
        keys.append(lib.slab(f"{tag}_call{c}", 0.0125, 0.0062, 0.0022, 0.003, 0.0009, keym, coll, grp, loc=(c * 0.0148, -0.0035, 0.0128), parent=root))
    keys.append(lib.slab(f"{tag}_nav", 0.013, 0.0085, 0.0024, 0.0042, 0.001, keym, coll, grp, loc=(0, -0.0035, 0.0128), parent=root))
    join(tag + "_keys", keys, coll, grp, root)
    s = lib.plane(tag + "_screen", 0.034, 0.028, screen, coll, sgrp, loc=(0, 0.031, 0.01455), parent=root)
    g = lib.filled(tag + "_glyph", handset(0.011), lib.emission("glyph", PAL["hi"], 0.9), coll, sgrp, loc=(0, 0.031, 0.0147), parent=root)
    return root, s


def smartphone(tag, coll, loc, rot_z, grp="phone2"):
    """Generic smartphone: rounded graphite slab, even bezels, no notch, no logo; live and ringing screens."""
    root = empty(tag + "_phone", coll, loc, (0, 0, rot_z))
    lib.slab(tag + "_body", 0.072, 0.15, 0.0082, 0.010, 0.0032, lib.principled("graphite", PAL["graphite"], 0.42, metal=0.55, tone=0.04), coll, grp, parent=root)
    live = lib.screen_mat("scr_live", PAL["live_a"], PAL["live_b"], 0.55, span=0.144)
    ring = lib.screen_mat("scr_ring", PAL["ring_a"], PAL["ring_b"], 0.55, span=0.144)
    glyph = lib.emission("glyph", PAL["hi"], 0.9)
    rrect(tag + "_scr_live", 0.066, 0.144, 0.008, live, coll, grp + "_live", (0, 0, 0.00825), root)
    lib.filled(tag + "_g_live", handset(0.022), glyph, coll, grp + "_live", loc=(0, 0.004, 0.0084), parent=root)
    rrect(tag + "_scr_ring", 0.066, 0.144, 0.008, ring, coll, grp + "_ring", (0, 0, 0.00826), root)
    lib.filled(tag + "_g_ring", handset(0.022, ring=True), glyph, coll, grp + "_ring", loc=(0, 0.004, 0.0084), parent=root)
    return root


def pen(tag, coll, loc, rot_z, grp="pen"):
    root = empty(tag + "_pen", coll, loc, (0, 0, rot_z))
    r = math.radians(90)
    lathe(tag + "_barrel", [(0.0002, 0.0), (0.0012, 0.004), (0.0036, 0.012), (0.0042, 0.016), (0.0042, 0.128), (0.0038, 0.134), (0.0, 0.135)],
          lib.principled("penbody", "#ece3d0", 0.35, coat=0.3), coll, grp, (0, 0, 0.0043), (0, r, 0), root)
    lathe(tag + "_cap", [(0.0, 0.0), (0.0046, 0.001), (0.0047, 0.05), (0.0035, 0.052), (0.0, 0.053)],
          lib.principled("pencap", PAL["green"], 0.35, coat=0.3), coll, grp, (0.088, 0, 0.0043), (0, r, 0), root)
    return root


# ---------------------------------------------------------------- the sets
def fill_for(coll, cam_loc, target, power):
    right = Vector((1, 0, 0)); loc = Vector(cam_loc) + right * 0.9 + Vector((0, 0.2, 0.4))
    return lib.area("fill", coll, loc, target, size=1.6, power=power)


def set_d1():
    o = OFF["D1"]; coll = lib.collection("setD1")
    # 0.384 m x 0.216 m frame; ruling every 8 mm = every 40 px at 1080p, lines at y_px = 40k; rust margin at x_px = 150.
    ruled = lib.paper_mat("d1_ruled", ruled=True, spacing=0.008, rule_off=0.004, margin=-0.162)
    blank = lib.paper_mat("d1_blank")
    lib.plane("d1_paper_ruled", 0.62, 0.42, ruled, coll, "paper_ruled", loc=o, nx=8, ny=6)
    lib.plane("d1_paper_blank", 0.62, 0.42, blank, coll, "paper_blank", loc=o + Vector((0, 0, 0.00001)), nx=8, ny=6)
    lib.slab("d1_desk", 1.2, 0.9, 0.03, 0.01, 0.004, lib.wood_mat(), coll, "desk", loc=o, z0=-0.0302)
    lib.window_gobo("d1_gobo", coll, o, dist=0.81, lateral=0.18, z0=0.18, z1=1.38)
    cam = lib.camera("camD1", coll, o + Vector((0, 0, 1.0)), o, ortho=0.384, up=(0, 1, 0))
    W["D1"] = dict(coll=coll, cams={"camD1": cam})


def set_d2():
    o = OFF["D2"]; coll = lib.collection("setD2")
    lib.slab("d2_desk", 1.4, 1.0, 0.03, 0.01, 0.004, lib.wood_mat(), coll, "desk", loc=o, z0=-0.0302)
    book("d2", coll, o + Vector((0.0, 0.03, 0)), math.radians(5), entries=(True, True), seed=3.0, entry_rows=(-0.13, 0.11))
    off = lib.principled("scr_off", "#101613", 0.25, coat=1.0, coat_rough=0.03)
    basic_phone("d2", coll, o + Vector((0.165, -0.15, 0)), math.radians(-28), off)
    pen("d2", coll, o + Vector((-0.12, -0.105, book_h(0.12))), math.radians(24))
    lib.window_gobo("d2_gobo", coll, o, dist=0.9, lateral=0.12)
    look = o + Vector((0.0, 0.02, 0.006)); dist, el = 0.64, math.radians(55)
    loc = look + Vector((0, -dist * math.cos(el), dist * math.sin(el)))
    cam = lib.camera("camD2", coll, loc, look, lens=50, fstop=2.8, focus=o + Vector((0.165, -0.15, 0.014)))
    fill_for(coll, loc, look, 6.0)
    W["D2"] = dict(coll=coll, cams={"camD2": cam})


# Scene A framing (STORYBOARD 4.1): low view, laptop in the right 60%, screen parallel to the image plane.
A_PITCH = 15.0             # camera pitch down, degrees; the lid opens to 90 + A_PITCH so the screen faces the lens squarely
A_DEPTH = 0.74             # camera to screen centre along the view axis, metres: the 0.308 m screen is 58% of the frame width
A_SCREEN_UV = (0.645, 0.37)  # screen centre in the frame (0-1, y down)
A_HINGE_Z = 0.0186         # hinge height above the desk


def set_a():
    o = OFF["A"]; coll = lib.collection("setA")
    th = math.radians(A_PITCH); tw = 0.36; tv = tw * 9 / 16          # tan of the half angles of a 50 mm lens on 36 mm
    fwd = Vector((0, math.cos(th), -math.sin(th))); up = Vector((0, math.sin(th), math.cos(th)))
    sw, sh = 0.308, 0.308 * 9 / 16                   # 16:9 active area, 6 mm bezels
    lid_d = 0.196; chin = lid_d - 0.006 - sh; ys = chin + sh / 2
    rel = fwd * A_DEPTH + Vector((1, 0, 0)) * ((A_SCREEN_UV[0] - 0.5) * 2 * tw * A_DEPTH) + up * ((0.5 - A_SCREEN_UV[1]) * 2 * tv * A_DEPTH)
    sz = A_HINGE_Z + ys * math.cos(th)
    S = o + Vector((rel.x, rel.y, sz)); cam_loc = o + Vector((0, 0, sz - rel.z))
    lid_up = up; hinge = S - lid_up * ys
    # desk; the back wall carries the window (above the frame), so the sun pool and the window-bar shadows fall on the desk
    lib.slab("a_desk", 1.8, 1.15, 0.03, 0.01, 0.004, lib.wood_mat(), coll, "desk", loc=o + Vector((0.05, 1.025, 0)), z0=-0.0302)
    lib.window_gobo("a_wall", coll, o + Vector((0, 0.85, 0)), dist=0.75, normal=(0, 1, 0), lateral=0.8, z0=0.25, z1=1.25, width=1.3,
                    mat=lib.principled("plaster", PAL["plaster"], 0.92, tone=0.05, nscale=3.0), grp="wall")
    # laptop: base with keys and trackpad, lid on a hinge leaning back by the camera pitch
    gm = lib.principled("graphite", PAL["graphite"], 0.42, metal=0.55, tone=0.04)
    base = empty("a_laptop", coll, Vector((hinge.x, hinge.y, o.z)))
    lib.slab("a_base", 0.32, 0.22, 0.015, 0.008, 0.0035, gm, coll, "laptop", loc=(0, -0.11, 0), parent=base)
    km = lib.principled("keycaps", "#1d2420", 0.55, tone=0.03)
    keys = []
    for r in range(6):
        for c in range(14):
            keys.append(lib.slab(f"a_key{r}_{c}", 0.0162, 0.0152 if r else 0.009, 0.0012, 0.0022, 0.0005, km, coll, "laptop",
                                 loc=((c - 6.5) * 0.0189, -0.026 - r * 0.0185, 0.0145), parent=base))
    join("a_keys", keys, coll, "laptop", base)
    lib.slab("a_pad", 0.11, 0.066, 0.0004, 0.006, 0.0002, lib.principled("pad", "#323c37", 0.35, metal=0.4), coll, "laptop", loc=(0, -0.176, 0.0148), parent=base)
    lid = empty("a_lid", coll, Vector((0, 0, A_HINGE_Z)), (math.radians(90) - th, 0, 0), parent=base)
    lib.slab("a_lidslab", 0.32, lid_d, 0.006, 0.008, 0.0025, gm, coll, "laptop", loc=(0, lid_d / 2, 0), parent=lid, z0=-0.006)
    lib.plane("a_screen_emit", sw, sh, page_glow(), coll, "screen_emit", loc=(0, ys, 0.0002), parent=lid)
    lib.plane("a_screen_hole", sw, sh, lib.holdout_mat(), coll, "screen_hole", loc=(0, ys, 0.0006), parent=lid)
    lib.plane("a_glass", sw, sh, glare_mat(sw, sh), coll, "glass", loc=(0, ys, 0.0008), parent=lid)
    # foreground, left of the laptop and nearer: the counter book (only its blank right page is in frame, for the S12 push),
    # the keypad phone lying on that page, the pen beside it
    bc = o + Vector((-0.31, 0.70, 0)); br = math.radians(-15)
    book("a", coll, bc, br, entries=(True, False), seed=7.0, grp="front")
    def on_book(u, v): return bc + Vector((u * math.cos(br) - v * math.sin(br), u * math.sin(br) + v * math.cos(br), 0))
    off = lib.principled("scr_off", "#101613", 0.25, coat=1.0, coat_rough=0.03)
    p, _ = basic_phone("a", coll, on_book(0.15, 0.02), br + math.radians(6), off, grp="front", sgrp="front")
    p.location.z = book_h(0.15) - 0.0005
    pq = on_book(0.075, -0.095); pen("a", coll, Vector((pq.x, pq.y, book_h(0.075))), br + math.radians(32), grp="front")
    camS = lib.camera("camA_screen", coll, cam_loc, cam_loc + fwd, lens=50, fstop=2.0, focus=A_DEPTH)
    book_c = on_book(0.10, 0.06) + Vector((0, 0, book_h(0.10)))
    camB = lib.camera("camA_book", coll, cam_loc, cam_loc + fwd, lens=50, fstop=2.0, focus=lib.depth(camS, book_c))
    fill_for(coll, cam_loc, S, 8.0)
    W["A"] = dict(coll=coll, cams={"camA_screen": camS, "camA_book": camB}, screen=S, sw=sw, sh=sh, lid_up=lid_up, book_c=book_c,
                  desk_c=Vector((S.x, hinge.y + 0.04, o.z)), wall_c=o + Vector((0.0, 1.6, 0.1)))


def page_glow():
    """Light-only stand-in for the demo page behind the screen (never seen: the camera sees the hole): cream page,
    a dark green card and an amber card, so the keyboard and desk get the right spill."""
    if "pageglow" in lib._M: return lib._M["pageglow"]
    m = bpy.data.materials.new("pageglow"); N = lib.NT(m); x, y, z = N.xyz(N.coord("Object"))
    col = lin(PAL["paper"])
    g = N.m("MULTIPLY", N.band(x, -0.12, -0.03, 0.002), N.band(y, -0.06, 0.04, 0.002))
    a = N.m("MULTIPLY", N.band(x, -0.01, 0.08, 0.002), N.band(y, -0.06, 0.04, 0.002))
    c = N.mix(g, col, lin(PAL["live_a"])); c = N.mix(a, c, lin(PAL["ring_a"]))
    e = N.node("ShaderNodeEmission", None, 0, Color=c, Strength=1.6); N.t.links.new(e, N.out.inputs[0])
    lib._M["pageglow"] = m; return m


def glare_mat(sw, sh):
    """a-glare: the window's faint reflection on the screen glass, as colour + alpha (transparent elsewhere)."""
    m = bpy.data.materials.new("glare"); N = lib.NT(m); x, y, z = N.xyz(N.coord("Object"))
    # a soft four-pane window shape in the upper left of the glass, plus a faint diagonal sheen
    u = N.m("DIVIDE", N.m("ADD", x, sw / 2), sw); v = N.m("DIVIDE", N.m("ADD", y, sh / 2), sh)
    us = N.m("SUBTRACT", u, N.m("MULTIPLY", v, 0.18))                      # a little skew, as a reflection seen at an angle
    win = N.m("MULTIPLY", N.band(us, -0.02, 0.38, 0.05), N.band(v, 0.42, 1.05, 0.06))
    bars = N.m("MAXIMUM", N.band(us, 0.165, 0.195, 0.012), N.band(v, 0.70, 0.73, 0.012))
    win = N.m("MULTIPLY", win, N.m("SUBTRACT", 1.0, N.m("MULTIPLY", bars, 0.85)))
    sheen = N.m("MULTIPLY", N.band(N.m("ADD", u, v), 0.95, 1.25, 0.12), 0.25)
    f = N.m("MULTIPLY", N.m("MAXIMUM", win, sheen), 0.55, clamp=True)
    tr = N.t.nodes.new("ShaderNodeBsdfTransparent"); em = N.t.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = lin(PAL["hi"]); em.inputs[1].default_value = 1.0
    mx = N.t.nodes.new("ShaderNodeMixShader"); N.put(mx.inputs[0], f)
    N.t.links.new(tr.outputs[0], mx.inputs[1]); N.t.links.new(em.outputs[0], mx.inputs[2]); N.t.links.new(mx.outputs[0], N.out.inputs[0])
    return m


# Scene B layout, book-local metres (gutter at x = 0; rulings at y = 0.003 + 0.008 n)
B_Y1, B_Y2 = -0.045, 0.051                       # the green line's ruling (phone 1) and the rust line's ruling (phone 2)
B_P1 = (-0.10, B_Y1, -90 - 3)                    # phone 1 centre and rotation: screen end towards the gutter, keypad end left
B_P2 = (0.118, B_Y2, -90 + 4)
B_J = (-0.185, B_Y1)                             # the junction: where the guarantor's call branches off the borrower's line


def set_b():
    o = OFF["B"]; coll = lib.collection("setB")
    lib.slab("b_desk", 1.6, 1.2, 0.03, 0.01, 0.004, lib.wood_mat(), coll, "desk", loc=o + Vector((0, 0.1, 0)), z0=-0.0302)
    book("b", coll, o, 0.0, entries=(True, True), seed=11.0, entry_rows=(0.095, 0.12), rule_off=0.003)
    live1 = lib.screen_mat("scr_live1", PAL["live_a"], PAL["live_b"], 0.55, axis="Y", span=0.028)
    p1, s1 = basic_phone("b", coll, o + Vector((B_P1[0], B_P1[1], book_h(B_P1[0]) - 0.0005)), math.radians(B_P1[2]), live1)
    p2 = smartphone("b", coll, o + Vector((B_P2[0], B_P2[1], book_h(B_P2[0]) - 0.0005)), math.radians(B_P2[2]))
    lib.window_gobo("b_gobo", coll, o, dist=1.0, lateral=0.325, z0=0.025, z1=1.225)   # the spread sits in one pane; bars rake past its corners
    # the call lines: 1.2 mm tubes lying on the paper, ink sheen, a little emission so they read in shadow
    R = 0.0012
    def onpaper(pts2, end_rise=None):
        P = lib.catmull([(x, y, 0) for x, y in pts2], 400); out = []
        for k, p in enumerate(P):
            z = surface_z(p.x, p.y) + R; out.append(Vector((p.x, p.y, z)))
        for k in range(1, len(out) - 1):         # soften the step where a line climbs onto the book
            out[k].z = max(out[k].z, (out[k - 1].z + out[k + 1].z) / 2)
        if end_rise:
            for k in range(len(out) - 12, len(out)): out[k].z += end_rise * ((k - (len(out) - 12)) / 11) ** 2
        return out
    p1_end = (B_P1[0] - 0.0598, B_P1[1] + 0.003)     # phone 1's bottom (keypad end)
    p2_end = (B_P2[0] - 0.0748, B_P2[1] - 0.005)
    green = onpaper([(-0.44, B_Y1), (-0.33, B_Y1), (-0.25, B_Y1), B_J, (-0.172, B_Y1 + 0.0008), p1_end], end_rise=0.005)
    rust = onpaper([B_J, (-0.177, B_Y1 + 0.007), (-0.1735, B_Y1 + 0.03), (-0.1725, 0.02), (-0.165, 0.043), (-0.14, B_Y2), (-0.08, B_Y2),
                    (0.0, B_Y2), p2_end], end_rise=0.003)
    gmat = lib.principled("line_green", PAL["green"], 0.35, coat=0.4, coat_rough=0.15, emit=PAL["green"], strength=0.15, tone=0.0)
    rmat = lib.principled("line_rust", PAL["rust"], 0.35, coat=0.4, coat_rough=0.15, emit=PAL["rust"], strength=0.15, tone=0.0)
    lib.tube("b_line_green", [p + o for p in green], R, gmat, coll, "line_green")
    lib.tube("b_line_rust", [p + o for p in rust], R, rmat, coll, "line_rust")
    look = o + Vector((0.0, 0.0, 0.008)); dist, el = 1.4, math.radians(35)
    loc = look + Vector((0, -dist * math.cos(el), dist * math.sin(el)))
    cams = {"camB": lib.camera("camB", coll, loc, look, lens=85, fstop=4.0, focus=look)}
    bpy.context.view_layer.update()
    s1c = s1.matrix_world.translation.copy()
    s2c = p2.matrix_world @ Vector((0, 0, 0.0083))
    cams["camB_p1"] = lib.camera("camB_p1", coll, loc, look, lens=85, fstop=4.0, focus=lib.depth(cams["camB"], s1c))
    cams["camB_p2"] = lib.camera("camB_p2", coll, loc, look, lens=85, fstop=4.0, focus=lib.depth(cams["camB"], s2c))
    fill_for(coll, loc, look, 10.0)
    W["B"] = dict(coll=coll, cams=cams, green=[p + o for p in green], rust=[p + o for p in rust], phone1=s1c, phone2=s2c,
                  junction=o + Vector((B_J[0], B_J[1], surface_z(*B_J) + R)), spread=look)


def build_all():
    lib.reset()
    sc = bpy.context.scene
    lib.sun(strength=4.0, angle_deg=2.0, kelvin_k=5200)
    lib.world(strength=0.45, k=6500)
    lib.colour(sc, exposure=1.2)
    sc.render.engine = "CYCLES"
    sc.cycles.seed = 7; sc.cycles.use_animated_seed = False
    sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 3; sc.cycles.glossy_bounces = 3; sc.cycles.transparent_max_bounces = 8
    sc.render.use_motion_blur = False
    set_d1(); set_d2(); set_a(); set_b()
    bpy.context.view_layer.update()
    return W


# ---------------------------------------------------------------- the 13 stills
# modes per object group; anything not named is hidden (lib.set_mode explains the modes).
STILLS = {
    "d1-ruled": dict(set="D1", cam="camD1", opaque=True, modes={"paper_ruled": "show", "desk": "light", "gobo": "light"}),
    "b-plate": dict(set="B", cam="camB", opaque=True, modes={"desk": "show", "book": "show", "gobo": "light", "phone1": "light", "phone1_screen": "light",
                                                               "phone2": "light", "phone2_live": "light"}),
    "b-phone1": dict(set="B", cam="camB_p1", modes={"phone1": "show", "phone1_screen": "show", "desk": "matte", "book": "matte", "gobo": "light"}),
    "b-phone2-live": dict(set="B", cam="camB_p2", modes={"phone2": "show", "phone2_live": "show", "desk": "matte", "book": "matte", "gobo": "light"}),
    "b-phone2-ring": dict(set="B", cam="camB_p2", modes={"phone2": "show", "phone2_ring": "show", "desk": "matte", "book": "matte", "gobo": "light"}),
    "b-line-green": dict(set="B", cam="camB", modes={"line_green": "show", "desk": "catch", "book": "catch", "gobo": "occlude"}),
    "b-line-rust": dict(set="B", cam="camB", modes={"line_rust": "show", "desk": "catch", "book": "catch", "gobo": "occlude"}),
    "a-back": dict(set="A", cam="camA_screen", opaque=True, modes={"desk": "show", "wall": "show", "laptop": "light", "screen_emit": "light",
                                                                    "front": "light"}),
    "a-laptop": dict(set="A", cam="camA_screen", modes={"laptop": "show", "screen_hole": "holdout", "screen_emit": "light", "desk": "matte",
                                                         "wall": "matte"}),
    "a-front": dict(set="A", cam="camA_book", modes={"front": "show", "desk": "matte", "wall": "light", "laptop": "light", "screen_emit": "light"}),
    "a-glare": dict(set="A", cam="camA_screen", modes={"glass": "show"}),
    "d1-blank": dict(set="D1", cam="camD1", opaque=True, modes={"paper_blank": "show", "desk": "light", "gobo": "light"}),
    "d2-oldbooks": dict(set="D2", cam="camD2", opaque=True, modes={"desk": "show", "book": "show", "phone1": "show", "phone1_screen": "show",
                                                                     "pen": "show", "gobo": "light"}),
}
# Laptop-night priority (RENDER-NIGHT.md): what the film cannot do without first.
ORDER = ["d1-ruled", "a-back", "a-laptop", "b-plate", "b-phone1", "b-phone2-ring", "b-phone2-live", "b-line-green", "b-line-rust",
         "a-front", "d2-oldbooks", "d1-blank", "a-glare"]
assert sorted(ORDER) == sorted(STILLS)


def apply_still(sc, name):
    st = STILLS[name]; S = W[st["set"]]
    for ob in bpy.data.objects:
        if ob.type == "CAMERA" or ob.name == "sun": continue
        in_set = any(ob.name in c.all_objects for c in (S["coll"],))
        if ob.type == "LIGHT":
            ob.hide_render = not in_set; continue
        g = ob.get("grp")
        if g is None: continue
        lib.set_mode(ob, st["modes"].get(g, "hide") if in_set else "hide")
    sc.camera = S["cams"][st["cam"]]
    sc.render.film_transparent = not st.get("opaque", False)
    sc["still"] = name


def _pts(name):
    """World points to project for one still: label -> Vector."""
    st = STILLS[name]; S = W[st["set"]]; P = {}
    if st["set"] == "A":
        sc_, sw, sh, up = S["screen"], S["sw"], S["sh"], S["lid_up"]; rt = Vector((1, 0, 0))
        for k, (a, b) in {"tl": (-1, 1), "tr": (1, 1), "bl": (-1, -1), "br": (1, -1)}.items():
            P["screen_" + k] = sc_ + rt * (a * sw / 2) + up * (b * sh / 2)
        P["screen_c"] = sc_; P["book_c"] = S["book_c"]; P["desk_c"] = S["desk_c"]; P["wall_c"] = S["wall_c"]
    elif st["set"] == "B":
        P["phone1"] = S["phone1"]; P["phone2"] = S["phone2"]; P["junction"] = S["junction"]; P["spread"] = S["spread"]
        for key in ("green", "rust"):
            L = S[key]; n = 200
            for i in range(n): P[f"{key}{i:03d}"] = L[round(i * (len(L) - 1) / (n - 1))]
    else:
        cam = S["cams"][st["cam"]]; P["centre"] = cam.location - Vector((0, 0, cam.location.z))
    return P


def track_json(name):
    """For the cloud: film/tools/render_frames.py projects these and ships <scene>-track.json."""
    return json.dumps({k: [round(v.x, 6), round(v.y, 6), round(v.z, 6)] for k, v in _pts(name).items()})


def anchors(sc, name):
    """Projected anchors for one still: {label: [[x, y] normalised, depth_m]}."""
    st = STILLS[name]; cam = W[st["set"]]["cams"][st["cam"]]
    return {k: lib.project(sc, cam, v) for k, v in _pts(name).items()}
