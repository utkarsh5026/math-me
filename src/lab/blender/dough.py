"""
Make 24's kitchen, for the lab: dough with numbers pressed in, the shapes two lumps pass through as they
become one, a board, Pi's scale and a bell. Run by build.py; also needs `pip install fonttools brotli shapely`,
because the digits are pressed with the app's own font.
"""
from fontTools.pens.recordingPen import RecordingPen
from fontTools.ttLib import TTFont
from shapely import constrained_delaunay_triangles, make_valid
from shapely.affinity import scale, translate
from shapely.geometry import Polygon

DOUGH, COCOA = '#ffffff', '#5a2f2a'
# The flat, stamped face of a lump leans this far from straight up towards you.
LEAN, FACE = 0.66, 0.74


def onto_face(v):
    """From (across, up the face, out of it) to where the face of a lump of radius 1 is."""
    c, s = math.cos(LEAN), math.sin(LEAN); v = np.asarray(v, float)
    return np.stack([v[:, 0], v[:, 1] * s + v[:, 2] * c, -v[:, 1] * c + v[:, 2] * s], 1)


def rest(v, floor=-0.72):
    """Something soft put down on a table: flat underneath, and a little wider just above."""
    v = v.copy(); y = v[:, 1]
    wide = 1 + 0.07 * ss(-0.05, -0.6, y); v[:, 0] *= wide; v[:, 2] *= wide
    k = 0.1; v[:, 1] = floor + k * np.logaddexp(0, (y - floor) / k)
    return v


def lump():
    # Rings run round the face, so the edge of the stamp is a clean circle.
    edge = 0.655
    prof = [[0, FACE - 0.07], [0.3, FACE - 0.068], [0.52, FACE - 0.062], [0.6, FACE - 0.045], [edge, FACE - 0.005], [0.69, FACE + 0.012], [0.73, FACE - 0.006]]
    prof += [[math.sin(a), math.cos(a)] for a in np.linspace(0.83, math.pi, 20)]
    v, f = lathe(prof, 56); v = onto_face(np.stack([v[:, 0], v[:, 2], v[:, 1]], 1))
    # Nothing made by hand is a perfect ball. The face stays true.
    out = np.clip(1.1 - (v @ [0, math.cos(LEAN), math.sin(LEAN)] > FACE - 0.1) * 1.1, 0, 1)
    v *= (1 + out * (0.018 * np.sin(v[:, 0] * 5 + 1) * np.sin(v[:, 2] * 4) + 0.012 * np.sin(v[:, 1] * 7 + v[:, 0] * 3)))[:, None]
    return rest(v), f


flour = [(lambda x, y, z: ss(-0.42, -0.66, y) * 0.75, '#ffffff'), (lambda x, y, z: ss(0.6, 0.5, np.abs(x)) * 0, DOUGH)]
tabletop = ([[-3, -0.72, -3], [3, -0.72, -3], [3, -0.72, 3], [-3, -0.72, 3]], [(0, 3, 2, 1)])
model('lump', hard(lump(), '#fff4e6', 0.22, flour), near=[tabletop], reach=0.8)

# ---------- the numbers ----------

FONT = TTFont(os.path.join(HERE, '../../../node_modules/@fontsource/fredoka/files/fredoka-latin-700-normal.woff2'))


def outline(ch):
    """A letter's shape as one area with its holes, in the font's own units."""
    pen = RecordingPen(); FONT.getGlyphSet()[FONT.getBestCmap()[ord(ch)]].draw(pen); area, now, parts = Polygon(), [], []
    for what, a in pen.value:
        if what == 'moveTo': now = [np.array(a[0], float)]
        elif what == 'lineTo': now.append(np.array(a[0], float))
        elif what == 'qCurveTo':
            q = [np.array(x, float) for x in a]
            for i, c in enumerate(q[:-1]):
                end = q[-1] if i == len(q) - 2 else (c + q[i + 1]) / 2; start = now[-1]
                now += [(1 - t) ** 2 * start + 2 * t * (1 - t) * c + t * t * end for t in np.linspace(0, 1, 7)[1:]]
        elif what == 'closePath': parts.append(now)
    # A few letters are drawn as strokes laid over each other: join those that wind the same way as the biggest, cut out the rest.
    turn = lambda q: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1])) / 2
    way = turn(max(parts, key=lambda q: abs(turn(q)))); solid = lambda q: make_valid(Polygon(q), method='structure')
    for q in parts:
        if turn(q) * way > 0: area = area.union(solid(q))
    for q in parts:
        if turn(q) * way < 0: area = area.difference(solid(q))
    return area


def loops(area, step=0.05):
    """Each edge of an area as evenly spaced points."""
    for ring in [area.exterior, *area.interiors]:
        n = max(12, round(ring.length / step)); yield np.array([ring.interpolate(i / n, True).coords[0] for i in range(n)])


# Digits stand 1 high with their middle at 0, facing out of the page. A dark floor, and the dough the stamp pushed up round it.
WIDE = {}
for name, ch in [(str(d), str(d)) for d in range(10)] + [('minus', '\u2212')]:
    area = outline(ch); x0, y0, x1, y1 = area.bounds; k = 1 / 700 if name == 'minus' else 1 / (y1 - y0)
    area = scale(translate(area, -(x0 + x1) / 2, -(y0 + y1) / 2), k, k, origin=(0, 0)); WIDE[name] = (x1 - x0) * k
    edges = list(loops(area.buffer(0.01))); whole = Polygon(edges[0], edges[1:]); fill = [np.array(t.exterior.coords)[:3] for t in constrained_delaunay_triangles(whole).geoms]
    assert abs(sum(Polygon(t).area for t in fill) - whole.area) < 1e-6, name
    pieces = [hard((np.array([[x, y, 0.012] for t in fill for x, y in t]), [(i, i + 1, i + 2) if np.cross(np.append(t[1] - t[0], 0), np.append(t[2] - t[0], 0))[2] > 0 else (i, i + 2, i + 1) for i, t in zip(range(0, len(fill) * 3, 3), fill)]), COCOA, 0.15, tidy=False)]
    pieces[0][1][:] = [0, 0, 1]
    for r in loops(area.buffer(0.03)):
        way = np.roll(r, -1, 0) - np.roll(r, 1, 0); out = np.stack([way[:, 1], -way[:, 0]], 1) / np.linalg.norm(way, axis=1)[:, None]; n = len(r); round_ = np.linspace(0, math.pi, 6)
        v = [[*(p + o * math.cos(a) * 0.034), math.sin(a) * 0.03] for a in round_ for p, o in zip(r, out)]
        pieces.append(hard((np.array(v), [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(5) for i in range(n)]), '#fff4e6', 0.22))
        # An open strip can't tell its own outside: that is towards you.
        if pieces[-1][1][:, 2].mean() < 0: pieces[-1][1][:] *= -1
    model('n' + name, *pieces, lit=True)
print('WIDTHS', json.dumps({k: round(x, 3) for k, x in WIDE.items()}))

# ---------- two lumps become one ----------


def volume(v, f):
    return sum(np.dot(v[q[0]], np.cross(v[q[i]], v[q[i + 1]])) for q in f for i in range(1, len(q) - 1)) / 6


STEPS = 9
for big in (1, 2, 3):
    ra, rb = big ** (1 / 3), 1.0; whole = 4 / 3 * math.pi * (big + 1)
    for step in range(STEPS):
        u = step / (STEPS - 1); apart = (ra + rb) * 0.98 * (1 - u) ** 1.5
        mb = bpy.data.metaballs.new('m'); mb.resolution = mb.render_resolution = 0.26; mb.threshold = 0.6
        # Each one's share of the way, by weight, so what they make sits where they balance.
        for r, x in ((ra, -apart / (big + 1)), (rb, apart * big / (big + 1))): e = mb.elements.new(); e.co = (x, 0, 0); e.radius = r / 0.575; e.stiffness = 2
        ob = bpy.data.objects.new('m', mb); bpy.context.collection.objects.link(ob); bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        v, f = np.array([x.co for x in me.vertices]), [tuple(p.vertices) for p in me.polygons]; bpy.data.objects.remove(ob); bpy.data.metaballs.remove(mb)
        v *= (whole / abs(volume(v, f))) ** (1 / 3)
        # Squeezed from both ends it bulges up and out, and settles again.
        s = math.sin(u * math.pi); v = v * [1 - 0.1 * s, 1 + 0.08 * s, 1 + 0.08 * s]
        model(f'join{big}{step}', hard((rest(v, -0.72 * (ra + (big + 1) ** (1 / 3) * u - ra * u)), f), '#fff4e6', 0.22), lit=True)

# ---------- the kitchen ----------


def grain(tint, seed):
    return [(lambda x, y, z: (0.5 + 0.5 * np.sin(z * 9 + np.sin(x * 2.2 + seed) * 1.6 + seed)) * 0.4, tint)]


planks = [hard(at(rbox(1.98, 0.085, 0.325, 0.05, 7, 2), z=(i - 1.5) * 0.655), c, 0.2, grain(d, i * 1.7)) for i, (c, d) in enumerate([('#f3cd9c', '#e2b079'), ('#f8d9ae', '#ebbd89'), ('#f1c896', '#dfab73'), ('#f7d5a6', '#e8b982')])]
model('board', *planks, reach=0.15)
cloth_top = [[0, 0], [1.4, 0], [2.6, 0], [3.0, 0], [3.2, 0], [3.42, -0.01], [3.52, -0.08], [3.58, -0.34], [3.66, -0.76], [3.6, -0.78], [3.4, -0.4], [3.3, -0.2]]
model('linen', hard(lathe(cloth_top, 132, lambda a, k: 1 + 0.028 * max(0, k - 5) / 3 * math.cos(a * 24)), '#eaf6ff', 0.05, [(lambda x, y, z: (np.abs(np.hypot(x, z) - 3.1) < 0.12) * 1.0, '#9fd2f5'), (lambda x, y, z: ss(-0.5, -0.7, y) * (np.hypot(x, z) > 3.4), '#9fd2f5')]), lit=True)

# Pi's scale: a round little stove of a thing, with a dial that faces you. The dial's middle is at (0, 0.62, 0.4).
model('scale',
      hard(lathe(curve([[0, 0, 0], [0.5, 0, 0], [0.6, 0.07, 0], [0.58, 0.3, 0], [0.53, 0.75, 0], [0.42, 1.08, 0], [0.2, 1.16, 0], [0, 1.17, 0]], 34)[:, :2], 44), '#ffa8c0', 0.5),
      hard(at(lathe([[0, 0.1], [0.44, 0.1], [0.475, 0.07], [0.48, 0], [0.4, -0.12], [0, -0.12]], 48), y=0.62, z=0.5, rx=math.pi / 2), '#ffffff', 0.4, [(lambda x, y, z: (np.hypot(x, y - 0.62) > 0.43) * 1.0, '#ffd978')]),
      hard(lathe([[0, 1.12], [0.09, 1.12], [0.09, 1.34], [0, 1.34]], 20), '#fff1d6', 0.5), near=[tabletop], reach=0.6)
model('pan', hard(lathe(curve([[0, 0.0, 0], [0.4, 0.0, 0], [0.7, 0.08, 0], [0.8, 0.2, 0], [0.84, 0.21, 0], [0.8, 0.12, 0], [0.62, -0.02, 0], [0.3, -0.06, 0], [0, -0.06, 0]], 32)[:, :2], 48), '#fff6e2', 0.55), lit=True)
tick = [hard(at(ball(0.026 if i % 3 else 0.036, 10), math.sin(a) * 0.36, math.cos(a) * 0.36, 0), '#c9a9b8', 0.3) for i, a in ((i, i * math.pi / 9) for i in range(-6, 7) if i)]
model('ticks', *tick, lit=True)
model('needle', hard(puff_shape([(-0.03, -0.07), (0.03, -0.07), (0.022, 0.18), (0, 0.33), (-0.022, 0.18)], 0.016, 0.012, 40, 3), '#e0466f', 0.4), hard(at(ball(0.055, 16), s=(1, 1, 0.6)), '#e0466f', 0.5), lit=True)

# A bell you'd hang in a shop door: the middle of its crown is at 0, so it swings from there.
model('bell', hard(lathe(curve([[0, -0.02, 0], [0.12, -0.03, 0], [0.2, -0.12, 0], [0.23, -0.3, 0], [0.3, -0.45, 0], [0.38, -0.52, 0], [0.37, -0.56, 0], [0.3, -0.53, 0], [0.2, -0.36, 0], [0, -0.2, 0]], 36)[:, :2], 40), '#ffc94d', 1.0), hard(at(ball(0.05, 14), y=0.01), '#ffc94d', 1.0), lit=True)
model('clapper', hard(tube([[0, -0.1, 0], [0, -0.3, 0], [0, -0.5, 0]], 0.016, 8, 6), '#d79a2b', 0.8), hard(at(ball(0.075, 16), y=-0.56), '#e8ab38', 1.0), lit=True)
model('hook', hard(tube([[0, 0, 0], [0, 0.8, 0], [0, 1.6, 0], [0.06, 2.0, 0], [0.3, 2.16, 0], [0.52, 2.06, 0], [0.55, 1.94, 0]], 0.045, 12, 40), '#c9a2f2', 0.5), hard(lathe(curve([[0, 0.09, 0], [0.1, 0.09, 0], [0.22, 0.04, 0], [0.24, 0, 0], [0, 0, 0]], 16)[:, :2], 28), '#c9a2f2', 0.5), lit=True)
model('bow', *[hard(at(ball(1, 18), k * 0.09, 0, 0, rz=k * 0.4, s=(0.1, 0.06, 0.045)), '#ff8fb0', 0.3) for k in (-1, 1)], hard(ball(0.045, 14), '#ff7ba2', 0.3), lit=True)
# The stamp that presses the numbers. Its flat end is at 0, facing down.
model('stamp', hard(lathe(curve([[0, 0, 0], [0.56, 0, 0], [0.62, 0.05, 0], [0.6, 0.22, 0], [0.3, 0.32, 0], [0.13, 0.42, 0], [0.12, 0.7, 0], [0.22, 0.84, 0], [0.25, 1.0, 0], [0.16, 1.15, 0], [0, 1.18, 0]], 44)[:, :2], 36), '#e9b27d', 0.4, [(lambda x, y, z: ss(0.26, 0.2, y), '#ff9db5')]), lit=True)
pin = [[0, -0.86], [0.05, -0.85], [0.075, -0.78], [0.05, -0.66], [0.05, -0.6], [0.15, -0.58], [0.17, -0.53], [0.17, 0.53], [0.15, 0.58], [0.05, 0.6], [0.05, 0.66], [0.075, 0.78], [0.05, 0.85], [0, 0.86]]
model('pin', hard(lathe(pin, 28), '#f0c08c', 0.35, [(lambda x, y, z: (np.abs(y) > 0.61) * 1.0, '#ff9db5')]), lit=True)
