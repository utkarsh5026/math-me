/**
 * Picture logic's hand-drawn pictures. '.' is empty, any other letter is a
 * filled cell and picks its colour in the solve. picture.test.ts checks that
 * every one can be solved line by line with no guess, so a new drawing that
 * can't be is caught there (usually a loose pair of corners: nudge a cell).
 */

/** The colour each letter turns into once the picture is solved. */
export const INK = {
  r: 'coral', o: 'orange', y: 'sun', g: 'mint', l: 'lime', b: 'sky', v: 'violet', p: 'pink', h: 'lilac',
} as const
export type Ink = (typeof INK)[keyof typeof INK]

export interface Drawing { id: string; name: string; art: string }

export const EASY_ART: readonly Drawing[] = [
  { id: 'heart', name: 'a heart', art: `
.r.r.
rrrrr
rrrrr
.rrr.
..r..` },
  { id: 'house', name: 'a house', art: `
..r..
.rrr.
rrrrr
.y.y.
.yyy.` },
  { id: 'tree', name: 'a tree', art: `
..g..
.ggg.
ggggg
..o..
..o..` },
  { id: 'boat', name: 'a boat', art: `
..y..
..yy.
..yyy
..y..
ooooo` },
  { id: 'mug', name: 'a mug', art: `
bbbb.
bbbbb
bbb.b
bbbbb
bbb..` },
  { id: 'mushroom', name: 'a mushroom', art: `
.rrr.
rrrrr
rr.rr
..y..
.yyy.` },
  { id: 'key', name: 'a key', art: `
yyy..
y.y..
yyyyy
...yy
....y` },
  { id: 'fish', name: 'a fish', art: `
.bb.b
bbbbb
b.bbb
bbbbb
.bb.b` },
  { id: 'crown', name: 'a crown', art: `
y.y.y
y.y.y
yyyyy
yyyyy
rrrrr` },
  { id: 'arrow', name: 'an arrow', art: `
..v..
.vvv.
v.v.v
..v..
..v..` },
  { id: 'flower', name: 'a flower', art: `
.p.p.
ppypp
.ppp.
..g..
.gg..` },
  { id: 'plane', name: 'a plane', art: `
..h..
hhhhh
hhhhh
..h..
.hhh.` },
]

export const MEDIUM_ART: readonly Drawing[] = [
  { id: 'umbrella', name: 'an umbrella', art: `
....p.....
..pppypp..
.ppyppypp.
ppyppppypp
pp..pp..pp
....v.....
....v.....
....v.....
.v..v.....
.vvvv.....` },
  { id: 'cat', name: 'a cat', art: `
o......o..
oo....oo..
oooooooo..
o.oooo.o.y
oooppooo.y
.oo..oo..y
..oooo..yy
.ooyyooyy.
.ooyyooyy.
.oo.oo.oo.` },
  { id: 'duck', name: 'a duck', art: `
...yyy....
..yyyyy...
..y.yyy...
ooyyyyy...
..yyyy...y
...yyyyyyy
..yyyoooyy
..yyy..yyy
...yyyyyy.
....o..o..` },
  { id: 'toadstool', name: 'a toadstool', art: `
...rrrr...
..rrrrrr..
.rr..rrrr.
rrr..rrr.r
rrrrrrrrrr
rr.rrr..rr
...yyyy...
...y.yy...
...yyyy...
..yyyyyy..` },
  { id: 'apple', name: 'an apple', art: `
.....gg...
....ggg...
....o.....
.rrr.rrrr.
rrrrrrrrrr
rr.rrrrrrr
r.rrrrrrrr
rrrrrrrrrr
.rrrrrrrr.
..rrr.rrr.` },
  { id: 'cactus', name: 'a cactus', art: `
....gg....
....gg..g.
.g..gg..g.
.g..gg.gg.
.gg.ggggg.
.ggggg....
..gggg....
....gg....
..oooooo..
...oooo...` },
  { id: 'sailboat', name: 'a sailing boat', art: `
....h.....
...hh.....
...hhr....
..hhhrr...
..hhhrrr..
.hhhhrrrr.
.....o....
oooooooooo
.oooooooo.
..oooooo..` },
  { id: 'icecream', name: 'an ice cream', art: `
....r.....
...ppp....
..ppppp...
.ppppppp..
.pp.pppp..
.ppppppp..
.ooooooo..
..ooooo...
...ooo....
....o.....` },
  { id: 'robot', name: 'a robot', art: `
....r.....
....b.....
.bbbbbbbb.
.b..bb..b.
.bbbbbbbb.
.bb....bb.
.bbbbbbbb.
...vvvv...
.vvvvvvvv.
...v..v...` },
  { id: 'snail', name: 'a snail', art: `
..oooo....
.oooooo...
oo....oo.g
oo.oo.oo.g
oo.o..oogg
oo.ooooggg
.oo....gg.
..ooooggg.
.gggggggg.
gggggggg..` },
  { id: 'teapot', name: 'a teapot', art: `
.....v....
....vvv...
..vvvvvvv.
v.vvvvvvvv
vvvvvvvv.v
.vvvvvvv.v
..vvvvvvvv
..vvvvvv..
..vvvvvv..
...vvvv...` },
  { id: 'car', name: 'a car', art: `
..........
..rrrrr...
..rb.rb...
.rrb.rbr..
rrrrrrrrrr
rrrrrrrrry
rrrrrrrrrr
.vv....vv.
.vv....vv.
..........` },
  { id: 'butterfly', name: 'a butterfly', art: `
pp..v...pp
ppp.v..ppp
pyppvvpypp
pppppppppp
.pppvvppp.
...pvvp...
.pppvvppp.
ppyp..pypp
ppp....ppp
.p......p.` },
  { id: 'dino', name: 'a dinosaur', art: `
.....gggg.
.....g.ggg
.....ggggg
.....ggg..
g...gggg..
gg.ggggggg
gggggggg..
.ggggggg..
..ggg.gg..
..gg...gg.` },
  { id: 'whale', name: 'a whale', art: `
.....b.b..
......b...
..........
..bbbbb...
.bbbbbbb.b
bb.bbbbbbb
bbbbbbbb.b
bhhhbbbb..
.hhhhbb...
..........` },
  { id: 'cherries', name: 'cherries', art: `
......ggg.
.....gggg.
....g.gg..
...gg.g...
..g...g...
.rrr..g...
rrrrr.rrr.
r.rrrrrrrr
rrrr.r.rrr
.rr..rrrr.` },
]

export const HARD_ART: readonly Drawing[] = [
  { id: 'rocket', name: 'a rocket', art: `
.......r.......
......rrr......
.....rrrrr.....
.....vvvvv.....
....vvvvvvv....
....vv...vv....
....vv.b.vv....
....vv...vv....
....vvvvvvv....
...rvvvvvvvr...
..rrvvvvvvvrr..
.rrrvvvvvvvrrr.
.rr..yyyyy..rr.
......yyy......
.......y.......` },
  { id: 'bigwhale', name: 'a whale at sea', art: `
.........b.b...
..........b....
..........b....
....vvvvvvv....
..vvvvvvvvvvv..
.vvvvvvvvvvvvv.
.vvvvvvvvv.vvv.
vvvvvvvvvvvvvvv
vvvvvvvvvvvvvvv
.vvvvvvv..vvvv.
v.vvvvvvvvvvv..
vvv.hhhhhhhh...
.vv..hhhhhh....
...............
bb.bbb.bbb.bbb.` },
  { id: 'owl', name: 'an owl', art: `
.oo.........oo.
.ooo.......ooo.
.ooooooooooooo.
.oo...ooo...oo.
.o..y..o..y..o.
.o.yyy.o.yyy.o.
.oo.y.ryr.y.oo.
.ooo..rrr..ooo.
.oooooorooooo..
oooyyyyyyyyyooo
ooo.yyyyyyy.ooo
ooo.yyyyyyy.ooo
.oo..yyyyy..oo.
......y.y......
.....yy.yy.....` },
  { id: 'castle', name: 'a castle', art: `
.r.....r.....r.
.rr....rr....rr
.h.....h.....h.
h.h.h.h.h.h.h.h
hhhhhhhhhhhhhhh
hhhhhhhhhhhhhhh
hh.hhhhhhhhh.hh
hh.hhhhhhhhh.hh
hhhhhhooohhhhhh
hhhhhooooohhhhh
hhhhooooooohhhh
hhhhoo.o.oohhhh
hhhhooooooohhhh
hhhhoo.o.oohhhh
gggggggggggggg.` },
  { id: 'penguin', name: 'a penguin', art: `
.....vvvvv.....
....vvvvvvv....
...vv.vvv.vv...
...vvvoooovv...
...vvvvoovvv...
....vvvvvvv....
...vvhhhhhvv...
..vvhhhhhhhvv..
vvvvhhhhhhhvvvv
vv.vhhhhhhhv.vv
...vhhhhhhhv...
...vvhhhhhvv...
....vvvvvvv....
...ooo...ooo...
..oooo...oooo..` },
  { id: 'elephant', name: 'an elephant', art: `
...............
....hhhhhh.....
..hhhhhhhhhhhh.
.hhhhhhhhhpphhh
hhhhhhhhhhppphh
h.hhhhhhhhppphh
h.hhhhhhhhhphhh
h.hhhhhhhhhhh.h
..hhhhhhhhhhhhh
..hhhhhhhhh..hh
..hhh...hhh..hh
..hhh...hhh..hh
..hhh...hhh.hh.
..hhh...hhh.h..
..yyy...yyy....` },
  { id: 'balloon', name: 'a hot air balloon', art: `
.....rrrrr.....
...rryyyyyrr...
..rryyyyyyyrr..
.rrryyyyyyyrrr.
.rrryyyyyyyrrr.
.rrryyyyyyyrrr.
.rrryyyyyyyrrr.
..rryyyyyyyrr..
...rryyyyyrr...
....rryyyrr....
.....r...r.....
.....r...r.....
.....ooooo.....
.....ooooo.....
......ooo......` },
  { id: 'octopus', name: 'an octopus', art: `
.....ppppp.....
....ppppppp....
...ppppppppp...
...ppppppppp...
...p..ppp..p...
...p..ppp..p...
...ppppppppp...
....pp...pp....
.....ppppp.....
..ppppppppppp..
.pp.pp.p.pp.pp.
.p..p..p..p..p.
pp.pp..p..pp.pp
...p..pp...p...
..pp..p....pp..` },
  { id: 'train', name: 'a train', art: `
..........hh...
.........hhhh..
...........hh..
rrrrrr....vv...
rrrrrr....vv...
.r..r....vvvv..
.r..r.gg.gggg..
.rrrrgggggggggg
.rrrrgggggggggg
.rrrrgggggggggg
.rrrrgggggggggg
rrrrrrrrrrrrrrr
.vvv..vv..vv..v
v.v.vv.vvv.vvv.
.vvv..vv..vv...` },
  { id: 'guitar', name: 'a guitar', art: `
............vvv
...........vvv.
...........vv..
..........oo...
.........oo....
...yyy..oo.....
..yyyyyoo......
..yyyyooy......
.yyyy.oyyy.....
yyyy...yyy.....
yyyyy.yyyy.....
yyyyyyyyy......
yyrryyyyy......
.yyrryyy.......
..yyyyy........` },
  { id: 'bee', name: 'a bee', art: `
....bbb..bbb...
...bbbbbbbbbb..
...bbbbbbbbbb..
....bbbbbbbb...
.....bbbbbb....
...yyvvyyvvyy..
v.yyyvvyyvvyyy.
.vyyyvvyyvvy.yy
.vyyyvvyyvvyyyy
v.yyyvvyyvvyyy.
...yyvvyyvvyy..
....yvvyyvvy...
....v..v..v....
...v..v..v.....
...............` },
  { id: 'giftbox', name: 'a present', art: `
...yyy...yyy...
..yy.yy.yy.yy..
..y...yyy...y..
..yy..yyy..yy..
...yyyyyyyyy...
ppppppyyypppppp
ppppppyyypppppp
ppppppyyypppppp
.pppppyyyppppp.
.p.pppyyyppp.p.
.pppppyyyppppp.
.pppppyyyppppp.
.p.pppyyyppp.p.
.pppppyyyppppp.
.pppppyyyppppp.` },
]
