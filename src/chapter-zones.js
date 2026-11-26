import * as T from 'three';

const campAssets = ['camp-tent','camp-stall','camp-fence','camp-firepit'];
const chapelAssets = ['chapel-window','chapel-arch','chapel-altar','chapel-candles','chapel-pier','chapel-wall'];
const floorGeometry = new T.PlaneGeometry(64, 64);
const outsideGeometry = new T.PlaneGeometry(320, 320);
const tau = 2 * Math.PI;

function randomFrom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function buildZone(name, bounds, texture, tint, outsideColor) {
  const group = new T.Group();
  group.name = name;
  texture.magFilter = T.NearestFilter;
  texture.anisotropy = 4;
  const ground = new T.Mesh(floorGeometry, new T.MeshLambertMaterial({map:texture, color:tint}));
  ground.rotation.x = -Math.PI/2;
  ground.receiveShadow = true;
  group.add(ground);
  const far = new T.Mesh(outsideGeometry, new T.MeshLambertMaterial({color:outsideColor}));
  far.rotation.x = -Math.PI/2;
  far.position.y = -.045;
  group.add(far);
  return {group, ground, bounds, obstacles:[], positions:{trees:[], walls:[]}, groundImage:texture.image};
}

function placement(zone, models) {
  const entries = new Map();
  function place(key, x, z, yaw=0, scale=1, y=0) {
    if (!entries.has(key)) entries.set(key, []);
    entries.get(key).push([x,z,yaw,scale,y]);
  }
  function stop(x, z, r) { zone.obstacles.push({x,z,r}); }
  function bar(x,z,yaw,length,r) {
    for(let d=-length/2;d<=length/2+.001;d+=r*1.42) {
      stop(x+d*Math.cos(yaw),z-d*Math.sin(yaw),r);
    }
  }
  function plant(key, x, z, yaw, scale, radius) {
    place(key,x,z,yaw,scale);
    if(radius) stop(x,z,radius*scale);
    if(key==='tree') zone.positions.trees.push([x,z]);
  }
  function wall(key,x,z,yaw,length,r,scale=1) {
    place(key,x,z,yaw,scale);
    bar(x,z,yaw,length,r);
    zone.positions.walls.push([x,z,yaw]);
  }
  function commit() {
    const dummy = new T.Object3D();
    const matrix = new T.Matrix4();
    for (const [key, instances] of entries) {
      const source = models[key];
      source.updateMatrixWorld(true);
      source.traverse(mesh => {
        if(!mesh.isMesh) return;
        const batch = new T.InstancedMesh(mesh.geometry, mesh.material, instances.length);
        batch.name = key;
        batch.receiveShadow = true;
        batch.castShadow = !['grass','briar','reeds','chapel-candles'].includes(key);
        instances.forEach(([x,z,yaw,scale,y],i) => {
          dummy.position.set(x,y,z);
          dummy.rotation.set(0,yaw,0);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          batch.setMatrixAt(i,matrix.multiplyMatrices(dummy.matrix,mesh.matrixWorld));
        });
        batch.computeBoundingSphere();
        zone.group.add(batch);
      });
    }
  }
  return {place,stop,plant,wall,bar,commit};
}

function warmPool(group,x,z,size,opacity) {
  const tile=document.createElement('canvas');
  tile.width=tile.height=64;
  const ctx=tile.getContext('2d');
  const g=ctx.createRadialGradient(32,32,2,32,32,32);
  g.addColorStop(0,'#ffdf91e6'); g.addColorStop(.42,'#f6a04d89'); g.addColorStop(1,'#e8833200');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const texture = new T.CanvasTexture(tile);
  texture.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity});
  const pool=new T.Mesh(new T.PlaneGeometry(size,size),material);
  pool.rotation.x=-Math.PI/2;
  pool.position.set(x,.016,z);
  group.add(pool);
  return pool;
}

function fire(zone) {
  const geo = new T.LatheGeometry([new T.Vector2(.22,0),new T.Vector2(.255,.16),new T.Vector2(.175,.46),new T.Vector2(.076,.74),new T.Vector2(.009,1.02)],5);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const h=pos.getY(i);pos.setX(i,pos.getX(i)+h*h*.15);
  }
  geo.computeVertexNormals();
  const flames=new T.InstancedMesh(geo,new T.MeshBasicMaterial({color:0xffffff}),6);
  flames.frustumCulled=false;
  const random=randomFrom(363);
  const tongues=Array.from({length:6},(_,i)=>{
    const angle=i*tau/6;const radius=i===0?0:.24;
    const c=new T.Color(i===0?0xffec98:i%2?0xffa336:0xf16c2d);
    flames.setColorAt(i,c);
    return [Math.cos(angle)*radius,Math.sin(angle)*radius,.61+random()*.59,random()*tau];
  });
  const embers=new T.InstancedMesh(new T.IcosahedronGeometry(.025,0),new T.MeshBasicMaterial({color:0xffc568}),9);
  embers.frustumCulled=false;
  zone.group.add(flames,embers);
  const light=new T.PointLight(0xff9945,25,7,1.7);
  light.position.set(0,1.02,0);
  zone.group.add(light);
  const glow=warmPool(zone.group,0,0,5.4,.33);
  const dummy=new T.Object3D();
  return t=>{
    tongues.forEach(([x,z,s,phase],i)=>{
      dummy.position.set(x,.16,z);
      dummy.rotation.set(Math.sin(t*3.9+phase)*.10,phase+t*.36,Math.sin(t*4.3+phase)*.08);
      dummy.scale.set(s,s*(.96+Math.sin(t*5+phase)*.13),s);
      dummy.updateMatrix();flames.setMatrixAt(i,dummy.matrix);
    });
    for(let i=0;i<embers.count;i++) {
      const h=(t*(.35+i*.015)+i*.169)%1;
      dummy.position.set(Math.sin(i*6+h*3)*h*.40+h*.29,.38+h*1.52,Math.cos(i*3+h*2)*h*.45);
      dummy.scale.setScalar(Math.sin(h*Math.PI)*1.13);
      dummy.updateMatrix();embers.setMatrixAt(i,dummy.matrix);
    }
    flames.instanceMatrix.needsUpdate=embers.instanceMatrix.needsUpdate=true;
    light.intensity=21.5+Math.sin(t*6)*2+Math.sin(t*10.5)*1.4;
    glow.material.opacity=.31+Math.sin(6*t)*.024;
  };
}

function dressCamp(zone, models) {
  const p=placement(zone,models);const random=randomFrom(8825);
  p.place('camp-firepit',0,0);p.stop(0,0,.72);
  p.place('camp-stall',-4.25,.18,.56,1.05);
  p.bar(-4.25,.18,.56,2.56,.72);
  p.place('camp-tent',-3.66,-4.56,.48,1.14);p.stop(-3.66,-4.56,1.40);
  p.place('camp-tent',2.22,-6.48,-.60,.92);p.stop(2.22,-6.48,1.15);
  p.plant('cart',5.64,1.84,-.44,.97,.72);
  p.plant('waystone',4,-3,.69,1.06,.28);
  p.plant('rock',1.95,1.48,.19,.81,.27);
  for(const [x,z,yaw] of [[-6.75,.11,1.63],[-6.51,-3.06,1.47],[-5.40,-7.15,.27],[-2.30,-7.92,.18],[.40,-8.14,-.08],[5.19,-7.52,-.59],[6.88,-5.26,-1.09],[7.55,2.60,1.41],[-4.24,6.70,-.29]]) {
    p.wall('camp-fence',x,z,yaw,2.72,.19);
  }
  for(let i=0;i<38;i++) {
    const a=i*tau/38+random()*.11,r=13+random()*7;
    const x=Math.cos(a)*r;const z=Math.sin(a)*r;
    p.plant('tree',x,z,random()*tau,.95+random()*.69,.33);
    if(i%4===0)p.plant('rock',x-.8,z-.5,random()*tau,.9+random()*.6);
  }
  for(let i=0;i<550;i++) {
    const x=random()*42-21,z=random()*42-21,dist=(x/8.2)**2+((z+.45)/6.70)**2;
    if(dist<.86||Math.abs(x-z*.42+.5)<.75)continue;
    p.place(i%8===0?'briar':'grass',x,z,random()*tau,.52+random()*.94);
  }
  for(const [x,z] of [[-5.8,.8],[-2.9,-5.7],[3.75,-5.1],[5.38,2.66],[-6.2,4.13]])p.plant('briar',x,z,random()*tau,.81);
  p.commit();
  zone.update=fire(zone);zone.update(0);
}

function chapelShafts(group) {
  // Three narrow dust-lit streaks tie the freestanding lancet to its coloured reflection on the floor.
  const verts=[], cols=[];
  const c=new T.Color(0xabcbd1);
  for(const [x,w,z] of [[-1.82,.19,-8.06],[-1.24,.30,-8.03],[-.65,.13,-8.04]]) {
    const points=[[x,4.67,z],[x+w,4.67,z],[x+2.79+w,.07,z+5.73],[x+2.52,.07,z+5.78]];
    for(const i of [0,1,2,0,2,3]){verts.push(...points[i]);cols.push(c.r,c.g,c.b,i<2?.084:.012);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('color',new T.Float32BufferAttribute(cols,4));
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false}));
  group.add(mesh);
}

function dressChapel(zone,models) {
  const p=placement(zone,models);const random=randomFrom(5114);
  p.place('chapel-window',-1.14,-8.11,0,1.12);
  p.bar(-1.14,-8.11,0,3.86,.38);
  p.place('chapel-window',-7.58,-3.07,1.57,.89);
  p.bar(-7.58,-3.07,Math.PI/2,3.08,.36);
  for(const [x,z,turn,sz] of [[-5.27,-7.97,.05,.97],[3.30,-8.21,-.09,1.06],[-7.85,1.96,Math.PI/2,.89]]) {
    p.place('chapel-arch',x,z,turn,sz);
    for(const off of [-1.70,1.70])p.stop(x+off*sz*Math.cos(turn),z-off*sz*Math.sin(turn),.37*sz);
  }
  for(const [x,z,yaw] of [[-5.22,-8.22,0],[3.26,-8.5,0],[6.53,-8.50,0],[-7.92,-6.17,Math.PI/2],[-7.92,-.04,Math.PI/2],[-7.91,3.03,Math.PI/2],[-7.66,6.3,Math.PI/2],[7.85,-5.94,1.52],[7.88,-2.83,1.52]]) {
    p.wall('chapel-wall',x,z,yaw,3.24,.34);
  }
  p.place('chapel-altar',1,-5.82,0);
  p.bar(1,-5.82,0,2.85,.53);
  p.plant('waystone',-4,6,.73,.86,.28);
  for(const [x,z,yaw,scale] of [[4.83,-4,.33,.80],[-5.28,-4.88,.63,1.04],[-5.83,.84,.39,.72],[6.28,3.80,-.15,.63],[-6.46,6.48,.34,.55],[6.30,-7.01,.29,1.12]]) p.plant('chapel-pier',x,z,yaw,scale,.36);
  for(const [x,z,s] of [[-1.2,-5.87,1.16],[3.20,-5.72,1.04],[-5.8,-2.1,1.14],[-4.86,4.84,.95],[5.83,-3.14,.95],[6,-7.35,1.12]]) {
    p.place('chapel-candles',x,z,0,s);
    warmPool(zone.group,x,z,2.45*s,.15);
  }
  for(let i=0;i<63;i++) {
    const edge=i%2;
    const x=edge?(random()<.5?-1:1)*(6.5+random()*2.3):random()*16-8;
    const z=edge?random()*16-8:(random()<.56?-1:1)*(7.8+random()*2.0);
    if(Math.hypot(x+4,z-6)<1.05||Math.hypot(x,z-7)<1.46)continue;
    p.plant('rock',x,z,random()*tau,.18+random()*.48);
  }
  p.commit();chapelShafts(zone.group);
  const fill=new T.PointLight(0x86b9d5,17,10,1.8);fill.position.set(-1.2,3.7,-6.66);zone.group.add(fill);
  const votive=new T.PointLight(0xffae62,6.8,4.8,1.7);votive.position.set(2.02,1.84,-5.77);zone.group.add(votive);
  zone.update=t=>{votive.intensity=6.25+.54*Math.sin(5.8*t);};
}

export async function buildChapterZones({models,loadModel,loadTexture}) {
  const names=[...campAssets,...chapelAssets];
  const [added,campGround,chapelGround]=await Promise.all([
    Promise.all(names.map(name=>loadModel(name+'.glb'))),
    loadTexture('camp-ground.png'),loadTexture('chapel-ground.png')
  ]);
  const library={...models,...Object.fromEntries(names.map((key,i)=>[key,added[i]]))};
  // glTF emissiveFactor cannot vary per vertex. The separate glass primitive
  // already carries every pane's colour, so preserve it under the night lights.
  const litPaint=new T.MeshBasicMaterial({color:0xfffaf0,vertexColors:true,side:T.DoubleSide});
  for(const asset of added) asset.traverse(mesh=>{
    if(mesh.isMesh && mesh.material.name.startsWith('Translucent glass'))mesh.material=litPaint;
  });
  const camp=buildZone('camp',{minX:-7.6,maxX:7.7,minZ:-7.75,maxZ:7.8},campGround,0xc9c5ae,0x394032);
  const chapel=buildZone('chapel',{minX:-7.3,maxX:7.35,minZ:-7.63,maxZ:8.48},chapelGround,0xb9cbe0,0x29333c);
  dressCamp(camp,library);dressChapel(chapel,library);
  return {camp,chapel};
}
