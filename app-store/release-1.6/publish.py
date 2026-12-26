"""Puts the 1.6 store page into App Store Connect: version, text in 14 locales, URLs, screenshots, build, review notes.

    python publish.py            looks only, and says what it would do
    python publish.py --write    does it, then reads everything back
    python publish.py --verify   compares what is there with the files here

Needs pyjwt[crypto], requests and Pillow, the keys in ~/.body-explorer-secrets/apple (ids.env and AuthKey_*.p8), and the
screenshots of all languages (src/render-all.sh). Can be run again: what is already right is left alone.

It stops if any other version is being prepared, waiting or in review, writes only to 1.6, and never submits: that is the
owner's button. Not possible here: App Privacy answers (privacy-and-age.md), and the first subscriptions are added to the
submission by hand.
"""
import glob
import hashlib
import io
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import jwt
import requests
from PIL import Image

import check

VERSION = '1.6'
# Build 15 is the first one with Move, the daily fact and the longer texts, which the page describes.
FIRST_BUILD = 15
API = 'https://api.appstoreconnect.apple.com'
SUPPORT, PRIVACY = 'https://bodyexplorer.net/support/', 'https://bodyexplorer.net/privacy/'
DISPLAYS = {'iphone-6.9': 'APP_IPHONE_67', 'ipad-13': 'APP_IPAD_PRO_3GEN_129'}
# Another version in any other state than these means: wait.
FINISHED = {'READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION', 'REMOVED_FROM_SALE', 'DEVELOPER_REMOVED_FROM_SALE'}
EDITABLE = {'PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'}
CONTACT = ('contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail')
HERE = os.path.dirname(os.path.abspath(__file__))
SECRETS = os.path.expanduser('~/.body-explorer-secrets/apple')
WRITE = '--write' in sys.argv

ids = dict(l.strip().split('=', 1) for l in open(f'{SECRETS}/ids.env') if '=' in l)
ids = {k: v.strip('"\' ') for k, v in ids.items()}
APP = ids['app_id']
key = open(glob.glob(f'{SECRETS}/AuthKey_*.p8')[0]).read()
frozen = set()  # ids of every version, page and text that isn't 1.6: a write that names one is a bug


def stop(why):
    sys.exit(f'STOPPED: {why}')


def token():
    return jwt.encode({'iss': ids['issuer_id'], 'exp': int(time.time()) + 900, 'aud': 'appstoreconnect-v1'}, key, algorithm='ES256', headers={'kid': ids['key_id'], 'typ': 'JWT'})


def call(method, path, body=None, missing_ok=False):
    for wait in (2, 4, 8, 16, 32, 0):
        r = requests.request(method, API + path, headers={'Authorization': f'Bearer {token()}'}, json=body, timeout=60)
        if r.status_code not in (429, 500, 502, 503, 504) or not wait:
            break
        time.sleep(wait)
    if r.status_code == 404 and missing_ok:
        return {}
    if r.status_code >= 400:
        stop(f'{method} {path}: {r.status_code} ' + '; '.join(e.get('detail', '') for e in r.json().get('errors', [])))
    return r.json() if r.text else {}


def get(path, **k):
    return call('GET', path, **k).get('data')


def write(method, path, typ=None, attributes=None, relationships=None, id=None, data=None):
    if not WRITE:
        stop(f'tried to write without --write: {method} {path}')
    body = None
    if typ:
        body = {'data': {'type': typ, **({'id': id} if id else {}), **({'attributes': attributes} if attributes else {}),
                         **({'relationships': {k: {'data': {'type': t, 'id': i}} for k, (t, i) in relationships.items()}} if relationships else {})}}
    elif data is not None:
        body = {'data': data}
    if 'reviewSubmission' in path or any(i in path or i in str(body) for i in frozen):
        stop(f'refused: {method} {path} is not part of {VERSION}')
    return call(method, path, body).get('data')


def versions():
    return get(f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS&limit=50')


def by_locale(path):
    return {x['attributes']['locale']: x for x in get(path)}


def find_version():
    """1.6 if it exists, and the version it follows. Stops when it isn't 1.6's turn."""
    all_ = versions()
    mine = next((v for v in all_ if v['attributes']['versionString'] == VERSION), None)
    others = [v for v in all_ if v is not mine]
    for v in others:
        frozen.add(v['id'])
        a = v['attributes']
        if a['appVersionState'] not in FINISHED:
            return mine, None, f"{a['versionString']} is {a['appVersionState']}. Run this again once it is on the App Store."
    if mine and mine['attributes']['appVersionState'] not in EDITABLE:
        return mine, None, f"{VERSION} is {mine['attributes']['appVersionState']} and can't be edited."
    live = max((v for v in others if v['attributes']['appVersionState'] == 'READY_FOR_DISTRIBUTION'), key=lambda v: [int(n) for n in v['attributes']['versionString'].split('.')])
    return mine, live, None


def find_build():
    r = call('GET', f'/v1/builds?filter[app]={APP}&filter[preReleaseVersion.version]={VERSION}&filter[processingState]=VALID&filter[expired]=false&limit=200')
    ok = [b for b in r['data'] if int(b['attributes']['version']) >= FIRST_BUILD]
    return max(ok, key=lambda b: int(b['attributes']['version']), default=None)


def picture(file):
    """Name and bytes as uploaded: JPEG, because Apple refuses transparency and PNGs take five times as long."""
    data = open(file, 'rb').read()
    if file.endswith('.png'):
        buf = io.BytesIO()
        Image.open(file).convert('RGB').save(buf, 'JPEG', quality=94, subsampling=0)
        data = buf.getvalue()
    return os.path.basename(file)[:-4] + '.jpg', data


def sets_of(loc_id):
    return {s['attributes']['screenshotDisplayType']: s['id'] for s in get(f'/v1/appStoreVersionLocalizations/{loc_id}/appScreenshotSets')}


def shots_there(set_id):
    return [(s['attributes']['fileName'], s['attributes']['sourceFileChecksum'], (s['attributes']['assetDeliveryState'] or {}).get('state'), s['id'])
            for s in get(f'/v1/appScreenshotSets/{set_id}/appScreenshots?limit=50')]


def upload(set_id, name, data):
    s = write('POST', '/v1/appScreenshots', 'appScreenshots', {'fileName': name, 'fileSize': len(data)}, {'appScreenshotSet': ('appScreenshotSets', set_id)})
    for op in s['attributes']['uploadOperations']:
        requests.request(op['method'], op['url'], headers={h['name']: h['value'] for h in op['requestHeaders']}, data=data[op['offset']:op['offset'] + op['length']], timeout=120).raise_for_status()
    write('PATCH', f"/v1/appScreenshots/{s['id']}", 'appScreenshots', {'uploaded': True, 'sourceFileChecksum': hashlib.md5(data).hexdigest()}, id=s['id'])
    return s['id']


def put_shots(locale, loc_id):
    there = sets_of(loc_id)
    for device, display in DISPLAYS.items():
        files = [picture(f) for f in check.shots(locale, device)]
        want = [(n, hashlib.md5(d).hexdigest()) for n, d in files]
        set_id = there.get(display) or write('POST', '/v1/appScreenshotSets', 'appScreenshotSets', {'screenshotDisplayType': display}, {'appStoreVersionLocalization': ('appStoreVersionLocalizations', loc_id)})['id']
        old = shots_there(set_id)
        if [o[:2] for o in old] == want and all(o[2] in ('COMPLETE', 'UPLOAD_COMPLETE') for o in old):
            continue
        for o in old:
            write('DELETE', f'/v1/appScreenshots/{o[3]}')
        with ThreadPoolExecutor(4) as pool:
            new = list(pool.map(lambda f: upload(set_id, *f), files))
        write('PATCH', f'/v1/appScreenshotSets/{set_id}/relationships/appScreenshots', data=[{'type': 'appScreenshots', 'id': i} for i in new])
    print(f'  {locale}: screenshots in place', flush=True)


def editable_info():
    infos = get(f'/v1/apps/{APP}/appInfos')
    mine = [i for i in infos if i['attributes']['state'] in EDITABLE]
    if len(mine) != 1:
        stop(f'expected one editable App Information, found {len(mine)}')
    for i in infos:
        if i is not mine[0]:
            frozen.add(i['id'])
    return mine[0]['id']


def put_everything(mine, live, texts, notes, build):
    contact = {k: v for k, v in get(f"/v1/appStoreVersions/{live['id']}/appStoreReviewDetail")['attributes'].items() if k in CONTACT}
    keep = {'copyright': live['attributes']['copyright'], 'releaseType': 'AFTER_APPROVAL'}
    if mine:
        write('PATCH', f"/v1/appStoreVersions/{mine['id']}", 'appStoreVersions', keep, id=mine['id'])
    else:
        mine = write('POST', '/v1/appStoreVersions', 'appStoreVersions', {'platform': 'IOS', 'versionString': VERSION, **keep}, {'app': ('apps', APP)})
    vid = mine['id']
    print(f'version {VERSION} ready')

    info = editable_info()
    pages, names = by_locale(f'/v1/appStoreVersions/{vid}/appStoreVersionLocalizations?limit=50'), by_locale(f'/v1/appInfos/{info}/appInfoLocalizations?limit=50')
    for locale, t in texts.items():
        page = {'description': t['description'], 'promotionalText': t['promotionalText'], 'whatsNew': t['whatsNew'], 'keywords': t['keywords'], 'supportUrl': SUPPORT}
        name = {'name': t['name'], 'subtitle': t['subtitle'], 'privacyPolicyUrl': PRIVACY}
        for typ, have, attributes, owner in (('appInfoLocalizations', names, name, {'appInfo': ('appInfos', info)}), ('appStoreVersionLocalizations', pages, page, {'appStoreVersion': ('appStoreVersions', vid)})):
            if locale in have:
                write('PATCH', f"/v1/{typ}/{have[locale]['id']}", typ, attributes, id=have[locale]['id'])
            else:
                # Adding a language to one can add it to the other: look again before creating.
                have.update(by_locale(f'/v1/appStoreVersions/{vid}/appStoreVersionLocalizations?limit=50' if typ.startswith('appStore') else f'/v1/appInfos/{info}/appInfoLocalizations?limit=50'))
                if locale in have:
                    write('PATCH', f"/v1/{typ}/{have[locale]['id']}", typ, attributes, id=have[locale]['id'])
                else:
                    have[locale] = write('POST', f'/v1/{typ}', typ, {'locale': locale, **attributes}, owner)
    print('text ready')

    write('PATCH', f'/v1/appStoreVersions/{vid}/relationships/build', data={'type': 'builds', 'id': build['id']})
    print(f"build {build['attributes']['version']} attached")

    # The contact is Apple's way to reach the owner: whatever the last version had, never shown and never changed.
    detail = get(f'/v1/appStoreVersions/{vid}/appStoreReviewDetail', missing_ok=True)
    attributes = {'notes': notes, 'demoAccountRequired': False, **contact}
    if detail:
        write('PATCH', f"/v1/appStoreReviewDetails/{detail['id']}", 'appStoreReviewDetails', attributes, id=detail['id'])
    else:
        write('POST', '/v1/appStoreReviewDetails', 'appStoreReviewDetails', attributes, {'appStoreVersion': ('appStoreVersions', vid)})
    print('review notes ready')

    for locale in texts:
        put_shots(locale, pages[locale]['id'])


def verify(live, texts, notes):
    """What App Store Connect says now, compared with the files here."""
    bad = []
    mine = next((v for v in versions() if v['attributes']['versionString'] == VERSION), None)
    if not mine:
        return [f'{VERSION} does not exist']
    vid, a = mine['id'], mine['attributes']
    if a['releaseType'] != 'AFTER_APPROVAL':
        bad.append(f"release type {a['releaseType']}")
    build = get(f'/v1/appStoreVersions/{vid}/build')
    if not build or int(build['attributes']['version']) < FIRST_BUILD:
        bad.append('no build with Pro attached')
    detail = get(f'/v1/appStoreVersions/{vid}/appStoreReviewDetail', missing_ok=True)
    if not detail or detail['attributes']['notes'].strip() != notes:
        bad.append('review notes differ')
    if live and detail:
        old = get(f"/v1/appStoreVersions/{live['id']}/appStoreReviewDetail")['attributes']
        if any(old[k] != detail['attributes'][k] for k in CONTACT):
            bad.append('the review contact changed')
    pages = by_locale(f'/v1/appStoreVersions/{vid}/appStoreVersionLocalizations?limit=50')
    names = by_locale(f'/v1/appInfos/{editable_info()}/appInfoLocalizations?limit=50')
    if set(pages) != set(texts):
        bad.append(f'other locales than expected: {sorted(set(pages) ^ set(texts))}')
    for locale, t in texts.items():
        if locale not in pages or locale not in names:
            bad.append(f'{locale} is missing')
            continue
        p, n = pages[locale]['attributes'], names[locale]['attributes']
        want = {**{k: t[k] for k in ('description', 'promotionalText', 'whatsNew', 'keywords')}, 'supportUrl': SUPPORT}
        bad += [f'{locale}: {k} differs' for k, v in want.items() if (p[k] or '').strip() != v.strip()]
        bad += [f'{locale}: {k} differs' for k, v in {'name': t['name'], 'subtitle': t['subtitle'], 'privacyPolicyUrl': PRIVACY}.items() if n[k] != v]
        there = sets_of(pages[locale]['id'])
        if set(there) != set(DISPLAYS.values()):
            bad.append(f'{locale}: screenshot sizes {sorted(there)}')
        for device, display in DISPLAYS.items():
            files = [os.path.basename(f)[:-4] + '.jpg' for f in check.shots(locale, device)]
            got = shots_there(there[display]) if display in there else []
            if [g[0] for g in got] != files:
                bad.append(f'{locale} {device}: {len(got)} screenshots or another order')
            elif any(g[2] != 'COMPLETE' for g in got):
                bad.append(f'{locale} {device}: Apple is still processing')
    return bad


def main():
    texts = check.load()
    notes = open(os.path.join(HERE, 'review-notes.txt'), encoding='utf-8').read().strip()
    wrong = check.problems(texts) + check.shot_problems() + (['review notes are longer than 4000'] if len(notes) > 4000 else [])
    for url in (SUPPORT, PRIVACY):
        if requests.get(url, timeout=30).status_code != 200:
            wrong.append(f'{url} does not open')
    mine, live, wait = find_version()
    build = find_build()
    print(f"{VERSION} in App Store Connect: {mine['attributes']['appVersionState'] if mine else 'not there yet'}")
    print(f"build: {build['attributes']['version'] if build else f'no valid {VERSION} build from {FIRST_BUILD} on yet'}")
    print(f'files: {len(texts)} locales, ' + ('all checks passed' if not wrong else '\n  ' + '\n  '.join(wrong)))
    if '--verify' in sys.argv:
        bad = verify(live, texts, notes)
        print('\n'.join(bad) or 'everything matches')
        sys.exit(bool(bad))
    if wait:
        stop(wait)
    if wrong or not build:
        stop('the files or the build are not ready, see above')
    if not WRITE:
        return print(f"would {'update' if mine else 'create'} {VERSION}, following {live['attributes']['versionString']}. Nothing was changed; add --write to do it.")
    put_everything(mine, live, texts, notes, build)
    for _ in range(20):
        bad = verify(live, texts, notes)
        if not any('processing' in b for b in bad):
            break
        time.sleep(30)
    print('\n'.join(bad) or f'{VERSION} is complete and matches the files. Not submitted.')
    sys.exit(bool(bad))


if __name__ == '__main__':
    main()
