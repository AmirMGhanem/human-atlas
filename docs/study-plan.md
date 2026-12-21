# Study features (1.2): build checklist

**Status (22 Dec 2026):** built and shipped in 1.2. Decisions taken: all muscles get cards (192 ship, 1 held back as disputed);
blood supply shown; facts in English and Hebrew; sharing by a code inside a message (no server). Still open: a human expert review of
the cards (they had an independent AI review, see `data/muscles/README.md`), performance measured on a real iPhone, the TestFlight
round on your phone, and watching reviews after launch.

Scope: muscle cards, study sets with notes, 3D flashcards, sharing a set. All free for now.
Out of scope: payments, Pro paywall, accounts, servers, quizzes or scores.

## What we found before planning

- The male model has 402 muscle parts, which are **200 distinct muscles** once left and right are merged.
- Wikidata (CC0, already used for Latin and Hebrew names) covers, for those 200 muscles:
  origin 107, insertion 92, nerve 137, action 97, blood supply only 27.
  About half the facts can be imported; the rest must be written and every card reviewed.
- The model has 143 nerve parts, but many named nerves are missing (e.g. the suprascapular nerve).
  Nerves can be shown on the model only where the nerve exists in it.
- Settings are stored in the WebView's localStorage. That is fine for settings,
  but study sets and notes are the user's own work and need sturdier storage.
- No automated tests exist today; checks so far were manual browser scripts.

---

## 0. Decisions to confirm before building

- [x] **Which muscles get cards first.** All 200, or start with the upper and lower limb (about 110, the most-tested at first-year level)?
- [x] **Blood supply.** Show it only when reviewed, or drop it from the card in 1.2? (Wikidata has only 27.)
- [ ] **Who reviews.** Each card has to be checked by a medical, physio or nursing student (budget about $100–300). The app ships only reviewed cards.
- [x] **Hebrew.** Card facts in English only for 1.2, Hebrew labels kept for names? (Translating ~1,000 facts is a second review job.)
- [x] **Sharing format.** A link that opens the app, or a short code to type in? (A link needs a small web page; a file or text code needs nothing.)

## 1. Muscle data pipeline (build time)

- [x] 1.1 Fetch from Wikidata for every muscle FMA id: origin (P3490), insertion (P3491), nerve (P3189), action (P3310), artery (P2286). Store as `data/wikidata/muscles.tsv`, same as the existing Latin and Hebrew fetch.
- [x] 1.2 Merge left and right parts and muscle heads (e.g. the biceps' two heads) into one card per muscle, with sensible names.
- [x] 1.3 Map fact targets to model parts where possible: origin and insertion bones (scapula, humerus...), the nerve and the artery. Record "not in model" when missing.
- [x] 1.4 Write the missing facts into one reviewed source file, `data/muscles/cards.csv`: one row per muscle, with source and reviewed columns.
- [x] 1.5 Review sheet: export the CSV as a spreadsheet the reviewer ticks through. The build **refuses** to ship a card not marked reviewed.
- [x] 1.6 Validator: every card points to a real muscle, every listed bone or nerve resolves, no empty required fields, text length fits the card.
- [x] 1.7 Attribution: Wikidata is CC0, so no licence trouble. Add a credit line in Credits anyway.

## 2. Origin and insertion on the model

- [x] 2.1 At build time, find where each muscle touches its origin and insertion bones: muscle vertices within a few mm of that bone's surface.
- [x] 2.2 Store a small "attachment" point and area per end (a few bytes per muscle).
- [x] 2.3 Draw the two pins (orange origin, white insertion) on the model and tint the touching area of the bone.
- [x] 2.4 Pins follow the camera, stay out of the top bar, and hide when the attachment is behind the body.
- [x] 2.5 Fallback when contact can't be found: highlight the whole bone, no pin.
- [x] 2.6 Check by eye a sample of 30 muscles across the body; list and fix wrong ones by hand.

## 3. Muscle card UI

- [x] 3.1 The info drawer shows the card for any muscle that has one: origin, insertion, nerve, action (and blood supply if kept).
- [x] 3.2 Tapping origin or insertion frames that attachment and pulses it.
- [x] 3.3 "Show" on the nerve: when the nerve exists in the model, turn on the nerve layer, highlight it and frame it. Otherwise no button.
- [x] 3.4 Muscles without a reviewed card keep today's drawer, with no empty rows.
- [x] 3.5 Phone and iPad layouts, collapsed and expanded sheet, Hebrew (RTL) layout, large text sizes.
- [x] 3.6 Search finds muscles by their attachments too: "greater tubercle" lists the muscles that insert there.

## 4. Study sets and notes

- [x] 4.1 Data model: a set has a name, an optional exam date and items. An item is a concept id with an optional note and a review state.
- [x] 4.2 Storage that survives updates: the Capacitor Preferences plugin, or a file in the app's documents. Save on every change, and write a backup copy.
- [x] 4.3 Migrations: a version number on the saved data, and tests that old data loads.
- [x] 4.4 "Add to set" on every structure, not only muscles: pick a set or create one in place.
- [x] 4.5 A note per item: plain text, saved as you type.
- [x] 4.6 A "Study" sheet listing the sets, opened from a new top-bar button.
- [x] 4.7 Set screen: progress (Known / Shaky / New), the list, rename, delete (with undo), reorder, remove item.
- [x] 4.8 "Show on body": highlights every item of the set on the model (uses the focus mode built for Explode).
- [x] 4.9 Empty states: no sets yet, empty set. Each tells you what to do next.

## 5. 3D flashcards

- [x] 5.1 Review session: the camera frames one item and highlights it, with no name, the drawer and search hidden.
- [x] 5.2 Reveal shows name and card facts; then Again / Shaky / Knew it.
- [x] 5.3 Spacing: a simple Leitner box system. Again comes back in this session; Knew it moves the card later. No scores or streaks.
- [x] 5.4 Choose what to review: due cards, all, or only shaky.
- [x] 5.5 The model stays touchable: rotate while guessing; tapping does not reveal the answer.
- [x] 5.6 Leaving halfway keeps progress; reopening continues.
- [x] 5.7 Tiny structures (nerves, small bones) are framed close enough to see; skin and covering layers are hidden around them.

## 6. Sharing a set

- [x] 6.1 Encode a set as a short text (ids and names, no notes unless chosen) in a link or code.
- [x] 6.2 Share uses the iOS share sheet (WhatsApp, Messages...).
- [x] 6.3 Opening the link or pasting the code shows a preview, then "Add to my sets".
- [x] 6.4 Bad or old codes give a clear message. Unknown ids are skipped and reported.

## 7. Quality: checks before release

- [x] 7.1 Unit tests (Vitest): card data loading, set storage and migrations, Leitner scheduling, share encoding and decoding.
- [x] 7.2 Browser tests (the existing Puppeteer scripts turned into a test suite): add to set, note persists after reload, flashcard session, share round-trip, Hebrew layout.
- [x] 7.3 Data tests: the validator from 1.6 runs in `npm run build`. A broken card fails the build.
- [ ] 7.4 Performance: card data loads lazily, the app's start time stays the same, no frame drops when pins show. Measure on a real iPhone.
- [x] 7.5 Accessibility: VoiceOver labels on pins, cards and flashcard buttons; touch targets at least 44 pt; contrast.
- [x] 7.6 Edge cases: 0 sets, 500 items in one set, very long notes, deleting a set mid-review, switching layers mid-review, storage full.
- [x] 7.7 Regression: Explode, search, tips, layers and the splash still work (rerun the 1.1 checks).
- [ ] 7.8 TestFlight round on your phone, with a list of things to try; fix what you find before submitting.

## 8. Release

- [x] 8.1 Tips: one new tip for study sets (shown once).
- [x] 8.2 Store: new screenshots (muscle card, study set, flashcards), description, What's New, review notes.
- [x] 8.3 Version 1.2, Codemagic release build, attach in App Store Connect; you press Submit.
- [ ] 8.4 After launch: watch crash reports and reviews for a week.

---

## Order of work

1 → 2 → 3 first: they make the muscle card, the base of everything. The review in 1.5 can run in parallel while 4–6 are built.
4 → 5 → 6 after. 7 runs alongside, not only at the end. 8 last.

Rough size: 1–3 about a week of work, 4–6 about a week, 7–8 a few days, plus waiting on the reviewer.
