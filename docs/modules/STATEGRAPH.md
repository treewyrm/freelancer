# State graphs

`DATA/AI/state_graph.db` — how a ship's AI chooses what to do next. It is a plain text file of ten
21 × 21 tables of weights. Nothing in it says what a row or a column is; those names are in
`common.dll`.

**A row is what the ship is doing, a column is what it might do next, and the number is how likely
the change is.** `weights[Behavior.Evade][Behavior.Buzz] = 0.85` says that a ship done evading will
usually make an attack run.

## File

```
state_graph_count 10
behavior_count 21

FIGHTER
LEADER

0.00 0.50 0.00 0.00 0.05 0.50 …    21 weights: the row of behavior 0
…                                  21 rows
```

`common.dll` reads it with `fscanf` (`0x62df5d0`), one word after another, so line breaks and the
spacing mean nothing.

- The two labels are skipped without being compared.
- **Any `behavior_count` but 21 and the game loads nothing.**
- The type is `ESCORT` if the word contains that, and `LEADER` otherwise.
- A name is read into 64 bytes with no limit. The writer refuses one that would overrun.

## Behaviors

The row and column ids, from the registry in `common.dll` (`0x62d0bb0`–`0x62d1660`). `Behavior`
has the ids and `BEHAVIOR_NAMES` the game's spelling.

| Id | Name                | What the ship does                                   |
| -- | ------------------- | ---------------------------------------------------- |
| 0  | `NULL`              | Nothing yet; the row a ship starts from              |
| 1  | `Buzz`              | Attack run: turn away, turn in, pass by              |
| 2  | `Goto`              | Flies to a place or an object                        |
| 3  | `Trail`             | Stays behind its target                              |
| 4  | `Flee`              | Runs                                                 |
| 5  | `Evade`             | Dodges, then breaks away                             |
| 6  | `Idle`              | Waits; where a ship lands when nothing else can run  |
| 7  | `Dock`              | Docks                                                |
| 8  | `Launch`            | Launches                                             |
| 9  | `InstantTradeLane`  | Uses a trade lane                                    |
| 10 | `Formation`         | Keeps its place in a formation                       |
| 11 | `Large Ship (move)` | Moves as a capital ship                              |
| 12 | `Cruise`            | Cruises                                              |
| 13 | `Strafe`            | Attack run on a big target that is slow or stopped   |
| 14 | `Guide`             | Leads another ship, by Goto or Follow                |
| 15 | `Face`              | Engine kill: at low speed, coasts and turns to a foe |
| 16 | `Loot`              | Collects loot                                        |
| 17 | `Follow`            | Follows an object                                    |
| 18 | `DrasticEvade`      | Full reverse or a set thrust for a time, on order    |
| 19 | `FreeFlight`        | The player's own flying                              |
| 20 | `Delay`             | Waits a set time                                     |

## The pick

`common.dll` `0x62d3158`–`0x62d3326`. From the current row, each column in turn:

1. **A weight of 0 drops the column.** The behavior is not even asked whether it can run.
2. The behavior is asked. It can answer *available*, and keeps its weight; *not now*, and drops out;
   or *must run*, and its weight becomes 1.
3. **If any weight is now exactly 1, that behavior is taken** with no draw. Where there are several,
   the highest id wins.
4. Otherwise one is drawn at random, in proportion to the weights left.
5. If nothing is left, the ship falls back to its default, which is Idle.

What follows for someone editing a graph:

- **Weights are relative within a row.** Two columns of 0.05 split evenly, as two of 0.5 do. A row
  does not have to add up to 1, and most of retail's do not.
- **1 is a command, not a high chance.** 0.99 leaves room for the rest of the row; 1 does not, as
  long as the behavior can run.
- **0 is a ban, even in an emergency.** A behavior that must run still needs some weight to be asked.
- **The behaviors decide as much as the table.** Trail offers itself only from behind a target and
  Evade only to a ship under threat, so the same row gives different odds at different moments.
- While a ship has an order to carry out, that order's column counts as 0.001 whatever the table
  says, so the order is what it does when nothing better offers.

A pick is made every 3 seconds unless the current behavior is busy, as soon as it finishes, and every
frame while Idle (`0x62d2dc3`–`0x62d3158`).

## Which graph a ship uses

`[NPCShipArch] state_graph` names one, always the `LEADER` of that name. A ship that joins a
formation as a follower changes to the `ESCORT` of the same name, and back when it leaves
(`content.dll`). So a new leader graph needs an escort twin.

**The player gets the first graph in the file, whatever it is called**: `common.dll` sets a
player's graph to number 0 (`0x62d28f5`). Retail puts the all-zero `NOTHING` there. Keep it first.

A `[Object]` in a system file picks one with `behavior`, and every retail one says `NOTHING`.

## API

### `./stategraph`

| Export                   | Kind      |                                                                               |
| ------------------------ | --------- | ----------------------------------------------------------------------------- |
| `Behavior`               | enum      | What a ship can be doing, by row and column id.                               |
| `BEHAVIOR_NAMES`         | const     | The game's name of each behavior, indexed by id.                              |
| `getStateGraph`          | function  | `(library, name, type = 'leader')`: the first match, the name without case.   |
| `readStateGraphLibrary`  | function  | `(data: ArrayBufferView): StateGraphLibrary`                                  |
| `StateGraph`             | interface | `name`, `type` and `weights[from][to]`.                                       |
| `StateGraphLibrary`      | type      | `StateGraph[]`.                                                               |
| `StateGraphType`         | type      | `'leader' \| 'escort'`                                                        |
| `writeStateGraphLibrary` | function  | `(library: Iterable<StateGraph>): BufferView`, in retail's layout.            |

```ts
import { Behavior, getStateGraph, readStateGraphLibrary } from '@treewyrm/freelancer/stategraph'

const library = readStateGraphLibrary(readFileSync('DATA/AI/state_graph.db'))
const fighter = getStateGraph(library, 'FIGHTER')

fighter.weights[Behavior.Buzz][Behavior.Evade] // 1: always evade after an attack run, if it can
```

## Corpus

One file of ten graphs, which writes back byte for byte. Every weight is a multiple of 0.05.

| Graph                         | Uses as `state_graph` | What it makes of a ship                                          |
| ----------------------------- | --------------------- | ---------------------------------------------------------------- |
| `FIGHTER` leader, escort      | 482                   | Alternates attack runs and evading; the escort re-forms first    |
| `TRANSPORT` leader, escort    | 106                   | No combat at all; the escort only keeps formation or flees       |
| `CRUISER` leader, escort      | 48                    | Moves as a capital ship; the escort keeps formation              |
| `GUNBOAT` leader, escort      | 22                    | Mostly strafes; the escort keeps formation                       |
| `NOTHING` leader              | 2                     | All zero: never leaves its default                               |
| `PLAYER` leader               | 0                     | All zero, and unused: players get `NOTHING`                      |

The 13 forced transitions, the only weights of 1:

| Graph                                  | From                          | To          |
| -------------------------------------- | ----------------------------- | ----------- |
| `FIGHTER` leader and escort            | Buzz                          | Evade       |
| `FIGHTER` escort                       | NULL                          | Formation   |
| `TRANSPORT`, `GUNBOAT`, `CRUISER` escort | NULL, Idle                  | Formation   |
| `CRUISER` leader                       | NULL, Goto, Idle, Large Ship  | Large Ship  |

No graph gives any weight to NULL, Idle, Cruise, Guide, DrasticEvade, FreeFlight or Delay. Idle is
reached as the fallback, and the rest only by an order or by the player.
