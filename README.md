# Forest Shuffle 3D

An async-first, self-hostable Forest Shuffle client.

## Current slice

Anyone can create a room with one click, without an account, and share its link or code. While waiting, the host sets the seats, who can join and the time per turn; and gives open seats to bots; then 2 to 5 players play a complete base-game match with automatic scoring. The server applies every rule and only sends each player their own hand; browsers poll for the other players' moves.

The 3D world fills the screen, and the hand, scores and log float above it. Everybody explores freely while a player thinks; once a move is made, every camera follows it together. Snow covers the islands as winter cards turn up. The third one ends the game in a blizzard, after which all forests are counted group by group. Every forest can also be read as cards, which is what browsers without WebGL show.

Not implemented yet: the Alpine, Woodland Edge, and Exploration expansions. Promotional cards are intentionally excluded.

- `src/game/engine` holds the rules as pure functions: `applyAction(state, playerId, action)` returns the next state.
- `src/game/match-store.ts` stores that state and appends every action to `game_events`.
- A guest is a row in `users` without an email address. Registering turns that guest into an account, and signing in moves their rooms to the account.
- A turn with a time limit ends when somebody next looks at the game, because nothing runs in the background. Whoever ran out of time draws two cards.
- A bot is a guest whom nobody can sign in as, marked in `game_players`. `src/game/engine/bot.ts` chooses its moves from the same view a player in its seat would get. It also only plays while somebody looks at the game.
- `src/app/games/[inviteCode]` is the waiting room and the board; `src/app/learn` explains the game.
- `src/app/components/misty-forest.tsx` is the home page's forest: a random one that follows the rules (`src/game/random-forest.ts`) and grows card by card.
- `src/app/games/[inviteCode]/forest-3d` draws every player's forest in 3D with three.js, each on its own rock island in a misty canyon, for display only. Its models are generated in code. The detailed ones are baked into `public/models`: after changing a recipe in `forest-3d/detailed`, run `npm run models:bake`. In development, `/model-gallery` shows them up close, and `/model-gallery?forest=wolf,chaffinch,sapling` fills its whole forest with the species you want to watch. Add `players=4` to see that many islands.

The photos on bark, ground and rock (`public/textures`) are made from [Poly Haven](https://polyhaven.com) textures, which are CC0: `bark_brown_02`, `cliff_side`, `forest_leaves_02` and `forest_leaves_03`. The Low graphics level does without them.

Official card artwork and text are not included. The UI is designed to accept assets that the operator has permission to use.

## Run locally

```sh
cp .env.example .env.local
docker compose up -d database
npm install
npm run dev
```

Apply every migration once Postgres is healthy. An existing database needs the ones added since it was set up, at present up to `008`:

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
