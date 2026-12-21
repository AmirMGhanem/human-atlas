// A study set travels as a short text code inside an ordinary message (WhatsApp, Messages, mail), so sharing needs no
// server and no account. The receiver taps Paste in the app's Import screen. Format:
//   BE1-<base64url of JSON {n: name, i: [concept ids], t?: [notes, same order]}>
// FMA ids, the bulk of every set, are sent as bare numbers to keep codes short.

export const APP_STORE_URL='https://apps.apple.com/app/id6823626044';
const PREFIX='BE1-';
const CODE=/BE1-[A-Za-z0-9_-]{4,}/;
export const MAX_NAME=80,MAX_ITEMS=500,MAX_NOTE=2000;

export interface SharedSet {name:string;items:{concept:string;note:string}[]}

const toB64Url=(s:string)=>{
 const bytes=new TextEncoder().encode(s);let bin='';for(const b of bytes)bin+=String.fromCharCode(b);
 return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
};
const fromB64Url=(s:string)=>{
 const bin=atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4));
 return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bin,c=>c.charCodeAt(0)));
};
const packId=(id:string)=>/^FMA\d+$/.test(id)?Number(id.slice(3)):id;
const unpackId=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>0?`FMA${v}`:typeof v==='string'&&v.length>0&&v.length<=64?v:null;

export function encodeSet(set:SharedSet,withNotes:boolean):string{
 const items=set.items.slice(0,MAX_ITEMS);
 const body:{n:string;i:(number|string)[];t?:string[]}={n:set.name.slice(0,MAX_NAME),i:items.map(x=>packId(x.concept))};
 if(withNotes&&items.some(x=>x.note.trim()))body.t=items.map(x=>x.note.slice(0,MAX_NOTE));
 return PREFIX+toB64Url(JSON.stringify(body));
}

export type DecodeResult={ok:true;set:SharedSet}|{ok:false;reason:'none'|'invalid'};

/** Finds a code anywhere in pasted text (the whole shared message is fine) and decodes it. */
export function decodeSet(text:string):DecodeResult{
 const m=text.match(CODE);if(!m)return {ok:false,reason:'none'};
 try{
  const body=JSON.parse(fromB64Url(m[0].slice(PREFIX.length)));
  if(!body||typeof body.n!=='string'||!Array.isArray(body.i))return {ok:false,reason:'invalid'};
  const notes:unknown[]=Array.isArray(body.t)?body.t:[];
  const items:SharedSet['items']=[];const seen=new Set<string>();
  body.i.slice(0,MAX_ITEMS).forEach((v:unknown,k:number)=>{
   const concept=unpackId(v);if(!concept||seen.has(concept))return;seen.add(concept);
   const note=typeof notes[k]==='string'?(notes[k] as string).slice(0,MAX_NOTE):'';
   items.push({concept,note});
  });
  return {ok:true,set:{name:body.n.trim().slice(0,MAX_NAME),items}};
 }catch{return {ok:false,reason:'invalid'};}
}

/** The message that goes into the share sheet: readable on its own, with the code and the App Store link. */
export function shareMessage(set:SharedSet,code:string,t:(key:'share.message',vars:Record<string,string|number>)=>string):string{
 return t('share.message',{name:set.name,n:set.items.length,code,url:APP_STORE_URL});
}
