"""
Slide's wooden toy tray: blocks with their numbers cut through a painted face,
the tray, the hole Pi lives in and a few toys. Run by build.py.

The numbers are the app's own font (set FONT to Fredoka 700 as a .ttf: open the
.woff in node_modules/@fontsource/fredoka with fonttools, set flavor to None,
save). `picture` paints a Blender material as a small image that a model can
wear (`pic` in the painter): wood here. pack.py puts the models and the
pictures into src/components.

A block is 1 wide and 1 deep, and stands on y = 0. The game makes it the size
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

# ---------- wooden toys ----------
model('core', hard(at(rbox(0.485, H / 2, 0.485, 0.07, 3, 4), y=H / 2), WHITE, 0.25), lit=True)
# A painted face with nothing cut in it: Maths mode prints a sum on it.
c = solid([], None, DEEP / 2, PLATE, rounded(0.47, 0.12)); p, f = flat(c); p[:, 1] += H + 0.05 - p[:, 1].max(); model('face', hard((p, f), WHITE, 0.45, crisp=35), lit=True)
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
    sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = quality; sc.render.filepath = os.path.join(HERE, '../../components', name + '.webp'); bpy.ops.render.render(write_still=True)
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


def paint(node, co): return node('MixRGB', [(2, node('RGBToBW', [(0, wood(node, co))]).outputs[0])], i0=0.32, i1=(1, 1, 1, 1)).outputs[0]


picture('slide-wood', wood); picture('slide-grain', paint)
