# The 1.6 store page

| File | What |
|---|---|
| `store-text.json` | Description, promotional text and What's New for the 14 store locales. Names, subtitles and keywords are in `../search-1.6/text.json`. |
| `review-notes.txt` | Notes for App Review. |
| `privacy-and-age.md` | App Privacy answers (by hand) and why the age rating stays. |
| `pro-screen-for-review.png` | The review screenshot both subscriptions need. Prices in it are the US ones, from a stand-in shop. |
| `check.py` | Lengths, links, prices, claims that 1.6 made untrue, and the screenshots. |
| `publish.py` | Creates 1.6 in App Store Connect and fills it in. |

The text promises what `app/entitlements.ts` and `app/pro.ts` do: 1 exam a month, 3 weak spots, 3 days of the plan and 3 rooms a
day are free, and Pro is a gift in Israel (said only in the Hebrew text). It also counts
13 movements (`app/move/`), 408 structures with longer texts (the ones in the 26 ready-made sets, not all 3,400) and says Move is
drawn to explain, not measured. If those numbers change, change the text. The
translations were written by AI and have not been read by native speakers.

## Screenshots

01 body, 02 Move (the knee), 03 practical exam (these three show in search results), 04 live room, 05 quiz, 06 organs, 07 heart,
08 flashcards, 09 weak spots (marked "Pro"), 10 muscle card. Move took the place of the avatar maker, the only picture without
anatomy; avatars still show in 04. The daily fact has no picture: it is a page of text, and every other panel says more. Captions: `../src/captions/`. Rendering: `../src/render-all.sh`.

## Publishing, once 1.5 is on the App Store

1. `python app-store/release-1.6/publish.py` looks and changes nothing. It stops while another version is in progress.
2. The same with `--write` does it and reads everything back; `--verify` only compares. Building the page twice is harmless.
3. By hand in App Store Connect, because the API can't or because it is the owner's decision:
   - App Privacy: `privacy-and-age.md`, just before submitting.
   - Monetization → Subscriptions: both must say "Ready to Submit" (upload
     `pro-screen-for-review.png` as the review screenshot of each). Then "Add for Review" on
     the group and on both subscriptions, into the same submission as 1.6: Apple takes the first ones only with a version.
   - Version 1.6 → Add for Review → Submit.
