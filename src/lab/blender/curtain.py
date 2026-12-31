"""
Curtain's two theatres. Run by build.py (needs FONT, see slide.py).

Front row: thick cards with raised numbers, a velvet curtain that is a flat
grid here and hung in folds by the painter (`hang` in a finish), a swag that
Blender's cloth physics lets fall from its hooks, brass and an audience.
Shadow play: puppets cut from card with the light coming through their
numbers, and paper scenery.

A card is 0.6 wide and 0.86 tall, stands round its own middle and faces you.
"""
face_font = bpy.data.fonts.load(os.environ.get('FONT', '/tmp/fredoka.ttf'))
CW, CH = 0.3, 0.43


def stand(shape, z=0.0, x=0.0, y=0.0):
    """Something lying on its back, stood up to face you."""
    v, f = shape
    return np.stack([v[:, 0] + x, -v[:, 2] + y, v[:, 1] + z], 1), f


def rect(hx, hy, r, n=7):
    return [(math.cos(a) * r + sx * (hx - r), math.sin(a) * r + sy * (hy - r)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for a in np.linspace(a0, a0 + math.pi / 2, n)]


def ring(hx, hy, r, wide):
    """A flat band round a card."""
    a, b, h = rect(hx, hy, r), rect(hx - wide, hy - wide, max(r - wide, 0.01)), 0.006; n = len(a)
    v = [[x, y, 0] for x, y in a] + [[x, y, h] for x, y in np.array(a) * 0.99] + [[x, y, h] for x, y in b] + [[x, y, 0] for x, y in b]
    return np.array(v), [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)]


def starry(r, inner=0.5, n=5): return [np.array([math.cos(a) * r * (1 if i % 2 == 0 else inner), math.sin(a) * r * (1 if i % 2 == 0 else inner), 0]) for i, a in enumerate(np.arange(n * 2) * math.pi / n + math.pi / 2)]


ZERO = np.zeros(3)
GOLD, CREAMY, WINE = '#ffc04a', '#fff1d6', '#a3142f'
# ---------- the cards ----------
model('cBody', hard(rbox(CW, CH, 0.035, 0.034, 3, 4), CREAMY, 0.35), hard(at(ring(CW - 0.03, CH - 0.03, 0.05, 0.018), z=0.034), GOLD, 0.8, tidy=False), lit=True)
back = flat(solid([starry(0.13)], ZERO, 0.012, 0.008)); lens = [stand(flat(solid([starry(0.035, 0.45, 4)], ZERO, 0.006, 0.005)), 0.034, sx * 0.17, sy * 0.29) for sx in (-1, 1) for sy in (-1, 1)]
model('cBack', hard(at(rbox(CW - 0.018, CH - 0.018, 0.012, 0.011, 2, 3), z=0.03), WINE, 0.15), hard(at(ring(CW - 0.045, CH - 0.045, 0.045, 0.016), z=0.042), GOLD, 0.8, tidy=False), hard(stand(back, 0.045), GOLD, 0.8, crisp=40), *[hard(q, GOLD, 0.8, crisp=40) for q in lens], lit=True)
for v in range(1, 8):
    lines, mid = outline(str(v), 0.66); model(f'cNum{v}', hard(stand(flat(solid(lines, mid, 0.014, 0.012)), 0.04), WHITE, 0.55, crisp=40), lit=True)
    lines, mid = outline(str(v), 0.7); model(f'cHole{v}', hard(stand(flat(solid(lines, mid, 0.012, 0.004, rect(CW, CH, 0.07)))), WHITE, 0.05, crisp=30), lit=True)
model('cFlap', hard(stand(flat(solid([], ZERO, 0.004, 0.003, rect(CW - 0.05, CH - 0.05, 0.04)))), WHITE, 0.05, crisp=30), lit=True)
model('cRim', hard(at(ring(CW + 0.004, CH + 0.004, 0.074, 0.02), z=0.014), WHITE, 0.05, tidy=False), lit=True)

# ---------- cloth ----------
nx, ny = 150, 16
model('drape', hard((np.array([[x, y, 0] for y in np.linspace(1, -1, ny) for x in np.linspace(-1, 1, nx)]), [(j * nx + i, (j + 1) * nx + i, (j + 1) * nx + i + 1, j * nx + i + 1) for j in range(ny - 1) for i in range(nx - 1)]), WHITE, 0.03, [(lambda x, y, z: (y < -0.86) * (y > -0.96) * 1.0, '#ffc04a')], tidy=False), lit=True)


def swag(wide=1.0, slack=2.1, deep=1.5, n=36, m=22, frames=46):
    """A strip of cloth too long for its two hooks, let fall by Blender's cloth physics. Gathered at both hooks, it hangs in the curves you'd get."""
    v = np.array([[(u - 0.5) * wide * (1 + (slack - 1) * 0.5), -w * deep * 0.5, 0.05 * math.sin(w * math.pi * 6) + 0.12 * math.sin(u * math.pi)] for w in np.linspace(0, 1, m) for u in np.linspace(0, 1, n)])
    ob = to_mesh('swag', v, [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(m - 1) for i in range(n - 1)], False)
    sides = [j * n for j in range(m)] + [j * n + n - 1 for j in range(m)]; g = ob.vertex_groups.new(name='hooks'); g.add(sides, 1.0, 'REPLACE')
    ob.shape_key_add(name='flat'); k = ob.shape_key_add(name='hooked')
    for i in range(len(v)):
        w = (i // n) / (m - 1); u = (i % n) / (n - 1); p = Vector(v[i])
        if u in (0.0, 1.0): p = Vector(((u - 0.5) * wide, -w * 0.13, 0.03 * math.sin(w * 20)))
        k.data[i].co = p
    k.value = 0; k.keyframe_insert('value', frame=1); k.value = 1; k.keyframe_insert('value', frame=16)
    c = ob.modifiers.new('k', 'CLOTH'); q = c.settings; q.quality = 10; q.mass = 0.35; q.bending_stiffness = 1.2; q.tension_stiffness = q.compression_stiffness = 22; q.air_damping = 3; q.vertex_group_mass = 'hooks'; c.collision_settings.use_collision = False; c.point_cache.frame_end = frames
    for fr in range(1, frames + 1): bpy.context.scene.frame_set(fr)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); p = np.array([x.co for x in me.vertices]); f = [tuple(x.vertices) for x in me.polygons]
    bpy.data.objects.remove(ob); hem = p[(m - 1) * n:]
    print('swag falls to', p.min(0).round(2), p.max(0).round(2), flush=True); return (p, f), hem


(sw, sf), hem = swag()
depth = sw[:, 1].min()
model('swag', hard((sw, sf), '#ffffff', 0.03, tidy=False), hard(tube(hem[::3], 0.024, 7, 40), '#ffc04a', 0.6), reach=0.25)
model('tassel', hard(lathe(curve([[0, 0.1, 0], [0.05, 0.08, 0], [0.06, 0.03, 0], [0.035, 0, 0], [0.07, -0.04, 0], [0.085, -0.26, 0], [0, -0.26, 0]], 24)[:, :2], 18, lambda a, k: 1 + 0.08 * math.cos(a * 9) * (k > 15)), GOLD, 0.6), lit=True)

# ---------- brass, wood and hats ----------
model('footlamp', hard(lathe(curve([[0, 0, 0], [0.13, 0, 0], [0.12, 0.03, 0], [0.05, 0.06, 0], [0.05, 0.1, 0], [0, 0.1, 0]], 16)[:, :2], 20), GOLD, 0.8), hard(at((lambda b: (b[0] * [1, 1, 0.45], b[1]))(ball(0.13, 18)), y=0.13, z=0.05), '#b9771c', 0.7), lit=True)
model('bulb', hard(ball(0.075, 14), WHITE, 0.4), lit=True)
model('drum', hard(lathe(curve([[0, 0, 0], [0.62, 0, 0], [0.6, 0.06, 0], [0.55, 0.1, 0], [0.5, 0.44, 0], [0.56, 0.48, 0], [0.55, 0.54, 0], [0, 0.55, 0]], 40)[:, :2], 40), '#4a1230', 0.3, [(lambda x, y, z: ((np.hypot(x, z) > 0.52) * ((y > 0.46) + (y < 0.09)) > 0) * 1.0, GOLD), (lambda x, y, z: (np.sin(np.arctan2(z, x) * 10) > 0) * (y > 0.12) * (y < 0.43) * 1.0, '#7a1c42')]), lit=True)
model('topHat', hard(lathe(curve([[0, 0.02, 0], [0.4, 0.03, 0], [0.6, 0.06, 0], [0.62, 0.03, 0], [0.42, -0.02, 0], [0.38, 0.05, 0], [0.36, 0.3, 0], [0.4, 0.62, 0], [0.37, 0.66, 0], [0, 0.66, 0]], 60)[:, :2], 40), '#2c1a4a', 0.4, [(lambda x, y, z: (y > 0.08) * (y < 0.2) * (np.hypot(x, z) < 0.42) * 1.0, '#e2304f')]), lit=True)
model('wand', hard(tube([[0, -0.3, 0], [0, 0.3, 0]], 0.03, 10, 6), '#2c1a4a', 0.5, [(lambda x, y, z: (np.abs(y) > 0.21) * 1.0, '#fff4dc')]), lit=True)
# A cone of light: full in the middle, nothing at its edge and its foot.
model('ray', hard(lathe([[0.05, 1], [0.25, 0.8], [0.5, 0.5], [0.75, 0.25], [1, 0]], 40), WHITE, 0), lit=lambda p: p[:, 1] * 0.9)
# Round and flat, fading out: glows and soft pools.
model('glowy', hard((np.array([[0, 0, 0]] + [[math.cos(a) * r, math.sin(a) * r, 0] for r in (0.2, 0.4, 0.6, 0.8, 1) for a in np.arange(28) * math.pi / 14]), [(0, 1 + i, 1 + (i + 1) % 28) for i in range(28)] + [(1 + k * 28 + i, 29 + k * 28 + i, 29 + k * 28 + (i + 1) % 28, 1 + k * 28 + (i + 1) % 28) for k in range(4) for i in range(28)]), WHITE, 0, tidy=False), lit=lambda p: (1 - np.minimum(1, np.hypot(p[:, 0], p[:, 1]))) ** 1.6)

# ---------- the audience, from behind ----------
head = lambda: (ball([0.5, 0.46, 0.44], 24), WHITE)
ears = dict(
    bunny=[(at(ball([0.11, 0.36, 0.08], 16), s * 0.2, 0.62, 0, rz=-s * 0.16), WHITE) for s in (-1, 1)],
    bear=[(at(ball([0.17, 0.17, 0.1], 16), s * 0.36, 0.36), WHITE) for s in (-1, 1)],
    cat=[(at(lathe([[0.2, 0], [0.13, 0.15], [0.04, 0.29], [0, 0.31]], 16), s * 0.3, 0.27, 0, rz=-s * 0.3), WHITE) for s in (-1, 1)],
    chick=[(at(ball([0.05, 0.15, 0.05], 12), x, 0.52, 0, rz=-x * 5), WHITE) for x in (-0.07, 0, 0.07)],
    mouse=[(at(ball([0.25, 0.25, 0.08], 18), s * 0.42, 0.36), WHITE) for s in (-1, 1)])
for name, e in ears.items(): model(name, melt([head(), (at(ball([0.52, 0.5, 0.36], 24), y=-0.72), WHITE)] + e, 0.045, 900, 0.03, 8, 0.05), reach=0.4)
model('party', hard(lathe([[0, 0], [0.2, 0], [0.19, 0.02], [0.02, 0.42], [0, 0.42]], 20), WHITE, 0.3, [(lambda x, y, z: (np.sin(y * 40) > 0.2) * 1.0, GOLD)]), hard(at(ball(0.06, 12), y=0.43), GOLD, 0.4), lit=True)

# ---------- paper scenery ----------
def sheet(pts, thick=0.012): return stand(flat(solid([], ZERO, thick, 0.004, pts)))


def hill(seed, wide, tall, bumps):
    r = np.random.default_rng(seed); x = np.linspace(-wide, wide, 70); y = tall * (0.6 + 0.4 * np.cos(x / wide * bumps + seed)) + 0.05 * np.sin(x * 5 + seed)
    return [(a, b) for a, b in zip(x, y)] + [(wide, -1.2), (-wide, -1.2)]


model('hillA', hard(sheet(hill(1, 4.6, 0.55, 5.0)), WHITE, 0.03, crisp=40), lit=True)
model('hillB', hard(sheet(hill(4, 4.6, 0.4, 8.0)), WHITE, 0.03, crisp=40), lit=True)


def leafy(n=9):
    """A paper tree: a trunk that forks, and leaves with holes of light in between."""
    out = [hard(tube([[0, -0.9, 0], [0.04, -0.3, 0], [-0.04, 0.2, 0], [0.12, 0.62, 0]], [0.09, 0.06, 0.05, 0.02], 8, 14, 0.3), WHITE, 0.03), hard(tube([[0, -0.1, 0], [-0.2, 0.2, 0], [-0.42, 0.36, 0]], [0.045, 0.03, 0.015], 8, 10, 0.3), WHITE, 0.03), hard(tube([[0.0, 0.1, 0], [0.24, 0.3, 0], [0.46, 0.34, 0]], [0.04, 0.03, 0.015], 8, 10, 0.3), WHITE, 0.03)]
    r = np.random.default_rng(7)
    for i in range(46):
        a, d = r.uniform(-0.35, math.pi + 0.35), r.uniform(0.25, 0.72) ; x, y = math.cos(a) * d * 0.95, 0.35 + math.sin(a) * d * 0.62; q = r.uniform(0, 3.1); s = r.uniform(0.07, 0.12)
        out.append(hard(at((lambda b: (b[0] * [1, 0.5, 0.12], b[1]))(ball(s, 8)), x, y, 0, rz=q), WHITE, 0.03))
    return out


model('paperTree', *leafy(), lit=True)
m = [(math.cos(a), math.sin(a)) for a in np.linspace(0.62, 2 * math.pi - 0.62, 34)]
model('paperMoon', hard(sheet([(x * 0.5, y * 0.5) for x, y in m] + [(0.16 + math.cos(a) * 0.38, math.sin(a) * 0.38) for a in np.linspace(5.6, 0.68, 26)]), WHITE, 0.03, crisp=40), lit=True)
cl = [(math.cos(a) * r + x, math.sin(a) * r + y) for x, y, r, a0, a1 in ((0.62, 0, 0.17, -1.57, 1.2), (0.3, 0.12, 0.24, 0.35, 2.4), (-0.12, 0.1, 0.27, 0.7, 2.6), (-0.52, 0.0, 0.17, 1.5, 4.71)) for a in np.linspace(a0, a1, 9)]
model('paperCloud', hard(sheet(cl), WHITE, 0.03, crisp=40), lit=True)


def paper(node, co):
    """Hand-made paper: long fibres, a few flecks, a soft mottle."""
    a = node('TexNoise', [('Vector', co)], Scale=3.0, Detail=5.0).outputs[0]
    b = node('TexNoise', [('Vector', node('Mapping', [('Vector', co)], Scale=(9, 60, 1), Rotation=(0, 0, 0.4)).outputs[0])], Scale=1.2, Detail=3.0).outputs[0]
    c = node('TexNoise', [('Vector', node('Mapping', [('Vector', co)], Scale=(70, 8, 1), Rotation=(0, 0, 0.7)).outputs[0])], Scale=1.1, Detail=3.0).outputs[0]
    x = ramp(node, a, [(0.3, 0.8), (0.7, 1.0)]); y = ramp(node, b, [(0.3, 0.82), (0.5, 1.0)]); z = ramp(node, c, [(0.3, 0.86), (0.5, 1.0)])
    return node('MixRGB', [(1, node('MixRGB', [(1, x), (2, y)], i0=1.0, _blend_type='MULTIPLY').outputs[0]), (2, z)], i0=1.0, _blend_type='MULTIPLY').outputs[0]


picture('curtain-paper', paper, 384, 70, '.')
