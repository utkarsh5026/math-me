"""The props for the new idle scenes on Home's hill (src/lab/idleScenes.ts), into scenes.bin. Run by build.py:

    python src/lab/blender/build.py scenes

Each sits in the scene's own space (x right, y up, z towards you), at the size
the scene draws it, and is painted in its own colours, so the scene draws it
in white. Soft round shapes, pastel colours, no edges or points, as
docs/characters/README.md asks of everything on Pi and Ip's hill.
"""
PINK, CREAM, PLUM, GOLD = '#ff8fc3', '#fff3f8', '#7a4fb0', '#ffd45c'
TAU = 2 * math.pi


def spots(centres, r, col):
    """Round spots of a colour at these points, for paint."""
    c = np.array(centres, float)
    return (lambda x, y, z: (np.min(np.linalg.norm(np.stack([x, y, z], 1)[:, None, :] - c[None], axis=2), axis=1) < r) * 1.0, col)


# ---------- kite: a puffy diamond in four panels, with its spars, and a bow for its tail ----------
diamond = [(0, 0.5), (0.33, 0.08), (0, -0.44), (-0.33, 0.08)]
panels = lambda x, y, z: ((x > 0) == (y > 0.08)) * 1.0
model('sc-kite',
      hard(puff_shape([(0, 0.5), (0.18, 0.28), (0.33, 0.08), (0.17, -0.18), (0, -0.44), (-0.17, -0.18), (-0.33, 0.08), (-0.18, 0.28)], 0.022, 0.018), PINK, 0.25, [(panels, GOLD)]),
      hard(tube([(0, 0.47, 0.03), (0, -0.41, 0.03)], 0.011, 8, 6), PLUM, 0.3),
      hard(tube([(-0.3, 0.08, 0.03), (0.3, 0.08, 0.03)], 0.011, 8, 6), PLUM, 0.3),
      hard(at(ball(0.035, 12), 0, 0.08, 0.04), '#ffffff', 0.5), lit=True)
model('sc-bow', hard(at(ball(1, 12), -0.05, 0, 0, rz=0.5, s=(0.05, 0.03, 0.018)), WHITE, 0.3), hard(at(ball(1, 12), 0.05, 0, 0, rz=-0.5, s=(0.05, 0.03, 0.018)), WHITE, 0.3), hard(ball(0.018, 10), WHITE, 0.3), lit=True)

# ---------- umbrella: eight scalloped panels, pink and cream, white spots on the pink, a shaft and a hooked handle ----------
dome = [[0, 0.36], [0.14, 0.352], [0.28, 0.32], [0.42, 0.255], [0.54, 0.17], [0.64, 0.075], [0.7, 0.0]]
scallop = lambda a, k: 1 - 0.07 * (k == len(dome) - 1) * (1 - abs(math.cos(a * 4)))
pink_panel = lambda x, y, z: (np.floor(((np.arctan2(z, x) + TAU) % TAU) / (TAU / 8)) % 2 == 0) * 1.0
dot_at = [[math.cos(a) * 0.43 * math.cos(0), 0.25, math.sin(a) * 0.43] for a in (np.arange(4) * 2 + 0.5) * TAU / 8] + [[math.cos(a) * 0.24, 0.33, math.sin(a) * 0.24] for a in (np.arange(4) * 2 + 0.5) * TAU / 8]
canopy_paint = [(pink_panel, CREAM), spots(dot_at, 0.065, WHITE)]
canopy = [hard(lathe(dome, 64, scallop), PINK, 0.3, canopy_paint), hard(at(lathe(dome, 64, scallop), 0, -0.012, 0, s=(-0.985, 0.985, 0.985)), PINK, 0.1, canopy_paint)]
handle = tube([(0, -0.9, 0), (0, -0.98, 0), (0.05, -1.03, 0), (0.1, -0.98, 0)], 0.026, 10, 10)
model('sc-umbrella', *canopy, hard(tube([(0, 0.36, 0), (0, -0.9, 0)], 0.017, 8, 4), PLUM, 0.4), hard(handle, PLUM, 0.5), hard(at(ball(0.04, 14), 0, 0.39, 0), GOLD, 0.6), hard(lathe([[0.7, 0.0], [0.7, -0.01]], 64, scallop), PINK, 0.2), lit=True)
# Folded up and lying down, for after: a soft cone round the shaft.
model('sc-umbrella-shut', hard(at(lathe([[0.001, 0.36], [0.06, 0.3], [0.1, 0.05], [0.09, -0.2], [0.03, -0.32], [0.001, -0.34]], 24, lambda a, k: 1 + 0.12 * math.cos(a * 8)), rz=math.pi / 2), PINK, 0.25, [(lambda x, y, z: (np.floor(((np.arctan2(z, y) + TAU) % TAU) / (TAU / 8)) % 2 == 0) * 1.0, CREAM)]),
      hard(at(tube([(0, 0.36, 0), (0, 0.5, 0)], 0.017, 8, 3), rz=math.pi / 2), PLUM, 0.4), hard(at(tube([(0, -0.3, 0), (0, -0.55, 0), (0.05, -0.6, 0), (0.1, -0.55, 0)], 0.026, 10, 10), rz=math.pi / 2), PLUM, 0.5), lit=True)

# ---------- snow: a snowball that isn't quite round, and a cap of snow ----------
lumps = [(at(ball(1, 16), *(0.18 * np.array([math.cos(a), math.sin(a * 1.7), math.sin(a)]))), WHITE) for a in np.arange(5) * 1.3] + [(ball(1, 20), WHITE)]
model('sc-snowball', melt(lumps, voxel=0.1, tris=900, smooth=4, shine=0.35, paint=[(lambda x, y, z: ss(-0.2, -1.1, y) * 0.35, '#cfe0ff')]), reach=1.2)
model('sc-snowcap', melt([(at(ball(1, 16), 0, 0, 0, s=(1, 0.42, 1)), WHITE)] + [(at(ball(0.3, 10), math.cos(a) * 0.8, -0.12, math.sin(a) * 0.8), WHITE) for a in np.arange(7) * TAU / 7], voxel=0.08, tris=700, smooth=4, shine=0.35), lit=True)

# ---------- a firefly: dark plum body, round head with antennae, a tail that glows (drawn lit by the scene), and see-through wings ----------
body = [(at(ball(1, 14), 0, 0, 0.035, s=(0.028, 0.026, 0.03)), '#5b4a7e'), (at(ball(1, 14), 0, 0.002, 0, s=(0.03, 0.028, 0.032)), '#6d5a94'), (at(ball(1, 14), 0, -0.006, -0.045, s=(0.034, 0.032, 0.042)), '#fff3a0')]
model('sc-firefly', melt(body, voxel=0.006, tris=700, smooth=3, shine=0.35),
      hard(tube([(0.01, 0.02, 0.055), (0.025, 0.05, 0.075), (0.04, 0.06, 0.07)], 0.003, 6, 6), '#5b4a7e', 0.3), hard(tube([(-0.01, 0.02, 0.055), (-0.025, 0.05, 0.075), (-0.04, 0.06, 0.07)], 0.003, 6, 6), '#5b4a7e', 0.3),
      hard(at(ball(0.007, 8), 0.04, 0.06, 0.07), GOLD, 0.5), hard(at(ball(0.007, 8), -0.04, 0.06, 0.07), GOLD, 0.5),
      hard(at(ball(0.008, 8), 0.016, 0.012, 0.062), '#ffffff', 0.9), hard(at(ball(0.008, 8), -0.016, 0.012, 0.062), '#ffffff', 0.9), lit=True)
# One wing, from its root at 0 out along x.
model('sc-wing', hard(puff_shape([(0, 0), (0.03, 0.02), (0.07, 0.022), (0.09, 0.008), (0.08, -0.01), (0.04, -0.012)], 0.002, 0.0018, 40, 3), '#eef4ff', 0.6), lit=True)

# ---------- telescope: eyepiece at 0, the tube along -x, gold bands and a glass lens ----------
scope = lathe([[0.001, 0], [0.028, 0], [0.03, 0.02], [0.028, 0.1], [0.055, 0.11], [0.065, 0.13], [0.07, 0.7], [0.095, 0.71], [0.1, 0.86], [0.09, 0.87], [0.001, 0.87]], 40)
model('sc-telescope', hard(at(scope, rz=math.pi / 2), '#b48cff', 0.45, [(lambda x, y, z: ((np.abs(-x - 0.4) < 0.03) | (np.abs(-x - 0.72) < 0.015) | (-x < 0.11)) * 1.0, GOLD), (lambda x, y, z: (-x > 0.865) * 1.0, '#d8f0ff')]), lit=True)

# ---------- cake: two tiers with frosting that drips, piping round each edge, and strawberries on top ----------
drip = lambda x, y, z: ss(0.03, 0.0, np.abs(y - 0.2 + 0.05 * (1 + np.sin(np.arctan2(z, x) * 9)) ** 2 * 0.5 - 0.05) - 0.03) * (y < 0.22)
tier = lambda r, h: lathe([[0.001, 0], [r * 0.96, 0], [r, 0.02], [r, h - 0.02], [r * 0.96, h], [0.001, h]], 48)
model('sc-cake', hard(tier(0.38, 0.22), '#ffc1d6', 0.2, [(lambda x, y, z: ss(0.1, 0.19, y + 0.03 * np.sin(np.arctan2(z, x) * 9)), '#fff5fa')]),
      hard(at(tier(0.26, 0.17), 0, 0.22, 0), '#fff1f6', 0.2, [(lambda x, y, z: ss(0.31, 0.37, y + 0.025 * np.sin(np.arctan2(z, x) * 7)), '#ff9db5')]),
      *[hard(at(ball(0.036, 10), math.cos(a) * 0.38, 0.22, math.sin(a) * 0.38), WHITE if i % 2 else '#ff9db5', 0.4) for i, a in enumerate(np.arange(16) * TAU / 16)],
      *[hard(at(ball(0.03, 10), math.cos(a) * 0.26, 0.39, math.sin(a) * 0.26), WHITE, 0.4) for a in np.arange(12) * TAU / 12],
      *[hard(at(ball(1, 12), math.cos(a) * 0.19, 0.42, math.sin(a) * 0.19, s=(0.04, 0.05, 0.04)), '#ff5f6d', 0.5, [spots([[math.cos(a) * 0.19 + 0.02, 0.43, math.sin(a) * 0.19 + 0.03]], 0.008, '#fff2a8')]) for a in (np.arange(3) * TAU / 3 + 0.9)], lit=True)
model('sc-candle', hard(lathe([[0.001, 0], [0.018, 0], [0.018, 0.15], [0.001, 0.152]], 16), WHITE, 0.3, [(lambda x, y, z: ((y * 30 + np.arctan2(z, x) / TAU * 2) % 1 < 0.5) * 1.0, '#ff9db5')]), hard(tube([(0, 0.15, 0), (0, 0.175, 0)], 0.003, 6, 3), '#5a4a3a', 0.1), lit=True)

# ---------- a biscuit broken in two, each half round its own middle as idleScenes.ts has them, with chocolate chips ----------
CRACK = [(-0.11, 0.28), (-0.15, 0.15), (-0.09, 0.03), (-0.16, -0.1), (-0.11, -0.28)]
def half(big):
    top, low = math.atan2(CRACK[0][1], CRACK[0][0]), math.atan2(CRACK[4][1], CRACK[4][0])
    if big: edge = [(math.cos(a) * 0.3, math.sin(a) * 0.3) for a in np.linspace(top, low + (0 if low < top else -TAU), 17)]
    else: edge = [(math.cos(a) * 0.3, math.sin(a) * 0.3) for a in np.linspace(low, top + (TAU if top < low else 0), 17)]
    pts = edge + (CRACK[::-1] if big else CRACK)[1:-1]; mid = np.mean(pts, 0); pts = [(x - mid[0], y - mid[1]) for x, y in pts]
    chips = [(0.1, 0.08), (-0.02, -0.12), (0.12, -0.08), (-0.1, 0.1), (0.02, 0.15), (0.16, 0.05)] if big else [(0.0, 0.1), (-0.03, -0.1), (0.02, 0.0)]
    return hard(puff_shape(pts, 0.035, 0.03, 60, 4), '#e8b86a', 0.15, [(lambda x, y, z: ss(0.02, 0.035, np.abs(z)) * 0.4, '#f4cf8a')]), *[hard(at(ball(0.026, 8), x, y, 0.032, s=(1, 1, 0.6)), '#6b3f22', 0.4) for x, y in chips]
model('sc-biscuit-big', *half(True), lit=True)
model('sc-biscuit-small', *half(False), lit=True)

# ---------- an apple, with a dimple, a stem and a leaf; radius 0.12 ----------
apple = lathe([[0.001, 0.09], [0.03, 0.1], [0.07, 0.115], [0.11, 0.08], [0.122, 0.02], [0.11, -0.05], [0.07, -0.1], [0.03, -0.105], [0.001, -0.095]], 32, lambda a, k: 1 + 0.03 * math.cos(a * 5))
model('sc-apple', hard(apple, '#ff5f6d', 0.55, [(lambda x, y, z: ss(0.04, 0.12, z + x * 0.3) * ss(0.0, 0.08, y) * 0.5, '#ffd36b')]), hard(tube([(0, 0.08, 0), (0.008, 0.13, 0), (0.02, 0.15, 0)], 0.007, 6, 6), '#7a5230', 0.2),
      hard(at(puff_shape([(0, 0), (0.03, 0.018), (0.065, 0.012), (0.08, 0), (0.06, -0.012), (0.03, -0.014)], 0.004, 0.003, 30, 3), 0.015, 0.13, 0, rz=0.4, rx=-0.5), '#5fbf6e', 0.3), lit=True)

# ---------- a bush with flowers, big enough to hide a crouching Ip: 1.4 wide, 1.2 high, standing on 0 ----------
blobs = [(0, 0.55, 0, 0.6), (-0.5, 0.35, 0.05, 0.45), (0.5, 0.33, 0.05, 0.45), (-0.22, 0.22, 0.3, 0.38), (0.26, 0.24, 0.28, 0.38), (0.05, 0.85, -0.05, 0.38), (-0.35, 0.7, -0.1, 0.32), (0.38, 0.68, -0.08, 0.32)]
FLOWERS = [(-0.32, 0.8, 0.42), (0.22, 0.98, 0.3), (0.55, 0.6, 0.4), (-0.62, 0.52, 0.36), (0.05, 0.48, 0.64), (0.4, 0.32, 0.6), (-0.1, 1.0, 0.25), (-0.45, 0.25, 0.55), (0.7, 0.35, 0.3)]
green = lambda x, y, z: (0.5 + 0.5 * np.sin(x * 9 + y * 7) * np.sin(z * 8)) * 0.6
model('sc-bush', melt([(at(ball(r, 16), x, y, z), '#7fcf8c') for x, y, z, r in blobs], voxel=0.05, tris=2600, smooth=5, shine=0.08, paint=[(green, '#9ce3a6'), (lambda x, y, z: ss(0.3, -0.05, y) * 0.5, '#5aa56a')]),
      *[p for (x, y, z), c in zip(FLOWERS, ['#ffb3cf', '#fff0a8', '#ffb3cf', '#ffffff', '#ffb3cf', '#fff0a8', '#ffffff', '#ffb3cf', '#fff0a8']) for p in [hard(at(ball(1, 10), x + math.cos(a) * 0.045, y + math.sin(a) * 0.045, z, s=(0.04, 0.04, 0.02)), c, 0.3) for a in np.arange(5) * TAU / 5] + [hard(at(ball(0.025, 8), x, y, z + 0.015), GOLD, 0.3)]], reach=0.9)

# ---------- a paper plane: nose along +z, two wings that lift a little, and a keel underneath ----------
wing = lambda k: at(puff_shape([(0, -0.36), (k * 0.03, -0.1), (k * 0.24, 0.2), (k * 0.04, 0.14), (0, 0.14)], 0.006, 0.005, 40, 3), rx=-math.pi / 2, rz=k * 0.22)
model('sc-plane', hard(wing(1), '#ff9ecb', 0.1), hard(wing(-1), '#ff9ecb', 0.1),
      hard(at(puff_shape([(0.34, 0), (0.05, -0.02), (-0.14, -0.06), (-0.14, 0)], 0.005, 0.004, 30, 3), ry=-math.pi / 2), '#ffc4de', 0.1), lit=True)
