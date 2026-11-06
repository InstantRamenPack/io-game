# Dungeon runtime visuals

Implemented with native Pixi graphics, using the revised concepts as a style target and simplifying the detail to match village furniture and buildings.

- Staggered slate, bronze inlays, iron grilles, votive candles and small edge debris.
- Segmented wall caps and recessed tomb niches inside authoritative solid geometry.
- Overhead pillar caps, ember bowls, weapon workbenches, barrels, bones and throne.
- Dungeon reward crates appear as sealed reliquaries; their loot and break-to-open behavior are preserved.
- Gold piles removed from generation. Two sealed tombs replace the gold statues with the same collision footprint.
- World coordinates throughout; static art stays fixed during camera movement.

[Open screenshot gallery](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/index.html) · [Browser rendering measurements](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/browser-verification.json)

Art captures use an authoritative seed-1337 full observer snapshot in the actual client. Darkness is suppressed for inspection of entire rooms. The visibility capture uses the normal dungeon darkness overlay.

Validation: 351 focused rendering, cache, dungeon-runtime, collision and procedural-world tests; 11 content/registry tests; typecheck and production build. Live browser smoke covered preview, join, inventory, crafting, match start, movement, disconnect and reconnect.

## Entrance

![Entrance](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_entrance.png)

## Combat

![Combat](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_combat.png)

## Ossuary

![Ossuary](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_enemy_swarm.png)

## Relic vault

![Relic vault](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_treasure.png)

## Maze

![Maze](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_maze.png)

## Trap gallery

![Trap gallery](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_trap.png)

## Armory

![Armory](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_armory.png)

## Commander hall

![Commander hall](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_mini_boss.png)

## Boss sanctum

![Boss sanctum](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_boss.png)

## Dungeon visibility

![Boss room with normal dungeon darkness](/data/rayzhu/workspaces/io-game/design/ideal-world/dungeon-v2/runtime/dungeon_boss_visibility.png)
