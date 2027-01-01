import * as T from './vendor/build/three.module.js';
import { GLTFLoader } from './vendor/examples/jsm/loaders/GLTFLoader.js';

const roughness={0:.65,1:.51,2:.29,5:.87,6:.82,8:.31,9:.87,14:.54,15:.48,16:.14};
const tiles={1:'wood',5:'cloth',14:'skin',15:'leather'};
const color=new T.Color();
export class FilmRenderer {
 constructor(base,onTextureReady){
  this.base=base; this.active=false; this.assetStatus={};this.assets=new WeakMap();this.loader=new GLTFLoader();this.groups=new WeakMap();this.overlayGroups=new WeakMap();this.waterStage={value:1};this.runnerLampShift={value:0}; this.instances=[]; this.index=0;this.calls=0;
  this.renderer=new T.WebGLRenderer({alpha:false,antialias:true,powerPreference:'high-performance'});
  this.renderer.domElement.id='filmCanvas'; this.renderer.domElement.setAttribute('aria-hidden','true');base.after(this.renderer.domElement);
  this.renderer.outputColorSpace=T.SRGBColorSpace;
  // Test modes operate on the same geometry and gameplay. Default is the candidate.
  this.rig=new URLSearchParams(location.search).get('rig')||'cinematic';
  const neutral=this.rig==='neutral', cinematic=!neutral;
  this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=neutral?1.0:1.00;
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFShadowMap;
  this.scene=new T.Scene();this.scene.background=new T.Color('#141a27');
  this.camera=new T.PerspectiveCamera(42,1,.1,40);
  this.scene.add(new T.HemisphereLight(neutral?0xffffff:0xdce2ed,neutral?0xffffff:0xa99b83,neutral?.45:.40));
  const key=new T.DirectionalLight(neutral?0xffffff:0xffedd7,neutral?2.8:3.05);
  key.position.set(-2.65,5.25,4.25);key.target.position.set(0,1.25,.12);
  key.castShadow=true;key.shadow.mapSize.set(1536,1536);
  Object.assign(key.shadow.camera,{left:-3.15,right:3.15,top:3.10,bottom:-3.10,near:.2,far:13});
  key.shadow.normalBias=.008;key.shadow.bias=-.00012;key.shadow.radius=6;this.scene.add(key,key.target);
  const fill=new T.DirectionalLight(neutral?0xffffff:0xe6efff,neutral?.55:.63);fill.position.set(3.5,3.2,5.5);this.scene.add(fill);
  const rim=new T.DirectionalLight(neutral?0xffffff:0xb8d4ff,neutral?.42:.43);rim.position.set(.2,3.8,-4.1);this.scene.add(rim);
  this.key=key;this.fill=fill;this.rim=rim;this.indoorLamps=[];this.runnerLamps=[];this.cargoLamps=[];this.cinematic=cinematic;
  if(cinematic){
   // Existing real world lamp positions, localized falloff instead of a room-wide orange wash.
   const mural=new T.PointLight(0xffcf89,3.0,3.0,2);mural.position.set(-2.03,2.82,-1.40);this.scene.add(mural);this.indoorLamps.push(mural);
   for(const x of [-1.88,2.13]){const lamp=new T.PointLight(0xffd2a1,1.2,2.15,2);lamp.position.set(x,1.48,-.86);this.scene.add(lamp);this.indoorLamps.push(lamp);}
  }
  if(cinematic){for(const x of [.12,5.45,10.35]){const lamp=new T.PointLight(0xffcf89,2.25,2.8,2);lamp.position.set(x,1.15,-.57);lamp.visible=false;this.scene.add(lamp);this.runnerLamps.push(lamp);}}
  if(cinematic){
   for(const [x,y,z,power,reach] of [[-2.55,1.15,-1.60,4.6,3.15],[1.36,1.12,-.87,4.4,2.8],[-1.38,1.13,.98,2.5,2.45],[1.38,1.13,.98,2.5,2.45],[-1.9,.87,-2.75,1.7,2.5],[.9,.87,-2.75,1.7,2.5]]){
    const lamp=new T.PointLight(0xffcf89,power,reach,2);lamp.position.set(x,y,z);lamp.visible=false;this.scene.add(lamp);this.cargoLamps.push(lamp);
   }
  }
  // Neutral specular probe: gradient in luminance, not competing coloured panels.
  const env=new T.Scene();env.background=new T.Color('#7c7c7c');
  const panel=(p,w,h,l)=>{let m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(l,l,l),side:T.DoubleSide}));m.position.set(...p);m.lookAt(0,0,0);env.add(m)};
  panel([-3,5,3],5,3,2.6);panel([.1,2,-4],5,4,.65);panel([4,2,3],3,5,1.1);
  const pmrem=new T.PMREMGenerator(this.renderer);this.environment=pmrem.fromScene(env,.07);this.scene.environment=this.environment.texture;this.scene.environmentIntensity=neutral?.40:.33;pmrem.dispose();
  for(const o of env.children){o.geometry.dispose();o.material.dispose();}
  // Reference chips are opt-in and exist only in the neutral diagnostic view.
  if(neutral){
   const chipColors=['#808080','#754225','#d6caba'];
   chipColors.forEach((c,i)=>{const chip=new T.Mesh(new T.BoxGeometry(.22,.035,.19),new T.MeshStandardMaterial({color:c,roughness:.7}));chip.position.set(.83+i*.26,1.015,1.18);chip.castShadow=chip.receiveShadow=true;this.scene.add(chip);});
  }
  this.materials=new Map();this.textures={};this.textureStatus={};const loader=new T.TextureLoader();
  for(const name of Object.values(tiles)){
   this.textureStatus[name]='loading';const tex=loader.load('./'+name+'.jpg',()=>{this.textureStatus[name]='ready';onTextureReady?.();},undefined,()=>{this.textureStatus[name]='failed';onTextureReady?.();});
   tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping;tex.colorSpace=T.SRGBColorSpace;
   tex.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());
   this.textures[name]=tex;
  }
 }
 loadAsset(source,name,notify){
  this.assetStatus[name]='loading';
  this.loader.load('./assets/'+name+'.glb',gltf=>{
   const scene=gltf.scene;
   scene.updateMatrixWorld(true);
   const box=new T.Box3().setFromObject(scene,true);
   // Blender authored model dimensions must remain within existing interaction envelope.
   if(name==='hero'&&(box.min.y<-.01||box.max.y>1.08||Math.max(Math.abs(box.min.x),Math.abs(box.max.x),Math.abs(box.min.z),Math.abs(box.max.z))>.4)){
    this.assetStatus[name]='bounds rejected';notify();return;
   }
   if(name.startsWith('parcel')&&(box.min.y<-.012||box.max.y>.41||Math.max(Math.abs(box.min.x),Math.abs(box.max.x),Math.abs(box.min.z),Math.abs(box.max.z))>.265)){
    this.assetStatus[name]='bounds rejected';notify();return;
   }
   if(name==='cart'&&(box.min.y<-.01||Math.abs(box.max.y-.413)>.002||Math.max(Math.abs(box.min.x),Math.abs(box.max.x))>.40||Math.max(Math.abs(box.min.z),Math.abs(box.max.z))>.346)){
    this.assetStatus[name]='bounds rejected';notify();return;
   }
   if(name==='shelter'&&(box.min.x<.945||box.max.x>2.055||box.min.y<-.01||box.max.y>1.722||Math.max(Math.abs(box.min.z),Math.abs(box.max.z))>.727)){
    this.assetStatus[name]='bounds rejected';notify();return;
   }
   if(name==='cargo-hull'&&(box.min.y<-.44||box.max.y>.45||box.min.x< -1.48||box.max.x>1.48||box.min.z< -1.22||box.max.z>1.47)){
    this.assetStatus[name]='bounds rejected';notify();return;
   }
   scene.traverse(o=>{if(o.isMesh){
    o.castShadow=true;o.receiveShadow=true;
    const mats=Array.isArray(o.material)?o.material:[o.material];
    for(const m of mats){
     m.side=T.DoubleSide;
     if(name==='cargo-streets'){
       o.castShadow=false;o.receiveShadow=false;
       const distant=/Distant mist/.test(m.name);
       const haze=distant?.72:/Glowing amber/.test(m.name)?.10:.28;
       m.onBeforeCompile=shader=>{
        shader.uniforms.streetHaze={value:haze};shader.uniforms.streetMist={value:new T.Color('#3b4d64')};
        shader.fragmentShader='uniform float streetHaze; uniform vec3 streetMist;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>','gl_FragColor.rgb=mix(gl_FragColor.rgb,streetMist,streetHaze);\n#include <tonemapping_fragment>');
       };
       m.customProgramCacheKey=()=> 'street-mist-'+haze;
       m.needsUpdate=true;
     }
     if((name==='cart'||name==='shelter'||name==='cargo-hull'||name==='cargo-quay')&&/oak/i.test(m.name)){
       m.map=this.textures.wood;m.bumpMap=this.textures.wood;m.bumpScale=.007;m.color.multiplyScalar(1.28);m.needsUpdate=true;
     }
     if(name==='hero'){
      const k=/woven navy/.test(m.name)?'cloth':/frog skin/.test(m.name)?'skin':/leather/.test(m.name)?'leather':null;
      if(k){if(k!=='skin')m.map=this.textures[k];m.bumpMap=this.textures[k];m.bumpScale=k==='skin'?.0018:.012;m.needsUpdate=true;}
     }
    }
   }});
   if(name==='hero')this.heroSource=source;
   this.assets.set(source,scene);this.groups.set(source,scene);
   for(const rec of this.instances)if(rec.source===source)rec.source=null;
   this.assetStatus[name]={loaded:true,bounds:[box.min.toArray(),box.max.toArray()],meshes:0};scene.traverse(o=>{if(o.isMesh)this.assetStatus[name].meshes++});
   notify();
  },undefined,()=>{this.assetStatus[name]='load failed';notify()});
 }
 setStage(stage,x=0,offset=0,checkpointShift=0){
  this.waterStage.value=stage;this.runnerLampShift.value=checkpointShift;this.cargoLamps.forEach(l=>l.visible=stage===3);this.fill.intensity=this.cinematic?.63:.55;
  if(stage===2){
   // Keep the same camera and collision envelope. Move only the shadow rig with the cart.
   this.key.position.set(x-2.65,5.25,4.25);this.key.target.position.set(x,1.25,.12);
   this.key.intensity=this.cinematic?2.65:2.8;
   this.fill.position.set(x+3.5,3.2,5.5);this.rim.position.set(x+.2,3.8,-4.1);
   this.rim.intensity=this.cinematic?.50:.42;
   this.indoorLamps.forEach(l=>l.visible=false); this.runnerLamps.forEach((l,i)=>{l.position.x=[.12,5.45+checkpointShift,10.35][i]+offset;l.visible=true;});
  }else if(stage===3){
   // Warm working deck, cool river rim; keep the puzzle in readable exposure.
   this.key.position.set(-3.25,5.8,4.3);this.key.target.position.set(-.65,.52,.0);
   this.key.intensity=this.cinematic?2.92:2.8;
   this.fill.position.set(3.5,3.2,5.5);this.fill.intensity=this.cinematic?.72:.55;
   this.rim.position.set(.2,3.8,-4.1);this.rim.intensity=this.cinematic?.52:.42;
   this.runnerLamps.forEach(l=>l.visible=false);this.indoorLamps.forEach(l=>l.visible=false);
  }else{
   this.key.position.set(-2.65,5.25,4.25);this.key.target.position.set(0,1.25,.12);
   this.key.intensity=this.cinematic?3.05:2.8;
   this.fill.position.set(3.5,3.2,5.5);this.rim.position.set(.2,3.8,-4.1);
   this.rim.intensity=this.cinematic?.43:.42;
   this.runnerLamps.forEach(l=>l.visible=false);this.indoorLamps.forEach(l=>l.visible=true);
  }
 }
 setVisible(yes){this.renderer.domElement.style.display=yes?'block':'none';}
 mat(id){
  if(this.materials.has(id))return this.materials.get(id);
  let m;
  if([3,7,11,12,13,18,21].includes(id)){
   m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  }else if(id===10||id===4){
   m=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:id===10?1:.30,depthWrite:false,side:T.DoubleSide});
  }else{
   const tex=this.textures[tiles[id]];
   m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:roughness[id]??.63,metalness:id===2?.66:id===8?.16:0,envMapIntensity:id===2?1.10:id===16?.85:id===8?.68:.40});
   if(tex){m.map=tex;m.bumpMap=tex;m.bumpScale=id===1?.017:id===14?.006:.012;}
  }
  // Outdoor materials are independent of the common room/runner/cargo materials.
  // Blend a restrained cool aerial perspective into the shaded surfaces only;
  // do not place a transparent overlay in front of the interactive scene.
  if(id===8){
   // Directional micro-ripples are calculated in geometry coordinates.
   // Localized golden streaks approximate the existing street-lamp reflections.
   m.onBeforeCompile=shader=>{
    shader.uniforms.waterStage=this.waterStage;shader.uniforms.runnerLampShift=this.runnerLampShift;
    shader.vertexShader='varying vec3 runnerWaterPos;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrunnerWaterPos=position;');
    shader.fragmentShader='uniform float waterStage; uniform float runnerLampShift; varying vec3 runnerWaterPos;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nvec2 wp=runnerWaterPos.xz; float wA=sin(wp.y*37.0+sin(wp.x*5.3+wp.y*3.1)*1.7); float wB=sin(wp.y*53.0+wp.x*5.0+sin(wp.x*11.3)*1.8); float wC=sin(wp.y*21.7-wp.x*3.7); normal=normalize(normal+mat3(viewMatrix)*vec3(.016*wB+.012*wC,0.0,.036*wA+.022*wB+.015*wC));');
    shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>','float strip=0.0; for(int i=0;i<3;i++){float sx=waterStage>2.5?(i==0?-2.55:i==1?-1.38:1.36):(i==0?.12:i==1?5.45+runnerLampShift:10.35); float width=.13+.12*max(0.0,runnerWaterPos.z+1.0); strip+=exp(-pow((runnerWaterPos.x-sx+.035*wB)/width,2.0))*exp(-max(0.0,runnerWaterPos.z+.45)*.85)*smoothstep(-.15,.6,wA)*.072;} gl_FragColor.rgb+=vec3(1.0,.48,.12)*strip;\n#include <tonemapping_fragment>');
   };
   m.customProgramCacheKey=()=> 'river-ripples-v3';
  }
  if([17,18,19,20,21].includes(id)){
   const haze=id===17?.57:id===18?.68:id===20?.36:id===21?.65:.13;
   m.onBeforeCompile=shader=>{
    shader.uniforms.outdoorMist={value:new T.Color(id>=20?'#26354a':'#506783')};
    shader.uniforms.outdoorHaze={value:haze};
    shader.fragmentShader='uniform vec3 outdoorMist; uniform float outdoorHaze;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>','gl_FragColor.rgb = mix(gl_FragColor.rgb, outdoorMist, outdoorHaze);\n#include <tonemapping_fragment>');
   };
   m.customProgramCacheKey=()=> 'outdoor-haze-'+id;
  }
  this.materials.set(id,m);return m;
 }
 build(g){
  const data=g.data, buckets=new Map();
  for(let i=0;i<data.length;i+=30){const id=Math.round(data[i+9]);if(id===4)continue; if(!buckets.has(id))buckets.set(id,[]);buckets.get(id).push(i);}
  const group=new T.Group();
  for(const [id,starts] of buckets){
   let n=starts.length*3, p=new Float32Array(n*3),normal=new Float32Array(n*3),col=new Float32Array(n*(id===10?4:3)),uv=new Float32Array(n*2);
   let out=0,reps=id===1?1.08:id===5?4.4:id===14?2.85:3.0;
   for(const start of starts)for(let j=0;j<3;j++){
    let i=start+j*10,x=data[i],y=data[i+1],z=data[i+2],nx=data[i+3],ny=data[i+4],nz=data[i+5];
    p.set([x,y,z],out*3);normal.set([nx,ny,nz],out*3);
    color.setRGB(Math.max(0,data[i+6]),Math.max(0,data[i+7]),Math.max(0,data[i+8]),T.SRGBColorSpace);
    // Photo textures are pale gray modulation, never flattened room or character plates.
    if(tiles[id])color.multiplyScalar(1.40);
    if(id===10)col.set([1,.37,.08,Math.min(.30,Math.max(0,data[i+6]))],out*4);
    else col.set([color.r,color.g,color.b],out*3);
    let u,v;
    if(Math.abs(ny)>Math.max(Math.abs(nx),Math.abs(nz))){u=x;v=z;}
    else if(Math.abs(nx)>Math.abs(nz)){u=z;v=y;}else{u=x;v=y;}
    uv.set([u*reps,v*reps],out*2);out++;
   }
   const geom=new T.BufferGeometry();
   geom.setAttribute('position',new T.BufferAttribute(p,3));geom.setAttribute('normal',new T.BufferAttribute(normal,3));geom.setAttribute('color',new T.BufferAttribute(col,id===10?4:3));geom.setAttribute('uv',new T.BufferAttribute(uv,2));
   geom.computeBoundingSphere();const mat=this.mat(id);const mesh=new T.Mesh(geom,mat);
   mesh.castShadow=![3,7,10,11,12,13,18,21].includes(id);mesh.receiveShadow=mesh.castShadow;
   group.add(mesh);
  }
  return group;
 }
 begin(eye,F,U,tan,aspect,w,h){
  if(this.renderer.domElement.width!==w||this.renderer.domElement.height!==h)this.renderer.setSize(w,h,false);
  this.camera.aspect=aspect;this.camera.fov=2*Math.atan(tan)*180/Math.PI;this.camera.position.set(...eye);this.camera.up.set(...U);
  this.camera.lookAt(eye[0]+F[0],eye[1]+F[1],eye[2]+F[2]);this.camera.updateProjectionMatrix();
  this.index=0;
 }
 setHeroPose(weights){this.heroPose=weights;}
 drawOverlay(g,off,spin){this.draw(g,off,spin,true);}
 draw(g,off,spin,overlay=false){
  const cache=overlay?this.overlayGroups:this.groups;
  if(!cache.has(g)){
   const group=this.build(g);
   if(overlay)group.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.depthTest=false;o.material.depthWrite=false;o.material.transparent=true;o.material.opacity=1;o.material.toneMapped=false;o.renderOrder=1000;o.castShadow=false;o.receiveShadow=false;}});
   cache.set(g,group);
  }
  let record=this.instances[this.index++];
  if(!record){record={source:g,overlay,object:cache.get(g).clone()};this.instances.push(record);this.scene.add(record.object);}
  else if(record.source!==g||record.overlay!==overlay){this.scene.remove(record.object);record.source=g;record.overlay=overlay;record.object=cache.get(g).clone();this.scene.add(record.object);}
  record.object.visible=true;record.object.position.set(...off);record.object.rotation.y=Math.atan2(spin[1],spin[0]);record.object.scale.setScalar(Math.max(1,spin[2]));
  if(g===this.heroSource&&this.heroPose)record.object.traverse(o=>{if(o.morphTargetInfluences)for(let i=0;i<o.morphTargetInfluences.length;i++)o.morphTargetInfluences[i]=this.heroPose[i]||0;}); 
 }
 end(){for(let i=this.index;i<this.instances.length;i++)this.instances[i].object.visible=false;this.renderer.render(this.scene,this.camera);this.calls++;this.onFrame?.();}
 stats(){return {frames:this.calls,meshDraws:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,webgl2:this.renderer.capabilities.isWebGL2,renderer:'Three.js r'+T.REVISION,rig:this.rig,assets:this.assetStatus};}
}
