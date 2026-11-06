# Explicit runtime states

Workflow state belongs to the component that performs its transitions. Mutually
exclusive modes use a named state or a discriminated union; timers, identities,
and resources needed by a mode live inside that variant. Public boolean queries
and snapshot fields are derived at the boundary.

| Owner                                  | States and transitions                                                                                                                                                                                                              |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GameServer` match lobby               | `waiting` → `countdown` → `running` → `completed`; losing queue members cancels a countdown; failure releases membership and disposes the lobby runtime. Only running/completed variants contain a runtime and start time.          |
| `GameInstanceRuntime`                  | `running` → `failed`; connected players have explicit `alive`/`dead` records, with an alive-since tick only while alive. Extraction retains its own completion lifecycle.                                                           |
| `GameClient` session                   | `stopped` → `preview` or `joining` → `ready`; ready owns player/world identity, joining owns the pending name. Migration replaces the ready identity; disconnect clears it.                                                         |
| `WsClient` transport                   | `disconnected` → `connecting` → `open` → `disconnected`; events and delayed deliveries must belong to the current socket. Native WebSocket readiness still gates actual I/O.                                                        |
| Client frame loop / server `TickClock` | `stopped` ↔ `running`; scheduled callbacks retain their loop identity so a stopped/replaced loop cannot reschedule itself.                                                                                                          |
| Renderer / `PixiAppHost`               | `uninitialized` → `initializing` → `ready`; concurrent callers share initialization, and failure returns to uninitialized for retry. App readiness and complete scene readiness are separate resource lifecycles.                   |
| `LaunchController`                     | `idle` ↔ `initializing`; only the current initialization attempt may start a connection. Session UI mode also drives Play/Connecting/Connected presentation.                                                                        |
| `SessionUiController`                  | Existing explicit `menu` / `connecting` / `playing` / `dead` modes are retained.                                                                                                                                                    |
| Lobby HUD                              | Wire timestamps are translated into `playground` / `waiting` / `countdown` / `running` by `getLobbyPhase`.                                                                                                                          |
| Chat / game-over UI                    | Chat is `closed` or `open` with its movement-suppression release. Game-over visibility is `hidden` / `win` / `lose`, with an explicit preserve-once close policy.                                                                   |
| `GameInputRouter`                      | Each hold is `idle` → `holding` → `fired` → `idle`; release, disconnect, and session exit cancel pending work. Repair also cancels when its original tower is no longer the nearby damaged tower.                                   |
| Held fire / attack pacing              | Input is `released` or `held` with a target; held-attack pacing is independently `ready` or `cooldown`.                                                                                                                             |
| HUD panels and storage                 | Crafting/inventory panels are `closed`/`open`; storage is `closed` or `open` with an entity ID. These remain independent panels so their existing combinations are preserved.                                                       |
| Inventory/chest interaction            | `idle` / `pressed` / `dragging` / `held`; inventory retains click selection on release, while storage releases its held item. Closing clears the interaction.                                                                       |
| Crafting interaction                   | Output drag is `idle`/`dragging`; recycle selection is `empty`/`hotbar`/`chest`; hover is `none` or a recipe with tile/preview surface.                                                                                             |
| Selection toast                        | Selection is `unseen`/`selected`; toast is `hidden`/`visible` and owns its label, color, and start time.                                                                                                                            |
| `ExtractionSystem`                     | `active` → `boarding` → `complete`; leaving the pad returns to active, comms failure enters locked with a reason and clears progress. Completion is derived from the state.                                                         |
| Day/night and waves                    | Existing named day/night phase is retained; the wave observer tracks that named phase rather than a previous-night boolean. The wave-seven boss latch is `pending`/`spawned`.                                                       |
| `GoalSelector`                         | `inactive` → `starting` → `active` → `stopping` → `inactive`; selection still stops all displaced goals before starting replacements.                                                                                               |
| Wandering / navigation                 | Wander is `stopped`/`waiting`/`moving`. Navigation is `unsampled`/`blocked`/`following`, with retry metadata attached to sampled results.                                                                                           |
| Target visibility                      | `visible`/`hidden`; hidden owns both target identity and the grace-period start tick.                                                                                                                                               |
| Jump attack                            | `idle` → `windup` → `airborne` → `land` → `cooldown` → `idle`; phase entry starts at tick zero, without negative counter sentinels.                                                                                                 |
| Boss and timed attacks                 | Named `cooldown`/`ready` and active warning/firing/finished modes replace timer/boolean combinations. Interrupting an attack discards active work.                                                                                  |
| Ranged strafing                        | `clockwise`/`counterclockwise`, each with its swap timer.                                                                                                                                                                           |
| Weapons                                | Attack readiness is `ready`/`cooldown`; ranged reload is independently `ready`/`reloading`. Katana chaining names the next sweep/stab step.                                                                                         |
| Tesla / firecracker / tripwire         | Tesla is `idle`/`expanding`; firecracker is `flying`/`impact_pending`/`split`; tripwire is `armed`/`triggered`.                                                                                                                     |
| Katana visual combo                    | `idle`/`attacking`/`carrying`/`recovering`; each variant owns only its phase-specific pose/timing information.                                                                                                                      |
| Other timed visuals                    | Shared `TimedAnimation` uses `idle`/`playing`/`finished` for attacks, damage flashes, and Tesla pulses. Finished retains duration for combo timing. Confusion is `inactive`/`active`; camera mode determines camera initialization. |
| Content registries                     | Bootstrap is `uninitialized`/`ready`; a registry is `mutable`/`frozen`.                                                                                                                                                             |
| Chat tokenizer                         | `text`/`quoted`/`escaped_text`/`escaped_quoted`; unfinished quoting or escaping rejects the command.                                                                                                                                |

The binary protocol and its timestamp/counter fields remain compatible. The
existing `board_timer` extraction wire label is produced from internal boarding
state. The legacy `chopper_incoming` wire alternative remains accepted, but the
server never enters it under the current direct-boarding extraction rules.

Independent facts, configuration toggles, collections, numeric simulation data,
cache invalidation/version markers, and lazy resources are not workflow phases.
Examples include entity `alive`, pressed keys, HUD visibility, debug settings,
spatial-cache dirty bits, and particle ages. Those retain their existing
representations; boolean API projections do not become a second stored state.

Validation covers countdown cancellation/restart, late migration, once-only match
notifications, reconnect isolation, startup failure/retry, hold cancellation,
click-versus-drag behavior, goal preemption, jump/beam/airstrike timing, visual combo
poses, command quoting/escaping, and the existing gameplay/protocol regressions.
