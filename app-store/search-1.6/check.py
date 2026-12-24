"""Checks the 1.6 search text: Apple's lengths, all 14 locales, no word twice in one locale, no other apps' names.

    python3 app-store/search-1.6/check.py
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LOCALES = ['en-US', 'es-ES', 'es-MX', 'pt-BR', 'fr-FR', 'fr-CA', 'de-DE', 'it', 'ru', 'tr', 'ar-SA', 'he', 'zh-Hans', 'ja']
LIMITS = {'name': 30, 'subtitle': 30, 'keywords': 100}
OTHER_APPS = ['complete anatomy', 'essential anatomy', 'visible body', 'teachmeanatomy', 'teach me', 'kenhub', 'biodigital', 'netter', 'anatomist', 'osmosis', 'amboss', 'voka']


def words(text):
    return [w for w in re.split(r'[^\w]+', text.lower()) if w]


def problems(texts):
    out = [f'missing {l}' for l in LOCALES if l not in texts]
    for locale, t in texts.items():
        for field, limit in LIMITS.items():
            if not 0 < len(t[field]) <= limit:
                out.append(f'{locale} {field}: {len(t[field])}/{limit}')
        if ', ' in t['keywords'] or ',,' in t['keywords']:
            out.append(f'{locale}: a space or a gap wastes keyword characters')
        seen = {}
        for field in LIMITS:
            for w in words(t[field]):
                if w in seen:
                    out.append(f'{locale}: "{w}" in {seen[w]} and {field}')
                seen[w] = field
        # Chinese and Japanese have no spaces: look for a keyword inside the visible text instead.
        if locale in ('zh-Hans', 'ja'):
            for k in t['keywords'].split(','):
                if k in t['name'] or k in t['subtitle']:
                    out.append(f'{locale}: "{k}" is already in the name or subtitle')
        every = ' '.join(t[f] for f in LIMITS).lower()
        out += [f'{locale}: another app, "{o}"' for o in OTHER_APPS if o in every]
    return out


if __name__ == '__main__':
    texts = json.load(open(os.path.join(HERE, 'text.json'), encoding='utf-8'))
    found = problems(texts)
    for locale, t in texts.items():
        print(f"{locale:8}{len(t['name']):3}{len(t['subtitle']):4}{len(t['keywords']):5}  {t['name']} | {t['subtitle']} | {t['keywords']}")
    print('\n'.join(found) or 'all good')
    sys.exit(bool(found))
