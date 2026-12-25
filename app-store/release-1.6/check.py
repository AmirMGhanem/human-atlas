"""Checks the 1.6 store page: every locale, Apple's lengths, the links Apple wants next to a subscription, no prices, and no
claim that 1.6 made untrue. Also that all screenshots are there, in the right size and without transparency.

    python3 app-store/release-1.6/check.py [--text]      # --text: skip the screenshots
"""
import importlib.util
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# Names, subtitles and keywords have their own checks.
_spec = importlib.util.spec_from_file_location('search_check', os.path.join(HERE, '..', 'search-1.6', 'check.py'))
search = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(search)

SHOTS = {'en-US': '', 'es-ES': 'es', 'es-MX': 'es', 'pt-BR': 'pt', 'fr-FR': 'fr', 'fr-CA': 'fr', 'de-DE': 'de', 'it': 'it', 'ru': 'ru', 'tr': 'tr', 'ar-SA': 'ar', 'he': 'he',
         'zh-Hans': 'zh', 'ja': 'ja'}
SIZES = {'iphone-6.9': (1320, 2868), 'ipad-13': (2064, 2752)}
LIMITS = {'description': 4000, 'promotionalText': 170, 'whatsNew': 4000}
LINKS = ['https://www.apple.com/legal/internet-services/itunes/dev/stdeula/', 'https://bodyexplorer.net/privacy/']
# Said until 1.5 and no longer true: rooms use a server, and Pro costs money.
UNTRUE = ['nothing is collected', 'nothing collected', 'no data', 'ningún dato', 'nada é coletado', 'aucune donnée', 'keine daten', 'nessun dato', 'данные не собираются', 'hiçbir veri',
          'ولا يُجمع أي شيء', 'שום מידע לא נאסף', '不收集任何数据', 'データ収集も一切', 'everything free', 'everything is free', 'completely free', '100% free']
PRICE = re.compile(r'[$€£₪¥₽₺]\s?\d|\d\s?[$€£₪¥₽₺]|\d[.,]\d\d\b(?!\d)')


def problems(texts):
    out = search.problems({l: {k: t[k] for k in search.LIMITS} for l, t in texts.items()})
    for locale, t in texts.items():
        for field, limit in LIMITS.items():
            if not 0 < len(t[field]) <= limit:
                out.append(f'{locale} {field}: {len(t[field])}/{limit}')
        out += [f'{locale}: no link to {l}' for l in LINKS if l not in t['description']]
        every = ' '.join(t.values())
        out += [f'{locale}: "{u}" is not true in 1.6' for u in UNTRUE if u in every.lower()]
        out += [f'{locale}: another app, "{o}"' for o in search.OTHER_APPS if o in every.lower()]
        out += [f'{locale}: a price, "{m}"' for m in PRICE.findall(every)]
        if 'Body Explorer Pro' not in t['description']:
            out.append(f'{locale}: Pro is not described')
    return out


def shots(locale, device):
    folder = os.path.join(HERE, '..', 'screenshots', SHOTS[locale], device)
    return [os.path.join(folder, f) for f in sorted(os.listdir(folder)) if f.endswith(('.png', '.jpg'))] if os.path.isdir(folder) else []


def shot_problems():
    from PIL import Image
    out = []
    for locale in SHOTS:
        for device, size in SIZES.items():
            files = shots(locale, device)
            if len(files) != 10:
                out.append(f'{locale} {device}: {len(files)} screenshots, not 10')
            for f in files:
                with Image.open(f) as im:
                    if im.size != size or im.mode != 'RGB':
                        out.append(f'{f}: {im.size} {im.mode}')
    return out


def load():
    """All texts of a locale: name, subtitle and keywords live in ../search-1.6/text.json, the rest here."""
    read = lambda *f: json.load(open(os.path.join(HERE, *f), encoding='utf-8'))
    names, rest = read('..', 'search-1.6', 'text.json'), read('store-text.json')
    return {l: {**names[l], **t} for l, t in rest.items()}


if __name__ == '__main__':
    texts = load()
    found = problems(texts) + ([] if '--text' in sys.argv else shot_problems())
    for locale, t in texts.items():
        print(f"{locale:8} description {len(t['description']):4}  promotional {len(t['promotionalText']):3}  what's new {len(t['whatsNew']):4}")
    print('\n'.join(found) or 'all good')
    sys.exit(bool(found))
