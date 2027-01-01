"""
Dominoes' two worlds. Run by build.py (needs FONT, see slide.py); the light that
falls on them is domino_light.py.

Bedtime: a big bed early in the morning. The squares are little mattresses (each
one a cushion blown up by Blender's cloth physics), the line stands on picture
books and the last domino lands on an alarm clock.
Fig tree: a stone table in a courtyard. Glazed tiles, clay dominoes with a glazed
face, and a brass bell in an arch.

One square is 1 wide. A tile's top is at 0 and the ground is at G. A domino is
1.86 long (along y), 0.86 wide and 0.3 thick, with its middle at 0. Faces look
along z, and white things are coloured by the show.
"""
face_font = bpy.data.fonts.load(os.environ.get('FONT', '/tmp/fredoka.ttf'))
G, EYE, CHEEK, GOLD = -0.34, '#33214f', '#ff8f9f', '#f2b93c'
R = np.random.default_rng(11); ZERO = np.zeros(3)


def circle(r, n=32): return [(math.cos(a) * r, math.sin(a) * r) for a in np.arange(n) * 2 * math.pi / n]
def slab(edge_, thick, round_=0.012, holes=()): return flat(solid(list(holes), ZERO, thick, round_, edge_))
def upright(s, z=0.0): v, f = s; return np.stack([v[:, 0], -v[:, 2], v[:, 1] + z], 1), f
def rect(w, h, r, n=5): return [(math.cos(a) * r + sx * (w - r), math.sin(a) * r + sy * (h - r)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for a in np.linspace(a0, a0 + math.pi / 2, n)]
def dot_(x, y, r, c, z=0.0): return hard(at(ball(r, 12), x, y, z), c, 1, tidy=False)
def bow(x, y, w, d, r=0.018): return hard(tube([[x - w, y, 0.006], [x, y - d, 0.006], [x + w, y, 0.006]], r, 6, 7), EYE, 1)


def blown(hx, hy, hz, r, n, puff, frames=34, tris=900, seed=0, pins=None, cushion=5.0, m=2):
    """A cushion: a flat bag of cloth, a little too big for its seam, blown up by Blender's cloth physics."""
    v, f = rbox(hx, hy, hz, r, n, m); v = v + np.random.default_rng(seed).normal(size=v.shape) * 0.0015
    ob = to_mesh('bag', v, f); sc = bpy.context.scene; sc.gravity = (0, 0, 0); sc.frame_start, sc.frame_end = 1, frames
    g = ob.vertex_groups.new(name='pin'); g.add([int(i) for i in np.where(pins(v) if pins else np.maximum(np.abs(v[:, 0]) / hx, np.abs(v[:, 2]) / hz) > 0.985)[0]], 1, 'REPLACE')
    c = ob.modifiers.new('c', 'CLOTH'); s = c.settings; s.quality = 8; s.mass = 0.2; s.use_pressure = True; s.uniform_pressure_force = puff; s.shrink_min = -0.1; s.vertex_group_mass = 'pin'; s.tension_stiffness = s.compression_stiffness = 12; s.bending_stiffness = 0.05; s.air_damping = cushion
    c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    for k in range(1, frames + 1): sc.frame_set(k)
    d = ob.modifiers.new('s', 'SMOOTH'); d.iterations = 2; d.factor = 0.5
    d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / (len(f) * 2))
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); out = np.array([p.co for p in me.vertices]), [tuple(p.vertices) for p in me.polygons]; bpy.data.objects.remove(ob); sc.frame_set(1)
    return out


# ---------- the dominoes ----------
def halves(w, t, r, n, m, over): return rbox(w, (0.93 + over) / 2, t, r, n, m), (0.93 - over) / 2
# Soft: two halves that grow into each other, so the line across the middle is a real crease.
s, mid = halves(0.43, 0.15, 0.1, 2, 3, 0.03)
model('dSoft', hard(at(s, y=mid), WHITE, 0.45), hard(at(s, y=-mid), WHITE, 0.45), lit=True); model('dSoftHalf', hard(at(s, y=-mid), WHITE, 0.45), lit=True)
# Clay: crisper, with a glazed panel let into both sides of each half.
s, mid = halves(0.43, 0.145, 0.055, 1, 2, 0.02)
model('dClay', hard(at(s, y=mid), WHITE, 0.12), hard(at(s, y=-mid), WHITE, 0.12), lit=True); model('dClayHalf', hard(at(s, y=-mid), WHITE, 0.12), lit=True)
panel = lambda y: [hard(at(upright(slab(rect(0.355, 0.375, 0.13), 0.02, 0.016)), 0, y, k * 0.137, ry=0 if k > 0 else math.pi), WHITE, 0.9) for k in (1, -1)]
model('dGlaze', *panel(0.465), *panel(-0.465), lit=True); model('dGlazeHalf', *panel(-0.465), lit=True)
model('dPin', hard(ball([0.052, 0.052, 0.17], 14), GOLD, 1), lit=True)

# ---------- their faces: three widths of every pair of eyes, and a few mouths ----------
E0 = 0.045
def cheeks(g): return [hard(at(ball([0.052, 0.036, 0.012], 12), k * (g + 0.125), E0 - 0.1, 0), CHEEK, 0) for k in (-1, 1)]
def awake(x, big=1.0):
    return [hard(at(ball([0.066 * big, 0.085 * big, 0.026], 14), x, E0, 0), EYE, 1), dot_(x - 0.02 * big, E0 + 0.034 * big, [0.025 * big, 0.026 * big, 0.012], WHITE, 0.02), dot_(x + 0.023 * big, E0 - 0.035 * big, [0.012 * big, 0.012 * big, 0.008], WHITE, 0.02)]
def brow(k, x, y0, y1): return hard(tube([[x - k * 0.055, y0, 0.006], [x, (y0 + y1) / 2 + 0.012, 0.006], [x + k * 0.055, y1, 0.006]], 0.015, 6, 6), EYE, 1)
for i, g in enumerate((0.135, 0.158, 0.182)):
    both = (-1, 1)
    asleep = lambda k: [bow(k * g, E0, 0.066, 0.05)] + ([hard(tube([[k * (g + 0.06), E0 - 0.008, 0.006], [k * (g + 0.098), E0 - 0.034, 0.006]], 0.013, 6, 4), EYE, 1)] if i != 1 else [])
    model(f'eSleep{i}', *[p for k in both for p in asleep(k)], *cheeks(g), lit=True)
    for side, tag in ((-1, 'L'), (1, 'R')): model(f'ePeek{tag}{i}', *asleep(-side), *awake(side * g), *cheeks(g), lit=True)
    model(f'eOpen{i}', *[p for k in both for p in awake(k * g)], *cheeks(g), lit=True)
    model(f'eWow{i}', *[p for k in both for p in awake(k * g, 1.24)], *cheeks(g), lit=True)
    model(f'eWorry{i}', *[p for k in both for p in awake(k * g, 1.1)], *[brow(k, k * (g + 0.01), E0 + 0.155, E0 + 0.115) for k in both], *cheeks(g), lit=True)
    model(f'eCross{i}', *[p for k in both for p in awake(k * g, 0.96)], *[brow(k, k * g, E0 + 0.085, E0 + 0.13) for k in both], *cheeks(g), lit=True)
    model(f'eGlad{i}', *[bow(k * g, E0 - 0.02, 0.07, -0.066, 0.02) for k in both], *cheeks(g), lit=True)
M0 = -0.1
model('mSmile', bow(0, M0, 0.046, 0.04, 0.015), lit=True)
model('mCat', bow(-0.034, M0, 0.034, 0.032, 0.014), bow(0.034, M0, 0.034, 0.032, 0.014), lit=True)
model('mO', hard(at(ball([0.038, 0.046, 0.014], 14), 0, M0 - 0.02, 0), '#7c3d62', 0.3), lit=True)
model('mSad', bow(0, M0 - 0.045, 0.05, -0.034, 0.015), lit=True)
grin = [(-0.085, 0.02), (0.085, 0.02)] + [(math.cos(a) * 0.085, 0.01 + math.sin(a) * 0.1) for a in np.linspace(-0.12, -math.pi + 0.12, 9)]
model('mGrin', hard(at(upright(slab(grin, 0.014, 0.01)), 0, M0, 0), '#7c3d62', 0.3, crisp=40), hard(at(ball([0.046, 0.03, 0.012], 12), 0, M0 - 0.052, 0.012), '#ff8f9f', 0.4), lit=True)

# ---------- signs, rings and ribbons ----------
ringed = lambda half, wide: [[np.array([x, y, 0]) for x, y in rounded(half - wide, 0.14 - wide * 0.5, 5)]]
model('ring', hard(at(slab(rounded(0.43, 0.15, 5), 0.02, 0.014, ringed(0.43, 0.085)), y=0.01), WHITE, 0.3, crisp=40), lit=True)
model('plate', hard(at(slab(rounded(0.42, 0.14, 5), 0.02, 0.014), y=0.005), WHITE, 0.3, crisp=40), lit=True)
for name, ch in (('bang', '!'), ('ask', '?'), ('zed', 'z')):
    lines, mid = outline(ch, 0.8); model(name, hard(flat(solid(lines, mid, 0.022, 0.016)), WHITE, 0.3, crisp=40), lit=True)
model('rope', hard(lathe([[0, 0], [1, 0], [1, 1], [0, 1]], 12), WHITE, 0.3, crisp=40), lit=True)
model('knob', hard(ball(1, 14), WHITE, 0.4), lit=True)


# ---------- the tray's edge: a corner, and a side that is stretched ----------
def rim(name, prof, shine, r=0.07):
    """prof: (how far out, how high), from inside over the top and down."""
    n = len(prof); v = [[x, y, d] for x in (-0.5, 0.5) for d, y in prof]; f = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
    model(name + 'Side', hard((np.array(v), f), WHITE, shine, crisp=60), lit=lambda p: 0.55 + 0.45 * ss(G, 0.02, p[:, 1]))
    q = 9; v = [[-r + math.cos(a) * (r + d), y, -r + math.sin(a) * (r + d)] for a in np.linspace(0, math.pi / 2, q) for d, y in prof]; f = [(k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i) for k in range(q - 1) for i in range(n - 1)]
    model(name + 'Corner', hard((np.array(v), f), WHITE, shine, crisp=60), lit=lambda p: 0.55 + 0.45 * ss(G, 0.02, p[:, 1]))


arc = [(0.15 - math.cos(a) * 0.15, 0.0 + math.sin(a) * 0.13) for a in np.linspace(0, math.pi, 9)]
rim('bed', [(0, G)] + arc + [(0.3, G)], 0.35)
rim('kerb', [(0, G), (0, 0.02), (0.02, 0.045), (0.05, 0.055), (0.2, 0.055), (0.24, 0.035), (0.25, 0.0), (0.25, -0.1), (0.29, -0.14), (0.3, G)], 0.1)
model('pit', hard((np.array([[-.5, 0, -.5], [-.5, 0, .5], [.5, 0, .5], [.5, 0, -.5]]), [(0, 1, 2, 3)]), WHITE, 0.05), lit=True)

# ---------- bedtime ----------
deep = lambda p: 0.35 + 0.65 * ss(-0.3, -0.06, p[:, 1])
for i in range(2):
    v, f = blown(0.475, 0.05, 0.475, 0.045, 13, 6.0, tris=900, seed=i); v = v * [1, 1, 1]; v[:, 1] = v[:, 1] * np.where(v[:, 1] > 0, 0.17 / max(v[:, 1].max(), 1e-6), 0.3) - 0.165
    block = rbox(0.478, 0.075, 0.478, 0.045, 1, 2)
    model(f'puff{i}', hard((v, f), WHITE, 0.08), hard(at(block, y=-0.245), '#f3dcb4', 0.05), lit=deep)
v, f = blown(1.05, 0.16, 0.72, 0.14, 13, 2.2, frames=30, tris=2200, seed=5); model('pillow', hard((v - [0, v[:, 1].min(), 0], f), WHITE, 0.08), reach=0.5)
v, f = blown(0.55, 0.12, 0.55, 0.11, 9, 2.4, frames=30, tris=900, seed=6); model('cushion', hard((v - [0, v[:, 1].min(), 0], f), WHITE, 0.08), reach=0.4)
# A patchwork quilt that fits onto itself, 12 wide and 12 deep.
PATCH, NP, K = 2.0, 6, 12
g = NP * K; xs = np.linspace(-6, 6, g + 1); cloths = ['#fff6e2', '#ffd98a', '#fff0cf', '#f6bd6a', '#cfd9a6', '#ffe7b0']
def quilt_at(x, z):
    u, w = (x / PATCH) % 1 * 2 - 1, (z / PATCH) % 1 * 2 - 1; e = np.maximum(np.abs(u), np.abs(w)); pu, pw = np.floor(x / PATCH), np.floor(z / PATCH)
    return G - 0.17 + 0.16 * (1 - u ** 4) ** 0.6 * (1 - w ** 4) ** 0.6 + 0.022 * np.sin(np.arctan2(w, u) * 11 + pu * 3 + pw * 5) * ss(0.45, 0.85, e) * (1 - ss(0.9, 1, e))
X, Z = np.meshgrid(xs, xs); Y = quilt_at(X, Z); q = [(j * (g + 1) + i, (j + 1) * (g + 1) + i, (j + 1) * (g + 1) + i + 1, j * (g + 1) + i + 1) for j in range(g) for i in range(g)]
n = np.stack([-np.gradient(Y, xs, axis=1), np.ones_like(Y), -np.gradient(Y, xs, axis=0)], -1).reshape(-1, 3); n /= np.linalg.norm(n, axis=1)[:, None]; P_ = np.stack([X, Y, Z], -1).reshape(-1, 3)
tri = np.array([t for a, b, c, d in q for t in ((a, b, c), (a, c, d))]); mid_ = P_[tri].mean(1); pick = ((np.floor(mid_[:, 0] / PATCH) * 2 + np.floor(mid_[:, 2] / PATCH) * 3) % 6).astype(int)
model('quilt', (P_[tri.ravel()], n[tri.ravel()], np.repeat(np.array([rgb(c) for c in cloths])[pick], 3, axis=0), np.zeros(tri.size)), lit=lambda p: 0.5 + 0.5 * ss(G - 0.17, G - 0.05, p[:, 1]))
# A picture book lying down: its cover takes the show's colour. It is long the way the line goes (x).
model('book', hard(at(rbox(0.49, 0.022, 0.6, 0.02, 1, 2), y=-0.022), WHITE, 0.5), hard(at(rbox(0.49, 0.022, 0.6, 0.02, 1, 2), y=G + 0.05), WHITE, 0.5), hard(at(rbox(0.49, 0.15, 0.03, 0.03, 1, 3), 0, -0.165, -0.585), WHITE, 0.5), lit=True)
model('pages', hard(at(rbox(0.465, 0.125, 0.56, 0.01, 1, 1), y=-0.165), '#fff4dc', 0.05), *[hard(at(rbox(0.468, 0.004, 0.564, 0.003, 1, 1), y=-0.165 + k * 0.045), '#e8d3ac', 0.05) for k in (-2, -1, 0, 1, 2)], lit=True)


def facing(s, y=0.0, z=0.0): v, f = s; return np.stack([v[:, 0], -v[:, 2] + y, v[:, 1] + z], 1), f
CY = 0.45
model('clock', hard(facing(lathe(curve([[0, -0.14, 0], [0.31, -0.14, 0], [0.355, -0.08, 0], [0.365, 0.05, 0], [0.35, 0.14, 0], [0.315, 0.16, 0], [0.3, 0.13, 0]], 22)[:, :2], 34), CY), WHITE, 0.7),
      hard(facing(lathe([[0, 0.12], [0.31, 0.12], [0.31, 0.1]], 34), CY), '#fffaf0', 0.3),
      *[hard(at(rbox(0.012, 0.028 if k % 3 else 0.042, 0.008, 0.008, 1, 1), math.sin(a) * 0.245, CY + math.cos(a) * 0.245, 0.126, rz=-a), EYE, 0.2) for k, a in enumerate(np.arange(12) * math.pi / 6)],
      hard(tube([[0, CY, 0.135], [-0.075, CY - 0.13, 0.135]], 0.018, 6, 4), EYE, 0.3), hard(tube([[0, CY, 0.14], [0, CY + 0.2, 0.14]], 0.013, 6, 4), EYE, 0.3), hard(at(ball([0.03, 0.03, 0.015], 10), 0, CY, 0.145), '#ff7d6b', 0.5),
      *[hard(tube([[k * 0.2, CY - 0.28, 0], [k * 0.29, 0.03, 0.02]], 0.035, 8, 4), GOLD, 0.9) for k in (-1, 1)], lit=True)
model('gong', *[hard(at(lathe(curve([[0, 0.14, 0], [0.09, 0.125, 0], [0.145, 0.06, 0], [0.155, 0, 0], [0.13, 0.01, 0]], 14)[:, :2], 20), k * 0.19, 0.3, 0, rz=-k * 0.5), GOLD, 1) for k in (-1, 1)], hard(tube([[-0.06, 0.34, 0], [-0.06, 0.47, 0], [0.06, 0.47, 0], [0.06, 0.34, 0]], 0.02, 8, 10), GOLD, 0.9), lit=True)
model('hammer', hard(tube([[0, 0, 0], [0, 0.13, 0]], 0.014, 6, 4), EYE, 0.5), hard(at(ball([0.05, 0.035, 0.035], 12), 0, 0.14, 0), '#ff7d6b', 0.6), lit=True)
model('moonlamp', hard(upright(slab([(math.cos(a) * 0.42, math.sin(a) * 0.42) for a in np.linspace(0.75, 2 * math.pi - 0.75, 22)] + [(0.13 + math.cos(a) * 0.33, math.sin(a) * 0.33) for a in np.linspace(2 * math.pi - 1.05, 1.05, 18)], 0.12, 0.07)), WHITE, 0.2), lit=True)

# ---------- the fig tree ----------
petal = [(0.0, 0.03), (0.055, 0.09), (0.05, 0.16), (0.0, 0.215), (-0.05, 0.16), (-0.055, 0.09)]
turned = lambda a: [(x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)) for x, y in petal]
CORNER = [(0.44, 0.44), (0.27, 0.44), (0.3, 0.37), (0.37, 0.3), (0.44, 0.27)]
model('azul', hard(at(rbox(0.486, 0.15, 0.486, 0.035, 1, 2), y=-0.15), WHITE, 0.85), *[hard(at(slab(turned(a), 0.004, 0.002), y=-0.0005), '#f0d3ab', 0.7) for a in np.arange(4) * math.pi / 2], lit=deep)
model('flag', hard(at(rbox(0.485, 0.17, 0.58, 0.05, 2, 2), y=-0.17), WHITE, 0.08), lit=lambda p: 0.6 + 0.4 * ss(G, -0.05, p[:, 1]))
model('ground', hard((np.array([[-20, 0, -20], [-20, 0, 20], [20, 0, 20], [20, 0, -20]]), [(0, 1, 2, 3)]), WHITE, 0.15), lit=True)
# A fig leaf: five round fingers, a fold down its middle and a curl.
leaf = [(-0.02, -0.34), (-0.02, -0.12)] + [(math.sin(a) * r, math.cos(a) * r) for a in np.linspace(-2.5, 2.5, 71) for r in [(0.17 + 0.36 * (0.5 + 0.5 * math.cos(2 * math.pi * a)) ** 0.75) * (1 - 0.13 * abs(a))]] + [(0.02, -0.12), (0.02, -0.34)]
v, f = slab(leaf, 0.008, 0.006); import bmesh
ob = to_mesh('leaf', v, f); b = bmesh.new(); b.from_mesh(ob.data); bmesh.ops.triangulate(b, faces=b.faces); bmesh.ops.subdivide_edges(b, edges=[e for e in b.edges if e.calc_length() > 0.16], cuts=1, use_grid_fill=True); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(ob.data); b.free()
v = np.array([p.co for p in ob.data.vertices]); f = [tuple(p.vertices) for p in ob.data.polygons]; bpy.data.objects.remove(ob); v[:, 1] += 0.16 * np.abs(v[:, 0]) + 0.35 * v[:, 2] ** 2 - 0.05
model('leaf', hard((v, f), WHITE, 0.25, [(lambda x, y, z: 0.55 * (np.abs(x) < 0.02), '#f2ffd0')]), lit=True)
model('fig', hard(lathe(curve([[0, 0, 0], [0.13, 0.03, 0], [0.2, 0.15, 0], [0.16, 0.28, 0], [0.06, 0.39, 0], [0.035, 0.46, 0], [0, 0.47, 0]], 20)[:, :2], 22), '#7a4a78', 0.4, [(lambda x, y, z: ss(0.24, 0.46, y), '#a9b86a'), (lambda x, y, z: 0.35 * (np.sin(np.arctan2(z, x) * 9) > 0.7), '#9a6a94')]), lit=True)
model('lemon', hard(lathe(curve([[0, -0.24, 0], [0.035, -0.22, 0], [0.13, -0.13, 0], [0.165, 0, 0], [0.13, 0.13, 0], [0.04, 0.215, 0], [0, 0.235, 0]], 22)[:, :2], 22), '#ffd84a', 0.5), lit=True)
bowl = [[0, 0.03], [0.14, 0.03], [0.34, 0.12], [0.47, 0.3], [0.49, 0.31], [0.5, 0.29], [0.37, 0.07], [0.2, 0], [0, 0]]
model('bowl', hard(lathe(curve([[r, y, 0] for r, y in bowl], 34)[:, :2], 36), '#fff3dd', 0.9, [(lambda x, y, z: ((np.hypot(x, z) > 0.42) * (y > 0.2)) * 1.0, '#3f6fb5')]), reach=0.5)
model('pot', hard(lathe(curve([[0, 0.5, 0], [0.33, 0.5, 0], [0.36, 0.62, 0], [0.43, 0.62, 0], [0.44, 0.5, 0], [0.38, 0.47, 0], [0.28, 0.02, 0], [0, 0, 0]], 34)[:, :2], 30), '#d9774a', 0.08, [(lambda x, y, z: (np.hypot(x, z) < 0.35) * (y > 0.45) * 1.0, '#6d4630')]), melt([(at(ball([0.3, 0.24, 0.3], 16), math.cos(a) * 0.2, 0.72 + 0.12 * (k % 2), math.sin(a) * 0.2), '#8fae54') for k, a in enumerate(np.arange(5) * 1.2566)] + [(at(ball(0.3, 16), 0, 0.95, 0), '#9dbb5e')], 0.035, 900, 0.03, 3, 0.1), reach=0.5)
stone = '#efe0c6'
arch_ = [(0.5, 0), (0.5, 0.95)] + [(math.cos(a) * 0.5, 0.95 + math.sin(a) * 0.5) for a in np.linspace(0.15, math.pi - 0.15, 12)] + [(-0.5, 0.95), (-0.5, 0)] + [(-0.33, 0), (-0.33, 0.95)] + [(math.cos(a) * 0.33, 0.95 + math.sin(a) * 0.33) for a in np.linspace(math.pi - 0.15, 0.15, 12)] + [(0.33, 0.95), (0.33, 0)]
model('arch', hard(upright(slab(arch_, 0.15, 0.03)), stone, 0.05, crisp=40), *[hard(at(rbox(0.16, 0.07, 0.2, 0.03, 1, 2), k * 0.415, 0.05), stone, 0.05) for k in (-1, 1)], hard(tube([[-0.36, 1.13, 0], [0.36, 1.13, 0]], 0.03, 8, 4), '#8a5a3a', 0.1), lit=lambda p: 0.7 + 0.3 * ss(0, 0.4, p[:, 1]))
# Hung by its top, which is at 0.
model('brass', hard(lathe(curve([[0, 0, 0], [0.06, -0.01, 0], [0.11, -0.08, 0], [0.135, -0.24, 0], [0.18, -0.36, 0], [0.235, -0.42, 0], [0.24, -0.45, 0], [0.19, -0.43, 0], [0.1, -0.2, 0]], 30)[:, :2], 28), GOLD, 1), hard(at(ball(0.055, 12), 0, -0.45, 0), '#a8702a', 0.9), lit=True)

# ---------- what the line runs towards ----------
# The head of the bed: 9 wide, standing at z = 0 and facing you.
top = [(-4.3, 0), (4.3, 0), (4.3, 2.5)] + [(math.cos(a) * 4.3, 2.5 + math.sin(a) * 1.5) for a in np.linspace(0.12, math.pi - 0.12, 20)] + [(-4.3, 2.5)]
inner = [np.array([x * 0.86, 0.55 + y * 0.82, 0]) for x, y in top]
model('headboard', hard(upright(slab(top, 0.12, 0.05, [inner])), WHITE, 0.35, crisp=40), hard(upright(slab([(x * 0.9, 0.3 + y * 0.9) for x, y in top], 0.06, 0.02), -0.06), '#f3cfa0', 0.3, crisp=40),
      *[hard(at(lathe(curve([[0, 0, 0], [0.26, 0, 0], [0.26, 0.3, 0], [0.2, 0.5, 0], [0.2, 2.7, 0], [0.28, 2.85, 0], [0.2, 2.98, 0], [0.34, 3.25, 0], [0.24, 3.52, 0], [0, 3.6, 0]], 44)[:, :2], 22), k * 4.5), WHITE, 0.4) for k in (-1, 1)], lit=lambda p: 0.6 + 0.4 * ss(0, 1.2, p[:, 1]))
# A few houses across the square, white with clay roofs, blue shutters and one arch.
def house(x, z, w, h, d, doors=(), wins=()):
    out = [hard(at(rbox(w / 2, h / 2, d / 2, 0.06, 1, 2), x, h / 2, z), '#fff3dc', 0.05), *[hard(at(rbox(w / 2 + 0.12, 0.07, d * 0.36, 0.05, 1, 2), x, h + 0.2, z + k * d * 0.27, rx=k * 0.5), '#d9774a', 0.1) for k in (-1, 1)]]
    f = z + d / 2
    for u in doors: out.append(hard(at(upright(slab([(-0.24, 0), (0.24, 0), (0.24, 0.6)] + [(math.cos(a) * 0.24, 0.6 + math.sin(a) * 0.24) for a in np.linspace(0.2, math.pi - 0.2, 8)] + [(-0.24, 0.6)], 0.02, 0.01)), x + u, 0, f + 0.01), '#7a5236', 0.1, crisp=40))
    for u, y in wins: out += [hard(at(rbox(0.15, 0.2, 0.02, 0.015, 1, 1), x + u, y, f + 0.01), '#6b4a3a', 0.2)] + [hard(at(rbox(0.09, 0.22, 0.025, 0.015, 1, 1), x + u + k * 0.25, y, f + 0.03), '#4f86c6', 0.2) for k in (-1, 1)]
    return out
bloom = [hard(at(ball([0.3, 0.24, 0.16], 12), 1.5 + math.cos(a) * 0.5, 1.5 + math.sin(a * 2) * 0.35 - a * 0.1, 0.5), c, 0.1) for a, c in zip(np.linspace(0, 4, 7), ['#e0679a', '#d6588d', '#8fae54'] * 3)]
model('casas', *house(-3.3, -0.2, 2.3, 2.1, 1.8, (-0.5,), ((0.45, 1.35), (-0.5, 1.45))), *house(-0.6, -0.8, 2.6, 3.0, 1.8, (0,), ((-0.75, 2.2), (0.75, 2.2), (0.8, 1.0))), *house(2.3, -0.3, 2.6, 2.3, 1.7, (0.6,), ((-0.6, 1.5),)), *house(5.0, -0.9, 2.2, 2.8, 1.7, (), ((-0.4, 1.9), (0.5, 1.9))), *house(-5.9, -0.9, 2.4, 2.7, 1.7, (0.5,), ((-0.4, 1.9),)), *bloom, lit=lambda p: 0.66 + 0.34 * ss(0, 0.9, p[:, 1]))

# ---------- pictures ----------
def limestone(node, co):
    big = node('TexNoise', [('Vector', co)], Scale=2.0, Detail=6.0).outputs[0]; fine = node('TexNoise', [('Vector', co)], Scale=26.0, Detail=5.0).outputs[0]
    pits = node('TexVoronoi', [('Vector', node('MixRGB', [(1, co), (2, node('TexNoise', [('Vector', co)], Scale=9.0).outputs[1])], i0=0.1).outputs[0])], Scale=19.0).outputs[0]
    a = ramp(node, big, [(0.3, (0.9, 0.85, 0.77)), (0.55, (1.0, 0.97, 0.91)), (0.75, (0.94, 0.9, 0.82))]); b = ramp(node, fine, [(0.3, 0.9), (0.6, 1.0)]); c = ramp(node, pits, [(0.03, 0.78), (0.11, 1.0)])
    return node('MixRGB', [(1, node('MixRGB', [(1, a), (2, b)], i0=1.0, _blend_type='MULTIPLY').outputs[0]), (2, c)], i0=1.0, _blend_type='MULTIPLY').outputs[0]


def linen(node, co):
    way = lambda sx, sy: node('TexNoise', [('Vector', node('Mapping', [('Vector', co)], Scale=(sx, sy, 1)).outputs[0])], Scale=1.0, Detail=2.0).outputs[0]
    a = ramp(node, way(90, 6), [(0.35, 0.86), (0.65, 1.0)]); b = ramp(node, way(6, 90), [(0.35, 0.86), (0.65, 1.0)]); return node('MixRGB', [(1, a), (2, b)], i0=1.0, _blend_type='MULTIPLY').outputs[0]


picture('domino-stone', limestone, 384, 76, '.'); picture('domino-linen', linen, 256, 70, '.')
