// How the arm moves, as plain arithmetic: the 3D view's shader does the same, and taps, the hand grip, the blood drops
// and the tests use this copy. A point first turns with the palm (around the line through both ends of the forearm, so
// the radius crosses over the ulna), then swings with the elbow. No forces: the numbers only say where things are.

export type P3=readonly [number,number,number];
/** Read from the bones by scripts/rooms/arm.mjs. */
export interface Joint {elbow:P3;axis:P3;upper:P3;fore:P3;/** The bend the model stands in, in radians. */rest:number;radialHead:P3;pivot:P3;wrist:P3}
export type Job='flex'|'extend'|'up'|'down';
export interface Muscle {name:string;role:Role|null;jobs:Job[];/** Crosses the elbow and works it. */span:boolean;
 /** Distance from the elbow's axis: positive in front. */arm:number;length:number;mid:P3[];/** Elbow and palm share of each point of the middle line. */follow:[number,number][];own?:boolean;shoulder?:boolean}
export interface Flow {kind:'artery'|'vein';line:[number,number,number,number,number][]}
export interface ArmData {joint:Joint;muscles:Record<string,Muscle>;flows:Flow[]}
/** Radians away from the way the model stands: the elbow and the palm. */
export interface Pose {bend:number;turn:number}

export const ROLES=['biceps','brachialis','brachioradialis','triceps','anconeus','supinator','pronatorTeres','pronatorQuadratus'] as const;
export type Role=typeof ROLES[number];

const DEG=Math.PI/180;
/** From almost straight to well bent; the palm from facing forward to facing back. */
export const range=(j:Joint)=>({bend:[2*DEG-j.rest,124*DEG-j.rest] as const,turn:[0,150*DEG] as const});
/** 0-1 for each movement → the pose. */
export function poseAt(j:Joint,bend:number,turn:number):Pose{const r=range(j);return {bend:r.bend[0]+(r.bend[1]-r.bend[0])*bend,turn:r.turn[0]+(r.turn[1]-r.turn[0])*turn};}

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
/** Where a point of the model is in a pose, given its share of each movement. */
export const place=(j:Joint,p:P3,elbow:number,palm:number,pose:Pose):V=>around(around(p,j.radialHead,j.pivot,pose.turn*palm),j.elbow,j.axis,pose.bend*elbow);

/** The same for a point on a muscle that works the elbow: its belly thickens as it shortens, and it slides along itself. */
export function placeMuscle(j:Joint,m:Muscle,p:P3,mid:P3,elbow:number,palm:number,t:number,pose:Pose,grow=0):V{
 const change=m.span?m.arm*pose.bend:0,belly=Math.sin(Math.PI*Math.min(1,Math.max(0,t)));
 const k=1+(thickness(change,m.length)*(1+grow)-1)*belly;
 let q=add(mid,sub(p,mid),k);
 if(m.span){const s=change*(elbow-t);q=add(add(q,j.upper,s*(1-elbow)),j.fore,s*elbow);}
 return place(j,q,elbow,palm,pose);
}
/** Same volume, new length: shorter is thicker. */
export const thickness=(change:number,length:number)=>Math.min(1.35,Math.max(.8,1/Math.sqrt(Math.max(.45,1-change/length*1.35))));

/** Length of a muscle in a pose, compared with how the model stands. The elbow's part is distance from the axis × angle
 *  (a rope over a wheel); the palm's part is measured on the turned middle line. */
export function lengthOf(j:Joint,m:Muscle,pose:Pose):number{
 const line=(turn:number)=>m.mid.map((p,i)=>place(j,p,0,m.follow[i][1],{bend:0,turn}));
 // The short turning muscles run straight from bone to bone; the long ones follow their middle line.
 const total=(l:P3[])=>m.own?dist(l[0],l[l.length-1]):l.slice(1).reduce((s,p,i)=>s+dist(p,l[i]),0);
 return m.length-(m.span?m.arm*pose.bend:0)+total(line(pose.turn))-total(line(0));
}

/** Shorter (1) or longer (-1) than at the other end of this movement; 0 = not one of its muscles. `f` is 0-1. */
export function tension(jobs:readonly Job[],move:'bend'|'turn',f:number):number{
 const w=move==='bend'?(jobs.includes('flex')?1:jobs.includes('extend')?-1:0):(jobs.includes('down')?1:jobs.includes('up')?-1:0);
 return w*(f*2-1);
}
export const works=(jobs:readonly Job[],move:'bend'|'turn')=>tension(jobs,move,1)!==0;
