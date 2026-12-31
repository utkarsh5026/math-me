"""
Pancakes' breakfast: a soft pancake, its numbers in chocolate, two spatulas,
butter, syrup, fruit, Pi's hat, a cloth Blender let fall over a table and one
it let fall over a picnic hill. Run by build.py; set FONT as slide.py says.

A pancake is 1 across from its middle and 1 thick. The painter bends it
(`bend`), so its faces have rings all the way in.
"""
face_font = bpy.data.fonts.load(os.environ.get('FONT', '/tmp/fredoka.ttf'))


def mesh_of(ob, tidy=True):
    """An object with everything Blender does to it, as (points, faces) in the game's space."""
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    if tidy:
        import bmesh
        b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4); b.to_mesh(me); b.free()
    v = np.array([p.co for p in me.vertices]); return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1), [tuple(p.vertices) for p in me.polygons]


# ---------- the pancake ----------
def cake():
    side = [[1 - 0.115, 0.5], [1 - 0.05, 0.44], [1 - 0.016, 0.31], [0.997, 0.14], [0.99, 0.0], [0.998, -0.14], [1 - 0.016, -0.31], [1 - 0.05, -0.44], [1 - 0.115, -0.5]]
    top = [[r, 0.47 + 0.03 * r] for r in (0, 0.14, 0.28, 0.42, 0.55, 0.67, 0.78)]
    v, f = lathe(top + side + [[r, -y] for r, y in top[::-1]], 56)
    # Poured by hand: never quite round, and the soft side bulges here and there.
    a, r = np.arctan2(v[:, 2], v[:, 0]), np.hypot(v[:, 0], v[:, 2]); k = 1 + ss(0.5, 1, r) * (0.008 * np.sin(a * 3 + 1) + 0.006 * np.sin(a * 5) + 0.007 * np.sin(a * 11 + v[:, 1] * 5) * (np.abs(v[:, 1]) < 0.4))
    v[:, 0] *= k; v[:, 2] *= k; v[:, 1] += 0.012 * np.sin(v[:, 0] * 6) * np.cos(v[:, 2] * 5) * (r < 0.8)
    return v, f


model('cake', hard(cake(), '#ffdf9e', 0.2, [(lambda x, y, z: ss(0.2, 0.42, np.abs(y)) * ss(0.86, 0.95, np.hypot(x, z)), '#dd9a48'), (lambda x, y, z: ss(0.95, 0.86, np.hypot(x, z)), '#ffd592')]), lit=True)

for d in range(1, 10):
    # `outline` walks round the number in even steps, which keeps the font's folds from growing spikes.
    lines, mid = outline(str(d), 1.36); c = solid(lines, mid, 0.02, 0.04); c.bevel_resolution = 2; v, f = flat(c)
    # Standing up and facing you, 1 tall, its middle at 0. White: the game gives it a colour.
    v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); lo, hi = v.min(0), v.max(0); v = (v - (lo + hi) / 2) / (hi[1] - lo[1])
    model(f'choc{d}', hard((v, f), WHITE, 0.5, crisp=50), lit=True)

# ---------- plate, stand, spatulas ----------
model('china', hard(lathe(curve([[0, 0, 0], [1.2, 0, 0], [1.75, 0.0, 0], [2.02, 0.05, 0], [2.24, 0.13, 0], [2.29, 0.12, 0], [2.24, 0.06, 0], [1.9, -0.1, 0], [1.2, -0.16, 0], [1.15, -0.2, 0], [0, -0.2, 0]], 44)[:, :2], 72), '#fbf6ff', 0.75, [(lambda x, y, z: (np.abs(np.hypot(x, z) - 2.1) < 0.045) * (y > 0) * 1.0, '#74cdf2'), (lambda x, y, z: (np.abs(np.hypot(x, z) - 2.24) < 0.03) * 1.0, '#ffc6d9')]), lit=True)
model('slate', hard(lathe(curve([[0, 0, 0], [1.6, 0, 0], [2.18, 0, 0], [2.26, -0.05, 0], [2.24, -0.16, 0], [2.1, -0.2, 0], [0, -0.2, 0]], 34)[:, :2], 64), '#f3c891', 0.35, [(lambda x, y, z: (0.5 + 0.5 * np.sin(z * 11 + np.sin(x * 2) * 1.4)) * 0.4, '#dda468')]), lit=True)


def blade(slots):
    """A flat metal blade with round corners and slots, lying down: 2.3 across, 2 deep, its front edge at 0."""
    c = bpy.data.curves.new('b', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = 0.012; c.bevel_depth = 0.022; c.bevel_resolution = 2
    def ring(x, y, hx, hy, r):
        s = c.splines.new('POLY'); q = [(x + sx * (hx - r) + r * math.cos(a), y + sy * (hy - r) + r * math.sin(a)) for sx, sy, b in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in np.linspace(b * math.pi / 2, (b + 1) * math.pi / 2, 7)]
        s.points.add(len(q) - 1); s.use_cyclic_u = True
        for p, (a, b) in zip(s.points, q): p.co = (a, b, 0, 1)
    ring(0, 1, 1.15, 1.0, 0.3)
    for x in slots: ring(x, 1, 0.075, 0.55, 0.07)
    ob = bpy.data.objects.new('b', c); bpy.context.collection.objects.link(ob); out = mesh_of(ob); bpy.data.objects.remove(ob); return out


# The first one's handle goes off to the right; it is held by nobody you can see.
model('turner', hard(blade((-0.62, -0.31, 0, 0.31, 0.62)), '#e4e0f5', 1, crisp=40), hard(tube([[1.05, 0, -1], [1.35, 0.02, -1], [1.62, 0.16, -1], [2.0, 0.2, -1]], 0.06, 10, 18), '#d8d2ee', 1), hard(tube([[1.95, 0.2, -1], [2.6, 0.24, -1], [4.0, 0.32, -1]], [0.1, 0.14, 0.12], 14, 12), '#7b61ff', 0.6), lit=True)
# The second is Pi's ride: a short, broad handle with a cushion to stand on, and two little wings.
wing_ = [(at(ball([0.34, 0.07, 0.17], 18), 0.3, 0.02, 0), WHITE), (at(ball([0.25, 0.06, 0.13], 16), 0.24, -0.02, 0.17), WHITE), (at(ball([0.17, 0.05, 0.1], 14), 0.17, -0.05, 0.3), WHITE)]
model('ride', hard(blade((-0.62, -0.31, 0, 0.31, 0.62)), '#e4e0f5', 1, crisp=40), hard(tube([[1.05, 0, -1], [1.35, 0.0, -1], [1.7, 0.0, -1]], [0.08, 0.1, 0.14], 12, 10), '#d8d2ee', 1), hard(at(ball([0.62, 0.13, 0.5], 28), 2.2, 0.0, -1), '#7b61ff', 0.5), hard(at(ball([0.47, 0.1, 0.38], 26), 2.2, 0.09, -1), '#ff9dbb', 0.15), lit=True)
model('feather', melt(wing_, 0.02, 900, shine=0.15), lit=True)

# ---------- on top ----------
model('butter', hard(rbox(0.27, 0.13, 0.27, 0.06, 4, 4), '#ffe98a', 0.75, [(lambda x, y, z: ss(-0.02, 0.12, y) * 0.5, '#fff6c0')]), lit=True)
pud = [(at(ball([0.36, 0.05, 0.34], 26)), WHITE)] + [(at(ball([0.17, 0.04, 0.15], 16), math.cos(a) * r, 0, math.sin(a) * r), WHITE) for a, r in ((0.3, 0.33), (1.5, 0.3), (2.6, 0.36), (3.9, 0.28), (5.1, 0.37))]
model('puddle', melt(pud, 0.018, 900, shine=1), lit=True)
# Syrup lies in a pool with a thick lip and lobes where it is about to run. Its edge is 1 from the middle, or less.
lobes = lambda a, k: 1 + 0.07 * math.sin(a * 5 + 1) + 0.045 * math.sin(a * 3) + 0.02 * math.sin(a * 9)
model('pool', hard(lathe([[0, 0.05], [0.3, 0.05], [0.6, 0.052], [0.78, 0.058], [0.86, 0.05], [0.9, 0.026], [0.895, 0.0], [0.8, -0.01], [0, -0.01]], 64, lobes), '#a5480f', 1, [(lambda x, y, z: ss(0.7, 0.88, np.hypot(x, z)) * 0.6, '#d9791f')]), lit=True)
model('run', hard(lathe([[0.9, 0], [1, 0.0], [1, 1], [0.9, 1]], 14), '#b8551a', 1), lit=True)
model('drip', hard(ball(1, 16), '#b8551a', 1), lit=True)
crown_ = [hard(at(lathe([[0.0, 0], [0.16, 0.0], [0.05, 0.2], [0, 0.21]], 8), math.cos(a) * 0.3, 0.86, math.sin(a) * 0.3, rz=-math.cos(a) * 0.5, rx=math.sin(a) * 0.5), '#3d4bb0', 0.2) for a in np.arange(6) * math.pi / 3]
model('blueberry', hard(ball([1, 0.92, 1], 24), '#4f62d0', 0.45, [(lambda x, y, z: ss(0.8, 0.92, y), '#2a3282'), (lambda x, y, z: ss(-0.1, 0.5, y) * 0.35, '#93a4ff')]), *crown_, lit=True)
beads = [(ball([0.62, 0.66, 0.62], 16), '#e8375f')]
for j, (y, r, n) in enumerate(((0.62, 0.3, 5), (0.34, 0.58, 8), (0.0, 0.7, 10), (-0.34, 0.64, 9), (-0.64, 0.4, 6))): beads += [(at(ball(0.27, 12), math.cos(a) * r, y, math.sin(a) * r), '#f0436c') for a in (np.arange(n) + j / 2) * 2 * math.pi / n]
model('raspberry', melt(beads, 0.055, 1500, smooth=2, shine=0.7), reach=0.3)
berry_ = curve([[0, -1.05, 0], [0.34, -0.8, 0], [0.7, -0.2, 0], [0.82, 0.35, 0], [0.62, 0.72, 0], [0.25, 0.8, 0], [0, 0.76, 0]], 26)[:, :2]
def on_berry(y): return float(np.interp(y, berry_[:, 1], berry_[:, 0]))
pips = [hard(at(ball([0.045, 0.075, 0.03], 8), math.cos(a) * on_berry(y), y, math.sin(a) * on_berry(y), ry=math.pi / 2 - a), '#ffe08a', 0.4) for j, y in enumerate((-0.7, -0.42, -0.12, 0.18, 0.45)) for a in (np.arange(8) + j / 2) * math.pi / 4]
leaves = [hard(at(puff_shape([(0, 0), (0.16, 0.28), (0.02, 0.72), (-0.14, 0.28)], 0.035, 0.03, 26, 3), 0, 0.8, 0, rx=1.15, ry=a), '#46b86a', 0.3) for a in np.arange(7) * 2 * math.pi / 7]
model('strawberry', hard(lathe(berry_, 32), '#f5314f', 0.85, [(lambda x, y, z: ss(0.45, 0.8, y) * 0.55, '#ffb0a8')]), *pips, *leaves, hard(tube([[0, 0.78, 0], [0.03, 0.95, 0], [0.1, 1.1, 0]], 0.04, 7, 8), '#46b86a', 0.3), lit=True)
# The cook's hat: a band and a soft cloud on it. Its band's foot is at 0.
puff = [(at(ball([0.5, 0.36, 0.5], 20), y=0.62), WHITE)] + [(at(ball(0.27, 16), math.cos(a) * 0.32, 0.6, math.sin(a) * 0.32), WHITE) for a in np.arange(7) * 2 * math.pi / 7] + [(lathe([[0, 0], [0.42, 0], [0.4, 0.5], [0, 0.5]], 28), WHITE)]
model('toque', melt(puff, 0.03, 1800, shine=0.1), hard(lathe([[0.42, 0.0], [0.455, 0.02], [0.45, 0.2], [0.42, 0.22]], 36), '#ff8fb0', 0.2), reach=0.5)

# ---------- the table and what stands on it ----------
def drop(cloth, ground, frames, stiff=0.6, mass=0.25):
    """Lets a cloth fall on something with Blender's cloth physics, and gives back how it lies."""
    ground.modifiers.new('c', 'COLLISION'); ground.collision.thickness_outer = 0.02; ground.collision.cloth_friction = 12
    k = cloth.modifiers.new('k', 'CLOTH'); q = k.settings; q.quality = 12; q.mass = mass; q.bending_stiffness = stiff; q.tension_stiffness = q.compression_stiffness = 18; k.collision_settings.collision_quality = 5; k.collision_settings.distance_min = 0.02
    sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = frames; k.point_cache.frame_end = frames
    for fr in range(1, frames + 1): sc.frame_set(fr)
    out = mesh_of(cloth, False)
    for o in (cloth, ground): bpy.data.objects.remove(o)
    sc.frame_set(1); return out


def grid(half, n, z): bpy.ops.mesh.primitive_grid_add(x_subdivisions=n, y_subdivisions=n, size=half * 2, location=(0, 0, z)); return bpy.context.object


def round_table(r):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=r, depth=1.2, location=(0, 0, -0.6)); t = bpy.context.object
    m = t.modifiers.new('b', 'BEVEL'); m.width = 0.16; m.segments = 4; m.limit_method = 'ANGLE'; bpy.ops.object.modifier_apply(modifier='b'); return t


v, f = drop(grid(4.7, 74, 0.08), round_table(3.45), 70); v[:, 1] -= np.median(v[np.hypot(v[:, 0], v[:, 2]) < 2][:, 1]); v[:, 1] -= 0.2
print('table cloth hangs to', v[:, 1].min().round(2)); model('drape', hard((v, f), WHITE, 0.05), reach=1.0)

HILL = lambda x, y: -0.028 * (x * x + y * y) + 0.05 * np.sin(x * 1.3 + 1) * np.cos(y * 1.1)
g = grid(5, 60, 0)
for q in g.data.vertices: q.co.z = HILL(q.co.x, q.co.y) - 0.2
# Ground with nothing under it lets a cloth fall through.
m = g.modifiers.new('s', 'SOLIDIFY'); m.thickness = 1.5; m.offset = -1; bpy.context.view_layer.objects.active = g; bpy.ops.object.modifier_apply(modifier='s')
v, f = drop(grid(3.1, 64, 0.35), g, 60, 0.3)
v[:, 1] += 0.35; print('rug lies from', v[:, 1].min().round(2), 'to', v[:, 1].max().round(2)); model('rug', hard((v, f), WHITE, 0.05), lit=lambda p: np.ones(len(p)))
rr = np.linspace(0, 11, 26); hv, hf = lathe([[r, 0] for r in rr], 72); hv = hv[:len(rr) * 72]; hf = [q for q in hf if max(q) < len(hv)]
hv[:, 1] = HILL(hv[:, 0], hv[:, 2]) - 0.24; model('hill', hard((hv, hf), WHITE, 0.05, [(lambda x, y, z: 0.35 * (0.5 + 0.5 * np.sin(x * 2.1 + np.sin(z * 1.7))), '#dcf5c8')]), lit=True)

model('jug', hard(lathe(curve([[0, 0, 0], [0.42, 0.0, 0], [0.56, 0.28, 0], [0.48, 0.7, 0], [0.34, 1.0, 0], [0.42, 1.28, 0], [0.37, 1.25, 0], [0.29, 1.0, 0], [0, 0.95, 0]], 40)[:, :2], 34), '#a9e0ff', 0.8, [(lambda x, y, z: (np.abs(y - 0.36) < 0.05) * 1.0, WHITE)]), hard(tube([[0.38, 1.1, 0], [0.76, 0.98, 0], [0.76, 0.58, 0], [0.52, 0.42, 0]], 0.065, 9, 18), WHITE, 0.8), lit=True)
model('glass', hard(lathe(curve([[0, 0, 0], [0.24, 0, 0], [0.28, 0.05, 0], [0.33, 0.8, 0], [0.31, 0.82, 0], [0.28, 0.72, 0], [0, 0.72, 0]], 26)[:, :2], 28), '#ffb43c', 0.9, [(lambda x, y, z: ss(0.7, 0.74, y) * (np.hypot(x, z) > 0.27), WHITE), (lambda x, y, z: ss(0.07, 0.03, y), WHITE)]), hard(tube([[0.05, 0.5, 0], [0.12, 1.0, 0], [0.16, 1.2, 0], [0.32, 1.28, 0]], 0.035, 8, 14), '#ff8fb0', 0.5), lit=True)
# Syrup in a bottle. Its lip is at (0, 1.5), and it pours that way.
model('bottle', hard(lathe(curve([[0, 0, 0], [0.4, 0, 0], [0.46, 0.1, 0], [0.45, 0.62, 0], [0.3, 0.96, 0], [0.14, 1.12, 0], [0.13, 1.4, 0], [0.17, 1.46, 0], [0.15, 1.5, 0], [0, 1.44, 0]], 44)[:, :2], 32), '#a84a12', 1, [(lambda x, y, z: (np.abs(y - 0.42) < 0.17) * 1.0, '#fff3da'), (lambda x, y, z: ss(1.1, 1.14, y), '#ff8fb0')]), hard(tube([[0.12, 1.3, 0], [0.36, 1.3, 0], [0.4, 1.06, 0], [0.28, 0.95, 0]], 0.05, 8, 14), '#a84a12', 1), hard(at(ball([0.11, 0.1, 0.03], 14), 0, 0.42, 0.45), '#ff6b8b', 0.4), lit=True)
weave = lambda x, y, z: (np.sin(np.arctan2(z, x) * 18 + np.round(y * 9) * math.pi) > 0) * 0.45
model('basket', hard(lathe(curve([[0, 0, 0], [0.6, 0, 0], [0.7, 0.1, 0], [0.8, 0.7, 0], [0.86, 0.74, 0], [0.8, 0.78, 0], [0.7, 0.6, 0], [0, 0.55, 0]], 44)[:, :2], 60), '#dba45f', 0.25, [(weave, '#b97b3a')]), hard(tube([[math.cos(a) * 0.78, 0.7 + math.sin(a) * 0.72, 0] for a in np.linspace(0, math.pi, 9)], 0.055, 9, 30), '#c98d49', 0.25), *[hard(at(ball(r, 18), x, y, z), c, 0.7) for r, x, y, z, c in ((0.26, -0.3, 0.82, 0.15, '#ff5c63'), (0.26, 0.2, 0.84, 0.25, '#ffb43c'), (0.25, 0.05, 0.86, -0.28, '#8fd16a'))], reach=0.4)

# ---------- pictures ----------
def crumb(node, co):
    """A pancake from above: browned all over but for a pale ring, blotched where the batter bubbled. White outside, so it changes nothing there."""
    much = lambda a, b, how, k=1.0: node('MixRGB', [(1, a), (2, b)], i0=k, _blend_type=how).outputs[0]
    far = node('VectorMath', [(0, node('MixRGB', [(1, co), (2, node('TexNoise', [('Vector', co)], Scale=2.4, Detail=2.0).outputs[1])], i0=0.045).outputs[0])], _operation='LENGTH').outputs[1]
    skin = ramp(node, far, [(0, (0.80, 0.46, 0.17)), (0.6, (0.76, 0.41, 0.14)), (0.755, (0.72, 0.36, 0.12)), (0.835, (0.97, 0.72, 0.38)), (0.9, (1, 0.9, 0.72)), (0.97, (1, 1, 1))])
    inside = ramp(node, far, [(0.7, 1.0), (0.84, 0.0)])
    blotch = ramp(node, node('TexNoise', [('Vector', co)], Scale=3.2, Detail=5.0, Roughness=0.62).outputs[0], [(0.36, (0.74, 0.62, 0.5)), (0.52, (1, 1, 1)), (0.68, (1.0, 1.0, 1.0))])
    pale = ramp(node, node('TexVoronoi', [('Vector', co)], Scale=9.0).outputs[0], [(0.08, (1.0, 0.86, 0.6)), (0.17, (0.0, 0.0, 0.0))])
    fine = ramp(node, node('TexNoise', [('Vector', co)], Scale=30.0, Detail=3.0).outputs[0], [(0.35, 0.9), (0.6, 1.0)])
    browned = much(much(skin, blotch, 'MULTIPLY'), pale, 'SCREEN', 0.16)
    return much(node('MixRGB', [(0, inside), (1, skin), (2, browned)]).outputs[0], fine, 'MULTIPLY')


def gingham(node, co):
    sep = node('SeparateXYZ', [(0, co)]).outputs; thread = ramp(node, node('TexNoise', [('Vector', co)], Scale=120.0, Detail=1.0).outputs[0], [(0.3, 0.93), (0.7, 1.0)])
    band = [node('Math', [(0, node('Math', [(0, node('Math', [(0, sep[k])], i1=4.0, _operation='MULTIPLY').outputs[0])], _operation='FRACT').outputs[0])], i1=0.5, _operation='GREATER_THAN').outputs[0] for k in (0, 1)]
    how = node('Math', [(0, node('Math', [(0, band[0]), (1, band[1])], _operation='ADD').outputs[0])], i1=0.5, _operation='MULTIPLY').outputs[0]
    return node('MixRGB', [(1, ramp(node, how, [(0, (1, 1, 1)), (0.5, (0.8, 0.8, 0.8)), (1, (0.58, 0.58, 0.58))])), (2, thread)], i0=1.0, _blend_type='MULTIPLY').outputs[0]


picture('cakes-crumb', crumb, 384, to='.'); picture('cakes-gingham', gingham, 256, to='.')
