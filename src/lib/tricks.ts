import { int, pick, type Rng } from './rng'
import type { Problem } from './problems'

/**
 * Mental-math techniques. Each one is explained from first principles: what
 * property of numbers makes it work. Knowing *why* lets you rebuild a trick you
 * have half-forgotten, and spot when it applies to a problem you have never seen.
 */
export interface Trick {
  id: string
  title: string
  tagline: string
  level: 'Starter' | 'Core' | 'Advanced'
  /** Paragraphs explaining why the technique works. */
  why: string[]
  /** The algebra in one line. */
  identity: string
  /** A worked example: the problem, then the steps. */
  example: { problem: string; steps: string[] }
  gen: (rng: Rng) => Problem
}

const t = (text: string, answer: number): Problem => ({ text, answer, op: 'trick' })

export const TRICKS: Trick[] = [
  {
    id: 'times-11',
    title: 'Multiply by 11',
    tagline: 'Split the digits, put their sum in the middle.',
    level: 'Starter',
    identity: '11 × n = 10n + n',
    why: [
      'Eleven is ten plus one, so multiplying by 11 means adding a number to ten times itself. Ten times a number is the same digits shifted one place left.',
      'Write a two-digit number as "ab" (that is, 10a + b). Then 10 × ab = a·100 + b·10, and adding ab back gives a·100 + (a + b)·10 + b. The hundreds digit is a, the ones digit is b, and the tens digit is a + b.',
      'If a + b is 10 or more, the extra ten spills into the hundreds place, exactly like a carry in column addition. That is all the "trick" is: column addition you can see in one glance.',
    ],
    example: { problem: '57 × 11', steps: ['Outer digits: 5 _ 7', 'Middle: 5 + 7 = 12 → write 2, carry 1', 'Hundreds: 5 + 1 = 6', 'Answer: 627'] },
    gen: rng => { const n = int(rng, 12, 99); return t(`${n} × 11`, n * 11) },
  },
  {
    id: 'square-5',
    title: 'Square numbers ending in 5',
    tagline: 'Front part × one more, then stick 25 on the end.',
    level: 'Starter',
    identity: '(10a + 5)² = 100·a(a + 1) + 25',
    why: [
      'A number ending in 5 is 10a + 5, where a is everything before the 5 (for 85, a = 8).',
      'Expand the square: (10a + 5)² = 100a² + 2·10a·5 + 25 = 100a² + 100a + 25 = 100·a(a + 1) + 25.',
      'So the last two digits are always 25, and everything in front is a × (a + 1). The middle term 2·10a·5 = 100a is what lets a² become a(a + 1): it is exactly one extra "a" hundreds.',
    ],
    example: { problem: '85²', steps: ['a = 8, so a(a + 1) = 8 × 9 = 72', 'Append 25', 'Answer: 7225'] },
    gen: rng => { const a = int(rng, 1, 19); const n = 10 * a + 5; return t(`${n}²`, n * n) },
  },
  {
    id: 'near-100',
    title: 'Multiply numbers near 100',
    tagline: 'Work with how far each is from 100.',
    level: 'Core',
    identity: '(100 − x)(100 − y) = 100·(100 − x − y) + xy',
    why: [
      'Numbers like 97 and 94 are awkward, but their distances from 100 (3 and 6) are tiny. Rewrite each as 100 minus its gap.',
      'Expanding (100 − x)(100 − y) gives 10000 − 100x − 100y + xy = 100·(100 − x − y) + xy.',
      'And 100 − x − y is the same as "one number minus the other\'s gap" (97 − 6 = 91). So: cross-subtract to get the front part, multiply the gaps to get the last two digits. If xy has three digits, its hundreds carry into the front.',
      'The same idea works above 100 with plus signs: (100 + x)(100 + y) = 100·(100 + x + y) + xy.',
    ],
    example: { problem: '97 × 94', steps: ['Gaps from 100: 3 and 6', 'Cross-subtract: 97 − 6 = 91', 'Multiply gaps: 3 × 6 = 18', 'Answer: 9118'] },
    gen: rng => {
      const above = rng() < 0.3
      const x = int(rng, 1, 12), y = int(rng, 1, 12)
      const a = above ? 100 + x : 100 - x, b = above ? 100 + y : 100 - y
      return t(`${a} × ${b}`, a * b)
    },
  },
  {
    id: 'diff-squares',
    title: 'Difference of squares',
    tagline: 'Two numbers equally spaced around an easy middle.',
    level: 'Core',
    identity: '(m − d)(m + d) = m² − d²',
    why: [
      'If two numbers sit the same distance d on either side of a round number m, write them as m − d and m + d.',
      'Multiply out: (m − d)(m + d) = m² + md − md − d² = m² − d². The cross terms cancel because one is +md and the other −md.',
      'So 47 × 53 is 50² − 3² = 2500 − 9 = 2491. You traded a 2-digit × 2-digit product for one easy square and one tiny square.',
    ],
    example: { problem: '47 × 53', steps: ['Middle m = 50, distance d = 3', 'm² = 2500, d² = 9', 'Answer: 2500 − 9 = 2491'] },
    gen: rng => {
      const m = pick(rng, [20, 30, 40, 50, 60, 70, 80, 90, 100])
      const d = int(rng, 1, 9)
      return t(`${m - d} × ${m + d}`, m * m - d * d)
    },
  },
  {
    id: 'times-5-25',
    title: 'Multiply by 5, 25 and 50',
    tagline: 'They are just 10, 100 and 100 in disguise.',
    level: 'Starter',
    identity: '5 = 10 ÷ 2,  25 = 100 ÷ 4,  50 = 100 ÷ 2',
    why: [
      'Multiplying by 10 or 100 is free (append zeros). Five is half of ten, so n × 5 = (n × 10) ÷ 2. Twenty-five is a quarter of a hundred, so n × 25 = (n × 100) ÷ 4.',
      'This works because multiplication can be regrouped freely (associativity): n × 25 = n × (100 ÷ 4) = (n × 100) ÷ 4.',
      'Halving or quartering is often easier to do first: 48 × 25 = (48 ÷ 4) × 100 = 1200.',
    ],
    example: { problem: '68 × 25', steps: ['25 = 100 ÷ 4', '68 ÷ 4 = 17', 'Answer: 17 × 100 = 1700'] },
    gen: rng => {
      const m = pick(rng, [5, 25, 50])
      const n = m === 25 ? 4 * int(rng, 3, 60) + pick(rng, [0, 0, 1, 2]) : int(rng, 12, 400)
      return t(`${n} × ${m}`, n * m)
    },
  },
  {
    id: 'complements',
    title: 'Subtract from 100, 1000…',
    tagline: 'All from 9, the last from 10.',
    level: 'Starter',
    identity: '1000 − n = (999 − n) + 1',
    why: [
      'Subtracting from 1000 forces a chain of borrows, which is where mistakes happen. But 999 − n never borrows: each digit of 999 is 9, the largest digit, so each column is just 9 minus a digit.',
      'Since 1000 = 999 + 1, compute 999 − n digit by digit and add 1. Adding 1 to the last digit is the same as taking it "from 10" instead of from 9.',
      'This is why making change is easy once you see it: 1000 − 368 → 9−3, 9−6, 10−8 → 632.',
    ],
    example: { problem: '1000 − 368', steps: ['9 − 3 = 6', '9 − 6 = 3', '10 − 8 = 2', 'Answer: 632'] },
    gen: rng => {
      const base = pick(rng, [100, 1000, 1000, 10000])
      const n = int(rng, Math.floor(base / 10) + 1, base - 1)
      return t(`${base} − ${n}`, base - n)
    },
  },
  {
    id: 'double-halve',
    title: 'Double and halve',
    tagline: 'Halve one factor, double the other, until it is easy.',
    level: 'Core',
    identity: 'a × b = (a ÷ 2) × (2b)',
    why: [
      'A product does not change if you multiply one factor by 2 and divide the other by 2, because you multiplied the whole thing by 2 ÷ 2 = 1.',
      'Use this to steer a hard product toward an easy one: 16 × 35 → 8 × 70 = 560. You turned an odd-looking 35 into a round 70.',
      'Look for a factor ending in 5 (doubling makes a 0) and an even partner (halving keeps it whole). You can repeat it: 24 × 15 → 12 × 30 = 360.',
    ],
    example: { problem: '18 × 45', steps: ['Halve 18 → 9, double 45 → 90', '9 × 90 = 810', 'Answer: 810'] },
    gen: rng => {
      const a = 2 * int(rng, 4, 24)
      const b = pick(rng, [15, 25, 35, 45, 55, 65, 75, 85, 95, 125])
      return t(`${a} × ${b}`, a * b)
    },
  },
  {
    id: 'percent-swap',
    title: 'Percent swap',
    tagline: 'x% of y is the same as y% of x.',
    level: 'Starter',
    identity: 'x% of y = (x·y) ÷ 100 = y% of x',
    why: [
      '"Percent" means "per hundred", so x% of y is x × y ÷ 100. Multiplication does not care about order, so x × y ÷ 100 is also y% of x.',
      'Pick whichever reading is easier. 8% of 50 is awkward; 50% of 8 is obviously 4.',
      'Also useful: 1% is ÷100, 10% is ÷10, 5% is half of 10%, and 15% is 10% plus half of that.',
    ],
    example: { problem: '16% of 25', steps: ['Swap: 25% of 16', '25% is a quarter', 'Answer: 16 ÷ 4 = 4'] },
    gen: rng => {
      const easy = pick(rng, [10, 20, 25, 50])
      const x = easy === 25 ? 4 * int(rng, 1, 25) : easy === 20 ? 5 * int(rng, 1, 19) : easy === 50 ? 2 * int(rng, 1, 45) : 10 * int(rng, 1, 9)
      return t(`${x}% of ${easy}`, (x * easy) / 100)
    },
  },
  {
    id: 'times-9',
    title: 'Multiply by 9, 99, 999',
    tagline: 'Multiply by the round number, then subtract once.',
    level: 'Starter',
    identity: 'n × 99 = n × 100 − n',
    why: [
      'Nine is ten minus one, so n × 9 = n × 10 − n. The same goes for 99 = 100 − 1 and 999 = 1000 − 1.',
      'This is the distributive law: n × (100 − 1) = n × 100 − n × 1. You swap one hard multiplication for an easy one plus a subtraction.',
      'The general pattern is "round, then correct". It works for 19, 49, 98 and so on: 23 × 49 = 23 × 50 − 23 = 1150 − 23 = 1127.',
    ],
    example: { problem: '47 × 99', steps: ['47 × 100 = 4700', 'Subtract 47', 'Answer: 4653'] },
    gen: rng => {
      const m = pick(rng, [9, 19, 49, 99, 99, 999])
      const n = int(rng, 12, m === 999 ? 99 : 199)
      return t(`${n} × ${m}`, n * m)
    },
  },
  {
    id: 'compensation',
    title: 'Round and compensate',
    tagline: 'Add or subtract a round number, then fix the difference.',
    level: 'Core',
    identity: 'a + b = a + (b + k) − k',
    why: [
      'Adding 397 is hard; adding 400 is easy. Since 397 = 400 − 3, adding 397 is adding 400 and then taking 3 away.',
      'Subtraction works the same way in reverse: 812 − 298 = 812 − 300 + 2 = 514. Subtracting too much (300) means you must give back the 2 you over-subtracted.',
      'Your working memory holds only a few items at once. Rounding keeps the number of digits you are juggling small, which is why it feels so much easier.',
    ],
    example: { problem: '645 + 297', steps: ['297 = 300 − 3', '645 + 300 = 945', 'Answer: 945 − 3 = 942'] },
    gen: rng => {
      const a = int(rng, 120, 950)
      const b = int(rng, 1, 9) * 100 - int(rng, 1, 4)
      return rng() < 0.5 || a <= b ? t(`${a} + ${b}`, a + b) : t(`${a} − ${b}`, a - b)
    },
  },
  {
    id: 'square-near',
    title: 'Squares near a known square',
    tagline: 'Use (a ± b)² = a² ± 2ab + b².',
    level: 'Advanced',
    identity: '(a + b)² = a² + 2ab + b²',
    why: [
      'Picture a square of side a + b. It splits into an a × a square, a b × b square, and two a × b rectangles. Area: a² + 2ab + b².',
      'Choose a as the nearest round number. For 62²: a = 60, b = 2, so 3600 + 240 + 4 = 3844. For 58²: (60 − 2)² = 3600 − 240 + 4 = 3364.',
      'A neat special case near 50: (50 + d)² = 2500 + 100d + d². So 53² = 2500 + 300 + 9 = 2809: hundreds are 25 + d, last two digits are d².',
    ],
    example: { problem: '62²', steps: ['a = 60, b = 2', 'a² = 3600, 2ab = 240, b² = 4', 'Answer: 3844'] },
    gen: rng => {
      const base = pick(rng, [20, 30, 40, 50, 60, 70, 80, 90])
      const n = base + pick(rng, [-3, -2, -1, 1, 2, 3])
      return t(`${n}²`, n * n)
    },
  },
  {
    id: 'cross-multiply',
    title: 'Two-digit × two-digit',
    tagline: 'Right column, cross, left column, then carry.',
    level: 'Advanced',
    identity: '(10a + b)(10c + d) = 100ac + 10(ad + bc) + bd',
    why: [
      'Write the numbers as 10a + b and 10c + d. Expanding gives three groups by place value: hundreds ac, tens (ad + bc), and ones bd.',
      'Compute them right to left so carries flow naturally: ones = bd, tens = the two "cross" products added, hundreds = ac. Each place keeps one digit and passes the rest left.',
      'This is the same arithmetic as long multiplication, but organised by place value, so you only ever hold one running digit and a carry in your head.',
    ],
    example: { problem: '34 × 26', steps: ['Ones: 4 × 6 = 24 → write 4, carry 2', 'Tens: 3×6 + 4×2 = 26, +2 = 28 → write 8, carry 2', 'Hundreds: 3 × 2 = 6, +2 = 8', 'Answer: 884'] },
    gen: rng => { const a = int(rng, 12, 99), b = int(rng, 12, 99); return t(`${a} × ${b}`, a * b) },
  },
]

export const trickById = (id: string) => TRICKS.find(t => t.id === id)
