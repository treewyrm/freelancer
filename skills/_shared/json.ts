/**
 * JSON for data the game stores as `float32`.
 *
 * A `float32` widened to a double prints as noise — `0.1149425283074379` for what was written as
 * `0.11494253`. {@link stringify} prints the shortest decimal that rounds back to the same
 * `float32`, so a value read, printed, parsed and written again comes back bit for bit, and a person
 * editing it sees the number they would have typed. It is lossless only for data written back as
 * `float32`, which is every number in a UTF payload.
 *
 * JSON has no infinities or NaN; they print as the strings `"Infinity"`, `"-Infinity"` and `"NaN"`,
 * and {@link toNumber} reads them back.
 */

/** The shortest decimal that rounds to the same `float32`, as a double; integers pass through. */
export function shortest(value: number): number {
  // Integers float32 holds exactly print short already; FLT_MAX is an integer too, and does not.
  if (Math.fround(value) !== value || (Number.isInteger(value) && Math.abs(value) < 2 ** 24))
    return value
  for (let precision = 1; precision <= 9; precision++) {
    const candidate = Number(value.toPrecision(precision))
    if (Math.fround(candidate) === value) return candidate
  }
  return value
}

/** `JSON.stringify` with `float32` numbers shortened and non-finite numbers as strings. */
export function stringify(value: unknown, indent: number | string = 2): string {
  return JSON.stringify(
    value,
    (_, item: unknown) => {
      if (typeof item !== 'number') return item
      if (!Number.isFinite(item)) return String(item)
      return shortest(item)
    },
    indent,
  )
}

/** A number from JSON, accepting the three strings {@link stringify} writes for non-finite ones. */
export function toNumber(value: unknown, where: string): number {
  if (typeof value === 'number') return value
  if (value === 'Infinity') return Infinity
  if (value === '-Infinity') return -Infinity
  if (value === 'NaN') return NaN
  throw new TypeError(`${where}: expected a number, got ${JSON.stringify(value)}`)
}
