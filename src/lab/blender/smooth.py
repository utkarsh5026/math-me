"""The smooth look's own shapes: a puffy star, rounder mittens, and sweets with the way they fall (pour.bin). Run by build.py."""
def puffy():
    arms = [(at(tube([[0, 0.1, 0], [0, 0.45, 0], [0, 0.77, 0]], [0.36, 0.3, 0.17], 18, 12), rz=i * 2 * math.pi / 5), '#ffcb45') for i in range(5)]
    v = [(at(ball([0.5, 0.5, 0.42], 30)), '#ffcb45')]
    return melt([((p * [1, 1, 0.8], f), c) for (p, f), c in arms + v], 0.03, 2600, smooth=22, shine=0.55, paint=soft(0, '#ffe07a'))


soft = lambda c, hi: [(lambda x, y, z: ss(-0.3, 0.9, y) * 0.7, hi)]
model('star', puffy(), lit=True)
model('palm', melt([(ball([0.145, 0.155, 0.13], 28), WHITE), (at(ball([0.06, 0.085, 0.062], 18), -0.112, -0.03, 0.025, rz=0.85), WHITE)], 0.012, 1100, smooth=14, shine=0.1), lit=True)
model('cloud', melt([(at(ball([r, r * 0.92, r * 0.8], 26), x, y, z), WHITE) for x, y, z, r in ((-1.0, -0.12, 0, 0.42), (-0.45, 0.12, 0, 0.6), (0.2, 0.22, -0.05, 0.72), (0.8, -0.02, 0, 0.52), (1.25, -0.16, 0, 0.34), (0.1, -0.2, 0.1, 0.55))], 0.05, 2200, smooth=16, shine=0.03, paint=[(lambda x, y, z: ss(0.0, -0.55, y) * 0.6, '#ffe3ec')]), lit=True)
SWEETS = {
    'sweetBall': ball(0.15, 20),
    'sweetBean': tube([[-0.1, -0.02, 0], [0, 0.02, 0], [0.1, -0.02, 0]], [0.09, 0.105, 0.09], 16, 11),
    'sweetDrop': lathe(curve([[0, -0.13, 0], [0.12, -0.13, 0], [0.155, -0.08, 0], [0.115, 0.06, 0], [0.05, 0.13, 0], [0, 0.14, 0]], 14)[:, :2], 20),
}
for k, s in SWEETS.items(): model(k, hard(s, WHITE, 0.9), lit=True)

# ---------- how they fall ----------
N, SECS, RATE = 54, 5.0, 20
scene = bpy.context.scene; rng = np.random.default_rng(11)
bpy.ops.rigidbody.world_add()
up = lambda s: (np.stack([s[0][:, 0], -s[0][:, 2], s[0][:, 1]], 1), s[1])


def solid(shape, kind, how, where=(0, 0, 0), turn=(0, 0, 0)):
    ob = to_mesh('fall', *up(shape)); ob.location = (where[0], -where[2], where[1]); ob.rotation_euler = turn
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.rigidbody.object_add(); ob.select_set(False)
    b = ob.rigid_body; b.type, b.collision_shape, b.friction, b.restitution, b.use_margin, b.collision_margin = kind, how, 0.9, 0.36, True, 0.004
    if kind == 'ACTIVE': b.mass, b.linear_damping, b.angular_damping = 0.05, 0.06, 0.55
    return ob


solid(lathe([[0, 0], [2.36, 0], [2.4, -0.08], [2.4, -0.3], [0, -0.36]], 64), 'PASSIVE', 'CONVEX_HULL')
for x, z in ((0.95, 0), (-0.95, -0.05)):
    solid(ball([0.76, 0.72, 0.74], 24), 'PASSIVE', 'CONVEX_HULL', (x, 1.2, z - 0.05)); solid(lathe([[0, 0], [0.42, 0], [0.4, 0.2], [0.22, 0.6], [0, 0.6]], 24), 'PASSIVE', 'CONVEX_HULL', (x, 0, z))
kinds = [list(SWEETS)[i % 3] for i in range(N)]
fall = [solid(SWEETS[k], 'ACTIVE', 'CONVEX_HULL', (rng.uniform(-1.25, 1.25), 3.8 + i * 0.13, rng.uniform(-0.3, 0.9)), rng.uniform(0, 6, 3)) for i, k in enumerate(kinds)]
fps = 60; scene.render.fps = fps; scene.frame_end = int(SECS * fps); scene.rigidbody_world.point_cache.frame_end = scene.frame_end; scene.rigidbody_world.substeps_per_frame = 8
keys = []
for f in range(1, scene.frame_end + 1):
    scene.frame_set(f)
    if (f - 1) % (fps // RATE): continue
    dg = bpy.context.evaluated_depsgraph_get(); row = []
    for o in fall: m = o.evaluated_get(dg).matrix_world; p = m.to_translation(); q = m.to_quaternion(); row.append([p.x, p.z, -p.y, q.x, q.z, -q.y, q.w])
    keys.append(row)
K = np.array(keys)
for f in range(1, len(K)): K[f, :, 3:] *= np.where((K[f, :, 3:] * K[f - 1, :, 3:]).sum(1) < 0, -1, 1)[:, None]
K[..., 1] = np.maximum(K[..., 1], -6)
got = np.concatenate([np.round(np.clip(K[..., :3], -16, 16) * 2000), np.round(K[..., 3:] * 32000)], -1).astype('<i2')
open(os.path.join(HERE, 'pour.bin'), 'wb').write(struct.pack('<HHHH', len(K), N, RATE, 0) + got.tobytes())
print('pour', got.shape, 'left on the stage', int((K[-1, :, 1] > -0.2).sum()), 'still moving', round(float(np.abs(K[-1, :, :3] - K[-2, :, :3]).max(1)[K[-1, :, 1] > -.2].max()), 4))
