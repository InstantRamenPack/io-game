# io-game

## Run project

[Install Bun](https://bun.sh), install dependencies with

```shell
bun install
```

then run the project with

```shell
bun run dev
```

In local development, name yourself "debug" to be invincible.

## Cloudflare and peer-to-peer play

`bun run dev` starts Vite and a local Cloudflare Worker for lobby discovery. On the hosted site, Cloudflare serves the Vite build and uses a Durable Object to allocate lobby codes, find open lobbies, and exchange WebRTC offers and answers.

The player who creates a lobby runs its simulation in a browser worker. Players use the same Play, Join Open Lobby, Join Code, Start Lobby, and Leave Lobby controls. Lobby state, chat, inputs, and snapshots travel over WebRTC data channels. A guest closes its signaling connection when admitted. If the host leaves or closes the tab, guests return to their local playground. WebRTC can use a Cloudflare TURN relay when a direct connection is unavailable.

To enable the fallback, create a [Cloudflare Realtime TURN key](https://developers.cloudflare.com/realtime/turn/generate-credentials/) and set `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` as Wrangler secrets on the `io-game` Worker. The lobby directory issues temporary per-peer credentials and rate-limits issuance. Without those secrets, local development and deployments use direct connections.

To deploy to the configured `io.rqmxn.dev` hostname, authenticate Wrangler with the Cloudflare account that owns `rqmxn.dev`, then run:

```shell
bun run deploy:cloudflare
```

At cutover, Wrangler can replace the existing DNS entry for `io.rqmxn.dev` with the Worker custom domain. Verify `/healthz` and a two-browser match on the custom domain before retiring the Render service. If a rollback is needed, restore the previous DNS target `io-game-k2o2.onrender.com`.
