# Village runtime visuals

Native Pixi graphics adapted from the generated house and village concepts, with a simplified overhead style matching the dungeon.

- Warm plank floors, timber wall caps, real doorway thresholds and porches.
- Blue-and-linen beds, tabletop details and timber chairs.
- Striped produce stalls, canvas shelters, timber fences, sentry-platform tops and vehicle wrecks.
- Cross-braced loot crates and layered overhead tree canopies.
- Sandy paths following authored village lots, civilian planting beds, ground wear and a fortified landing pad.
- Existing collision, placement, loot and enemy rules are preserved. Tree canopy coverage retains the shared visibility radius.

[Open gallery](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/index.html) · [Browser checks and measurements](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/browser-verification.json)

Captures use the actual client renderer and an authoritative seed-1337 observer snapshot. Village overview captures use 0.65 scale and suppressed darkness for inspection. The night capture uses normal visibility. The XL house is a canonical-content showroom fixture because seed 1337 does not spawn that house type; it was added only to the offline QA snapshot.

Validation: 353 focused rendering, cache, dungeon, collision and world-generation tests; typecheck and production build. Live browser checks covered preview, join, inventory, crafting, match start, movement, disconnect and reconnect. Moving-camera checks confirmed that static ground and house floor geometry was not rebuilt.

## Civilian village

![Civilian village](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/village.png)

## Scavenger village

![Scavenger village](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/scavenger-village.png)

## Military village

![Military village](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/military-village.png)

## Fortified extraction

![Fortified extraction](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/fortified-extraction-village.png)

## Small house

![Small house](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/house_s.png)

## Medium house

![Medium house](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/house_m.png)

## Large house

![Large house](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/house_l.png)

## Extra-large house fixture

![Extra-large house fixture](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/house_xl.png)

## Night visibility

![Night visibility](/data/rayzhu/workspaces/io-game/design/ideal-world/village-runtime/village-night.png)
