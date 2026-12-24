# In-app events (drafts, not in App Store Connect)

Two events for the first weeks of 1.6. Limits: name 30, short description 50, long description 120 characters; at most
31 days; shown up to 14 days before the start
([Apple](https://developer.apple.com/app-store/in-app-events/)). Every event needs a link into the app. Those links
(`bodyexplorer://…`) work from 1.6, so neither event can start before 1.6 is live. Each event is reviewed on its own.

## 1. Seven Days of Anatomy

| Field | Text |
|---|---|
| Reference name | Daily week 1 |
| Badge | Challenge |
| Name | Seven Days of Anatomy |
| Short description | Five structures a day, for one full week. |
| Long description | Find the day's five structures on the 3D body, seven days in a row, and earn the "One full week" badge. |
| Link | `bodyexplorer://daily` |
| When | Monday to Sunday, first full week at least 7 days after 1.6 is live; shown from 7 days before |
| Where, for whom | All countries; purpose "Appropriate for all users"; free, no purchase needed |

Why: it brings people back every day, and people who already have the app see it too. The badge exists (`streak7`).
Any learning counts towards the streak, so the daily alone is enough.

Pictures: card 1920×1080, detail 1080×1920. The body with five lit structures and seven day circles, no text (Apple puts
the text on top).

## 2. Exam Week Rush

| Field | Text |
|---|---|
| Reference name | Leaderboard week 1 |
| Badge | Competition |
| Name | Exam Week Rush |
| Short description | One week to climb the world leaderboard. |
| Long description | Play any game from Monday to Sunday. Your points count for the world and for your country's leaderboard. |
| Link | `bodyexplorer://rush` |
| When | Monday 00:00 to Sunday 23:59 UTC, two or three weeks after the first event, in January or May (exams) |
| Where, for whom | All countries; purpose "Appropriate for all users"; free, no purchase needed |

Why: the weekly leaderboards already start on Monday 00:00 UTC, so nothing has to be built. They need Game Center; the
game itself works without it. Hold it only when the boards have some players, because an empty leaderboard looks sad.

Pictures: the Rush picture of the app (`public/play/rush.webp`) as a scene in 16:9 and 9:16, no text.

## Before sending either

- Names and descriptions in the other 13 locales, once the English is agreed.
- Test the link on a phone: type it in Notes and tap it, with the app closed and with it open.
