"""
Pour's jugs and the two places they stand, for the lab. Run by build.py.

A jug is 1 across and stands on 0. Glass can't be stretched without bending its
round foot and its lip, so there is one for each of the TALL heights and the
page takes the nearest. The water inside has the same shape, a little smaller,
and the painter cuts it off flat at the exact amount.
"""
TALL = [0.3, 0.4, 0.54, 0.72, 0.94, 1.2, 1.5, 1.85, 2.3]


def jug(h, wall=0.0):
    """Half the outline of a blown glass, foot to lip. The sides are straight where the water is read."""
    r, foot = 0.5 - wall, min(0.16, h * 0.32)
    side = [(r - foot + math.sin(a) * foot, foot - math.cos(a) * foot + wall) for a in np.linspace(0, math.pi / 2, 9)]
    return [(0, wall), (r * 0.35, wall), *side, *[(r, y) for y in np.linspace(foot + wall, h - 0.03, max(3, int(h * 6)))[1:]]]


for i, h in enumerate(TALL):
    # Out over a fat rolled lip and down the inside again.
    lip = [(0.5 + 0.032 * math.sin(a) + 0.0, h + 0.032 * math.cos(a) - 0.01) for a in np.linspace(2.4, -2.2, 9)]
    out = jug(h)[:-1] + lip
    v, f = lathe(out, 44); keep = len(out) * 44
    # Blown by mouth: a slight wave in the sides that catches the light.
    a = np.arctan2(v[:, 2], v[:, 0]); k = 1 + 0.006 * np.sin(a * 3 + v[:, 1] * 4) * (v[:, 1] < h - 0.05)
    v[:, 0] *= k; v[:, 2] *= k
    model(f'glass{i}', hard((v[:keep], [q for q in f if max(q) < keep]), WHITE, 1), lit=True)
    ins = jug(h, 0.028); model(f'water{i}', hard(lathe(ins + [(0, h - 0.03)], 40), WHITE, 0.8), lit=True)
    # The ring has no lid: lathe closes its ends, and those faces are left out.
    rv, rf = lathe([(0.5 + 0.047 * math.cos(b), h + 0.04 * math.sin(b)) for b in np.linspace(0, 2 * math.pi, 13)], 44); model(f'rim{i}', hard((rv[:13 * 44], [q for q in rf if max(q) < 13 * 44]), WHITE, 0.9), lit=True)
    lo, hi = h * 0.24, h * 0.8; b = min(0.34, 0.16 + h * 0.12)
    model(f'grip{i}', hard(tube([[0.47, hi, 0], [0.5 + b * 0.75, hi + 0.01, 0], [0.5 + b, (lo + hi) / 2 + 0.05 * h, 0], [0.5 + b * 0.6, lo + 0.02, 0], [0.47, lo, 0]], 0.062 if h > 0.5 else 0.05, 12, 26), WHITE, 0.9), lit=True)

# ---------- the face, for a glass 1 across ----------
model('pupil', hard(ball([0.5, 0.5, 0.2], 20), '#2a1f5c', 1), hard(at(ball([0.17, 0.17, 0.08], 12), -0.14, 0.18, 0.16), WHITE, 1), hard(at(ball([0.08, 0.08, 0.05], 10), 0.17, -0.16, 0.17), WHITE, 1), lit=True)

model('arc', hard(tube([[math.cos(a) * 0.5, -math.sin(a) * 0.34, 0] for a in np.linspace(0.1, math.pi - 0.1, 9)], 0.085, 9, 20), '#2a1f5c', 0.6), lit=True)

# ---------- the wash-house ----------
BRASS_ = '#f0b83e'
model('faucet', hard(lathe(curve([[0, 0.5, 0], [0.2, 0.5, 0], [0.25, 0.4, 0], [0.24, 0.28, 0], [0.15, 0.2, 0], [0.13, 0.08, 0], [0.17, 0.05, 0], [0.17, 0, 0], [0.1, 0, 0], [0.09, 0.08, 0], [0, 0.08, 0]], 40)[:, :2], 32), BRASS_, 1), hard(at(lathe([[0.17, -0.27], [0.25, -0.27], [0.25, -0.2], [0.21, -0.18], [0.21, 0.18], [0.25, 0.2], [0.25, 0.27], [0.17, 0.27]], 28), 0, 0.42, 0, rz=math.pi / 2), BRASS_, 1), lit=True)
model('wheel', hard(tube([[math.cos(a) * 0.25, 0, math.sin(a) * 0.25] for a in np.linspace(0, 2 * math.pi, 17)], 0.055, 10, 40), '#ff6b6b', 0.8), *[hard(at(rbox(0.25, 0.03, 0.035, 0.025, 2, 2), ry=a), '#ff8f8f', 0.8) for a in (0, math.pi / 2)], hard(ball([0.09, 0.07, 0.09], 16), '#ffd0d0', 0.8), lit=True)
model('rail', hard(at(lathe([[0.11, -1], [0.11, 1]], 20), rz=math.pi / 2), BRASS_, 1), lit=True)
model('sinkhole', hard(lathe(curve([[0, -0.03, 0], [0.2, -0.03, 0], [0.235, 0.0, 0], [0.26, 0.035, 0], [0.3, 0.03, 0], [0.32, 0, 0]], 18)[:, :2], 36), BRASS_, 1, [(lambda x, y, z: ss(0.235, 0.2, np.hypot(x, z)), '#5b3020')]), *[hard(at(rbox(0.024, 0.014, math.sqrt(0.052 - x * x), 0.012, 2, 2), x, 0.01, 0), BRASS_, 1) for x in (-0.12, 0, 0.12)], lit=True)
# A thick board with a soft front edge, 1 across each way. Its top is at 0.
model('bench', hard(rbox(4.4, 0.6, 1.25, 0.13, 6, 5), WHITE, 0.35), lit=True)
# A tiled wall with a hole for the window: x from -4.5 to 4.5, up from 0, its face at z 0.
HOLE = (-0.92, 0.92, 0.92, 3.22)
def wall():
    out = []
    for j in range(11):
        for i in range(-10, 10):
            x0, x1, y0, y1 = i * 0.46, (i + 1) * 0.46, j * 0.46, (j + 1) * 0.46
            if y1 > HOLE[2] and y0 < HOLE[3]:
                if x0 >= HOLE[0] and x1 <= HOLE[1]: continue
                if x0 < HOLE[0] < x1: x1 = HOLE[0]
                if x0 < HOLE[1] < x1: x0 = HOLE[1]
            if x1 - x0 < 0.08: continue
            v, f = rbox((x1 - x0) / 2 - 0.013, 0.217, 0.05, 0.035, 1, 1); f = [q for q in f if v[list(q), 2].mean() > -0.01]
            out.append(hard(((v + [(x0 + x1) / 2, (y0 + y1) / 2, -0.05]), f), WHITE if (i * 7 + j * 3) % 5 else '#eef6ff', 0.8, tidy=False))
    for x, y, hx, hy in ((-2.76, 2.5, 1.84, 2.6), (2.76, 2.5, 1.84, 2.6), (0, 0.41, 0.93, 0.51), (0, 4.1, 0.93, 0.88)): out.append(hard(at(rbox(hx, hy, 0.03, 0.02, 1, 1), x, y, -0.07), '#fbe3ee', 0.1))
    return out


model('tiles', *wall(), lit=True)
frame_ = [at(rbox(1.02, 0.09, 0.1, 0.05, 2, 2), 0, y, 0) for y in (-1.02, 1.02)] + [at(rbox(0.09, 1.1, 0.1, 0.05, 2, 2), x, 0, 0) for x in (-0.94, 0.94)] + [at(rbox(0.045, 1.0, 0.05, 0.03, 2, 2), 0, 0, 0), at(rbox(0.9, 0.045, 0.05, 0.03, 2, 2), 0, 0.2, 0)] + [at(rbox(1.16, 0.06, 0.24, 0.05, 2, 2), 0, -1.12, 0.14)]
model('window', *[hard(q, '#fff6ea', 0.3) for q in frame_], lit=True)
duck_ = [(at(ball([0.3, 0.2, 0.24], 24), 0, 0.18, 0), '#ffd23d'), (at(ball(0.17, 22), 0.16, 0.42, 0), '#ffd23d'), (at(ball([0.13, 0.07, 0.1], 14), -0.27, 0.27, 0, rz=0.6), '#ffd23d'), (at(ball([0.16, 0.09, 0.05], 14), -0.05, 0.22, 0.21, rz=0.2), '#ffc21a'), (at(ball([0.16, 0.09, 0.05], 14), -0.05, 0.22, -0.21, rz=0.2), '#ffc21a')]
model('ducky', melt(duck_, 0.02, 2200, shine=0.75), hard(at(ball([0.09, 0.035, 0.075], 16), 0.33, 0.4, 0), '#ff8a3c', 0.6), *[hard(at(ball(0.028, 12), 0.27, 0.47, z), INK, 1) for z in (-0.08, 0.08)], reach=0.3)
model('soapbar', hard(rbox(0.26, 0.09, 0.17, 0.08, 4, 4), '#ffb3d1', 0.7), hard(at(ball([0.13, 0.02, 0.075], 16), 0, 0.09, 0), '#ffd3e6', 0.7), lit=True)
pot = lathe(curve([[0, 0, 0], [0.2, 0, 0], [0.27, 0.3, 0], [0.31, 0.32, 0], [0.31, 0.42, 0], [0.26, 0.42, 0], [0.24, 0.36, 0], [0, 0.36, 0]], 30)[:, :2], 30)
leaf = [at(puff_shape([(0, 0), (0.13, 0.22), (0, 0.62), (-0.13, 0.22)], 0.03, 0.026, 26, 3), 0, 0.36, 0, rx=t, ry=a, s=k) for a, t, k in ((0.2, 0.25, 1.1), (1.5, 0.6, 0.95), (2.7, 0.5, 1), (3.8, 0.75, 0.9), (4.9, 0.55, 1.05), (5.7, 0.95, 0.8))]
model('potted', hard(pot, '#ff9f7a', 0.3), *[hard(q, c, 0.35) for q, c in zip(leaf, ['#5fc98a', '#48b578', '#6fd69a', '#48b578', '#5fc98a', '#7be0a6'])], reach=0.4)


def towel():
    """A towel over the rail, let fall by Blender's cloth physics."""
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=26, y_subdivisions=56, size=1, location=(0, 0, 0.16)); q = bpy.context.object; q.scale = (0.8, 1.7, 1); bpy.ops.object.transform_apply(scale=True)
    for p in q.data.vertices: p.co.z += 0.012 * math.sin(p.co.x * 17); p.co.y += 0.17
    bpy.ops.mesh.primitive_cylinder_add(radius=0.1, depth=2, location=(0, 0, 0), rotation=(0, math.pi / 2, 0), vertices=40); r = bpy.context.object; r.modifiers.new('c', 'COLLISION'); r.collision.thickness_outer = 0.02; r.collision.cloth_friction = 60
    k = q.modifiers.new('k', 'CLOTH'); s = k.settings; s.quality = 10; s.mass = 0.3; s.bending_stiffness = 0.4; k.collision_settings.collision_quality = 4; k.collision_settings.distance_min = 0.015; k.collision_settings.use_self_collision = True
    sc = bpy.context.scene; k.point_cache.frame_end = 50
    for n in range(1, 51): sc.frame_set(n)
    m = q.modifiers.new('t', 'SOLIDIFY'); m.thickness = 0.035
    me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); v = np.array([p.co for p in me.vertices]); f = [tuple(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(q); bpy.data.objects.remove(r); sc.frame_set(1); print('towel hangs from', v[:, 2].max().round(2), 'to', v[:, 2].min().round(2))
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1), f


tv = towel(); model('towel', hard(tv, '#8fd8ff', 0.05, [(lambda x, y, z: (np.abs(np.sin(y * 9)) > 0.86) * (y < -0.1), '#ffffff')]), reach=0.35)

# ---------- the elephants ----------
FELT = WHITE  # each one gets its colour in the game
skull = [(at(ball([0.36, 0.32, 0.32], 30), 0, 0.3, 0), FELT), (at(ball([0.2, 0.17, 0.17], 22), -0.17, 0.2, 0.17), FELT), (at(ball([0.2, 0.17, 0.17], 22), 0.17, 0.2, 0.17), FELT), (at(ball([0.15, 0.14, 0.15], 20), 0, 0.22, 0.27), FELT), (at(ball([0.45, 0.09, 0.42], 28), 0, 0.045, 0), FELT)]
model('eleHead', melt(skull, 0.024, 2600, soft=0.03, smooth=8, shine=0.08), reach=0.5)
# An ear hangs from (0, 0) out along x: felt behind, pink in front.
ear_o = [(0, 0.13), (0.2, 0.25), (0.42, 0.18), (0.5, -0.08), (0.36, -0.34), (0.14, -0.33), (0, -0.12)]
model('eleEar', hard(puff_shape(ear_o, 0.045, 0.04, 44, 5), FELT, 0.08), lit=True)
model('eleEarIn', hard(at(puff_shape([(x * 0.74 + 0.04, y * 0.72 - 0.01) for x, y in ear_o], 0.02, 0.018, 40, 5), 0, 0, 0.042), WHITE, 0.08), lit=True)
model('eleFoot', hard(lathe(curve([[0, 0, 0], [0.15, 0, 0], [0.185, 0.05, 0], [0.17, 0.16, 0], [0.13, 0.26, 0], [0, 0.29, 0]], 24)[:, :2], 28), FELT, 0.08), *[hard(at(ball([0.045, 0.045, 0.03], 12), math.sin(a) * 0.165, 0.055, math.cos(a) * 0.165, ry=a), '#fff3e2', 0.4) for a in (-0.55, 0, 0.55)], lit=True)
model('funnel', hard(lathe(curve([[0.05, 0, 0], [0.06, 0.1, 0], [0.12, 0.17, 0], [0.23, 0.3, 0], [0.25, 0.31, 0], [0.24, 0.29, 0]], 26)[:, :2], 34), WHITE, 0.9), lit=True)
model('tail', hard(tube([[0, 0, 0], [0.12, -0.02, 0], [0.2, 0.08, 0], [0.26, 0.2, 0]], [0.045, 0.035, 0.03, 0.03], 9, 14), FELT, 0.08), hard(at(ball(0.065, 14), 0.27, 0.23, 0), FELT, 0.08), lit=True)
model('trunkbit', hard(lathe([[1, 0], [1, 1]], 18), FELT, 0.08), lit=True)
HILLY = lambda x, y: 0.10 * np.sin(x * 0.8 + 1) * np.cos(y * 0.7) - 0.006 * (x * x + y * y)
gv, gf = lathe([[r, 0] for r in np.linspace(0, 12, 30)], 80); gv = gv[:30 * 80]; gf = [q for q in gf if max(q) < len(gv)]
gv[:, 1] = HILLY(gv[:, 0], gv[:, 2]) * ss(2.2, 5, np.hypot(gv[:, 0], gv[:, 2]))
model('meadow', hard((gv, gf), WHITE, 0.03, [(lambda x, y, z: 0.4 * (0.5 + 0.5 * np.sin(x * 1.9 + np.sin(z * 1.5) * 1.4)), '#dff6c4')]), lit=True)
model('pebble', hard(ball([0.3, 0.17, 0.24], 20), '#e6dcef', 0.25), lit=True)
model('reed', *[hard(tube([[x, 0, z], [x * 1.4, 0.45, z], [x * 2.1 + 0.05, h, z]], [0.035, 0.03, 0.008], 7, 10, 0.5), c, 0.2) for x, z, h, c in ((0, 0, 1.0, '#62c98c'), (0.07, 0.05, 0.75, '#4fb87b'), (-0.08, 0.03, 0.85, '#73d79c'), (0.12, -0.04, 0.6, '#4fb87b'), (-0.13, -0.05, 0.55, '#62c98c'))], hard(at(lathe(curve([[0, 0, 0], [0.055, 0.03, 0], [0.055, 0.25, 0], [0, 0.29, 0]], 14)[:, :2], 14), 0.04, 0.9, 0), '#b5713f', 0.1), lit=True)
# The pond's rim: stones melted together. The water inside it is drawn by the game.
model('bank', melt([(at(ball([0.36 + 0.05 * math.sin(k * 3), 0.17, 0.27], 16), math.cos(a) * 1.0, 0.02, math.sin(a) * 1.0, ry=-a + math.pi / 2), '#eadfee' if k % 2 else '#dccfe6') for k, a in enumerate(np.arange(12) * math.pi / 6)], 0.04, 2600, shine=0.2), reach=0.4)
model('disc', hard(lathe([[0, 0], [0.5, 0], [1, 0]], 48), WHITE, 1), lit=True)


def planks(node, co):
    """Pale boards, each with its own shade and grain."""
    much = lambda a, b, k=1.0: node('MixRGB', [(1, a), (2, b)], i0=k, _blend_type='MULTIPLY').outputs[0]
    sep = node('SeparateXYZ', [(0, co)]).outputs; row = node('Math', [(0, node('Math', [(0, sep[1])], i1=2.0, _operation='MULTIPLY').outputs[0])], _operation='FLOOR').outputs[0]
    shade = ramp(node, node('TexWhiteNoise', [(1, row)], _noise_dimensions='1D').outputs[0], [(0, (0.93, 0.74, 0.5)), (0.5, (0.98, 0.8, 0.56)), (1, (0.9, 0.69, 0.45))])
    long = node('Mapping', [(0, co)]); long.inputs['Scale'].default_value = (0.7, 9, 1); grain = ramp(node, node('TexNoise', [('Vector', long.outputs[0])], Scale=4.0, Detail=6.0, Distortion=0.6).outputs[0], [(0.34, (0.82, 0.7, 0.6)), (0.6, (1, 1, 1))])
    edge = node('Math', [(0, node('Math', [(0, node('Math', [(0, sep[1])], i1=2.0, _operation='MULTIPLY').outputs[0])], _operation='FRACT').outputs[0])], i1=0.5, _operation='SUBTRACT').outputs[0]
    groove = ramp(node, node('Math', [(0, edge)], _operation='ABSOLUTE').outputs[0], [(0.465, (1, 1, 1)), (0.49, (0.55, 0.4, 0.32))])
    return much(much(shade, grain, 0.8), groove)


picture('pour-planks', planks, 512, to='.')
