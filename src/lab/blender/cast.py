"""The cast itself. Run by build.py, which has the tools."""
WOOD, WOOD2 = '#e2a566', '#c98848'
FLOOR = [at(rbox(3, 0.05, 3, 0.02, 2, 1), 0, -0.05, 0)]

# ---------- Chop, the cleaver ----------
grain = lambda x, y, z: 0.55 * ss(0.15, 0.75, np.sin(z * 34 + np.sin(x * 5) * 1.6) * 0.5 + 0.5)
model('board',
      hard(rbox(0.82, 0.1, 0.56, 0.1, 6), '#8ecdf7', 0.3),
      hard(at(rbox(0.75, 0.09, 0.5, 0.07, 14), 0, 0.13, 0), '#fbdfb4', 0.35, [(grain, '#f0c48c'), (lambda x, y, z: (np.maximum(np.abs(x) / 0.75, np.abs(z) / 0.5) > 0.985) * 0.6, '#c98f4e')]),
      hard(at(tube([[0.8, 0, -0.2], [1.02, 0.02, -0.12], [1.02, 0.02, 0.12], [0.8, 0, 0.2]], 0.065), 0, 0.02, 0), '#7cc0ee', 0.3),
      *[hard(at(ball([0.1, 0.07, 0.1], 12), x, -0.1, z), '#7cc0ee') for x in (-0.6, 0.6) for z in (-0.36, 0.36)],
      near=[at(rbox(3, 0.05, 3, 0.02, 2, 1), 0, -0.2, 0)])

# A pillow of a cleaver: nothing about it is sharp.
model('cleaver',
      melt([(at(rbox(0.6, 0.39, 0.19, 0.19), -0.07, 0.01, 0), '#cfe6fb')], 0.024, 2400, shine=0.35, smooth=10, paint=[(lambda x, y, z: ss(-0.2, -0.24, y + np.sin(x * 9) * 0.015), '#f6fbff')]),
      melt([(tube([[0.45, 0.16, 0], [0.7, 0.17, 0], [0.9, 0.18, 0]], [0.12, 0.13, 0.15]), '#f0b98a')], 0.02, 700, shine=0.3),
      hard(at(lathe([[0.1, -0.05], [0.165, -0.045], [0.18, 0], [0.165, 0.045], [0.1, 0.05]], 24), 0.56, 0.165, 0, 0, 0, math.pi / 2), '#ffd66e', 0.4),
      hard(at(ball([0.045, 0.045, 0.03], 12), 0.8, 0.18, 0.13), '#ff9db0', 0.3), reach=0.4)

# A tall chef's hat. Pleats and three soft lumps on top.
pleat = lambda a, k: 1 + 0.035 * math.cos(a * 14)
model('toque',
      hard(lathe([[0.2, 0], [0.245, 0.0], [0.255, 0.03], [0.255, 0.13], [0.245, 0.15], [0.2, 0.15]], 30), '#8fd0f8', 0.2),
      hard(lathe([[0.22, 0.12], [0.225, 0.2], [0.235, 0.32], [0.27, 0.4]], 56, pleat), '#f6f3ff', 0.15),
      melt([(at(ball([0.21, 0.17, 0.2]), x, y, z), WHITE) for x, y, z in ((-0.15, 0.45, 0.06), (0.15, 0.46, 0.08), (0.0, 0.55, -0.02), (-0.06, 0.44, -0.14), (0.14, 0.45, -0.12))], 0.025, 1500, shine=0.15), reach=0.35)

# ---------- Sizzle, the stove ----------
model('stove',
      melt([(at(ball([0.78, 0.37, 0.62], 32), 0, 0.31, 0), '#ffb98a')], 0.028, 2600, shine=0.3, paint=[(lambda x, y, z: ss(0.13, 0.1, y), '#ffe6cc')]),
      hard(at(lathe([[0, 0], [0.5, 0], [0.55, 0.02], [0.55, 0.06], [0.5, 0.085], [0.42, 0.07], [0.4, 0.03], [0, 0.03]], 44), 0, 0.57, 0.02), '#c98fa6', 0.3, crisp=60),
      *[hard(at(ball([0.13, 0.1, 0.13], 14), x, 0.04, z), '#f59c6e', 0.2) for x in (-0.4, 0.4) for z in (-0.25, 0.3)], near=FLOOR)
model('pan',
      hard(lathe([[0, -0.02], [0.44, -0.02], [0.53, 0.0], [0.6, 0.06], [0.67, 0.18], [0.7, 0.225], [0.695, 0.26], [0.655, 0.255], [0.62, 0.2], [0.56, 0.1], [0.5, 0.065], [0.4, 0.055], [0.2, 0.055], [0, 0.055]], 48), '#a99be0', 0.4,
           [(lambda x, y, z: (np.hypot(x, z) < 0.6) * (y > 0.04) * (y < 0.19), '#7f72b8'), (lambda x, y, z: ss(0.21, 0.225, y), '#cbc1f5')]),
      melt([(tube([[0.5, 0.18, 0.4], [0.68, 0.25, 0.53], [0.9, 0.28, 0.68], [1.04, 0.28, 0.78]], [0.06, 0.08, 0.09, 0.11], flat=0.8), '#ffcf9e')], 0.02, 700, shine=0.25), reach=0.5)
model('flame', melt([(at(ball([0.5, 0.42, 0.5]), 0, 0.36, 0), '#ff7a36'), (tube([[0, 0.4, 0], [0.05, 0.85, 0], [-0.06, 1.25, 0]], [0.4, 0.2, 0.03]), '#ffd23d')], 0.06, 260, soft=0.2, paint=[(lambda x, y, z: ss(0.55, 0.1, y), '#ffe98a')]), lit=True)

# ---------- Rosie, the oven ----------
model('oven',
      melt([(at(rbox(0.8, 0.84, 0.6, 0.42), 0, 0.92, -0.1), '#ffb8d2')], 0.034, 3600, shine=0.3, smooth=8, paint=[(lambda x, y, z: ss(0.2, 0.17, y), '#fff0f5')]),
      # A round window in a cream frame, a handle over it, and a little chimney.
      hard(at(tube([[math.cos(a) * 0.5, math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a)) * 0.33, 0] for a in np.arange(33) * math.pi / 16], 0.06, 10, 60), 0, 0.6, 0.5), '#fff4e6', 0.3),
      hard(at(tube([[0, -0.1, 0], [0, 0.1, 0], [0, 0.24, 0]], [0.13, 0.13, 0.13], 18, 8), 0.4, 1.78, -0.25), '#f79dbf', 0.3),
      hard(at(ball([0.18, 0.07, 0.18], 18), 0.4, 2.02, -0.25), '#ffd66e', 0.4),
      *[hard(at(ball([0.16, 0.12, 0.16], 14), x, 0.06, z), '#f08fb4', 0.2) for x in (-0.48, 0.48) for z in (-0.45, 0.25)],
      near=FLOOR, reach=0.9)
model('window', hard(puff_shape([[math.cos(a) * 0.5, math.copysign(abs(math.sin(a)) ** 0.8, math.sin(a)) * 0.33] for a in np.arange(20) * math.pi / 10], 0.04, 0.02, 40, 2), WHITE, 0.3), lit=True)
model('bow',
      melt([(at(ball([0.23, 0.17, 0.09]), s * 0.22, 0.02, 0, 0, 0, s * 0.25), '#ffe08a') for s in (-1, 1)] + [(tube([[0, 0, 0.0], [s * 0.1, -0.12, 0.02], [s * 0.2, -0.24, 0.0]], [0.04, 0.06, 0.075], flat=0.5), '#ffe08a') for s in (-1, 1)], 0.016, 2600, shine=0.3),
      *[hard(at(ball([0.036, 0.036, 0.014], 10), s * x, y, z, 0, s * ry, 0), WHITE) for s in (-1, 1) for x, y, z, ry in ((0.2, 0.06, 0.088, 0), (0.31, 0.1, 0.072, 0.5), (0.29, -0.01, 0.083, 0.3), (0.12, -0.02, 0.078, -0.3), (0.2, 0.14, 0.055, 0))],
      hard(at(ball([0.075, 0.09, 0.09], 16), 0, 0, 0.03), '#ffc766', 0.3), reach=0.25)
model('mitt',
      melt([(at(ball([0.16, 0.18, 0.12]), 0, 0.17, 0), '#ffbfcb'), (at(ball([0.07, 0.1, 0.075]), 0.14, 0.13, 0.01, 0, 0, -0.75), '#ffbfcb')], 0.018, 800, shine=0.1),
      hard(at(tube([[-0.1, 0, 0], [0, -0.01, 0.0], [0.1, 0, 0]], 0.06, 12, 8, 1.2)), '#fff6e8', 0.1), reach=0.25)

# ---------- the guests ----------
BEAR, CAT, FROG, BUN = '#f7c893', '#cdbaff', '#aee8b8', '#fff4f1'
TUM = lambda x, y, z: ss(0.3, 0.27, np.hypot(x, (y - 0.12) * 0.8)) * (z > 0)
def body(name, col, tum, *extra):
    model(name, melt([(at(ball([0.46, 0.46, 0.4]), 0, 0.12, 0), col), (at(ball([0.34, 0.36, 0.3]), 0, 0.42, 0), col)], 0.03, 1500, shine=0.1, paint=[(TUM, tum)]), *extra)
def scarf(a, b):
    return [melt([(tube([[math.cos(t) * 0.33, 0.6, math.sin(t) * 0.33] for t in np.linspace(0, 2 * math.pi, 13)], 0.09, 10, 40), a), (at(rbox(0.09, 0.15, 0.05, 0.05), 0.17, 0.44, 0.35, -0.15, 0.2, 0.2), a)], 0.022, 1200, shine=0.05, paint=[(lambda x, y, z: ((y < 0.36)) * 1.0, b)])]
def tie(a, b):
    return [melt([(at(ball([0.15, 0.11, 0.07]), s * 0.14, 0.56, 0.37, 0, 0, s * 0.25), a) for s in (-1, 1)], 0.016, 600, shine=0.15), hard(at(ball([0.055, 0.06, 0.06], 12), 0, 0.56, 0.4), b, 0.15)]
body('bearBody', BEAR, '#fff0d9', *scarf('#ff9d94', '#fff4e6'))
body('catBody', CAT, '#f5efff', *tie('#ffa9c6', '#ff8bb2'))
body('frogBody', FROG, '#f3ffe0', *scarf('#ffd98a', '#fff6e0'))
body('bunBody', BUN, '#ffe6ea', *tie('#9ad8f2', '#74c4e8'))

# Heads like steamed buns: wide, low and soft. Faces are drawn on them by scene.ts.
HEAD = [0.74, 0.6, 0.56]
bun = lambda col: [(ball(HEAD, 32), col), (at(ball([0.66, 0.42, 0.48], 28), 0, -0.13, 0), col)]
soft_inner = lambda cx, cy, r: (lambda x, y, z: ss(r, r * 0.8, np.hypot(np.abs(x) - cx, y - cy)) * (z > 0.0))
model('bearHead', melt(bun(BEAR) + [(at(ball([0.21, 0.21, 0.13]), s * 0.5, 0.48, -0.04), BEAR) for s in (-1, 1)], 0.026, 3000, shine=0.1, paint=[(soft_inner(0.51, 0.49, 0.13), '#ffe3c4')]),
      melt([(at(ball([0.2, 0.135, 0.09]), 0, -0.18, 0.5), '#fff3e0')], 0.018, 500, shine=0.05), hard(at(ball([0.055, 0.04, 0.035], 14), 0, -0.115, 0.585), '#8a5a48', 0.5), reach=0.4)
model('catHead', melt(bun(CAT) + [(tube([[s * 0.44, 0.3, -0.02], [s * 0.52, 0.52, -0.02], [s * 0.55, 0.63, -0.02]], [0.23, 0.14, 0.07], flat=0.6), CAT) for s in (-1, 1)], 0.026, 3000, shine=0.1, paint=[(lambda x, y, z: ss(0.12, 0.09, np.hypot(np.abs(x) - 0.51, (y - 0.5) * 0.75)) * (z > 0.0), '#ffd0e0')]),
      hard(at(ball([0.042, 0.03, 0.03], 14), 0, -0.13, 0.55), '#ff94b4', 0.4), reach=0.4)
model('frogHead', melt([(ball([0.76, 0.52, 0.56], 32), FROG), (at(ball([0.68, 0.38, 0.48], 28), 0, -0.11, 0), FROG)] + [(at(ball([0.23, 0.23, 0.21]), s * 0.38, 0.4, 0.12), FROG) for s in (-1, 1)], 0.026, 2800, shine=0.2), reach=0.4)
model('bunHead', melt(bun(BUN) + [(at(ball([0.12, 0.11, 0.11]), a, b, 0.14), BUN) for a, b in ((-0.07, 0.55), (0.07, 0.56))], 0.026, 2600, shine=0.08),
      hard(at(ball([0.045, 0.032, 0.03], 14), 0, -0.13, 0.55), '#ff94b4', 0.4), reach=0.4)
# A long soft ear, and one that has flopped over.
model('bunEar', melt([(tube([[0, -0.05, 0], [0.02, 0.3, 0.0], [0.0, 0.58, 0.03]], [0.13, 0.17, 0.13], 14, flat=0.55), BUN)], 0.02, 700, shine=0.08, paint=[(lambda x, y, z: ss(0.1, 0.075, np.abs(x - 0.01)) * (z > 0.02) * ss(0.1, 0.16, y) * ss(0.62, 0.56, y), '#ffc4d2')]), reach=0.3)
model('bunFlop', melt([(tube([[0, -0.05, 0], [0.04, 0.26, 0.0], [0.24, 0.38, 0.06], [0.42, 0.2, 0.12]], [0.13, 0.15, 0.17, 0.13], 14, 18, flat=0.6), BUN)], 0.02, 900, shine=0.08), reach=0.3)
model('paw', hard(ball([0.15, 0.125, 0.15], 18), WHITE, 0.1), lit=True)
# From 0 up to 1 along y: stretched between a shoulder and a paw.
model('arm', hard(at(tube([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], [0.13, 0.125, 0.12], 14, 8)), WHITE, 0.1), lit=True)

# ---------- faces ----------
# An eye that's shut: a small curve, hanging down asleep and turned up when happy.
model('shut', hard(tube([[x, 0.42 * x * x - 0.2, -0.12 * x * x] for x in np.linspace(-1, 1, 9)], [0.09, 0.15, 0.16, 0.15, 0.09], 8, 14), WHITE, 0.2), lit=True)
# An open, laughing mouth with a tongue, one across.
D = [[math.cos(a), math.sin(a) * 0.95] for a in np.linspace(math.pi, 2 * math.pi, 12)] + [[0.6, 0.06], [0, 0.08], [-0.6, 0.06]]
model('laugh', hard(puff_shape(D, 0.16, 0.12, 40, 1), '#a8455f', 0.1, [(lambda x, y, z: ss(0.56, 0.5, np.hypot(x, (y + 0.95) * 1.1)) * (z > 0), '#ff9fae')]), lit=True)
heart = [[0, -0.9], [-0.55, -0.35], [-0.95, 0.15], [-0.85, 0.65], [-0.45, 0.8], [-0.1, 0.6], [0, 0.4], [0.1, 0.6], [0.45, 0.8], [0.85, 0.65], [0.95, 0.15], [0.55, -0.35]]
model('heart', hard(puff_shape(heart, 0.35, 0.3, 48, 2), '#ff8fa8', 0.4), lit=True)

# ---------- the table and the island ----------
stand = [at(rbox(0.82, 0.12, 0.56, 0.1, 3, 2), -1.95, 0.1, 0.35), at(rbox(0.7, 0.24, 0.52, 0.15, 3, 2), 0, 0.36, 0.1), at(rbox(0.8, 0.8, 0.58, 0.2, 3, 2), 1.95, 0.85, -0.1)]
sx = np.array([1.12, 1, 1.0])
def cloth():
    n, rs = 96, sorted([*np.linspace(0.04, 2.55, 24), 2.6, 2.605, 2.72, 2.725, 2.8, 2.85])
    top = [[r, 0] for r in rs] + [[2.9, -0.004], [3.0, -0.03], [3.07, -0.09], [3.1, -0.18], [3.12, -0.3], [3.14, -0.42], [3.15, -0.5], [3.12, -0.5]]
    folds = lambda a, k: 1 + max(0, k - 31) / 6 * 0.024 * math.cos(a * 24)
    v, f = lathe(top, n, folds)
    a = np.arctan2(v[:, 2], v[:, 0]); low = v[:, 1] < -0.4
    v[low, 1] += 0.05 * np.cos(a[low] * 24)
    return v * sx + [0, 0.012, 0.05], f
R = lambda x, z: np.hypot(x / 1.12, z - 0.05)
model('table',
      hard(cloth(), '#fff0e0', 0.05, [(lambda x, y, z: (R(x, z) > 2.603) * (R(x, z) < 2.722) * (y > -0.02), '#ffcdc4'), (lambda x, y, z: (y < -0.29) * 1.0, '#ffb9b0')]),
      hard(at(lathe([[2.95, -0.36], [3.0, -0.3], [2.9, -0.1], [0, -0.1]], 60), 0, 0, 0.05, s=sx), '#c98a4a', 0.4),
      near=stand, reach=1.1)
model('leg', hard(at(lathe([[0.95, -1.5], [0.9, -1.35], [0.45, -1.15], [0.4, -0.9], [0.55, -0.7], [0.9, -0.35]], 30)), '#c98a4a', 0.4), reach=0.6)

def hill():
    v, f = ball(1, 72); v = v * [6.6, 1.75, 6]
    low = np.minimum(v[:, 1], 0); a = np.arctan2(v[:, 2], v[:, 0])
    v[:, 1] += low * 1.6 * (1 + 0.16 * np.sin(a * 5) + 0.1 * np.sin(a * 11 + 1)); k = 1 + low * 0.05 * (1 + np.sin(a * 9)); v[:, 0] *= k; v[:, 2] *= k
    return v, f
def green(x, y, z): return ss(-0.25, -0.05, y + 0.13 * np.sin(np.arctan2(z, x) * 13) + 0.07 * np.sin(np.arctan2(z, x) * 29))
model('island', hard(hill(), '#c98d58', 0.0, [(lambda x, y, z: ss(-1.5, -1.62, y + 0.1 * np.sin(np.arctan2(z, x) * 8)), '#a06d48'), (green, '#83d56a'), (lambda x, y, z: green(x, y, z) * 0.45 * ss(0.3, 0.9, np.sin(x * 2.1 + np.sin(z * 1.7)) * np.sin(z * 2.3 + 1)), '#a5e67f')]),
      near=[at(lathe([[0, 0], [3.4, 0], [3.4, 0.4], [0, 0.4]], 30), 0, 2.75, 0.6)], reach=1.6)
leaf = lambda x, y, z: 0.55 * ss(0.2, 0.9, np.sin(x * 17 + y * 5) * np.sin(y * 19) * np.sin(z * 16 + 2))
model('tree',
      melt([(tube([[0, -0.2, 0], [0.03, 0.3, 0], [-0.02, 0.8, 0]], [0.2, 0.12, 0.1]), '#a5683a')], 0.04, 300),
      melt([(at(ball([a, a * 0.86, a]), x, y, z), '#5cc062') for a, x, y, z in ((0.5, 0, 0.95, 0), (0.36, -0.36, 0.86, 0.1), (0.36, 0.36, 0.9, 0.05), (0.33, 0.05, 0.84, 0.36), (0.38, 0.02, 1.36, 0), (0.26, -0.2, 1.26, 0.18), (0.24, 0.22, 1.3, 0.14), (0.24, 0.02, 1.68, 0))], 0.045, 1700, shine=0.05, smooth=2, paint=[(leaf, '#86dc78'), (lambda x, y, z: 0.35 * ss(1.0, 1.7, y), '#c6f09a')]),
      *[hard(at(ball(0.07, 10), x, y, z), '#ff5c5c', 0.9) for x, y, z in ((-0.4, 0.86, 0.44), (0.3, 1.0, 0.42), (0.02, 1.36, 0.4), (0.55, 0.78, 0.33), (-0.12, 0.72, 0.62))], reach=0.6)
petal = lambda c: [hard(at(ball([0.075, 0.03, 0.075], 8), math.cos(a) * 0.085, 0.3, math.sin(a) * 0.085), c) for a in np.arange(5) * 2 * math.pi / 5] + [hard(at(ball([0.05, 0.035, 0.05], 8), 0, 0.32, 0), '#ffc83d'), hard(tube([[0, 0, 0], [0.01, 0.15, 0], [0, 0.3, 0]], 0.018, 5, 4), '#3f9a4c')]
model('flower', *petal(WHITE), lit=True)
model('cloud', melt([(at(ball([r, r * 0.72, r * 0.7]), x, y, z), WHITE) for r, x, y, z in ((0.65, -0.9, 0, 0), (0.95, 0, 0.25, 0), (0.7, 0.95, 0, 0), (0.45, 0.5, 0.05, 0.4), (0.5, -0.4, 0.0, 0.4), (0.4, 1.5, -0.12, 0), (0.35, -1.45, -0.1, 0))], 0.09, 900, smooth=8, shine=0), lit=True)

# Eyes and small shiny things: far fewer triangles than the app's own ball, at a size where nobody can tell.
model('egg', hard(ball(1, 20), WHITE, 1.0), lit=True)
model('bead', hard(ball(1, 10), WHITE, 1.0), lit=True)
