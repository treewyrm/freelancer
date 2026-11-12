import { describe, it } from 'node:test'
import * as assert from 'node:assert/strict'
import Frustum from './frustum.js'
import Matrix4 from './matrix4.js'

describe('Frustum', () => {
  // 90° each way, looking down −Z from 1 to 100.
  const frustum = Frustum.fromMatrix(Matrix4.perspectiveRH(Math.PI / 2, 1, 1, 100))
  const at = (x: number, y: number, z: number, radius: number) =>
    Frustum.classify(frustum, { center: { x, y, z }, radius })

  it('has six unit planes', () => {
    assert.equal(frustum.planes.length, 6)
    for (const { x, y, z } of frustum.planes) assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-12)
  })

  it('keeps a sphere well inside', () => {
    assert.equal(at(0, 0, -50, 5), 'inside')
  })

  it('drops one behind, beyond the far plane, or off to a side', () => {
    assert.equal(at(0, 0, 5, 1), 'outside')
    assert.equal(at(0, 0, -110, 5), 'outside')
    assert.equal(at(40, 0, -20, 5), 'outside')
  })

  it('crosses at the near plane and at a side', () => {
    assert.equal(at(0, 0, -1, 0.5), 'crossing')
    assert.equal(at(20, 0, -20, 1), 'crossing')
  })

  it('takes a view-projection for world space', () => {
    const view = Matrix4.translation({ x: 0, y: 0, z: -1000 })
    const world = Frustum.fromMatrix(
      Matrix4.multiply(Matrix4.perspectiveRH(Math.PI / 2, 1, 1, 100), view),
    )
    assert.equal(Frustum.classify(world, { center: { x: 0, y: 0, z: 950 }, radius: 5 }), 'inside')
    assert.equal(Frustum.classify(world, { center: { x: 0, y: 0, z: 0 }, radius: 5 }), 'outside')
  })
})
