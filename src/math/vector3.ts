import { writeFloat32 } from './bytes.js'
import { catmullRom, catmullRomTangent, equal, lerp, random } from './scalar.js'
import type BufferView from '#/utility/bufferview.js'

/** 3D vector. */
interface Vector3 {
  x: number
  y: number
  z: number
}

const Vector3 = {
  zero: { x: 0, y: 0, z: 0 } as const,

  x: { x: 1, y: 0, z: 0 } as const,
  y: { x: 0, y: 1, z: 0 } as const,
  z: { x: 0, y: 0, z: 1 } as const,

  /** Narrows unknown data to a vector, checking that all three components are numbers. */
  is(value: unknown): value is Vector3 {
    return (
      value !== null &&
      typeof value === 'object' &&
      'x' in value &&
      'y' in value &&
      'z' in value &&
      typeof value.x === 'number' &&
      typeof value.y === 'number' &&
      typeof value.z === 'number'
    )
  },

  /** Whether any component is NaN. */
  isNaN(vector: Vector3): boolean {
    return Number.isNaN(vector.x) || Number.isNaN(vector.y) || Number.isNaN(vector.z)
  },

  /** Whether every component is finite. */
  isFinite(vector: Vector3): boolean {
    return Number.isFinite(vector.x) && Number.isFinite(vector.y) && Number.isFinite(vector.z)
  },

  /** Compares componentwise with a tolerance, as scalar `equal`. */
  equal(a: Vector3, b: Vector3, e?: number): boolean {
    return equal(a.x, b.x, e) && equal(a.y, b.y, e) && equal(a.z, b.z, e)
  },

  /** Dot product. */
  dot(a: Vector3, b: Vector3): number {
    return a.x * b.x + a.y * b.y + a.z * b.z
  },

  /** Vector length. */
  magnitude(vector: Vector3): number {
    return Math.sqrt(Vector3.dot(vector, vector))
  },

  /** Vector scaled to unit length. A zero vector yields NaN components rather than throwing. */
  normalize(vector: Vector3): Vector3 {
    return Vector3.divideScalar(vector, Vector3.magnitude(vector))
  },

  /** Calculates angle between two vectors. */
  angle(a: Vector3, b: Vector3): number {
    return Math.acos(Vector3.dot(a, b) / (Vector3.magnitude(a) * Vector3.magnitude(b)))
  },

  /** Calculates distance between two vectors. */
  distance(a: Vector3, b: Vector3): number {
    return Vector3.magnitude(Vector3.subtract(a, b))
  },

  /** Creates a copy of vector. */
  copy(vector: Partial<Vector3>): Vector3 {
    const { x = 0, y = 0, z = 0 } = vector
    return { x, y, z }
  },

  /** Adds two vectors. */
  add(a: Vector3, b: Vector3): Vector3 {
    return {
      x: a.x + b.x,
      y: a.y + b.y,
      z: a.z + b.z,
    }
  },

  /** Adds scalar value to a vector. */
  addScalar(a: Vector3, b: number): Vector3 {
    return {
      x: a.x + b,
      y: a.y + b,
      z: a.z + b,
    }
  },

  /** Subtracts vector from a vector. */
  subtract(a: Vector3, b: Vector3): Vector3 {
    return {
      x: a.x - b.x,
      y: a.y - b.y,
      z: a.z - b.z,
    }
  },

  /** Subtracts scalar value from a vector. */
  subtractScalar(a: Vector3, b: number): Vector3 {
    return {
      x: a.x - b,
      y: a.y - b,
      z: a.z - b,
    }
  },

  /** Multiplies two vectors. */
  multiply(a: Vector3, b: Vector3): Vector3 {
    return {
      x: a.x * b.x,
      y: a.y * b.y,
      z: a.z * b.z,
    }
  },

  /** Multiplies vector by a scalar value. */
  multiplyScalar(a: Vector3, b: number): Vector3 {
    return {
      x: a.x * b,
      y: a.y * b,
      z: a.z * b,
    }
  },

  /** Divides vector by a vector. */
  divide(a: Vector3, b: Vector3): Vector3 {
    return {
      x: a.x / b.x,
      y: a.y / b.y,
      z: a.z / b.z,
    }
  },

  /** Divides vector by a scalar value. */
  divideScalar(a: Vector3, b: number): Vector3 {
    return {
      x: a.x / b,
      y: a.y / b,
      z: a.z / b,
    }
  },

  /** Calculates cross (vector) product. */
  cross(a: Vector3, b: Vector3): Vector3 {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x,
    }
  },

  /** Calculates linear interpolation between two vectors. */
  lerp(a: Vector3, b: Vector3, t: number): Vector3 {
    return {
      x: lerp(a.x, b.x, t),
      y: lerp(a.y, b.y, t),
      z: lerp(a.z, b.z, t),
    }
  },

  /** Uniform Catmull-Rom spline through `p1` at `t = 0` and `p2` at `t = 1`, per component. */
  catmullRom(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number): Vector3 {
    return {
      x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
      y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
      z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
    }
  },

  /** Derivative of {@link Vector3.catmullRom} with respect to `t`, not normalised. */
  catmullRomTangent(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number): Vector3 {
    return {
      x: catmullRomTangent(p0.x, p1.x, p2.x, p3.x, t),
      y: catmullRomTangent(p0.y, p1.y, p2.y, p3.y, t),
      z: catmullRomTangent(p0.z, p1.z, p2.z, p3.z, t),
    }
  },

  /** Calculates arc linear interpolation between two vectors. */
  slerp(a: Vector3, b: Vector3, t: number): Vector3 {
    if (t < 0.01) return Vector3.lerp(a, b, t)

    a = Vector3.normalize(a)
    b = Vector3.normalize(b)

    const k = Vector3.angle(a, b)
    const s = Math.sin(k)

    const u = Math.sin((1 - t) * k) / s
    const v = Math.sin(t * k) / s

    return {
      x: a.x * u + b.x * v,
      y: a.y * u + b.y * v,
      z: a.z * u + b.z * v,
    }
  },

  /** Generates uniformly distributed random unit vector. */
  random(): Vector3 {
    const a = Math.acos(random(-1, 1))
    const b = random(0, 1) * Math.PI * 2

    return {
      x: Math.sin(a) * Math.cos(b),
      y: Math.sin(a) * Math.sin(b),
      z: Math.cos(a),
    }
  },

  /** Point on unit sphere. */
  sphere(phi: number, theta: number): Vector3 {
    return {
      x: Math.cos(phi) * Math.sin(theta),
      y: Math.cos(theta),
      z: Math.sin(phi) * Math.sin(theta),
    }
  },

  /** Reads three `float32` components from a cursor. */
  read(view: BufferView): Vector3 {
    return {
      x: view.readFloat32(),
      y: view.readFloat32(),
      z: view.readFloat32(),
    }
  },

  /** Writes three `float32` components into a little-endian buffer of its own. */
  write(vector: Vector3): Uint8Array {
    return writeFloat32(vector.x, vector.y, vector.z)
  },
}

export default Vector3
