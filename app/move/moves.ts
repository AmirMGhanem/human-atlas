import type {Drive, P3} from './kinematics';

// Every movement of the Move section, as data: which joints turn, how far the drawing goes (an illustration, not a
// measurement), which muscles shorten on the way (1) or on the way back (-1), and how it is shown.

export type RegionId='arm'|'leg'|'hand'|'shoulder'|'gaze'|'neck'|'breath';
export type Layer='muscles'|'bones'|'blood'|'warmth';
export interface Move {
 region:RegionId;group:'arm'|'leg'|'trunk';drives:readonly Drive[];
 roles:Readonly<Record<string,1|-1>>;layers:readonly Layer[];
 view:{yaw:number;pitch:number;margin:number;box:readonly [P3,P3]};
 /** What the finger takes, and how: along the way it moves on the screen, or simply sideways. */
 grip:string;drag:'path'|'x';/** Fingertips lie this far along, seen from where the limb begins. */reach?:number;
 /** The welcome goes up to `peek` and settles at `rest`. */
 peek:number;rest:number;/** Below this the first text shows. */split:number;
 /** Gravity takes it back, so the same muscles let it down slowly. */lower?:boolean;
 /** See-through muscles (by role, part id, or 'other' for all that don't work here), so the working ones can be seen. */
 fade?:Readonly<Record<string,number>>;
}
const fingers=(a:readonly [number,number,number],b:readonly [number,number,number]):Drive[]=>['index','middle','ring','little'].flatMap(f=>[1,2,3].map(i=>({joint:f+i,from:a[i-1],to:b[i-1]})));
/** The other eye steps aside when one is seen from the side. */
const LEFT_EYE=Object.fromEntries(['leftSclera','leftIris','leftCornea','leftRay','leftNerve','latL','medL','supL','infL','obsL','obiL'].map(k=>[k,0]));
const LIMB:readonly Layer[]=['muscles','bones','blood','warmth'];
export const MOVES={
 bend:{region:'arm',group:'arm',drives:[{joint:'elbow',from:2,to:124}],roles:{biceps:1,brachialis:1,brachioradialis:1,triceps:-1,anconeus:-1},layers:LIMB,
  view:{yaw:-1.02,pitch:.07,margin:1.02,box:[[-.36,.74,-.12],[-.08,1.44,.34]]},grip:'hand',drag:'path',reach:2,peek:.62,rest:.3,split:.14,lower:true},
 turn:{region:'arm',group:'arm',drives:[{joint:'elbow',from:14.2,to:14.2},{joint:'palm',from:0,to:150}],roles:{pronatorTeres:1,pronatorQuadratus:1,supinator:-1,biceps:-1},layers:LIMB,
  view:{yaw:-.2,pitch:.04,margin:1,box:[[-.34,.69,-.08],[-.14,1.23,.12]]},grip:'hand',drag:'x',reach:2,peek:.8,rest:0,split:.22,fade:{other:.07,role:.16}},
 wrist:{region:'hand',group:'arm',drives:[{joint:'wrist',from:-52,to:62}],roles:{wristFlexors:1,wristExtensors:-1},layers:['muscles','bones','warmth'],
  view:{yaw:-1.0,pitch:.06,margin:1.04,box:[[-.33,.74,-.12],[-.17,1.14,.16]]},grip:'hand',drag:'path',reach:2,peek:1,rest:.45,split:.5,fade:{fingerFlexors:.1,thumbFlexor:.1,fingerExtensors:.1,thumbExtensor:.1,other:.1}},
 fist:{region:'hand',group:'arm',drives:[...fingers([-14,-18,-16],[70,82,46]),{joint:'thumb0',from:-6,to:34},{joint:'thumb1',from:-8,to:34},{joint:'thumb2',from:-14,to:48}],roles:{fingerFlexors:1,thumbFlexor:1,fingerExtensors:-1,thumbExtensor:-1},layers:['muscles','bones','warmth'],
  view:{yaw:-.75,pitch:.05,margin:1.04,box:[[-.34,.69,-.06],[-.17,1.12,.12]]},grip:'fingers',drag:'path',peek:1,rest:.3,split:.5,fade:{small:0,other:.1}},
 hip:{region:'leg',group:'leg',drives:[{joint:'hip',from:-14,to:78},{joint:'knee',from:4,to:62},{joint:'patella',from:3,to:42},{joint:'shin',from:1,to:20},{joint:'glide',from:0,to:.007,slide:true}],roles:{iliopsoas:1,rectusFemoris:1,gluteusMaximus:-1,hamstrings:-1},layers:LIMB,
  view:{yaw:-1.25,pitch:.05,margin:1.02,box:[[-.2,.2,-.2],[.02,1.2,.46]]},grip:'thigh',drag:'path',peek:.8,rest:.3,split:.3,lower:true,fade:{other:.1,band:.08}},
 knee:{region:'leg',group:'leg',drives:[{joint:'knee',from:0,to:112},{joint:'patella',from:0,to:76},{joint:'shin',from:0,to:36},{joint:'glide',from:0,to:.014,slide:true}],roles:{hamstrings:1,shortBiceps:1,vastus:-1,rectusFemoris:-1},layers:LIMB,
  view:{yaw:-1.3,pitch:.04,margin:1.02,box:[[-.2,.02,-.42],[-.02,.96,.12]]},grip:'shin',drag:'path',peek:.75,rest:.3,split:.2,lower:true,fade:{band:.3}},
 ankle:{region:'leg',group:'leg',drives:[{joint:'ankle',from:-38,to:18}],roles:{tibialisAnterior:1,toeExtensors:1,gastrocnemius:-1,soleus:-1},layers:LIMB,
  view:{yaw:-1.15,pitch:.05,margin:1.04,box:[[-.2,-.05,-.13],[-.03,.5,.16]]},grip:'foot',drag:'path',peek:1,rest:.5,split:.5},
 shoulder:{region:'shoulder',group:'arm',drives:[{joint:'gh',from:0,to:70},{joint:'scap',from:0,to:24},{joint:'clav',from:0,to:14}],roles:{deltoid:1,supraspinatus:1,serratusAnterior:1,trapezius:1},layers:['muscles','bones','warmth'],
  view:{yaw:2.75,pitch:.1,margin:1.02,box:[[-.62,.9,-.12],[.06,1.62,.12]]},grip:'arm',drag:'path',peek:.85,rest:.3,split:.3,lower:true,fade:{other:.08,trapezius:.5}},
 gazeSide:{region:'gaze',group:'trunk',drives:[{joint:'yawR',from:-30,to:30},{joint:'yawL',from:-30,to:30}],roles:{latR:-1,medR:1,latL:1,medL:-1},layers:['muscles'],
  view:{yaw:0,pitch:1.15,margin:1.3,box:[[-.05,1.58,.01],[.05,1.615,.1]]},grip:'look',drag:'x',peek:.9,rest:.5,split:.5,fade:{other:.12}},
 gazeUp:{region:'gaze',group:'trunk',drives:[{joint:'pitchR',from:26,to:-26},{joint:'pitchL',from:26,to:-26}],roles:{supR:1,infR:-1},layers:['muscles'],
  view:{yaw:-1.35,pitch:.08,margin:1.16,box:[[-.05,1.57,.01],[-.01,1.625,.1]]},grip:'look',drag:'path',peek:.9,rest:.5,split:.5,fade:{...LEFT_EYE,other:.12,latR:.16,medR:.16}},
 headTurn:{region:'neck',group:'trunk',drives:[{joint:'turn',from:-55,to:55}],roles:{scmR:1,spleniusL:1,scmL:-1,spleniusR:-1},layers:['muscles','bones'],
  view:{yaw:.25,pitch:.04,margin:1.04,box:[[-.11,1.34,-.1],[.11,1.75,.1]]},grip:'chin',drag:'x',peek:.92,rest:.5,split:.5,fade:{other:.1}},
 nod:{region:'neck',group:'trunk',drives:[{joint:'nod0',from:14,to:-8},{joint:'nod1',from:16,to:-10},{joint:'nod2',from:16,to:-8}],roles:{spleniusL:1,spleniusR:1,semispinalis:1},layers:['muscles','bones'],
  view:{yaw:-1.9,pitch:.04,margin:1.04,box:[[-.1,1.33,-.13],[.1,1.75,.13]]},grip:'chin',drag:'path',peek:.9,rest:.5,split:.4,lower:true,fade:{other:.1}},
 breath:{region:'breath',group:'trunk',drives:[{joint:'up',from:0,to:.019,slide:true},{joint:'front',from:0,to:.017,slide:true},{joint:'right',from:0,to:.012,slide:true},{joint:'left',from:0,to:.012,slide:true},{joint:'dome',from:0,to:.056,slide:true}],roles:{diaphragm:1,intercostals:1},layers:['muscles','bones'],
  view:{yaw:-.35,pitch:.04,margin:1.03,box:[[-.14,1.03,-.1],[.14,1.47,.12]]},grip:'chest',drag:'path',peek:1,rest:.3,split:.4,fade:{intercostals:.34}},
} as const satisfies Record<string,Move>;
export type MoveId=keyof typeof MOVES;
export const moveOf=(id:MoveId):Move=>MOVES[id];
export const isMove=(v:string):v is MoveId=>v in MOVES;


/** The movements of a part of the body, in the order they are offered. */
export type GroupId='arm'|'leg'|'trunk';
export const GROUPS:readonly {id:GroupId;moves:readonly MoveId[]}[]=[
 {id:'arm',moves:['shoulder','bend','turn','wrist','fist']},
 {id:'leg',moves:['hip','knee','ankle']},
 {id:'trunk',moves:['gazeSide','gazeUp','headTurn','nod','breath']},
];
