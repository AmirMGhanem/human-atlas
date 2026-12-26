// How the body moves in the Move section, as plain arithmetic: the 3D view's shader does the same, and taps, the ring on
// the hand, the blood drops and the tests use this copy. A region (scripts/rooms/*.mjs) has a few joints; every point
// follows up to four of them, each by its own share, the outermost first. A joint turns around a line, or slides along it.
// No forces: the numbers only say where things are.

export type P3=readonly [number,number,number];
export type Four=readonly number[];
export interface Joint {id:string;pivot:P3;axis:P3;/** The bend the model stands in, in radians. */rest?:number}
export interface Muscle {name:string;role:string|null;/** Joints it follows. */on:Four;/** Metres it shortens per radian, for each of them: a rope over a wheel. */levers:Four;length:number;mid:P3[];/** Each middle point's share of the joints. */share:Four[];
 /** Runs straight from end to end; its length is measured on the moved ends. */direct?:boolean;/** A thin sheet: it only follows, without a belly to swell. */sheet?:boolean;shoulder?:boolean}
export interface Flow {kind:'artery'|'vein';on:Four;line:number[][]}
/** Something to take hold of: `at` is its middle, `from` where the limb behind it begins. */
export interface Grip {on:Four;share:Four;at:P3;from:P3}
export type Kind='far'|'web'|'dim'|'cord'|'band'|'vessel'|'flesh'|'glass'|'white'|'iris';
export interface Region {joints:Joint[];muscles:Record<string,Muscle>;flows:Flow[];grips:Record<string,Grip>;kinds:Record<string,Kind>}
/** Each joint's turn in radians away from the way the model stands, and its slide in metres. */
export interface Pose {turn:number[];slide:number[]}
export const stand=(r:Region):Pose=>({turn:r.joints.map(()=>0),slide:r.joints.map(()=>0)});

/** One joint's part in a movement: degrees (or metres, for `slide`) at its start and end. `bow` bends the way between. */
export interface Drive {joint:string;from:number;to:number;slide?:boolean}
const DEG=Math.PI/180;
/** 0-1 along a movement → the pose. Joints it doesn't name stay as the model stands. */
export function poseAt(r:Region,drives:readonly Drive[],f:number):Pose{
 const p=stand(r);
 for(const d of drives){const i=r.joints.findIndex(j=>j.id===d.joint);if(i<0)throw new Error('no joint '+d.joint);const v=d.from+(d.to-d.from)*f;if(d.slide)p.slide[i]=v;else p.turn[i]=v*DEG-(r.joints[i].rest??0);}
 return p;
}
export const blend=(a:Pose,b:Pose,k:number):Pose=>({turn:a.turn.map((v,i)=>v+(b.turn[i]-v)*k),slide:a.slide.map((v,i)=>v+(b.slide[i]-v)*k)});

type V=[number,number,number];
export const sub=(a:P3,b:P3):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a:P3,b:P3,k=1):V=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
export const dot=(a:P3,b:P3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a:P3,b:P3):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const dist=(a:P3,b:P3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
/** p turned around the line through o along n. */
export function around(p:P3,o:P3,n:P3,a:number):V{
 if(!a)return [p[0],p[1],p[2]];
 const c=Math.cos(a),s=Math.sin(a),v=sub(p,o),x=cross(n,v),d=dot(n,v)*(1-c);
 return [o[0]+v[0]*c+x[0]*s+n[0]*d,o[1]+v[1]*c+x[1]*s+n[1]*d,o[2]+v[2]*c+x[2]*s+n[2]*d];
}
/** Where a point of the model is in a pose. */
export function place(r:Region,p:P3,on:Four,share:Four,pose:Pose):V{
 let q:V=[p[0],p[1],p[2]];
 for(let k=0;k<4;k++){const w=share[k];if(!w)continue;const j=r.joints[on[k]];q=around(q,j.pivot,j.axis,pose.turn[on[k]]*w);const s=pose.slide[on[k]];if(s)q=add(q,j.axis,s*w);}
 return q;
}
/** How much shorter each joint makes the muscle, in metres. */
export const pulls=(m:Muscle,pose:Pose)=>m.levers.map((l,k)=>l?l*pose.turn[m.on[k]]:0);
const total=(l:Four)=>l[0]+l[1]+l[2]+l[3];
/** Place on the middle line, and the way it runs there. */
export function midAt(m:Muscle,t:number):{p:V;d:V}{
 const B=m.mid.length-1,x=Math.min(1,Math.max(0,t))*B,b=Math.min(B-1,Math.floor(x)),v=sub(m.mid[Math.min(B,b+2)],m.mid[Math.max(0,b-1)]),l=Math.hypot(...v)||1;
 return {p:add(m.mid[b],sub(m.mid[b+1],m.mid[b]),x-b),d:[v[0]/l,v[1]/l,v[2]/l]};
}
/** The same for a point on a working muscle: its belly thickens as it shortens, and it slides along itself. */
export function placeMuscle(r:Region,m:Muscle,p:P3,share:Four,t:number,pose:Pose,grow=0):V{
 const c=pulls(m,pose),{p:mid,d}=midAt(m,t),belly=Math.sin(Math.PI*Math.min(1,Math.max(0,t)));
 const k=1+(thickness(total(c),m.length)*(1+grow)-1)*belly,q=add(mid,sub(p,mid),k);
 return place(r,add(q,d,c.reduce((s,v,i)=>s+v*(share[i]-t),0)),m.on,share,pose);
}
/** Same volume, new length: shorter is thicker. */
export const thickness=(change:number,length:number)=>Math.min(1.35,Math.max(.8,1/Math.sqrt(Math.max(.45,1-change/length*1.35))));

/** Length of a muscle in a pose. Where it runs over a joint like a rope, that part is lever × angle; the rest is measured
 *  on the moved middle line. */
export function lengthOf(r:Region,m:Muscle,pose:Pose):number{
 const rope=m.levers.map(l=>l!==0),still={turn:pose.turn.map((v,j)=>m.on.some((o,k)=>o===j&&rope[k])?0:v),slide:pose.slide};
 const line=(p:Pose)=>m.mid.map((q,i)=>place(r,q,m.on,m.share[i],p)),sum=(l:P3[])=>m.direct?dist(l[0],l[l.length-1]):l.slice(1).reduce((s,p,i)=>s+dist(p,l[i]),0);
 return m.length-total(pulls(m,pose))+sum(line(still))-sum(line(stand(r)));
}
/** Shorter (1) or longer (-1) than at the other end of the movement; 0 = not one of its muscles. `sign` 1 = shortens on the way. */
export const tension=(sign:number,f:number)=>sign*(f*2-1);
