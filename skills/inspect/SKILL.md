---
name: inspect
description: Reads any Freelancer file and says what it holds — UTF assets (.3db .cmp .ale .mat .txm .vms .dfm .anm .sph), INI and compiled BINI, .fl saves, THN scene scripts, the resource DLLs (strings, infocards by id), RIFF/WAVE sounds, .sur collision surfaces and state_graph.db. Use when the user asks what is in a game file, what a model's meshes, materials, textures, hardpoints or LODs are, which effects or textures an .ale uses, to decompile a BINI or THN to text, to look up an ids_name/ids_info string, or before editing or building an asset from one.
argument-hint: <file> [--with companion] [--id N]
---

# Inspect a Freelancer file

Read-only: the script writes nothing. It reads the file with this library and prints a summary.

```sh
cd "${CLAUDE_SKILL_DIR}/../.." && node --no-deprecation --import tsx skills/inspect/scripts/inspect.ts \
  "/abs/path/file" [--json] [--tree] [--with "/abs/path/companion.mat"]... [--id N]
```

**Every path must be absolute**, because the script runs from the repository root, where tsx
resolves the library's `#/` imports to `src/`. If `node_modules/tsx` is missing there, tell the
user, and with their agreement run `npm ci` in that root first.

| File                       | What it prints                                                                    |
| -------------------------- | --------------------------------------------------------------------------------- |
| UTF (`.3db` `.cmp` …)      | Meshes (format, counts, groups by material), the part tree with LODs and hardpoints, materials and their texture slots, textures (size, format, levels), animation scripts and durations |
| `.ale`                     | Each effect's `effect_crc` and instance tree (`→` marks a target), unplaced nodes, every texture and particle effect it names |
| INI, BINI, `.fl`           | The document as text INI                                                          |
| `.thn`, compiled or source | The script as Lua source                                                          |
| Resource DLL               | String and infocard counts, local and global id ranges; `--id N` prints one       |
| `.wav`                     | Encoding, rate, length, and the slice the game plays                              |
| `.sur`, `state_graph.db`   | Parts with radius and points; the graphs by name and type                         |

## Options

- `--with <file>` (repeatable): a model's materials and meshes often live in a shared `.mat` or
  `.vms` beside it (`SHIPS/LIBERTY/li_playerships.mat` for `li_elite.cmp`). Pass it and the groups
  name their materials instead of printing CRCs.
- `--tree`: adds the raw UTF directory tree, long libraries cut short.
- `--json`: the same summary as JSON, numbers printed as the `float32` they are stored as.
- `--id N`: a DLL's string or infocard. Takes a local id, or a global id when `freelancer.ini`
  sits beside the DLL (`resources.dll` is library 0, then each `[Resources] DLL` from 1). A global
  id in another library is refused with the library it belongs to.

An infocard prints as its RDL markup. `docs/refs/RDL.md` says what the tags mean.

## Reading the result

A hash that prints as `0x…` is one the file does not carry the name for. Materials of a `.cmp`
usually need `--with`. A node CRC in an `.ale` printing as `unresolved` is a reference the game
would fail on. Any line starting `inspect:` is a refusal, with the reason.

The format behind each section is in `docs/modules/<MODULE>.md`: VMESH, RIGID, COMPOUND, MATERIAL,
TEXTURE, ALCHEMY, ANIMATION, INI, THN, RESOURCE, WAVE, SURFACE, STATEGRAPH. Go there when the user
asks what a value *means*, not just what it is.
