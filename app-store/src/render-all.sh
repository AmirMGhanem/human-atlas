#!/bin/bash
# Captures and composes the store screenshots in every listing language (needs the dev server on :3099, see README).
# English goes to ../screenshots/{iphone-6.9,ipad-13}; other languages to ../screenshots/<L>/ (not committed).
cd "$(dirname "$0")"
SHOTS=daily,card,home,review,explode,heart,layers,languages,vessels
for L in ${@:-en es pt fr de it ru tr ar he zh ja}; do
 OUT=renders; [ "$L" != en ] && OUT=renders/$L; mkdir -p "$OUT"
 for D in iphone ipad; do node capture.mjs "$OUT" $D $SHOTS $L || exit 1; done
 node compose.mjs $L || exit 1
 echo "$L done"
done
