/**
 * What every skill script does at its edges: refuse with a reason, insist on absolute paths, and
 * say where a file sits relative to the game's `DATA` folder, which is how every INI names a file.
 *
 * Not a skill: `_shared/` has no `SKILL.md`, so Claude Code does not list it.
 */
import { isAbsolute, sep } from 'node:path'

/** A refusal. One line on stderr, prefixed with the skill's name, and exit status 1. */
export function fail(skill: string, message: string): never {
  console.error(`${skill}: ${message}`)
  process.exit(1)
}

/**
 * The scripts run with the repository root as their working directory, so tsx can resolve `#/` to
 * `src/`. A relative path would then mean somewhere the user did not.
 */
export function requireAbsolute(skill: string, ...paths: (string | undefined)[]): void {
  for (const path of paths)
    if (path !== undefined && !isAbsolute(path)) fail(skill, `not an absolute path: ${path}`)
}

/**
 * A path as an INI names it: relative to the `DATA` folder it sits under, backslashed. `undefined`
 * when no segment of the path is `DATA`, in any case.
 */
export function dataPath(path: string): string | undefined {
  const segments = path.split(sep)
  for (let i = segments.length - 1; i >= 0; i--)
    if (segments[i]!.toLowerCase() === 'data') return segments.slice(i + 1).join('\\')
  return undefined
}

/** A name the game hashes and a file system stores: letters, digits, `_`, `-` and `.`. */
export const isPlainName = (name: string): boolean => /^[A-Za-z0-9_.-]+$/.test(name)
