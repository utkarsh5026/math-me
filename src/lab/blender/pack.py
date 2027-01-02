"""
Packs the models the app itself uses: Pi and Ip into src/components/buddies/buddies.bin, Nim's table into src/components/nimTable.bin, Make 24's dough into src/components/targetDough.bin,
Pancakes' picnic into src/components/pancakePicnic.bin, Curtain's theatre into src/components/curtainTheatre.bin, Past Me's garden into src/components/pastMeGarden.bin, the Dollar Game's pop-up book into src/components/dollarBook.bin, Wrap's oasis into src/components/wrapBurrows.bin, Mines' garden into src/components/minesGarden.bin, and Beat Tables' pier with its band into src/components/beatPier.bin.

    python src/lab/blender/pack.py        (needs numpy, not Blender)

build.py writes everything the lab has into cast.bin and pi.bin, 16 bytes a
corner. This picks the ones in SHIP, rounds each corner to 12 bits a side
(finer than a phone can show), writes every number as its step from the one
before, high bytes apart from low ones, and gzips the lot. pack.ts undoes it.
buddies.test.ts fails if a show draws a model that isn't in here.
"""
import gzip, json, os, struct
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SHIP = json.load(open(os.path.join(HERE, 'ship.json')))


def read(part):
    b = open(os.path.join(HERE, part + '.bin'), 'rb').read(); size = struct.unpack_from('<I', b)[0]; at = 4 + size; out = {}
    for m in json.loads(b[4:4 + size]):
        v = np.frombuffer(b, dtype=[('p', '<i2', 3), ('s', '<i2'), ('n', 'i1', 4), ('c', 'u1', 4)], count=m['verts'], offset=at); at += m['verts'] * 16
        i = np.frombuffer(b, '<u2', m['tris'] * 3, at); at += (m['tris'] * 6 + 3) // 4 * 4
        out[m['name']] = (m, v, i)
    return out


def steps(a):
    """Each number as its zigzagged step from the last one, in 16 bits: all the low bytes, then all the high ones."""
    a = a.astype(np.int32); d = np.diff(a, prepend=0); z = ((d << 1) ^ (d >> 31)) & 0xffff
    return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()


def small(a):
    d = np.diff(a.astype(np.int32), prepend=0) & 255
    return d.astype(np.uint8).tobytes()


def pack(names, have, to):
    head, body = [], b''
    for name in names:
        m, v, i = have[name]; head.append(m)
        p = np.round(v['p'] / 16)
        body += b''.join(steps(p[:, k]) for k in range(3)) + small(np.round(v['s'] / 128)) + b''.join(small(v['n'][:, k]) for k in range(3)) + b''.join(small(v['c'][:, k]) for k in range(4)) + steps(i)
    h = json.dumps(head, separators=(',', ':')).encode()
    raw = struct.pack('<I', len(h)) + h + body
    out = gzip.compress(raw, 9, mtime=0)
    open(os.path.join(HERE, '../../components', to), 'wb').write(out)
    print(to, len(names), 'models,', sum(m['tris'] for m in head), 'triangles,', len(raw) // 1024, 'KB,', len(out) // 1024, 'KB packed')


pack(SHIP, {**read('cast'), **read('pi')}, 'buddies/buddies.bin')
table = read('table')
pack(list(table), table, 'nimTable.bin')
slide = read('slide')
pack(list(slide), slide, 'slideTray.bin')
dough = read('dough')
pack(list(dough), dough, 'targetDough.bin')
# Too big to keep, so build.py cakes, build.py curtain, build.py pastme, build.py village or build.py mines, comes first.
if os.path.exists(os.path.join(HERE, 'cakes.bin')): cakes = read('cakes'); pack(list(cakes), cakes, 'pancakePicnic.bin')
if os.path.exists(os.path.join(HERE, 'curtain.bin')):
    # Curtain's script makes a paper shadow play too, which the app doesn't use.
    curtain = {k: v for k, v in read('curtain').items() if not k.startswith(('paper', 'hill', 'cHole')) and k not in ('cFlap', 'cRim', 'chick')}; pack(list(curtain), curtain, 'curtainTheatre.bin')
if os.path.exists(os.path.join(HERE, 'pastme.bin')):
    # Past Me's script makes the top of a giant clock too, which the app doesn't use.
    past = {k: v for k, v in read('pastme').items() if not k.startswith(('cog', 'shutter', 'button', 'dial')) and k not in ('enamel', 'axle', 'cuckoo', 'hand', 'bigGear', 'windKey')}; pack(list(past), past, 'pastMeGarden.bin')
if os.path.exists(os.path.join(HERE, 'mines.bin')):
    # Mines' script makes a honeycomb mine too, which the app doesn't use.
    mines = {k: v for k, v in read('mines').items() if not k.startswith(('mComb', 'mRock', 'mCave', 'mGround', 'mPost', 'mLintel', 'mPeg', 'mCart', 'mWheel', 'mRail', 'mLamp', 'mGlass')) and k != 'hardhat'}; pack(list(mines), mines, 'minesGarden.bin')
if os.path.exists(os.path.join(HERE, 'village.bin')):
    # The Dollar Game's script makes a clay village in a canyon too, which the app doesn't use.
    village = {k: v for k, v in read('village').items() if not k.startswith(('clay', 'canyon', 'saguaro', 'barrel', 'blossom', 'mesa', 'rock', 'plot', 'road', 'tuft', 'pot', 'pane', 'doorway', 'door', 'chimney', 'bulb'))}; pack(list(village), village, 'dollarBook.bin')
if os.path.exists(os.path.join(HERE, 'rolls.bin')):
    # Roll's script makes a lamp house too, which the app doesn't use.
    rolls = {k: v for k, v in read('rolls').items() if k[0] != 'b' and k != 'rdSpot'}; pack(list(rolls), rolls, 'rollBasket.bin')
if os.path.exists(os.path.join(HERE, 'beat.bin')):
    # The band are Kitchen's animals, and the numbers are Make 24's. Every game's models share one list of names, so three that were taken get new ones.
    cast, beat = read('cast'), read('beat'); anew = {'shell': 'bandShell', 'pool': 'glassPool', 'bulb': 'pierBulb'}
    pier = {anew.get(k, k): ({**m, 'name': anew.get(k, k)}, v, i) for k, (m, v, i) in beat.items()}
    pier |= {k: cast[k] for k in ['bearBody', 'catBody', 'frogBody', 'bunBody', 'bearHead', 'catHead', 'frogHead', 'bunHead', 'bunEar', 'bunFlop', 'paw']} | {f'n{d}': dough[f'n{d}'] for d in range(10)}
    pack(list(pier), pier, 'beatPier.bin')
if os.path.exists(os.path.join(HERE, 'wrap.bin')):
    # Wrap's script makes a jelly works too, which the app doesn't use.
    wrap = {k: v for k, v in read('wrap').items() if k not in ('wJelly', 'wRoller', 'wTread', 'wRing', 'wFloor', 'wSweets0', 'wSweets1', 'wJar', 'wCork', 'wPot', 'wPaddle', 'wPipe')}; pack(list(wrap), wrap, 'wrapBurrows.bin')
if os.path.exists(os.path.join(HERE, 'keys.bin')):
    # Keys' two lab looks, each with the keys they share.
    keys = read('keys')
    for other, to in (('m', 'keysDeep.bin'), ('s', 'keysWall.bin')): pack([n for n in keys if n[1] != other], keys, '../lab/blender/' + to)
