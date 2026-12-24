import {readFileSync, readdirSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {MODES} from './play/engine';
import {ROOMS} from './rooms/registry';
import {LANGUAGES} from './languages';

// The Siri and Shortcuts actions are Swift, compiled only on the build machine: check here what can be checked.
const APP='ios/App/App/',swift=readFileSync(APP+'AppActions.swift','utf8');
const cases=(name:string)=>swift.match(new RegExp(`enum ${name}[^{]*\\{\\s*case ([^\\n]+)`))![1].split(',').map(s=>s.trim()).sort();
const strings=(folder:string,file:string)=>new Map([...readFileSync(`${APP}${folder}/${file}.strings`,'utf8').matchAll(/^"(.+)" = "(.+)";$/gm)].map(m=>[m[1],m[2]] as const));
const folders=readdirSync(APP).filter(f=>f.endsWith('.lproj')&&f!=='Base.lproj');
const slots=(s:string)=>(s.match(/\$\{\w+\}/g)??[]).sort();

/** The sentences for Siri, written the way AppShortcuts.strings writes them. */
const PHRASE=/^\s+"(.+)",?$/gm;
const said=[...swift.matchAll(PHRASE)].map(m=>m[1].replace('\\(.applicationName)','${applicationName}').replace(/\\\(\\\.\$(\w+)\)/,(_,p:string)=>'${'+p+'}')).sort();
/** Every other text on screen. */
const shown=[...new Set([...swift.replace(PHRASE,'').replace(/systemImageName: ".*"/g,'').matchAll(/(?:= |: |IntentDescription\()"([^"]+)"/g)].map(m=>m[1]))].sort();

describe('Siri and Shortcuts actions',()=>{
 it('offer exactly the games and organs the app has',()=>{
  expect(cases('GameChoice')).toEqual([...MODES].sort());
  expect(cases('OrganChoice')).toEqual([...ROOMS].sort());
 });
 it('have every text in every language',()=>{
  expect(folders).toHaveLength(LANGUAGES.length);
  expect(said).toHaveLength(6);
  for(const f of folders){
   const p=strings(f,'AppShortcuts'),l=strings(f,'Localizable');
   expect([...p.keys()].sort(),f).toEqual(said);
   for(const [k,v] of p)expect(slots(v),`${f} ${k}`).toEqual(slots(k));
   expect([...l.keys()].sort(),f).toEqual(shown);
  }
 });
});
