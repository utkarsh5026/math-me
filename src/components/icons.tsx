import type { SVGProps } from 'react'

const P: Record<string, string> = {
  flame: 'M12 2c1.5 4.5 7 6 7 12a7 7 0 0 1-14 0c0-4 3-5.5 3-9 2.5 1.5 4 3.5 4 6',
  gem: 'M6 3h12l4 6-10 12L2 9zM2 9h20M12 21L8 9l4-6 4 6z',
  /** Hex: one hexagon with a line running through it, top to bottom. */
  hex: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9zM12 7.5v9',
  /** Bridges: three islands, two bridges across and one down. */
  bridges: 'M5 3a3 3 0 1 0 0 6 3 3 0 1 0 0-6zM19 3a3 3 0 1 0 0 6 3 3 0 1 0 0-6zM5 16a3 3 0 1 0 0 6 3 3 0 1 0 0-6zM8 4.8h8M8 7.2h8M5 9v7',
  /** Cut: a pair of scissors. */
  scissors: 'M6 3a3 3 0 1 0 0 6 3 3 0 1 0 0-6zM6 15a3 3 0 1 0 0 6 3 3 0 1 0 0-6zM8.2 7.8L20 19M8.2 16.2L20 5M13.5 12l1.5 1.5',
  heart: 'M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  star: 'M12 2l3 6.5 7 .8-5.2 4.8 1.4 7-6.2-3.6-6.2 3.6 1.4-7L2 9.3l7-.8z',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2z',
  brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1',
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  book: 'M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a3 3 0 0 0-3 3',
  calendar: 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5',
  spark: 'M12 2v6M12 16v6M2 12h6M16 12h6M5 5l3.5 3.5M15.5 15.5L19 19M19 5l-3.5 3.5M8.5 15.5L5 19',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16zM12 8v4l3 2M9 2h6',
  plus: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 12h8M12 8v8',
  swap: 'M3 12h7M14 12h7M10 8l-4 4 4 4M14 8l4 4-4 4',
  tiles: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 17.5h6M17 14.5l3 3-3 3',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  refresh: 'M4 12a8 8 0 1 0 3-6.2M4 4v4h4',
  infinity: 'M6 12c0-3 2-5 4-5s3 2 4 5 2 5 4 5 4-2 4-5-2-5-4-5-3 2-4 5-2 5-4 5-4-2-4-5',
  home: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  x: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  /** Find a game: a magnifier. */
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13zM15.5 15.5L20 20',
  volume: 'M4 9h4l5-4v14l-5-4H4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6',
  lock: 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3',
  snow: 'M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 3 3-3M9 20l3-3 3 3',
  skip: 'M5 5l8 7-8 7zM15 5v14',
  del: 'M21 5H9l-6 7 6 7h12zM17 9l-6 6M11 9l6 6',
  check: 'M5 12l5 5 9-11',
  lightbulb: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z',
  timer: 'M12 6a7 7 0 1 0 0 14 7 7 0 1 0 0-14zM12 9v4M10 2h4',
  /** Beat Tables: three xylophone bars getting shorter, and a mallet. */
  xylo: 'M3 6h4v12H3zM9 7.5h4v9H9zM15 9h4v6h-4zM14 21l7-7M21 14a1.5 1.5 0 1 1 0 .01',
  jug: 'M7 3h8l-1 3h2a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3h-1v5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V8zM15 9h1a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-1',
  faucet: 'M4 8h10a4 4 0 0 1 4 4v2M18 18v.1M18 21v.1M8 8V5h4v3',
  sink: 'M3 11h18l-2 6a3 3 0 0 1-3 2H8a3 3 0 0 1-3-2zM12 11V6a2 2 0 0 1 4 0',
  scale: 'M12 3v17M7 20h10M5 6l7-1.5L19 6M5 6l-3 7a3 3 0 0 0 6 0zM19 6l-3 7a3 3 0 0 0 6 0z',
  prism: 'M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5zM12 2.5v19M3.8 7.25l16.4 9.5M20.2 7.25l-16.4 9.5',
  die: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01',
  pancakes: 'M4 17h16M6 13.5h12a2 2 0 0 1 0 4H6a2 2 0 0 1 0-4zM8 10h8a2 2 0 0 1 0 3.5H8A2 2 0 0 1 8 10zM10 7h4M12 4v3',
  robot: 'M7 8h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3zM12 8V4.5M12 3.5h.01M9 13h.01M15 13h.01M9.5 16.5h5',
  coins: 'M12 3a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM12 6v4M10.6 7.2h2.2a.9.9 0 0 1 0 1.6h-1.6M4.5 13.5a5 5 0 0 0 7.5 6.8M19.5 13.5a5 5 0 0 1-7.5 6.8',
  owl: 'M6 4l2.5 3h7L18 4v9a6 6 0 0 1-12 0zM9.5 11a1.5 1.5 0 1 0 0 .01M14.5 11a1.5 1.5 0 1 0 0 .01M11 14l1 1.5 1-1.5M9 21h6',
  wrap: 'M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2M1 12h7M16 12h7M20 9l3 3-3 3M5 9l3 3-3 3',
  trace: 'M5 19l7-7h7V5M5 5h.01M12 5h.01M5 12h.01M12 19h.01M19 19h.01',
  liars: 'M4 4h16v11H10l-4 4v-4H4zM10 8.5a2 2 0 1 1 3 1.7c-.6.4-1 .8-1 1.4M12 13.2v.1',
  curtain: 'M3 3h18M5 3v18M19 3v18M5 3c1 5 3 9 5 10.5M19 3c-1 5-3 9-5 10.5M3 21h18',
  /** Chime: a bell with its clapper. */
  bell: 'M12 3a5 5 0 0 0-5 5c0 4-1.5 6-2.5 7.5h15C18.5 14 17 12 17 8a5 5 0 0 0-5-5zM10 19a2 2 0 0 0 4 0M12 1.5V3',
  pads: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6zM16.5 6.5h1M6.5 16.5h1',
  /** Untangle: four dots joined as a bow tie, its two lines crossing. */
  /** Dominoes: one domino standing up, a line across the middle and a pip in each half. */
  domino: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM6 12h12M12 7.5h.01M12 16.5h.01',
  untangle: 'M5 5a2 2 0 1 0 0 .1M19 5a2 2 0 1 0 0 .1M19 19a2 2 0 1 0 0 .1M5 19a2 2 0 1 0 0 .1M7 5h10M7 19h10M6.5 6.5l11 11M17.5 6.5l-11 11',
  /** Keys: a key, its round bow and two teeth. */
  /** Rule: an arched club door, ajar, with its knob. */
  door: 'M5 21V10a7 7 0 0 1 14 0v11M3 21h18M9 21V11l6-2v12M12.5 15v1',
  /** Compass: a round dial with its needle pointing up and to the right. */
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM15.5 8.5l-2 5-5 2 2-5z',
  /** Groups: two bins, a letter tile dropping into one. */
  groups: 'M3 12h8l-1 8H4zM13 12h8l-1 8h-6zM15 3h4v4h-4zM17 9v1.5',
  keys: 'M7.5 8.5a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM11.5 12.5H21M17.5 12.5v3M20.5 12.5v2.5M6.5 12.5h.01',
  /** Fold: a cube seen corner-on, its front, top and right faces. */
  fold: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  /** Traffic: a car from the side, its body, roof and two wheels. */
  car: 'M3 16v-4l2-1 2.5-4h8l3 4 2.5.8V16zM7.5 11h11M12 7v4M5 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  ladder: 'M7 3v18M17 3v18M7 7.5h10M7 12h10M7 16.5h10',
  /** Pi cheats: a jar with a lid, two words inside. */
  onelie: 'M4 4h16v11H10l-4 4v-4H4zM10 7.8l2-1.3v6M10 12.5h4',
  jar: 'M8 3h8M9 3v3M15 3v3M7 6h10v2a1 1 0 0 1-1 1v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9a1 1 0 0 1-1-1zM10 13h4M10 16.5h4',
  crossword: 'M3 9h18v6H3zM9 3h6v6H9zM9 15h6v6H9zM9 9v6M15 9v6',
  flower: 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5zM12 9.5a3 3 0 1 1 0-6 3 3 0 1 1 0 6zM12 14.5a3 3 0 1 0 0 6 3 3 0 1 0 0-6zM9.6 10.6a3 3 0 1 1-5.2-3 3 3 0 1 1 5.2 3zM14.4 13.4a3 3 0 1 0 5.2 3 3 3 0 1 0-5.2-3zM14.4 10.6a3 3 0 1 1 5.2-3 3 3 0 1 1-5.2 3zM9.6 13.4a3 3 0 1 0-5.2 3 3 3 0 1 0 5.2-3z',
  mine: 'M11 7a7 7 0 1 0 0 14 7 7 0 1 0 0-14zM14.5 8l2-2.5M17 4.5c1-1.5 2.5-1.5 3.5-.5M8 12.5a2.5 2.5 0 0 1 2.5-2.5',
  /** Loop: one closed rope round a dot grid. */
  loop: 'M7 7h10v6h-4v5H7zM4 4h.01M12 4h.01M20 4h.01M4 12h.01M20 20h.01M4 20h.01',
  bubble: 'M11 3a8 8 0 1 0 0 16a8 8 0 1 0 0-16M7 9.5a4 4 0 0 1 3-3.2M19 17.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5',
  trail: 'M5 5a2 2 0 1 0 0 .1M12 12a2 2 0 1 0 0 .1M19 5a2 2 0 1 0 0 .1M19 19a2 2 0 1 0 0 .1M6.5 6.5l4 4M13.5 10.5l4-4M13.5 13.5l4 4',
  /** Gate Runner: an arch with an inner arch, on a ground line. */
  gate: 'M5 21V10a7 7 0 0 1 14 0v11M9 21v-9a3 3 0 0 1 6 0v9M3 21h18',
  /** Gears: a cog, a ring with a hole and eight teeth. */
  gear: 'M12 6a6 6 0 1 0 0 12 6 6 0 1 0 0-12zM12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4zM12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M19.1 4.9l-2.8 2.8M7.7 16.3l-2.8 2.8',
  wordsquare: 'M4 4h16v16H4zM9.33 4v16M14.67 4v16M4 9.33h16M4 14.67h16',
  /** Deck Run: a card with a plus on it, a second card peeking out behind. */
  cards: 'M4.5 16.5L3 8.2a2 2 0 0 1 1.6-2.3L7 5.5M9 4h9a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM10.5 12h6M13.5 9v6',
  /** Cipher: two letter tiles, one turned over, with a swap arrow between them. */
  /** Chaser: a corner of a maze with you inside and Pi's two hop marks outside. */
  /** Alibi: a clock face with two visit bars under it. */
  alibi: 'M12 3a6 6 0 1 0 0 12a6 6 0 1 0 0-12zM12 6v3l2 1.5M3 19h9M10 22h11',
  chaser: 'M3 3h18v18H3zM10 3v8h6M8 16a2 2 0 1 0 0 .01M16 15.5h.01M19 15.5h.01',
  /** Achoo: a head mid-sneeze, with three lines of puff. */
  sneeze: 'M12.5 5.5a7 7 0 1 0 0 13M6 10l3 1.5L6 13M12.5 9.5l2.5 2.5-2.5 2.5M17 8l4-2M18 12h4M17 16l4 2',
  /** Kitchen: a frying pan with steam over it. */
  pan: 'M3 12h12v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM15 13l6-1.5M6 8V5M9 7V4M12 8V5',
  /** Borders: a square cut into three areas by a crooked line. */
  borders: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM12 4v6h-4v5H4M12 10h3v4h5',
  /** Past Me: a strip of film with its holes. */
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M8 12h8M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4',
  /** Cryptic: a word tile with a magnifier over its corner. */
  cryptic: 'M3 4h13v8H3zM6 8h7M17 13a3 3 0 1 0 0 6 3 3 0 1 0 0-6zM19.2 18.2L22 21',
  cipher: 'M3 4h7v7H3zM14 13h7v7h-7zM5.5 9l1-3 1 3M6 8h1M17.5 15v3M16.5 18h2M14 6.5h4.5l-2-2M10 17.5H5.5l2 2',
}
export type IconName = keyof typeof P

export function Icon({ name, size = 22, weight = 2.4, ...rest }: { name: IconName; size?: number; weight?: number } & Omit<SVGProps<SVGSVGElement>, "stroke">) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={P[name]} />
    </svg>
  )
}
