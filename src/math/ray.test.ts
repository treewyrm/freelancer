import { describe, it } from 'node:test'
import * as assert from 'node:assert/strict'
import { generateConvexHull } from './convexhull.js'
import Ray from './ray.js'

const cube = generateConvexHull(
  [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => ({ x, y, z })))),
)

describe('Ray.at', () => {
  it('steps along the direction by its own length', () => {
    const ray = { origin: { x: 1, y: 2, z: 3 }, direction: { x: 0, y: 2, z: 0 } }
    assert.deepEqual(Ray.at(ray, 1.5), { x: 1, y: 5, z: 3 })
  })
})

describe('Ray.sphere', () => {
  const sphere = { center: { x: 0, y: 0, z: 10 }, radius: 2 }

  it('gives where the line enters and leaves', () => {
    const ray = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }
    assert.deepEqual(Ray.sphere(ray, sphere), { min: 8, max: 12 })
  })

  it('counts in units of the direction', () => {
    const ray = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 2 } }
    assert.deepEqual(Ray.sphere(ray, sphere), { min: 4, max: 6 })
  })

  it('has a negative min from inside, and both negative from past it', () => {
    const inside = { origin: { x: 0, y: 0, z: 10 }, direction: { x: 0, y: 0, z: 1 } }
    assert.deepEqual(Ray.sphere(inside, sphere), { min: -2, max: 2 })
    const past = { origin: { x: 0, y: 0, z: 20 }, direction: { x: 0, y: 0, z: 1 } }
    assert.deepEqual(Ray.sphere(past, sphere), { min: -12, max: -8 })
  })

  it('misses, and a tangent line misses', () => {
    const wide = { origin: { x: 3, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }
    const tangent = { origin: { x: 2, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }
    assert.equal(Ray.sphere(wide, sphere), undefined)
    assert.equal(Ray.sphere(tangent, sphere), undefined)
  })
})

describe('Ray.hull', () => {
  const cast = (origin: { x: number; y: number; z: number }, direction = { x: 1, y: 0, z: 0 }) =>
    Ray.hull({ origin, direction }, cube.points, cube.triangles)

  it('gives where the line enters and leaves', () => {
    assert.deepEqual(cast({ x: -5, y: 0.5, z: 0.25 }), { min: 4, max: 6 })
  })

  it('has a negative min from inside', () => {
    assert.deepEqual(cast({ x: 0, y: 0, z: 0 }), { min: -1, max: 1 })
  })

  it('misses beside it, and parallel outside a face', () => {
    assert.equal(cast({ x: -5, y: 2, z: 0 }), undefined)
    assert.equal(cast({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: 1 }), undefined)
  })

  it('is the same along a diagonal from any side', () => {
    const span = cast({ x: -3, y: -3, z: -3 }, { x: 1, y: 1, z: 1 })
    assert.ok(span && Math.abs(span.min - 2) < 1e-12 && Math.abs(span.max - 4) < 1e-12)
  })
})
