// Pictures of the organs for the "Explore inside" home: rendered by the rooms themselves, on a transparent background.
// Usage (dev server on :3099): node rooms-art.mjs [room…]   → ../../public/rooms/<room>.webp
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import {launch,openApp,settle} from './lib.mjs';
const out=fileURLToPath(new URL('../../public/rooms/',import.meta.url));fs.mkdirSync(out,{recursive:true});
// The level that shows the organ at its best, and whether its journey is running.
const LOOK={heart:{level:0},eye:{level:0},ear:{level:3},kidney:{level:0},lungs:{level:0}};
// BIG=<folder>: a large PNG for the Game Center pictures (gc-art.mjs) instead.
const BIG=process.env.BIG;
const b=await launch();
for(const id of process.argv.slice(2).length?process.argv.slice(2):Object.keys(LOOK)){
 const p=await openApp(b,{w:BIG?1300:700,h:BIG?1300:700,dpr:2,language:'en'}),o=LOOK[id];
 await p.evaluate(id=>window.__store.getState().openRoom(id),id);await p.waitForSelector('.hr.is-ready',{timeout:30000});
 if(o.level)await p.evaluate(i=>document.querySelectorAll('.hr-tick')[i].click(),o.level);
 await p.addStyleTag({content:'html,body,#root,.app,.hr{background:transparent!important}.viewport,.hr-top,.hr-rail,.hr-panel,.hr-veil{display:none!important}.app > :not(.hr){visibility:hidden}'});
 await settle(p,300);await p.evaluate(()=>window.__room.setInsets({left:0,right:0,bottom:0,top:0}));await settle(p,2600);
 const png=BIG?`${BIG}/${id}.png`:`${out}${id}.png`;await p.screenshot({path:png,omitBackground:true});await p.close();if(BIG)continue;
 // Trim, then compress.
 execFileSync('python3',['-c',`from PIL import Image
im=Image.open('${png}').convert('RGBA');im=im.crop(im.getchannel('A').point(lambda a:255 if a>14 else 0).getbbox());im.thumbnail((720,560));im.save('${out}${id}.webp',quality=86,method=6)
print('${id}',im.size)`]);fs.unlinkSync(png);
}
await b.close();
