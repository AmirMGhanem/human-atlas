"""How Game Center for Body Explorer was set up in App Store Connect (1.5). A record of the ids and settings, which are
permanent once live; the app's half is app/play/countries.ts.

Leaderboards  (integer, best score, high to low)
  com.burrowcode.bodyexplorer.week              weekly XP, starts over Monday 00:00 UTC
  com.burrowcode.bodyexplorer.week.<cc>         the same per country (the 63 in countries.ts)
  com.burrowcode.bodyexplorer.rush, .survival   all-time best of ranked rounds
Challenges (iOS 26)   ...challenge.rush, .survival   on the two boards above, repeatable
Activities (iOS 26)   ...activity.daily, .rush, .survival   deep links from the Games app
Achievements          ...badge.<id>   pictures in app-store/badges, texts from app/locales
"""
RECURRENCE = {"recurrenceStartDate": "2026-12-28T00:00:00Z", "recurrenceDuration": "PT168H", "recurrenceRule": "FREQ=DAILY;INTERVAL=7"}
POINTS = dict(first=10,daily=10,streak7=50,streak30=100,flawless=50,combo10=50,rush10=50,rush20=100,survive20=50,survive40=100,level10=50,level20=100,found100=25,found1000=100,organs=50)  # 895 of Apple's 1000
