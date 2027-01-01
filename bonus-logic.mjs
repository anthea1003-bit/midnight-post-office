// The hidden bonus is fully turn based. All movement, display and validation use this one model.
export const W=7,H=9,DIRS=[[1,0],[-1,0],[0,1],[0,-1]];
const idx=(x,y)=>y*W+x,xy=i=>[i%W,Math.floor(i/W)];
// S=start, E=exit, #=stone wall, F=mist, *=stamp. All maps are independently solved before admission.
export const MAPS=[
  [
    "#######",
    "#S....#",
    "#.##..#",
    "#.*...#",
    "#F##..#",
    "#.*..F#",
    "#.##*.#",
    "#.F..E#",
    "#######"
  ],
  [
    "#######",
    "#...FS#",
    "#..##.#",
    "#**...#",
    "#.##.F#",
    "#.....#",
    "#F##..#",
    "#E*...#",
    "#######"
  ],
  [
    "#######",
    "#S*.F.#",
    "#.##..#",
    "#.....#",
    "#F##..#",
    "#*...F#",
    "#*##..#",
    "#....E#",
    "#######"
  ],
  [
    "#######",
    "#*...S#",
    "#..##.#",
    "#.....#",
    "#.##F.#",
    "#*..*.#",
    "#F##..#",
    "#E...F#",
    "#######"
  ],
  [
    "#######",
    "#S*...#",
    "#*##.F#",
    "#.....#",
    "#..##.#",
    "#.....#",
    "#.##F.#",
    "#F.*.E#",
    "#######"
  ],
  [
    "#######",
    "#S..F.#",
    "#.##..#",
    "#..*..#",
    "#*F##F#",
    "#....*#",
    "#.##..#",
    "#....E#",
    "#######"
  ]
];
export function board(rows){
  let start=-1,exit=-1;const walls=new Set(),fog=[],stamps=[];
  rows.forEach((r,y)=>[...r].forEach((ch,x)=>{let i=idx(x,y);if(ch==='#')walls.add(i);if(ch==='S')start=i;if(ch==='E')exit=i;if(ch==='F')fog.push(i);if(ch==='*')stamps.push(i);}));
  if(start<0||exit<0||fog.length!==3||stamps.length!==3)throw Error('Invalid layout');
  return {rows,start,exit,walls,fog,stamps,allFog:(1<<fog.length)-1,allStamps:(1<<stamps.length)-1};
}
export const initial=b=>({at:b.start,remaining:b.allFog,got:0,pulse:-1,ticks:0,steps:0,placed:0,hits:0,won:false});
export const neighbors=i=>{const[x,y]=xy(i);return DIRS.map(([dx,dy])=>[x+dx,y+dy]).filter(([x,y])=>x>=0&&x<W&&y>=0&&y<H).map(([x,y])=>idx(x,y));};
export const fogAt=(b,s,i)=>b.fog.some((f,j)=>f===i&&(s.remaining&(1<<j)));
export function radius(b,i){let a=[i];const[x,y]=xy(i);for(const[dx,dy]of DIRS){for(let n=1;n<=2;n++){let xx=x+dx*n,yy=y+dy*n;if(xx<0||xx>=W||yy<0||yy>=H)break;let j=idx(xx,yy);if(b.walls.has(j))break;a.push(j);}}return a;}
export function apply(b,s,action){
 if(s.won)return s;
 if(action==='cast'){if(s.pulse>=0||!b.fog.some((j,k)=>(s.remaining&(1<<k))&&radius(b,s.at).includes(j)))return s;return {...s,pulse:s.at,ticks:3,placed:s.placed+1};}
 if(!neighbors(s.at).includes(action)||b.walls.has(action)||fogAt(b,s,action))return s;
 let t={...s,at:action,steps:s.steps+1};
 if(t.pulse>=0&&--t.ticks===0){let r=radius(b,t.pulse);t.pulse=-1;
 if(r.includes(t.at)){t.at=b.start;t.hits++;}
 else b.fog.forEach((f,j)=>{if(r.includes(f))t.remaining&=~(1<<j)});}
 b.stamps.forEach((f,j)=>{if(f===t.at)t.got|=1<<j});
 t.won=t.at===b.exit&&t.got===b.allStamps&&t.remaining===0;return t;
}
export const k=s=>[s.at,s.remaining,s.got,s.pulse,s.ticks].join(',');
export function solve(b){const root=initial(b),q=[[root,[]]],seen=new Set([k(root)]);for(let i=0;i<q.length;i++){const[s,path]=q[i];if(s.won)return {path,states:seen.size,steps:s.steps,placed:s.placed,hits:s.hits};for(const a of [...neighbors(s.at),'cast']){const t=apply(b,s,a);if(t===s||t.hits>s.hits||seen.has(k(t)))continue;seen.add(k(t));q.push([t,[...path,a]]);}}return null;}
