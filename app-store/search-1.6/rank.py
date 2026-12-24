"""Where Body Explorer shows up for the searches that matter, compared with an earlier run.

    python3 app-store/search-1.6/rank.py                      all countries (about 4 minutes), compared with the baseline
    python3 app-store/search-1.6/rank.py us de                some countries
    python3 app-store/search-1.6/rank.py --save ranks-x.json  also keep the result

It asks Apple's public iTunes Search API, which returns at most 200 apps per search. That list is close to App Store
search but not the same, so read it as a trend. Wait two to three weeks after a release before comparing. Only the search
words are sent.
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
APP = 6823626044
BASELINE = os.path.join(HERE, 'baseline-2026-12-24.json')


def rank(country, term):
    """(place or None, how many apps came back), or None if Apple doesn't answer."""
    url = 'https://itunes.apple.com/search?' + urllib.parse.urlencode({'term': term, 'country': country, 'entity': 'software', 'limit': 200})
    for _ in range(3):
        try:
            with urllib.request.urlopen(url, timeout=20) as answer:
                found = json.load(answer)['results']
            return next((i + 1 for i, a in enumerate(found) if a['trackId'] == APP), None), len(found)
        except Exception:
            time.sleep(15)  # Apple allows about 20 searches a minute.
    return None


def main(args):
    save = None
    if '--save' in args:
        i = args.index('--save')
        save = args[i + 1]
        args = args[:i] + args[i + 2:]
    before = json.load(open(BASELINE, encoding='utf-8'))
    now = {}
    for country, terms in before['ranks'].items():
        if args and country not in args:
            continue
        now[country] = {}
        for term, old in terms.items():
            got = rank(country, term)
            if got is None:
                print(f'{country}  {term}: no answer')
                continue
            now[country][term] = {'rank': got[0], 'of': got[1]}
            a, b = old['rank'], got[0]
            change = '' if a == b else 'new' if a is None else 'gone' if b is None else f'{a - b:+d}'
            print(f"{country}  {term}: {b or '-'} of {got[1]}  (was {a or '-'})  {change}", flush=True)
            time.sleep(3.2)
    if save:
        with open(save, 'w', encoding='utf-8') as f:
            json.dump({'date': time.strftime('%Y-%m-%d'), 'ranks': now}, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main(sys.argv[1:])
