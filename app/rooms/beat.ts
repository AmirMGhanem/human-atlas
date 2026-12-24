// The heartbeat's timing, shared by the 3D heart, the sound, the haptics and the ECG trace. Pure functions of the phase.

/** One beat, phase 0–1 from the start of the sinus node's signal. Systole keeps roughly its length while rest shortens
 *  as the heart speeds up, so the phase is warped by rate: `systole` is the share of the beat it takes. */
export interface BeatState {
 /** 0–1 squeeze of the atria and of the ventricles. */
 atria:number;ventricles:number;
 /** 0–1 opening of the inflow (mitral, tricuspid) and outflow (aortic, pulmonary) valves. */
 inflow:number;outflow:number;
 /** Progress of the electrical signal, 0–1 over the time it travels, 1 afterwards. */
 signal:number;
}
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const bump=(a:number,b:number,c:number,d:number,x:number)=>smooth(a,b,x)*(1-smooth(c,d,x));

/** Seconds of electrical signal, then of ventricular squeeze, at this rate. Rest takes whatever is left. */
export const AV_DELAY=.16;
export const systoleSeconds=(bpm:number)=>Math.max(.17,Math.min(.36,.46-.0021*bpm+.000002*bpm*bpm));

/** `t` = seconds into the beat. */
export function beatAt(t:number,bpm:number):BeatState{
 const period=60/bpm,k=Math.min(1,period/.62),d=AV_DELAY*k,s=Math.min(systoleSeconds(bpm),period*.46);
 const v0=d+.05*k,v1=v0+s;
 return {
  atria:bump(.03*k,.11*k,d,v0+.05*k,t),
  ventricles:bump(v0,v0+s*.55,v1-s*.12,v1+.1*k,t),
  // Closed only while the ventricles squeeze.
  inflow:1-bump(v0-.01,v0+.04*k,v1+.02*k,v1+.09*k,t),
  outflow:bump(v0+.035*k,v0+.09*k,v1-.05*k,v1+.01*k,t),
  signal:clamp(t/(.3*k)),
 };
}
/** When the two heart sounds fall, in seconds into the beat: the inflow valves closing, then the outflow valves. */
export function soundTimes(bpm:number):[number,number]{
 const period=60/bpm,k=Math.min(1,period/.62),v0=(AV_DELAY+.05)*k;
 return [v0+.02,v0+Math.min(systoleSeconds(bpm),period*.46)];
}
/** ECG height (about −0.25 to 1) at `t` seconds into the beat: P wave, QRS spike, T wave. */
export function ecgAt(t:number,bpm:number):number{
 const period=60/bpm,k=Math.min(1,period/.62),g=(m:number,w:number,a:number)=>a*Math.exp(-(((t-m*k)/(w*k))**2));
 const tw=(AV_DELAY+.03)*k+Math.min(systoleSeconds(bpm),period*.46)*.82;
 return g(.045,.022,.13)+g(.172,.008,-.12)+g(.19,.009,1)+g(.208,.009,-.24)+.24*Math.exp(-(((t-tw)/(.042*k))**2));
}
