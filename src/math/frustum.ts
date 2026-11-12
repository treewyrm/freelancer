import type BoundingSphere from './boundingsphere.js'
import type Matrix4 from './matrix4.js'
import type Vector4 from './vector4.js'

/**
 * The volume a projection keeps, as six planes facing inward — left, right, bottom, top, near, far.
 * Each is `(n, d)` with `n` a unit normal, so `n · p + d` is a point's distance inside it.
 */
interface Frustum {
  planes: Vector4[]
}

/** Where a solid lies against a frustum. */
export type FrustumSide = 'outside' | 'crossing' | 'inside'

const plane = (a: Vector4, b: Vector4, sign: number): Vector4 => {
  const x = a.x + sign * b.x
  const y = a.y + sign * b.y
  const z = a.z + sign * b.z
  const w = a.w + sign * b.w
  const s = 1 / Math.hypot(x, y, z)
  return { x: x * s, y: y * s, z: z * s, w: w * s }
}

const Frustum = {
  /**
   * The frustum of a projection, or of a view-projection for one in world space: whatever lands in
   * GL's −w..w clip volume on every axis (Gribb and Hartmann).
   */
  fromMatrix({ x, y, z, w }: Matrix4): Frustum {
    const row = (axis: 'x' | 'y' | 'z' | 'w'): Vector4 => ({
      x: x[axis],
      y: y[axis],
      z: z[axis],
      w: w[axis],
    })
    const r3 = row('w')
    const r0 = row('x')
    const r1 = row('y')
    const r2 = row('z')
    return {
      planes: [
        plane(r3, r0, 1),
        plane(r3, r0, -1),
        plane(r3, r1, 1),
        plane(r3, r1, -1),
        plane(r3, r2, 1),
        plane(r3, r2, -1),
      ],
    }
  },

  /** Where a sphere lies against the frustum, surfaces touching counting as inside. */
  classify({ planes }: Frustum, { center, radius }: BoundingSphere): FrustumSide {
    let side: FrustumSide = 'inside'
    for (const { x, y, z, w } of planes) {
      const distance = x * center.x + y * center.y + z * center.z + w
      if (distance < -radius) return 'outside'
      if (distance < radius) side = 'crossing'
    }
    return side
  },
}

export default Frustum
