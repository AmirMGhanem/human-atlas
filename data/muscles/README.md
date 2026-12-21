# Muscle cards

`cards.json` holds the facts shown on each muscle card: origin, insertion, nerve (with roots), main blood supply,
action and group, in English and Hebrew. `scripts/build-cards.mjs` turns it into `public/atlas/male/cards.json` and
finds where each muscle touches its origin and insertion bones in the model, for the pins.

One card per muscle (`key`): sides, heads and parts of a muscle share it. The key is the muscle part's name with side,
head/part prefixes and "muscle" removed (see `cardKey` in the build script).

## How the facts were made

1. Wikidata (CC0) supplied origin, insertion, nerve, action and artery statements for about two thirds of the muscles,
   linked by FMA id. They were used as a cross-check only: about twenty were wrong and were corrected.
2. Every card was written from standard textbook anatomy (Gray's, Moore, Netter level), with a confidence level and
   notes on where sources disagree.
3. A second, independent review checked every card's English and Hebrew and the structures it links to. It fixed 26
   cards and disputed one (superficial perineal: the model part may be the whole muscle group).

`review.status` must be `verified` for a card to ship; the build fails on missing facts, structures the model doesn't
have, or text over the length limits. Both passes were done by AI; a human anatomy expert review is still to come
(`review.by`). Mistakes reported by users go through GitHub issues (the card's "Report a mistake" link).

## Fields

`name`, `group`, `origin`, `insertion`, `nerve`, `artery`, `action`: `{en, he}`.
`origin.bones`, `insertion.bones`: names of model structures (side removed, lower case) the attachment touches.
`nerve.model`, `artery.model`: names of that nerve or artery in the model, when it is modelled (few nerves are).
`confidence`, `notes`: from the writer. `review`: `{status, by, changes}`.
