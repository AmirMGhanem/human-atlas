# Screenshot order test (draft, not in App Store Connect)

**Question:** which first three pictures make more people download? Those are the ones shown in search results.

**How:** product page optimization in App Store Connect. The same ten pictures in another order; no new pictures, icon,
name or text, so the order is the only difference.

| | 1 | 2 | 3 | then |
|---|---|---|---|---|
| Now | 01 hero | 02 quiz | 03 organs | 04 play, 05 heart, 06 study, 07 boards, 08 eye, 09 card, 10 offline |
| A "Play first" | 02 quiz | 04 play | 01 hero | 03 organs, 05 heart, 06 study, 07 boards, 08 eye, 09 card, 10 offline |
| B "Go inside" | 05 heart | 03 organs | 02 quiz | 01 hero, 04 play, 06 study, 08 eye, 07 boards, 09 card, 10 offline |

- A expects: people searching "anatomy quiz" want to see a game at once.
- B expects: the open heart is what other anatomy apps don't show, so it stops the scrolling.

**Settings:** reference name "1.6 screenshot order", English (US) only, iPhone and iPad in the same order.

**Traffic decides the size.** A test runs at most 90 days and can't be changed once started, and each extra version makes
it slower ([Apple](https://developer.apple.com/app-store/product-page-optimization/)). App Store Connect shows an estimate
before the start:

- Under 90 days with both: 66% of the traffic, A and B.
- Under 90 days only with one: A alone, 50%.
- Longer than 90 days even with one: don't start. Keep the order, and look again when there are more visitors. With a few
  dozen downloads a week this is the likely answer.

**Result:** decide at 90% confidence, not after the first good days. If nothing wins, keep the current order.

**When:** after 1.6 is live and its new name has settled for two weeks, and not during an in-app event. Otherwise the
test measures those instead.
