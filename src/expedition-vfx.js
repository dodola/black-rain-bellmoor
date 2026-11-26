import * as T from 'three';

const TAU=Math.PI*2;
const UP=new T.Vector3(0,1,0);
const FORWARD=new T.Vector3(0,0,1);
const tones={
  arrow:[0x81643f,0xc4c5a9,0xe2d5a6], bolt:[0x466975,0x94c6bd,0xdce3c6],
  nova:[0x965c31,0xe3ae61,0xffe9a9], lunge:[0x81735b,0xc9c6b4,0xf4dfaf],
  ward:[0x4e7373,0x99c9b2,0xffdfa0], drain:[0x602932,0xac5045,0xdc9463],
  chain:[0x526e87,0xa9c4d0,0xeff0ce]
};
const acts=[
  {body:0x839272, trim:0x6c7352, edge:0xb8a26e, light:0xd9bf84},
  {body:0xac7351, trim:0x653c32, edge:0xb98150, light:0xf2af58},
  {body:0xb9ab87, trim:0x675e51, edge:0xbdb49a, light:0xe8dcad},
  {body:0x83aab4, trim:0x526575, edge:0x9dbdc0, light:0xd6e6d5},
  {body:0x937587, trim:0x453443, edge:0x9d865b, light:0xead4a0}
];
const actNames=['黑苇水泽','灰烬炉场','燧石朝圣道','霜镜海岸','蚀钟墓城'];

function copyPoint(out,p){
  return out.set(p.x,p.y??0,p.z);
}

function geometryBuilder(){
  const positions=[],colors=[],matrix=new T.Matrix4(),rot=new T.Quaternion(),scale=new T.Vector3(),temp=new T.Vector3(),ink=new T.Color();
  function solid(geometry,pos,size,rotation,hex) {
    const src=geometry.attributes.position,index=geometry.index;
    matrix.compose(pos,rotation,scale.copy(size));ink.setHex(hex);
    const n=index?index.count:src.count;
    for(let i=0;i<n;i++) {
      temp.fromBufferAttribute(src,index?index.getX(i):i).applyMatrix4(matrix);
      positions.push(temp.x,temp.y,temp.z);colors.push(ink.r,ink.g,ink.b);
    }
    geometry.dispose();
  }
  function segment(a,b,r0,r1,hex,sides=5,open=false){
    const delta=new T.Vector3().subVectors(b,a),len=delta.length();if(len<.00001)return;
    rot.setFromUnitVectors(UP,delta.multiplyScalar(1/len));
    solid(new T.CylinderGeometry(r1,r0,len,sides,1,open),new T.Vector3().lerpVectors(a,b,.5),new T.Vector3(1,1,1),rot,hex);
  }
  function crystal(x,y,z,width,height,depth,lean,hex) {
    rot.setFromAxisAngle(FORWARD,lean);
    solid(new T.OctahedronGeometry(1),new T.Vector3(x,y,z),new T.Vector3(width,height,depth),rot,hex);
  }
  function finish(){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();geo.computeBoundingSphere();return geo;
  }
  return {segment,crystal,finish};
}
const point=(x,y,z)=>new T.Vector3(x,y,z);

function dart(kind) {
  const b=geometryBuilder(),[shadow,metal,glint]=tones[kind];
  if(kind==='arrow'){
    b.segment(point(0,0,-.95),point(0,0,-.20),.033,.043,0xbb925b,5);
    b.segment(point(0,0,-.28),point(0,0,0),.085,0,metal,4);
    for(const side of [-1,1]) {
      b.segment(point(0,0,-.71),point(side*.105,.025,-.95),.035,.045,glint,3);
    }
  }else{
    b.segment(point(0,0,-.44),point(0,0,0),.13,0,glint,5);
    b.segment(point(0,0,-.91),point(0,0,-.44),.012,.13,metal,5);
    for(const side of [-1,1])b.segment(point(side*.045,.01,-.31),point(side*.15,0,-.74),.047,0,shadow,4);
  }
  return b.finish();
}

function circlet(b,r,y,z,tint,sides=8) {
  for(let k=0;k<sides;k++){
    const a=TAU*k/sides,c=TAU*(k+1)/sides;
    b.segment(point(Math.sin(a)*r,y,Math.cos(a)*r*.84+z),point(Math.sin(c)*r,y,Math.cos(c)*r*.84+z),.018,.018,tint,4);
  }
}

// Sculpted at an adult helmet scale, attached to the animated Head node.
function regalia(act,rank){
  const t=acts[act-1],b=geometryBuilder(),tier=rank;
  const sides=tier===0?[1]:[-1,1];
  if(tier) circlet(b,.225,-.085,0,t.edge);
  for(const s of sides){
    const root=point(s*.17,-.095,-.025);
    if(act===1){
      const end=point(s*(.22+.035*tier),.21+.055*tier,-.09);
      b.segment(root,end,.036,.017,t.trim);
      b.segment(end,point(end.x+s*.012,end.y+.14,end.z-.012),.042,.015,t.edge,5);
      b.segment(point(s*.19,.018,-.035),point(s*.34,.14,-.11),.044,0,t.body,3);
    }else if(act===2){
      const end=point(s*.25,.12+.038*tier,-.07);
      b.segment(root,end,.119,.10,t.trim,6);
      b.segment(end,point(end.x,end.y+.066,end.z),.104,.092,t.edge,6,true);
      b.crystal(s*.246,.082,-.005,.039,.086,.031,0,t.light);
    }else if(act===3){
      b.crystal(s*.205,.025+.03*tier,-.025,.11,.16+.04*tier,.058,-s*.48,t.edge);
      b.segment(root,point(s*.27,.13,-.04),.037,.024,t.trim);
    }else if(act===4){
      b.crystal(s*.225,.069+.02*tier,-.015,.103,.235+.035*tier,.041,-s*.37,t.edge);
      b.crystal(s*.34,.025,-.12,.057,.17,.034,-s*.61,t.light);
    }else{
      const joint=point(s*.30,.085+.025*tier,-.065);
      b.segment(root,joint,.067,.042,t.edge,5);
      b.segment(joint,point(s*.25,.28+.027*tier,-.09),.047,0,t.light,5);
    }
  }
  if(tier===2){
    // Broken reliquary halo. Its open top and suspended stone distinguish a
    // guardian from the bilateral but lower silhouette of an elite.
    const y=.14,r=.39;
    for(let k=0;k<10;k++){
      const a=.67+k*.5,c=a+.47;
      b.segment(point(Math.sin(a)*r,y+Math.cos(a)*r,-.22),point(Math.sin(c)*r,y+Math.cos(c)*r,-.22),.025,.027,t.edge);
    }
    b.crystal(0,.51,-.22,.066,.13,.055,0,t.light);
  }
  return b.finish();
}

function dressGeometry(source,tint,rank) {
  const col=source.getAttribute('color');
  if(!col)return null;
  const rgb=new T.Color(tint);
  const normalize=1/(.25*rgb.r+.58*rgb.g+.17*rgb.b);
  rgb.multiplyScalar(normalize);
  const mix=.60+.035*rank,copy=source.clone(),dest=copy.getAttribute('color');
  for(let i=0;i<col.count;i++){
    const r=col.getX(i),g=col.getY(i),b=col.getZ(i),y=.25*r+.58*g+.17*b;
    // Preserve the baked value and edge highlights, recoloring midtones.
    const weight=mix*(1-.54*Math.min(1,y)),brightness=1.03+.045*rank;
    dest.setXYZ(i,Math.min(1,(r*(1-weight)+y*rgb.r*weight)*brightness),
      Math.min(1,(g*(1-weight)+y*rgb.g*weight)*brightness),
      Math.min(1,(b*(1-weight)+y*rgb.b*weight)*brightness));
  }
  dest.needsUpdate=true;return copy;
}

const beamVertex=`
uniform vec3 launch;
uniform vec3 target;
uniform float p;
uniform float mode;
uniform float salt;
varying vec2 coord;
float hash(float i){return fract(sin(i*83.12+salt)*7435.32);}
void main(){
  coord=uv;
  vec4 a=viewMatrix*vec4(launch,1.),b=viewMatrix*vec4(target,1.);
  float t=uv.x;
  vec2 delta=b.xy-a.xy,n=vec2(-delta.y,delta.x)/max(.0001,length(delta));
  float envelope=sin(t*3.14159);
  float steps=t*7.,noise=mix(hash(floor(steps)),hash(floor(steps)+1.),fract(steps))*2.-1.;
  float bend=mode<.5 ? noise*.37 : mode<1.5 ? sin(t*11.+p*4.)*.19 : sin(t*3.14159)*.065;
  float width=mode<.5?.079:mode<1.5?.19:.25*(1.-t)+.025;
  vec4 eye=mix(a,b,t);
  eye.xy+=n*(envelope*bend+(uv.y-.5)*2.*width);
  gl_Position=projectionMatrix*eye;
}`;
const beamFragment=`
varying vec2 coord;
uniform float p;
uniform float mode;
uniform vec3 dim;
uniform vec3 bright;
void main(){
  float crossLine=abs(coord.y-.5)*2.;
  float edge=1.-smoothstep(.55,1.,crossLine),alpha,hot;
  if(mode<.5){
    hot=1.-smoothstep(.16,.42,crossLine);
    alpha=edge*(1.-smoothstep(.15,1.,p));
  }else if(mode<1.5){
    float bead=pow(max(0.,cos((coord.x+p*1.4)*17.)),5.);
    float vein=1.-smoothstep(.09,.30,crossLine);
    float twist=1.-smoothstep(.08,.24,abs(coord.y-.5-.27*sin(coord.x*17.+p*7.))*2.);
    hot=clamp(.24*vein+.18*twist+.81*bead*(1.-crossLine),0.,1.);
    alpha=edge*(.59*vein+.33*twist+.71*bead*(1.-smoothstep(.2,.75,crossLine)))*min(1.,(1.-p)*4.);
  }else{
    hot=1.-smoothstep(.03,.32,crossLine);
    alpha=edge*min(1.,(1.-p)*1.9)*smoothstep(0.,.065,coord.x);
  }
  if(alpha<.035)discard;
  gl_FragColor=vec4(mix(dim,bright,hot),alpha);
}`;
const planeVertex=`
varying vec2 coord;
void main(){coord=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const ringFragment=`
varying vec2 coord;
uniform float p;
uniform float ward;
uniform vec3 dim;
uniform vec3 bright;
void main() {
  float r=length(coord),a=atan(coord.y,coord.x);
  float front=ward>.5?.71+.17*sin(p*3.14159):mix(.12,.97,1.-pow(1.-p,1.8));
  float rim=1.-smoothstep(.016,.046,abs(r-front));
  float inner=1.-smoothstep(.015,.04,abs(r-(front-.11)));
  float notch=smoothstep(-.25,.05,cos(a*(ward>.5?4.:8.)));
  float line=ward>.5?1.-smoothstep(.022,.052,abs(abs(coord.x)+abs(coord.y)-front)):
    inner*step(.53,cos(a*13.));
  float fill=ward>.5?0.:smoothstep(.04,.16,front-r)*(1.-smoothstep(.16,.39,front-r))*.11;
  float alpha=max(max(rim*(.53+.42*notch),line*.56),fill)*(1.-smoothstep(.49,1.,p));
  if(alpha<.023)discard;
  gl_FragColor=vec4(mix(dim,bright,rim),alpha);
}`;

function sheet(vertex,fragment,uniforms){
  return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,
    side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,forceSinglePass:true});
}
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
function actNumber(act) {
  const value=typeof act==='object'&&act!==null?(act.index??act.id):act;
  const n=Number(value)||actNames.indexOf(value)+1||Number(String(value).match(/[1-5]/)?.[0])||1;
  return clamp(Math.trunc(n),1,5);
}

export class ExpeditionVFX {
  constructor(scene){
    this.scene=scene;
    this.events=[];this.dressed=new Map();this.geometryCache=new Map();this.crowns=new Map();
    this.counter=0;
    this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
    this.dartShape={arrow:dart('arrow'),bolt:dart('bolt')};
    this.dartMat=new T.MeshBasicMaterial({vertexColors:true});
    this.crownMat=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
    this.beamShape=new T.PlaneGeometry(1,1,28,1);this.areaShape=new T.PlaneGeometry(1,1);
    this.temp=new T.Vector3();this.unit=new T.Vector3();this.box=new T.Box3();
    this.drop=Array.from({length:112},()=>({pos:new T.Vector3(),vel:new T.Vector3(),age:0,life:0,scale:0,color:0,turn:0}));
    this.particleHead=0;this.stamp=new T.Object3D();this.ink=new T.Color();
    this.chips=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),this.drop.length);
    this.chips.name='Expedition impact fragments';this.chips.frustumCulled=false;
    this.chips.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.chips.setColorAt(0,this.ink);this.chips.instanceColor.setUsage(T.DynamicDrawUsage);
    this.chips.count=0;this.chips.visible=false;scene.add(this.chips);
  }

  event(type){
    let e=this.events.find(row=>row.type===type&&!row.active);
    if(!e){
      let mesh;
      if(type==='dart')mesh=new T.Mesh(this.dartShape.arrow,this.dartMat);
      else if(type==='beam'){
        const u={launch:{value:new T.Vector3()},target:{value:new T.Vector3()},p:{value:0},mode:{value:0},salt:{value:0},dim:{value:new T.Color()},bright:{value:new T.Color()}};
        mesh=new T.Mesh(this.beamShape,sheet(beamVertex,beamFragment,u));mesh.frustumCulled=false;
      }else{
        const u={p:{value:0},ward:{value:0},dim:{value:new T.Color()},bright:{value:new T.Color()}};
        mesh=new T.Mesh(this.areaShape,sheet(planeVertex,ringFragment,u));mesh.rotation.x=-Math.PI/2;
      }
      this.scene.add(mesh);e={type,mesh,from:new T.Vector3(),to:new T.Vector3(),elapsed:0,duration:0,active:false};
      this.events.push(e);
    }
    e.active=e.mesh.visible=true;e.elapsed=0;return e;
  }

  cast(kind,from,to=from,{duration,radius}={}){
    if(!Object.hasOwn(tones,kind))return;
    const colors=tones[kind],isDart=kind==='arrow'||kind==='bolt',isArea=kind==='ward'||kind==='nova';
    const e=this.event(isDart?'dart':isArea?'area':'beam');e.kind=kind;
    copyPoint(e.from,from);copyPoint(e.to,to);e.mesh.name='Expedition '+kind;
    if(isDart){
      // When data only provides a ground coordinate, draw at chest height.
      if(from.y===undefined)e.from.y=.98;if(to.y===undefined)e.to.y=.82;
      e.mesh.geometry=this.dartShape[kind];e.duration=Math.max(.016,duration??e.from.distanceTo(e.to)/(kind==='arrow'?17:12));
      e.mesh.position.copy(e.from);this.unit.subVectors(e.to,e.from).normalize();
      if(this.unit.lengthSq()>.001)e.mesh.quaternion.setFromUnitVectors(FORWARD,this.unit);
    }else if(isArea){
      e.duration=Math.max(.016,duration??(kind==='ward'?.75:.56));
      const u=e.mesh.material.uniforms;u.p.value=0;u.ward.value=kind==='ward'?1:0;
      u.dim.value.setHex(colors[0]);u.bright.value.setHex(colors[2]);
      e.mesh.position.set(e.from.x,.089,e.from.z);e.mesh.scale.setScalar(2*(radius??(kind==='ward'?1.03:3.35)));
      e.mesh.renderOrder=3;
    }else{
      const u=e.mesh.material.uniforms;
      if(from.y===undefined)e.from.y=1.03;if(to.y===undefined)e.to.y=.98;
      u.launch.value.copy(e.from);u.target.value.copy(e.to);u.p.value=0;
      u.mode.value=kind==='chain'?0:kind==='drain'?1:2;u.salt.value=(++this.counter%137)*.618;
      u.dim.value.setHex(colors[0]);u.bright.value.setHex(colors[2]);
      e.duration=Math.max(.016,duration??(kind==='chain'?.235:kind==='drain'?.52:.21));e.mesh.renderOrder=3;
    }
    return e;
  }

  impact(kind,at){
    const color=tones[kind]||tones.bolt;
    const n=this.reduced?3:kind==='nova'?12:kind==='arrow'?5:8;
    for(let i=0;i<n;i++){
      const p=this.drop[this.particleHead];this.particleHead=(this.particleHead+1)%this.drop.length;
      copyPoint(p.pos,at);if(at.y===undefined)p.pos.y=.88;
      const a=TAU*(i+Math.random()*.6)/n,speed=(.63+Math.random())*(kind==='nova'?2.6:1.75);
      p.vel.set(Math.sin(a)*speed,1.1+Math.random()*1.55,Math.cos(a)*speed);
      p.age=0;p.life=(.17+.17*Math.random())*(this.reduced?.74:1);
      p.turn=a;p.scale=(i===0?.13:.065)+Math.random()*.04;p.color=color[i%3];
    }
    this.paintChips(0);
  }

  paintChips(dt){
    let count=0;
    for(const p of this.drop){
      if(p.age>=p.life)continue;p.age+=dt;if(p.age>=p.life)continue;
      p.pos.addScaledVector(p.vel,dt);p.vel.y-=7.6*dt;
      const size=p.scale*Math.min(1,3*(1-p.age/p.life));
      this.stamp.position.copy(p.pos);this.stamp.position.y=Math.max(.06,this.stamp.position.y);
      this.stamp.scale.set(size*.76,size,size*1.4);this.stamp.rotation.set(p.age*3.3,p.turn,.3);
      this.stamp.updateMatrix();this.chips.setMatrixAt(count,this.stamp.matrix);
      this.chips.setColorAt(count,this.ink.setHex(p.color));count++;
    }
    this.chips.count=count;this.chips.visible=count>0;
    if(count)this.chips.instanceMatrix.needsUpdate=this.chips.instanceColor.needsUpdate=true;
  }

  update(dt){
    if(dt<=0)return;
    for(const e of this.events){
      if(!e.active)continue;
      e.elapsed+=dt;const t=Math.min(1,e.elapsed/e.duration);
      if(e.type==='dart'){
        e.mesh.position.lerpVectors(e.from,e.to,t);
        if(e.kind==='arrow'){
          const arc=Math.min(.26,e.duration*.43);
          e.mesh.position.y+=Math.sin(t*Math.PI)*arc;
          this.unit.subVectors(e.to,e.from);this.unit.y+=Math.cos(Math.PI*t)*Math.PI*arc;
          if(this.unit.lengthSq()>.001)e.mesh.quaternion.setFromUnitVectors(FORWARD,this.unit.normalize());
        }
      }else e.mesh.material.uniforms.p.value=t;
      if(t===1){e.active=e.mesh.visible=false}
    }
    this.paintChips(dt);
  }

  dressEnemy(obj,act,elite=false){
    const chapter=actNumber(act);
    const rank=elite==='boss'||elite==='guardian'||elite===2?2:
      elite===true||elite==='elite'||elite===1?1:0;
    const key=chapter+'/'+rank;
    const previous=this.dressed.get(obj);
    if(previous?.key===key)return previous.release;
    if(previous)previous.release();
    const swaps=[];
    obj.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.geometry?.getAttribute('color'))return;
      const original=mesh.geometry;
      let variants=this.geometryCache.get(original);
      if(!variants){variants=new Map();this.geometryCache.set(original,variants)}
      let cached=variants.get(key);
      if(!cached){cached={geometry:dressGeometry(original,acts[chapter-1].body,rank),users:0};variants.set(key,cached)}
      cached.users++;mesh.geometry=cached.geometry;swaps.push({mesh,original,cached});
    });
    if(!this.crowns.has(key))this.crowns.set(key,regalia(chapter,rank));
    const badge=new T.Mesh(this.crowns.get(key),this.crownMat);
    badge.name='Expedition regalia';badge.castShadow=rank>0;
    const head=obj.getObjectByName('Head')||obj;
    obj.updateWorldMatrix(true,true);this.box.setFromObject(head,true);
    head.getWorldPosition(this.temp);
    if(!this.box.isEmpty())this.temp.y=this.box.max.y;
    head.worldToLocal(this.temp);badge.position.copy(this.temp);
    // Model actors range from a small servant to a three-metre Warden.
    this.box.setFromObject(obj,true);obj.getWorldScale(this.temp);
    const localHeight=(this.box.max.y-this.box.min.y)/Math.max(.001,this.temp.y);
    badge.scale.setScalar(clamp((Number.isFinite(localHeight)?localHeight:1.8)/1.82,.72,1.75));
    head.add(badge);
    const release=()=>{
      if(this.dressed.get(obj)?.release!==release)return;
      this.dressed.delete(obj);obj.removeEventListener('removed',release);badge.removeFromParent();
      for(const {mesh,original,cached} of swaps){
        if(mesh.geometry===cached.geometry)mesh.geometry=original;
        if(--cached.users===0){
          cached.geometry.dispose();
          const variants=this.geometryCache.get(original);variants.delete(key);
          if(!variants.size)this.geometryCache.delete(original);
        }
      }
    };
    this.dressed.set(obj,{key,release});obj.addEventListener('removed',release);
    return release;
  }

  reset(){
    for(const e of this.events)e.active=e.mesh.visible=false;
    for(const p of this.drop)p.life=0;
    this.paintChips(0);
    for(const row of this.dressed.values())row.release();
  }

  dispose(){
    this.reset();
    for(const e of this.events){e.mesh.removeFromParent();if(e.type!=='dart')e.mesh.material.dispose()}
    this.events.length=0;this.chips.removeFromParent();this.chips.geometry.dispose();this.chips.material.dispose();this.chips.dispose();
    this.beamShape.dispose();this.areaShape.dispose();this.dartShape.arrow.dispose();this.dartShape.bolt.dispose();this.dartMat.dispose();this.crownMat.dispose();
    for(const g of this.crowns.values())g.dispose();this.crowns.clear();
  }
}

