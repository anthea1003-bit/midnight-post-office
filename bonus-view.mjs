import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {W,H,MAPS,board,initial,apply,radius,neighbors,fogAt,solve} from './bonus-logic.mjs';
const $=id=>document.getElementById(id),canvas=$('world');
const fullRun=new URLSearchParams(location.search).get("from")==="three";
let mapId=0;try{let raw=sessionStorage.getItem('mopoBonusMap'),prev=raw===null?-1:Number(raw);mapId=(Number.isInteger(prev)&&prev>=0&&prev<MAPS.length)?(prev+1)%MAPS.length:0;sessionStorage.setItem('mopoBonusMap',mapId);}catch{}
let b=board(MAPS[mapId]),s=initial(b),history=[],moving=false,pendingAction=null,pointer=null,heroModel=null,heroReady=false,meshFog=[],meshStamps=[],tileMeshes=[],pulseObjs=[],walkMarks=[],readyMark=null,pulseBeacon=null,targetPos=new T.Vector3(),celebrateAt=0,burstAt=0,burstCells=[],diorama=new T.Group(),dynamic=new T.Group();
const xyz=(i,y=0)=>new T.Vector3(i%W-(W-1)/2,y,Math.floor(i/W)-(H-1)/2);
let ceremony=null,ceremonyStart=0,ceremonyDone=false,ceremonyTime=0,ceremonyPhase=0;
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){$('error').hidden=false;throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
const scene=new T.Scene();scene.background=new T.Color(0x101b2a);scene.fog=new T.Fog(0x203449,15.1,26);scene.add(new T.HemisphereLight(0xa8c0dd,0x62452f,.54));
const sun=new T.DirectionalLight(0xffcf92,2.6);sun.position.set(-4,7,4);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.5,far:25});sun.shadow.bias=-.0004;sun.shadow.radius=2.6;scene.add(sun);
let rim=new T.DirectionalLight(0x8ab7ed,.98);rim.position.set(5,5,-6);scene.add(rim);
const keyPool=new T.PointLight(0xffb86c,17,10,2);keyPool.position.set(-2.2,3.2,1.2);scene.add(keyPool);
const camera=new T.OrthographicCamera(-5,5,5,-5,.1,50);camera.position.set(0,10.5,10);camera.lookAt(0,0,0);
const mat=(c,roughness=.65,metalness=0)=>new T.MeshStandardMaterial({color:c,roughness,metalness});
const wood=mat(0xaf784b,.64),darkWood=mat(0x55372b,.73),floor=mat(0xb3926b,.77),stone=mat(0x3f5362,.82),brass=mat(0xe8b86a,.34,.62),navy=mat(0x304658,.68),paper=mat(0xead5ad,.9),rope=mat(0x876342,.95),gold=new T.MeshStandardMaterial({color:0xffc877,emissive:0x9a531b,emissiveIntensity:.5,metalness:.3,roughness:.4}),mist=new T.MeshBasicMaterial({color:0x9cd3ec,transparent:true,opacity:.30,depthWrite:false}),glow=new T.MeshBasicMaterial({color:0xffc05d,transparent:true,opacity:.44,depthWrite:false});
const tex=new T.TextureLoader().load('./wood.jpg');tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(1,1);tex.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),4);floor.map=tex;floor.needsUpdate=true;wood.map=tex;wood.needsUpdate=true;darkWood.map=tex;darkWood.needsUpdate=true;
const iron=mat(0x223442,.48,.35),windowBlue=new T.MeshStandardMaterial({color:0x1c2c46,emissive:0x1f3453,emissiveIntensity:.36,roughness:.57}),lantern=new T.MeshStandardMaterial({color:0xffdf9c,emissive:0xff992f,emissiveIntensity:1.6,roughness:.4});
// Procedural soft, layered blue mist. No image asset downloads, and blocked cells retain their ring.
function hazeTexture(){const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');const d=ctx.createRadialGradient(64,64,0,64,64,63);d.addColorStop(0,'rgba(225,240,255,.76)');d.addColorStop(.32,'rgba(198,225,247,.46)');d.addColorStop(.68,'rgba(160,203,235,.17)');d.addColorStop(1,'rgba(160,203,235,0)');ctx.fillStyle=d;ctx.fillRect(0,0,128,128);let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;}
// One woven flag surface: pigment, border and star follow the same cloth vertices.
function makeFlagTexture(){const c=document.createElement('canvas');c.width=512;c.height=304;const ctx=c.getContext('2d');ctx.fillStyle='#23435e';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#d7ac63';ctx.fillRect(0,0,512,9);ctx.fillRect(0,295,512,9);ctx.fillRect(0,0,8,304);ctx.fillRect(504,0,8,304);ctx.beginPath();for(let i=0;i<10;i++){let a=-Math.PI/2+i*Math.PI/5,r=i%2?35:83,x=256+Math.cos(a)*r,y=152+Math.sin(a)*r;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();ctx.fillStyle='#f6e1a4';ctx.fill();for(let y=2;y<304;y+=3){ctx.fillStyle=y%2?'rgba(238,225,193,.075)':'rgba(10,20,34,.075)';ctx.fillRect(0,y,512,1);}for(let x=1;x<512;x+=4){ctx.fillStyle='rgba(10,17,25,.055)';ctx.fillRect(x,0,1,304);}const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;}
const flagTexture=makeFlagTexture();
const fogTex=hazeTexture(),puffMat=new T.SpriteMaterial({map:fogTex,color:0xb7e2ff,transparent:true,opacity:.90,depthWrite:false,depthTest:true,fog:true});
const roomMistMat=new T.SpriteMaterial({map:fogTex,color:0x78a1cf,transparent:true,opacity:.16,depthWrite:false,depthTest:true,fog:true});
const rainMat=new T.MeshStandardMaterial({color:0x6b89a8,emissive:0x6388b5,emissiveIntensity:.38,roughness:.3,transparent:true,opacity:.43});
const flagReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
// Original Blender cloth bake, 32 x 18 subdivisions, 240 frames at 30 fps.
// Pinned hoist, gravity, time-varying aerodynamic pressure and turbulence;
// seam crossfaded offline. No external textures, video, or physics library.
const CLOTH_COLUMNS=33,CLOTH_ROWS=19,CLOTH_STRIDE=CLOTH_COLUMNS*CLOTH_ROWS*3,CLOTH_FRAMES=240;
let clothFrames,clothLoadState='idle',clothRetryRequested=false;
function loadCloth(){
 if(clothLoadState==='loading'||clothLoadState==='ready')return;
 clothLoadState='loading';
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 $('replayFlag').disabled=true;
 fetch('./assets/flag-cloth-v12.bin',{signal:controller.signal}).then(response=>{
  if(!response.ok)throw Error('旗幟動畫資源 '+response.status);
  return response.arrayBuffer();
 }).then(bytes=>{
  if(bytes.byteLength!==CLOTH_STRIDE*CLOTH_FRAMES*2)throw Error('旗幟動畫資源不完整');
  const view=new DataView(bytes),data=new Int16Array(CLOTH_STRIDE*CLOTH_FRAMES);
  for(let i=0;i<data.length;i++)data[i]=view.getInt16(i*2,true);
  clothFrames=data;clothLoadState='ready';
 }).catch(()=>{clothLoadState='error';clothRetryRequested=false;}).finally(()=>{
  clearTimeout(timer);$('replayFlag').disabled=false;
 });
}
function poseCloth(c,sec){
 const frame=((sec*30)%CLOTH_FRAMES+CLOTH_FRAMES)%CLOTH_FRAMES;
 const a=Math.floor(frame),f=frame-a,b=(a+1)%CLOTH_FRAMES;
 const arr=c.cloth.attributes.position.array;
 for(let j=0;j<CLOTH_ROWS;j++)for(let i=0;i<CLOTH_COLUMNS;i++){
  // Preserve winding/texture orientation on both sides of the board.
  const source=(j*CLOTH_COLUMNS+(c.direction>0?CLOTH_COLUMNS-1-i:i))*3;
  const target=(j*CLOTH_COLUMNS+i)*3;
  const sample=k=>(clothFrames[a*CLOTH_STRIDE+source+k]*(1-f)+clothFrames[b*CLOTH_STRIDE+source+k]*f)*.0001;
  arr[target]=-c.direction*sample(0);arr[target+1]=sample(1);arr[target+2]=sample(2);
 }
 c.cloth.attributes.position.needsUpdate=true;c.cloth.computeVertexNormals();
}
const cube=(w,h,d,m,p,parent)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.copy(p);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};
const cyl=(r,h,m,p,parent,r2=r)=>{const o=new T.Mesh(new T.CylinderGeometry(r,r2,h,24),m);o.position.copy(p);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};
const bevel=(w,h,d,m,p,parent,r=.035)=>{let shape=new T.Shape();let x=w/2-r,y=d/2-r;shape.moveTo(-x,-y);shape.lineTo(x,-y);shape.lineTo(x,y);shape.lineTo(-x,y);shape.closePath();let geo=new T.ExtrudeGeometry(shape,{depth:h-2*r,bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelSegments:2,steps:1});geo.translate(0,0,-(h-2*r)/2);geo.rotateX(-Math.PI/2);let o=new T.Mesh(geo,m);o.position.copy(p);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};
function starGeo(r=.13){let shape=new T.Shape();for(let i=0;i<10;i++){let a=Math.PI/2+i*Math.PI/5,rr=i%2?r*.46:r,x=Math.cos(a)*rr,y=Math.sin(a)*rr;i?shape.lineTo(x,y):shape.moveTo(x,y);}shape.closePath();let geo=new T.ExtrudeGeometry(shape,{depth:.035,bevelEnabled:true,bevelThickness:.008,bevelSize:.008,bevelSegments:1,steps:1});geo.rotateX(-Math.PI/2);return geo;}
function starAt(p,parent,r=.13){let o=new T.Mesh(starGeo(r),lantern);o.position.copy(p);parent.add(o);return o;}
const g=new T.Group();scene.add(g);g.add(diorama,dynamic);
const hero=new T.Group();scene.add(hero);hero.position.copy(xyz(b.start,.16));targetPos.copy(hero.position);
const loader=new GLTFLoader();
loader.load('./assets/hero.glb',asset=>{
 const root=asset.scene,box=new T.Box3().setFromObject(root),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());let scale=1.12/size.y;root.scale.setScalar(scale);root.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});hero.add(root);heroModel=root;heroReady=true;
},undefined,()=>{$('status').textContent='角色模型載入失敗；仍可先測操作。';});
function makeCeremony(){
 const e=xyz(b.exit,.16),direction=e.x<0?-1:1,g=new T.Group();g.position.copy(e);g.visible=false;dynamic.add(g);
 const px=direction*.69;
 const base=bevel(.47,.13,.46,brass,new T.Vector3(px,.06,0),g,.035);
 cyl(.064,2.75,brass,new T.Vector3(px,1.45,0),g);cyl(.15,.14,brass,new T.Vector3(px,2.88,0),g);
 const finial=new T.Mesh(new T.SphereGeometry(.105,20,12),brass);finial.position.set(px,3.0,0);g.add(finial);
 const raised=new T.Group();raised.position.set(px,.55,0);g.add(raised);
 // Separate pulleys and actual cloth plane; no copyrighted character, flag or music.
 const cloth=new T.PlaneGeometry(1.20,.70,32,18);
 const flagMat=new T.MeshPhysicalMaterial({map:flagTexture,color:0xffffff,side:T.DoubleSide,roughness:.79,metalness:0,sheen:.38,sheenRoughness:.77,sheenColor:new T.Color(0xa8bbd1)});
 const flag=new T.Mesh(cloth,flagMat);flag.position.set(-direction*.068,0,0);flag.frustumCulled=false;flag.castShadow=true;flag.receiveShadow=true;raised.add(flag);
 // Rope acts as a rising standard: visible descending end, rising gold flag.
 const ropeRod=cyl(.016,2.51,rope,new T.Vector3(px+direction*.12,1.32,.02),g);
 const pull=new T.Group();pull.position.set(px+direction*.12,.96,.13);g.add(pull);
 const handle=new T.Mesh(new T.TorusGeometry(.085,.022,10,22),brass);pull.add(handle);
 const lights=new T.PointLight(0xffcc85,0,8,2);lights.position.set(0,2.1,1.2);g.add(lights);
 const sparks=[];for(let i=0;i<22;i++){let o=new T.Mesh(starGeo(.044+(i%4)*.012),new T.MeshBasicMaterial({color:i%2?0xffe0a1:0xe8ac63,transparent:true,opacity:0,depthWrite:false}));o.rotation.x=Math.PI/2;o.visible=false;g.add(o);sparks.push(o);}
 return {g,raised,flag,cloth,direction,pull,lights,sparks,e};
}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
function resetCeremony(){clothRetryRequested=false;$('replayFlag').hidden=true;ceremonyStart=0;ceremonyDone=false;ceremonyTime=0;ceremonyPhase=0;if(ceremony){ceremony.g.visible=false;ceremony.lights.intensity=0;ceremony.sparks.forEach(o=>o.visible=false);}camera.position.set(0,10.5,10);camera.lookAt(0,0,0);camera.zoom=1;camera.updateProjectionMatrix();$('finaleResult').hidden=true;$('skipFinale').hidden=true;$('sceneTitle').textContent='迷霧倉庫';$('cast').hidden=false;$('undo').hidden=false;$('retry').disabled=false;$('new').disabled=false;$('new').textContent='新配置';}
function finishCeremony(){if(ceremonyDone)return;ceremonyDone=true;$('sceneTitle').textContent=fullRun?'四關全數完成！':'隱藏關卡完成！';$('cast').hidden=true;$('undo').hidden=true;$('status').textContent=fullRun?'所有郵件安全送達！四關全數完成。':'所有郵件安全送達！隱藏獎勵關卡完成。';$('finaleTitle').textContent=fullRun?'四關全數完成！':'隱藏關卡完成！';$('finaleResult').hidden=false;$('skipFinale').hidden=true;$('retry').disabled=false;$('new').disabled=false;$('new').textContent='再玩隱藏關';$('endMessage').textContent='星光郵局的最後一封信，已平安抵達。';}
$('replayFlag').onclick=()=>{if(!s.won)return;clothRetryRequested=true;if(!clothFrames)loadCloth();};
$('skipFinale').onclick=()=>{if(s.won){ceremonyTime=8000;finishCeremony();}};
function showCeremony(t){
 if(!s.won||moving||!ceremony)return;
 // A delayed or failed optional finale asset may never block play or completion.
 // Normal path uses exactly the V12 cloth, timing, camera and lights.
 if(!clothFrames){
  if(!ceremonyDone)finishCeremony();
  const button=$('replayFlag');button.hidden=false;
  button.disabled=clothLoadState==='loading';
  const label=clothLoadState==='loading'?'旗幟載入中…':'重試升旗動畫';
  if(button.textContent!==label)button.textContent=label;
  const message=clothLoadState==='loading'?'任務已完成。旗幟動畫正在載入。':'任務已完成。旗幟動畫未能載入，可重試。';
  if($('endMessage').textContent!==message)$('endMessage').textContent=message;
  return;
 }
 if(ceremonyDone&&!ceremonyStart){
  if(!clothRetryRequested){const button=$('replayFlag');button.hidden=false;button.disabled=false;if(button.textContent!=='播放升旗動畫')button.textContent='播放升旗動畫';if($('endMessage').textContent!=='任務已完成。星光旗已就緒，可播放升旗。')$('endMessage').textContent='任務已完成。星光旗已就緒，可播放升旗。';return;}
  ceremonyDone=false;ceremonyTime=0;ceremonyPhase=0;$('finaleResult').hidden=true;$('replayFlag').hidden=true;
 }
 const c=ceremony;if(!ceremonyStart){ceremonyStart=t;c.g.visible=true;$('retry').disabled=true;$('new').disabled=true;$('skipFinale').hidden=flagReduced;$('status').textContent='最後一封信已送達，星光郵局即將升旗。';}
 let age=flagReduced?8000:Math.max(ceremonyTime,t-ceremonyStart);const u=smooth(age/1800),raise=smooth((age-1700)/3500),glowUp=smooth((age-5200)/1050);ceremonyTime=age;
 if(!ceremonyDone&&!flagReduced&&age>=5200&&ceremonyPhase<2){ceremonyPhase=2;$('status').textContent='星光旗已到頂，郵局點亮！';}else if(!ceremonyDone&&!flagReduced&&age>=1700&&ceremonyPhase<1){ceremonyPhase=1;$('status').textContent='星光旗迎風升起……';}
 const look=c.e.clone().add(new T.Vector3(c.direction*.16,1.12,0));
 const cam=c.e.clone().add(new T.Vector3(c.direction*1.7,3.65,7.7));
 camera.position.set(0,10.5,10).lerp(cam,u);camera.lookAt(new T.Vector3().lerp(look,u));
 const aspect=canvas.clientWidth/canvas.clientHeight,baseSpan=Math.max(9.6,7.6/aspect),targetSpan=Math.max(4.6,3.7/aspect);camera.zoom=1+(baseSpan/targetSpan-1)*u;camera.updateProjectionMatrix();
 // Flag drifts in the air only after the frog's short pull/nod beat.
 c.pull.position.y=.96-.43*smooth((age-1000)/850);c.raised.position.y=.82+raise*1.61;c.lights.intensity=glowUp*22;
 // The fabric is a simulated mesh, not an oscillating rigid rectangle.
 // Playback continues after the lift and after the result appears.
 poseCloth(c,flagReduced?1.15:age/1000);
 hero.rotation.y=c.direction*.28*(1-u);hero.position.y=.16;
 if(heroModel){heroModel.rotation.z=0;const nod=age>850&&age<1800?Math.sin((age-850)/950*Math.PI)*.4:0,cheer=age>5300&&age<7700?Math.sin((age-5300)/2400*Math.PI):0;heroModel.rotation.x=flagReduced?0:nod*.13;heroModel.rotation.z=flagReduced?0:Math.sin(age*.009)*cheer*.08;hero.position.y+=flagReduced?0:Math.abs(Math.sin((age-5300)*.0065))*cheer*.31;heroModel.traverse(o=>{if(o.morphTargetInfluences){o.morphTargetInfluences[4]=flagReduced?0:nod;o.morphTargetInfluences[0]=.16;}});}
 c.sparks.forEach((o,i)=>{const a=(i*2.399963),r=(i%5)*.24+.25,life=(age-5200-i*36)/2000;o.visible=!flagReduced&&life>0&&life<1;if(o.visible){o.position.set(Math.cos(a)*r*(.6+life),.45+life*2.55,Math.sin(a)*r*.70);o.material.opacity=Math.sin(life*Math.PI)*.88;o.rotation.z=age*.001+i;}});
 if(age>=8000)finishCeremony();
}
function createWorld(){
 diorama.traverse(o=>{if(o.isMesh&&o.geometry)o.geometry.dispose()});dynamic.traverse(o=>{if(o.isMesh&&o.geometry)o.geometry.dispose()});diorama.clear();dynamic.clear();tileMeshes=[];meshFog=[];meshStamps=[];pulseObjs=[];walkMarks=[];
 bevel(7.4,.32,9.4,darkWood,new T.Vector3(0,-.17,0),diorama,.08);
 cube(7.43,.055,9.43,brass,new T.Vector3(0,-.11,0),diorama);
 // Subtle floor grain variations retain aligned square hitboxes.
 const floorPalette=[floor,...[0xb79772,0xb18e67,0xbe9e77].map(c=>{let m=floor.clone();m.color.setHex(c);return m;})];
 // The tile board is a real wooden miniature warehouse. Low front edge keeps every cell visible.
 for(let i=0;i<W*H;i++){let p=xyz(i,.03),t=cube(.965,.15,.965,floorPalette[(i*7+Math.floor(i/W))%floorPalette.length],p,diorama);t.userData.cell=i;tileMeshes.push(t);
 if(b.walls.has(i)){let edge=i%W===0||i%W===W-1||i<W||i>=W*(H-1);bevel(.88,edge?.27:.49,.88,edge?wood:stone,xyz(i,edge?.25:.36),diorama,.035);if(!edge){bevel(.91,.055,.91,navy,xyz(i,.64),diorama,.018);for(const dx of [-.37,.37])for(const dz of [-.37,.37])cyl(.034,.018,brass,xyz(i,.68).add(new T.Vector3(dx,0,dz)),diorama);for(const dx of [-.31,.31])cube(.045,.48,.042,iron,xyz(i,.37).add(new T.Vector3(dx,0,.447)),diorama);cube(.35,.12,.05,brass,xyz(i,.42).add(new T.Vector3(0,0,.455)),diorama);}}}
 // Set dressing stays outside the playable 7 by 9 board. No new hit targets.
 const room=new T.Group();diorama.add(room);
 const shell=mat(0x1f3448,.93),beam=mat(0x39271f,.76),shelf=mat(0x765039,.72),slate=mat(0x344756,.88),mail=mat(0xc7ae83,.93),mutedBrass=mat(0xb2874a,.39,.55);
 const roomFloor=mat(0x4e4236,.82);roomFloor.map=tex; shelf.map=tex;beam.map=tex;
 cube(22,.12,15,roomFloor,new T.Vector3(0,-.43,0),room);
 for(let x=-10.7;x<10.9;x+=.86)cube(.022,.009,14.7,beam,new T.Vector3(x,-.36,0),room);
 cube(21,3.25,.24,shell,new T.Vector3(0,1.14,-5.04),room);
 // Rear alcoves make the warehouse feel like architecture rather than a tabletop.
 const niche=mat(0x1c2836,.91),frameWood=mat(0x493326,.8);frameWood.map=tex;
 for(const x of [-8.6,-5.7,5.7,8.6]){
   cube(2.46,2.45,.07,niche,new T.Vector3(x,1.06,-4.83),room);
   for(const dx of [-1.24,1.24])cube(.09,2.6,.12,frameWood,new T.Vector3(x+dx,1.08,-4.72),room);
   for(const y of [.02,2.32])cube(2.5,.1,.13,frameWood,new T.Vector3(x,y,-4.72),room);
 }
 // Actual luminous window spill is restrained and entirely outside the puzzle board.
 for(const x of [-4.85,4.85]){
   const wash=new T.PointLight(0x679bc4,5.9,5.6,2);wash.position.set(x,1.35,-4.2);room.add(wash);
   const fogPlane=new T.Sprite(roomMistMat);fogPlane.scale.set(3.2,1.75,1);fogPlane.position.set(x,.45,-4.45);room.add(fogPlane);
 }
 for(let x=-10.1;x<10.2;x+=1.1)cube(.12,3.28,.22,beam,new T.Vector3(x,1.16,-4.87),room);
 cube(21,.16,.27,beam,new T.Vector3(0,.03,-4.87),room);
 cube(21,.24,.32,beam,new T.Vector3(0,2.78,-4.87),room);
 for(const sign of [-1,1]){
   const cx=sign===-1?-5.16:5.38;
   // Timber dispatch shelving, dark behind the illuminated play area.
   bevel(2.22,.17,2.25,beam,new T.Vector3(cx,-.25,-1.7),room,.055);
   for(const dx of [-1.02,1.02])for(const dz of [-.99,.99])bevel(.14,2.25,.14,beam,new T.Vector3(cx+dx,.85,-1.7+dz),room,.025);
   for(let row=0;row<3;row++){
     const y=.12+row*.68;
     bevel(2.07,.105,1.98,shelf,new T.Vector3(cx,y,-1.7),room,.025);
     for(let k=0;k<3;k++){
       const bx=cx-.64+k*.64,bz=-1.78+(k%2)*.26;
       const hh=.31+((row+k)%3)*.035;
       bevel(.54,hh,.62,(k+row)%3===0?slate:mail,new T.Vector3(bx,y+.075+hh/2,bz),room,.025);
       cube(.055,hh+.015,.64,shelf,new T.Vector3(bx,y+.075+hh/2,bz),room);
       bevel(.24,.09,.015,mutedBrass,new T.Vector3(bx,y+.14+hh*.43,bz+.33),room,.006);
     }
   }
   // Low, broad side table and parcels, not inside the movement grid.
   const tx=sign===-1?-5.1:5.38,tz=sign===-1?2.05:2.65;
   for(const dx of [-.64,.64])for(const dz of [-.42,.42])cube(.13,.78,.13,beam,new T.Vector3(tx+dx,.025,tz+dz),room);
   bevel(1.6,.14,1.15,shelf,new T.Vector3(tx,.47,tz),room,.045);
   bevel(.67,.37,.54,mail,new T.Vector3(tx-.25,.72,tz-.10),room,.035);
   bevel(.48,.21,.49,slate,new T.Vector3(tx+.34,.65,tz+.10),room,.025);
   cube(.05,.39,.57,shelf,new T.Vector3(tx-.25,.72,tz-.10),room);
   // Open post, folded parcel labels, rope spools and aged metal fixtures.
   for(let k=0;k<3;k++){let e=bevel(.38,.024,.21,paper,new T.Vector3(tx+.32-k*.13,.79+(k*.026),tz+.14-k*.1),room,.006);e.rotation.y=.11*k-.2;}
   const spool=cyl(.14,.18,rope,new T.Vector3(tx-.59,.64,tz+.20),room);cyl(.18,.035,mutedBrass,new T.Vector3(tx-.59,.74,tz+.20),room);
   // brass task lamp with a real silhouette, warm bulb, and small pool on the desk.
   const lx=tx-.55,lz=tz-.34;
   cyl(.18,.045,mutedBrass,new T.Vector3(lx,.565,lz),room);
   cyl(.045,.47,mutedBrass,new T.Vector3(lx,.81,lz),room);
   cyl(.24,.13,mutedBrass,new T.Vector3(lx,1.06,lz),room,.095);
   cyl(.12,.055,lantern,new T.Vector3(lx,1.01,lz),room);
   const deskLight=new T.PointLight(0xffb566,sign<0?4.8:3.4,3.1,2);deskLight.position.set(lx,.99,lz);room.add(deskLight);
   const lanternPool=new T.PointLight(0xffbd73,sign<0?6.5:3.2,5.8,2);lanternPool.position.set(sign*4.03,1.4,-3.72);room.add(lanternPool);
   cyl(.12,.28,lantern,new T.Vector3(sign*4.03,1.35,-3.78),room);cyl(.19,.075,mutedBrass,new T.Vector3(sign*4.03,1.52,-3.78),room);cyl(.16,.055,mutedBrass,new T.Vector3(sign*4.03,1.18,-3.78),room);
 }
 // Soft depth wash: no extra cast shadows or light obstructing board state.
 // Only large exterior props cast contact shadows; no board hit target changes.
 room.traverse(o=>{if(o.isMesh){o.castShadow=o.geometry.parameters?.width>0.3&&o.position.y>.05;o.receiveShadow=true;}});

 // Warehouse rear framing and glowing rain windows, without obstructing cells.
 for(const x of [-3.42,-1.1,1.1,3.42])cube(.16,2.15,.24,darkWood,new T.Vector3(x,1,-4.63),diorama);
 for(const x of [-3.43,3.43]){cube(.12,.16,9.15,wood,new T.Vector3(x,.33,0),diorama);let l=new T.PointLight(0xffc081,1.45,5,2);l.position.set(x,1.8,-1.8);diorama.add(l);}cube(7.1,.18,.28,darkWood,new T.Vector3(0,2.05,-4.63),diorama);
 for(const x of [-2.28,0,2.28]){const p=new T.Vector3(x,1.04,-4.64);cube(1.65,1.55,.15,windowBlue,p,diorama);for(const dx of [-.64,.64])cube(.095,1.6,.18,wood,p.clone().add(new T.Vector3(dx,0,0)),diorama);cube(1.65,.075,.18,brass,p.clone().add(new T.Vector3(0,.73,0)),diorama);cube(.065,1.45,.15,wood,p.clone().add(new T.Vector3(0,0,.08)),diorama);cube(1.40,.042,.045,wood,p.clone().add(new T.Vector3(0,.17,.10)),diorama);
 for(let k=0;k<7;k++){let rain=cube(.012,.22+(k%3)*.055,.012,rainMat,p.clone().add(new T.Vector3(-.58+k*.18,.48-(k%4)*.33,.10)),diorama);rain.rotation.z=-.25;}
 cyl(.11,.22,lantern,new T.Vector3(x,1.65,-4.40),diorama);cyl(.15,.06,brass,new T.Vector3(x,1.79,-4.40),diorama);cyl(.15,.04,brass,new T.Vector3(x,1.52,-4.40),diorama); }
 // Boundary lanterns on the side; the luminous exit is a proper doorway on its cell.
 for(const [x,z] of [[-3.45,-2.1],[3.45,-2.1],[-3.45,2.2],[3.45,2.2]]){cyl(.10,.72,wood,new T.Vector3(x,.53,z),diorama);cyl(.16,.24,lantern,new T.Vector3(x,1.00,z),diorama);for(const ax of [-.11,.11])for(const az of [-.11,.11])cube(.035,.28,.035,iron,new T.Vector3(x+ax,1,z+az),diorama);cyl(.21,.09,brass,new T.Vector3(x,1.16,z),diorama);}
 let ex=xyz(b.exit,.15);bevel(.78,.045,.78,gold,ex.clone(),diorama,.015);starAt(ex.clone().add(new T.Vector3(0,.04,0)),diorama,.22);for(const dx of [-.34,.34])cube(.12,.82,.11,brass,ex.clone().add(new T.Vector3(dx,.46,-.31)),diorama);cube(.80,.11,.11,brass,ex.clone().add(new T.Vector3(0,.95,-.31)),diorama);starAt(ex.clone().add(new T.Vector3(0,1.04,-.31)),diorama,.12);
 // Raised letter rack behind the board, in the same depth plane as the rear wall.
 for(const x of [-2.9,2.9]){cube(.44,.72,.26,darkWood,new T.Vector3(x,.58,-4.47),diorama);for(const y of [.30,.54,.78]){cube(.42,.045,.29,brass,new T.Vector3(x,y,-4.28),diorama);cube(.27,.16,.10,paper,new T.Vector3(x,y+.09,-4.18),diorama);}}

 for(const i of b.fog){let group=new T.Group();group.position.copy(xyz(i,.16));dynamic.add(group);bevel(.69,.40,.66,paper,new T.Vector3(0,.22,0),group,.055);for(const a of [-.15,.15]){cube(.056,.42,.68,rope,new T.Vector3(a,.22,0),group);cube(.70,.032,.060,rope,new T.Vector3(0,.424,a),group);}cube(.25,.022,.20,gold,new T.Vector3(0,.45,0),group);
 const sealRing=new T.Mesh(new T.TorusGeometry(.37,.025,8,40),new T.MeshBasicMaterial({color:0x9edaff,transparent:true,opacity:.85}));sealRing.rotation.x=-Math.PI/2;sealRing.position.y=.04;group.add(sealRing);
 for(let j=0;j<5;j++){const haze=new T.Sprite(puffMat);haze.scale.set(.89+(j%3)*.16,.48+(j%2)*.13,1);haze.position.set((j%2?1:-1)*(.12+(j%3)*.06),.51+j*.085,(j<2?-.12:.11));haze.renderOrder=2;group.add(haze);}meshFog.push(group);}
 for(const i of b.stamps){const o=new T.Group();o.position.copy(xyz(i,.21));dynamic.add(o);bevel(.52,.07,.43,brass,new T.Vector3(0,0,0),o,.025);bevel(.44,.035,.35,paper,new T.Vector3(0,.052,0),o,.012);starAt(new T.Vector3(0,.087,0),o,.14);meshStamps.push(o);}
 for(let i=0;i<W*H;i++){let o=new T.Group();o.position.copy(xyz(i,.124));let plane=new T.Mesh(new T.PlaneGeometry(.87,.87),glow);plane.rotation.x=-Math.PI/2;o.add(plane);const border=new T.MeshBasicMaterial({color:0xffedbb});for(const dx of [-.43,.43])cube(.035,.014,.87,border,new T.Vector3(dx,0,0),o);for(const dz of [-.43,.43])cube(.87,.014,.035,border,new T.Vector3(0,0,dz),o);o.visible=false;dynamic.add(o);pulseObjs.push(o);}pulseBeacon=new T.Group();dynamic.add(pulseBeacon);for(let j=0;j<3;j++)cyl(.11-j*.016,.08,gold,new T.Vector3(0,.04+.09*j,0),pulseBeacon);pulseBeacon.visible=false;
 // Thin 3D rings identify the four walkable neighboring tiles, with no screen-space UI.
 const walkMat=new T.MeshBasicMaterial({color:0xc2e4d0,transparent:true,opacity:.76,depthWrite:false});
 for(let j=0;j<4;j++){const mark=new T.Mesh(new T.RingGeometry(.105,.15,24),walkMat);mark.rotation.x=-Math.PI/2;mark.visible=false;dynamic.add(mark);walkMarks.push(mark);}
 readyMark=new T.Mesh(new T.RingGeometry(.32,.38,32),new T.MeshBasicMaterial({color:0xffd68a,transparent:true,opacity:.74,depthWrite:false}));readyMark.rotation.x=-Math.PI/2;readyMark.visible=false;dynamic.add(readyMark);
 ceremony=makeCeremony();
}
const canCast=()=>!s.won&&s.pulse<0&&b.fog.some((i,j)=>(s.remaining&(1<<j))&&radius(b,s.at).includes(i));
const legalNeighbors=()=>neighbors(s.at).filter(i=>!b.walls.has(i)&&!fogAt(b,s,i));
function movementMarks(){const ns=legalNeighbors();walkMarks.forEach((o,i)=>{o.visible=!moving&&!s.won&&i<ns.length;if(o.visible)o.position.copy(xyz(ns[i],.132));});if(readyMark){readyMark.visible=!moving&&canCast();if(readyMark.visible)readyMark.position.copy(xyz(s.at,.135));}}
const count=x=>x.toString(2).split('1').length-1;
function update(message){
 $('stamps').textContent='已收郵票 '+count(s.got)+'/3';$('mist').textContent='剩餘霧障 '+count(s.remaining)+' 處';$('moves').textContent=s.pulse>=0?'星光 '+s.ticks+' 步後亮起':'步數 '+s.steps;
 $('cast').disabled=!canCast();$('undo').disabled=!history.length||s.won;
 meshFog.forEach((o,j)=>o.visible=!!(s.remaining&(1<<j)));meshStamps.forEach((o,j)=>o.visible=!(s.got&(1<<j)));const range=s.pulse>=0?radius(b,s.pulse):[];pulseObjs.forEach((o,i)=>o.visible=range.includes(i));pulseBeacon.visible=s.pulse>=0;if(s.pulse>=0){pulseBeacon.position.copy(xyz(s.pulse,.18));pulseBeacon.children.forEach((o,j)=>o.visible=j<s.ticks);}targetPos.copy(xyz(s.at,.16));
 if(message)$('status').textContent=message;
 const goal=$('goal');if(s.won){goal.hidden=true;}else{goal.hidden=false;goal.textContent=s.remaining&&s.got!==b.allStamps?'目標：集齊郵票、清除霧障，再走到金色出口。':s.remaining?'郵票集齊！還要清除 '+count(s.remaining)+' 處霧障。':s.got!==b.allStamps?'霧障已清完！還要收集 '+(3-count(s.got))+' 枚郵票。':'郵票與霧障都完成！前往金色出口。';}
 if(s.won){$('sceneTitle').textContent='星光郵局 · 升旗';$('status').textContent='迷霧散開！三枚郵票已送達，準備升旗。';$('win').textContent='　★ 獎勵關卡完成';$('status').classList.add('success');}
 else {$('win').textContent='';$('status').classList.remove('success');}
}
function act(a){
 if(s.won)return;
 if(moving){
   // Keep at most one deliberate valid follow-up during the short walking animation.
   if(!pendingAction&&apply(b,s,a)!==s)pendingAction={a,at:s.at};
   return;
 }
 const old=s,t=apply(b,s,a);if(t===old){if(old.pulse>=0&&t.pulse<0){burstAt=performance.now();burstCells=radius(b,old.pulse);}if(t.won&&!old.won)celebrateAt=performance.now();
 if(a==='cast')update(s.pulse>=0?'上一顆郵戳還在發光。':'先走近霧障，才放星光郵戳。');else update('這格有障礙，找另一條路。');return;}
 history.push(old);s=t;
 if(old.pulse>=0&&t.pulse<0){burstAt=performance.now();burstCells=radius(b,old.pulse);}if(t.won&&!old.won)celebrateAt=performance.now();
 if(a==='cast')update('星光已放下！沿著地面走三步，避開金色範圍。');
 else if(t.hits>old.hits)update('被星光照到了！這次沒有清霧，回到門口；先前成果保留。');
 else if(t.remaining!==old.remaining)update('星光照亮霧障，霧散開了！');
 else if(t.got!==old.got)update('收到一枚郵票。');
 else if(t.pulse>=0)update('還有 '+t.ticks+' 步，走出金色範圍。');
 else if(t.at===b.exit&&!t.won)update('先清除全部霧障、集齊郵票，再回這個出口。');
 else update('點相鄰格或滑動移動；靠近霧障後點小呱放郵戳。');
 if(a!=='cast'){moving=true;let delta=targetPos.clone().sub(hero.position);if(delta.lengthSq()>.0001)hero.rotation.y=Math.atan2(delta.x,delta.z);}
}
function retry(){resetCeremony();celebrateAt=0;burstAt=0;burstCells=[];s=initial(b);history=[];moving=false;pendingAction=null;hero.position.copy(xyz(b.start,.16));hero.rotation.y=0;if(heroModel){heroModel.rotation.x=0;heroModel.rotation.z=0;heroModel.traverse(o=>{if(o.morphTargetInfluences)o.morphTargetInfluences.fill(0);});}update('同一配置重新開始。');}
$('retry').onclick=retry;$('cast').onclick=()=>act('cast');$('undo').onclick=()=>{if(history.length&&!s.won){s=history.pop();moving=false;pendingAction=null;hero.position.copy(xyz(s.at,.16));update('已退回上一步。');}};$('new').onclick=()=>{let next=(mapId+1+Math.floor(Math.random()*(MAPS.length-1)))%MAPS.length;mapId=next;try{sessionStorage.setItem('mopoBonusMap',mapId)}catch{}b=board(MAPS[mapId]);createWorld();retry();update('新配置：清霧、收集郵票，走向金色出口。');};
function size(){let w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);let a=w/h;let span=Math.max(9.6,7.6/a);camera.left=-span*a/2;camera.right=span*a/2;camera.top=span/2;camera.bottom=-span/2;camera.updateProjectionMatrix();}
const ray=new T.Raycaster(),vec=new T.Vector2();
function screenPoint(v,r){const p=v.clone().project(camera);return [r.x+(p.x+1)*r.width/2,r.y+(1-p.y)*r.height/2];}
function clickCell(x,y){const r=canvas.getBoundingClientRect(),localCell=r.width/(camera.right-camera.left);
 vec.set(2*(x-r.x)/r.width-1,1-2*(y-r.y)/r.height);ray.setFromCamera(vec,camera);
 // Prioritize the small visible target rings. This protects the rear floor ring from
 // the tall frog's projected model and still leaves the torso as the stamp target.
 const near=legalNeighbors().map(i=>({i,p:screenPoint(xyz(i,.132),r)})).map(v=>({...v,d:Math.hypot(x-v.p[0],y-v.p[1])})).sort((a,b)=>a.d-b.d)[0];
 if(!moving&&near&&near.d<=Math.max(7,Math.min(12,localCell*.23))){act(near.i);return;}
 const [hx,hy]=screenPoint(hero.position.clone().add(new T.Vector3(0,.48,0)),r);
 if(heroReady&&Math.hypot(x-hx,y-hy)<=Math.max(14,Math.min(23,localCell*.38))){act('cast');return;}
 if(heroModel&&ray.intersectObject(hero,true).length){act('cast');return;}
 let hit=ray.intersectObjects(tileMeshes)[0];if(hit){const i=hit.object.userData.cell;if(i===s.at){act('cast');return;}if(neighbors(s.at).includes(i))act(i);else update('請點小呱身旁的相鄰地板，或滑動一步。');}
}
canvas.addEventListener('pointerdown',e=>{if(!pointer&&e.isPrimary){pointer={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);}});
canvas.addEventListener('pointerup',e=>{if(pointer?.id!==e.pointerId)return;const p=pointer;pointer=null;let dx=e.clientX-p.x,dy=e.clientY-p.y;if(Math.hypot(dx,dy)>18){let off=Math.abs(dx)>Math.abs(dy)?Math.sign(dx):Math.sign(dy)*W;act(s.at+off);}else clickCell(e.clientX,e.clientY);});
canvas.addEventListener('pointercancel',()=>pointer=null);canvas.addEventListener('lostpointercapture',()=>pointer=null);
window.addEventListener('keydown',e=>{const off={ArrowUp:-W,ArrowDown:W,ArrowLeft:-1,ArrowRight:1}[e.key];if(off){e.preventDefault();act(s.at+off);}else if(e.key===' '&&document.activeElement===document.body){e.preventDefault();act('cast');}});
createWorld();update();loadCloth();new ResizeObserver(size).observe(canvas);size();
let last=performance.now();function frame(t){let dt=Math.min(.05,(t-last)/1000);last=t;if(moving){let distance=hero.position.distanceTo(targetPos);if(distance<.045){hero.position.copy(targetPos);moving=false;const next=pendingAction;pendingAction=null;if(next&&next.at===s.at)act(next.a);}else {hero.position.lerp(targetPos,Math.min(1,dt*18));if(heroModel)heroModel.rotation.z=Math.sin(t*.024)*.065;}}else if(heroModel){heroModel.rotation.z=Math.sin(t*.0018)*.017;}let age=t-celebrateAt;
 if(!moving)hero.position.y=.16;showCeremony(t);
 if(flagReduced&&heroModel)heroModel.rotation.z=0;
 if(burstAt){let a=(t-burstAt)/650;if(a<1&&!flagReduced){const active=s.pulse>=0?radius(b,s.pulse):[];pulseObjs.forEach((o,i)=>o.visible=active.includes(i)||burstCells.includes(i));glow.opacity=active.length?.44:.44*(1-a)+.12;}else{burstAt=0;burstCells=[];glow.opacity=.44;let range=s.pulse>=0?radius(b,s.pulse):[];pulseObjs.forEach((o,i)=>o.visible=range.includes(i));}}movementMarks();renderer.render(scene,camera);if(new URLSearchParams(location.search).has('qa')&&!moving){const r=canvas.getBoundingClientRect();canvas.dataset.targets=JSON.stringify({at:s.at,hero:screenPoint(hero.position.clone().add(new T.Vector3(0,.48,0)),r),neighbors:legalNeighbors().map(i=>({i,center:screenPoint(xyz(i,.132),r)}))});}requestAnimationFrame(frame);}requestAnimationFrame(frame);
// Read-only test evidence: no control or mutation from this interface.
window.bonusProof=()=>({mapId,heroReady,renderer:renderer.info.render,layout:b.rows,remaining:s.remaining,got:s.got,at:s.at,pulse:s.pulse,ticks:s.ticks,steps:s.steps,placed:s.placed,hits:s.hits,won:s.won,moving,solution:solve(b)?.path});
