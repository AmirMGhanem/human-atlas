import {spawn} from 'node:child_process';
const {launch}=await import('/Users/amirbusiness/Desktop/github_projects/human-atlas/app-store/src/lib.mjs');const D='/private/tmp/claude-503/s/943743557495/scratchpad/';
const W=414,H=896,b=await launch();try{const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));await p.setViewport({width:W,height:H,deviceScaleFactor:2.4});await p.goto('http://localhost:3097/move.html');await p.waitForFunction('window.__ready',{timeout:60000});await new Promise(r=>setTimeout(r,1500));
// a real drag
const at=()=>p.evaluate(()=>{const r=document.getElementById('grip').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,document.getElementById('deg').textContent];});
let a=await at();await p.mouse.move(a[0],a[1]);await p.mouse.down();for(let i=1;i<=30;i++){await p.mouse.move(a[0]+i*7,a[1]-i*9);await new Promise(r=>setTimeout(r,20));}await new Promise(r=>setTimeout(r,500));const z=await at();await p.mouse.up();console.log('drag',a[2],'->',z[2],'finger',a[0]+210|0,a[1]-270|0,'hand',z[0]|0,z[1]|0);
const fps=await p.evaluate(()=>new Promise(r=>{let n=0;const t=performance.now();const f=()=>{n++;performance.now()-t<2000?requestAnimationFrame(f):r(n/2);};f();}));console.log('fps on this Mac',fps);
if(process.argv[2]!=='film')process.exit(0);
await p.evaluate(()=>{const M=window.__move;M.manual=true;M.set(0);M.mode('muscles');for(let i=0;i<120;i++)M.frame(.033);const t=document.createElement('div');t.id='tap';t.style.cssText='position:fixed;width:54px;height:54px;margin:-27px;border-radius:50%;background:rgba(255,255,255,.45);opacity:0;z-index:9';document.body.append(t);});
const K=[[0,0],[1,0],[3.4,1],[4,1],[5.6,.35],[7,.95],[8.4,.95],[10,.25],[11.4,.8],[12.6,.1],[14.6,.9],[17,.9],[18.2,.3],[19.8,1],[22,1]],Y=[[0,-1.02],[7,-1.02],[8.4,-.8],[12,-1.1],[14,-.95],[17,-.6],[22,-1.05]],tabs=[[8.4,'bones'],[12.4,'blood'],[17,'warmth']];
const sm=(L,t)=>{let i=0;while(i<L.length-2&&L[i+1][0]<=t)i++;const [a,x]=L[i],[c,y]=L[i+1],u=Math.min(1,Math.max(0,(t-a)/(c-a)));return x+(y-x)*u*u*(3-2*u);};
const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-r','30','-i','-','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p','-c:v','libx264','-crf','20','-movflags','+faststart',D+'move-test.mp4'],{stdio:['pipe','inherit','inherit']});
for(let i=0;i<22*30;i++){const t=i/30,drag=Math.abs(sm(K,t+.05)-sm(K,t-.05))>.002;await p.evaluate((x,y,drag,tab,t)=>{const M=window.__move;M.set(x);M.view(y,.06);M.grip(drag);const el=document.getElementById('tap');if(tab){const r=document.querySelector(`[data-m=${tab[1]}]`).getBoundingClientRect();el.style.left=r.left+r.width/2+'px';el.style.top=r.top+r.height/2+'px';el.style.opacity=1-Math.abs(t-tab[0])/.3;if(t>=tab[0]&&!el['d'+tab[1]]){el['d'+tab[1]]=1;M.mode(tab[1]);}}else el.style.opacity=0;M.frame(1/30);},sm(K,t),sm(Y,t),drag,tabs.find(q=>Math.abs(t-q[0])<.3)??null,t);
 const s=await p.screenshot({type:'jpeg',quality:92,optimizeForSpeed:true});if(!ff.stdin.write(s))await new Promise(r=>ff.stdin.once('drain',r));}
ff.stdin.end();await new Promise(r=>ff.on('close',r));
}finally{await b.close();}
