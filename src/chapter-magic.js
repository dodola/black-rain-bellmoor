import * as T from 'three';

const TAU = Math.PI * 2;
const FROST_RANGE = 11;
const BOLT_RANGE = 18;
const WAVE_DELAY = 0.9;
const WAVE_START = 0.46;
const WAVE_SPEED = 4.8;
const HERO_RADIUS = 0.31;
const SHARD_COUNT = 80;
const flat = new T.Vector3();

function heading(dir, out) {
  out.set(dir.x, 0, dir.z);
  if (out.lengthSq() < 1e-8) out.set(0, 0, 1);
  return out.normalize();
}

// Every spindle is an unlit faceted silhouette with a colored core. Local +Z is
// its direction of travel. The physical projectile position is at the nose.
function makeDartGeometry(frost) {
  const positions = [], colors = [];
  function triangle(a, b, c, color) {
    const ink = new T.Color(color);
    for (const vertex of [a, b, c]) {
      positions.push(...vertex);
      colors.push(ink.r, ink.g, ink.b);
    }
  }
  function spindle(x,y,front,back,neck,radius,sides,palette) {
    const ring=[];
    for(let i=0;i<sides;i++) {
      const angle=i/sides*TAU+.22;
      ring.push([x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,neck]);
    }
    for(let i=0;i<sides;i++) {
      const next=ring[(i+1)%sides], tone=palette[i%palette.length];
      triangle([x,y,front],ring[i],next,tone);
      triangle([x,y,back],next,ring[i],palette[(i+1)%palette.length]);
    }
  }
  if (frost) {
    spindle(0,0,0,-.86,-.45,.135,5,[0xe0e6d9,0x96adb3,0x728793,0xc2e4eb,0xffffff]);
    spindle(-.14,-.035,-.27,-.72,-.50,.046,4,[0x96adb3,0xc3e7e5,0x728793]);
    spindle(.14,.04,-.31,-.66,-.48,.045,4,[0xf4f1d4,0xb6dee0,0x849195]);
  } else {
    spindle(0,0,0,-.64,-.23,.132,5,[0xffe19b,0xdd8b47,0xedc76f,0x9c4f44,0xfff0bf]);
    spindle(0,0,-.42,-.96,-.64,.078,4,[0x97643e,0xd78359,0xedc76f,0x71412e]);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geometry;
}

// Earliest contact along this simulated step, rather than distance to the
// missile at the end. At low framerates the same bolt still hits in order.
function diskContact(origin, dir, travel, center, radius) {
  const x=center.x-origin.x, z=center.z-origin.z;
  const along=x*dir.x+z*dir.z;
  const side=x*dir.z-z*dir.x;
  if(Math.abs(side)>radius) return Infinity;
  const half=Math.sqrt(Math.max(0,radius*radius-side*side));
  if(along+half<0 || along-half>travel) return Infinity;
  return Math.max(0,along-half);
}

const waveVertex=`
varying vec2 vLocal;
void main() {
  vLocal=uv*2.-1.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const waveFragment=`
varying vec2 vLocal;
uniform float extent;
uniform float radius;
uniform float warning;
uniform float opacity;
uniform float second;
float inBand(float dist,float width){ return 1.-smoothstep(width*.58,width,dist); }
void main() {
  vec2 p=vLocal*extent;
  float r=length(p);
  float a=atan(p.y,p.x);
  float glow;
  vec3 tint;
  if(warning>=0.) {
    float closing=mix(1.68,.47,warning);
    float rune=inBand(abs(r-closing),.065)*step(-.60,cos(a*8.));
    float inner=inBand(abs(r-.38),.062);
    float teeth=step(.96,cos(a*8.))*smoothstep(.66,.76,r)*(1.-smoothstep(1.48,1.63,r));
    glow=max(rune,max(inner*.70,teeth*.54))*smoothstep(0.,.14,warning+.035);
    tint=mix(vec3(.57,.30,.10),vec3(.96,.75,.39),max(rune,inner));
  } else {
    float edge=inBand(abs(r-radius),.099);
    float shoulder=inBand(abs(r-(radius-.14)),.16);
    float echo=inBand(abs(r-(radius-.34)),.085)*step(-.50,cos(a*12.+second*.8));
    glow=max(edge,max(shoulder*.42,echo*.58))*opacity;
    tint=mix(vec3(.20,.34,.38),vec3(.80,.96,.93),max(edge,echo*.74));
    tint=mix(tint,vec3(.93,.83,.60),second*.21*edge);
  }
  if(glow<.028) discard;
  gl_FragColor=vec4(tint,glow);
}`;

function makeWave(scene, geometry) {
  const uniforms={extent:{value:12},radius:{value:0},warning:{value:0},opacity:{value:1},second:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,vertexShader:waveVertex,fragmentShader:waveFragment,
    transparent:true,depthWrite:false,side:T.FrontSide,toneMapped:false
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Choir resonance';
  mesh.rotation.x=-Math.PI/2;
  mesh.renderOrder=2;
  mesh.visible=false;
  scene.add(mesh);
  return {mesh,uniforms,source:new T.Vector3(),active:false,age:0,delay:0,limit:0,damage:0,spent:false,prevPlayerDistance:0,tracked:false};
}

function makeWard(scene, reduced) {
  const group=new T.Group(), orbit=new T.Group();
  group.name='Lantern ward';
  const rimMat=new T.MeshBasicMaterial({color:0x9fc2c6,transparent:true,opacity:.72,side:T.DoubleSide,depthWrite:false});
  const coinMat=new T.MeshBasicMaterial({color:0xffdb8a,transparent:true,opacity:1,depthWrite:false});
  const rim=new T.Mesh(new T.RingGeometry(.695,.747,32),rimMat);
  rim.rotation.x=-Math.PI/2;rim.position.y=.15;
  const coinGeom=new T.OctahedronGeometry(1);
  for(let i=0;i<4;i++){
    const a=i*TAU/4;
    const stone=new T.Mesh(coinGeom,coinMat);
    stone.position.set(Math.sin(a)*.68,.73,Math.cos(a)*.68);
    stone.scale.set(.083,.19,.069);
    orbit.add(stone);
  }
  group.add(rim,orbit);
  group.visible=false;
  scene.add(group);
  return {group,orbit,rim,rimMat,coinMat,left:0,age:0,reduced};
}

export class ChapterMagic {
  constructor(scene,{reducedMotion=false}={}) {
    this.scene=scene;
    this.reduced=reducedMotion;
    this.shots=[];
    this.waves=[];
    this.disks=new T.PlaneGeometry(2,2);
    this.frostGeometry=makeDartGeometry(true);
    this.boltGeometry=makeDartGeometry(false);
    this.dartMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    this.guard=makeWard(scene,reducedMotion);
    this.sparks=Array.from({length:SHARD_COUNT},()=>({
      pos:new T.Vector3(),vel:new T.Vector3(),life:0,age:0,size:0,tint:0,
      yaw:0,lift:0,gravity:0
    }));
    this.shardIndex=0;
    this.shardMesh=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),SHARD_COUNT);
    this.shardMesh.name='Magic fragments';
    this.shardMesh.frustumCulled=false;
    this.shardMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.shardMesh.count=0;
    this.tint=new T.Color();
    this.shardMesh.setColorAt(0,this.tint);
    this.shardMesh.instanceColor.setUsage(T.DynamicDrawUsage);
    this.transform=new T.Object3D();
    scene.add(this.shardMesh);
  }

  spawnShot(origin,dir,frost,damage,boss) {
    let s=this.shots.find(s=>!s.active);
    if(!s) {
      const mesh=new T.Mesh(this.frostGeometry,this.dartMaterial);
      this.scene.add(mesh);
      s={mesh,source:new T.Vector3(),dir:new T.Vector3(),targets:new Set(),active:false};
      this.shots.push(s);
    }
    s.active=s.mesh.visible=true;
    s.mesh.name=frost?'Frost nail':'Votive bolt';
    s.mesh.geometry=frost?this.frostGeometry:this.boltGeometry;
    s.frost=frost;s.damage=damage;s.boss=boss;s.distance=0;s.age=0;
    s.speed=frost?13.7:boss?9.5:9;
    s.limit=frost?FROST_RANGE:BOLT_RANGE;
    s.targets.clear();
    heading(dir,s.dir);s.source.copy(origin);
    s.mesh.position.copy(origin);
    if(s.mesh.position.y<.2) s.mesh.position.y=.79;
    s.mesh.rotation.set(0,Math.atan2(s.dir.x,s.dir.z),0,'YXZ');
    s.mesh.scale.setScalar(boss?1.26:1);
  }

  frost(origin,dir,power=24) {
    this.spawnShot(origin,dir,true,power,false);
  }

  enemyBolt(origin,dir,{boss=false,damage=12}={}) {
    this.spawnShot(origin,dir,false,damage,boss);
  }

  choir(origin,{phase=1,damage=18}={}) {
    const count=phase>=2?2:1;
    for(let i=0;i<count;i++) {
      let w=this.waves.find(w=>!w.active);
      if(!w){w=makeWave(this.scene,this.disks);this.waves.push(w)}
      w.active=w.mesh.visible=true;
      w.source.copy(origin);
      w.age=0;w.delay=WAVE_DELAY+i*.72;w.limit=phase>=2?10.7:9.2;
      w.damage=damage;w.spent=false;w.tracked=false;
      w.mesh.position.set(origin.x,.064+i*.004,origin.z);
      w.mesh.scale.setScalar(w.limit+.31);
      w.uniforms.extent.value=w.limit+.31;
      w.uniforms.warning.value=0;w.uniforms.radius.value=WAVE_START;
      w.uniforms.opacity.value=1;w.uniforms.second.value=i;
      // Each of the two strikes gets its own lead-in without a second decal
      // covering the first during the initial anticipation.
      if(i)w.mesh.visible=false;
    }
  }

  ward(heroPos,life=4) {
    this.guard.left=Math.max(0,life);
    this.guard.age=0;
    this.guard.group.position.copy(heroPos);
    this.guard.group.visible=life>0;
    this.guard.rimMat.opacity=.72;this.guard.coinMat.opacity=1;
  }

  endWard(){
    this.guard.left=0;this.guard.group.visible=false;
  }

  fragments(origin,tints,count,radius,speed,life,gravity=5) {
    const n=this.reduced?Math.max(2,Math.ceil(count*.43)):count;
    for(let i=0;i<n;i++) {
      const p=this.sparks[this.shardIndex];
      this.shardIndex=(this.shardIndex+1)%SHARD_COUNT;
      const a=(i+.35*Math.random())*TAU/n;
      p.pos.set(origin.x+Math.sin(a)*radius,Math.max(.075,origin.y),origin.z+Math.cos(a)*radius);
      p.vel.set(Math.sin(a)*speed,(.5+Math.random()*.75)*speed,Math.cos(a)*speed);
      p.age=0;p.life=life*(.85+.3*Math.random());
      p.size=.07+Math.random()*.06;p.tint=tints[i%tints.length];
      p.yaw=a;p.lift=(i%3-1)*.7;p.gravity=gravity;
    }
  }

  burstShield(pos) {
    this.endWard();
    const center=flat.copy(pos);center.y+=.65;
    this.fragments(center,[0xffe19b,0xbdd0cb,0xfff0bf],14,.62,2.1,.42,5.8);
    this.paintShards(0);
  }

  resolveFrost(s,travel,foes,onEnemyHit) {
    const p=s.mesh.position;
    const hits=[];
    for(const enemy of foes){
      if(enemy.dead||s.targets.has(enemy)) continue;
      const contact=diskContact(p,s.dir,travel,enemy.obj.position,enemy.boss?.76:.46);
      if(Number.isFinite(contact))hits.push({enemy,contact});
    }
    hits.sort((a,b)=>a.contact-b.contact);
    for(const hit of hits) {
      if(!s.active||hit.enemy.dead)continue;
      s.targets.add(hit.enemy);
      const point=p.clone().addScaledVector(s.dir,hit.contact);
      this.fragments(point,[0xe0e6d9,0x96adb3,0xbdd0cb],4,.035,1.2,.23);
      const done=s.targets.size===2;
      if(done){s.active=s.mesh.visible=false}
      onEnemyHit(hit.enemy,{point,dir:s.dir.clone(),damage:s.damage,slow:hit.enemy.boss ? 1 : 2});
      if(done)break;
    }
  }

  moveShot(s,dt,{hero,foes,onPlayerHit,onEnemyHit}) {
    const p=s.mesh.position;
    s.age+=dt;
    const travel=Math.min(s.speed*dt,s.limit-s.distance);
    if(s.frost) this.resolveFrost(s,travel,foes,onEnemyHit);
    else {
      const contact=diskContact(p,s.dir,travel,hero.position,HERO_RADIUS+(s.boss?.15:.09));
      if(Number.isFinite(contact)){
        const point=p.clone().addScaledVector(s.dir,contact);
        s.active=s.mesh.visible=false;
        this.fragments(point,[0xffe19b,0xbb8a49,0xd78359],4,.025,1.2,.22);
        onPlayerHit({position:s.source.clone(),point,dir:s.dir.clone(),damage:s.damage,kind:'bolt'});
        return;
      }
    }
    if(!s.active)return;
    p.addScaledVector(s.dir,travel);s.distance+=travel;
    s.mesh.rotation.z=this.reduced?0:s.age*(s.frost?5:7);
    if(s.distance>=s.limit)s.active=s.mesh.visible=false;
  }

  moveWave(w,dt,{hero,onPlayerHit}) {
    const before=w.age;w.age+=dt;
    const elapsed=w.age-w.delay;
    const radius=WAVE_START+Math.max(0,elapsed)*WAVE_SPEED;
    const previousRadius=WAVE_START+Math.max(0,before-w.delay)*WAVE_SPEED;
    const playerRadius=Math.hypot(hero.position.x-w.source.x,hero.position.z-w.source.z);
    const oldDistance=w.tracked?w.prevPlayerDistance:playerRadius;
    w.tracked=true;w.prevPlayerDistance=playerRadius;
    if(elapsed<0) {
      const preview=1+elapsed/WAVE_DELAY;
      w.mesh.visible=preview>=0;
      w.uniforms.warning.value=Math.max(0,preview);
      return;
    }
    w.mesh.visible=true;
    w.uniforms.warning.value=-1;
    w.uniforms.radius.value=Math.min(radius,w.limit);
    w.uniforms.opacity.value=Math.max(0,Math.min(1,(w.limit+.22-radius)/.28));
    // The player can move into the annulus from either side. Compare signed
    // separation across this tick; spending the wave also consumes a roll dodge.
    const footprint=HERO_RADIUS+.08;
    const from=oldDistance-previousRadius;
    const to=playerRadius-Math.min(radius,w.limit);
    const initialCenter=before<w.delay&&playerRadius<=WAVE_START+footprint;
    if(!w.spent && (initialCenter || (Math.min(from,to)<=footprint && Math.max(from,to)>=-footprint))) {
      w.spent=true;
      const dir=heading(flat.subVectors(hero.position,w.source),new T.Vector3());
      const point=hero.position.clone();point.y+=.25;
      onPlayerHit({position:w.source.clone(),point,dir,damage:w.damage,kind:'choir'});
    }
    if(radius>w.limit+.22)w.active=w.mesh.visible=false;
  }

  paintShards(dt) {
    let active=0;
    for(const p of this.sparks) {
      if(p.age>=p.life)continue;
      p.age+=dt;if(p.age>=p.life)continue;
      p.pos.addScaledVector(p.vel,dt);p.vel.y-=p.gravity*dt;
      const s=p.size*Math.min(1,(1-p.age/p.life)*2.1);
      this.transform.position.copy(p.pos);
      this.transform.rotation.set(p.lift+p.age*4.4,p.yaw,0);
      this.transform.scale.set(s*.64,s,s*1.55);
      this.transform.updateMatrix();
      this.shardMesh.setMatrixAt(active,this.transform.matrix);
      this.shardMesh.setColorAt(active,this.tint.setHex(p.tint));
      active++;
    }
    this.shardMesh.count=active;
    this.shardMesh.visible=active>0;
    if(active)this.shardMesh.instanceMatrix.needsUpdate=this.shardMesh.instanceColor.needsUpdate=true;
  }

  update(dt,state) {
    if(dt<=0)return;
    for(const s of this.shots)if(s.active)this.moveShot(s,dt,state);
    for(const w of this.waves)if(w.active)this.moveWave(w,dt,state);
    const g=this.guard;
    if(g.left>0){
      g.age+=dt;g.left=Math.max(0,g.left-dt);
      g.group.position.copy(state.hero.position);
      g.group.rotation.y=state.hero.rotation.y;
      g.orbit.rotation.y=this.reduced?0:g.age*1.6;
      g.orbit.position.y=this.reduced?0:Math.sin(g.age*3.4)*.055;
      const fade=Math.min(1,g.left/.32);
      g.rimMat.opacity=.72*fade;g.coinMat.opacity=fade;
      g.group.visible=g.left>0;
    }
    this.paintShards(dt);
  }

  clear() {
    for(const s of this.shots){s.active=s.mesh.visible=false;s.targets.clear()}
    for(const w of this.waves)w.active=w.mesh.visible=false;
    for(const p of this.sparks)p.life=0;
    this.endWard();this.paintShards(0);
  }
}

