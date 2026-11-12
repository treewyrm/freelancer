# Math

`Vector3`, `Vector4`, `Quat`, `Matrix3`, `Matrix4`, `Transform`, `BoundingBox` and
`BoundingSphere` are each an interface plus a companion `const` namespace of the same name carrying
the operations —
[Invariant 5](../refs/ARCHITECTURE.md#invariants): math is opt-in, never built into the type design.
`generateConvexHull` is the one piece of geometry construction that lives here rather than in
[SURFACE.md](SURFACE.md#convex-hull), because a convex hull is a fact about a point set, not a
policy; `createHullGeometry` in that module is the bridge back. `Shape.contains` is here for the
same reason: whether one solid lies inside another is a fact about the two solids.

The two bounding volumes are shared rather than declared per format: `VMeshRef`'s box and sphere,
a surface part's extent and an Alchemy effect's sphere are the same two shapes, `{ min, max }` and
`{ center, radius }`, whatever order each file stores their components in.

## API

### `./math`

| Export               | Kind      |                                                                            |
| -------------------- | --------- | -------------------------------------------------------------------------- |
| `AnimationRange`     | interface | Animation query result: the keyframes either side of a key, and the blend. |
| `at`                 | function  | `<T extends Keyframe>(keyframes, key): AnimationRange<T>`                  |
| `AxisAngle`          | interface | `{ axis: Vector3, angle: number }`                                         |
| `BoundingBox`        | interface | Axis-aligned box `{ min, max }`, and the namespace of operations on it.    |
| `BoundingSphere`     | interface | Sphere `{ center, radius }`, and the namespace of operations on it.        |
| `BoxShape`           | interface | Solid box by full edge lengths along its local axes.                       |
| `catmullRom`         | function  | `(p0, p1, p2, p3, t): number`                                              |
| `catmullRomTangent`  | function  | `(p0, p1, p2, p3, t): number`                                              |
| `clamp`              | function  | `(a, min?, max?): number`                                                  |
| `ConvexHull`         | interface | A convex hull, holding only the points that are on it.                     |
| `ConvexHullOptions`  | interface | What a caller decides about a hull: a point budget and a tolerance.        |
| `cubicAt`            | function  | `(segment, x): number`                                                     |
| `CubicSegment`       | interface | `{ c0, c1, c2, c3 }` — one piece of a cubic spline over [0, 1].            |
| `CylinderShape`      | interface | Solid cylinder about its local y axis.                                     |
| `EllipsoidShape`     | interface | Solid ellipsoid by its semi-axes along its local axes.                     |
| `equal`              | function  | `(a, b, epsilon?): boolean`                                                |
| `fract`              | function  | `(a): number`                                                              |
| `Frustum`            | interface | Six inward unit planes, and the namespace of operations on them.           |
| `FrustumSide`        | type      | `'outside' \| 'crossing' \| 'inside'`                                      |
| `generateConvexHull` | function  | Convex hull of a point set, wound counter-clockwise seen from outside.     |
| `hermite`            | function  | `(p0, m0, p1, m1, t): number`                                              |
| `Keyframe`           | interface | `{ key: number }` — the base every keyframe list is ordered by.            |
| `lerp`               | function  | `(p0, p1, t): number`                                                      |
| `Matrix3`            | interface | 3x3 transformation matrix, and the namespace of operations on it.          |
| `Matrix4`            | interface | 4x4 matrix as four **columns**, and the namespace of operations on it.     |
| `mod`                | function  | `(a, b): number`                                                           |
| `naturalSpline`      | function  | `(values): CubicSegment[]`                                                 |
| `pingPong`           | function  | `(a): number`                                                              |
| `quadIn`             | function  | `(t): number`                                                              |
| `quadOut`            | function  | `(t): number`                                                              |
| `Quat`               | type      | Quaternion — an alias of `Vector4`, plus its own operation namespace.      |
| `random`             | function  | `(min?, max?): number`                                                     |
| `Ray`                | interface | Half-line `{ origin, direction }`, and the namespace of operations on it.  |
| `RaySpan`            | interface | `{ min, max }` — where a ray's line is inside a solid, as distances.       |
| `remap`              | function  | `(a, aMin, aMax, bMin, bMax): number`                                      |
| `remapExp`           | function  | `(a, aMin?, aMax?, bMin?, bMax?): number`                                  |
| `remapLog`           | function  | `(a, aMin?, aMax?, bMin?, bMax?): number`                                  |
| `RingShape`          | interface | The solid between two coaxial cylinders about its local y axis.            |
| `saw`                | function  | `(v, a?, p?): number`                                                      |
| `Shape`              | type      | Union of the five solids, and the namespace of operations on them.         |
| `smooth`             | function  | `(t): number`                                                              |
| `smoother`           | function  | `(t): number`                                                              |
| `SphereShape`        | interface | Solid sphere, which has no orientation.                                    |
| `square`             | function  | `(v, a?, p?, duty?): number`                                               |
| `Transform`          | interface | Transformation stack element: `position` and `orientation`.                |
| `triangle`           | function  | `(v, a?, p?): number`                                                      |
| `Vector3`            | interface | 3D vector, and the namespace of operations on it.                          |
| `Vector4`            | interface | 4D vector, and the namespace of operations on it.                          |

The ten namespaces carry the work, and none of it is reachable from the type name alone:

| Namespace   | Members                                                                                                                                                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Vector3`   | `identity`, `x`, `y`, `z`, `is`, `isNaN`, `isFinite`, `equal`, `dot`, `magnitude`, `normalize`, `angle`, `distance`, `copy`, `add`, `addScalar`, `subtract`, `subtractScalar`, `multiply`, `multiplyScalar`, `divide`, `divideScalar`, `cross`, `lerp`, `catmullRom`, `catmullRomTangent`, `slerp`, `random`, `sphere`, `read`, `write` |
| `Vector4`   | `zero`, `x`, `y`, `z`, `w`, `is`, `isNaN`, `isFinite`, `equal`, `dot`, `magnitude`, `normalize`, `angle`, `distance`, `copy`, `add`, `addScalar`, `subtract`, `subtractScalar`, `multiply`, `multiplyScalar`, `divide`, `divideScalar`, `project`, `lerp`, `random`, `read`, `write`                 |
| `Quat`      | `identity`, `conjugate`, `invert`, `log`, `exp`, `squadControl`, `squad`, `multiply`, `axisAngle`, `getAxisAngle`, `fromTo`, `fromEuler`, `fromMatrix`, `transform`, `nlerp`, `slerp`                                                                                                                                                                 |
| `Matrix3`   | `identity`, `is`, `isNaN`, `isFinite`, `equal`, `transform`, `copy`, `determinant`, `transpose`, `invert`, `multiply`, `axisAngle`, `fromQuaternion`, `lookAt`, `push`, `read`, `write`                                                                                                              |
| `Matrix4`   | `identity`, `is`, `isNaN`, `isFinite`, `equal`, `copy`, `fromRotationTranslation`, `fromTRS`, `fromTransform`, `translation`, `scaling`, `transform`, `transformPoint`, `transformDirection`, `multiply`, `transpose`, `determinant`, `invert`, `toMatrix3`, `toTransform`, `decompose`, `toArray`, `toArray3`, `fromArray`, `perspectiveLH`, `perspectiveRH`, `orthographicLH`, `orthographicRH`, `lookAtLH`, `lookAtRH`, `push` |
| `Transform` | `identity`, `copy`, `transform`, `revert`, `multiply`, `interpolate`, `push`                                                                                                                                                                                                                         |
| `BoundingBox` | `copy`, `fromPoints`                                                                                                                                                                                                                                                                               |
| `BoundingSphere` | `copy`                                                                                                                                                                                                                                                                                          |
| `Ray`       | `at`, `sphere`, `hull`                                                                                                                                                                                                                                                                               |
| `Frustum`   | `fromMatrix`, `classify`                                                                                                                                                                                                                                                                             |
| `Shape`     | `contains`                                                                                                                                                                                                                                                                                           |

**`Vector4` mirrors `Vector3` except where four dimensions have no counterpart:**

- The zero vector is **`zero`, not `identity`**: `Quat` is an alias of `Vector4` and `Quat.identity`
  is the identity *rotation* `(0, 0, 0, 1)`, so two members named `identity` holding different values
  would be picked wrong. `Vector4.w` is that same value in its role as a basis vector.
- **`Vector4.copy` defaults `w` to `1`, not `0`** — the identity rotation and a homogeneous *point*
  are the same four numbers, so `Vector4.copy(vector3)` lifts a position into homogeneous
  coordinates and `Vector4.copy({})` is `Quat.identity`.
- **There is no `Vector4.slerp`.** `Quat.slerp` handles the double cover; a second, subtly different
  one would only ever be reached by mistake.
- **`Vector4.random` is uniform on the unit 3-sphere** (Shoemake), which for a unit quaternion is a
  uniformly distributed random rotation, not four independent random components.

`Vector4.project` is the perspective divide — `xyz / w`, dropping `w` — that `Matrix4.transform`
leaves to the caller: the clip-space-to-NDC step, where a direction (`w = 0`) has no projection and
the infinities that come back say so rather than being clamped.

**`Matrix3` and `Matrix4` hold transposes of each other, deliberately.** A `Matrix3` on disk is nine
floats whose triples are the *rows* of a column-vector rotation matrix
([RENDERER.md §2](../refs/RENDERER.md#matrices-upload-transposed-and-matrix3transform-is-the-odd-one-out));
a `Matrix4` here is four `Vector4` **columns**, `w` being the translation, so `Matrix4.toArray` is a
straight concatenation and lands column-major — `uniformMatrix4fv` with `transpose = false`, or four
consecutive `mat4` attribute locations. `Matrix4.fromRotationTranslation` transposes on the way in,
which is what makes `Matrix4.multiply(a, b)` apply `b` first where `Matrix3.multiply(a, b)` read
against the file applies `a` first, and `Matrix4.push(stack, child)` compose `parent * child` where
`Matrix3.push` reads the other way. Nothing on disk is a 4x4 — joints, hardpoints and parts all
carry a `Matrix3` and a `Vector3` — so `Matrix4` has no `read`/`write` pair, only
`toArray`/`fromArray`.

**Splines come in three kinds, all at unit spacing.** `hermite` takes its tangents; `catmullRom`
derives them from the neighbours, half of `next − previous` at each knot, and `Vector3.catmullRom`
is the same per component, with `catmullRomTangent` the derivative for a path's heading.
`naturalSpline` solves for the tangents instead, so the curve is continuous to the second
derivative with none at either end; it returns one `CubicSegment` per gap, which `cubicAt`
evaluates over that gap's own [0, 1]. Retail evaluates all of these in single precision, in its own
operation order, so a consumer reproducing its output exactly keeps its own copies and uses these
for everything else.

**`Quat.squad`** is spherical quadrangle interpolation. `Quat.squadControl` gives each key's inner
control from its two neighbours, through `Quat.log` and `Quat.exp`, which take a unit quaternion to
half its angle along its axis and back. Neither folds hemispheres, so a caller wanting the short
way round puts each key on its predecessor's side first. `Quat.invert` holds for any non-zero
quaternion, where `Quat.conjugate` inverts only a unit one.

**`Ray.sphere` and `Ray.hull` answer with a `RaySpan`**, the stretch of the ray's whole line inside
the solid, in units of `direction`, and leave what counts as a hit to the caller: a `min` below 0
means the origin is inside, and a span wholly below 0 lies behind it. A hull is points and
triangles wound as `generateConvexHull` winds them.

**`Frustum.fromMatrix` reads the six planes off a projection** (Gribb and Hartmann), or off a
view-projection for a frustum in world space, and `Frustum.classify` places a `BoundingSphere`
against them. It is the generic test; a renderer matching a particular engine's culling has that
engine's own rules to follow.

**Projections and view matrices come in both hands**, named rather than switched by a flag, since a
project picks one convention and keeps it. Each `…RH` is its `…LH` mirrored in z: the camera looks
down its own −Z as GL's own convention does, `near` and `far` stay positive distances, and
`lookAtRH` is `lookAtLH` turned half about up. Both land on GL's −1..1 depth range, the only one
WebGL2 has.

**A `Shape` is a solid in world space**: a `center`, an `orientation` (a unit `Quat`, absent on a
sphere) and its dimensions, all non-negative. Cylinder and ring stand on their local y axis, and
`height` is the full length, as a box's `size` is full edge lengths. Nothing here knows a `[Zone]`:
which axis a file's `size` names, how `rotate` becomes a `Quat` and what part of a zone counts as
inside are the consumer's, who builds the shape.

**`Shape.contains(outer, inner)` is exact**, surfaces touching counting as inside, for every pair
but one. A convex outer contains a solid exactly when it contains its hull, and every hull here is
the hull of a few *affine balls* — points for a box's corners, discs for a cylinder's ends, the solid
itself for a sphere or ellipsoid — so each test is one of three questions asked of those balls:

- **Box:** how far each reaches along the six face normals, in closed form.
- **Sphere and ellipsoid:** scaled to the unit sphere, the farthest point of each from the origin.
  That is a trust-region problem whose dual is a convex function of one variable; its minimum is
  bracketed and bisected, and every value on the way is an upper bound, so an inexact answer can only
  err towards "does not fit".
- **Cylinder:** the slab along the axis, as for a box, then the farthest point from the axis — the
  sphere question with the axis component dropped.

A **ring** is its outer cylinder minus a hole, and nothing touching the hole fits. For a convex
inner that is a distance between the hole's axis and the inner's projection onto the ring's plane,
found by GJK on the support mapping. A ring inside a ring may clear the hole through its own, and
does exactly when the outer's hole lies within the inner's — **decided only for parallel axes**. A
tilted ring whose hull reaches into the outer's hole answers `false` even where its own hole would
make room. An outer with a zero dimension contains nothing.

