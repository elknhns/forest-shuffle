# Forest Shuffle Online

An async-first, self-hostable Forest Shuffle client.

## Current slice

Registered players can host a public or private table, invite 1 to 4 others, and play a complete base-game match with automatic scoring. The server applies every rule and only sends each player their own hand; browsers poll for the other players' moves.

Not implemented yet: the Alpine, Woodland Edge, and Exploration expansions, and guest play. Promotional cards are intentionally excluded.

- `src/game/engine` holds the rules as pure functions: `applyAction(state, playerId, action)` returns the next state.
- `src/game/match-store.ts` stores that state and appends every action to `game_events`.
- `src/app/games/[inviteCode]` is the waiting room and the board.
- `src/app/games/[inviteCode]/forest-3d` draws a player's forest in 3D with three.js, for display only. Its models are generated in code. The detailed ones are baked into `public/models`: after changing a recipe in `forest-3d/detailed`, run `npm run models:bake`. In development, `/model-gallery` shows them up close, and `/model-gallery?forest=wolf,chaffinch,sapling` fills its whole forest with the species you want to watch.

Official card artwork and text are not included. The UI is designed to accept assets that the operator has permission to use.

## Run locally

```sh
cp .env.example .env.local
docker compose up -d database
npm install
npm run dev
```

Apply every migration once Postgres is healthy:

```sh
for migration in db/migrations/*.sql; do
  psql "$DATABASE_URL" -f "$migration"
done
```

## Quality gates

```sh
npm test
npm run typecheck
npm run build
```
