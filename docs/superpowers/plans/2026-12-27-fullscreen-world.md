# Dunia 3D Layar Penuh: Rencana Pengerjaan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lobby dan game berlangsung di dalam satu dunia 3D layar penuh, dengan aksi yang ditonton bersama, musim dingin bertahap, dan hitung skor yang dianimasikan.

**Architecture:** Aturan game mencatat kejadian terstruktur; server menyensornya per pemain. Satu komponen `Room` menahan satu `ForestWorld` sepanjang lobby dan game, dan semua UI melayang di atasnya. Antrean "momen" menahan tampilan pada keadaan lama sampai adegannya diputar, jadi UI dan dunia 3D selalu sepakat.

**Tech Stack:** Next 15.5.27, React 19.1.1, Mantine 8, three 0.188.0, postgres 3.4.9, Vitest 3.2.4. Tidak ada dependensi baru.

**Spec:** [2026-12-27-fullscreen-world-design.md](../specs/2026-12-27-fullscreen-world-design.md). Angka, tabel aksi, dan gambar di sana mengikat; baca bersama rencana ini.

## Global Constraints

- Teks di layar berbahasa Inggris, sentence case, tanpa huruf kapital semua, tanpa "→" di tombol. Teks persis: `Points during the game`, `Shown`, `Hidden`, `Draw cards`, `Back`, `Cards view`, `3D view`, `Log`, `Winter n of 3`, `Winter is getting closer`, `Winter is almost here`, `Winter is here`, `One left`, `Skip`, `New room`, `View final boards`, `Replay`, `Back to results`.
- Kartu deck, sapling, isi tangan, dan total tersembunyi tidak pernah dikirim ke browser yang tidak berhak.
- Semua langkah game bisa dilakukan dengan keyboard dan tanpa WebGL.
- `prefers-reduced-motion`: tanpa kamera terbang, tanpa salju bergerak, langsung ke tabel skor.
- Game lama (state tanpa `spot`, `events`) tetap bisa dibuka dan diteruskan.
- Browser bertanya setiap 1 detik selama game terlihat. Giliran setelah sebuah aksi mendapat 5 detik tambahan.
- Beranda (`misty-forest.tsx`) dan `/model-gallery` memakai dunia 3D yang sama dan harus tetap jalan.
- `TODO(human)` di `src/game/engine/suggest-payment.ts` tidak disentuh dan tidak ditambah.
- Perintah cek, selanjutnya disebut **CEK**: `./node_modules/.bin/tsc --noEmit && ./node_modules/.bin/vitest run && ./node_modules/.bin/eslint .` tanpa galat.
- Port 3000 dan Postgres 5433 milik user tidak disentuh. Uji browser memakai port 3100 dan Postgres sementara di 5544, yang dihentikan setelahnya.
- Commit hanya di branch `feat/playable-base-game`, tanpa push. Pesannya diakhiri `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **Tab disembunyikan saat aksi berlangsung, lalu dibuka lagi:** tidak ada antrean panjang dan kamera tidak terkunci (Task 9, 10).
2. **3D gagal dimuat atau context WebGL hilang di tengah game:** kabut terbuka, tampilan kartu muncul, dan game bisa diteruskan (Task 4, 6).
3. **Deck habis sebelum winter ketiga:** game selesai tanpa badai dan langsung masuk hitung skor (Task 2, 13).
4. **Aksi ditolak atau waktu habis saat kartu sedang ditarik:** kartu kembali ke tangan, pesan terlihat, tidak ada yang tergantung di dunia (Task 7).
5. **Semua skor nol, atau seri:** bar tidak rusak (tanpa NaN) dan kemenangan dibagi (Task 13).

## Peta file

`R` = `src/app/games/[inviteCode]`, `W` = `R/forest-3d`, `G` = `src/game`.

| File | Tanggung jawab |
|---|---|
| `G/engine/forest-spots.ts` (baru) | Titik tanam: letak dan mana yang boleh dipakai |
| `G/engine/events.ts` (baru) | Tipe kejadian, pencatatan, sensor per pemain |
| `R/room.tsx` (baru) | Satu cangkang client untuk lobby dan game; pemilik dunia dan kabut |
| `R/room-panel.tsx` (dari `waiting-room.tsx`) | Panel lobby yang bisa dilipat |
| `R/game-table.tsx` (menggantikan `game-board.tsx`) | Alur giliran dan draft kartu |
| `R/top-bar.tsx`, `R/hand.tsx`, `R/log-panel.tsx`, `R/cards-view.tsx` (baru) | Overlay, satu tugas per file |
| `R/moments.ts`, `R/use-moments.ts` (baru) | Antrean adegan: logika murni, lalu hook |
| `R/winter-overlay.tsx`, `R/final-count.tsx`, `R/count-timeline.ts` (baru) | Teks winter dan badai; hitung skor |
| `W/camera.ts` (baru, dipisah dari `world.ts`) | Kamera bebas, terbang, terkunci saat adegan |
| `W/middle-island.ts`, `W/card-picture.ts`, `W/flying-cards.ts`, `W/snow.ts` (baru) | Pulau tengah; tekstur kartu; kartu terbang; salju |
| `W/graphics.ts`, `W/pacer.ts`, `R/graphics-panel.tsx` (baru) | Tingkat grafik; laju gambar dan Auto; menunya |
| `src/app/components/mist.tsx` (baru) | Kabut antarhalaman |

---

## Fase 1: aturan dan data

### Task 0: Titik awal

- [ ] **Step 1:** Jalankan CEK dan `./node_modules/.bin/next build`. Expected: lulus.
- [ ] **Step 2:** Commit seluruh pekerjaan yang belum di-commit (perombakan UI, dokumen desain, rencana ini): `feat: rework every screen and let guests play`. Periksa `git status` lebih dulu supaya tidak ada `.env` atau file sementara yang ikut.

### Task 1: Titik tanam

**Files:** Create `G/engine/forest-spots.ts`, `forest-spots.test.ts`. Modify `G/engine/{state,engine,view,parse-action,forest-layout,options}.ts`. Test juga `engine.test.ts`, `forest-layout.test.ts`.

**Interfaces — Produces:**
```ts
export const MAX_SPOTS = 396;                       // sebelas cincin tanpa sel gua
export function placeOf(spot: number): [x: number, z: number];
export function openSpots(taken: number[]): number[]; // urut spiral; [0] adalah pilihan bawaan
export function spotsOf(forest: Array<{ spot?: number }>): number[]; // tree.spot ?? indeksnya
// state.ts: ForestTree.spot?: number; GameAction play mendapat spot?: number
// view.ts: setiap TreeView yang dikirim berisi spot; options.ts: PlayOption.spots: number[] | null
```

`spot` adalah nomor sel pada spiral sarang lebah yang sudah ada di `forest-layout.ts` (pindahkan `spots`, `corner`, dan konstantanya ke file baru). Karena nomornya sama dengan urutan tanam lama, pohon lama tidak bergeser. Aturan `openSpots`:
- Hutan kosong: hanya `[0]`.
- Sel boleh kalau kosong, bukan gua, bersebelahan dengan sebuah **pohon**, dan cincinnya paling jauh satu di luar cincin sel spiral ke-`taken.length`.
- Sel tidak boleh kalau setelah diisi ada sel kosong yang tidak lagi terjangkau dari luar (flood fill enam arah; gua dihitung terisi).

Aturan ini sudah dicoba pada kode rumput yang sebenarnya: 40 hutan acak berisi 45 pohon, tidak ada tanah bolong, selalu ada minimal 5 pilihan.

- [ ] **Step 1: Tes gagal**
```ts
it("offers the old spiral first", () => { for (let n = 0; n <= 60; n += 1) expect(openSpots(range(n))[0]).toBe(n); });
it("never encloses bare ground", () => {
  // 10 seed × 45 pohon acak dari openSpots; flood fill dari luar dengan depthAt < 0 pada kisi 0.7
  expect(enclosedBareCells(forest)).toBe(0);
});
it("always leaves a choice", () => expect(openSpots(randomForest(seed, 45)).length).toBeGreaterThan(0));
it("keeps an old game's trees in place", () => expect(layoutForest(withoutSpots(8))).toEqual(layoutForest(withSpots(8, range(8)))));
// engine.test.ts
it("plants on the chosen spot", () => expect(play({ as: "tree", spot: 3 }).players[0].forest.at(-1)?.spot).toBe(3));
it("chooses the first open spot when none is given", () => …toBe(openSpots(taken)[0]));
it("refuses a spot apart from the forest", () => expect(() => play({ as: "tree", spot: 60 })).toThrow("Plant next to your forest"));
```
- [ ] **Step 2:** `./node_modules/.bin/vitest run src/game/engine` → FAIL.
- [ ] **Step 3:** Implementasikan. `parse-action.ts` hanya menerima bilangan bulat `0 ≤ spot < MAX_SPOTS`; selain itu `RuleError`. `layoutForest` memakai `placeOf(spotsOf(forest)[index])`; geser kecil (`STRAY`) mengikuti nomor sel.
- [ ] **Step 4:** CEK lulus. Commit `feat: let players choose where a tree grows`.

### Task 2: Kejadian terstruktur

**Files:** Create `G/engine/events.ts`, `events.test.ts`. Modify `G/engine/{state,engine,view}.ts`.

**Interfaces — Produces:**
```ts
type Origin = "deck" | "clearing";
export type GameEvent = { id: number; version: number; playerId: string } & (
  | { type: "plant"; cardId: string; as: PlayAs; treeId: string; payment: string[] }
  | { type: "reveal"; cardId: string }
  | { type: "draw"; cards: Array<{ cardId: string; from: Origin }>; timedOut: boolean }
  | { type: "cave"; count: number; from: "hand" | "clearing" }
  | { type: "winter"; stage: number });
export type EventView = /* sama, tetapi cardId pada plant dan draw: string | null */;
export function record(state: GameState, event: NewEvent): void; // menyimpan 40 terakhir
export function viewEvents(state: GameState, viewerId: string | null): EventView[];
// GameState: events?: GameEvent[]; nextEventId?: number; drawn?: Array<{cardId; from}>
// GameView: events: EventView[]
```

Aturan:
- `draw` dicatat sekali per pengambilan: kartu pertama menunggu di `state.drawn`, kejadiannya terbit bersama kartu kedua, atau langsung kalau hanya satu yang bisa diambil. Efek yang mengambil beberapa kartu juga satu kejadian.
- `winter` terbit sebelum `draw` yang memicunya. Dua winter berturut-turut pada versi yang sama menjadi satu kejadian dengan `stage` terakhir.
- Kalau game selesai saat kartu kedua dicari, `drawn` dibuang tanpa kejadian.

- [ ] **Step 1: Tes gagal**
```ts
it("reports two draws as one event", () => expect(events).toMatchObject([{ type: "draw", cards: [{ from: "deck" }, { from: "clearing" }], timedOut: false }]));
it("shows winter before the card that replaces it", () => expect(types).toEqual(["winter", "draw"]));
it("joins two winter cards found in a row", () => expect(events[0]).toMatchObject({ type: "winter", stage: 2 }));
it("ends without winter when the deck runs out", () => { expect(state.status).toBe("finished"); expect(types).not.toContain("winter"); });
it("marks a draw after time ran out", () => expect(events.at(-1)).toMatchObject({ type: "draw", timedOut: true }));
it("hides deck cards and saplings from the others", () => {
  // satu game acak penuh (seededRandom), diperiksa setelah setiap langkah
  expect(JSON.stringify(viewGame(state, other))).not.toContain(secretCardId); // tangan lain, sapling, dan kartu deck yang baru diambil
});
it("continues a game saved without events", () => expect(viewGame(oldState, "ana").events).toEqual([]));
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan. Kartu dari deck terlihat hanya oleh yang mengambil; sapling `null` untuk semua orang; pembayaran, kartu clearing, dan `reveal` terbuka.
- [ ] **Step 4:** CEK lulus. Commit `feat: report every move as an event without its secrets`.

### Task 3: Pengaturan poin, skor per kelompok, dan lima detik tambahan

**Files:** Create `db/migrations/006_points_setting.sql`. Modify `G/{room,room-settings,table-store,match-store}.ts`, `G/engine/{scoring,view}.ts`. Test: file `.test.ts` masing-masing.

**Interfaces — Produces:**
```ts
// RoomSettings.showPoints: boolean (bawaan true; field form "showPoints" = "shown" | "hidden")
export const scoreGroups = ["cave", "trees", "above", "below", "beside"] as const;
export type ScoreGroup = (typeof scoreGroups)[number];
// PlayerScore = { total: number; lines: ScoreLine[]; groups: Record<ScoreGroup, number> }
// PlayerView.score: { total: number; groups: Record<ScoreGroup, number> | null } | null
export function viewGame(state, viewerId, options?: { turnSecondsLeft?: number | null; showPoints?: boolean }): GameView;
export const SCENE_SECONDS = 5; // match-store.ts
```

Migrasi: `ALTER TABLE games ADD COLUMN IF NOT EXISTS show_points BOOLEAN NOT NULL DEFAULT true;` plus baris rollback.

- [ ] **Step 1: Tes gagal**
```ts
it("splits the total into groups", () => { for (const s of scoresOf50RandomForests) expect(sum(Object.values(s.groups))).toBe(s.total); });
it("counts butterfly sets above the trees", () => expect(score.groups.above).toBe(3)); // dua kupu-kupu berbeda
it("sends only totals during the game", () => expect(view.players[1].score).toEqual({ total: 12, groups: null }));
it("sends no points at all while they are hidden", () => expect(view.players.map((p) => p.score)).toEqual([null, null]));
it("sends every group once the game is over, also when hidden", () => expect(view.players[0].score?.groups).not.toBeNull());
it("refuses an unknown points setting", () => expect(() => parseRoomSettings(form({ showPoints: "maybe" }))).toThrow());
it("gives a turn after a move five seconds more", () => expect(secondsFor({ limit: 60, first: false })).toBe(65));
it("does not lengthen the first turn", () => expect(secondsFor({ limit: 60, first: true })).toBe(60));
```
`secondsFor` adalah fungsi murni yang ditarik keluar dari `saveGame`.
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan. Kartu set (kunang-kunang, salamander, kastanye) masuk kelompok sisi tempat kartunya berada; set kupu-kupu masuk `above`.
- [ ] **Step 4:** CEK lulus; jalankan 001–006 pada Postgres sementara, lalu 006 sekali lagi. Expected: tanpa galat. Commit `feat: let the host hide points during the game`.

---

## Fase 2: dunia sebagai layar

### Task 4: Kabut dan satu dunia per room

**Files:** Create `src/app/components/{mist.tsx,mist.module.css}`, `R/{room.tsx,room.module.css,room.test.tsx}`. Rename `R/waiting-room.*` → `R/room-panel.*`. Modify `R/page.tsx`, `src/app/layout.tsx`, `W/forest-scene.tsx`, `W/world.ts`, form Create room di beranda dan `/games`. Delete `R/lobby-refresh.tsx` (masuk ke `Room`).

**Interfaces — Produces:**
```ts
export function MistProvider({ children }): JSX.Element;       // di layout; membuka saat pathname berubah atau setelah 8 detik
export function useMist(): { cover(): Promise<void> };          // selesai setelah layar tertutup (500 ms; 0 kalau kurangi animasi)
export function Room(props: { table: TableSummary; user: SignedInUser | null; view: GameView | null; header: React.ReactNode }): JSX.Element;
// ForestScene: props tambahan onReady(): void, onUnavailable(): void, worldRef: RefObject<ForestWorld | null>
// ForestWorld: isReady dilaporkan lewat Handlers.onReady, setelah gambar pertama dengan semua model pulau yang dikunjungi
```

`Room` merender kabutnya sendiri sejak HTML pertama ("Growing the forest", "Entering CODE"), lalu membukanya pada `onReady` atau `onUnavailable`. Kalau keduanya tidak datang dalam 10 detik, kabut tetap dibuka, ke tampilan kartu. Kabut `MistProvider` berpenampilan sama, jadi pergantiannya tidak terlihat. `page.tsx` selalu mengembalikan `<Room key={inviteCode}>` untuk status menunggu dan aktif, di posisi pohon React yang sama.

- [ ] **Step 1: Tes gagal** (`room.test.tsx`, dunia di-mock)
```ts
it("keeps the same world when the host starts the game", () => { rerender(<Room {...withView} />); expect(createForestWorld).toHaveBeenCalledTimes(1); });
it("lifts the mist once the first picture is ready", () => { act(onReady); expect(mist).toHaveAttribute("data-parted", "true"); });
it("lifts the mist onto the cards when 3D cannot start", () => { …; expect(mist).toHaveAttribute("data-parted", "true"); expect(screen.getByRole("region", { name: "Cards view" })).toBeVisible(); });
it("folds the room panel", () => { click("Hide room panel"); expect(settings).not.toBeVisible(); });
it("only lets the host change the points setting", () => expect(screen.getByLabelText("Hidden")).toBeDisabled());
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan. Dunia `position: fixed; inset: 0`; header tanpa latar; panel di kiri (maks. 22rem), di bawah 700 px menjadi sheet dari bawah. Klik tautan keluar menunggu `cover()` sebelum `router.push`; kalau aksi server mengembalikan masalah, kabut dibuka lagi.
- [ ] **Step 4:** CEK lulus. Di browser: buat room, tambah pemain, Start. Expected: kabut muncul saat masuk dan keluar, tidak saat Start, dan elemen `canvas` tetap yang sama. Commit `feat: put the room inside one full-screen world`.

### Task 5: Kamera bebas dan pulau tengah

**Files:** Create `W/{camera,middle-island,card-picture}.ts`, `W/camera.test.ts`. Modify `W/{world,archipelago,name-sign}.ts` dan tesnya.

**Interfaces — Produces:**
```ts
// camera.ts
export function createCameraRig(camera, controls, { still }: { still: boolean }): {
  follow(goal: View): void;      // ikut tumbuhnya hutan, kecuali sudah digeser pemain
  fly(goal: View): void;         // tetap mengitari ngarai
  lock(goal: View): void;        // simpan posisi sekarang, terbang, matikan kendali
  release(): void;               // kembali ke posisi tersimpan, nyalakan kendali
  setReach(radius: number): void; // batas geser
  update(now: number): boolean;  // true selama masih bergerak
};
// archipelago.ts: berthsFor(radii: number[], middle = 0): Berth[]
// middle-island.ts
export const MIDDLE = "middle"; export const MIDDLE_RADIUS = 7;
export function createMiddleIsland(scene, onLoaded): { show(clearing: string[], deckCount: number): void; view(fov, aspect): View; pick(raycaster): { deck: true } | { cardId: string } | null; placeOf(cardId: string | "deck"): Vector3; dispose(): void };
// card-picture.ts: cardTexture(cardId: string | null): Texture  (null = punggung; dua gambar untuk kartu belah; di-cache)
// ForestWorld: table(clearing: string[], deckCount: number): void; show(..., visitedId) menerima MIDDLE; Handlers.onTake(card: "deck" | string): void
```

- [ ] **Step 1: Tes gagal**
```ts
it("returns to where the player stood after a scene", () => { rig.lock(goal); run(3000); rig.release(); run(3000); expect(camera.position).toBeCloseToVector(before); });
it("ignores the player's hand while locked", () => expect(controls.enabled).toBe(false));
it("does not follow the forest once the player looked around", () => …);
it("cannot be panned out of the world", () => expect(target.length()).toBeLessThanOrEqual(reach));
it("leaves room for the middle island", () => { for (const n of [1,2,3,4,5]) for (const b of berthsFor(Array(n).fill(12), MIDDLE_RADIUS)) expect(Math.hypot(b.x, b.z)).toBeGreaterThan(MIDDLE_RADIUS + 12); });
it("reports the card that was clicked in the clearing", () => expect(onTake).toHaveBeenCalledWith(cardId));
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan. `controls.screenSpacePanning = false`. Showcase beranda tidak punya pulau tengah. Papan nama menerima `points: number | null` dan memperbarui teksnya tanpa membuat ulang pulau.
- [ ] **Step 4:** CEK lulus, termasuk semua tes lama di `world.test.ts`. Periksa beranda dan `/model-gallery` di browser. Commit `feat: free the camera and lay the deck in the middle`.

### Task 6: Overlay game, ambil kartu, dan tampilan kartu

**Files:** Create `R/{game-table,top-bar,hand,log-panel,cards-view}.tsx`, `game-table.module.css`, tes. Delete `R/game-board.*` setelah tesnya dipindah. Modify `R/room.tsx`, `R/play-panel.tsx`, `W/world.ts`.

**Interfaces — Produces:**
```ts
type Draft = { cardId: string; option: PlayOption | null; treeId: string | null; spot: number | null; payment: string[] };
export function TopBar(props: { view: GameView; visitedId: string; onVisit(id: string): void; clock: ReactNode; onLog(): void }): JSX.Element;
export function Hand(props: { cards: string[]; roleOf(id: string): "playing" | "payment" | "cave" | null; enabled: boolean; onSelect(id: string): void; onDrag(id: string, at: { x: number; y: number }, phase: "move" | "drop" | "cancel"): void }): JSX.Element;
export function CardsView(props: { player: PlayerView; target(treeId: string): Target | null; onInspect(faces: CardFace[]): void }): JSX.Element;
// ForestWorld: lookDown(on: boolean): void — kamera di atas pulau, model pohon dan hewan disembunyikan
```

Keputusan:
- Semua pilihan di pulau tengah juga berupa tombol HTML ("Take from the deck, 86 left", "Take Birch from the clearing"), supaya terbaca di HP dan bisa dipakai tanpa 3D.
- `CardsView` menaruh `ForestTree` yang ada (`card-art.tsx`) pada `placeOf(spot)` yang diskalakan, di dalam wadah yang bisa digulir. Terbuka otomatis saat opsi yang dipilih punya `treeIds`, dan menutup lagi setelah kartunya dimainkan kalau terbukanya otomatis.
- Draft hanya dibuang kalau kartunya tidak lagi di tangan atau giliran sudah lewat, bukan pada setiap versi baru.

- [ ] **Step 1: Tes gagal**
```ts
it("shows totals only", …"You", "12"…); it("shows no numbers while points are hidden", …);
it("takes two cards and goes home", () => { click("Draw cards"); expect(visited()).toBe("middle"); … expect(visited()).toBe("ana"); });
it("offers Back only before the first card", …);
it("opens the cards by itself for an animal, and marks the free sides", …);
it("keeps the chosen card when somebody else moves", …);
it("switches to the cards when the 3D picture is lost", () => { canvas.dispatchEvent(new Event("webglcontextlost")); expect(cardsView).toBeVisible(); });
it("opens the log with the newest first", …);
```
Tes lama di `game-board.test.tsx` tentang langkah, pembayaran, bonus, dan gua dipindahkan dengan pernyataan yang sama.
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan. Bar atas: titik warna, nama, total, `Winter n of 3`, `Log`. Kiri bawah `Draw cards`/`Back`/`Cancel`, kanan bawah `Cards view`/`3D view`. Log: panel kanan, di HP sheet dari bawah. Ukuran mengikuti layar 8–11.
- [ ] **Step 4:** CEK lulus. Browser 1280×800 dan 375×812: satu giliran ambil, satu giliran memainkan hewan. Commit `feat: play on top of the world`.

### Task 7: Menanam di tanah

**Files:** Modify `W/world.ts`, `R/{game-table,hand}.tsx`, tes keduanya.

**Interfaces — Produces:** `ForestWorld.markSpots(spots: number[] | null, chosen: number | null): void`; `ForestWorld.spotAt(clientX: number, clientY: number): number | null` (titik terbuka terdekat di pulau sendiri, `null` di luar tanahnya); `Handlers.onSpot(spot: number): void`.

- [ ] **Step 1: Tes gagal**
```ts
it("picks the nearest open spot under the pointer", …); it("finds no spot beyond the edge", () => expect(world.spotAt(0, 0)).toBeNull());
it("asks how to play a split card dropped on the ground", …);
it("starts with the first open spot, so Play card works without a pointer", …);
it("puts the card back when it is dropped elsewhere or the drag is cancelled", …);
it("clears the marks and keeps the card in hand when the server refuses", …); it("clears the draft when time runs out during a drag", …);
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan dengan pointer events dan `setPointerCapture`. Tarikan dimulai setelah 8 px ke atas, supaya geser mendatar tetap menggulir kartu tangan. Setelah titik dipilih, alurnya: cara main, pembayaran, `Play card`.
- [ ] **Step 4:** CEK lulus; coba dengan mouse dan sentuhan (emulasi HP). Commit `feat: plant a card where it is dropped`.

### Task 8: Pengaturan grafik dan laju gambar

**Files:** Create `R/graphics-panel.tsx` dan tes, `W/{graphics,pacer}.ts`, `W/{graphics,pacer}.test.ts`. Modify `W/{world,island}.ts`, `R/{room,top-bar,room-panel,cards-view}.tsx`.

**Interfaces — Produces:**
```ts
// graphics.ts
export type Level = "low" | "medium" | "high";
export type Graphics = { quality: "auto" | Level; frameRate: 30 | 60 | null; showRate: boolean };
export const levels: Record<Level, { pixels: number; shadowMap: number; shadowMs: number; closeUp: number; flakes: readonly [number, number] }> = {
  low: { pixels: 1, shadowMap: 1024, shadowMs: 250, closeUp: 6, flakes: [250, 600] },
  medium: { pixels: 1.5, shadowMap: 1024, shadowMs: 90, closeUp: 10, flakes: [500, 1200] },
  high: { pixels: 2, shadowMap: 2048, shadowMs: 30, closeUp: 18, flakes: [900, 2200] }
};
export function readGraphics(coarse: boolean): Graphics;  // localStorage "forest-shuffle:graphics", dibungkus try; isi yang rusak → bawaan
export function saveGraphics(graphics: Graphics): void;
// pacer.ts
export function createPacer(): { limit(frameRate: 30 | 60 | null): void; isDue(now: number): boolean; rate(): number };
export function createAutoLevel(start: Level): { measure(rate: number, target: number, now: number, calm: boolean): Level; isStruggling(): boolean };
// ForestWorld: graphics(settings: Graphics): void; pause(on: boolean): void
// Handlers.onPace(info: { rate: number; level: Level; struggling: boolean }): void — sekali per detik
```

Keputusan:
- `isDue` memakai jadwal tetap (`next += 1000 / limit`, toleransi 1,5 ms), bukan selisih dari gambar terakhir. Cara lama (`now - drawnAt < PACE`) akan melewatkan gambar pada batas 60 di layar 60 Hz. Kalau tertinggal lebih dari satu gambar, jadwal dimulai ulang.
- Target Auto adalah batas yang dipilih, tapi tidak lebih dari laju layar yang terukur. Tanpa batas, targetnya 60.
- `measure` mengabaikan waktu saat tab tersembunyi, dunia dijeda, model masih dimuat (`calm = false`), dan 2 detik sesudahnya. Selama adegan atau hitung skor, tingkat baru ditahan sampai selesai.
- Auto mulai dari Medium di HP dan High di desktop. `closeUp` pulau menjadi fungsi supaya bisa berubah tanpa membuat ulang pulau. Ukuran bayangan diganti dengan membuang `sun.shadow.map`; material tidak dikompilasi ulang.
- `PACE` dan `CLOSE_UP` di `world.ts` dihapus. Beranda memakai pengaturan yang sama tanpa menu.

- [ ] **Step 1: Tes gagal**
```ts
it.each([[60, 60, 60], [120, 60, 60], [90, 60, 60], [60, 30, 30], [120, null, 120]])("on a %s Hz screen with limit %s draws about %s a second", …); // ±2, dengan jitter 0,5 ms
it("does not hurry after a pause", …);
it("goes down one level after three slow seconds", …); it("ignores a single slow second", …);
it("goes up after twenty smooth seconds", …); it("stays down once going up failed", …);
it("does not judge a hidden tab or models still loading", …); it("waits for the scene to end", …);
it("uses the defaults when the saved settings are broken or storage is blocked", …);
it("shows the level that Auto uses now", () => expect(panel).toHaveTextContent("Now: Medium."));
it("suggests Cards view once when Low is still slow", …); it("stops drawing behind the cards", …);
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan. Teks persis: `Graphics`, `Quality`, `Auto`, `Low`, `Medium`, `High`, `Frame rate`, `30`, `60`, `No limit`, `Show frame rate`, `Auto lowers the detail when the picture slows down.`, `A lower limit saves battery.` Panel memakai kerangka yang sama dengan Log; membuka satu menutup yang lain.
- [ ] **Step 4:** CEK lulus. Di browser: ubah setiap pilihan saat game berjalan. Expected: tidak ada kedipan, pulau tidak dibuat ulang, dan pilihan bertahan setelah muat ulang. Commit `feat: let players choose quality and frame rate`.

---

## Fase 3: aksi yang ditonton bersama

### Task 9: Antrean momen

**Files:** Create `R/{moments.ts,moments.test.ts,use-moments.ts,use-moments.test.tsx}`. Modify `R/{use-game.ts,room.tsx,game-table.tsx}`.

**Interfaces — Produces:**
```ts
export type Moment = { version: number; events: EventView[] };
export function queueFor(view: GameView, seenVersion: number | null): Moment[];
export function viewBefore(view: GameView, waiting: Moment[]): GameView; // tanpa pohon, penghuni, dan winter yang adegannya belum diputar; status "active"
export function describe(event: EventView, view: GameView): string;      // "Elm plants a Birch", "Elm plants a sapling", "Elm draws 2 cards"
export function sceneMs(event: EventView, still: boolean): number;       // plant 4000, draw/cave 3000, winter 4000, winter 3 6000, reveal 1000; still 1500
export function useMoments(view: GameView, play: (event: EventView, ms: number) => Promise<void>, done: () => void): { shown: GameView; watching: EventView | null };
```

Aturan `queueFor`: satu versi satu momen; lebih dari tiga → hanya yang terakhir; `seenVersion === null` → hanya yang terakhir, tanpa winter 1 dan 2; `draw` milik penonton sendiri dilewati kecuali `timedOut`. Total di bar tetap yang lama sampai antrean kosong. `done()` dipanggil sekali saat antrean kosong. Tab tersembunyi: antrean langsung dikosongkan. Setiap `play` dibatasi `ms + 1000`, jadi dunia yang macet tidak menahan game. Selama `watching`, tombol aksi nonaktif, kartu tangan tetap terbaca, dan draft tidak berubah.

- [ ] **Step 1: Tes gagal:** satu tes per kalimat aturan di atas, ditambah:
```ts
it("does not show a tree before its scene", () => expect(viewBefore(view, [plant("t4")]).players[0].forest.map((t) => t.id)).not.toContain("t4"));
it("keeps the game going behind the last scenes", () => expect(result.current.shown.status).toBe("active"));
it("continues when a scene never ends", …); it("shows the present at once after the tab was hidden", …);
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan. `POLL_MS = 1000`; `useGame` tetap satu-satunya yang berbicara dengan server.
- [ ] **Step 4:** CEK lulus. Commit `feat: queue moves so everyone watches them in order`.

### Task 10: Adegan di dunia

**Files:** Create `W/flying-cards.ts` dan tes. Modify `W/{world,island}.ts`, `R/{room,cards-view}.tsx`.

**Interfaces — Produces:** `ForestWorld.watch(event: EventView, ms: number): Promise<void>` (mengunci kamera; selesai lewat `setTimeout`, bukan frame, supaya tidak menggantung di tab tersembunyi) dan `ForestWorld.endWatch(): void` (kamera kembali). `flying-cards.ts`: `fly(cardId: string | null, from: Vector3, to: Vector3, options: { sink?: boolean; delay: number }): void`.

- [ ] **Step 1: Tes gagal**
```ts
it("locks the camera for a scene and gives it back", …); it("stays between two scenes in a row", …);
it("shows a face-down card for a secret", () => expect(textureOf(card)).toBe(cardTexture(null)));
it("lets the planted card sink before its tree grows", …); it("jumps there and back with reduced motion", …);
it("frees the camera when the world is hidden halfway", …);
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan sesuai tabel aksi di spec. Keterangan aksi adalah teks HTML `aria-live="polite"`. Di tampilan kartu, kartu baru muncul di tempatnya dan kamera 3D tidak bergerak.
- [ ] **Step 4:** CEK lulus. Dua browser terpisah: menanam, ambil, sapling, gua, waktu habis. Expected: keduanya melihat aksi yang sama dalam 1–2 detik, dan posisi kamera masing-masing kembali. Commit `feat: watch every move together`.

---

## Fase 4: musim dingin dan akhir game

### Task 11: Salju di dunia

**Files:** Create `W/snow.ts`, `snow.test.ts`. Modify `W/{world,island,ground,cliffs,moving-material}.ts`.

**Interfaces — Produces:**
```ts
export const snowDepth = [0, 0.45, 1, 1] as const;  // per tahap winter
// ForestWorld.winter(stage: number, options?: { calm?: boolean }): void — menyebar dari tengah selama 2,5 detik; calm langsung
// ForestWorld.melt(playerIds: string[] | "all" | null): void — null mengembalikan salju
// createIsland({ …, snow: { value: number } }): satu uniform per pulau, juga untuk rumputnya
```
Shader mencampur putih menurut kemiringan permukaan yang menghadap ke atas: tanah, kerikil, rumput, tebing, dan pohon (`motion.kind === "sway"`). Hewan tidak diubah. Butiran: satu `Points` di kotak sekitar kamera; jumlahnya `levels[level].flakes`, 0 dengan kurangi animasi. Cahaya dan warna latar mendingin per tahap.

- [ ] **Step 1: Tes gagal**
```ts
it.each([[0, 0], [1, 0.45], [2, 1], [3, 1]])("lies %s deep", …); it("is there at once when a game is opened in winter", …);
it("reaches the outer islands after the middle", …); it("melts only the winner's island", …); it("melts everywhere for the final boards", …);
it("covers a tree planted in winter", …); it("draws no flakes with reduced motion", …); it("stays green on the home page", …);
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan. **Step 4:** CEK lulus; bandingkan tahap 1 dan 2 dengan `winter.png`; ukur waktu gambar 5 pulau berisi 20 pohon sebelum dan sesudah. Expected: tambahan paling banyak 15% di setiap tingkat grafik. Commit `feat: let winter cover the world`.

### Task 12: Teks winter dan badai

**Files:** Create `R/winter-overlay.tsx`, CSS, tes. Modify `R/room.tsx`, `R/cards-view.tsx`.

**Interfaces — Produces:** `WinterOverlay({ stage, still }: { stage: 1 | 2 | 3 | null; still: boolean })`.

- [ ] **Step 1: Tes gagal**
```ts
it.each([[1, "Winter is getting closer"], [2, "Winter is almost here"], [3, "Winter is here"]])(…);
it("covers the hand and the bar in the blizzard, and says nothing else", () => expect(blizzard).toHaveTextContent(/^Winter is here$/));
it("keeps the count hidden until the blizzard has passed", …);
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan dengan huruf judul (`--font-display`), tanpa kotak. Badai 6 detik: menutup 1,4 s, hening ±1 s, teks muncul perlahan 1,4 s, bertahan, hilang bersama badai. Lapisannya di atas semua UI. Kurangi animasi: putih memudar. Tanah di tampilan kartu ikut memutih, kartunya tidak.
- [ ] **Step 4:** CEK lulus; bandingkan dengan `winter.gif`. Commit `feat: announce winter and end in a blizzard`.

### Task 13: Hitung skor akhir

**Files:** Create `R/{count-timeline.ts,final-count.tsx}`, CSS, tes. Modify `R/room.tsx`, `W/{world,island}.ts`.

**Interfaces — Produces:**
```ts
export const count = { first: 2.5, group: 3, pause: 14.5, last: 15.6, winner: 19.4, table: 23.4 } as const; // detik setelah badai
type Frame = { phase: "opening" | "group" | "pause" | "winner" | "table"; group: ScoreGroup | null; totals: number[]; share: Record<ScoreGroup, number> };
export function countAt(seconds: number, scores: Array<Record<ScoreGroup, number>>): Frame;
export function winnersOf(players: PlayerView[]): PlayerView[];
export function FinalCount(props: { view: GameView; still: boolean; world: ForestWorld | null; onBoards(open: boolean): void }): JSX.Element;
// ForestWorld.highlight(group: ScoreGroup | null): void; ForestWorld.overview(): void
```
Label: Cave, Trees, Above the trees, Below the trees, Beside the trees. Sudah ditonton atau dilewati dicatat di `localStorage` (`forest-shuffle:counted:CODE`, dibungkus `try`); kunjungan berikutnya langsung ke tabel tanpa badai.

- [ ] **Step 1: Tes gagal**
```ts
it("ends on every player's real total", () => expect(countAt(count.table, scores).totals).toEqual(totals));
it("counts the last group more slowly", …); it("never counts backwards", …);
it("draws empty bars when nobody scored", () => expect(html).not.toContain("NaN"));
it("shares a win", () => expect(screen.getByRole("heading")).toHaveTextContent("Elm and Birch win"));
it("names the lead", …"64 points, 3 ahead of Birch");
it("goes straight to the table with reduced motion, after Skip, and on a second visit", …);
it("starts without a blizzard when the deck ran out", …);
it("shows every forest without snow, all totals and no hand under View final boards", () => { expect(world.melt).toHaveBeenLastCalledWith("all"); … });
it("returns with Back to results", …); it("plays again with Replay", …);
```
- [ ] **Step 2:** Jalankan → FAIL. **Step 3:** Implementasikan. Panggung mengikuti `final-count.png` layar B–G. Pulau pemenang mencair (`melt(ids pemenang)`); kalau seri, kamera memakai `overview()` dan semua pulau pemenang mencair. `New room` memakai `createRoom` dan kabut. Di board akhir, bar atas tetap membawa kamera ke pulau dan `Cards view` tetap ada; fokus keyboard berpindah ke judul saat tabel terbuka.
- [ ] **Step 4:** CEK lulus; bandingkan dengan `final-count.gif`. Commit `feat: count the forests with suspense`.

### Task 14: Pemeriksaan menyeluruh

- [ ] **Step 1:** Skrip sementara memainkan 20 game acak penuh lewat `applyAction`, dan memeriksa setelah setiap langkah: tidak ada rahasia di pandangan pemain lain, jumlah kelompok sama dengan total, tahap salju sama dengan jumlah kartu winter. Expected: 0 pelanggaran.
- [ ] **Step 2:** Browser, dua pemain, satu game penuh dari Create room sampai Back to results; 1280×800 dan 375×812; satu putaran masing-masing dengan kurangi animasi, tanpa WebGL, dan hanya keyboard. Expected: selesai tanpa galat konsol.
- [ ] **Step 3:** Buka game lama (state tanpa `spot` dan `events`) dan mainkan satu giliran.
- [ ] **Step 4:** Perbarui `README.md` (migrasi 006, cara main baru) dan status dokumen desain. CEK dan `next build` lulus. Hentikan server dan Postgres sementara. Commit `docs: describe the full-screen world`.
