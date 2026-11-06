# Fortified villages

The extraction village and one seeded high-danger (red) village per map now have a solid palisade enclosing the village with one 160-unit entrance. The red variant has four exterior guards; extraction has six. Guards use the normal enemy combat and aggro behavior.

The compound wall's five hitboxes are authoritative static geometry for collision, navigation, placement and combat occlusion. Buildings stay inside an inset perimeter and the exterior approach is cleared of trees. Fortification selection, dimensions and guard types are authored in `packages/shared/src/world/procedural-villages.json`.

Validation: generation completed for 256 seeds; regression tests sample the complete perimeter, verify the outside guards and test player-sized routes to loot or extraction. Captures below use the actual client with an authoritative seed-1337 snapshot; the two overviews use 0.46 scale for inspection.

## Red village

![Red village](/data/rayzhu/workspaces/io-game/design/fortified-villages/red-village.png)

![Red village entrance](/data/rayzhu/workspaces/io-game/design/fortified-villages/red-village-gate.png)

## Extraction

![Extraction](/data/rayzhu/workspaces/io-game/design/fortified-villages/extraction.png)

![Extraction entrance](/data/rayzhu/workspaces/io-game/design/fortified-villages/extraction-gate.png)
