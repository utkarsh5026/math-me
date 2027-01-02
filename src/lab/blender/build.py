"""
Sculpts the lab's characters in Blender: cast.py (Kitchen) into cast.bin and pi.py (Pi) into pi.bin.

    pip install bpy numpy      (Blender as a Python package; made with 5.3)
    python src/lab/blender/build.py            (both)
    python src/lab/blender/build.py pi         (one)
    python src/lab/blender/build.py cakes      (Pancakes', into cakes.bin; needs FONT, see slide.py)
    python src/lab/blender/build.py curtain    (Curtain's two theatres, into curtain.bin; needs FONT)
    python src/lab/blender/build.py pastme     (Past Me's two worlds, into pastme.bin; needs FONT)
    python src/lab/blender/build.py dough      (Make 24's, into dough.bin; dough.py says what else it needs)
    python src/lab/blender/build.py beat       (Beat Tables', into beat.bin; its sky is beat_sky.py)
    python src/lab/blender/build.py mines      (Mines' two worlds, into mines.bin; needs FONT)
    python src/lab/blender/build.py wrap       (Wrap's two worlds, into wrap.bin)
    python src/lab/blender/build.py village    (the Dollar Game's two villages, into village.bin; needs FONT)
    python src/lab/blender/build.py rolls      (Roll's basket, and the lamp house it beat, into rolls.bin)
    python src/lab/blender/build.py keys       (Keys' two worlds and their pictures, into keys.bin; needs FONT)

Everything is in the game's own space (x right, y up, z towards you) and sits
around the same middle as the solid it stands in for, so the scene's own
animation moves it. Soft bodies are several shapes melted into one skin; every
corner then gets a colour, how wet it looks, and how much light Blender says
reaches it (baked once here, so a phone does no work for it).
"""
import json, math, os, struct, sys
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
WHITE, INK, CREAM = '#ffffff', '#2a1f5c', '#fff2da'
MODELS = []
# Blender opens with a cube in the middle, which would shade everything.
bpy.ops.wm.read_factory_settings(use_empty=True)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]) if isinstance(h, str) else np.array(h, float)


def ss(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


# ---------- shapes: (points, faces) ----------

def ball(r=1.0, n=24):
    r = np.array(r if np.ndim(r) else [r] * 3, float)
    seg, rings = n, n // 2
    v = [[0, -1, 0]] + [[math.cos(a) * math.sin(b), -math.cos(b), math.sin(a) * math.sin(b)] for b in (np.arange(1, rings) * math.pi / rings) for a in np.arange(seg) * 2 * math.pi / seg] + [[0, 1, 0]]
    f = [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
    for j in range(rings - 2):
        f += [(1 + j * seg + i, 1 + (j + 1) * seg + i, 1 + (j + 1) * seg + (i + 1) % seg, 1 + j * seg + (i + 1) % seg) for i in range(seg)]
    top, s = len(v) - 1, 1 + (rings - 2) * seg
    f += [(s + i, top, s + (i + 1) % seg) for i in range(seg)]
    return np.array(v) * r, f


def rbox(hx, hy, hz, r, n=5, m=4):
    """A box with round edges and points all over its sides, so light can fade across them."""
    h, r = np.array([hx, hy, hz], float), min(r, hx, hy, hz)
    c = h - r
    line = [np.concatenate([-c[a] - r * np.tan(np.linspace(math.pi / 4, 0, m + 1)), np.linspace(-c[a], c[a], n + 1)[1:-1], c[a] + r * np.tan(np.linspace(0, math.pi / 4, m + 1))]) for a in range(3)]
    v, f, seen = [], [], {}
    for ax in range(3):
        b, e = (ax + 1) % 3, (ax + 2) % 3
        for s in (-1, 1):
            ids = []
            for q in line[e]:
                row = []
                for p in line[b]:
                    x = np.zeros(3); x[ax], x[b], x[e] = s * h[ax], p, q
                    core = np.clip(x, -c, c); d = x - core; x = core + d / (np.linalg.norm(d) or 1) * r
                    k = tuple(np.round(x, 5))
                    if k not in seen: seen[k] = len(v); v.append(x)
                    row.append(seen[k])
                ids.append(row)
            for j in range(len(ids) - 1):
                for i in range(len(ids[0]) - 1):
                    q = [ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i]]
                    f.append(tuple(q if s > 0 else q[::-1]))
    return np.array(v), f


def lathe(pts, n=36, wave=None):
    """Points of [radius, height] spun round. wave(angle, step) bends the radius."""
    v, f = [], []
    for k, (r, y) in enumerate(pts):
        for a in np.arange(n) * 2 * math.pi / n:
            q = r * (wave(a, k) if wave else 1)
            v.append([math.cos(a) * q, y, math.sin(a) * q])
    for k in range(len(pts) - 1):
        f += [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for i in range(n)]
    for k, turn in ((0, False), (len(pts) - 1, True)):
        if pts[k][0] > 1e-4:
            v.append([0, pts[k][1], 0]); c = len(v) - 1
            f += [(c, k * n + (i + 1) % n, k * n + i) if turn else (c, k * n + i, k * n + (i + 1) % n) for i in range(n)]
    return np.array(v, float), f


def curve(pts, n):
    """A smooth line through a few points."""
    p = np.array(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for t in np.linspace(0, len(pts) - 1, n):
        i = min(int(t), len(pts) - 2); u = t - i; a, b, c, d = p[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)


def tube(pts, r, n=10, steps=14, flat=1.0):
    """A bent rod whose thickness follows r, with round ends."""
    p = curve(pts, steps); rr = np.interp(np.linspace(0, 1, steps), np.linspace(0, 1, len(r)), r) if np.ndim(r) else np.full(steps, r)
    d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
    ends = [(p[0] - d[0] * rr[0] * math.sin(a), rr[0] * math.cos(a), d[0]) for a in (1.5, 1.0, 0.5)]
    ends2 = [(p[-1] + d[-1] * rr[-1] * math.sin(a), rr[-1] * math.cos(a), d[-1]) for a in (0.5, 1.0, 1.5)]
    rings, v, f, side = ends + list(zip(p, rr, d)) + ends2, [], [], None
    for c, q, t in rings:
        side = np.cross([0, 0, 1] if abs(t[2]) < 0.9 else [0, 1, 0], t) if side is None else side - t * side.dot(t)
        side = side / np.linalg.norm(side); up = np.cross(t, side)
        v += [c + (side * math.cos(a) + up * math.sin(a) * flat) * q for a in np.arange(n) * 2 * math.pi / n]
    for k in range(len(rings) - 1):
        f += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    v += [rings[0][0], rings[-1][0]]; a, b, l = len(v) - 2, len(v) - 1, (len(rings) - 1) * n
    f += [(a, (i + 1) % n, i) for i in range(n)] + [(b, l + i, l + (i + 1) % n) for i in range(n)]
    return np.array(v), f


def puff_shape(outline, h, r=0.05, n=72, rings=6):
    """An outline seen from the front, with a thickness h and a round rim."""
    o = curve(list(outline) + [outline[0]], n)[:-1, :2]; mid = o.mean(0); n = len(o)
    d = np.roll(o, -1, 0) - np.roll(o, 1, 0); out = np.stack([d[:, 1], -d[:, 0]], 1); out /= np.linalg.norm(out, axis=1)[:, None]
    if np.sum(out * (o - mid)) < 0: out = -out
    v, f = [], []
    rim = [(math.cos(a) * r - r, math.sin(a) * r + (h - r)) for a in np.linspace(math.pi / 2, 0, 6)]
    levels = [(k, None, h) for k in np.linspace(0.12, 0.88, rings)] + [(1, x, z) for x, z in rim] + [(1, x, -z) for x, z in rim[::-1]] + [(k, None, -h) for k in np.linspace(0.88, 0.12, rings)]
    for k, x, z in levels:
        q = o + out * (x if x is not None else -r) if k == 1 or x is not None else mid + (o - out * r - mid) * k
        v += [[a, b, z] for a, b in q]
    for j in range(len(levels) - 1): f += [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for i in range(n)]
    v += [[*mid, h], [*mid, -h]]; a, b, l = len(v) - 2, len(v) - 1, (len(levels) - 1) * n
    f += [(a, i, (i + 1) % n) for i in range(n)] + [(b, l + (i + 1) % n, l + i) for i in range(n)]
    return np.array(v), f


def at(shape, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    v, f = shape
    m = np.array(Euler((rx, ry, rz), 'XYZ').to_matrix()); s = np.array(s if np.ndim(s) else [s] * 3, float)
    return (v * s) @ m.T + [x, y, z], (f if np.prod(s) > 0 else [q[::-1] for q in f])


# ---------- skins ----------

def to_mesh(name, v, f, tidy=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], [tuple(q) for q in f]); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if not tidy: return ob
    import bmesh
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free()
    return ob


def dress(v, col, paint):
    """Paint is a list of (how much here from 0 to 1, colour)."""
    c = np.broadcast_to(rgb(col), (len(v), 3)).copy() if np.ndim(col) < 2 else col.copy()
    for how, k in paint or []: w = how(v[:, 0], v[:, 1], v[:, 2])[:, None]; c = c * (1 - w) + rgb(k) * w
    return c


def hard(shape, col, shine=0.3, paint=None, crisp=None, tidy=True):
    """One piece as it is. crisp: sharper than this many degrees stays an edge. tidy: works out which way is out."""
    ob = to_mesh('hard', *shape, tidy); me = ob.data; me.shade_smooth()
    if crisp: me.set_sharp_from_angle(angle=math.radians(crisp))
    me.calc_loop_triangles()
    tri = np.array([t.loops for t in me.loop_triangles]); vi = np.array([l.vertex_index for l in me.loops]); co = np.array([x.co for x in me.vertices]); n = np.array([x.vector for x in me.corner_normals])
    p, q = co[vi], n; bpy.data.objects.remove(ob)
    return p[tri.ravel()], q[tri.ravel()], dress(p, col, paint)[tri.ravel()], np.full(tri.size, shine)


def melt(parts, voxel=0.03, tris=3000, soft=0.012, smooth=6, shine=0.3, paint=None):
    """Several (shape, colour) melted into one skin."""
    v, f = [], []
    trees = []
    for (pv, pf), _ in parts:
        f += [tuple(i + len(v) for i in q) for q in pf]; v += list(pv)
        trees.append(BVHTree.FromPolygons([tuple(p) for p in pv], [tuple(q) for q in pf]))
    ob = to_mesh('melt', v, f); bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
    m = ob.modifiers.new('s', 'SMOOTH'); m.factor = 0.5; m.iterations = smooth
    dg = bpy.context.evaluated_depsgraph_get(); hi = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    kd = KDTree(len(hi.vertices))
    for i, x in enumerate(hi.vertices): kd.insert(x.co, i)
    kd.balance(); hn = np.array([x.vector for x in hi.vertex_normals])
    hi.calc_loop_triangles()
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / len(hi.loop_triangles))
    dg = bpy.context.evaluated_depsgraph_get(); lo = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); lo.calc_loop_triangles()
    p = np.array([x.co for x in lo.vertices]); tri = np.array([t.vertices for t in lo.loop_triangles])
    n = np.array([np.mean([hn[i] for _, i, _ in kd.find_n(Vector(x), 4)], axis=0) for x in p]); n /= np.linalg.norm(n, axis=1)[:, None]
    d = np.array([[t.find_nearest(Vector(x))[3] for t in trees] for x in p]); w = np.exp(-(d - d.min(1)[:, None]) / soft); w /= w.sum(1)[:, None]
    c = dress(p, w @ np.array([rgb(k) for _, k in parts]), paint)
    bpy.data.objects.remove(ob); t = tri.ravel()
    return p[t], n[t], c[t], np.full(t.size, shine)


# ---------- light ----------

def bake(p, tri, n, near, reach):
    """How much of the sky each corner sees, from 0 to 1."""
    v = p + n * 0.004
    # Every triangle faces the way its corners say is out.
    a, b, c = v[tri[:, 0]], v[tri[:, 1]], v[tri[:, 2]]; turned = np.einsum('ij,ij->i', np.cross(b - a, c - a), n[tri].sum(1)) < 0
    tri = np.where(turned[:, None], tri[:, ::-1], tri)
    ob = to_mesh('bake', v, tri, False); me = ob.data; me.shade_smooth()
    a = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = a
    mat = bpy.data.materials.get('m') or bpy.data.materials.new('m'); me.materials.append(mat)
    others = [to_mesh('near', *s) for s in near]
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 96; s.cycles.device = 'CPU'
    if not s.world: s.world = bpy.data.worlds.new('w')
    s.world.light_settings.distance = reach
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    got = np.zeros(len(v) * 4); me.color_attributes['ao'].data.foreach_get('color', got)
    for o in [ob] + others: bpy.data.objects.remove(o)
    return got.reshape(-1, 4)[:, 0]


def model(name, *pieces, near=(), reach=0.7, lit=False):
    p, n, c, s = (np.concatenate([q[k] for q in pieces]) for k in range(4))
    lo, hi = p.min(0), p.max(0); mid = (lo + hi) / 2; half = max((hi - lo).max() / 2, 1e-6)
    key = np.concatenate([np.round((p - mid) / half * 32767), np.round(n * 60) * 2, np.round(c * 255), np.round(s[:, None] * 255)], 1).astype(np.int32)
    u, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.ravel()
    tri = back.reshape(-1, 3); tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    ao = lit(p[first]) if callable(lit) else np.ones(len(u)) if lit else np.clip(bake(p[first], tri, n[first], near, reach), 0, 1)
    # In the order they're used, which packs and draws better.
    _, o = np.unique(tri.ravel(), return_index=True); order = tri.ravel()[np.sort(o)]; to = np.zeros(len(u), int); to[order] = np.arange(len(order)); u, ao, tri = u[order], ao[order], to[tri]
    assert len(u) < 65536
    b = np.zeros(len(u), dtype=[('p', '<i2', 3), ('s', '<i2'), ('n', 'i1', 4), ('c', 'u1', 4)])
    b['p'], b['s'], b['c'][:, :3], b['c'][:, 3] = u[:, :3], u[:, 9] * 128, u[:, 6:9], np.round(ao * 255); b['n'][:, :3] = np.clip(u[:, 3:6], -127, 127)
    MODELS.append((dict(name=name, mid=[round(float(x), 5) for x in mid], half=round(float(half), 6), verts=len(u), tris=len(tri)), b.tobytes(), tri.astype('<u2').tobytes()))
    print(f'{name:14} {len(u):6} corners {len(tri):6} triangles  light {ao.min():.2f} to {ao.max():.2f}', flush=True)


# ---------- pictures ----------

def picture(name, build, size=512, quality=82, to='../../components'):
    """What a material looks like on a flat square, straight from above, with no light on it."""
    sc = bpy.context.scene; bpy.ops.mesh.primitive_plane_add(size=2); ob = bpy.context.object; m = bpy.data.materials.new(name); m.use_nodes = True; ob.data.materials.append(m); t = m.node_tree; t.nodes.clear()
    out, em = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeEmission'); t.links.new(em.outputs[0], out.inputs[0]); co = t.nodes.new('ShaderNodeTexCoord')
    def node(kind, links=(), **sets):
        q = t.nodes.new('ShaderNode' + kind)
        for k, x in sets.items():
            if k.startswith('_'): setattr(q, k[1:], x)
            else: q.inputs[int(k[1:]) if k[0] == 'i' and k[1:].isdigit() else k.replace('0', ' ')].default_value = x
        for i, s in links: t.links.new(s, q.inputs[i])
        return q
    t.links.new(build(node, co.outputs['Object']), em.inputs[0])
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2; cam.location = (0, 0, 2); bpy.context.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = False; sc.render.resolution_x = sc.render.resolution_y = size; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = quality; sc.render.filepath = os.path.join(HERE, to, name + '.webp'); bpy.ops.render.render(write_still=True)
    for o in (ob, cam): bpy.data.objects.remove(o)
    print(name + '.webp', os.path.getsize(sc.render.filepath) // 1024, 'KB', flush=True)


def ramp(node, fac, stops):
    r = node('ValToRGB', [(0, fac)]); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(0.5)
    for q, (at_, c) in zip(e, stops): q.position = at_; q.color = (c, c, c, 1) if np.isscalar(c) else (*c, 1)
    return r.outputs[0]


# ---------- numbers and flat shapes (a file that uses them loads the app's font as face_font first) ----------

def flat(ob_data, flip=True):
    """A curve or text as (points, faces), lying on its back so it reads from above."""
    ob = bpy.data.objects.new('t', ob_data); bpy.context.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    import bmesh
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4); b.to_mesh(me); b.free()
    v = np.array([p.co for p in me.vertices]); f = [tuple(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(ob)
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1), f


def words(s, tall, res=5):
    t = bpy.data.curves.new('w', 'FONT'); t.body = s; t.font = face_font; t.size = tall; t.align_x = 'CENTER'; t.align_y = 'CENTER'; t.resolution_u = res
    t.space_character = 1.0 if len(s) > 1 else 0.94
    return t


def outline(s, tall):
    """The number's edge as closed lines, and its middle at 0."""
    ob = bpy.data.objects.new('o', words(s, tall)); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.ops.object.convert(target='CURVE')
    c = bpy.context.view_layer.objects.active; out = []
    for s_ in c.data.splines: out.append([(tuple(p.co), tuple(p.handle_left), tuple(p.handle_right)) for p in s_.bezier_points])
    bpy.data.objects.remove(c)
    # Walk round each line in even steps. The font folds back on itself in the waist of an 8, and a fold grows a spike when its edge is rounded.
    walked = []
    for s_ in out:
        fine = [np.array(a[0]) * (1 - u) ** 3 + 3 * np.array(a[2]) * u * (1 - u) ** 2 + 3 * np.array(b[1]) * u * u * (1 - u) + np.array(b[0]) * u ** 3 for a, b in zip(s_, s_[1:] + s_[:1]) for u in np.arange(12) / 12]
        kept = fine[:1]
        for q in fine:
            if np.linalg.norm(q - kept[-1]) > 0.034 * tall and np.linalg.norm(q - kept[0]) > 0.02 * tall: kept.append(q)
        if len(kept) > 5: walked.append(kept)
    p = np.array([q for s_ in walked for q in s_]); return walked, (p.min(0) + p.max(0)) / 2


def rounded(h, r, n=7):
    return [(math.cos(a) * r + sx * (h - r), math.sin(a) * r + sy * (h - r)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for a in np.linspace(a0, a0 + math.pi / 2, n)]


def solid(lines, mid, thick, edge, plate=None):
    """Closed lines as a slab with round edges. With `plate`, they are holes in it instead."""
    c = bpy.data.curves.new('p', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.resolution_u = 3; c.extrude = thick; c.bevel_depth = edge; c.bevel_resolution = 1; c.offset = -edge
    if plate:
        sp = c.splines.new('POLY'); sp.points.add(len(plate) - 1); sp.use_cyclic_u = True
        for q, (x, y) in zip(sp.points, plate): q.co = (x, y, 0, 1)
    for s_ in lines:
        b = c.splines.new('POLY'); b.points.add(len(s_) - 1); b.use_cyclic_u = True
        for q, pt in zip(b.points, s_): q.co = (*(pt - mid)[:2], 0, 1)
    return c


for part in sys.argv[1:] or ('cast', 'pi'):
    MODELS.clear()
    exec(open(os.path.join(HERE, part + '.py')).read())
    head = json.dumps([m[0] for m in MODELS]).encode(); head += b' ' * (-len(head) % 4)
    body = b''.join(v + i + b'\0' * (-len(i) % 4) for _, v, i in MODELS)
    open(os.path.join(HERE, part + '.bin'), 'wb').write(struct.pack('<I', len(head)) + head + body)
    print(part + '.bin', (len(head) + len(body)) // 1024, 'KB,', sum(m[0]['tris'] for m in MODELS), 'triangles')
