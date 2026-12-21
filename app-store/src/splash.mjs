// Renders the iOS launch image from splash.html into the Xcode asset catalog (all three slots share one image).
import {fileURLToPath} from 'node:url';
import {copyFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {launch} from './lib.mjs';
const here=p=>fileURLToPath(new URL(p,import.meta.url));
const b=await launch(),page=await b.newPage();
await page.setViewport({width:2732,height:2732,deviceScaleFactor:1});
await page.goto('file://'+here('splash.html'),{waitUntil:'load'});
const out=here('../../ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732.png');
await page.screenshot({path:out});await b.close();
execFileSync('python3',['-c',`from PIL import Image\nImage.open('${out}').convert('RGB').save('${out}',optimize=True)`]);
for(const n of ['-1','-2'])copyFileSync(out,out.replace('.png',n+'.png'));
