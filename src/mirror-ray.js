import * as T from 'three';

const REACH = 13;
const HALF_WIDTH = .6;
const AFTERGLOW = .35;
const EPS = 1e-6;

const vertex = `
varying vec2 coord;
void main() {
  coord = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
}`;

// A horizontal plane with the UV origin on the near edge and +Z downrange.
// Its far edge stops at exactly the same cover intersection as combat does.
function stripGeometry() {
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,-.5,0,1,.5,0,1,.5,0,0],3));
  g.setAttribute('uv',new T.Float32BufferAttribute([0,0,0,1,1,1,1,0],2));
  g.setIndex([0,1,2,0,2,3]);
  return g;
}

const segment = `
float lineDist(vec2 p,vec2 a,vec2 b) {
  vec2 d=b-a;
  return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
}
float line(vec2 p,vec2 a,vec2 b,float thickness) {
  return 1.-smoothstep(thickness*.65,thickness,lineDist(p,a,b));
}
`;

const beamFragment = `
varying vec2 coord;
uniform float extent;
uniform float progress;
uniform float tail;
uniform float calm;
${segment}
// A reflected stone figure: crowned head, broad shoulders and a split hem.
// Bilateral geometry and missing scan lines make this read as an image on water.
float effigy(vec2 p) {
  p.x=abs(p.x);
  float face=line(p,vec2(.07,.53),vec2(.115,.72),.035);
  float crown=max(line(p,vec2(.115,.72),vec2(.14,.88),.033),
                  line(p,vec2(.14,.88),vec2(.04,.79),.032));
  float mantle=max(line(p,vec2(.07,.53),vec2(.33,.36),.042),
                   line(p,vec2(.33,.36),vec2(.39,.04),.038));
  float dress=max(line(p,vec2(.22,.31),vec2(.36,-.61),.045),
                  line(p,vec2(.36,-.61),vec2(.13,-.48),.04));
  float folds=line(p,vec2(.07,-.03),vec2(.13,-.53),.032);
  float waist=1.-smoothstep(.025,.067,abs(p.y-.015)+max(0.,p.x-.19));
  return max(max(face,crown),max(max(mantle,dress),max(folds,waist)));
}
void main() {
  float x=(coord.x-.5)*1.2;
  float z=coord.y*extent;
  float absX=abs(x);
  float rail=1.-smoothstep(.024,.065,abs(absX-.54));
  float end=1.-smoothstep(.045,.13,extent-z);
  vec3 color; float alpha;
  if(tail<0.) {
    float t=clamp(progress,0.,1.);
    float reveal=smoothstep(.09,.52,t);
    float gate=1.-smoothstep(extent*reveal,extent*reveal+.25,z);
    float runner=mix(.18,.75,smoothstep(.02,.82,t));
    runner=mix(runner,.51,calm);
    vec2 g=vec2(x,z-extent*runner);
    float sprite=effigy(g);
    float gaps=mix(.52,1.,smoothstep(-.8,-.05,sin(g.y*25.+t*2.)));
    float ghost=sprite*gaps;
    float reeds=step(.65,cos(z*4.2))*rail;
    float fill=(1.-smoothstep(.27,.58,absX))*.08;
    alpha=max(fill*reveal, max(reeds*.22*reveal,rail*gate*.59));
    alpha=max(alpha,end*mix(.34,.94,t)*smoothstep(.08,.32,t));
    alpha=max(alpha,ghost*.91);
    color=mix(vec3(.09,.22,.25),vec3(.55,.77,.79),max(rail,sprite));
    color=mix(color,vec3(.92,.84,.57),end*.85);
  } else {
    float hot=1.-smoothstep(.07,.23,tail);
    float fade=1.-smoothstep(.12,.35,tail);
    float spine=1.-smoothstep(.035,.12,absX);
    float shoulder=1.-smoothstep(.19,.59,absX);
    float broken=step(-.25,cos(z*4.4));
    color=mix(vec3(.20,.48,.52),vec3(.86,.98,.94),max(spine*hot,end*.79));
    alpha=max(spine*hot*.94,shoulder*(.17+.30*hot));
    alpha=max(alpha,rail*(.38+.30*broken));
    alpha=max(alpha,end*.89)*fade;
  }
  if(alpha<.018) discard;
  gl_FragColor=vec4(color,alpha);
}`;

const runeFragment = `
varying vec2 coord;
uniform float life;
uniform float wave;
uniform float bronze;
void main() {
  vec2 p=(coord-.5)*2.;
  float r=length(p);
  float a=atan(p.y,p.x);
  float ring=1.-smoothstep(.025,.061,abs(r-(.57+.23*wave)));
  float notch=step(-.68,cos(4.*a));
  float rhombus=1.-smoothstep(.023,.058,abs(abs(p.x)+abs(p.y)-.48));
  float ticks=step(.974,cos(8.*a))*(1.-smoothstep(.68,.88,r))*smoothstep(.48,.62,r);
  float mask=max(ring*notch,max(rhombus*.51,ticks*.81));
  if(mask*life<.018)discard;
  vec3 color=mix(vec3(.48,.76,.78),vec3(.81,.63,.33),bronze);
  gl_FragColor=vec4(color,mask*life);
}`;

// A faint helmet and half-cape mark the exact return point above its seal.
const shadeFragment = `
varying vec2 coord;
uniform float life;
${segment}
void main() {
  vec2 p=coord;
  float helm=max(line(p,vec2(.20,.73),vec2(.77,.73),.032),
      max(line(p,vec2(.29,.75),vec2(.37,.88),.029),
          max(line(p,vec2(.37,.88),vec2(.62,.89),.026),
              line(p,vec2(.62,.89),vec2(.70,.75),.029))));
  float back=max(line(p,vec2(.39,.68),vec2(.20,.58),.036),
                 line(p,vec2(.20,.58),vec2(.16,.16),.028));
  float hem=max(line(p,vec2(.16,.16),vec2(.30,.23),.029),
                line(p,vec2(.30,.23),vec2(.39,.16),.028));
  float edge=max(line(p,vec2(.39,.16),vec2(.53,.59),.03),
                 line(p,vec2(.55,.64),vec2(.69,.58),.025));
  float mask=max(max(helm,back),max(hem,edge));
  if(mask*life<.018)discard;
  gl_FragColor=vec4(vec3(.48,.68,.67),mask*life);
}`;

const seamFragment = `
varying vec2 coord;
uniform float life;
void main() {
  float across=abs(coord.x-.5)*2.;
  float tip=sin(coord.y*3.14159);
  float dashed=smoothstep(.05,.53,cos(coord.y*31.4159));
  float mask=(1.-smoothstep(.09,.54,across))*tip*(.27+.53*dashed)*life;
  if(mask<.018) discard;
  gl_FragColor=vec4(vec3(.58,.84,.86),mask);
}`;

function material(fragmentShader, uniforms) {
  return new T.ShaderMaterial({vertexShader:vertex,fragmentShader,uniforms,
    transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
}

function entryDistance(origin, dx, dz, obstacle) {
  if(!(obstacle.r>0))return Infinity;
  const x=obstacle.x-origin.x,z=obstacle.z-origin.z;
  const along=x*dx+z*dz;
  const cross=x*dz-z*dx;
  const squared=obstacle.r*obstacle.r-cross*cross;
  if(squared<0)return Infinity;
  const chord=Math.sqrt(squared);
  return along+chord<0 ? Infinity : Math.max(0,along-chord);
}

export class MirrorRays {
  constructor(scene, {reducedMotion=false}={}) {
    this.scene=scene;
    this.reduced=reducedMotion;
    this.strip=stripGeometry();
    this.face=new T.PlaneGeometry(1,1);
    this.rays=[];
    this.blinks=[];
    this.anchor=this.makeRune('Return seal',1.95,1);
    const shadeMat=material(shadeFragment,{life:{value:.51}});
    this.anchorShade=new T.Mesh(this.face,shadeMat);
    this.anchorShade.name='Return afterimage';
    this.anchorShade.rotation.y=Math.PI/4;
    this.anchorShade.scale.set(.95,1.42,1);
    this.anchorShade.visible=false;
    this.anchorShade.renderOrder=3;
    scene.add(this.anchorShade);
    this.anchorLeft=0;
  }

  makeRune(name,size,bronze) {
    const mat=material(runeFragment,{life:{value:1},wave:{value:0},bronze:{value:bronze}});
    const mesh=new T.Mesh(this.face,mat);
    mesh.name=name;mesh.rotation.x=-Math.PI/2;
    mesh.scale.set(size,size,1);mesh.visible=false;mesh.renderOrder=2;
    this.scene.add(mesh);
    return mesh;
  }

  cast(origin, aim, {duration=.82, damage=18, cover=[]}={}) {
    let ray=this.rays.find(r=>!r.active);
    if(!ray) {
      const mat=material(beamFragment,{extent:{value:REACH},progress:{value:0},tail:{value:-1},calm:{value:this.reduced?1:0}});
      const mesh=new T.Mesh(this.strip,mat);
      mesh.name='Mirror ray';
      mesh.renderOrder=2;
      this.scene.add(mesh);
      ray={mesh,uniforms:mat.uniforms,origin:new T.Vector3(),dx:0,dz:1,active:false};
      this.rays.push(ray);
    }
    const x=aim.x-origin.x,z=aim.z-origin.z;
    const mag=Math.hypot(x,z);
    ray.dx=mag>EPS?x/mag:0;ray.dz=mag>EPS?z/mag:1;
    ray.length=REACH;
    for(const obstacle of cover)ray.length=Math.min(ray.length,entryDistance(origin,ray.dx,ray.dz,obstacle));
    ray.blocked=ray.length<REACH-EPS;
    ray.origin.copy(origin);
    ray.duration=Math.max(0,duration);ray.elapsed=0;
    ray.damage=damage;ray.active=true;ray.resolved=false;
    const mesh=ray.mesh;
    mesh.visible=ray.length>EPS;
    mesh.position.set(origin.x,.093,origin.z);mesh.rotation.y=Math.atan2(ray.dx,ray.dz);
    mesh.scale.set(HALF_WIDTH*2,1,ray.length);
    ray.uniforms.extent.value=ray.length;ray.uniforms.progress.value=0;ray.uniforms.tail.value=-1;
  }

  mark(anchor,life=4) {
    this.anchorLeft=Math.max(0,life);
    this.anchor.position.set(anchor.x,.088,anchor.z);
    this.anchorShade.position.set(anchor.x,.70,anchor.z);
    this.anchor.visible=this.anchorShade.visible=this.anchorLeft>0;
    this.anchor.material.uniforms.life.value=.79;
    this.anchorShade.material.uniforms.life.value=.52;
  }

  unmark() {
    this.anchorLeft=0;
    this.anchor.visible=this.anchorShade.visible=false;
  }

  blink(from,to) {
    let echo=this.blinks.find(b=>!b.active);
    if(!echo){
      const seam=new T.Mesh(this.strip,material(seamFragment,{life:{value:1}}));
      seam.name='Return seam';seam.renderOrder=2;this.scene.add(seam);
      echo={seam,leave:this.makeRune('Departing seal',1.9,0),arrive:this.makeRune('Arrival seal',2.1,.58),active:false};
      this.blinks.push(echo);
    }
    echo.age=0;echo.active=true;
    const dx=to.x-from.x,dz=to.z-from.z,len=Math.hypot(dx,dz);
    echo.leave.position.set(from.x,.096,from.z);echo.arrive.position.set(to.x,.102,to.z);
    echo.leave.visible=len>.4;echo.arrive.visible=true;echo.seam.visible=len>.4&&!this.reduced;
    echo.seam.position.set(from.x,.101,from.z);echo.seam.scale.set(.37,1,len);
    echo.seam.rotation.y=Math.atan2(dx,dz);
    echo.leave.material.uniforms.life.value=.83;echo.arrive.material.uniforms.life.value=.97;
    echo.leave.material.uniforms.wave.value=.84;echo.arrive.material.uniforms.wave.value=0;
    echo.seam.material.uniforms.life.value=.82;
  }

  advanceRay(ray,dt,hero,onPlayerHit,onResolve) {
    ray.elapsed+=dt;
    const tail=ray.elapsed-ray.duration;
    ray.uniforms.progress.value=Math.min(1,ray.elapsed/Math.max(EPS,ray.duration));
    ray.uniforms.tail.value=tail;
    if(!ray.resolved && tail>=0) {
      ray.resolved=true;
      const x=hero.position.x-ray.origin.x,z=hero.position.z-ray.origin.z;
      const along=x*ray.dx+z*ray.dz;
      const sideways=Math.abs(x*ray.dz-z*ray.dx);
      const inBand=along>=-EPS && along<=REACH+EPS && sideways<=HALF_WIDTH+EPS;
      const hit=ray.length>EPS && inBand && along<=ray.length+EPS;
      const sheltered=inBand && !hit && ray.blocked;
      const result={hit,blocked:ray.blocked,sheltered,length:ray.length};
      if(hit)onPlayerHit?.({position:ray.origin.clone(),damage:ray.damage,kind:'mirror'});
      onResolve?.(result);
    }
    if(tail>=AFTERGLOW){ray.active=false;ray.mesh.visible=false}
  }

  update(dt,{hero,onPlayerHit,onResolve}) {
    if(dt<=0)return;
    for(const ray of this.rays)if(ray.active)this.advanceRay(ray,dt,hero,onPlayerHit,onResolve);
    if(this.anchorLeft>0){
      this.anchorLeft=Math.max(0,this.anchorLeft-dt);
      const opacity=Math.min(1,this.anchorLeft/.24);
      this.anchor.material.uniforms.life.value=.79*opacity;
      this.anchorShade.material.uniforms.life.value=.52*opacity;
      if(this.anchorLeft===0)this.unmark();
    }
    for(const echo of this.blinks){
      if(!echo.active)continue;
      echo.age+=dt;const f=Math.min(1,echo.age/.36);
      echo.leave.material.uniforms.wave.value=this.reduced?.58:.84*(1-f);
      echo.arrive.material.uniforms.wave.value=this.reduced?.35:f;
      echo.leave.material.uniforms.life.value=Math.max(0,.83*(1-f*1.8));
      echo.arrive.material.uniforms.life.value=.97*(1-f);
      echo.seam.material.uniforms.life.value=Math.max(0,.82*(1-f*2));
      if(f>=1){echo.active=echo.leave.visible=echo.arrive.visible=echo.seam.visible=false}
    }
  }

  clear(){
    for(const ray of this.rays)ray.active=ray.mesh.visible=false;
    for(const echo of this.blinks)echo.active=echo.leave.visible=echo.arrive.visible=echo.seam.visible=false;
    this.unmark();
  }
}

