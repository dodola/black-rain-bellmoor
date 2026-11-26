export const WEATHER_LABELS={auto:'随环境',clear:'雨歇',drizzle:'细雨',rain:'风雨',fog:'地雾',shelter:'室内'};

const skies={
 clear:   {rain:0,   fog:0,   cloud:0,   wet:.09,wind:.12},
 drizzle: {rain:.37, fog:.09, cloud:.42, wet:.48,wind:.30},
 rain:    {rain:1,   fog:.19, cloud:.84, wet:1,  wind:.86},
 fog:     {rain:0,   fog:1,   cloud:.53, wet:.36,wind:.20},
 shelter: {rain:0,   fog:0,   cloud:0,   wet:0,  wind:0}
};
const cycles={
 kiln:[['clear',51],['fog',19],['clear',34],['drizzle',16]],
 tomb:[['fog',43],['rain',23],['clear',30],['drizzle',30]],
 camp:[['clear',47],['drizzle',31],['fog',27],['clear',22]],
 moor:[['drizzle',34],['rain',30],['fog',29],['clear',35]],
 court:[['fog',34],['drizzle',31],['rain',26],['clear',32]]
};
const clamp01=n=>Math.min(1,Math.max(0,n));
const keys=Object.keys(skies.clear);

export class Weather {
 constructor(){
  this.zone='camp';this.mode='auto';this.time=0;
  this.key='clear';this.values={...skies.clear};
 }
 select(mode){
  if(mode==='shelter'||(mode!=='auto'&&!Object.hasOwn(skies,mode)))return;
  this.mode=mode;this.update(0,true);
 }
 enter(zone){this.zone=zone;this.update(0,true)}
 update(dt,immediate=false){
  this.time+=dt;
  const sequence=cycles[this.zone];
  let key=this.zone==='chapel'?'shelter':this.mode,previous=key,blend=1;
  if(key==='auto'){
   const period=sequence.reduce((sum,entry)=>sum+entry[1],0);
   let position=(this.time+9)%period,index=0;
   while(position>=sequence[index][1]){position-=sequence[index][1];index++}
   key=sequence[index][0];previous=sequence[(index+sequence.length-1)%sequence.length][0];
   const t=clamp01(position/7);blend=t*t*(3-2*t);
  }
  this.key=blend<.5?previous:key;
  for(const property of keys){
   const a=skies[previous][property],b=skies[key][property],target=a+(b-a)*blend;
   this.values[property]=property==='wet'&&!immediate
    ?target+(this.values.wet-target)*Math.exp(-dt*(target>this.values.wet?.34:.095))
    :target;
  }
 }
}

// Tint the diffuse ground and break the cool reflected sky into shallow, world-locked patches.
export function weatherGround(material,wet){
 material.onBeforeCompile=shader=>{
  shader.uniforms.moorWet=wet;
  shader.vertexShader='varying vec2 moorGroundPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nmoorGroundPos=(modelMatrix*vec4(transformed,1.)).xz;');
  shader.fragmentShader='varying vec2 moorGroundPos;\nuniform float moorWet;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 p=moorGroundPos;
    float hollow=sin(p.x*1.41+p.y*.83+sin(p.y*1.9))*.48+sin(p.x*.63-p.y*1.13)*.32+sin(p.y*6.1+p.x*3.4)*.20;
    float pool=smoothstep(.53,.78,hollow)*moorWet;
    outgoingLight*=1.-.15*moorWet;
    outgoingLight=mix(outgoingLight,vec3(.055,.077,.086)+outgoingLight*.48,pool*.30);
    #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>'moor-wet-floor-1';
}
