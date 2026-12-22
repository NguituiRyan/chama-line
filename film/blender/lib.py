"""Chama Line film, shared Blender helpers. Blender 5.0, factory settings, units are metres.

Everything here is our own procedural modelling and shading: no downloaded model, texture, HDRI or font.
Look bible (STORYBOARD.md section 1): cream paper, ink, forest green, gold, rust; one window sun from the back left;
AgX Medium High Contrast. The black lift / white roll is applied after the render by blur_layers.py (display space,
so it commutes with layer compositing), and the vignette lives in HyperFrames (the layers move, a vignette must not).
"""
import bpy, math
from mathutils import Vector, Matrix

C = bpy.context

PAL = dict(paper="#f5efe3", hi="#fbf7ee", ink="#1b2a22", green="#0f5c40", gold="#e0a53a", rust="#b8502c",
           muted="#6b6355", live_a="#123d2d", live_b="#0d2b20", ring_a="#6b4708", ring_b="#3f2a05",
           wood="#a98a66", graphite="#2b3530", plaster="#e9e0d0", kraft="#9a7650", keys="#efe6d3")

# One sun for every world: from the back left (towards +y is "away from camera" in every set), 32 degrees up.
SUN_AZ = math.radians(135.0)          # direction TO the sun, measured from +x: (-0.707, +0.707) = back left
SUN_EL = math.radians(32.0)
U_SUN = Vector((math.cos(SUN_AZ), math.sin(SUN_AZ), 0.0))
S_SUN = Vector((math.cos(SUN_AZ) * math.cos(SUN_EL), math.sin(SUN_AZ) * math.cos(SUN_EL), math.sin(SUN_EL)))


# ---------------------------------------------------------------- colour
def lin(h, a=1.0):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v) + (a,)


def kelvin(k):
    """Blackbody colour (Tanner Helland's fit), linear RGB normalised to max 1."""
    t = k / 100.0
    r = 255.0 if t <= 66 else 329.698727446 * (t - 60) ** -0.1332047592
    g = 99.4708025861 * math.log(t) - 161.1195681661 if t <= 66 else 288.1221695283 * (t - 60) ** -0.0755148492
    b = 255.0 if t >= 66 else (0.0 if t <= 19 else 138.5177312231 * math.log(t - 10) - 305.0447927307)
    s = [min(255.0, max(0.0, c)) / 255.0 for c in (r, g, b)]
    l = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in s]
    m = max(l); return tuple(x / m for x in l)


# ---------------------------------------------------------------- scene basics
def reset():
    for c in (bpy.data.objects, bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for x in list(c): c.remove(x)
    for c in list(bpy.data.collections): bpy.data.collections.remove(c)


def collection(name):
    c = bpy.data.collections.new(name); C.scene.collection.children.link(c); return c


def link(o, coll, parent=None, grp=None):
    coll.objects.link(o)
    if parent: o.parent = parent
    if grp: o["grp"] = grp
    return o


def mesh_obj(name, V, F, mat, coll, grp, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, smooth=35, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F]); me.validate()
    if uv is not None:
        lay = me.uv_layers.new(name="UVMap")
        for lp in me.loops: lay.data[lp.index].uv = uv[lp.vertex_index]
    if smooth: me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(smooth))
    if mat: me.materials.append(mat)
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot
    return link(o, coll, parent, grp)


def outline(w, d, r, seg=6):
    """Rounded rectangle, counter-clockwise, centred."""
    r = max(1e-5, min(r, w / 2 - 1e-5, d / 2 - 1e-5)); p = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg); p.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return p


def slab(name, w, d, h, r, b, mat, coll, grp, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, seg=6, bseg=3, z0=0.0):
    """Rounded box w (x) by d (y) by h (z), bottom at z0, plan corner radius r, edge radius b on top and bottom."""
    b = max(1e-5, min(b, h / 2 - 1e-5)); rings = []
    rings += [(b * (1 - math.sin(math.pi / 2 * i / bseg)), b * (1 - math.cos(math.pi / 2 * i / bseg))) for i in range(bseg + 1)]
    rings += [(b * (1 - math.cos(math.pi / 2 * i / bseg)), h - b + b * math.sin(math.pi / 2 * i / bseg)) for i in range(bseg + 1)]
    V, F = [], []; n = 4 * (seg + 1)
    for ins, z in rings: V += [(x, y, z0 + z) for x, y in outline(w - 2 * ins, d - 2 * ins, max(r - ins, .0005), seg)]
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n; F.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    F.append(tuple(reversed(range(n)))); F.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    return mesh_obj(name, V, F, mat, coll, grp, loc, rot, parent)


def plane(name, w, d, mat, coll, grp, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, nx=1, ny=1, zf=None):
    """Grid plane centred on the origin, optional height function zf(x, y)."""
    V, F, UV = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x = -w / 2 + w * i / nx; y = -d / 2 + d * j / ny
            V.append((x, y, zf(x, y) if zf else 0.0)); UV.append((i / nx, j / ny))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i; F.append((a, a + 1, a + nx + 2, a + nx + 1))
    return mesh_obj(name, V, F, mat, coll, grp, loc, rot, parent, smooth=0, uv=UV)


def tube(name, pts, r, mat, coll, grp, res=4):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = res; cu.use_fill_caps = True
    s = cu.splines.new("POLY"); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (q[0], q[1], q[2], 1)
    s.use_smooth = True; cu.materials.append(mat)
    o = bpy.data.objects.new(name, cu); return link(o, coll, None, grp)


def filled(name, loops, mat, coll, grp, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    """Flat filled 2D shape from closed point loops (a screen glyph)."""
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"
    for lp in loops:
        s = cu.splines.new("POLY"); s.points.add(len(lp) - 1)
        for p, q in zip(s.points, lp): p.co = (q[0], q[1], 0, 1)
        s.use_cyclic_u = True
    cu.materials.append(mat)
    o = bpy.data.objects.new(name, cu); o.location = loc; o.rotation_euler = rot
    return link(o, coll, parent, grp)


def catmull(pts, n):
    """Centripetal-ish Catmull-Rom through 2D/3D points, resampled to n points by arc length."""
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; dense = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(40):
            t = k / 40; t2 = t * t; t3 = t2 * t
            dense.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    dense.append(P[-2])
    L = [0.0]
    for a, b in zip(dense, dense[1:]): L.append(L[-1] + (b - a).length)
    out, j = [], 0
    for k in range(n):
        s = L[-1] * k / (n - 1)
        while j < len(L) - 2 and L[j + 1] < s: j += 1
        t = (s - L[j]) / max(1e-9, L[j + 1] - L[j]); out.append(dense[j].lerp(dense[j + 1], t))
    return out


# ---------------------------------------------------------------- shading
class NT:
    """Tiny node-graph helper: sockets in, sockets out."""
    def __init__(s, mat):
        try: mat.use_nodes = True                  # deprecated (always on) in Blender 5
        except Exception: pass
        s.t = mat.node_tree; s.t.nodes.clear(); s.mat = mat
        s.out = s.t.nodes.new("ShaderNodeOutputMaterial")

    def put(s, sock, v):
        if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, sock)
        elif isinstance(v, (tuple, list)):
            n = len(sock.default_value); sock.default_value = (tuple(v) + (1.0,) * 4)[:n]
        else: sock.default_value = v

    def node(s, typ, props=None, out=0, **inp):
        n = s.t.nodes.new(typ)
        for k, v in (props or {}).items(): setattr(n, k, v)
        for k, v in inp.items():
            sock = n.inputs[int(k[1:])] if (k[0] == "i" and k[1:].isdigit()) else n.inputs[k.replace("_", " ")]
            s.put(sock, v)
        return n.outputs[out] if isinstance(out, int) else n.outputs[out]

    def m(s, op, a, b=0.0, c=0.0, clamp=False):
        return s.node("ShaderNodeMath", {"operation": op, "use_clamp": clamp}, i0=a, i1=b, i2=c)

    def v(s, op, a, b=(0, 0, 0)):
        return s.node("ShaderNodeVectorMath", {"operation": op}, i0=a, i1=b)

    def xyz(s, vec):
        n = s.t.nodes.new("ShaderNodeSeparateXYZ"); s.put(n.inputs[0], vec); return n.outputs[0], n.outputs[1], n.outputs[2]

    def comb(s, x=0.0, y=0.0, z=0.0):
        return s.node("ShaderNodeCombineXYZ", i0=x, i1=y, i2=z)

    def coord(s, kind="Object"):
        return s.node("ShaderNodeTexCoord", out=kind)

    def noise(s, vec, scale=1.0, detail=2.0, rough=0.5, out=0):
        return s.node("ShaderNodeTexNoise", None, out, Vector=vec, Scale=scale, Detail=detail, Roughness=rough)

    def white(s, val):
        return s.node("ShaderNodeTexWhiteNoise", {"noise_dimensions": "1D"}, 0, W=val)

    def smooth(s, x, a, b, lo=0.0, hi=1.0):
        """Smoothstep x from [a,b] to [lo,hi] (clamped)."""
        return s.node("ShaderNodeMapRange", {"interpolation_type": "SMOOTHSTEP", "clamp": True}, i0=x, i1=a, i2=b, i3=lo, i4=hi)

    def lerp(s, x, a, b, lo=0.0, hi=1.0):
        return s.node("ShaderNodeMapRange", {"interpolation_type": "LINEAR", "clamp": True}, i0=x, i1=a, i2=b, i3=lo, i4=hi)

    def mix(s, f, a, b):
        n = s.t.nodes.new("ShaderNodeMix"); n.data_type = "RGBA"; n.blend_type = "MIX"; n.clamp_factor = True
        s.put(n.inputs[0], f); s.put(n.inputs[6], a); s.put(n.inputs[7], b); return n.outputs[2]

    def bsdf(s, **k):
        b = s.t.nodes.new("ShaderNodeBsdfPrincipled")
        for name, val in k.items(): s.put(b.inputs[name.replace("_", " ")], val)
        s.t.links.new(b.outputs[0], s.out.inputs[0]); return b

    def line(s, coord, spacing, offset, width, aa=0.00012):
        """1 on lines at offset + n*spacing (along coord), width in metres."""
        q = s.m("FRACT", s.m("DIVIDE", s.m("SUBTRACT", coord, offset), spacing))
        d = s.m("MULTIPLY", s.m("ABSOLUTE", s.m("SUBTRACT", q, 0.5)), spacing)        # distance from the mid point
        d = s.m("SUBTRACT", spacing * 0.5, d)                                             # distance from the line
        return s.smooth(d, width * 0.5, width * 0.5 + aa, 1.0, 0.0)

    def band(s, coord, a, b, aa=0.0003):
        """1 inside [a, b] along coord (a, b may be numbers or sockets)."""
        def ends(e): return (e - aa, e + aa) if isinstance(e, (int, float)) else (s.m("SUBTRACT", e, aa), s.m("ADD", e, aa))
        (a0, a1), (b0, b1) = ends(a), ends(b)
        return s.m("MULTIPLY", s.smooth(coord, a0, a1), s.smooth(coord, b0, b1, 1.0, 0.0))


_M = {}


def principled(name, base, rough=0.5, metal=0.0, coat=0.0, coat_rough=0.05, spec=0.5, emit=None, strength=0.0, tone=0.06, nscale=6.0, bump=0.0, bscale=400.0):
    if name in _M: return _M[name]
    m = bpy.data.materials.new(name); N = NT(m); c = lin(base) if isinstance(base, str) else base
    co = N.coord("Object")
    n = N.noise(co, nscale, 3.0, 0.55)
    col = N.mix(N.smooth(n, 0.3, 0.7), tuple(x * (1 - tone) for x in c[:3]), tuple(min(1, x * (1 + tone)) for x in c[:3]))
    b = N.bsdf(Base_Color=col, Roughness=N.lerp(n, 0.2, 0.8, rough * 0.85, rough * 1.15), Metallic=metal,
               Coat_Weight=coat, Coat_Roughness=coat_rough, Specular_IOR_Level=spec)
    if bump:
        bn = N.node("ShaderNodeBump", None, 0, Height=N.noise(co, bscale, 2.0, 0.5), Strength=bump, Distance=0.0002)
        N.put(b.inputs["Normal"], bn)
    if emit:
        N.put(b.inputs["Emission Color"], lin(emit) if isinstance(emit, str) else emit); b.inputs["Emission Strength"].default_value = strength
    _M[name] = m; return m


def emission(name, color, strength=1.0, sample=False):
    if name in _M: return _M[name]
    m = bpy.data.materials.new(name); N = NT(m)
    e = N.node("ShaderNodeEmission", None, 0, Color=lin(color) if isinstance(color, str) else color, Strength=strength)
    N.t.links.new(e, N.out.inputs[0])
    try: m.cycles.emission_sampling = "AUTO" if sample else "NONE"
    except Exception: pass
    _M[name] = m; return m


def paper_mat(name, ruled=False, spacing=0.008, rule_off=0.004, margin=None, entries=None, rows=None, tint="paper"):
    """Ledger / exercise-book paper in object coordinates (metres).
    ruled: green ruling (35%) every `spacing`, lines at rule_off + n*spacing; rows=(y_lo, y_hi) limits the ruling.
    margin: x of a rust double margin rule (or None).
    entries: dict(x0, x1, y0, y1, seed) for illegible pseudo-handwriting rows inside that box."""
    m = bpy.data.materials.new(name); N = NT(m)
    co = N.coord("Object"); x, y, z = N.xyz(co)
    base = lin(PAL[tint])
    # fibres and a faint mottle, so the paper is never a flat colour
    fib = N.noise(N.v("MULTIPLY", co, (1.0, 3.5, 1.0)), 700.0, 6.0, 0.6)
    mot = N.noise(co, 9.0, 3.0, 0.5)
    k = N.m("ADD", N.lerp(fib, 0.35, 0.65, -0.018, 0.018), N.lerp(mot, 0.3, 0.7, -0.02, 0.02))
    col = N.mix(N.smooth(k, -0.04, 0.04), tuple(c * 0.955 for c in base[:3]), tuple(min(1, c * 1.035) for c in base[:3]))
    if ruled:
        L = N.line(y, spacing, rule_off, 0.00022)
        if rows: L = N.m("MULTIPLY", L, N.band(y, rows[0], rows[1], 0.0002))
        col = N.mix(N.m("MULTIPLY", L, 0.35), col, lin(PAL["green"]))
    if margin is not None:
        mm = N.m("MAXIMUM", N.band(x, margin - 0.00016, margin + 0.00016, 0.00012), N.band(x, margin + 0.0011, margin + 0.0014, 0.00012))
        col = N.mix(N.m("MULTIPLY", mm, 0.7), col, lin(PAL["rust"]))
    if entries:
        e = entries; sp = spacing
        r = N.m("DIVIDE", N.m("SUBTRACT", y, rule_off), sp)                    # ruling row coordinate
        n = N.m("FLOOR", r); v = N.m("FRACT", r)                                # row index, height within the row (0 at the rule)
        seed = e.get("seed", 1.0)
        rn = N.white(N.m("ADD", n, seed)); rn2 = N.white(N.m("ADD", n, seed + 17.3))
        nz = N.noise(N.comb(N.m("MULTIPLY", x, 38.0), N.m("MULTIPLY", n, 3.1), seed), 1.0, 2.0, 0.5)
        amp = N.lerp(N.noise(N.comb(N.m("MULTIPLY", x, 90.0), n, seed + 3), 1.0, 1.0, 0.5), 0.3, 0.7, 0.10, 0.24)
        ph = N.m("ADD", N.m("MULTIPLY", x, 2 * math.pi * 150.0), N.m("MULTIPLY", nz, 9.0))
        c = N.m("ADD", 0.36, N.m("MULTIPLY", amp, N.m("SINE", ph)))
        stroke = N.smooth(N.m("ABSOLUTE", N.m("SUBTRACT", v, c)), 0.028, 0.06, 1.0, 0.0)
        words = N.smooth(N.noise(N.comb(N.m("MULTIPLY", x, 60.0), N.m("MULTIPLY", n, 7.7), seed + 9), 1.0, 1.0, 0.5), 0.45, 0.5)
        xend = N.m("ADD", e["x0"] + 0.03, N.m("MULTIPLY", rn, (e["x1"] - e["x0"]) * 0.62))
        text = N.m("MULTIPLY", N.smooth(x, e["x0"], e["x0"] + 0.0006), N.smooth(x, N.m("SUBTRACT", xend, 0.0006), xend, 1.0, 0.0))
        amt = N.band(x, e["x1"] - 0.028, N.m("ADD", e["x1"] - 0.028, N.lerp(rn2, 0, 1, 0.008, 0.02)), 0.0005)
        span = N.m("MAXIMUM", text, N.m("MULTIPLY", amt, N.smooth(rn2, 0.2, 0.25)))
        rowsel = N.m("MULTIPLY", N.smooth(rn2, 0.12, 0.16), N.m("MULTIPLY", N.band(y, e["y0"], e["y1"], 0.0004), N.band(x, e["x0"] - 0.002, e["x1"] + 0.002, 0.0004)))
        ink = N.m("MULTIPLY", N.m("MULTIPLY", stroke, words), N.m("MULTIPLY", span, rowsel))
        col = N.mix(N.m("MULTIPLY", ink, 0.82), col, lin(PAL["ink"]))
    bump = N.node("ShaderNodeBump", None, 0, Height=fib, Strength=0.035, Distance=0.0003)
    N.bsdf(Base_Color=col, Roughness=0.86, Specular_IOR_Level=0.35, Normal=bump, Sheen_Weight=0.15, Sheen_Roughness=0.6)
    return m


def wood_mat(name="wood"):
    if name in _M: return _M[name]
    m = bpy.data.materials.new(name); N = NT(m); co = N.coord("Object")
    w = N.node("ShaderNodeTexWave", {"wave_type": "BANDS", "bands_direction": "X", "wave_profile": "SIN"}, 1,
               Vector=N.v("MULTIPLY", co, (0.6, 9.0, 1.0)), Scale=3.0, Distortion=9.0, Detail=4.0, Detail_Scale=1.4, Detail_Roughness=0.6)
    n = N.noise(N.v("MULTIPLY", co, (2.0, 40.0, 1.0)), 6.0, 6.0, 0.6)
    k = N.m("ADD", N.m("MULTIPLY", w, 0.6), N.m("MULTIPLY", n, 0.4))
    a = lin(PAL["wood"]); dark = tuple(c * 0.72 for c in a[:3]); light = tuple(min(1, c * 1.18) for c in a[:3])
    col = N.mix(N.smooth(k, 0.25, 0.75), dark, light)
    bump = N.node("ShaderNodeBump", None, 0, Height=n, Strength=0.05, Distance=0.0004)
    N.bsdf(Base_Color=col, Roughness=N.lerp(k, 0, 1, 0.5, 0.6), Specular_IOR_Level=0.45, Normal=bump, Coat_Weight=0.15, Coat_Roughness=0.35)
    _M[name] = m; return m


def screen_mat(name, a, b, strength=0.55, axis="Y", span=0.15):
    """Phone screen: flat emissive colour gradient under clear glass (no UI, no text)."""
    if name in _M: return _M[name]
    m = bpy.data.materials.new(name); N = NT(m); co = N.coord("Object"); x, y, z = N.xyz(co)
    t = N.lerp(y if axis == "Y" else x, -span / 2, span / 2)
    col = N.mix(t, lin(b), lin(a))
    N.bsdf(Base_Color=(0.004, 0.005, 0.005), Roughness=0.3, Emission_Color=col, Emission_Strength=strength, Coat_Weight=1.0, Coat_Roughness=0.03, Specular_IOR_Level=0.5)
    try: m.cycles.emission_sampling = "NONE"
    except Exception: pass
    _M[name] = m; return m


def holdout_mat(name="holdout"):
    if name in _M: return _M[name]
    m = bpy.data.materials.new(name); N = NT(m)
    h = N.t.nodes.new("ShaderNodeHoldout"); N.t.links.new(h.outputs[0], N.out.inputs[0]); _M[name] = m; return m


# ---------------------------------------------------------------- light, world, colour management
def sun(coll=None, strength=4.0, angle_deg=2.0, kelvin_k=5200):
    ld = bpy.data.lights.new("sun", "SUN"); ld.energy = strength; ld.angle = math.radians(angle_deg); ld.color = kelvin(kelvin_k)
    o = bpy.data.objects.new("sun", ld); (coll or C.scene.collection).objects.link(o)
    o.rotation_mode = "QUATERNION"; o.rotation_quaternion = (-S_SUN).to_track_quat("-Z", "Y")
    return o


def world(strength=0.4, k=6500):
    w = bpy.data.worlds.new("sky"); C.scene.world = w
    try: w.use_nodes = True
    except Exception: pass
    nt = w.node_tree; nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground"); out = nt.nodes.new("ShaderNodeOutputWorld")
    c = kelvin(k); bg.inputs[0].default_value = (c[0] * 0.92, c[1] * 0.95, c[2], 1); bg.inputs[1].default_value = strength
    nt.links.new(bg.outputs[0], out.inputs[0]); return bg


def area(name, coll, loc, target, size=2.0, power=6.0, k=6500, grp="fill"):
    ld = bpy.data.lights.new(name, "AREA"); ld.shape = "SQUARE"; ld.size = size; ld.energy = power; ld.color = kelvin(k)
    o = bpy.data.objects.new(name, ld); o.location = loc
    o.rotation_mode = "QUATERNION"; o.rotation_quaternion = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y")
    return link(o, coll, None, grp)


def window_gobo(name, coll, centre, dist=1.0, width=1.3, z0=0.22, z1=1.42, cols=2, rows=3, bar=0.045, lateral=0.0, mat=None,
                normal=None, grp="gobo"):
    """A wall with a 2 x 3 paned window between the sun and the set: it casts the soft window-frame shadows.
    Default: faces the sun and is never seen. With normal=(0, 1, 0) it is the set's back wall, window above the frame.
    A sun angle of 2 degrees softens the bars."""
    n = Vector(normal) if normal else U_SUN; t = Vector((-n.y, n.x, 0.0)); c = Vector(centre) + n * dist; up = Vector((0, 0, 1))
    V, F = [], []

    def quad(t0, t1, za, zb):
        k = len(V)
        for tt, zz in ((t0, za), (t1, za), (t1, zb), (t0, zb)): V.append(c + t * tt + up * zz)
        F.append((k, k + 1, k + 2, k + 3))
    W = 6.0; L0, L1 = lateral - width / 2, lateral + width / 2
    quad(-W, L0, -1.5, 4.0); quad(L1, W, -1.5, 4.0); quad(L0, L1, -1.5, z0); quad(L0, L1, z1, 4.0)
    for i in range(1, cols):
        tm = L0 + width * i / cols; quad(tm - bar / 2, tm + bar / 2, z0, z1)
    for j in range(1, rows):
        zm = z0 + (z1 - z0) * j / rows; quad(L0, L1, zm - bar / 2, zm + bar / 2)
    mat = mat or principled("gobo", "#d8cfc0", 0.9)
    return mesh_obj(name, V, F, mat, coll, grp, smooth=0)


def colour(sc, exposure=1.4, look_names=("AgX - Medium High Contrast", "Medium High Contrast")):
    v = sc.view_settings; sc.display_settings.display_device = "sRGB"; v.view_transform = "AgX"
    for ln in look_names:
        try: v.look = ln; break
        except Exception: continue
    v.exposure = exposure; v.gamma = 1.0
    try: sc.sequencer_colorspace_settings.name = "sRGB"
    except Exception: pass


def camera(name, coll, loc, look, lens=50.0, fstop=None, focus=None, ortho=None, up=(0, 0, 1)):
    cd = bpy.data.cameras.new(name); cd.lens = lens; cd.sensor_width = 36.0; cd.sensor_fit = "HORIZONTAL"
    cd.clip_start = 0.01; cd.clip_end = 100.0
    if ortho: cd.type = "ORTHO"; cd.ortho_scale = ortho
    o = bpy.data.objects.new(name, cd); o.location = loc; o.rotation_mode = "QUATERNION"
    fwd = Vector(look) - Vector(loc)
    q = fwd.to_track_quat("-Z", "Y")
    if Vector(up) != Vector((0, 0, 1)):                      # top-down camera: choose which world axis is image-up
        z = -fwd.normalized(); y = Vector(up).normalized(); x = y.cross(z).normalized(); y = z.cross(x)
        q = Matrix((x, y, z)).transposed().to_quaternion()
    o.rotation_quaternion = q
    if fstop:
        cd.dof.use_dof = True; cd.dof.aperture_fstop = fstop; cd.dof.aperture_blades = 0
        cd.dof.focus_distance = focus if isinstance(focus, (int, float)) else depth(o, focus or look)
    link(o, coll, None, "camera"); return o


def depth(cam, p):
    """Distance from the camera to p along its view axis (what world_to_camera_view calls z)."""
    loc = cam.location; fwd = cam.rotation_quaternion @ Vector((0, 0, -1))
    return (Vector(p) - loc).dot(fwd)


def project(sc, cam, p):
    """World point -> (x, y) normalised 0-1 of the frame (y down), and depth in metres."""
    from bpy_extras.object_utils import world_to_camera_view
    c = world_to_camera_view(sc, cam, Vector(p)); return [round(c.x, 5), round(1 - c.y, 5)], round(c.z, 4)


# ---------------------------------------------------------------- per-still layer modes
# show     seen and lit normally
# catch    seen as a shadow catcher: only the shadows of "show" objects land in the layer (as alpha)
# occlude  unseen shadow catcher: lights and shadows the "show" objects, but its own shadow is not caught
# light    unseen ordinary object: casts shadows and bounce light into what is seen (plates)
# matte    seen as a holdout (alpha 0) but still bounces light and casts shadows (the desk under an object layer)
# holdout  seen as a holdout and invisible to every other ray (the laptop's screen hole)
# hide     not rendered at all
MODES = ("show", "catch", "occlude", "light", "matte", "holdout", "hide")


def set_mode(o, mode):
    o.hide_render = mode == "hide"
    if mode == "hide": return
    o.is_shadow_catcher = mode in ("catch", "occlude")
    o.is_holdout = mode in ("holdout", "matte")
    o.visible_camera = mode in ("show", "catch", "matte", "holdout")
    rest = mode != "holdout"
    o.visible_diffuse = rest; o.visible_glossy = rest; o.visible_transmission = rest; o.visible_volume_scatter = rest
    o.visible_shadow = rest
