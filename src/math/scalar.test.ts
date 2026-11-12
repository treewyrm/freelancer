import { describe, it } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  random,
  equal,
  clamp,
  mod,
  fract,
  saw,
  square,
  triangle,
  pingPong,
  lerp,
  smooth,
  smoother,
  quadIn,
  quadOut,
  hermite,
  remap,
  remapLog,
  remapExp,
  catmullRom,
  catmullRomTangent,
  cubicAt,
  naturalSpline,
} from './scalar.js'

// ---------------------------------------------------------------------------
// random
// ---------------------------------------------------------------------------

describe('random', () => {
  it('returns a value within the default range [-1, 1]', () => {
    for (let i = 0; i < 100; i++) {
      const v = random()
      assert.ok(v >= -1 && v <= 1, `${v} outside [-1, 1]`)
    }
  })

  it('returns a value within a custom range', () => {
    for (let i = 0; i < 100; i++) {
      const v = random(0, 10)
      assert.ok(v >= 0 && v <= 10, `${v} outside [0, 10]`)
    }
  })
})

// ---------------------------------------------------------------------------
// equal
// ---------------------------------------------------------------------------

describe('equal', () => {
  it('returns true for identical values', () => {
    assert.equal(equal(1, 1), true)
    assert.equal(equal(0, 0), true)
    assert.equal(equal(-5, -5), true)
  })

  it('returns true when difference is within relative epsilon', () => {
    assert.equal(equal(1, 1.00005), true)
    assert.equal(equal(1000, 1000.05), true)
  })

  it('returns false when difference exceeds relative epsilon', () => {
    assert.equal(equal(1, 1.01), false)
    assert.equal(equal(0, 1), false)
  })

  it('uses custom epsilon', () => {
    assert.equal(equal(1, 1.5, 1), true)
    assert.equal(equal(1, 2, 0.1), false)
  })
})

// ---------------------------------------------------------------------------
// clamp
// ---------------------------------------------------------------------------

describe('clamp', () => {
  it('returns min when value is below range', () => {
    assert.equal(clamp(-5, 0, 10), 0)
  })

  it('returns max when value is above range', () => {
    assert.equal(clamp(15, 0, 10), 10)
  })

  it('returns value unchanged when within range', () => {
    assert.equal(clamp(5, 0, 10), 5)
  })

  it('returns value unchanged with default infinite range', () => {
    assert.equal(clamp(1e9), 1e9)
    assert.equal(clamp(-1e9), -1e9)
  })
})

// ---------------------------------------------------------------------------
// mod
// ---------------------------------------------------------------------------

describe('mod', () => {
  it('returns standard modulo for positive values', () => {
    assert.equal(mod(7, 3), 1)
    assert.equal(mod(6, 3), 0)
  })

  it('returns positive result for negative dividend', () => {
    assert.equal(mod(-1, 3), 2)
    assert.equal(mod(-4, 3), 2)
  })

  it('returns 0 for a dividend of 0', () => {
    assert.equal(mod(0, 5), 0)
  })
})

// ---------------------------------------------------------------------------
// fract
// ---------------------------------------------------------------------------

describe('fract', () => {
  it('returns fractional part of a positive non-integer', () => {
    assert.equal(fract(0.5), 0.5)
    assert.equal(fract(1.5), 0.5)
    assert.equal(fract(0.25), 0.25)
  })

  it('returns 1.0 for positive integers (intentional: hold at end of animation cycle)', () => {
    assert.equal(fract(1), 1)
    assert.equal(fract(2), 1)
    assert.equal(fract(10), 1)
  })

  it('returns 0 for zero', () => {
    assert.equal(fract(0), 0)
  })

  it('returns fractional part of a negative non-integer', () => {
    assert.equal(fract(-0.5), 0.5)
    assert.equal(fract(-1.5), 0.5)
  })

  it('returns 0 for negative integers', () => {
    assert.equal(fract(-1), 0)
    assert.equal(fract(-2), 0)
  })
})

// ---------------------------------------------------------------------------
// saw
// ---------------------------------------------------------------------------

describe('saw', () => {
  it('returns 0 at v=0', () => {
    assert.equal(saw(0), 0)
  })

  it('ramps linearly across period', () => {
    assert.equal(saw(0.5, 1, 1), 0.5)
    assert.equal(saw(0.25, 1, 1), 0.25)
  })

  it('wraps back to 0 at end of period', () => {
    assert.equal(saw(1, 1, 1), 0)
  })

  it('returns 0 when period is 0', () => {
    assert.equal(saw(1, 1, 0), 0)
  })
})

// ---------------------------------------------------------------------------
// square
// ---------------------------------------------------------------------------

describe('square', () => {
  it('returns 0 in the low half of the cycle (default duty=0.5)', () => {
    assert.equal(square(0, 1, 1), 0)
    assert.equal(square(0.25, 1, 1), 0)
  })

  it('returns amplitude in the high half of the cycle', () => {
    assert.equal(square(0.75, 1, 1), 1)
  })

  it('respects custom duty cycle', () => {
    assert.equal(square(0.1, 1, 1, 0.2), 0)
    assert.equal(square(0.3, 1, 1, 0.2), 1)
  })

  it('returns 0 when period is 0', () => {
    assert.equal(square(0.5, 1, 0), 0)
  })
})

// ---------------------------------------------------------------------------
// triangle
// ---------------------------------------------------------------------------

describe('triangle', () => {
  it('returns 0 at start of period', () => {
    assert.equal(triangle(0, 1, 1), 0)
  })

  it('returns amplitude at midpoint', () => {
    assert.equal(triangle(0.5, 1, 1), 1)
  })

  it('returns 0 at end of period', () => {
    assert.equal(triangle(1, 1, 1), 0)
  })

  it('returns 0 when period is 0', () => {
    assert.equal(triangle(0.5, 1, 0), 0)
  })
})

// ---------------------------------------------------------------------------
// pingPong
// ---------------------------------------------------------------------------

describe('pingPong', () => {
  it('starts at 0', () => {
    assert.equal(pingPong(0), 0)
  })

  it('reaches 1 at midpoint', () => {
    assert.equal(pingPong(1), 1)
  })

  it('returns to 0 at full cycle', () => {
    assert.equal(pingPong(2), 0)
  })

  it('is symmetric around the midpoint', () => {
    assert.equal(pingPong(0.5), 0.5)
    assert.equal(pingPong(1.5), 0.5)
  })
})

// ---------------------------------------------------------------------------
// lerp
// ---------------------------------------------------------------------------

describe('lerp', () => {
  it('returns p0 at t=0', () => {
    assert.equal(lerp(3, 7, 0), 3)
  })

  it('returns p1 at t=1', () => {
    assert.equal(lerp(3, 7, 1), 7)
  })

  it('returns midpoint at t=0.5', () => {
    assert.equal(lerp(0, 10, 0.5), 5)
    assert.equal(lerp(-5, 5, 0.5), 0)
  })
})

// ---------------------------------------------------------------------------
// smooth / smoother
// ---------------------------------------------------------------------------

describe('smooth', () => {
  it('returns 0 at t=0', () => {
    assert.equal(smooth(0), 0)
  })

  it('returns 1 at t=1', () => {
    assert.equal(smooth(1), 1)
  })

  it('returns 0.5 at t=0.5 (symmetric)', () => {
    assert.equal(smooth(0.5), 0.5)
  })
})

describe('smoother', () => {
  it('returns 0 at t=0', () => {
    assert.equal(smoother(0), 0)
  })

  it('returns 1 at t=1', () => {
    assert.equal(smoother(1), 1)
  })

  it('returns 0.5 at t=0.5 (symmetric)', () => {
    assert.equal(smoother(0.5), 0.5)
  })
})

// ---------------------------------------------------------------------------
// quadIn / quadOut
// ---------------------------------------------------------------------------

describe('quadIn', () => {
  it('returns 0 at t=0', () => {
    assert.equal(quadIn(0), 0)
  })

  it('returns 1 at t=1', () => {
    assert.equal(quadIn(1), 1)
  })

  it('is slow at the start', () => {
    assert.equal(quadIn(0.5), 0.25)
  })
})

describe('quadOut', () => {
  it('returns 0 at t=0', () => {
    assert.equal(quadOut(0), 0)
  })

  it('returns 1 at t=1', () => {
    assert.equal(quadOut(1), 1)
  })

  it('is fast at the start', () => {
    assert.equal(quadOut(0.5), 0.75)
  })
})

// ---------------------------------------------------------------------------
// hermite
// ---------------------------------------------------------------------------

describe('hermite', () => {
  it('returns p0 at t=0', () => {
    assert.equal(hermite(1, 0, 2, 0, 0), 1)
  })

  it('returns p1 at t=1', () => {
    assert.equal(hermite(1, 0, 2, 0, 1), 2)
  })

  it('interpolates midpoint with zero tangents', () => {
    assert.equal(hermite(0, 0, 1, 0, 0.5), 0.5)
  })
})

// ---------------------------------------------------------------------------
// remap
// ---------------------------------------------------------------------------

describe('remap', () => {
  it('maps minimum of input range to minimum of output range', () => {
    assert.equal(remap(0, 0, 1, 10, 20), 10)
  })

  it('maps maximum of input range to maximum of output range', () => {
    assert.equal(remap(1, 0, 1, 10, 20), 20)
  })

  it('maps midpoint linearly', () => {
    assert.equal(remap(0.5, 0, 1, 0, 100), 50)
  })
})

// ---------------------------------------------------------------------------
// remapLog / remapExp
// ---------------------------------------------------------------------------

describe('remapLog', () => {
  it('returns bMin at aMin', () => {
    assert.equal(remapLog(0, 0, 1, 0.5, 2), 0.5)
  })

  it('returns bMax at aMax', () => {
    assert.equal(remapLog(1, 0, 1, 0.5, 2), 2)
  })
})

describe('remapExp', () => {
  it('returns bMin at aMin', () => {
    assert.equal(remapExp(0.5, 0.5, 2, 0, 1), 0)
  })

  it('returns bMax at aMax', () => {
    assert.equal(remapExp(2, 0.5, 2, 0, 1), 1)
  })
})

// ---------------------------------------------------------------------------
// catmullRom, catmullRomTangent
// ---------------------------------------------------------------------------

describe('catmullRom', () => {
  it('passes through p1 at 0 and p2 at 1', () => {
    assert.equal(catmullRom(3, 5, -2, 7, 0), 5)
    assert.equal(catmullRom(3, 5, -2, 7, 1), -2)
  })

  it("is the Hermite spline with half the neighbours' difference as tangents", () => {
    for (const t of [0.1, 0.35, 0.8])
      assert.ok(
        Math.abs(catmullRom(3, 5, -2, 7, t) - hermite(5, (-2 - 3) / 2, -2, (7 - 5) / 2, t)) < 1e-12,
      )
  })

  it('reproduces a straight line', () => {
    assert.ok(Math.abs(catmullRom(0, 1, 2, 3, 0.25) - 1.25) < 1e-12)
  })
})

describe('catmullRomTangent', () => {
  it("is half the neighbours' difference at each end", () => {
    assert.equal(catmullRomTangent(3, 5, -2, 7, 0), (-2 - 3) / 2)
    assert.equal(catmullRomTangent(3, 5, -2, 7, 1), (7 - 5) / 2)
  })

  it('matches a central difference of catmullRom', () => {
    const h = 1e-6
    const t = 0.4
    const numeric = (catmullRom(3, 5, -2, 7, t + h) - catmullRom(3, 5, -2, 7, t - h)) / (2 * h)
    assert.ok(Math.abs(catmullRomTangent(3, 5, -2, 7, t) - numeric) < 1e-6)
  })
})

// ---------------------------------------------------------------------------
// naturalSpline, cubicAt
// ---------------------------------------------------------------------------

describe('cubicAt', () => {
  it('evaluates c0 + c1 x + c2 x² + c3 x³', () => {
    assert.equal(cubicAt({ c0: 1, c1: 2, c2: 3, c3: 4 }, 2), 1 + 4 + 12 + 32)
  })
})

describe('naturalSpline', () => {
  const values = [0, 2, -1, 4, 3]
  const segments = naturalSpline(values)
  const second = (s: { c2: number; c3: number }, x: number) => 2 * s.c2 + 6 * s.c3 * x
  const first = (s: { c1: number; c2: number; c3: number }, x: number) =>
    s.c1 + 2 * s.c2 * x + 3 * s.c3 * x * x

  it('has one segment per gap, and none for fewer than two values', () => {
    assert.equal(segments.length, 4)
    assert.deepEqual(naturalSpline([7]), [])
    assert.deepEqual(naturalSpline([]), [])
  })

  it('passes through every value', () => {
    segments.forEach((s, i) => {
      assert.ok(Math.abs(cubicAt(s, 0) - values[i]!) < 1e-12)
      assert.ok(Math.abs(cubicAt(s, 1) - values[i + 1]!) < 1e-12)
    })
  })

  it('is continuous in its first and second derivatives at the knots', () => {
    for (let i = 0; i + 1 < segments.length; i++) {
      assert.ok(Math.abs(first(segments[i]!, 1) - first(segments[i + 1]!, 0)) < 1e-12)
      assert.ok(Math.abs(second(segments[i]!, 1) - second(segments[i + 1]!, 0)) < 1e-12)
    }
  })

  it('has no curvature at either end', () => {
    assert.ok(Math.abs(second(segments[0]!, 0)) < 1e-12)
    assert.ok(Math.abs(second(segments.at(-1)!, 1)) < 1e-12)
  })

  it('is the straight line through two values', () => {
    const [s] = naturalSpline([1, 3])
    assert.deepEqual(s, { c0: 1, c1: 2, c2: 0, c3: 0 })
  })
})
