# Architecture — Body Explorer

Living document — updated as each piece lands.

## Shape

- **Web app**: Vite + React 19 + TypeScript + three.js 0.159, entry `web/main.tsx` → `app/page.tsx`.
- **Native shell**: Capacitor 8, iOS only (`ios/`), iPhone + iPad (`TARGETED_DEVICE_FAMILY = 1,2`), iOS 15+.
  - Swift Package Manager, not CocoaPods. `cap sync ios` runs locally without Xcode.
  - Offline except Game Center and live rooms: `capacitor.config.ts` has no `server.url`; the WebView loads bundled `dist/` from `capacitor://localhost`.
- **State**: Zustand (selection, layers) — being introduced.

## Local commands

```sh
nvm use            # Node 22 (.nvmrc); Capacitor 8 CLI requires >= 22
npm ci
npm run build && npx cap sync ios
```

## CI / TestFlight (Codemagic)

`codemagic.yaml`: `npm ci` → `npm run build` → `cap sync ios` → `xcode-project use-profiles` → `xcode-project build-ipa`
→ publish to TestFlight. Two workflows share those steps: `ios-testflight` (testing build: stats overlay, dev buttons,
Web Inspector; run by hand, usually from `ios-app`) and `ios-release` (`VITE_STATS=0`, `CAP_RELEASE=1`: none of those;
runs on every push to `main`). Branches: `ios-app` is development, `main` is production; a release is a fast-forward of
`main` to a tested `ios-app` commit.

- Signing: `ios_signing` (`app_store`) picks identities from Codemagic → Team settings → codemagic.yaml settings →
  Code signing identities: certificate "Apple Distribution: Amir Ghanem (P99B8PPLB7)" (.p12) and its app_store profile for
  com.burrowcode.bodyexplorer, both expiring 2027-10-16. Renew both before then. Publishing uses the App Store
  Connect API key integration `burrowcode` (key X47F4HH3N7). No Xcode on the dev machine.
- Build number: latest TestFlight build + 1, passed as `CURRENT_PROJECT_VERSION` at archive time.
- `APP_STORE_APPLE_ID` = 6823626044 (App Store Connect app record "Body Explorer: 3D Anatomy", SKU bodyexplorer).

## On-device debugging

TestFlight builds set `webContentsDebuggingEnabled` (iOS 16.4+), so Safari's Web Inspector can attach
over USB: iPhone Settings → Safari → Advanced → Web Inspector on; Mac Safari → Develop → [device] → Body Explorer.
Release builds (`CAP_RELEASE=1`) turn it off. A dev stats overlay (fps, frame time, draw calls) is planned
for reading numbers without a Mac attached.

## Asset pipeline

```
data/bp3d/mesh/        manifest.json + body-*.bin   committed source geometry (BodyParts3D 4.0, simplified per structure)
data/bp3d/tables/      IS-A / PART-OF tables          committed, from DBCLS (scripts/fetch-metadata.mjs)
data/wikidata/         fma-latin.tsv                  committed, Latin labels by FMA id (scripts/fetch-metadata.mjs)
        │
        ▼  scripts/build-atlas.mjs   (offline, deterministic, ~3 s; runs inside `npm run build`, so in CI too)
public/atlas/          <system>.glb ×15 + atlas.json  generated, gitignored, bundled into the app
        │
        ▼  scripts/validate-atlas.mjs  (decodes every .glb and compares against the source)
```

- **One merged mesh per system → 15 draw calls** (the fork drew 69). Each system's geometry is one glTF
  primitive with `POSITION`, `NORMAL` and `_MESHID`.
- **`_MESHID`** is a per-vertex `UNSIGNED_SHORT` holding the global part index (0–2233, the order of
  `atlas.parts`). It's what GPU picking renders and what the per-part state textures are indexed by.
- **Compression**: `reorder` (meshopt vertex cache), `KHR_mesh_quantization` (14-bit positions, 10-bit normals;
  `_MESHID` excluded), then `EXT_meshopt_compression` with filters. Decoded at runtime by three.js's bundled
  `MeshoptDecoder`, so the app gains no new runtime dependency. `@gltf-transform/*` is dev-only.
- **Measured** (validate-atlas): 2,288,268 triangles, 1,782,519 vertices, max position error 0.104 mm, normals within
  1.2°, no triangle spans two meshIds, **13.0 MB of geometry** + 1.1 MB metadata (the fork shipped 31 MB gzip + 59 MB raw).
- **Hierarchy** (`part.path`, root → leaf concept ids): PART-OF (spatial) chain when the concept is in that tree
  (1,257 parts); otherwise `Body → System → IS-A tail`, keeping only IS-A ancestors that sit in one system and cover
  at most half of it (drops "anatomical entity … organ region"). Synthetic concepts `body` and `system:<id>`.
- **Latin** (`concept.latin`): Wikidata `rdfs:label@la` by FMA id (P1402). Terminologia Anatomica terms are
  unsided, so a "left X"/"right X" concept inherits the Latin of its IS-A parent "X" — only across that
  pure laterality step. Covers 960 / 2,234 parts (muscles 71%, arteries 43%, bones 35%). No Latin is invented.
- **Regenerating from raw BodyParts3D OBJ** (optional, upstream path): `scripts/convert-anatomy.py` →
  `scripts/optimize-anatomy.mjs` rewrite `data/bp3d/mesh/`. They need the DBCLS OBJ archive plus the concept and
  system maps used by the original fork, which were never committed upstream.

## Rendering

- `app/viewer.ts` (no React): one `THREE.Mesh` per system per LOD, all sharing one material per system.
- **Part state** is an RGBA8 `DataTexture`, 4096×1, indexed by meshId: R = visibility, G = selected. Shaders read
  it in the vertex stage via `_meshid`. A system whose parts are all hidden is skipped entirely (`mesh.visible = false`),
  so hidden layers cost no draw calls. Three.js would otherwise draw a transparent double-sided mesh twice.
- **LOD**: LOD 0 loads first; LOD 1 (`<system>.lod1.glb`, 934k triangles, each part simplified separately with a 1% error bound)
  streams in after first paint. Mode `auto` draws LOD 1 while the camera moves (and up to 120 ms after it settles),
  LOD 0 at rest. Picking always uses LOD 0.
- **GPU picking** (`app/picker.ts`): a second scene re-uses the same geometries with a flat id shader
  (meshId + 1 packed into R/G; parts with visibility < 0.5 discard). On tap, `camera.setViewOffset` narrows the frustum to a
  9×9 CSS-pixel patch around the finger, which renders into a 9×9 target. `readRenderTargetPixels` returns the id nearest the centre
  (fat-finger tolerance). No CPU raycasting. Measured in desktop Chrome: ~4 ms including readback.
- Rendering is on demand (dirty flag), except while spinning.

## Selection, dimming and layers

- **State** (`app/store.ts`, Zustand): layer state per group (`on` | `faded` | `off`), isolated group, selection
  (`concept` + the hierarchy `path` it was reached by), UI insets, and frame/reset nonces. `app/page.tsx` pushes the store
  into the viewer; the viewer never reads the store.
- **Layer groups** (peel order): Skin, Muscles, Arteries, Veins, Nerves, Bones, Ligaments & cartilage, Organs (8 organ systems).
  Tap: on ↔ faded (14% opacity, not tappable, so taps reach what's behind it). Long-press: isolate (others off). Skin starts off.
- **Part state texture** channels: R visible · G selected · B opacity · A pickable.
- **Selecting** a structure selects its concept (all its meshes). Everything else visible drops to 35% opacity but stays tappable,
  so you can hop between neighbours. The selection turns cyan (`--accent`) with a cyan Fresnel rim.
- **Translucency without sorting**: per system, opaque parts draw in the normal pass (discarding translucent ones). Translucent
  parts draw twice on LOD 1: a depth-only pre-pass, then colour with `depthFunc: LessEqual`, so only the nearest translucent
  surface blends once. Merged meshes can't be depth-sorted, and this avoids the smeared look of unsorted transparency. A system with
  nothing in a pass skips it (draw calls range from 14 at rest to about 29 with a selection).
- **Hierarchy navigation**: the breadcrumb, "Part of", "Includes", "Step out" and two-finger double-tap all select a concept
  along the path. Selecting the root resets the view.

## Exploded view

- **What explodes**: `explodeTarget` (store) picks the selected concept if it has at least two (non-intimate) parts, otherwise its
  nearest ancestor on the selection path that does, so a single bone explodes its region. Never the whole body.
- **Motion**: each part moves straight away from the group's bounding-box centre by (part centre − group centre) × 1.6 × amount
  (`EXPLODE_SPREAD`), so neighbours separate in proportion and the group keeps its shape. Amount 0–1: the Explode button eases to
  0.5, the slider sets it directly.
- **GPU**: offsets live in `partOffset`, an RGBA32F texture indexed by meshId, in world space. The shared `vertexBody` chunk adds
  `inverse(mat3(modelMatrix)) * offset` after reading part state, in every pass (opaque, ghost depth/colour, pick). LOD 0 and LOD 1 have
  slightly different dequantize matrices, so each draw converts with its own. Modesty boxes test the pre-offset position, so a masked
  region travels with its part. Picking therefore follows the exploded geometry exactly.
- **Focus**: while exploded, the group is drawn solid and tappable whatever its layers, and everything else drops to the faded alpha
  and lets taps through. Tapping a part inside the group selects and highlights it without collapsing or zooming; the camera keeps the whole
  exploded group framed (tighter margin, `frameExploded`). When the selection is the group itself, nothing is tinted.
- **Exits**: Done, closing the drawer, tapping empty space, reset view / double-tap, or selecting anything outside the group (search,
  breadcrumb, Step out past it) eases the parts home over 450 ms (`EXPLODE_CLOSE_MS`), then clears the state and re-frames the selection.
- **UI**: the drawer footer swaps Frame / Step out / Explode for "Pulling apart: X", a spread slider and Done. On phones the sheet folds to
  its title and the slider while exploded.

## Launch, search and tips

- **Splash**: the native launch image (`Splash.imageset`, dark, glass body from the app icon) is rendered by `app-store/src/splash.mjs`
  from `app/ui/splash.css` itself, so the hand-off to the web splash (`app/ui/Splash.tsx`) is pixel-identical. The web splash sweeps a
  scan band down the body as systems load (min 1.3 s), then fades while the 3D view settles in. Re-run `node app-store/src/splash.mjs`
  (from `app-store/src`) after changing the splash look. Web view and launch background are `#010203`.
- **Search** (`app/search.ts`, `app/ui/SearchSheet.tsx`): English, the current language and Latin names, plus muscle attachments.
  `norm` folds case, width, accents, Hebrew points and Arabic harakat/letter variants; in Chinese and Japanese any position is a word
  start. Ranking: exact →
  whole first word → prefix → word start → substring, shorter names first. Synthetic system concepts are excluded (the layer panel covers
  them). A concept that sits on no part's path (e.g. "skull") is reached under the deepest ancestor all its parts share.
- **Top bar**: search, plus a reset-view button that appears once the camera rests away from home (`onAway`) or something is selected.
- **Tips**: three first-run cards (tap, move, layers), persisted as `settings.tipsSeen`; selecting anything counts as done.

## Study (muscle cards, study sets, review)

- **Cards**: `data/muscles/cards.json` (authored, see its README) → `scripts/build-cards.mjs` → `public/atlas/male/cards.json`, one card
  per muscle with its parts per side. Attachment pins come from the source meshes: muscle vertices within an adaptive distance of the
  origin/insertion bones (spatial hash), split at the muscle's long axis when one bone is both; the pin is the contact point nearest the
  contacts' centroid. `app/study/cards.ts` maps parts to cards; a concept shows a card when all its parts belong to one.
- **On the body**: the card's attachment bones get the context tint (state texture G = 110 → warm tint in the shader). Pins are DOM
  elements placed by `viewer.setMarkers` / `onMarkers`; at rest each pin is hidden when a solid part other than its muscle covers it
  (picked at the pin's pixel; faded or translucent parts don't count).
- **Atlas fix**: anything IS-A "muscle organ" (FMA5022) is filed under muscles (`build-atlas.mjs`), so tibialis, fibularis and others no
  longer show with bones.
- **Study sets** (`app/study/sets.ts`): Zustand persisted to Capacitor Preferences (UserDefaults; localStorage on the web), written to a
  backup key first and read back from it if the main copy is damaged; `migrateStudy` repairs anything malformed. Limits: 100 sets, 500
  structures each.
- **Review** (`app/study/leitner.ts`): five Leitner boxes (0/1/3/7/14 days). Again → box 0 and the card comes back three cards later;
  Shaky → at least box 1, due tomorrow; Knew it → next box. During review the camera frames each structure above the answer panel and
  taps on the model are ignored.
- **Set codes** (`app/study/share.ts`): `BE1-` + base64url JSON of a set's name, FMA ids and notes. Sharing and importing sets were
  taken out of the app in 1.5; only the format (and its tests) stays.
- **Ready-made sets** (`data/study/ready-sets.json` → `scripts/build-study.mjs` → `public/atlas/male/study.json`): 26 curated sets
  in six categories, names and descriptions in all 12 languages. Opening one shows its structures; reviewing, showing or adding it
  copies it into the student's own sets (found again by its structures, so a language change doesn't duplicate it).
- **Study page** (`app/ui/StudyPage.tsx`, `studypage.css`, 1.5): a full page in the Play section's look, green. `studyAt` in the store says
  where it is: home, a body region, one of the student's sets, or a ready-made set. Home has one card with what to do now
  (`app/study/plan.ts`: the set with the nearest exam, else one already started, at most 10 cards a sitting), the last seven days, the
  student's sets, and six regions leading to the ready-made sets. A set page has one Learn button; renaming, exam date, order, notes,
  reset and delete are behind Edit. Flashcards end back on the set's page. Pictures: `app-store/src/sets-art.mjs` → `public/study/`.
- **Daily fact** (`data/facts/facts.json` → `atlas/male/facts.json`; `app/ui/DailyFact.tsx`): `factOf(facts, day)` in `app/study/texts.ts` picks
  the same fact for everyone from the local day number and the English list, so language never changes it. A card on the Study home,
  and a page (`studyAt` kind `fact`) with sources and the last seven days. A dot on the Study tab until the day's fact was on screen
  for three seconds (`settings.factSeen`). Its notification (`reminders.ts`, ids 7300-7314, off by default, 09:00) is separate from the
  challenge reminder (7100-7114); it is offered once on the card, from the first visit after a fact was read. Target: `fact:<day>`.
- **Longer texts** (`data/about/<area>.json` → `atlas/male/about.json`; `app/study/texts.ts`, `app/ui/Texts.tsx`): what a structure is, what to
  remember, what is good to know, and an introduction per ready-made set. The key is the name without left/right; a key with the side
  wins over it. Loaded after the first full frame. On a phone, a muscle's text shows three lines before its card, and the breadcrumb
  comes after the texts. Structures without a text keep the system's description.
- **Navigation bar** (`app/ui/NavBar.tsx`: Body, Organs, Play, Study): over the body and each section's home, from the moment the splash is
  gone; it steps aside for a selection, a room, a set, the game and flashcards.
- **History** (`app/play/History.tsx`, 1.5): the last 100 finished rounds (`history` in `app/play/progress.ts`) by day, with what was missed;
  daily results from before it existed are filled in from the study log, without a score.
- **Find it** (`app/study/game.ts`, `app/play/Round.tsx`, `app/play/start.ts`, game actions in `store.ts`): a structure is named,
  the player taps it on the model. Three tries; a wrong tap says what was hit (other side / close / wrong) and flashes it; "Show me"
  reveals and frames it. `build-study` measures each candidate's visible size from fixed views (`data/study/findable.json`) so only
  structures you can actually see and tap are asked, with an easy/medium/hard level. Practice rounds are 8 structures (random, a scene,
  a set or a ready-made set; left and right count once). The **daily** is 5 structures (easy, easy, medium, medium, hard) picked from
  the day number with English names, so everyone gets the same five; progress (answers and the current question's wrong taps) is saved
  after every tap, so closing the app resumes exactly there. Results share a spoiler-free 🟩🟨🟥 grid. A double tap during a round
  doesn't reset the view (its first tap already answered); the header has a reset button.
- **Rating** (`app/rating.ts`, `RatingPlugin` in `ios/App/App/SceneDelegate.swift`): Apple's prompt after a good round or a review of
  8+ cards, only on device, from the third day of use, after 3 active days, at most once per 120 days (Apple also caps it).
- **Daily reminder** (`app/reminders.ts`, 1.4): `@capacitor/local-notifications`, no server. 14 days are scheduled
  ahead and rebuilt on launch, on return to the app, after the daily, and when the time or language changes; today's is
  skipped once the daily is done. Offered once under a finished daily (iOS asks for permission then); on/off and time in
  Settings. Tapping it opens today's challenge.
- **Share image** (`app/ui/shareCard.ts`, 1.4): a 1080×1350 canvas card (squares, score, time, streak, in the
  player's language) shared through `@capacitor/share` with the text grid; the plain text share is the fallback.
- **Body Explorer Pro** (`app/pro.ts`, `app/shop.ts`, `app/offer.ts`, `app/ui/ProSheet.tsx`, 1.6): RevenueCat
  (`@revenuecat/purchases-capacitor`), entitlement `pro`, current offering with `$rc_annual` (7-day free trial) and `$rc_monthly`.
  The public SDK key is `VITE_RC_IOS_KEY`, a secret in Codemagic's group `revenuecat`, used only by `ios-release`.
  - `entitlements.ts` is the one place for what is free: one exam a calendar month, three weak spots, three plan days, three
    rooms a day. Without a key, on the web, or before the plans load, nothing is limited. The last known state is cached.
  - Israel: the App Store country (`getStorefront`, cached) opens everything. Prices are asked for only after the country is
    known, so nobody there sees one, unless they already have a subscription, which Settings shows so it can be cancelled.
  - `offer.ts` decides when Pro may show itself: not on the first day, not in a game, exam or room, and not for 7 days after it
    was closed. A tap on something locked always opens it.
  - Settings shows the plan and its state (`holdingOf`, `subLine`), and asks RevenueCat afresh after Apple's page was opened.
  - Browser tests set `window.__purchases` before the app starts (not in release builds).
- **Exam features** (`app/exam/`, 1.6): `practical.ts` (making and marking an exam), `knowledge.ts` (weak, learning, known, from
  exams, games and cards), `planner.ts` (the days up to the exam), `store.ts` (kept in `body-explorer.exam`), `run.ts` (the running
  exam). `viewer.spot()` finds the side and point where a pin on a structure can be seen.

## The game: "Play" (`app/play/`, 1.5)

- `engine.ts`: the rules, pure and tested: modes (daily, find, name, rush, survival), building a round, wrong answers for
  "name" questions, points, combos, stars, XP, levels, badges. `../store.ts` runs a round (`Game`), `progress.ts` keeps the
  results in native storage, `start.ts` connects both to the atlas, `Round.tsx`/`Results.tsx` are the screens.
- Only Rush and Survival rounds with every topic and both question types are ranked (`ranked`), so scores compare.
- The daily round is still `dailyPick` (`study/game.ts`): same five for everyone on a day.
- **Game Center** (`gamecenter.ts` + `ios/App/App/GameCenterPlugin.swift`): scores are sent after each round and again when
  the leaderboards open, so rounds played offline catch up. Weekly boards hold the XP of the current week (Monday 00:00
  UTC). Game Center has no country filter: each country in `countries.ts` has its own weekly board, and the player's
  weekly XP goes to the world's and to theirs. Ids are permanent once live
  (listed in `app-store/gamecenter.py`). Every score sent uses up a try in a friends' challenge, so each ranked round is
  sent once (`pending` in `progress.ts`). Challenges and the Games app's deep links need iOS 26.
- Art: `app-store/src/modes-art.mjs` (mode pictures) and `badges.mjs` (medals; the 1024 px copies in `app-store/badges`
  are the Game Center achievement images).
- Signing: the App ID has the Game Center capability; `codemagic.yaml` fetches the active profile on every build.

## Playing together (`app/live/`, 1.6)

Rooms of 2 to 10 players at `bodyexplorer.net/api/rooms`. The server is in the website repository (`worker-rooms/`: a Cloudflare
Worker and one Durable Object per room). It draws the questions, keeps the clock and the score, and sends every player the whole
room after each change; there are no partial updates to miss.

- `client.ts`: the connection, and nothing else decides when it opens or closes. `createRoom` is the only way a room is made (a
  limit would go there; "play again" stays in the same room). A lost connection is retried for 90 seconds with a key that gives the
  same seat back; the seat is also kept in storage, so the app can be closed and opened again.
- `follow()` in `client.ts` turns each room state into the normal `Game` (mode `live`), so the viewer, taps and choices work as in
  every other mode. Answers are judged on the phone for an instant reaction and sent through `bridge.ts`; the room's word counts.
- `LiveSection.tsx` (way in, lobby, podium) belongs to Play; `LiveRound.tsx` is the question over the body.
- `look.ts` lists what an avatar is made of: 12 slots, one base-36 character each. **Append options, never insert or reorder**: the
  character is the position. `LOCKS` says what is earned by level or badge. `Avatar.tsx` draws it.
- Questions are ids, so every player reads them in their own language. `scripts/build-live-pool.mjs` makes the server's list; run it
  again and deploy the Worker when structures change, and only ask what every supported app version knows.
- `PROTOCOL` must match the server's. Raise it only when an old app could not cope; it then asks people to update.
- Invitations: `https://bodyexplorer.net/j/<code>` (Associated Domains, `SearchPlugin.swift`) and `bodyexplorer://join/<code>` both
  become `join:<code>` in `open.ts`.

## Being found: iPhone search, Siri, links (1.6)

- `app/open.ts` opens a **target** from outside the app: `daily`, a game mode, `organ:heart`, `set:arm-muscles`,
  `structure:FMA9611`. It waits for a cold start, the latest request wins, and a round being played is never interrupted.
- `ios/App/App/SearchPlugin.swift` holds a request until the web app listens. Requests come from search results, Siri
  (`AppActions.swift`), links (`bodyexplorer://organ/heart`; in-app events need them), reminders and the Games app.
- **iPhone search** (`app/spotlight.ts`): about 1,500 entries in the app's language (organs, ready-made sets, one entry per
  structure without left/right pairs, nothing intimate). Rebuilt only when their content changes: the version is stored
  with the list itself (Core Spotlight client state). All on the phone.
- **Siri and Shortcuts** need iOS 16.4. The texts are in `<language>.lproj/Localizable.strings`, the spoken sentences in
  `AppShortcuts.strings`; `actions.test.ts` checks both against the Swift file and the app's modes and rooms.
- **Links to our pages** are all in `app/links.ts`.
- **Rating request** (`app/rating.ts`): a good result is remembered, and the question comes at the next pause (results or
  flashcards closed, home of Play or Study or the body, 1.8 s without a change), never over the results.
- Store search text, ranks and drafts: `app-store/search-1.6/`, `app-store/drafts/`.

## Organ rooms: "Explore inside" (`app/rooms/`, 1.4)

- A section of its own: the **Organs** tab of the navigation bar opens its home (`Rooms.tsx`), with a card per organ and how far the
  player got. `store.room` is `'home'`, a room id or null; a room opened from the home closes back to it. Drawers of matching
  structures link straight to their room (`roomFor` in `registry.ts`), and the study sheet links to the home.
- Five rooms: heart, eye, ear, kidney, lungs. Each is a `RoomDef` (`def.ts`) run by one shared screen (`OrganRoom.tsx`) with four tabs:
  **Dig** (seven levels, surface to cells), a **journey** in eight steps, a **play** tab of its own, and a **quiz** along the journey's route.
- **Engine** (`stage.ts`): one WebGL context per open room, disposed on leaving. An `OrganModel` lists parts, levels (what is solid, glass
  or hidden, and the view), a cut plane, a vertex deformation, moving `Effect`s and microscopic `MicroWorld`s. The heart predates it and
  has its own scene (`heartScene.ts`) behind the same `OrganScene` interface.
- **Models**: `scripts/build-heart.mjs` and `scripts/build-rooms.mjs` (`scripts/rooms/<room>.mjs`) write `public/atlas/male/rooms/`. Sources:
  BodyParts3D, HRA (eye, kidney, lungs) and the Wimmer labyrinth (`data/ear/`), all CC BY 4.0 and named in the credits.
- **To add a room**: id in `registry.ts` (`ROOMS`, `LEVELS`, name pattern), loader in `Rooms.tsx`, `<id>/{model,micro,room}`, a build
  script, colours in `rooms.css`, strings in all languages, and its picture with `app-store/src/rooms-art.mjs`. `rooms.test.ts` checks the rest.
- Progress (`progress.ts`): deepest level and best quiz score per room, in Preferences. Data options: `docs/organ-rooms.md`.
- The microscope views are original and schematic; the rooms say so. The text was written for this app and has not yet been
  checked by a clinician or anatomist.

### The heart

- **Model**: `scripts/build-heart.mjs` → `public/atlas/male/rooms/heart.glb` (16 tappable meshes, 80k triangles, 0.5 MB) and
  `heart.json` (chamber centres, valve openings, apex, wiring paths). The one-piece ventricular wall is split by nearest chamber.
- **Scene** (`heartScene.ts`): its own WebGL context, disposed on leaving. All motion is one deformation field in the vertex
  shader (squeeze, twist, base-to-apex pull, atrial kick), repeated in TypeScript for the blood cells; valve leaflets move first. The cut is the
  four-chamber plane, applied to undeformed positions so it travels with the tissue; back faces painted flat make cut walls look solid.
- **Timing** (`beat.ts`): pure functions of seconds-into-beat and rate, shared by motion, blood, ECG, sound and haptics.
- **Wiring, wall block and muscle cells** (`heartMicro.ts`) are original procedural 3D, schematic by design; the room says so.

## Camera (`app/camera-rig.ts`)

Replaces OrbitControls. Pose = target + yaw/pitch/distance.
- Touch: 1 finger orbits (with momentum), 2 fingers pan + pinch-zoom about the fingers, tap selects, double-tap resets,
  two-finger double-tap steps out one hierarchy level.
- Mouse: drag orbits, right/shift-drag pans, wheel zooms at the cursor. Trackpad: two-finger scroll pans, pinch zooms
  (ctrl+wheel; Safari `gesture*` events).
- Limits (pitch ±83°, distance, target box = body bounds + 15 cm) are rubber-banded: resisted past the edge, then sprung back.
- `flyTo`: 450 ms ease-out cubic, distance interpolated in log space. `fit` frames a bounding sphere inside the area not covered
  by panels, and `setViewOffset` shifts the projection centre into that area (the picker composes with that offset).

## Bodies, modesty and settings

> **Only the male body ships (2026-10-17).** The female model was removed from the app. Its pipeline code (HRA adapter,
> `borrowIntoFemale`) and data (`data/hra/`, `uberon-*.tsv`) remain, built only with `BUILD_FEMALE=1` and not wired into
> Settings. Persisted settings migrate `body: 'female'` → `'male'` (persist v2). The notes on the female model below describe that dormant code.

- **Two bodies**, built by `scripts/build-atlas.mjs` into `public/atlas/<body>/` plus `public/atlas/bodies.json`:
  - `male`: BodyParts3D 4.0. 2,236 parts (2,234 source plus 2 modesty parts), 2.29M triangles, 19.8 MB with LOD.
  - `female`: HRA 3D Reference Organ Set for Female v1.5. 882 parts (880 source, pregnancy excluded, plus 2), 1.77M triangles,
    9.9 MB with LOD. The hierarchy comes from HRA concept containment (parent = next concept in (size, id) order that contains it).
    Unnamed meshes are named from their ids (`Allen_head_of_caudate_L` → "Left head of caudate"). Latin comes from Wikidata via
    UBERON (P1554) or FMA. Skeleton and muscle coverage is partial in the source data.
- **Modesty** (`part.intimate`), default on (`settings.showIntimate = false`):
  - `hide`: external genitalia (male: penis corpora, glans, testes, epididymides, penile dorsal vessels, pubic hair, which is a ring
    around the penis base). Never drawn or tappable while hidden, even inside a selection.
  - `mask`: tubes that run out of the body (male urethra, deferent ducts, testicular vessels). Fragments inside
    `atlas.modesty.boxes` are discarded in every pass, including picking.
  - Skin split (pipeline): the skin triangles in the genital region (male: an ellipsoid around the genitalia; female: a box over
    the vulva) become a `hide` part. The opening is spanned by a generated `cover` part: R=10 concentric rings from the boundary
    loop, Laplacian-relaxed with the loop fixed, plus boundary normals taken from the skin. A `cover` part shows only while intimate
    anatomy is hidden. BodyParts3D's male skin is double-layered there, so only the largest loop (and loops > 3 cm from it) is covered.
- **Settings** (`store.settings`, persisted to localStorage by Zustand `persist`): language (first launch follows `navigator.language`), showIntimate, showLatin, haptics,
  motion (system/reduce/full → camera animation 0 ms and no momentum when reduced), quality (high/balanced/battery → DPR 3/2/1.5;
  battery forces LOD 1). Settings sheet (gear, top-right) and Credits & Licenses sheet: `app/ui/SettingsSheet.tsx`, `app/ui/CreditsSheet.tsx`.
- **Credits**: data sources with verbatim credit strings in `app/credits.ts`. Bundled third-party licences are generated by
  `scripts/build-licenses.mjs` into `public/licenses.json` (runtime dependency tree, 23 packages) during `npm run build`.

## Female hybrid (`borrowIntoFemale` in build-atlas.mjs)

- Borrows the male skeletal, muscular and connective parts the female set lacks: 688 parts, including skull, ribs, shoulder girdle,
  arms, hands, feet, muscles and ligaments. Parts she has are kept (matched by normalized name and side), as are her ilium,
  ischium and pubis. Male-only perineal muscles are excluded.
- Warp: a 3D thin-plate spline (kernel r, λ=1e-4) built from 193 landmark pairs:
  - vertebrae C1–L5, sacrum and coccyx
  - pelvis and leg bones (centre and ends)
  - organs present once per side in both
  - skin crown, toe and heel
  - leg and hip skin outline slices: outer/inner/front/back extremes at 8 heights, with each slice cut at the first ≥2 cm gap so
    hands beside hips are excluded
  - per arm, a rigid rotation + scale about the shoulder (arm axis from her skin by PCA; about 18–19° further abducted, ×0.96)
    expressed as 36 landmarks
- Normals are recomputed on the warped surface. Borrowed parts are appended after the source parts (`borrowed`, `derived`);
  their male hierarchy paths re-root at her `body`.
- Not done on purpose: clamping into her skin or slimming her arms. Both distorted geometry (armpit sheets, a crushed ribcage).
  Instead, when the skin layer is solid and nothing is selected, only integumentary parts are drawn (`skinSolid` in viewer.setView).
  That hides any poke-through and saves most of the GPU work in the skin view.

## Languages

- 12 languages (`app/languages.ts`): en, es, pt (Brazil), fr, de, it, ru, tr, ar, he, zh (Simplified), ja. First launch follows the
  device language; Settings has a grid of all twelve, each named in its own language. ar and he are right-to-left.
- **Interface**: `app/locales/<L>.ts`, each a complete typed `Locale` (`app/i18n.test.ts` checks every key and placeholder). Plurals
  use `Intl.PluralRules` objects; digits stay Western. In RTL, "#n" is wrapped in a direction isolate.
- **Structure names and muscle cards**: `data/i18n/names/<L>.json` (all 3,432 concepts) and `data/i18n/cards/<L>.json` (every card
  fact) → `scripts/build-i18n.mjs` → `public/atlas/male/i18n/<L>.json`, loaded when the language is chosen (`app/names.ts`); the build
  fails if any name or fact is missing. English stays the fallback while a pack loads.
- **Daily facts and longer texts**: `data/facts/i18n/<L>.json` and `data/about/i18n/<L>.json` (same keys as the English, no sources; rules in
  `scripts/texts.mjs`) → `i18n/<L>.facts.json` and `<L>.about.json`. These may be incomplete: the app shows the English text, marked as
  English, and the build lists what is missing (in full with `CAP_RELEASE=1`; `TEXTS_STRICT=1` makes it fail).
- **Quality**: these translations were made and cross-checked by AI translators, not yet by native-speaking anatomists. Each
  translator's doubtful items are listed in `data/i18n/review/<L>.json` for human review.
- RTL: `<html dir>` from the language, logical CSS properties, layer panel on the right, side drawer on the left (reports
  `insets.left`), and mirrored chevrons and breadcrumb separators. Latin, licences and credits stay LTR and untranslated.

## Stats overlay (dev builds)

On by default; `VITE_STATS=0` removes it for release. It shows fps (rendered frames per second), frame-time p50/p95 from rAF
deltas on consecutive rendered frames, JS-side `render()` submit time, draw calls and triangles from `renderer.info`,
DPR, canvas size, cold start (`performance.now()` at first full paint, i.e. since the WebView started loading) and pick time.
Buttons: **Spin** (continuous rendering for sustained fps), **DPR** 1/2/3, **LOD** full/auto/low.
iOS WebKit has no GPU timer queries, so sustained fps while spinning is the number that matters.
