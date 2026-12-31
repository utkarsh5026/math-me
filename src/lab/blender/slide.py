"""
Slide's three lab looks: a wooden toy tray, a bakery and a music box. Run by build.py.

New here: numbers cut right through a painted face, or standing on it, in the
app's own font (set FONT to Fredoka 700 as a .ttf: open the .woff in
node_modules/@fontsource/fredoka with fonttools, set flavor to None, save); pictures of wood, cake and
gingham painted by Blender's materials, which the painter lays over a model;
and a tablecloth that Blender let fall over a table. The pictures are saved
beside this file as slide-*.webp.

A block is 1 wide and 1 deep, and stands on y = 0. The scene makes it the size
of a cell.
"""
FONT = os.environ.get('FONT', '/tmp/fredoka.ttf')
face_font = bpy.data.fonts.load(FONT)
H = 0.4  # how tall a block is, for its width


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


def tall_for(v): return 0.92 if v < 10 else 0.74


# ---------- numbers ----------
PLATE, DEEP = 0.022, 0.05
for v in range(1, 25):
    # A painted face with the number cut through it.
    lines, mid = outline(str(v), tall_for(v))
    p, f = flat(solid(lines, mid, DEEP / 2, PLATE, rounded(0.47, 0.12))); top = p[:, 1].max(); p[:, 1] += H + 0.05 - top
    model(f'cut{v}', hard((p, f), WHITE, 0.45, crisp=35), lit=lambda q: 0.3 + 0.7 * ss(H - 0.03, H + 0.035, q[:, 1]))
    # The same number standing up, to lay on a cake or a tile.
    p, f = flat(solid(lines, mid, 0.012, 0.022)); p[:, 1] -= p[:, 1].min()
    model(f'num{v}', hard((p, f), WHITE, 1, crisp=50), lit=True)

# ---------- wooden toys ----------
model('core', hard(at(rbox(0.485, H / 2, 0.485, 0.07, 3, 4), y=H / 2), WHITE, 0.25), lit=True)
model('ink', hard((np.array([[x, 0, z] for x, z in rounded(0.42, 0.08)]), [tuple(range(28))]), WHITE, 0.1), lit=True)


def tray(half, wide, high, r, wave=0.0):
    """A square frame with round corners: up the inside, over the top and down the outside."""
    prof = [(0, 0), (0, high - 0.06), (0.02, high - 0.02), (0.06, high), (wide - 0.06, high), (wide - 0.02, high - 0.02), (wide, high - 0.06), (wide, -0.22)]
    v, f = [], []; rows = []
    for d, y in prof: q = rounded(half + d, r + d, 10); rows.append(len(q)); v += [[x, y, z] for x, z in q]
    n = rows[0]
    for k in range(len(prof) - 1): f += [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for i in range(n)]
    return np.array(v), f


def slab(half, r, y=0.0): return np.array([[x, y, z] for x, z in rounded(half, r, 10)]), [tuple(range(40))]


model('tray', hard(tray(2.14, 0.3, 0.34, 0.1), WHITE, 0.4, crisp=60), lit=lambda p: 0.55 + 0.45 * ss(0, 0.3, p[:, 1]))
model('bed', hard(slab(2.16, 0.1), WHITE, 0.15), lit=True)
model('hole', hard(lathe([[0, 0.012], [0.4, 0.012], [0.43, 0.02], [0.455, 0.045], [0.475, 0.03], [0.48, 0]], 40), WHITE, 0.4, [(lambda x, y, z: (np.hypot(x, z) < 0.42) * 1.0, '#3a2350')]), lit=True)
model('table', hard(slab(9, 0.5), WHITE, 0.2), lit=True)
# Toys left lying about.
rings = [hard(at(lathe(curve([[0.1, 0, 0], [r, 0.0, 0], [r + 0.09, 0.11, 0], [r, 0.22, 0], [0.1, 0.22, 0]], 16)[:, :2], 28), y=0.1 + i * 0.22), c, 0.5) for i, (r, c) in enumerate(((0.46, '#ff8fb8'), (0.38, '#ffc83d'), (0.3, '#6fe0b8'), (0.22, '#6fd3ff')))]
model('rings', *rings, hard(at(ball(0.16, 18), y=1.1), '#a888e0', 0.6), hard(lathe([[0, 0], [0.5, 0], [0.54, 0.05], [0.5, 0.1], [0, 0.1]], 28), '#f3d3a6', 0.4))
model('car', hard(at(rbox(0.5, 0.16, 0.27, 0.12, 3, 4), y=0.3), '#ff8f7a', 0.6), hard(at(rbox(0.26, 0.15, 0.22, 0.11, 3, 4), x=-0.04, y=0.52), '#fff3e0', 0.6), *[hard(at(lathe([[0, 0], [0.13, 0], [0.16, 0.03], [0.16, 0.08], [0.13, 0.11], [0, 0.11]], 20), x, 0.16, z, rx=math.pi / 2 * s), '#7c56bd', 0.5) for x in (-0.28, 0.28) for z, s in ((0.24, 1), (-0.24, -1))])
model('peg', hard(lathe(curve([[0, 0, 0], [0.09, 0.0, 0], [0.09, 0.02, 0], [0.09, 0.7, 0], [0.085, 0.74, 0], [0.03, 0.9, 0], [0, 0.92, 0]], 26)[:, :2], 16), WHITE, 0.4), lit=True)

# ---------- bakery ----------
# A square cake, and glaze poured over it: a skin with drips of different lengths, melted into one.
model('cake', hard(at(rbox(0.455, 0.17, 0.455, 0.08, 4, 4), y=0.17), WHITE, 0.08), lit=lambda p: 0.7 + 0.3 * ss(0, 0.2, p[:, 1]))
rng = np.random.default_rng(4); parts = [(at(rbox(0.475, 0.06, 0.475, 0.06, 5, 4), y=H - 0.06), WHITE)]
for s in range(4):
    for k in np.linspace(-0.36, 0.36, 5):
        l = rng.uniform(0.05, 0.17); c, d = math.cos(s * math.pi / 2), math.sin(s * math.pi / 2); x, z = k + rng.uniform(-0.03, 0.03), 0.455
        parts.append((tube([[x * c + z * d, H - 0.06, z * c - x * d], [x * c + z * d, H - 0.09 - l / 2, z * c - x * d], [x * c + z * d, H - 0.1 - l, z * c - x * d]], [0.06, 0.05, 0.062], 10, 8), WHITE))
model('glaze', melt(parts, 0.022, 1500, smooth=5, shine=0.95), lit=True)
model('cherry', hard(at(ball(0.1, 18), y=0.085), '#ff4d6d', 1), hard(tube([[0, 0.17, 0], [0.02, 0.24, 0], [0.07, 0.3, 0]], 0.011, 6, 8), '#5fa653', 0.3), hard(lathe([[0, 0.05], [0.12, 0.05], [0.16, 0.025], [0.12, 0], [0, 0]], 24, lambda a, k: 1 + 0.12 * math.cos(a * 8)), '#fff8ec', 0.4), lit=True)
model('pearl', hard(ball(0.035, 10), WHITE, 0.9), lit=True)
model('paper', hard(lathe([[0, 0.012]] + [[q, 0.012] for q in np.linspace(0.1, 0.44, 12)] + [[0.46, 0.01]], 64, lambda a, k: 1 + 0.05 * (k == 13) * math.cos(a * 16)), '#ffffff', 0.05, [(lambda x, y, z: (np.abs(np.hypot(x, z) - 0.36) < 0.03) * (np.cos(np.arctan2(z, x) * 16) > 0) * 1.0, '#ff9dbb'), (lambda x, y, z: (np.abs(np.hypot(x, z) - 0.24) < 0.02) * 1.0, '#ffd3e0'), (lambda x, y, z: (np.hypot(x, z) < 0.12) * 1.0, '#ffb8cd')]), lit=True)
puff = [(at(ball([0.5, 0.36, 0.5], 20), y=0.62), WHITE)] + [(at(ball(0.27, 16), math.cos(a) * 0.32, 0.6, math.sin(a) * 0.32), WHITE) for a in np.arange(7) * 2 * math.pi / 7] + [(lathe([[0, 0], [0.42, 0], [0.4, 0.5], [0, 0.5]], 28), WHITE)]
model('toque', melt(puff, 0.03, 1800, shine=0.1), hard(lathe([[0.43, 0.0], [0.45, 0.02], [0.445, 0.24], [0.42, 0.26]], 32), '#ffd3e0', 0.2))
bun = lambda x, z, c: [hard(at(ball([0.3, 0.2, 0.3], 22), x, 0.2, z), c, 0.6, [(lambda a, y, b, x=x, z=z: ss(0.3, 0.39, y) * 0.5, '#fff2da')])]
model('buns', *bun(-0.32, 0, '#e8a55c'), *bun(0.32, 0.05, '#eab06a'), *bun(0, -0.42, '#dd9850'), *[hard(at(ball([0.3, 0.2, 0.3], 22), 0, 0.5, -0.12), '#efb870', 0.6)], hard(lathe([[0, 0.02], [0.75, 0.02], [0.86, 0.07], [0.88, 0.05], [0.76, -0.01], [0, -0.01]], 40), '#fff8ff', 0.6))
model('jug', hard(lathe(curve([[0, 0, 0], [0.3, 0.0, 0], [0.4, 0.2, 0], [0.34, 0.5, 0], [0.24, 0.72, 0], [0.3, 0.92, 0], [0.26, 0.9, 0], [0.2, 0.72, 0], [0, 0.7, 0]], 40)[:, :2], 32), '#bfe8ff', 0.8), hard(tube([[0.27, 0.78, 0], [0.52, 0.7, 0], [0.52, 0.42, 0], [0.36, 0.3, 0]], 0.05, 8, 18), '#ffffff', 0.8), lit=True)

# A cloth dropped over a round-cornered table by Blender's own cloth physics.
def drape(half, table, n=62, frames=60):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=n, y_subdivisions=n, size=half * 2, location=(0, 0, 0.1)); cl = bpy.context.object
    bpy.ops.mesh.primitive_cube_add(size=2, location=(0, 0, -1)); t = bpy.context.object; t.scale = (table, table, 1); bpy.ops.object.transform_apply(location=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.bevel(offset=0.5, segments=6, affect='EDGES'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    t.modifiers.new('c', 'COLLISION'); t.collision.thickness_outer = 0.02; t.collision.cloth_friction = 12
    k = cl.modifiers.new('k', 'CLOTH'); q = k.settings; q.quality = 12; q.mass = 0.25; q.bending_stiffness = 0.6; q.tension_stiffness = q.compression_stiffness = 18; k.collision_settings.collision_quality = 5; k.collision_settings.distance_min = 0.02
    sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = frames; k.point_cache.frame_end = frames
    for fr in range(1, frames + 1): sc.frame_set(fr)
    me = bpy.data.meshes.new_from_object(cl.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    v = np.array([p.co for p in me.vertices]) + [0, 0, 0.1]; v[:, 2] -= v[:, 2].max(); f = [tuple(p.vertices) for p in me.polygons]; bpy.data.objects.remove(cl); bpy.data.objects.remove(t); sc.frame_set(1)
    print('cloth falls to', v[:, 2].min().round(2), 'top', v[:, 2].max().round(2))
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1), f


model('drape', hard(drape(3.9, 2.95), WHITE, 0.05), reach=1.2)

# ---------- music box ----------
model('tile', hard(at(rbox(0.485, H / 2 - 0.02, 0.485, 0.075, 3, 5), y=H / 2 - 0.02), WHITE, 0.95), lit=True)
rim = rounded(0.4, 0.1, 6); model('wire', hard(tube([[x, 0, z] for x, z in rim + rim[:2]], 0.014, 6, 70), WHITE, 1), lit=True)
model('chest', hard(tray(2.14, 0.42, 0.36, 0.1), WHITE, 0.95, crisp=60), lit=lambda p: 0.55 + 0.45 * ss(0, 0.3, p[:, 1]))
trim = rounded(2.35, 0.3, 10); model('trim', hard(tube([[x, 0.37, z] for x, z in trim + trim[:2]], 0.035, 8, 160), WHITE, 1), lit=True)
# The lid, open behind the tray, with a cushion inside.
lid = [hard(at(rbox(2.56, 1.0, 0.12, 0.1, 6, 4), y=1.0), WHITE, 0.95)]
model('lid', *lid, lit=True)
cush = [(at(ball([0.42, 0.34, 0.12], 16), x, y), WHITE) for x in np.linspace(-1.9, 1.9, 6) for y in (0.42, 1.0, 1.58)]
model('cushion', melt(cush + [(at(rbox(2.3, 0.85, 0.06, 0.05), y=1.0), WHITE)], 0.05, 3600, smooth=4, shine=0.12), reach=0.4)
gear = lambda n, r, d: [[math.cos(a) * q, math.sin(a) * q] for i in range(n) for a, q in ((i * 2 * math.pi / n, r), ((i + 0.25) * 2 * math.pi / n, r), ((i + 0.4) * 2 * math.pi / n, r + d), ((i + 0.85) * 2 * math.pi / n, r + d))]


def plate_of(pts, h, hole=0.0):
    c = bpy.data.curves.new('g', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = h; c.bevel_depth = 0.012; c.bevel_resolution = 1
    for ring in [pts] + ([[[math.cos(a) * hole + math.cos(b) * o, math.sin(a) * hole + math.sin(b) * o] for a in np.linspace(0, 2 * math.pi, 14)[:-1]] for b, o in HOLES] if hole else []):
        s = c.splines.new('POLY'); s.points.add(len(ring) - 1); s.use_cyclic_u = True
        for q, (x, y) in zip(s.points, ring): q.co = (x, y, 0, 1)
    return flat(c)


HOLES = [(b, 0.52) for b in np.arange(5) * 2 * math.pi / 5]
model('gear', hard(plate_of(gear(18, 0.88, 0.12), 0.05, 0.19), WHITE, 1, crisp=40), hard(lathe([[0, 0.13], [0.12, 0.13], [0.15, 0.1], [0.15, 0]], 20), WHITE, 1), lit=True)
model('key', hard(tube([[0, 0, 0], [0.45, 0, 0]], 0.07, 10, 6), WHITE, 1), *[hard(at(lathe(curve([[0.13, -0.045, 0], [0.24, -0.05, 0], [0.31, 0, 0], [0.24, 0.05, 0], [0.13, 0.045, 0], [0.1, 0, 0], [0.13, -0.045, 0]], 20)[:, :2], 28), 0.62, 0, z, rx=0), WHITE, 1) for z in (-0.25, 0.25)], lit=True)
model('disc', hard(lathe([[0, 0.05], [0.36, 0.05], [0.4, 0.06], [0.44, 0.045], [0.45, 0]], 40), WHITE, 1, [(lambda x, y, z: (np.abs(np.hypot(x, z) - 0.2) < 0.02) * 0.4, '#a06a20')]), lit=True)
model('note', hard(at(ball([0.13, 0.1, 0.06], 14), rz=0.4), WHITE, 0.6), hard(tube([[0.11, 0.03, 0], [0.11, 0.42, 0]], 0.022, 6, 4), WHITE, 0.6), hard(tube([[0.11, 0.42, 0], [0.24, 0.32, 0], [0.24, 0.2, 0]], [0.035, 0.03, 0.012], 6, 8), WHITE, 0.6), lit=True)

# ---------- pictures ----------
def picture(name, build, size=512, quality=82):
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
    sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = quality; sc.render.filepath = os.path.join(HERE, name + '.webp'); bpy.ops.render.render(write_still=True)
    for o in (ob, cam): bpy.data.objects.remove(o)
    print(name + '.webp', os.path.getsize(sc.render.filepath) // 1024, 'KB', flush=True)


def ramp(node, fac, stops):
    r = node('ValToRGB', [(0, fac)]); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(0.5)
    for q, (at_, c) in zip(e, stops): q.position = at_; q.color = (c, c, c, 1) if np.isscalar(c) else (*c, 1)
    return r.outputs[0]


def wood(node, co):
    """Rings of a tree, cut along their length, with fine pores. Light, so any paint can go over it."""
    long = node('Mapping', [('Vector', co)], Scale=(1.0, 0.13, 1.0), Location=(0.3, 0.2, 0)).outputs[0]
    bend = node('TexNoise', [('Vector', long)], Scale=2.2, Detail=3.0).outputs[1]
    way = node('MixRGB', [(1, long), (2, bend)], i0=0.22).outputs[0]
    rings = node('TexWave', [('Vector', way)], Scale=3.4, Distortion=2.5, Detail=3.0, _wave_profile='SAW').outputs[0]
    fine = node('TexNoise', [('Vector', node('Mapping', [('Vector', co)], Scale=(60, 2.2, 1)).outputs[0])], Scale=1.6, Detail=4.0).outputs[0]
    a = ramp(node, rings, [(0, (1.0, 0.95, 0.87)), (0.75, (0.94, 0.85, 0.71)), (1, (0.87, 0.73, 0.56))]); b = ramp(node, fine, [(0.35, 0.86), (0.6, 1.0)])
    return node('MixRGB', [(1, a), (2, b)], i0=1.0, _blend_type='MULTIPLY').outputs[0]


def sponge(node, co):
    big = ramp(node, node('TexVoronoi', [('Vector', co)], Scale=17.0).outputs[0], [(0.04, 0.6), (0.24, 1.0)]); little = ramp(node, node('TexNoise', [('Vector', co)], Scale=26.0, Detail=4.0).outputs[0], [(0.36, 0.76), (0.58, 1.0)])
    return node('MixRGB', [(1, big), (2, little)], i0=1.0, _blend_type='MULTIPLY').outputs[0]


def gingham(node, co):
    sep = node('SeparateXYZ', [(0, co)]).outputs; thread = ramp(node, node('TexNoise', [('Vector', co)], Scale=120.0, Detail=1.0).outputs[0], [(0.3, 0.93), (0.7, 1.0)])
    band = [node('Math', [(0, node('Math', [(0, node('Math', [(0, sep[k])], i1=5.0, _operation='MULTIPLY').outputs[0])], _operation='FRACT').outputs[0])], i1=0.5, _operation='GREATER_THAN').outputs[0] for k in (0, 1)]
    how = node('Math', [(0, node('Math', [(0, band[0]), (1, band[1])], _operation='ADD').outputs[0])], i1=0.5, _operation='MULTIPLY').outputs[0]
    return node('MixRGB', [(1, ramp(node, how, [(0, (1, 0.97, 0.95)), (0.5, (1, 0.66, 0.74)), (1, (0.98, 0.36, 0.5))])), (2, thread)], i0=1.0, _blend_type='MULTIPLY').outputs[0]


def paint(node, co): return node('MixRGB', [(2, node('RGBToBW', [(0, wood(node, co))]).outputs[0])], i0=0.32, i1=(1, 1, 1, 1)).outputs[0]


picture('slide-wood', wood); picture('slide-grain', paint); picture('slide-sponge', sponge, 256); picture('slide-gingham', gingham, 256)
