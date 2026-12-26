# Search text for 1.6

For version 1.6. Nothing here is in App Store Connect yet, and `../metadata/` still holds the text of 1.5.

- `text.json`: name, subtitle and keywords for the 14 store locales.
- `check.py`: lengths (30/30/100), all locales present, no word twice in a locale, no other apps' names.
- `baseline-2026-12-24.json`: our place for 49 searches in 12 countries, and the text of 1.5.
- The rest of the 1.6 page (description, What's New, review notes) is in `../release-1.6/`.
- `app-privacy.md`: what to answer under App Privacy, and why.
- `rank.py`: runs the same searches again and shows the change.

## Where we stood (24 December 2026)

| Search (US) | Place | Search (US) | Place |
|---|---|---|---|
| body explorer | 1 | anatomy flashcards | 90 |
| anatomy offline | 3 | anatomy atlas | 112 |
| human anatomy | 30 | anatomy quiz, anatomy game, learn anatomy | not in the results |
| human body 3d | 53 | anatomy, human body, skeleton, organs | not in the results |
| 3d anatomy | 54 | muscle anatomy, heart anatomy, bones quiz | not in the results |
| muscles anatomy | 69 | medical student, anatomy free | not in the results |

Elsewhere: Israel אנטומיה 23 and anatomy 41, China 解剖 26 and 人体 30, Saudi Arabia تشريح 30, Brazil anatomia 3d 48,
Russia анатомия человека 66, Italy corpo umano 73, Japan 解剖学 74, Spain cuerpo humano 86, France corps humain 106,
Germany anatomie 3d 160, Turkey nowhere.

Results come from the iTunes Search API (first 200 apps), which is close to App Store search but not the same.

## What the changes follow

- The name counts most, then the subtitle, then the keywords. Apple doesn't publish weights; this is common experience.
- Words of one locale are combined with each other, so a word is written once and never repeated.
- "Quiz", "game" and "learn" describe what 1.5 added. The 1.5 text has "quiz" only among the English keywords.
- Names and subtitles are read by people too, so they are phrases and not lists.

| Locale | Change | Why |
|---|---|---|
| en-US | "Quiz" into the name; subtitle "Human atlas to learn & play"; "game" and "offline" in the keywords | Makes "anatomy quiz", "learn anatomy" and "anatomy game" possible, and keeps "human anatomy" and "anatomy atlas". Risk: "offline" moves from the subtitle to the keywords, so place 3 for "anatomy offline" may drop. That is a rare search; "anatomy quiz" is not. |
| es-ES | Subtitle "Atlas del cuerpo humano y quiz"; "juego", "aprender", "humana" added | "cuerpo humano" (86) was split over two fields; "anatomía humana" was not covered. |
| es-MX | As es-ES, with four English keywords | Also counts in the US, see below. |
| pt-BR | Subtitle "Atlas do corpo humano e quiz"; "jogo", "estudar", "humana" added | "Quiz" moves up; "offline" moves to the keywords. |
| fr-FR | Name and subtitle stay; "jeu", "apprendre", "humaine" added; "nerf", "rein", "oeil" and others out | The visible text already covers "corps humain" and "quiz". |
| fr-CA | Own keywords | "ifsi" and "pass" mean nothing in Canada; "soins infirmiers" and "physio" do. |
| de-DE | "3D-Anatomie" becomes "Anatomie 3D"; subtitle "Körper-Atlas, Quiz & Lernspiel"; "lernen" in the keywords | The name now matches what people type; "3D" and "Anatomie" were repeated in the subtitle. |
| it | Subtitle "Atlante del corpo umano e quiz"; "gioco", "imparare" added | "corpo umano" (73) was not in the visible text. |
| ru | "Анатомия 3D" in the order people type; subtitle "Атлас тела человека и игра"; "викторина", "тест", "учить" added | Quiz, game and learning were missing. |
| tr | "Quiz" in the name; subtitle "İnsan vücudu atlası ile öğren"; "oyun", "3d" added | People type both "3B" and "3D". |
| ar-SA | "اختبار" (quiz) in the name; "learn and play" in the subtitle; "الانسان" without the hamza | Most people type it without the hamza, and we were nowhere for "جسم الانسان". |
| he | Subtitle says quiz and game; "ללמוד" added | The name already ranks 23 for "אנטומיה", so it stays. |
| zh-Hans | "解剖学图谱测验" in the name; learning by playing in the subtitle; "游戏", "答题" added | Atlas and quiz are what people look for. |
| ja | "クイズ" in the name; "人体アトラス" in the subtitle; "図鑑", "ゲーム", "オフライン" added | "人体" was nowhere. |

## Second look for Move (26 December 2026)

1.6 now also has Move, so words such as joints, movement, kinesiology and physiology were weighed against the weakest
keywords. For each word we looked at what the App Store suggests while typing it, and at the apps the iTunes Search API
returns. Suggestions show what people type, not how often.

| Word | What the App Store suggests | Decision |
|---|---|---|
| physiology | "anatomy and physiology" in most of our languages; the first results often have few ratings | In, next to "anatomy" in the name |
| kinesiology | "muscles and kinesiology", "kinesiology quiz" | In through es-MX, which also counts in the US |
| joints, movement | Woodwork, chat apps, mortgages, photo filters. The other languages are no better | Out, except where there was free space (zh-Hans, ja) |
| biomechanics | A handful of small apps; the results are strength and cycling apps | Out |
| physiotherapy | Exercise plans and clinics, mostly for patients | Not added |

| Locale | Out | In | Why |
|---|---|---|---|
| en-US | eye, lungs | physiology | Suggestions for "eye" are eye tests and games |
| es-ES | cerebro | fisiología | "anatomía & fisiología" is suggested |
| es-MX | physiology, joints | fisiología, kinesiology | "physiology" moved to en-US; "joints" finds woodwork |
| pt-BR | cérebro | fisiologia | "anatomia e fisiologia humana" is suggested |
| fr-FR | cerveau, pass | physiologie | "pass" finds pass Culture and travel cards, not the first year of medicine |
| de-DE | physikum | physiologie | Nothing is suggested for "physikum" (we were 42nd there) |
| it | cervello | fisiologia | "anatomia e fisiologia" is suggested |
| ru | лёгкие | физиология | The word also means "easy": the suggestions are easy games |
| tr | akciğer | fizyoloji | Suggested alone and with the TUS exam |
| zh-Hans | | 运动 | Free space; makes "运动解剖" (sports anatomy) possible |
| ja | | 運動学, 生理学, 関節 | Free space; all three are school subjects or suggested |

Unchanged: fr-CA ("physio" already works there and "physiologie" is hardly suggested), ar-SA and he (nothing is suggested for
either word). The words for brain and lungs that went out are still in the description, which Apple's search does not use.
Judge the change together with the rest after launch.

## Locales that also count in the US

Apple's own table
([App Store localizations](https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations),
read on 24 December 2026) lists for the United States: English (US), plus Arabic, Chinese (Simplified and Traditional),
French, Korean, Portuguese (Brazil), Russian, Spanish (Mexico) and Vietnamese.

- We have Arabic, Chinese (Simplified), French, Portuguese, Russian and Spanish (Mexico) already.
- Words are not combined across locales, so English words only help next to "anatomy" in the same locale. es-MX therefore
  has `anatomy,skull,spine,kinesiology`, none of which are in the English text. It gives up "corazón", "cerebro",
  "riñón", "humana" and "enfermería" for Mexico. If Mexico matters more to you, use the es-ES keywords there.
- The other locales keep words in their own language: they are read by people in those countries first.
- Korean, Vietnamese and Traditional Chinese are left out on purpose. The app isn't in those languages, and a store page
  that says otherwise earns bad ratings.

## After 1.6 is live

1. Wait two to three weeks, then `python3 app-store/search-1.6/rank.py --save app-store/search-1.6/ranks-<date>.json`.
2. Judge by "anatomy quiz", "learn anatomy", "anatomy game" and "human anatomy". If "human anatomy" falls well below 30,
   put "Human anatomy" back into the subtitle.
3. Change one thing at a time. Name, subtitle and keywords can only change with a new version.

The translations were written by AI and have not been read by native speakers.
