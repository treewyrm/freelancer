# CLAUDE.md

**Isomorphic infrastructure library providing typed access to Freelancer's data** (Digital Anvil,
2003). The product is the type surface and the knowledge in `docs/` — what the bytes mean, not an
output format. Published as an ES module with many subpath exports, covering the binary **UTF**
containers, **INI** (text and compiled **BINI**), **THN** Lua 3.2 scene scripts, the **resource
DLLs** every `ids_name`/`ids_info` resolves into, the **RIFF/WAVE** files every sound is, and the
**state graphs** the AI picks its behaviors by.

**Status: format layer only.** Every module below reads and writes, and nothing above that: no
entry point interprets what a section *means* (`[Solar]`, `[Ship]`, `[Nebula]` are section names and
nothing more), and nothing walks `freelancer.ini` or the game's load order. Every count in `docs/` is
measured from the retail install and pinned back by the corpus suites; see
[RETAIL.md](docs/refs/RETAIL.md).

**Read [ARCHITECTURE.md](docs/refs/ARCHITECTURE.md) first** — commands, the three-layer model, the
six invariants, directory structure, documentation conventions, code style and the naming and shape
rules all live there rather than here.

## Entry points

**597 exports across 25 entry points.** Each doc's `## API` section is resolved from `src/` with
the TypeScript checker and checked by `src/api.test.ts` — a drifted table fails the suite, not just
a reader.

| Export path      | Exports | Doc                                          |
| ----------------- | ------- | --------------------------------------------- |
| `.`               | 12      | [UTF.md](docs/modules/UTF.md#hashing)        |
| `./utility`       | 30      | [UTF.md](docs/modules/UTF.md#utilities)      |
| `./math`          | 48      | [MATH.md](docs/modules/MATH.md)              |
| `./utf`           | 4       | [UTF.md](docs/modules/UTF.md)                |
| `./alchemy`       | 56      | [ALCHEMY.md](docs/modules/ALCHEMY.md)        |
| `./animation`     | 47      | [ANIMATION.md](docs/modules/ANIMATION.md)    |
| `./vmesh`         | 32      | [VMESH.md](docs/modules/VMESH.md)            |
| `./compound`      | 26      | [COMPOUND.md](docs/modules/COMPOUND.md)      |
| `./rigid`         | 31      | [RIGID.md](docs/modules/RIGID.md)            |
| `./surface`       | 32      | [SURFACE.md](docs/modules/SURFACE.md)        |
| `./texture`       | 41      | [TEXTURE.md](docs/modules/TEXTURE.md)        |
| `./material`      | 25      | [MATERIAL.md](docs/modules/MATERIAL.md)      |
| `./deformable`    | 22      | [DEFORMABLE.md](docs/modules/DEFORMABLE.md)  |
| `./ini`           | 13      | [INI.md](docs/modules/INI.md)                |
| `./ini/text`      | 4       | [INI.md](docs/modules/INI.md)                |
| `./ini/binary`    | 8       | [INI.md](docs/modules/INI.md)                |
| `./ini/save`      | 4       | [INI.md](docs/modules/INI.md)                |
| `./thn`           | 16      | [THN.md](docs/modules/THN.md)                |
| `./thn/text`      | 3       | [THN.md](docs/modules/THN.md)                |
| `./thn/bytecode`  | 4       | [THN.md](docs/modules/THN.md)                |
| `./thn/scene`     | 64      | [THN.md](docs/modules/THN.md)                |
| `./resource`      | 35      | [RESOURCE.md](docs/modules/RESOURCE.md)      |
| `./wave`          | 16      | [WAVE.md](docs/modules/WAVE.md)              |
| `./stategraph`    | 8       | [STATEGRAPH.md](docs/modules/STATEGRAPH.md)  |
| `./rdl`           | 16      | [RDL.md](docs/refs/RDL.md#api)               |

`./thn/scene` is deliberately not re-exported from `./thn`, so a consumer that wants the interim
model does not pull the vocabulary in with it. This table is the whole surface — a new entry point
is a new format, not a new subject.

## Skills

`skills/` holds Claude Code skills that build assets with the library, and `.claude-plugin/` makes
the repository the plugin that carries them. They are consumers: outside `src/`, outside the npm
package, free to touch the disk. See [ARCHITECTURE.md](docs/refs/ARCHITECTURE.md#structure).

| Skill                                    | Does                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| [inspect](skills/inspect/SKILL.md)       | Reads any game file and summarises it, every hash resolved where it can |
| [texture](skills/texture/SKILL.md)       | Texture library entries (Targa mip chains) from images                   |
| [item-icon](skills/item-icon/SKILL.md)   | An inventory/shop icon `.3db` from an image the user supplies            |
| [effect](skills/effect/SKILL.md)         | `.ale` ↔ an editable JSON spec, built and checked against ALCHEMY.md     |

Scripts shared between skills live in `skills/_shared/` (no `SKILL.md`, so not a skill).

## Reference docs

Not tied to one module's source: vocabularies, corpora, and consumer-facing mappings.

| Doc                                          | Covers                                                          |
| --------------------------------------------- | ------------------------------------------------------------------ |
| [VOCABULARY.md](docs/refs/VOCABULARY.md)     | The project's terms, one or two sentences each, linked to the docs |
| [THORN.md](docs/refs/THORN.md)               | The `./thn/scene` vocabulary: entities, events, properties         |
| [ENGINE.md](docs/refs/ENGINE.md)             | INI vocabularies the executables hardcode (`type`, `shape`, …)     |
| [SECTIONS.md](docs/refs/SECTIONS.md)         | Every section/property the engine reads, with its declared shape   |
| [RDL.md](docs/refs/RDL.md)                   | The markup every `ids_info` resolves to                            |
| [AUDIO.md](docs/refs/AUDIO.md)               | `DATA/AUDIO` voice banks                                            |
| [COSTUME.md](docs/refs/COSTUME.md)           | How the four `.dfm` files of a character join                      |
| [RENDERER.md](docs/refs/RENDERER.md)         | Mapping these structures onto a WebGL2 renderer                    |
| [RETAIL.md](docs/refs/RETAIL.md)             | The corpus, measurements, quirks, and every open question          |
| [ARCHITECTURE.md](docs/refs/ARCHITECTURE.md) | Commands, invariants, layering, structure, code style, naming      |
