// A QR code of one fixed size (version 3, 29 × 29, error correction M), enough for a room's link: up to 42 characters.
// Written after ISO/IEC 18004; 400 random codes were read back by a decoder (jsQR), one is pinned in live.test.ts.
const N=29,DATA=44,EC=26;
const EXP=new Uint8Array(512),LOG=new Uint8Array(256);
for(let i=0,x=1;i<255;i++){EXP[i]=EXP[i+255]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11d;}
const mul=(a:number,b:number)=>a&&b?EXP[LOG[a]+LOG[b]]:0;

function codewords(text:string):number[]{
 const bytes=[...new TextEncoder().encode(text)];if(bytes.length>42)throw new Error('too long for this QR code');
 const bits:number[]=[],push=(v:number,n:number)=>{for(let i=n-1;i>=0;i--)bits.push(v>>i&1);};
 push(4,4);push(bytes.length,8);bytes.forEach(b=>push(b,8));push(0,Math.min(4,DATA*8-bits.length));while(bits.length%8)bits.push(0);
 const d:number[]=[];for(let i=0;i<bits.length;i+=8)d.push(parseInt(bits.slice(i,i+8).join(''),2));
 for(let i=0;d.length<DATA;i++)d.push(i%2?0x11:0xec);
 let gen=[1];for(let i=0;i<EC;i++){const g=new Array(gen.length+1).fill(0);gen.forEach((c,j)=>{g[j]^=c;g[j+1]^=mul(c,EXP[i]);});gen=g;}
 const rest=[...d,...new Array(EC).fill(0)];
 for(let i=0;i<DATA;i++){const c=rest[i];if(c)gen.forEach((g,j)=>{rest[i+j]^=mul(g,c);});}
 return [...d,...rest.slice(DATA)];
}
const MASKS:((r:number,c:number)=>boolean)[]=[(r,c)=>(r+c)%2===0,r=>r%2===0,(_,c)=>c%3===0,(r,c)=>(r+c)%3===0,(r,c)=>((r>>1)+Math.floor(c/3))%2===0,(r,c)=>r*c%2+r*c%3===0,(r,c)=>(r*c%2+r*c%3)%2===0,(r,c)=>((r+c)%2+r*c%3)%2===0];

/** Rows of modules, true = dark. */
export function qr(text:string):boolean[][]{
 const grid:(boolean|null)[][]=Array.from({length:N},()=>new Array(N).fill(null)),fixed:boolean[][]=Array.from({length:N},()=>new Array(N).fill(false));
 const put=(r:number,c:number,v:boolean)=>{if(r>=0&&c>=0&&r<N&&c<N){grid[r][c]=v;fixed[r][c]=true;}};
 for(const [y,x] of [[0,0],[0,N-7],[N-7,0]])for(let r=-1;r<8;r++)for(let c=-1;c<8;c++){const e=Math.max(Math.abs(r-3),Math.abs(c-3));put(y+r,x+c,e!==4&&e!==2);}
 for(let r=-2;r<3;r++)for(let c=-2;c<3;c++)put(22+r,22+c,Math.max(Math.abs(r),Math.abs(c))!==1);
 for(let i=8;i<N-8;i++){put(6,i,i%2===0);put(i,6,i%2===0);}
 const format=(mask:number)=>{ // level M is 00
  let v=mask<<10;for(let i=14;i>=10;i--)if(v>>i&1)v^=0x537<<(i-10);const f=(mask<<10|v)^0x5412,b=(i:number)=>!!(f>>i&1);
  for(let i=0;i<6;i++){put(i,8,b(i));put(8,i,b(14-i));}put(7,8,b(6));put(8,8,b(7));put(8,7,b(8));
  for(let i=0;i<8;i++)put(8,N-1-i,b(i));for(let i=8;i<15;i++)put(N-15+i,8,b(i));put(N-8,8,true);
 };
 format(0);
 const bits=codewords(text).flatMap(w=>[7,6,5,4,3,2,1,0].map(i=>w>>i&1)),cells:[number,number][]=[];
 for(let c=N-1,up=true;c>0;c-=2,up=!up){if(c===6)c--;for(let i=0;i<N;i++){const r=up?N-1-i:i;for(const x of [c,c-1])if(!fixed[r][x])cells.push([r,x]);}}
 let best:boolean[][]|null=null,least=Infinity;
 MASKS.forEach((m,k)=>{
  format(k);const g=grid.map(r=>r.map(v=>!!v));cells.forEach(([r,c],i)=>{g[r][c]=!!(bits[i]??0)!==m(r,c);});
  let bad=0;for(let r=0;r<N;r++)for(let c=0;c<N;c++){if(r&&c&&g[r][c]===g[r-1][c]&&g[r][c]===g[r][c-1]&&g[r][c]===g[r-1][c-1])bad+=3;
   if(c>=4&&[1,2,3,4].every(i=>g[r][c-i]===g[r][c]))bad++;if(r>=4&&[1,2,3,4].every(i=>g[r-i][c]===g[r][c]))bad++;}
  if(bad<least){least=bad;best=g;}
 });
 return best!;
}
/** One path for all dark modules, in units of one module. */
export const qrPath=(text:string)=>qr(text).map((row,r)=>row.map((v,c)=>v?`M${c} ${r}h1v1h-1z`:'').join('')).join('');
export const QR_SIZE=N;
