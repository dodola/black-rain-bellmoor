import * as T from 'three';

// Rain and the ring it produces share a seed and cycle. Each weather layer
// draws its own instanced quad batch and never occupies the scene depth buffer.
const RAIN_BUDGET=700;
const FOG_BUDGET=58;
const vertexPrelude=`
attribute vec4 seed;
attribute float rank;
uniform float clock;
uniform vec2 focusXZ;
uniform float extent;
uniform float wind;
uniform float rain;
uniform float mist;
uniform float density;
uniform float calm;
varying vec2 local;
varying vec2 relativeView;
varying float strength;
varying float phase;
varying float variety;
vec2 wrapAboutFocus(vec2 positionXZ) {
  return focusXZ+mod(positionXZ-focusXZ+extent*.5, extent)-extent*.5;
}
void placeWorld(vec3 worldPoint) {
  vec4 eye=viewMatrix*vec4(worldPoint,1.);
  vec2 hero=(viewMatrix*vec4(focusXZ.x,.88,focusXZ.y,1.)).xy;
  relativeView=eye.xy-hero;
  gl_Position=projectionMatrix*eye;
}
`;

const rainfall=`
float hashUnit(float x){return fract(sin(x)*4375.132);}
void rainCycle(out vec2 impact,out float progress) {
  // Randomized timing and slight offsets give each fall a new patch of earth.
  // The world-space anchors remain planted while the camera walks past.
  float cycle=clock*mix(0.94,1.33,seed.z)+seed.w*13.;
  float turn=mod(floor(cycle),4096.);
  progress=fract(cycle);
  vec2 jitter=vec2(hashUnit(turn*2.7+seed.z*71.),hashUnit(turn*3.1+seed.w*97.))-.5;
  impact=wrapAboutFocus((seed.xy-.5)*extent+jitter*2.8);
}
`;

const dropsVertex=vertexPrelude+rainfall+`
void main() {
  vec2 impact;float p;rainCycle(impact,p);
  float fall=clamp(p/.55,0.,1.);
  float height=(1.-fall)*(4.9+seed.z*2.);
  // Positive and negative wind lean to opposite sides of the isometric view.
  vec2 shear=vec2(.61,-.39)*(wind*.71+.065);
  float length=mix(.27,.71,rain)*mix(.80,1.22,seed.w)*mix(1.,.78,calm);
  float y=height+uv.y*min(length,fall*8.);
  vec3 cameraRight=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec2 xz=impact-shear*y;
  vec3 location=vec3(xz.x,y+.07,xz.y)+cameraRight*((uv.x-.5)*mix(.056,.088,rain));
  local=uv;phase=fall;variety=seed.z;
  strength=smoothstep(0.,.045,p)*(1.-smoothstep(.515,.55,p));
  strength*=smoothstep(0.,.028,density-rank)*mix(.17,.43,rain)*mix(.78,1.,seed.w);
  placeWorld(location);
}
`;
const ringVertex=vertexPrelude+rainfall+`
void main() {
  vec2 hit;float p;rainCycle(hit,p);
  float age=clamp((p-.55)/.35,0.,1.);
  float maxRadius=mix(.11,.235,rain)*mix(.86,1.16,seed.w);
  vec2 xz=hit+(uv*2.-1.)*maxRadius;
  local=uv*2.-1.;phase=age;variety=seed.w;
  strength=smoothstep(.55,.58,p)*(1.-smoothstep(.72,.91,p));
  strength*=smoothstep(0.,.028,density-rank)*(.12+.18*rain)*smoothstep(.32,.58,seed.z);
  placeWorld(vec3(xz.x,.085,xz.y));
}
`;

const fragmentPrelude=`
varying vec2 local;
varying vec2 relativeView;
varying float strength;
varying float phase;
varying float variety;
float awayFromPlayer(){
  // Radius is measured in camera-space metres, including height. Higher rain
  // several metres from the actor cannot pass across the actor on screen.
  return smoothstep(.94,2.4,length(relativeView*vec2(1.,.91)));
}
`;
const rainFragment=fragmentPrelude+`
void main() {
  float profile=.4+.6*(1.-abs(local.x*2.-1.));
  float alpha=strength*profile*(1.-.79*local.y)*awayFromPlayer();
  if(alpha<.016)discard;
  gl_FragColor=vec4(mix(vec3(.33,.42,.45),vec3(.50,.62,.65),variety),alpha);
}
`;
const rippleFragment=fragmentPrelude+`
void main(){
  float r=length(local);
  float front=mix(.13,.94,phase);
  float rim=1.-smoothstep(.10,.23,abs(r-front));
  float arcs=.52+.48*smoothstep(-.58,.14,cos(atan(local.y,local.x)*3.+variety*10.));
  float secondary=(1.-smoothstep(.09,.18,abs(r-front*.54)))*smoothstep(.31,.70,phase);
  float coverage=max(rim*arcs,secondary*.45);
  float alpha=strength*coverage*awayFromPlayer();
  if(alpha<.020)discard;
  gl_FragColor=vec4(mix(vec3(.27,.37,.39),vec3(.53,.62,.61),rim),alpha);
}
`;

const mistVertex=vertexPrelude+`
uniform vec2 drift;
varying vec2 field;
void main() {
  // Spread fog along the crosswind, across the isometric view rather than up the screen.
  float a=(seed.z-.5)*.94+.54+wind*.18-1.12*smoothstep(.24,.82,mist);
  vec2 axis=vec2(cos(a),sin(a)),side=vec2(-axis.y,axis.x);
  vec2 center=(seed.xy-.5)*extent+drift*mix(.66,1.,seed.z);
  center+=side*sin(clock*.12+seed.w*14.)*.27*(1.-calm);
  center=wrapAboutFocus(center);
  float longSide=mix(6.4,14.2,seed.w)*(.78+.28*mist);
  float shortSide=mix(1.15,2.9,seed.z);
  vec2 pos=center+axis*((uv.x-.5)*longSide)+side*((uv.y-.5)*shortSide);
  float height=.16+seed.w*.43+uv.y*.16;
  local=uv*2.-1.;phase=clock*.10;variety=seed.w;
  field=pos*.64+vec2(seed.z*23.,seed.w*17.)-drift*.35;
  strength=smoothstep(0.,.075,density-rank)*mix(.08,.215,mist)*(.68+.32*seed.z);
  placeWorld(vec3(pos.x,height,pos.y));
}
`;
const fogFragment=fragmentPrelude+`
varying vec2 field;
float noiseHash(vec2 n) {return fract(sin(dot(n,vec2(41.317,89.16)))*5314.72);}
float valueNoise(vec2 p) {
  vec2 cell=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(noiseHash(cell),noiseHash(cell+vec2(1,0)),u.x),
             mix(noiseHash(cell+vec2(0,1)),noiseHash(cell+vec2(1,1)),u.x),u.y);
}
void main() {
  float noise=valueNoise(field*.75);
  float detail=valueNoise(field*1.9+vec2(.18*phase,0.));
  float bend=.17*sin(local.x*4.+variety*11.+phase*.34)+.29*(noise-.5);
  float y=local.y-bend;
  float edge=1.-smoothstep(.47,1.,abs(local.x));
  float bank=1.-smoothstep(.22,.79,abs(y)+.18*(detail-.5));
  float wisp=1.-smoothstep(.055,.23,abs(y+.45+.095*sin(local.x*4.9+phase*.25)));
  float body=max(bank*smoothstep(.16,.70,noise*.71+detail*.29),wisp*.48);
  float perimeter=smoothstep(1.5,3.7,length(relativeView));
  float alpha=strength*body*edge*perimeter;
  if(alpha<.019)discard;
  gl_FragColor=vec4(mix(vec3(.14,.19,.21),vec3(.27,.34,.35),noise),alpha);
}
`;

// Low-discrepancy coverage even when only the first few drops are enabled.
// A shuffled period per seed keeps landing rhythms from forming a lattice.
function seeds(count,initial) {
  let seed=initial>>>0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const data=new Float32Array(count*4),ranks=new Float32Array(count);
  for(let i=0;i<count;i++){
    data[i*4]=(i*.754877666+random()*.061)%1;
    data[i*4+1]=(i*.569840291+random()*.069)%1;
    data[i*4+2]=random();data[i*4+3]=random();
    ranks[i]=i/count;
  }
  return {data:new T.InstancedBufferAttribute(data,4),rank:new T.InstancedBufferAttribute(ranks,1)};
}

function layer(scene,name,vertexShader,fragmentShader,attributes,uniforms,order) {
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));
  geometry.setIndex([0,1,2,0,2,3]);geometry.instanceCount=0;
  geometry.setAttribute('seed',attributes.data);geometry.setAttribute('rank',attributes.rank);
  const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,
    depthWrite:false,depthTest:true,side:T.DoubleSide,toneMapped:false});
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=order;
  scene.add(mesh);return mesh;
}

export class WeatherFX {
  constructor(scene) {
    const rainSeeds=seeds(RAIN_BUDGET,0xbbc3531),fogSeeds=seeds(FOG_BUDGET,0x17a6e98);
    this.common={clock:{value:0},focusXZ:{value:new T.Vector2()},extent:{value:42},
      wind:{value:0},rain:{value:0},mist:{value:0},calm:{value:0}};
    this.rainDensity={value:0};this.fogDensity={value:0};this.drift={value:new T.Vector2()};
    const wet={...this.common,density:this.rainDensity};
    const mist={...this.common,density:this.fogDensity,drift:this.drift};
    // Ground light, spell warnings, and other transparent combat marks draw
    // after the weather, with opaque terrain/actors already in the depth map.
    this.fogLayer=layer(scene,'Low field mist',mistVertex,fogFragment,fogSeeds,mist,-6);
    this.ripples=layer(scene,'Rain on earth',ringVertex,rippleFragment,rainSeeds,wet,-5);
    this.drops=layer(scene,'Slanted rain',dropsVertex,rainFragment,rainSeeds,wet,-4);
    this.lastTime=null;this.weatherClock=0;
  }

  update({time,focus,rain=0,fog=0,wind=0,reduced=false,width=32,height=18}) {
    const wet=T.MathUtils.clamp(rain,0,1),mist=T.MathUtils.clamp(fog,0,1);
    const breeze=T.MathUtils.clamp(wind,-1,1);
    const dt=this.lastTime===null?0:Math.max(0,time-this.lastTime);
    if(this.lastTime===null||time<this.lastTime){
      this.weatherClock=time*(reduced?.42:1);this.drift.value.set(0,0);
    }else{this.weatherClock+=dt*(reduced?.42:1);}
    this.lastTime=time;
    const u=this.common;
    u.clock.value=this.weatherClock;u.calm.value=reduced?1:0;
    u.focusXZ.value.set(focus.x,focus.z);
    u.extent.value=Math.max(19,Math.hypot(width,height*1.62)+6);
    u.wind.value=breeze;u.rain.value=wet;u.mist.value=mist;
    const advect=dt*(reduced?.05:.2);
    this.drift.value.x+=advect*(.18+breeze*.85);
    this.drift.value.y+=advect*(-.25-breeze*.28);
    this.rainDensity.value=wet*(.28+.72*wet)*(reduced?.42:1);
    this.fogDensity.value=mist*(.47+.53*mist)*(reduced?.71:1);
    const drops=Math.ceil(RAIN_BUDGET*this.rainDensity.value),banks=Math.ceil(FOG_BUDGET*this.fogDensity.value);
    this.ripples.geometry.instanceCount=this.drops.geometry.instanceCount=drops;
    this.drops.visible=this.ripples.visible=wet>.008;
    this.fogLayer.geometry.instanceCount=banks;
    this.fogLayer.visible=mist>.008;
  }
}

