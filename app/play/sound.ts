import {usePlay} from './progress';

// The game's sounds, synthesised (no audio files). They follow the phone's silent switch and the sound button.
let ctx:AudioContext|null=null;
/** Call from a tap: iOS only starts audio on a user gesture. */
export function unlockSound(){if(!usePlay.getState().sound)return;try{ctx??=new AudioContext();if(ctx.state!=='running')void ctx.resume();}catch{ctx=null;}}
/** Lets the audio hardware sleep between rounds. */
export const restSound=()=>{void ctx?.suspend().catch(()=>{});};

function note(freq:number,at:number,len:number,vol:number,type:OscillatorType='triangle',to?:number){
 const c=ctx;if(!c||c.state!=='running'||!usePlay.getState().sound)return;
 const t=c.currentTime+at,o=c.createOscillator(),g=c.createGain();
 o.type=type;o.frequency.setValueAtTime(freq,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+len);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+len);
 o.connect(g).connect(c.destination);o.start(t);o.stop(t+len+.03);
}
// A pentatonic ladder: every answer in a combo sounds one step higher.
const LADDER=[523.25,587.33,659.25,783.99,880,1046.5,1174.66,1318.51,1567.98,1760];
export const sound={
 tick:()=>note(440,0,.09,.16),
 go:()=>{note(659.25,0,.12,.2);note(987.77,.07,.28,.2);},
 right:(combo:number)=>{const f=LADDER[Math.min(LADDER.length,Math.max(1,combo))-1];note(f,0,.12,.22);note(f*1.5,.07,.26,.18);},
 wrong:()=>note(196,0,.24,.2,'triangle',130),
 low:()=>note(880,0,.05,.09,'square'),
 star:(i:number)=>{note(LADDER[3+i*2],0,.32,.2);note(LADDER[3+i*2]*2,.02,.2,.06,'sine');},
 done:()=>[523.25,659.25,783.99,1046.5].forEach((f,i)=>note(f,i*.09,.3,.18)),
 levelUp:()=>[659.25,783.99,1046.5,1318.51].forEach((f,i)=>{note(f,i*.08,.42,.17);note(f/2,i*.08,.42,.08,'sine');}),
};
