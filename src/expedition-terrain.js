import * as T from 'three';
import {paintExpedition, randomStream} from './expedition-paint.js';

const landmarkSets = [
  ['SluiceGate','OrchardPress','ReedSkiff'],
  ['ClinkerKiln','OreGantry','SlagBarrow'],
  ['PilgrimLintel','FlintEscarpment','VotiveDial'],
  ['MoonShard','TideIceArch','TundraRibs'],
  ['BurialBell','EclipseCrown','BoneCenser'],
];
// A physical signature feature away from the main encounters. The first two
// numbers are the world centre, the third the orientation in radians.
const signatures=[
  [-22,-12,.35,'fen'],[18,-6,-.7,'weir'],[-24,1,.06,'orchard'],[2,10,.09,'sluice'],
  [-8,19,.61,'gully'],[-24,9,-.4,'kilns'],[6,25,.16,'stairs'],[-18,-17,-.36,'pit'],
  [-18,19,.55,'fold'],[8,1,.31,'rim'],[6,22,-.31,'fan'],[5,29,.04,'crown'],
  [-14,9,-.49,'meadow'],[-4,24,.29,'scar'],[0,9,-.21,'causeway'],[-24,5,.48,'tides'],
  [-15,14,-.28,'ossuary'],[-30,-4,.67,'furrows'],[1,-7,.15,'eclipse'],[6,-27,-.26,'spiral'],
];
const actTint=[[.88,1.00,.89],[.82,.70,.62],[.98,.96,.83],[.92,1.05,1.14],[.81,.71,.78]];
const modelKey=(library,name)=>library?.getObjectByName?.(name)??library?.get?.(name)??library?.[name];

function terrainGeometry(map,margin) {
  const width=map.bounds.maxX-map.bounds.minX,depth=map.bounds.maxZ-map.bounds.minZ;
  const geo=new T.PlaneGeometry(width+2*margin,depth+2*margin);
  const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,(uv.getX(i)-.5)*(width+2*margin)/width+.5,(uv.getY(i)-.5)*(depth+2*margin)/depth+.5);
  }
  return geo;
}

function planQueries(map) {
  const segments=map.roads.flatMap(line=>line.slice(1).map(([x,z],i)=>{
    const [a,b]=line[i],dx=x-a,dz=z-b;
    return {a,b,dx,dz,n:dx*dx+dz*dz||1};
  }));
  const clearing=[map.start,...map.sites];
  function road(x,z,width){
    return segments.some(s=>{
      const t=Math.max(0,Math.min(1,((x-s.a)*s.dx+(z-s.b)*s.dz)/s.n));
      return (x-s.a-t*s.dx)**2+(z-s.b-t*s.dz)**2<width*width;
    });
  }
  function wet(x,z,edge=1){
    return map.water.some(p=>((x-p.x)/p.rx)**2+((z-p.z)/p.rz)**2<edge*edge);
  }
  function arena(x,z,r=7.9){
    return clearing.some(c=>(x-c.x)**2+(z-c.z)**2<r*r);
  }
  return {road,wet,arena};
}

// A few distinctive authored scenes per district, visible at player scale.
// These use the same walkability safeguards as scattered props.
function dressSignature(map,place,queries,random) {
  const [cx,cz,angle,type]=signatures[map.tier-1],ca=Math.cos(angle),sa=Math.sin(angle);
  function mark(key,u,v,scale=1,yaw=0,solid=0) {
    const x=cx+u*ca-v*sa,z=cz+u*sa+v*ca;
    if(queries.road(x,z,2.9+solid*scale)||queries.arena(x,z)||queries.wet(x,z,1.01))return;
    place(key,x,z,scale,yaw-angle,solid);
  }
  function banks(key,count,span,separation,jitter,scale){
    for(let i=0;i<count;i++)for(const sign of [-1,1]){
      const l=(i/(count-1)-.5)*span;
      mark(key,l,(separation+random()*jitter)*sign,scale*(.73+.5*random()),random()*3,key==='rock'?.36:0);
    }
  }
  function arcs(key,count,rx,rz,scale,gap) {
    for(let i=0;i<count;i++){
      const t=i/count*Math.PI*2;
      if(Math.cos(t-gap)>.88)continue;
      mark(key,rx*Math.cos(t),rz*Math.sin(t),scale*(.8+.37*random()),-t, key==='rock'?.39:.28);
    }
  }
  switch(type){
    case 'fen': banks('reeds',35,25,8,3,.95);break;
    case 'weir': banks('wall',5,18,13,.4,.9);banks('reeds',20,22,11,2,1.08);break;
    case 'orchard':
      for(let u=-15;u<=15;u+=6)for(let v=-11;v<=11;v+=5.5)
        if(random()>.18)mark('tree',u+random()*.55,v,.72+random()*.22,random()*6,.42);
      break;
    case 'sluice': banks('wall',7,27,12,.3,1.13);banks('reeds',31,32,13,2,.9);break;
    case 'gully': banks('rock',19,26,5.1,2.4,1.13);break;
    case 'kilns': arcs('rock',17,12,9,1.18,.8);banks('wall',5,16,11,.3,1.05);break;
    case 'stairs':
      for(let row=0;row<5;row++)for(let k=0;k<4;k++)mark('rock',(k-1.5)*2.65+row*.7,(row-2)*3.35,1.28,.11,.43);
      break;
    case 'pit': arcs('rock',30,19,14,1.53,2.25);arcs('rock',20,10,9,.98,.30);break;
    case 'fold': banks('rock',18,25,6,2.0,1.06);banks('waystone',4,23,10,1,.87);break;
    case 'rim': arcs('rock',34,23,18,1.47,.56);break;
    case 'fan':
      for(let ray=0;ray<6;ray++)for(let q=0;q<9;q++){
        const a=(ray-2.5)*.30+.03*random(),r=3+1.43*q;
        mark('rock',Math.sin(a)*r,Math.cos(a)*r,.46+.052*q,random()*5,.25);
      }
      break;
    case 'crown': arcs('waystone',11,14,9,1.15,2.4);arcs('rock',16,16,11,1.02,2.4);break;
    case 'meadow': banks('grass',72,25,8,4,1.0);break;
    case 'scar': banks('rock',26,31,5.5,1.35,1.16);break;
    case 'causeway': banks('wall',9,26,9.8,.7,1.05);break;
    case 'tides': arcs('reeds',38,15,10,1.1,1.3);arcs('rock',22,12,8,.97,.8);break;
    case 'ossuary': banks('waystone',7,26,6.0,1,.88);banks('briar',12,24,5,2,.9);break;
    case 'furrows': banks('tree',6,29,8.5,1.15,.90);banks('briar',21,27,6,2,1.05);break;
    case 'eclipse': arcs('waystone',15,15,13,1.04,1.6);arcs('briar',27,18,15,1.0,.5);break;
    case 'spiral':
      for(let j=0;j<38;j++){
        const a=j*.27,r=3+.35*j;
        mark(j%5===0?'waystone':'rock',Math.cos(a)*r,Math.sin(a)*r,.96+.24*random(),-a,.35);
      }
      break;
  }
}

function plantBatches(group,models,batches,map,random,allocated) {
  const dummy=new T.Object3D(),mat=new T.Matrix4(),tint=new T.Color(),tone=actTint[map.act-1];
  for(const [name,cells] of batches){
    const source=modelKey(models,name);if(!source)continue;
    source.updateWorldMatrix(true,true);
    const origin=new T.Matrix4().copy(source.matrixWorld).invert();
    source.traverse(part=>{
      if(!part.isMesh) return;
      const local=new T.Matrix4().multiplyMatrices(origin,part.matrixWorld);
      for(const entries of cells.values()){
        const mesh=new T.InstancedMesh(part.geometry,part.material,entries.length);
        mesh.name='Field '+name;mesh.castShadow=['tree','wall','cart','waystone'].includes(name);mesh.receiveShadow=true;
        for(let i=0;i<entries.length;i++){
          const [x,z,size,yaw]=entries[i];
          dummy.position.set(x,0,z);dummy.rotation.y=yaw;dummy.scale.setScalar(size);dummy.updateMatrix();
          mesh.setMatrixAt(i,mat.multiplyMatrices(dummy.matrix,local));
          const k=.87+.22*random();
          tint.setRGB(k*tone[0],k*tone[1],k*tone[2]);mesh.setColorAt(i,tint);
        }
        mesh.computeBoundingSphere();group.add(mesh);allocated.push(mesh);
      }
    });
  }
}

export function buildExpeditionArea(map,models,landmarks) {
  const {canvas,palette}=paintExpedition(map),bounds={...map.bounds};
  const group=new T.Group(),obstacles=[],positions={trees:[],walls:[]};
  group.name='Expedition '+map.id;
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.magFilter=T.NearestFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.wrapS=texture.wrapT=T.MirroredRepeatWrapping;texture.anisotropy=4;
  const material=new T.MeshLambertMaterial({map:texture,color:0xc5c6b9});
  const geometry=terrainGeometry(map,48),ground=new T.Mesh(geometry,material);
  ground.name='Terrain '+map.id;ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;
  ground.position.set((bounds.minX+bounds.maxX)/2,0,(bounds.minZ+bounds.maxZ)/2);group.add(ground);
  const random=randomStream(808859+map.tier*20483),q=planQueries(map),batches=new Map(),allocated=[];
  function place(key,x,z,size,yaw,radius=0){
    let cells=batches.get(key);if(!cells){cells=new Map();batches.set(key,cells)}
    const k=Math.floor(x/20)+','+Math.floor(z/20);
    let batch=cells.get(k);if(!batch){batch=[];cells.set(k,batch)}
    batch.push([x,z,size,yaw]);
    if(radius)obstacles.push({x,z,r:radius*size});
    if(key==='tree')positions.trees.push([x,z]);
    if(key==='wall'){
      positions.walls.push([x,z,yaw]);
      for(const offset of [-1.20,-.42,.42,1.20])obstacles.push({x:x+Math.cos(yaw)*offset*size,z:z-Math.sin(yaw)*offset*size,r:.46*size});
    }
  }
  const pools=map.water;
  for(const p of pools){
    const across=p.rx>p.rz,major=Math.max(p.rx,p.rz),minor=Math.min(p.rx,p.rz);
    const count=2*Math.ceil(major/minor)+3;
    for(let j=0;j<count;j++){
      const t=(j/(count-1)-.5)*2,dist=(major-minor*.65)*t,r=minor*(.88-.31*t*t);
      const x=p.x+(across?dist:0),z=p.z+(across?0:dist);
      if(!q.road(x,z,r+1.15)&&!q.arena(x,z,r+6.0))obstacles.push({x,z,r});
    }
    const n=Math.ceil(4.1*(p.rx+p.rz));
    for(let j=0;j<n;j++){
      const a=random()*Math.PI*2,k=1.02+random()*.13,x=p.x+Math.cos(a)*p.rx*k,z=p.z+Math.sin(a)*p.rz*k;
      if(q.road(x,z,2.5)||q.arena(x,z,7.2))continue;
      const key=map.act===1?'reeds':map.act===2?'rock':map.act===4?(j%3?'rock':'grass'):j%3?'grass':'briar';
      place(key,x,z,.40+random()*(key==='reeds'?.83:.54),random()*6);
    }
  }
  const spanX=bounds.maxX-bounds.minX,spanZ=bounds.maxZ-bounds.minZ;
  const scatterCount=Math.round((spanX+18)*(spanZ+18)/5.3);
  for(let i=0;i<scatterCount;i++){
    const x=bounds.minX-9+random()*(spanX+18),z=bounds.minZ-9+random()*(spanZ+18);
    if(q.road(x,z,2.78)||q.arena(x,z)||q.wet(x,z))continue;
    const roll=random(),yaw=random()*Math.PI*2;
    const woodland=.45+.35*Math.sin(x*.112+map.tier)*Math.cos(z*.134)+.22*Math.sin(z*.46+.25*x);
    const treeChance=[.069,.030,.036,.023,.052][map.act-1]*Math.max(.15,woodland*1.7);
    const rockChance=[.10,.38,.43,.34,.22][map.act-1];
    if(roll<treeChance){place('tree',x,z,.61+random()*.69,yaw,.36);continue}
    if(roll<treeChance+rockChance){
      const s=.36+random()*(.71+.45*Math.max(0,woodland));
      place('rock',x,z,s,yaw,s>1.16?.31:0);continue;
    }
    if(roll<treeChance+rockChance+.12){place('briar',x,z,.53+random()*.61,yaw);continue}
    const key=map.act===1&&woodland>.50?'reeds':'grass';
    const n=2+Math.floor(random()*4);
    for(let j=0;j<n;j++)place(key,x+(random()-.5)*1.26,z+(random()-.5)*1.26,.40+random()*.86,yaw+j*.63);
  }
  dressSignature(map,place,q,random);
  const actKit=landmarkSets[map.act-1],variant=(map.tier-1)%4;
  const [start,A,B,C]=[map.start,...map.sites];
  function monument(name,cx,cz,angle,size){
    const root=modelKey(landmarks,name);
    if(!root)throw new Error('远征地标缺失 '+name);
    const obj=root.clone(true);obj.name=name;obj.position.set(cx,0,cz);obj.rotation.y=angle;obj.scale.multiplyScalar(size);
    obj.traverse(part=>{if(part.isMesh){part.castShadow=true;part.receiveShadow=true}});
    group.add(obj);
    const box=new T.Box3().setFromObject(obj),s=box.getSize(new T.Vector3());
    const radius=Math.max(.45,Math.min(s.x,s.z)*.40);
    obstacles.push({x:cx,z:cz,r:radius});
  }
  // Monuments frame the far side of an encounter. Move around the clearing
  // to avoid cutting the same GPS centreline which guides navigation.
  function atSite(site,name,desired,size) {
    for(let j=0;j<24;j++){
      const a=desired+(j%2?-1:1)*Math.ceil(j/2)*.23,r=8.8+(j>13?.8:0);
      const x=site.x+Math.cos(a)*r,z=site.z+Math.sin(a)*r;
      if(q.road(x,z,3.5)||q.wet(x,z,1.045)||q.arena(x,z,7.8))continue;
      monument(name,x,z,-a+.26,size);return;
    }
  }
  atSite(start,actKit[2],-2.61+variant*.22,.80);
  atSite(A,actKit[[2,0,1,2][variant]],-2.82+variant*.21,1.03);
  atSite(B,actKit[[1,2,0,1][variant]],-1.86-variant*.25,1.09);
  atSite(C,actKit[[0,1,2,0][variant]],-2.16+variant*.25,variant===2?1.58:1.28);
  if(variant===3)atSite(C,actKit[1],-.47,1.07);
  // Weathered posts along the main routes establish scale and mark junctions.
  for(const [n,line] of map.roads.slice(0,3).entries()){
    const [x,z]=line[Math.floor(line.length/2)],sway=n%2?-1:1;
    if(!q.arena(x+2.5*sway,z+1.9,5.5)&&!q.wet(x+2.5*sway,z+1.9))place('waystone',x+2.5*sway,z+1.9,.65+random()*.19,random()*6,.21);
  }
  plantBatches(group,models,batches,map,random,allocated);

  // Small reflected wavelets use private geometry and a single draw call.
  const lines=[];
  for(const p of pools)for(let n=0;n<Math.ceil(p.rx+p.rz);n++){
    const a=random()*Math.PI*2,r=.79*Math.sqrt(random()),x=p.x+Math.cos(a)*p.rx*r,z=p.z+Math.sin(a)*p.rz*r;
    const width=.17+random()*.53;
    lines.push(x-width,.023,z+.06,x+width,.023,z-.07);
  }
  const glints=new T.BufferGeometry();glints.setAttribute('position',new T.Float32BufferAttribute(lines,3));
  const ink=new T.LineBasicMaterial({color:'#'+palette[5],transparent:true,opacity:.26,depthWrite:false});
  group.add(new T.LineSegments(glints,ink));
  let disposed=false;
  function dispose(){
    if(disposed)return;disposed=true;
    for(const instance of allocated)instance.dispose();
    geometry.dispose();material.dispose();texture.dispose();glints.dispose();ink.dispose();
    canvas.width=1;canvas.height=1;
  }
  return {group,ground,groundImage:canvas,obstacles,positions,bounds,dispose,
    update(time){ink.opacity=.21+.075*Math.sin(time*.78+map.tier)}};
}
