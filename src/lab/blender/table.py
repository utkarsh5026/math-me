"""Nim's table: a cloth with a wavy hem, plates, two bowls, a cake stand and macarons. Run by build.py."""
def hem_wave(a, k): return 1 + 0.03 * max(0, k - 5) / 3 * math.cos(a * 22)


top = [[0, 0], [0.9, 0], [1.8, 0], [2.45, 0], [2.62, 0], [2.86, -0.01], [2.97, -0.08], [3.03, -0.34], [3.1, -0.72], [3.06, -0.74], [2.9, -0.4], [2.8, -0.2]]
cloth = lathe(top, 132, hem_wave)
model('cloth', hard(cloth, '#fff3e4', 0.05, [(lambda x, y, z: (np.abs(np.hypot(x, z) - 2.535) < 0.1) * 1.0, '#ffb9d0'), (lambda x, y, z: ss(-0.5, -0.7, y) * (np.hypot(x, z) > 2.95), '#ffb9d0')]), lit=True)
model('plate', hard(lathe(curve([[0, 0.05, 0], [0.3, 0.05, 0], [0.37, 0.075, 0], [0.45, 0.12, 0], [0.465, 0.105, 0], [0.38, 0.035, 0], [0.26, 0, 0], [0, 0, 0]], 24)[:, :2], 40), WHITE, 0.5, [(lambda x, y, z: (np.abs(np.hypot(x, z) - 0.435) < 0.03) * (y > 0.05), '#ffd0e0')]), lit=True)
# The inside is part of a ball, radius 0.75 and 0.5 deep, which is what the physics (src/components/nimSweets.ts) thinks it is.
R, DEEP = 0.75, 0.5
inside = [[R * math.sin(a), R - R * math.cos(a)] for a in np.linspace(0, math.acos((R - DEEP) / R), 14)]
outside = [[(R + 0.05) * math.sin(a), R - (R + 0.05) * math.cos(a)] for a in np.linspace(math.acos((R - DEEP) / R) - 0.02, 0, 12)]
model('dish', hard(lathe([p for p in inside] + [[inside[-1][0] + 0.03, DEEP + 0.025]] + outside, 48), WHITE, 0.55), hard(tube([[math.cos(a) * 0.735, DEEP + 0.005, math.sin(a) * 0.735] for a in np.linspace(0, 2 * math.pi, 33)], 0.036, 9, 48), '#fff3f7', 0.5), lit=True)
model('pole', hard(lathe(curve([[0, 1, 0], [0.3, 0.99, 0], [0.1, 0.9, 0], [0.075, 0.5, 0], [0.12, 0.14, 0], [0.36, 0.04, 0], [0.4, 0, 0], [0, 0, 0]], 30)[:, :2], 30), WHITE, 0.5), lit=True)
# A macaron: two shells that take the heap's colour, with a ruffled foot, and cream that stays cream. Radius 0.3, height 0.24.
half = [[0, 0.12], [0.13, 0.117], [0.22, 0.1], [0.274, 0.068], [0.282, 0.05], [0.3, 0.044], [0.299, 0.026], [0.27, 0.02], [0, 0.02]]
ruffle = lambda a, k: 1 + 0.018 * math.cos(a * 15) * (k in (5, 6))
model('shell', hard(lathe(half, 30, ruffle), WHITE, 0.32), hard(at(lathe(half, 30, ruffle), rx=math.pi), WHITE, 0.32), lit=True)
model('cream', hard(lathe([[0, 0.03], [0.255, 0.03], [0.272, 0.0], [0.255, -0.03], [0, -0.03]], 24), WHITE, 0.2), lit=True)
