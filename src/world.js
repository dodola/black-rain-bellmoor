import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {pixelPipeline,DEFAULT_PIXEL_PRESET} from './pixel.js';
import {makeRouteFinder,indexObstacles} from './navigation.js';
import {buildChapterZones} from './chapter-zones.js';
import {buildMirrorCourt} from './mirror-zone.js';
import {buildHuntTrail} from './hunt-trail.js';
import {AREAS} from './chapter.js';
import {Weather,weatherGround} from './weather.js';
import {WeatherFX} from './weather-fx.js';
import field from './frontier-data.json';
import {fieldMarkers,buildFieldSites,dressFrontier} from './frontier.js';
import {mapAt,mapMarkers} from './expedition.js';
import {buildExpeditionArea} from './expedition-terrain.js';

export const SHRINE={x:4,z:-4};
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const loader=new GLTFLoader();
const source=name=>window.MOOR_ASSETS?.[name]||'assets/'+name;
export function seeded(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
export async function buildWorld(canvas){
 const scene=new T.Scene();scene.background=new T.Color(0x303429);
 const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const camera=new T.OrthographicCamera(-15,15,9,-9,.1,150);
 const ambient=new T.HemisphereLight(0xd3e3ed,0x6c7565,1.48);scene.add(ambient);
 const sun=new T.DirectionalLight(0xffeed7,2.35);sun.position.set(-17,24,-21);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-37,right:37,top:36,bottom:-36,near:.1,far:96});
 sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00025;sun.shadow.normalBias=.032;scene.add(sun,sun.target);
 const fill=new T.DirectionalLight(0x9ebdcc,.48);fill.position.set(9,9,16);scene.add(fill);
 const names=['hero','warden','hollow','guard','cantor','prior','effigy','hunter','merchant','shrine','grass','reeds','rock','wall','tree','cart','briar','waystone'];
 const files=await Promise.all(names.map(name=>loader.loadAsync(source(name+'.glb'))));
 const sources=files.map(file=>file.scene);
 const clips=Object.fromEntries(names.map((name,i)=>[name,files[i].animations]));
 const models=Object.fromEntries(names.map((n,i)=>[n,sources[i]]));
 async function loadModel(filename){return (await loader.loadAsync(source(filename))).scene}
 const equipmentPromise=Promise.all([loadModel('expedition-kit.glb'),loadModel('expedition-weapons.glb')]);
 async function loadTexture(filename){const tex=await new T.TextureLoader().loadAsync(source(filename));tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.NearestFilter;return tex}
 const chaptersPromise=buildChapterZones({models,loadModel,loadTexture});
 const courtPromise=buildMirrorCourt({models,loadModel,loadTexture});
 const cachePromise=loadModel('wick-cache.glb');
 const moorGroup=new T.Group();scene.add(moorGroup);
 const obstacles=[];
 const fieldSitesPromise=buildFieldSites(loadModel,moorGroup,obstacles);
 const huntTrailPromise=buildHuntTrail({loadModel,group:moorGroup});
 const sealPromise=loadModel('hunt-seal.glb');
 for(const group of sources)group.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
 const groundMap=await loadTexture('frontier-ground.png');
 groundMap.colorSpace=T.SRGBColorSpace;groundMap.magFilter=T.NearestFilter;groundMap.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),4);
 // Duplicated edge texels allow a continuous horizon-free field even on ultrawide displays.
 const ground=new T.Mesh(new T.PlaneGeometry(160,160),new T.MeshLambertMaterial({map:groundMap,color:0xbfc2b2}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;moorGroup.add(ground);
 const farTex=groundMap.clone();farTex.wrapS=farTex.wrapT=T.RepeatWrapping;farTex.repeat.set(2,2);farTex.needsUpdate=true;
 const far=new T.Mesh(new T.PlaneGeometry(320,320),new T.MeshLambertMaterial({map:farTex,color:0xbfc2b2}));far.rotation.x=-Math.PI/2;far.position.y=-.023;moorGroup.add(far);
 const random=seeded(71395),dummy=new T.Object3D(),v=new T.Vector3();
 const batches={grass:[],reeds:[],rock:[],wall:[],tree:[],cart:[],briar:[],waystone:[]};
 const positions={trees:[],walls:[]};
 function place(name,x,z,scale=1,yaw=0,radius=0){batches[name].push([x,z,scale,yaw]);if(radius)obstacles.push({x,z,r:radius*scale});}
 const shrine=models.shrine.clone(true);shrine.position.set(SHRINE.x,0,SHRINE.z);shrine.rotation.y=.67;moorGroup.add(shrine);obstacles.push({x:4,z:-4,r:1.02});
 for(const [x,z,s,rot] of [[-8,2,1.05,-.34],[-10,-3,.87,1.1],[9,8.2,.86,1.8],[17.6,-4,1.1,.9],[-14,13,1.25,2.1],[7,-17,.95,2.5],[-15,-11,1.18,1],[-3,-16,.8,2.5],[15,17,.82,.6],[-15,18,.7,.3],[16,-14,.96,.3],[0,19,.87,4]]){place('tree',x,z,s,rot,.42);positions.trees.push([x,z])}
 for(const [x,z,rot] of [[-7,-2,.26],[-9.9,-1.23,.26],[-12.9,-.47,.24],[-13.5,8,-1.16],[9,-13,.2],[12.2,-13.6,.2],[15.6,-14.3,.21]]){place('wall',x,z,1,rot);positions.walls.push([x,z,rot]);for(const t of [-1.35,-.55,.25,1.05])obstacles.push({x:x+Math.cos(rot)*t,z:z-Math.sin(rot)*t,r:.53})}
 place('cart',-3.2,9.1,1.24,-.85,.68);
 place('waystone',1.9,2.1,1.07,.85,.28);
 place('waystone',-9.4,-5.8,.75,1.1,.25);
 const nearRoad=(x,z)=>Math.abs(x-(1.5-.11*z+Math.sin(z*.31)*.65))<1.45 || (x<0 && Math.abs(z-(3+.72*x))<1.15);
 function inPond(x,z){return ((x+5)/1.8)**2+((z-6)/1.3)**2<1||((x-7)/2.1)**2+((z+10)/1.5)**2<1}
 for(let k=0;k<440;k++){const x=random()*58-29,z=random()*58-29;if(nearRoad(x,z)||inPond(x,z))continue;
  const n=3+Math.floor(random()*7);for(let j=0;j<n;j++){const a=random()*6.28,r=random()*1.7;place('grass',x+Math.cos(a)*r,z+Math.sin(a)*r,.55+random()*1.22,random()*1.8)}}
 for(let k=0;k<96;k++){const x=random()*45-22,z=random()*49-24;if(nearRoad(x,z)||inPond(x,z))continue;place('briar',x,z,.58+random()*.62,random()*6.28)}
 for(const [x,z,s] of [[-4.5,8.5,1.02],[-3.6,10,.62],[-5.3,.5,1.25],[5.7,-3.7,.94],[5.5,-5.3,.72]])place('briar',x,z,s,random()*6.28);
 for(let k=0;k<115;k++){const x=random()*53-26.5,z=random()*53-26.5;if(nearRoad(x,z)||inPond(x,z))continue;place('rock',x,z,.32+random()*.79,random()*6.28)}
 for(const [px,pz,rx,rz] of [[-5,6,1.85,1.2],[7,-10,2.12,1.48]]){for(let j=0;j<36;j++){const a=random()*6.28;place('reeds',px+Math.cos(a)*(rx+random()*.38),pz+Math.sin(a)*(rz+random()*.38),.55+random()*.49,random()*6.28)}}
 dressFrontier(place,positions,obstacles,seeded(303856));
 for(const [key,all] of Object.entries(batches)){
   const cells=new Map();
   for(const entry of all){const id=all.length>60?Math.floor(entry[0]/9)+','+Math.floor(entry[1]/9):'all';
    if(!cells.has(id))cells.set(id,[]);cells.get(id).push(entry)}
   const src=models[key];src.updateMatrixWorld(true);
   for(const entries of cells.values())src.traverse(m=>{if(!m.isMesh)return;const inst=new T.InstancedMesh(m.geometry,m.material,entries.length);inst.castShadow=!['grass','reeds','rock','briar'].includes(key);inst.receiveShadow=true;entries.forEach(([x,z,s,rot],i)=>{dummy.position.set(x,0,z);dummy.rotation.set(0,rot,0);dummy.scale.setScalar(s);dummy.updateMatrix();inst.setMatrixAt(i,new T.Matrix4().multiplyMatrices(dummy.matrix,m.matrixWorld));if(key==='grass'||key==='reeds'){const c=.77+random()*.2;inst.setColorAt(i,new T.Color(c*1.02,c,c*.88))}});inst.computeBoundingSphere();moorGroup.add(inst)})
 }
 const hero=spawn('hero',0,6.5);hero.rotation.y=.22;
 const lantern=hero.getObjectByName('LanternGlass');
 const light=new T.PointLight(0xffae49,8.5,4.9,1.8);scene.add(light);
 const ripples=[];
 for(const [cx,cz] of [[-5.25,6.1],[7.35,-10.2]]){
  for(let i=0;i<4;i++){const mesh=new T.Mesh(new T.RingGeometry(.88,1,18,1,i*.37,4.2),new T.MeshBasicMaterial({color:0x90a6a7,transparent:true,depthWrite:false,side:T.DoubleSide}));mesh.rotation.x=-Math.PI/2;mesh.position.set(cx+(random()-.5)*1.65,.038,cz+(random()-.5)*.62);moorGroup.add(mesh);ripples.push({mesh,offset:random()})}}
 const soft=radialMap();const glow=new T.Mesh(new T.PlaneGeometry(3.05,3.05),new T.MeshBasicMaterial({map:soft,color:0xffbb52,transparent:true,opacity:.37,blending:T.AdditiveBlending,depthWrite:false}));glow.rotation.x=-Math.PI/2;scene.add(glow);
 function spawn(name,x,z){const obj=models[name].clone(true);obj.position.set(x,0,z);scene.add(obj);return obj}
 const post=pixelPipeline(renderer,camera),facing=new T.Vector3(1,0,1).normalize(),viewCenter=hero.position.clone(),look=new T.Vector3();let screenHeight=18,grain=DEFAULT_PIXEL_PRESET;
 function setGrain(value){grain=value;resize()}
 function resize(){const w=Math.max(1,canvas.parentElement.clientWidth),h=Math.max(1,canvas.parentElement.clientHeight);screenHeight=Math.max(17.4,11.7*h/w);const ratio=w/h;
   camera.top=screenHeight/2;camera.bottom=-camera.top;camera.left=-camera.top*ratio;camera.right=-camera.left;camera.updateProjectionMatrix();
   post.resize(w,h,grain)}
 function follow(dt,instant=false){viewCenter.lerp(hero.position,instant?1:1-Math.exp(-dt*6.8));look.copy(viewCenter);look.y=.22;
   const sx=Math.round(viewCenter.x/8)*8,sz=Math.round(viewCenter.z/8)*8;
   sun.target.position.set(sx,0,sz);sun.position.set(sx-17,24,sz-21);
   const bias=canvas.clientWidth>700?1:.26;look.x+=.68*bias;look.z-=2.15*bias;
   camera.position.copy(look).addScaledVector(facing,31);camera.position.y+=24;camera.lookAt(look);camera.updateMatrixWorld();post.snap(camera);}
 resize();follow(1,true);
 const recoil=new T.Vector2();
 const shotRight=new T.Vector3(),shotUp=new T.Vector3(),offset=new T.Vector3();
 let shock=0,flashLight=0;
 function impactCamera(dir,amount){recoil.set(dir.x-dir.z,-(dir.x+dir.z)*.5).normalize().multiplyScalar(amount);shock=1}
 function settle(dt){shock=Math.max(0,shock-dt*6.8);flashLight=Math.max(0,flashLight-dt*3.8)}
 function clearImpact(){shock=0;flashLight=0}
 const raycaster=new T.Raycaster(),pointer=new T.Vector2(),plane=new T.Plane(new T.Vector3(0,1,0),0);
 function pick(e){const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);return raycaster.ray.intersectPlane(plane,new T.Vector3())}
 function project(pos){v.copy(pos).project(camera);return {x:(v.x+1)*canvas.clientWidth/2,y:(1-v.y)*canvas.clientHeight/2}}
 const chapters=await chaptersPromise;
 const [landmarks,weaponLibrary]=await equipmentPromise;
 function prop(name,x,z,yaw=0){
  const root=landmarks.getObjectByName(name).clone(true);root.position.set(x,0,z);root.rotation.y=yaw;
  root.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true}});return root;
 }
 const gift=prop('ExpeditionChest',2.7,3.8,-.7);chapters.camp.group.add(gift);
 const loose=new T.Group();scene.add(loose);
 function syncDrops(drops){loose.clear();for(const d of drops)loose.add(prop('ExpeditionLootBag',d.x,d.z,.24))}
 function openChest(root,on){const lid=root?.getObjectByName('ChestLid');if(lid)lid.rotation.x=on?1.65:0}
 function syncChests(profile){openChest(gift,profile.journey.campGift);const a=chapters[zone];if(!a.chests)return;
  const opened=profile.journey.runs[zone]?.opened??[];for(const [id,obj] of Object.entries(a.chests))openChest(obj,opened.includes(id))}
 const setFieldLights=await fieldSitesPromise;
 await huntTrailPromise;
 const seal=await sealPromise;seal.visible=false;moorGroup.add(seal);
 seal.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true}});
 function showHuntSeal(position){
  seal.visible=!!position;
  if(position){seal.position.copy(position);seal.position.y=.035;seal.rotation.y=.65}
 }
 chapters.court=await courtPromise;
 const cache=await cachePromise,wickMarker=AREAS.moor.markers.find(m=>m.id==='wick');
 cache.position.set(wickMarker.x,0,wickMarker.z);cache.rotation.y=.34;
 cache.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});moorGroup.add(cache);
 const allMoorMarkers=[...AREAS.moor.markers,...fieldMarkers];
 const wickBundle=cache.getObjectByName('WickBundle'),moorLandmarks=allMoorMarkers.filter(m=>m!==wickMarker);
 let wickState='offered',huntMapped=false;
 function setWickState(state){wickState=state;wickBundle.visible=state==='offered'||state==='searching'}
 chapters.moor={group:moorGroup,ground,obstacles,bounds:field.bounds,groundImage:groundMap.image,positions};
 const merchant=models.merchant.clone(true);merchant.position.set(-3,0,2);merchant.rotation.y=.70;chapters.camp.group.add(merchant);
 chapters.camp.obstacles.push({x:-3,z:2,r:.35});
 for(const [id,area] of Object.entries(chapters)){if(id!=='moor')scene.add(area.group);area.collision=indexObstacles(area.obstacles);area.route=makeRouteFinder(area.obstacles,area.bounds,area.collision)}
 const weather=new Weather(),weatherFx=new WeatherFX(scene),wet={value:0},motionPref=matchMedia('(prefers-reduced-motion: reduce)');
 for(const id of ['camp','moor','court'])weatherGround(chapters[id].ground.material,wet);
 const baseSky=new T.Color(),baseSun=new T.Color(),rainSky=new T.Color(0xb8cfd7),rainSun=new T.Color(0xc4d4e4);
 const zoneSky={camp:0xffe6b6,moor:0xd3e3ed,court:0xc0dcd8,chapel:0xb7d4f0};
 const zoneSun={camp:0xffcb90,moor:0xffeed7,court:0xd2e5dc,chapel:0xc5dcff};
 let zone='moor';
 function setZone(id){
  if(zone!==id&&mapAt(zone)){const old=chapters[zone];scene.remove(old.group);old.dispose();delete chapters[zone]}
  const map=mapAt(id);
  if(map&&!chapters[id]){
   const area=buildExpeditionArea(map,models,landmarks);chapters[id]=area;area.markers=mapMarkers(map);area.chests={};
   for(const m of area.markers){
    if(m.type==='oath'){const o=prop(['ReedSkiff','SlagBarrow','VotiveDial','MoonShard','BoneCenser'][map.act-1],m.x+1.5,m.z-1.3,.4);o.scale.setScalar(.53);area.group.add(o)}
    if(m.type==='treasure'){const box=prop('ExpeditionChest',m.x,m.z,-.52);area.chests[m.id]=box;area.group.add(box)}
    if(m.type==='travel'){const stone=models.waystone.clone(true);stone.position.set(m.x,0,m.z);area.group.add(stone)}
   }
   area.collision=indexObstacles(area.obstacles);area.route=makeRouteFinder(area.obstacles,area.bounds,area.collision);
   weatherGround(area.ground.material,wet);scene.add(area.group);
  }
  zone=id;for(const [name,area] of Object.entries(chapters))area.group.visible=name===id;
  const inside=id==='chapel',camp=id==='camp',court=id==='court';weather.enter(map?['moor','kiln','camp','court','tomb'][map.act-1]:id);
  baseSky.setHex(map?[0xc2d8cc,0xc8b1a5,0xc8c7b6,0xb7dbe8,0xc1b5c6][map.act-1]:zoneSky[id]);
  baseSun.setHex(map?[0xf6e9bc,0xffbd8c,0xf0debc,0xd0e8e8,0xe9c0b6][map.act-1]:zoneSun[id]);
  scene.background.setHex(inside?0x141b20:camp?0x323228:court?0x273a3c:0x303429);clearImpact()}
 function limitPoint(p){const b=chapters[zone].bounds;return {x:clamp(p.x,b.minX,b.maxX),z:clamp(p.z,b.minZ,b.maxZ)}}
 function walk(pos,dx,dz){const b=chapters[zone].bounds;let x=clamp(pos.x+dx,b.minX,b.maxX),z=clamp(pos.z+dz,b.minZ,b.maxZ);
  for(const o of chapters[zone].collision.nearby(x,z)){const vx=x-o.x,vz=z-o.z,r=o.r+.28,d=Math.hypot(vx,vz);if(d<r){x=o.x+(d?vx/d:1)*r;z=o.z+(d?vz/d:0)*r}}pos.x=clamp(x,b.minX,b.maxX);pos.z=clamp(z,b.minZ,b.maxZ)}
 function showFrame(t,dt=0){
   weather.update(dt);const sky=weather.values,inside=zone==='chapel';
   wet.value=sky.wet;
   ambient.color.copy(baseSky).lerp(rainSky,sky.cloud*.72);ambient.intensity=inside?1.13:1.48+sky.cloud*.06;
   sun.color.copy(baseSun).lerp(rainSun,sky.cloud*.83);sun.intensity=inside?1.75:2.35-sky.cloud*.87;
   weatherFx.update({time:weather.time,focus:hero.position,rain:sky.rain,fog:sky.fog,wind:sky.wind,reduced:motionPref.matches,width:camera.right-camera.left,height:screenHeight});
   lantern.getWorldPosition(light.position);light.position.y=Math.max(.38,light.position.y);light.intensity=8.5+Math.sin(t*6)*.8+flashLight*25;
   if(zone==='moor')for(const e of ripples){const f=(weather.time*(.38+sky.rain*.12)+e.offset)%1;e.mesh.scale.setScalar(.10+.34*f);e.mesh.material.opacity=(.19+sky.rain*.32)*(1-f)}
   chapters[zone].update?.(t);
   glow.position.copy(light.position);glow.position.y=.025;glow.material.opacity=.30+Math.sin(t*7)*.025;
   const pixel=post.pixelWorld;
   const wave=shock*shock*Math.cos((1-shock)*Math.PI*2);
   shotRight.setFromMatrixColumn(camera.matrixWorld,0);shotUp.setFromMatrixColumn(camera.matrixWorld,1);
   offset.copy(shotRight).multiplyScalar(Math.round(recoil.x*wave/pixel)*pixel).addScaledVector(shotUp,Math.round(recoil.y*wave/pixel)*pixel);
   camera.position.add(offset);camera.updateMatrixWorld();post.render(scene,sky.cloud,sky.fog);camera.position.sub(offset);camera.updateMatrixWorld()}
 return {scene,camera,renderer,hero,shrine,clips,spawn,walk,limitPoint,setZone,setWickState,setFieldLights,weather,showHuntSeal,weaponLibrary,syncDrops,syncChests,clearShot:(a,b)=>chapters[zone].collision.clear(a,b),get zone(){return zone},get expedition(){return mapAt(zone)},get cover(){return chapters[zone].cover??[]},setHuntMapped(value){huntMapped=value},get mapMarkers(){return zone==='moor'&&!huntMapped?this.markers.filter(m=>m.id!=='hunt'):this.markers},get bounds(){return chapters[zone].bounds},get markers(){return chapters[zone].markers??(zone==='moor'?(wickState==='searching'?allMoorMarkers:moorLandmarks):AREAS[zone].markers)},route:(from,to)=>chapters[zone].route(from,limitPoint(to)),pick,project,resize,follow,setGrain,getGrain:()=>grain,get renderSampling(){return post.sampling},showFrame,get groundImage(){return chapters[zone].groundImage},get positions(){return chapters[zone].positions},light,impactCamera,settle,clearImpact,ignite:()=>{flashLight=1}};
}
function radialMap(){const el=document.createElement('canvas');el.width=el.height=64;const c=el.getContext('2d');const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#ffffff');g.addColorStop(.42,'#ffffff99');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,64,64);return new T.CanvasTexture(el)}

