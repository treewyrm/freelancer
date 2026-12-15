# Retail data

The retail install as it bears on the format layer: where the corpus is, what is in it, how
faithfully each module reproduces it, which files are not Freelancer's, and what has been measured.
Per-format detail stays in the module documents, each with its own **Corpus** chapter; this is the
index across them.

Every number here comes from a sweep of the install and the suites assert them back through the
readers. They are regression tests: a number that stops matching means the reader drifted, not that
the number needs updating.

## The corpus

`src/corpus.ts` looks for a Freelancer `DATA` directory at `$FREELANCER_DATA`, falling back to
`~/Downloads/Freelancer/DATA`, and every `corpus.test.ts` suite skips itself with a reason when
neither exists. The rest of the test suite never depends on retail data being present.

The install is Freelancer with the 1.1 patch, the version every mod builds on. The patch replaces
`common.dll`, `server.dll`, `content.dll`, `FLServer.exe`, `RemoteClient.dll` and `DALib.dll` whole
(file version 1.0.1254.11). Every other binary and all of `DATA` are 1.0's, byte-identical (file
version 1.0.1223.11), so no figure here depends on the patch. The addresses in `docs/` are 1.1's.
They moved from 1.0's on 2026-11-14, when `server.dll`'s base went from `0x6dd0000` to `0x6ce0000`
and `content.dll`'s from `0x6f90000` to `0x6ea0000`.

Three sweeps:

- `list(...extensions)` / `raw(...extensions)` — everything under `DATA` matching an extension,
  case-insensitively. `load(...extensions)` is the same sweep with each file parsed as a UTF tree.
- `glob(from, pattern)` — a glob under any root, which the text formats need: both INI encodings
  come back from one pattern, the scene scripts are spread across `SCRIPTS`, `MISSIONS` and
  `RANDOMMISSIONS`, and `EXE` is outside the `DATA` tree.
- `executables` — the `EXE` directory.

Two directories outside `DATA` matter:

- **`EXE/`** — `freelancer.ini`, `dacom.ini`, `dacomsrv.ini`, the three plain-text INIs and the only
  place `@include` appears; `newplayer.fl` and `mpnewcharacter.fl`, the two starting-state saves,
  read and written by `./ini/save`; and the seven resource DLLs every `ids_name` and `ids_info`
  resolves into. See [RESOURCE.md](../modules/RESOURCE.md).
- **`DLLS/`** — holds only `BIN/content.dll`, the game-logic library, whose resources are a version
  block and nothing else. The resource numbers do not resolve here.

`DATA/FONTS/rich_fonts.ini` is outside any module's remit: its `[TrueType]` section is the table an
infocard's font index means, its `[Style]` section the named styles a card is rendered in. See
[RDL.md](RDL.md).

## What is in it

|                                      | Count                  |
| ------------------------------------ | ---------------------- |
| `.ini` files under `DATA`            | 1,252                  |
| — BINI (signature `BINI`)            | 1,251                  |
| — plain text                         | 1 (`initialworld.ini`) |
| `.ini` files under `EXE`             | 3, all plain text      |
| `.fl` files under `EXE`              | 2, one of them masked  |
| BINI version values seen             | `1`, in all 1,251      |
| Sections                             | 70,250                 |
| Distinct section names (case-folded) | 256                    |
| Properties                           | 511,556                |
| Values                               | 876,034                |
| — of type boolean (`0x0`)            | **0**                  |
| `.thn` files under `DATA`            | 1,506, all compiled    |
| — in the symbolic form               | 1,151                  |
| — in the numeric form                | 355                    |
| Scene script constants               | 442,599                |
| Identifier reads                     | 155,259, over 55 names |
| Scene entities                       | 41,250                 |
| Scene events                         | 50,785                 |
| Resource DLLs under `EXE`            | 37, all readable       |
| — libraries Freelancer loads         | 7                      |
| Resources in those seven             | 6,653                  |
| — `RT_STRING` blocks                 | 1,334                  |
| — `RT_HTML` infocards                | 5,307                  |
| String slots (16 per block)          | 21,344, 13,121 filled  |

Distribution of the INI data by directory:

| Directory               | `.ini` files |
| ----------------------- | ------------ |
| `UNIVERSE`              | 706          |
| `SOLAR`                 | 239          |
| `MISSIONS`              | 155          |
| `FX`                    | 34           |
| `COCKPITS`              | 33           |
| `AUDIO`                 | 26           |
| `EQUIPMENT`             | 17           |
| `INTERFACE`             | 15           |
| `RANDOMMISSIONS`        | 7            |
| `SHIPS`                 | 5            |
| `SCRIPTS`, `CHARACTERS` | 3 each       |
| `FONTS`                 | 2            |
| root                    | 7            |

The asset side, each figure the module document's:

|                                | Count         | Document                                  |
| ------------------------------ | ------------- | ----------------------------------------- |
| `.cmp` / `.3db` models         | 1,852         | [RIGID.md](../modules/RIGID.md)           |
| Meshes                         | 2,178         | [VMESH.md](../modules/VMESH.md)           |
| Mesh groups                    | 22,416        | [VMESH.md](../modules/VMESH.md)           |
| Mesh references                | 8,792         | [VMESH.md](../modules/VMESH.md)           |
| Constraint records             | 14,412        | [COMPOUND.md](../modules/COMPOUND.md)     |
| Animation channels             | 143,679       | [ANIMATION.md](../modules/ANIMATION.md)   |
| `.sur` files / parts           | 798 / 1,365   | [SURFACE.md](../modules/SURFACE.md)       |
| Collision faces                | 177,824       | [SURFACE.md](../modules/SURFACE.md)       |
| Material libraries / materials | 1,429 / 7,525 | [MATERIAL.md](../modules/MATERIAL.md)     |
| Texture libraries / textures   | 1,417 / 6,869 | [TEXTURE.md](../modules/TEXTURE.md)       |
| Deformable models / bones      | 204 / 9,456   | [DEFORMABLE.md](../modules/DEFORMABLE.md) |
| `.ale` files / effects         | 596 / 1,213   | [ALCHEMY.md](../modules/ALCHEMY.md)       |
| Voice banks / waveforms        | 109 / 23,995  | [AUDIO.md](AUDIO.md)                      |
| RIFF/WAVE files, banks included | 25,695       | [WAVE.md](../modules/WAVE.md)             |
| State graphs                    | 10, in one file | [STATEGRAPH.md](../modules/STATEGRAPH.md) |

## Round-trip fidelity

What each module reproduces when a retail file is read and written back. Writing is a fixed point
everywhere — what is written reads back identical and writes again to the same bytes — which is the
weaker guarantee that holds where byte-exactness does not.

The UTF asset modules:

| Module     | Byte-exact                                                                               | What cannot round-trip                                                                                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Material   | all 7,525 materials                                                                      | file order inside a material: the writer emits the authored order (6,569 files), not the case-insensitive sorted order a second tool used (956)                                   |
| Deformable | all 204 models                                                                           | nothing of its own — see the constraint residue below                                                                                                                             |
| Texture    | 4,447 DirectDrawSurfaces, both cubemaps, 12 animated textures, 629 of 2,400 Targa chains | 1,668 colour-mapped chains (palette not carried), 102 16-bit (expansion to 24 does not invert), 1 declaring attribute bits — all come back larger with the same pixels            |
| Alchemy    | 596 effect files, less the two cases opposite                                            | `Pair` record order (146 files); the empty string has two retail encodings and the writer emits one (2 files) — both authoring residue, links and values identical either way     |
| Animation  | 143,679 channels, less the exception opposite                                            | 55 keyframes whose source data is out of encoding range                                                                                                                           |
| Compound   | —                                                                                        | every constraint record leaves stack residue past the terminator of its two 64-byte name fields — all 9,096 deformable and all 5,316 rigid records. `writeConstraints` zero-fills |
| Surface    | 574 of 781 files                                                                         | this writer emits ledges in tree order where IVP emits terminal ones first; a type-5 hull's `id` is a derived offset and is reassigned                                            |
| Audio      | every one of the 23,995 payloads                                                         | the container: `Directory` repacks it smaller and regenerates timestamps, so no bank matches retail byte for byte                                                                 |
| Wave       | all 25,695 waveforms, the six pad bytes past the RIFF size included                      | nothing                                                                                                                                                                           |

The text formats and the resource DLLs:

| Layer                                   | Result                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| BINI → interim → BINI                   | **Byte-exact, 1,251 of 1,251**                                                       |
| BINI → interim → text → interim → BINI  | **Byte-exact, 1,251 of 1,251**                                                       |
| text → interim → text                   | Fixed point over all 1,252 files                                                     |
| save body → unmasked → save body        | **Byte-exact**; the mask is its own inverse over the exact bytes                     |
| save → interim → save                   | Fixed point over both `.fl` files                                                    |
| THN bytecode → interim → text → interim | **Exact** over all 1,506 scripts                                                     |
| THN typed → interim → typed             | **Identity** over all 1,506                                                          |
| THN interim → typed → interim           | Fixed point; 3 of 1,506 are exact and 72 more differ only in how numbers are spelled |
| DLL → resources → DLL                   | **Exact** over all 37 DLLs in `EXE`                                                  |
| resources → `.rsrc` section             | **Byte-identical to retail**, 5 libraries of 7 exactly, 2 as a strict prefix         |

The INI figures are the interim model's, measured through both encodings — there is no row above it
because there is nothing above it here. BINI dictionary emission order is derivable, so re-emitting
the corpus under that rule reproduces every file; what else carries the round trip out through text
and back is in [INI.md](../modules/INI.md#round-trip).

Details and the reasoning behind each gap live in each module's **Corpus** chapter.

## Measured facts and what they pin

Each decided a design position. The position is in the linked document; the number is here.

| Measurement                                                        | Value                                                     | Pins                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Boolean-typed values in retail                                     | 0 of 876,034                                              | Writer never emits type `0x0`; a boolean is the *string* `true` — [INI.md](../modules/INI.md#booleans-do-not-occur)                                                                                                                         |
| Files re-emitted byte-exactly from the derived dictionary order    | 1,251 of 1,251                                            | Dictionary order is derivable; nothing needs preserving out-of-band — [INI.md](../modules/INI.md#round-trip)                                                                                                                                |
| Largest BINI dictionary                                            | 64,492 bytes (`AUDIO/story_sounds.ini`)                   | The uint16 ceiling is ~1 KiB away, so names-first is load-bearing — [INI.md](../modules/INI.md#the-uint16uint32-hazard)                                                                                                                     |
| Bytes above `0x7F` in any BINI dictionary                          | 0                                                         | The dictionary is ASCII; only the text path needs windows-1252 — [INI.md](../modules/INI.md#bini-form)                                                                                                                                      |
| Files repeating a section name                                     | 156                                                       | Sections are an ordered list, never a map — [INI.md](../modules/INI.md#the-document-model)                                                                                                                                                  |
| Most-repeated property                                             | `[Loadout] equip` ×16,074                                 | Repeated properties are ordered lists — same                                                                                                                                                                                                |
| Zero-value properties                                              | 1,063                                                     | The document model must allow arity 0 — same                                                                                                                                                                                                |
| Pairs written both bare and with a value                           | 4, one of them boolean                                    | A bare property is a value left out and reads as `true`; a written value is honoured — [INI.md](../modules/INI.md#how-the-game-reads-a-value)                                                                                               |
| Section / property names spelled more than one way                 | 6 / 32                                                    | Every lookup folds case — [INI.md](../modules/INI.md#case)                                                                                                                                                                                  |
| String-typed values that parse as a number                         | 0 of 424,320                                              | The tag is the token's shape, not the field's type — [INI.md](../modules/INI.md#the-tag-is-the-tokens-shape-not-the-fields-type)                                                                                                            |
| Resource DLLs / the one `[Resources]` omits                        | 7 / `resources.dll` at index 0                            | Missing it shifts every `ids_name` by 0x10000 — [RESOURCE.md](../modules/RESOURCE.md#the-id-space)                                                                                                                                          |
| All-hole `RT_STRING` blocks, all in `OfferBribeResources.dll`      | 141 of 232                                                | A rewrite carries a vacant block; nothing in a string map can reproduce one — [RESOURCE.md](../modules/RESOURCE.md#strings-and-cards)                                                                                                       |
| `JUST` elements preceding the text they align                      | 1,756 of 1,756                                            | Alignment is read as each line is emitted and persists, so placement never comes into play — [RDL.md](RDL.md#just-is-read-when-a-line-is-emitted)                                                                                           |
| Largest `TRA` mask in retail                                       | never `0xFFFFFFFF`; commonest is `1`                      | Unmasked bits keep their value, so the merge has three terms — [RDL.md](RDL.md#tra-merges-and-unmasked-bits-keep-their-current-value)                                                                                                       |
| Packed `TRA` triples written in decimal                            | 9,369 of 9,369                                            | Signed, because `wcstol` clamps above `0x7FFFFFFF` — [RDL.md](RDL.md#attribute-values-are-signed-decimal)                                                                                                                                   |
| THORN globals registered / retail scripts read                     | 73 / 55, with **none read that is not registered**        | The vocabulary is closed, so an unrecognized identifier reads `nil` — [THORN.md](THORN.md#the-registry-is-closed)                                                                                                                           |
| THORN globals registered twice                                     | 1 — `HARDPOINT`, as 8 then 1                              | Last write wins, so `type = HARDPOINT` cannot reach the entity value — [THORN.md](THORN.md#entity-types)                                                                                                                                    |
| Object types named in `common.dll` / bits unclaimed                | 28 flags plus `NONE` / 2                                  | `[Solar] type` and `[Ship] type` share one bitfield — [ENGINE.md](ENGINE.md#object-types)                                                                                                                                                   |
| `[Solar] type` / `[Ship] type` values set                          | 321 over 14 spellings / 115 over 7                        | One of the 14 is `waypoint` lowercase, which is how the fold is known — [ENGINE.md](ENGINE.md#object-types-1)                                                                                                                               |
| `hp_type` values set / distinct names / registered                 | 1,350 / 61 / 63                                           | Closed the same way THORN's is; nothing set is unregistered — [ENGINE.md](ENGINE.md#hardpoint-types-1)                                                                                                                                      |
| `[Zone] shape` values set                                          | 5,769 over 5 of the 6 registered                          | `RING` ×8, all written `ring`; only `MESH` is never used — [ENGINE.md](ENGINE.md#zone-shapes-1)                                                                                                                                             |
| `[Zone] property_flags` set / bits outside the 23 named            | 835 over 41 words / **0**                                 | The one vocabulary with no table and no literal — [ENGINE.md](ENGINE.md#zone-property-flags-1)                                                                                                                                              |
| Distinct property names in the data / matched by no binary         | 1,375 / **105**, 16,131 uses                              | Keys the authoring pipeline emitted and the engine ignores — [ENGINE.md](ENGINE.md#the-105-keys-nothing-reads)                                                                                                                              |
| Section names / section-property pairs in retail                   | 280 / 2,222, of which 110 unread                          | The full enumeration — [SECTIONS.md](SECTIONS.md)                                                                                                                                                                                           |
| Pairs added from the binaries that retail never writes             | 522 across 283 sections                                   | `dispersion_angle` on `[Gun]` and the rest of the class chain — [SECTIONS.md](SECTIONS.md)                                                                                                                                                  |
| Call-site segmentation corroborated, by boundary source            | 31% from exports / **94%** from call targets              | Every address a direct `call` targets is a function start — [SECTIONS.md](SECTIONS.md#function-boundaries-come-from-call-targets-not-exports)                                                                                               |
| Matched sections read positionally rather than by name             | 12 of 35, 11 sharing one handler                          | `[MsnShipSave]` accepts a sequence; no key is ever compared — [SECTIONS.md](SECTIONS.md#sections-the-engine-matches-that-retail-never-contains)                                                                                             |
| Matched sections that are **obsolete**                             | 10, nine from `RoomData.cpp`                              | Header matched only to warn and skip; no property read by design — same                                                                                                                                                                     |
| Property names with a declared value shape                         | 542 of 799                                                | The accessor names the type and index — [SECTIONS.md](SECTIONS.md#declared-value-shapes)                                                                                                                                                    |
| Names read differently in different sections                       | 11 genuine of 20 varying                                  | The other 9 vary only by scan truncation — [SECTIONS.md](SECTIONS.md#the-same-name-is-not-always-read-the-same-way)                                                                                                                         |
| Declared shape against recorded type                               | 315 exact / 176 coerced / **4 neither**                   | Declared is what the engine wants, recorded is what the file holds — [ENGINE.md](ENGINE.md#declared-shapes-against-recorded-types)                                                                                                          |
| Archetype classes recovered from the call graph                    | 29 exports, 28 distinct bodies                            | No RTTI, but a virtual override calls its base — [SECTIONS.md](SECTIONS.md#what-each-archetype-class-reads)                                                                                                                                 |
| Section-to-class binding confirmed by the dispatcher's constructor | 30 of 34, 2 absent, **2 corrected**                       | `[Ship]` direct, `[Solar]` via its `EqObj` base — [SECTIONS.md](SECTIONS.md#which-class-consumes-which-section)                                                                                                                             |
| `INI_Reader` matcher call sites / argument resolved                | 1,309 / 1,303 (99.5%)                                     | Yields 799 keys and 208 sections — [ENGINE.md](ENGINE.md#call-site-resolution)                                                                                                                                                              |
| `Freelancer.exe` `.text` entropy / standard prologues              | 7.98 / **0**, against 6.46 in the DLLs                    | Retail's executable is SafeDisc-wrapped (`stxt774`, `stxt371`); only `.rdata` is statically readable — [ENGINE.md](ENGINE.md#method-2--disassemble-the-call-sites)                                                                          |
| Alchemy instance references resolved, case-sensitive vs folded     | 5,505 / 2,814                                             | Alchemy is the one module that hashes case-sensitively — [ALCHEMY.md](../modules/ALCHEMY.md#hashing)                                                                                                                                        |
| Voice bank entries matching `getObjectId`, folded                  | 23,995 of 23,995; 0 unfolded, 0 by `getResourceId`        | The bank hashes an INI nickname, not a UTF resource name — [AUDIO.md](AUDIO.md#the-hash-1)                                                                                                                                                  |
| Odd final `data` chunks with no pad byte                           | 13,086 of 13,092; the other 6 pad past the RIFF size      | The writer pads between chunks only, and the bytes outside the RIFF size are kept — [WAVE.md](../modules/WAVE.md#layout)                                                                                                                  |
| MP3 waveforms whose `trim` + `fact` fits the decoded frame count   | 25,570 of 25,615                                          | The game's slice is read from the DLLs, and the data agrees with it — [WAVE.md](../modules/WAVE.md#what-the-game-plays)                                                                                                                   |
| `vertexEnd` inclusive in mesh groups                               | 22,416 of 22,416                                          | Treating it as exclusive drops the last vertex of every group — [VMESH.md](../modules/VMESH.md#mesh-group)                                                                                                                                  |
| Wireframe indices read as relative rather than absolute            | 718 of 718 groups disjoint; 717 collide the other way     | `vertexStart` is a base offset, not the smallest index — [VMESH.md](../modules/VMESH.md#wireframe-indices-are-relative)                                                                                                                     |
| Deformable `Index` matching directory position                     | 9,456 of 9,456                                            | The bone table is ordered, so `Index` is derived on write — [DEFORMABLE.md](../modules/DEFORMABLE.md#bones-are-a-table-not-just-a-tree)                                                                                                     |
| Costume seams naming a hardpoint a body offers                     | 156 of 156, on 137 of which points hang                   | A detached bone states the host hardpoint it seats on, and the game links it by that name — nothing is hardcoded — [COSTUME.md](COSTUME.md#the-seam-is-a-detached-bone-linked-like-any-other) |
| Names a child shares with a body, on its root or a detached bone   | 20,544 of 20,544 over every pairing                       | The game's join walk never has a link refused — [COSTUME.md](COSTUME.md#corpus) |
| Bodies seating a head's neck seam exactly                          | 60 bodies × 60 heads, 25 × 33, 3 × none                   | Two rig families; the game poses the seam from the child's own frame, so a mismatched pairing opens at rest — [COSTUME.md](COSTUME.md#the-seam-frame-is-per-rig-family-and-the-game-shows-it) |
| `Point_bone_first` equal to the running sum of `Point_bone_count`  | 1,220 of 1,220 meshes                                     | The game slices cumulatively and never reads it — [DEFORMABLE.md](../modules/DEFORMABLE.md#skinning) |
| Collision face adjacency derived from the triangles alone          | 177,824 of 177,824                                        | `opposites` is fully determined, and the winding with it — [SURFACE.md](../modules/SURFACE.md#what-the-derivations-reproduce)                                                                                                               |
| Pierce indices derived the same way                                | 151,761 of 177,824                                        | The rest are ties broken in an order the compact ledge does not record — same                                                                                                                                                               |
| Surface mass centre and radius derived from the hulls              | 1,365 of 1,365 parts                                      | IVP's `insert_radius_in_compact_surface`, reproduced — same                                                                                                                                                                                 |
| Surface deviation byte derived exactly                             | 1,349 of 1,365                                            | The other 16 sit on a step and the truncation falls the other side — same                                                                                                                                                                   |
| Rotation inertia derived exactly                                   | 2,067 of 4,095 components                                 | Retail's figure predates the hull decimation, so the file is not what it was measured from — [SURFACE.md](../modules/SURFACE.md#todo)                                                                                                       |
| — the same, on parts whose hull encloses no volume                 | **84 of 84**, uniform across the axes                     | The degenerate fallback is exactly right; 92 retail parts ship a uniform inertia and the game takes it — same                                                                                                                               |
| — derived against MAXLancer's `0.2 × radius²`, per component       | 3,590 of 4,095 closer / retail's own mean ratio **0.137** | A constant wrong by 46% at the median ships in working mods, which bounds how much the residual gap matters — same                                                                                                                          |
| Leaf node sphere and box derived from the hull                     | 9,111 of 9,111 / 9,110 box triples                        | Truncate-then-step-past, and the union of children's *quantized* boxes — [SURFACE.md](../modules/SURFACE.md#what-the-derivations-reproduce)                                                                                                 |
| Retail hulls rebuilt from their own vertices, and convex           | 5,234 of 5,234 rebuildable                                | Visibility must be tested against every standing face, not the active ones — [SURFACE.md](../modules/SURFACE.md#regenerating-the-corpuss-own-hulls)                                                                                         |
| — holding three points or fewer, so no tetrahedron exists          | 3,843 of 9,111                                            | A hull generator cannot make retail's flattest hulls, and says so rather than guessing — same                                                                                                                                               |
| Alchemy transform headers in retail                                | 2, across all 5,590 transforms                            | One order, the DLL's default, and a curve byte of `0x00` or `0x80` — [ALCHEMY.md](../modules/ALCHEMY.md#transform-headers-never-vary)                                                                                                       |
| Alchemy keyframe intervals that are not 1 wide                     | 9,322 of 9,324                                            | Hermite tangents are per unit of key and must be scaled — [ALCHEMY.md](../modules/ALCHEMY.md#tangent-intervals)                                                                                                                             |

## Quirks a sweep will hit

Resolving a path once it is read — case folding, separator translation, which file the load order
reaches — is not covered here; nothing in this package opens a file.

| Quirk                                           | Where                                                                                  | Detail                                                                                                                         |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| The one text data file                          | `initialworld.ini`                                                                     | Also pads numbers with **U+00A0**, not spaces                                                                                  |
| A section commented out by its name             | `EXE/freelancer.ini`                                                                   | `[;Display]` — a section named `;Display`                                                                                      |
| `=` inside a section name                       | `INTERFACE/keymap.ini`                                                                 | `[keymap=1.1]`                                                                                                                 |
| A space inside a section name                   | `SOLAR`                                                                                | `[Exclusion Zones]`                                                                                                            |
| A space inside a property name                  | `MISSIONS/M12/m12.ini`                                                                 | `[Trigger] system St02`                                                                                                        |
| A purely numeric property name                  | `UNIVERSE/SYSTEMS/IW01/iw01.ini`                                                       | `[Object] 260800`                                                                                                              |
| Stray zero-value properties                     | `FX/fuse_br_battleship.ini`, `FX/fuse_ku_gunship.ini`, `INTERFACE/BASESIDE/navbar.ini` | `ONLY`, `age_fire`, and `mesh` / `behavior` / `event` ×14                                                                      |
| `@include`                                      | `EXE/dacom.ini`                                                                        | Opens with `@include FL_Dev.ini`, which retail does not ship. `dacom.dll` honours the directive and skips a missing file without a word                                                       |
| One extension, two encodings                    | `EXE/newplayer.fl`, `EXE/mpnewcharacter.fl`                                            | Only the first is masked; the second is plain text INI full of `%%NAME%%` placeholders                                         |
| U+00A0 padding again                            | `EXE/newplayer.fl`                                                                     | 12 bytes of it, on four `locked_gate` lines — the same authoring habit as `initialworld.ini`                                   |
| A property name that is punctuation             | `FX/effects_explosion.ini`                                                             | `[Effect] :` = a row of `=` signs — a separator line written without a comment marker                                          |
| An id compiled to an integer                    | `UNIVERSE/SYSTEMS/LI0*`, `IW0*`, `INTRO`                                               | `[Zone] attack_ids = 18, 22`, where Bretonia writes `br01_2` — one `lane_id` reference, two tags                               |
| A constraint naming an absent part              | `trade_turret01.cmp`                                                                   | `arrangeByConstraints` drops it and assembles the rest                                                                         |
| A material name with no terminator              | `SOLAR/SUNS/sun.sph`                                                                   | `M0` is exactly the four bytes `none`; the file grows by one byte on rewrite                                                   |
| A `.sur` with no signature                      | 17 of 798                                                                              | An older layout the reader rejects rather than misreads — [SURFACE.md](../modules/SURFACE.md#files-that-predate-the-container) |
| A mesh reference resolving outside its own file | `INTERFACE/**`                                                                         | 530 references into `INTERFACE/interface.generic.vms`, which the game loads unprompted                                         |
| A system file with no `[Background]`            | `UNIVERSE/SYSTEMS/` Li05, Bw03, Bw05, Ew02, St01, St02, St03, St02c                    | 8 of 54. The loader resets the sky only on reaching the header (`Freelancer.exe` `0x553c04`), so these keep the previous system's — [SECTIONS.md](SECTIONS.md#background) |
| A key written twice to the same value           | `UNIVERSE/SYSTEMS/BW10/bw10.ini`                                                       | `[Background] nebulae` twice, both `starsphere_Bw10.cmp`                                                                       |
| Asteroid-field sections in a system file        | `UNIVERSE/SYSTEMS/LI02/li02.ini`                                                       | A stray `[Field]` and `[AsteroidBillboards]`; the system loader skips both                                                     |
| References that resolve nowhere                 | `SOLAR/stararch.ini`                                                                   | `bw05_sun1 lens_glow = blue_lens_glow` and `bw05_sun2 lens_glow = sm_red_lens_glow`; no such `[lens_glow]` exists, so neither sun draws one |
| References that resolve nowhere                 | `SOLAR/solararch.ini`                                                                  | `shape_name` `NNM_SM_COMMUNICATIONS` ×34, `NNM_SM_ROCK_ASTEROID` ×27, `NNM_SM_NAVBUOY` ×12 and `NNM_SM_MPLATFORM` ×1 have no file in `INTERFACE/NEURONET/NAVMAP/NEWNAVMAP/SPACEOBJECTS`, so those archetypes draw no nav-map icon — [SECTIONS.md](SECTIONS.md#solar) |
| A sky with no star layer                        | `UNIVERSE/SYSTEMS/` Br04, Bw10, Ew01, Ew05, Ew06, Ku06, St03b                          | 7 of the 46 `[Background]`s name only `nebulae`, so they draw no star model at any detail — [SECTIONS.md](SECTIONS.md#background) |
| A nickname defined twice                        | `SOLAR/stararch.ini`                                                                   | `[star_glow] orange3_starglow` and `[spines] orange2_spines`; the game takes the first — [SECTIONS.md](SECTIONS.md#star) |
| A nickname defined twice                        | `MISSIONS/pilots_population.ini`, `MISSIONS/pilots_story.ini`                          | `[JobBlock] job_escort_a` and `prisoner_job`, with different bodies; `[JobBlock] story_job_gunboat_b` and `[Pilot] MSN11_Nomad_Rheinland_Light_Fighter`, identical. Which copy wins is not traced |
| References that resolve nowhere                 | `UNIVERSE/SYSTEMS/LI01/li01.ini`, `SHIPS/loadouts.ini`, `MISSIONS/npcships.ini`, `MISSIONS/pilots_story.ini` | `parent = Li01_space_police_dmg_1` ×2; `cargo = *_ammo` ×8, three goods no `[Good]` declares; `pilot = destroyer_default` ×2; `gun_id = story_gun_capship_msn10_bundschuh` |
| Starting locks on ids no object has             | `initialworld.ini`                                                                     | Six `npc_locked_gate` ids: `St01_to_Li05_hole` and back, and the Ew01↔Li01 and Li04↔Bw05 holes, none of which is built |
| Room files no base names                        | `UNIVERSE/SYSTEMS/EW06/BASES/ROOMS`                                                    | `ew06_02_bar.ini` and `ew06_02_planetscape.ini` |
| A base file naming another base                 | `UNIVERSE/SYSTEMS/EW06/BASES/ew06_02_base.ini`                                         | `[BaseInfo] nickname = Hi01_01_Base`; harmless, since the base file's `nickname` is discarded |
| A texture no listed library holds               | `FX/SPACE/space_ale.ini`                                                               | `[VisEffect] puffdust` lists `fx\miningship.txm`; its `.ale` draws `dust1`, which that library holds, and `dust2`, which only `UNIVERSE/HEAVENS/heavens.txm` holds |
| A texture that resolves only by accident        | `FX/SPACE/space_ale.ini`                                                               | `[VisEffect] motionblur_dust`, the `[Dust] spacedust = Dust` of every system file, lists no `textures`. Its `.ale` draws `planetflare`, which only `FX/planetflare.txm` holds, so it resolves only where another effect has loaded that library: Li01 has a `radioactivedust_blue` zone that lists it, St01 has nothing that does. Whether the game ever lacks it is open, since engine and weapon effects list it too |

The 1,506 `.thn` files are not INI — all are compiled Lua 3.2, and hold no functions and no control
flow, only `duration`, `entities` and `events`. See [THN.md](../modules/THN.md). Two of their own quirks:

| Quirk                          | Where                               | Detail                                                                                                    |
| ------------------------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Two export forms               | 355 scripts, mostly `SCRIPTS/STORY` | Numbers where the other 1,151 use identifiers — `type = 9` for `type = SCENE`, `up = 1` for `up = Y_AXIS` |
| Arrays stored as a `1..n` hash | the same 355                        | 76,447 tables; the same table to Lua, a different instruction in the bytecode, and preserved as written   |

Both forms are in live use — 275 of the 355 are named by INI data, from the same properties that
name the symbolic ones. See [THN.md](../modules/THN.md#both-export-forms-are-in-live-use).

## openFLAME leftovers

Five retail files carry trees from openFLAME, the engine behind Digital Anvil's earlier
*Conquest: Frontier Wars*. They share the UTF container with Freelancer and nothing else: the game
cannot load them and no module interprets their content. `EQUIPMENT/prop_equip.ini` does name the
four `.3db` files, as the `rtcprop_hardware_no_*` props, but nothing else mentions those nicknames.
**Find them, skip them, do not implement them.**

| File                                               | Root nodes                          | Content                                                                                       |
| -------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `EQUIPMENT/MODELS/HARDWARE/no_cargo_extender.3db`  | `openFLAME 3D N-mesh`, `Rigid body` | Pre-VMesh geometry, plus a nested `Material library` and `Texture library`                    |
| `EQUIPMENT/MODELS/HARDWARE/no_invulnerability.3db` | same                                | same                                                                                          |
| `EQUIPMENT/MODELS/HARDWARE/no_key.3db`             | same                                | same                                                                                          |
| `EQUIPMENT/MODELS/HARDWARE/no_power_boost.3db`     | same                                | same                                                                                          |
| `SOLAR/BLACKHOLE/bh_flute4.pte`                    | `Particle Event`, `Rigid body`      | `particle1.Def`, an `Animation library`, a paletted `Texture library`, `Scale`, `PointExtent` |

The four `.3db` files are openFLAME end to end — their root holds `Exporter Version` and the two trees,
and no Freelancer geometry at all. `bh_flute4.pte` is the only `.pte` in the data.

### The vocabulary is the marker, not the extension

openFLAME geometry is `Vertices` / `Edges` / `Normals` / `Face groups` (a space, where Freelancer
writes `Face_groups`) over `Object vertex list`, `Face vertex chain` and `Face D-coefficient`. Its
materials key on `Material identifier` and nest `Ambient` / `Diffuse` / `Specular` / `Transparency`
directories each with a `Map` subdirectory, where a Freelancer material holds only flat property
files. Its textures are `Palette 8 bit` with `Image indices` and `Palette RGB 888`. `Rigid body`
wraps `Mass properties` and either an `Extent tree` or, in the `.pte`, an `Extent data` /
`Bounding volume` pair.

None of these names occurs in a Freelancer-authored asset.

### Every reader already yields nothing, deliberately

`readVMeshLibrary` reads an openFLAME root as an empty library. `readTextures` and `readMaterials`
come back empty because both libraries are nested inside the openFLAME tree rather than sitting at
the file root where those readers look. `readTexture` returns `undefined` on a paletted entry rather
than guessing. Nothing throws.

The two paletted texture forms nest oppositely, so neither reader can assume the other — see
[TEXTURE.md](../modules/TEXTURE.md#openflame-paletted-entries). [MATERIAL.md](../modules/MATERIAL.md) covers the nested
library, and [COMPOUND.md](../modules/COMPOUND.md#where-the-records-come-from) the shared joint lineage, the one
place the two engines genuinely overlap.

### `FX/MISC/tlrtube.3db` is not one of them

Its vocabulary is Freelancer's own and it carries no openFLAME marker. It is residue of
`FxMeshAppearance`, an unfinished Freelancer feature that crashes the game when a particle spawns
for that appearance. Its mesh is a [TriMesh](../modules/RIGID.md#trimesh), which `./rigid` reads.
The crash is now traced: `Freelancer.exe`'s mesh factory builds the path `fx\misc\%s.3db` but
formats it from an empty string rather than `MeshApp_MeshName`, the load fails, and `alchemy.dll`
calls into the mesh it never got. So the path pattern says this file is exactly what `MeshName`
`TLRtube` was meant to load. Full argument in
[RIGID.md](../modules/RIGID.md#fxmisctlrtube3db-is-not-an-openflame-leftover).

## TODO — what is pending in the game

Questions the corpus cannot answer, because the answer is a behaviour rather than a byte. Each
module document carries its own `TODO` section with the full argument and the experiment. Everything
listed reads, writes and round-trips today; the reader picks the reading that cannot go visibly
wrong, and the open question is which is right.

| Question                                                                                                                          | Where                                                                | Experiment                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| The five unnamed property hashes — what each does is read out of `alchemy.dll`; their names are not in it                         | [ALCHEMY.md](../modules/ALCHEMY.md#todo)                             | None in the game; a name can only come from outside the binary                                            |
| A `Bt` or `Et` slot asking for UV1 on a mesh with one coordinate set                                                              | [MATERIAL.md](../modules/MATERIAL.md#todo)                           | Remove the `Bt` slot of a detail material on a one-set mesh and compare                                   |
| `DDSCAPS_ALPHA` on a cubemap — format-driven or always                                                                            | [TEXTURE.md](../modules/TEXTURE.md#todo)                             | Write an opaque cubemap and load it                                                                       |
| Whether a character's mesh ever reaches `rendcomp.dll`'s `TriMesh`, the one reader of `Edge_angles`                               | [DEFORMABLE.md](../modules/DEFORMABLE.md#todo)                       | Delete them from one of the two files                                                                     |
| What a weighted seam the host does not seat looks like — the binary destroys its bone                                             | [COSTUME.md](COSTUME.md#todo)                                        | Put a head with a weighted `hp_upper torso` seam on a body without one                                    |
| What reads `HpLeftConnect` and `HpRightConnect` — on every hand's root, named by no binary                                        | [COSTUME.md](COSTUME.md#what-reads-hpleftconnect-and-hprightconnect) | None designed; held equipment is the guess                                                                |
| How close a `.sur`'s `rotationInertia` has to be                                                                                  | [SURFACE.md](../modules/SURFACE.md#todo)                             | Rewrite a `pod_*` debris file with the derived value, then with `0.2 × radius²`, and shoot it             |
| Whether a scene sound's `start_time` counts from the decoded start or from past `trim`                                            | [WAVE.md](../modules/WAVE.md#todo)                                   | Start one bank line at `start_time` 0 and at its `trim` in milliseconds, and compare the onsets           |
| What the 4-byte gap and header bytes 19–20 of a compiled `.thn` hold                                                              | [THN.md](../modules/THN.md#todo)                                     | **Read Lua 3.2's `ldump.c`/`lundump.c` first** — probably not a game question at all                      |
| What `STOP` = 21 and `STOP_IK` = 22 are for outside the `action` slot — as actions they are dropped, and `START` = 23 is an alias | [THORN.md](THORN.md#todo)                                            | None left in a script; only a host reading the globals could use them                                     |
| Whether `PROPERTY_ANIM`, `ADD_PATH` and `LOOKAT_ENTITY` do anything                                                               | [THORN.md](THORN.md#todo)                                            | Same shape; a `nil` result would say they are vestigial                                                   |
| Whether an attached effect is drawn on its attach's frame of the same step                                                        | [THORN.md](THORN.md#todo)                                            | Attach an effect to a moving ship's hardpoint and compare the flame with the hull frame by frame          |
| Whether a rewritten `resources.dll` loads with no entry point                                                                     | [RESOURCE.md](../modules/RESOURCE.md#todo)                           | Replace it with a rewritten one and start the game                                                        |
| Whether a library at `LANG_NEUTRAL` resolves — the game asks for language 0 at every lookup                                       | [RESOURCE.md](../modules/RESOURCE.md#todo)                           | Write a library at `LANG_NEUTRAL` and see whether its strings resolve                                     |
| Whether the resource code page field is read at all                                                                               | [RESOURCE.md](../modules/RESOURCE.md#todo)                           | Change it and observe; expected to be invisible                                                           |
| What object-type values 0–3 and `HpAttachmentType` 0–3 are                                                                        | [ENGINE.md](ENGINE.md#todo)                                          | Both enums start at 4; no string reaches the low values                                                   |
| Whether `MOON`, `BLACKHOLE` and `ASTEROID` do anything as a `[Solar] type`                                                        | [ENGINE.md](ENGINE.md#todo)                                          | Named, never set; `MOON` only withholds effect lights (`0x539b6c`)                                        |
| Which of `attack_subtarget_order` and `attack_preference` takes which values                                                      | [ENGINE.md](ENGINE.md#todo)                                          | `content.dll` has no table; emission order puts one run beside both                                       |
| Whether a `TriMesh` draws in game                                                                                                 | [RIGID.md](../modules/RIGID.md#todo)                                 | Name `FX/MISC/tlrtube.3db` as a solar's `DA_archetype` and fly to it                                      |
| Whether the 105 unread keys are really inert                                                                                      | [ENGINE.md](ENGINE.md#todo)                                          | Change `faction_weight` in a zone and watch population; 5,611 uses ride on it                             |
| What matches the 651 keys that have literals but no `is_value` call site                                                          | [ENGINE.md](ENGINE.md#todo)                                          | Partly answered — `[LightSource]` is `get_name_ptr` plus `stricmp`; a reading problem, not an in-game one |

One that looks like it belongs here does not. Cylinder joint animation is **impossible**, not
unimplemented — a cylinder needs 2 floats, no combination of the channel type bits comes to 2, and
`engbase.dll` has no player for two
([ANIMATION.md](../modules/ANIMATION.md#why-cylinder-joints-cannot-be-animated)).

Three animation questions are **closed** by reading `engbase.dll`: whether the engine decodes an
event channel (its codec does, but the loader skips every `Event map`), whether it clamps a joint to
its range (revolute and prismatic, on every set), and whether a `Pris` joint applies its `offset`
(it does) — [ANIMATION.md](../modules/ANIMATION.md#the-event-bit-0x08),
[ANIMATION.md](../modules/ANIMATION.md#the-range-is-enforced),
[COMPOUND.md](../modules/COMPOUND.md#position-and-offset).

Three infocard questions are **closed** by reading `common.dll`: alignment persists across `PARA`,
the `TRA` word has no live bits above the colour — negative masks are forced by `wcstol` — and
content after `POP` is drawn, because `PUSH` and `POP` only move a defaults stack —
[RDL.md](RDL.md#closed-questions).

Three more are **closed** by reading the binaries. `event_flags` on `START_MOTION` is `engbase.dll`'s
play flags — 1 backwards, 2 loop, 4 bounce, 128 keep what is beneath (`0x66126e0`) —
[THORN.md](THORN.md#event-properties). And texture flag bits 4–7 are one field, the slot's UV set,
not a wrap mode: `shading.dll` takes `field − 4` as the set when the field is at least 4, so bit 6 is
its base and bit 4 picks UV1 (`0x6eb1512`, `0x6eb1630`) — [MATERIAL.md](../modules/MATERIAL.md#texture-flags).
And `@include` is honoured: `dacom.dll` parses the named file in place and skips a missing one
silently (`0x65b1ecd`, `0x65b18da`) — [INI.md](../modules/INI.md#text-form).

---

[UTF.md](../modules/UTF.md) · [VMESH.md](../modules/VMESH.md) · [COMPOUND.md](../modules/COMPOUND.md) · [RIGID.md](../modules/RIGID.md) ·
[ANIMATION.md](../modules/ANIMATION.md) · [SURFACE.md](../modules/SURFACE.md) · [ALCHEMY.md](../modules/ALCHEMY.md) ·
[TEXTURE.md](../modules/TEXTURE.md) · [MATERIAL.md](../modules/MATERIAL.md) · [DEFORMABLE.md](../modules/DEFORMABLE.md) ·
[INI.md](../modules/INI.md) · [THN.md](../modules/THN.md) · [THORN.md](THORN.md) · [RESOURCE.md](../modules/RESOURCE.md) ·
[RDL.md](RDL.md) · [AUDIO.md](AUDIO.md) · [WAVE.md](../modules/WAVE.md) · [STATEGRAPH.md](../modules/STATEGRAPH.md) · [ENGINE.md](ENGINE.md) · [SECTIONS.md](SECTIONS.md) ·
[COSTUME.md](COSTUME.md) · [RENDERER.md](RENDERER.md) · [MATH.md](../modules/MATH.md) ·
[ARCHITECTURE.md](ARCHITECTURE.md) · [VOCABULARY.md](VOCABULARY.md)
