import type BoundingSphere from './boundingsphere.js'
import Vector3 from './vector3.js'

/** A half-line from `origin` along `direction`. Distances along it are in units of `direction`. */
interface Ray {
  origin: Vector3
  direction: Vector3
}

/**
 * Where a ray's line is inside a solid, as distances along it. `min` is negative when the origin is
 * already inside, and both are when the solid is wholly behind it.
 */
export interface RaySpan {
  min: number
  max: number
}

const Ray = {
  /** The point at `distance` along the ray. */
  at({ origin, direction }: Ray, distance: number): Vector3 {
    return Vector3.add(origin, Vector3.multiplyScalar(direction, distance))
  },

  /** Where the ray's line crosses a sphere, or `undefined` where it misses or only touches. */
  sphere({ origin, direction }: Ray, { center, radius }: BoundingSphere): RaySpan | undefined {
    const offset = Vector3.subtract(origin, center)
    const a = Vector3.dot(direction, direction)
    const b = Vector3.dot(offset, direction)
    const c = Vector3.dot(offset, offset) - radius * radius
    const discriminant = b * b - a * c
    if (!(discriminant > 0 && a > 0)) return undefined
    const root = Math.sqrt(discriminant)
    return { min: (-b - root) / a, max: (root - b) / a }
  },

  /**
   * Where the ray's line is inside a convex hull, or `undefined` where it misses. Triangles index
   * `points` and are wound counter-clockwise seen from outside, as `generateConvexHull` gives them.
   * A line in a face's plane counts as inside that face.
   */
  hull(
    { origin, direction }: Ray,
    points: readonly Vector3[],
    triangles: Iterable<readonly [number, number, number]>,
  ): RaySpan | undefined {
    let min = -Infinity
    let max = Infinity
    for (const [ia, ib, ic] of triangles) {
      const a = points[ia]!
      const normal = Vector3.cross(
        Vector3.subtract(points[ib]!, a),
        Vector3.subtract(points[ic]!, a),
      )
      const facing = Vector3.dot(normal, direction)
      const height = Vector3.dot(normal, Vector3.subtract(origin, a))
      if (facing === 0) {
        if (height > 0) return undefined
        continue
      }
      const distance = -height / facing
      if (facing < 0) min = Math.max(min, distance)
      else max = Math.min(max, distance)
      if (min > max) return undefined
    }
    return { min, max }
  },
}

export default Ray
