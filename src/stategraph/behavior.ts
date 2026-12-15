/**
 * What a ship's AI can be doing, by the id that is its row and column in a {@link StateGraph}.
 *
 * The file has no names in it. These are the registry's in `common.dll` (`0x62d0bb0`–`0x62d1660`),
 * which {@link BEHAVIOR_NAMES} spells as the game does.
 */
export enum Behavior {
  /** No behaviour: the row a ship starts from. */
  Null = 0,
  /** Attack run: turn away, turn in, pass by. */
  Buzz = 1,
  Goto = 2,
  /** Stay behind a target. */
  Trail = 3,
  Flee = 4,
  /** Dodge, then break away. */
  Evade = 5,
  Idle = 6,
  Dock = 7,
  Launch = 8,
  InstantTradeLane = 9,
  Formation = 10,
  /** Capital ship movement. */
  LargeShip = 11,
  Cruise = 12,
  /** Attack run on a big target that is slow or stopped. */
  Strafe = 13,
  /** Goto or Follow, whichever the one being led allows. */
  Guide = 14,
  /** Engine kill: cut the engine and turn to the target. */
  Face = 15,
  Loot = 16,
  Follow = 17,
  /** Full reverse or a set thrust for a time, on order. */
  DrasticEvade = 18,
  FreeFlight = 19,
  Delay = 20,
}

/** The game's own name of each {@link Behavior}, indexed by its id. */
export const BEHAVIOR_NAMES: readonly string[] = [
  'NULL',
  'Buzz',
  'Goto',
  'Trail',
  'Flee',
  'Evade',
  'Idle',
  'Dock',
  'Launch',
  'InstantTradeLane',
  'Formation',
  'Large Ship (move)',
  'Cruise',
  'Strafe',
  'Guide',
  'Face',
  'Loot',
  'Follow',
  'DrasticEvade',
  'FreeFlight',
  'Delay',
]
