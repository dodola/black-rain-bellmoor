import * as T from 'three';

const vertex = `
varying vec2 local;
void main() {
  local=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

// One transparent footprint. x is transverse, y points downrange in metres.
// Both warning and impact are clipped to the same attack dimensions.
const fragment = `
varying vec2 local;
uniform float radius;
uniform float halfAngle;
uniform float halfWidth;
uniform float stride;
uniform vec2 span;
uniform float back;
uniform float phase;
uniform float progress;
uniform float chop;
uniform float calm;

float stripe(float distance,float width) {
  return 1.-smoothstep(width*.63,width,abs(distance));
}
float segment(vec2 p,vec2 a,vec2 b,float width) {
  vec2 d=b-a;
  float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);
  return stripe(length(p-a-d*t),width);
}

// Stylised, irregular grains lifted by the blade. Deterministic at a given
// progress; the upper 3D scene stays free for tracking the player silhouette.
float grit(vec2 p,float scale) {
  vec2 cells=p*scale;
  vec2 cell=floor(cells);
  float n=fract(sin(dot(cell,vec2(15.63,31.41)))*1417.67);
  vec2 speck=abs(fract(cells)-vec2(.33+n*.25,.66-n*.25));
  return step(.64,n)*(1.-smoothstep(.065,.18,max(speck.x,speck.y)));
}

void main() {
  vec2 p=vec2((local.x-.5)*span.x,local.y*span.y-back);
  float t=clamp(progress,0.,1.);
  float lock=smoothstep(.62,.90,t);
  float reveal=mix(.17,1.,smoothstep(0.,.45,t));
  float fade=1.-smoothstep(.17,1.,t);
  float ink=0.,hot=0.,dust=0.;
  vec3 shadow,highlight;
  if (chop<.5) {
    float r=length(p),angle=atan(p.x,p.y);
    if (r>radius || abs(angle)>halfAngle || r<.075) discard;
    float u=clamp(.5+.5*angle/halfAngle,0.,1.);
    float rim=stripe(radius-.063-r,.072);
    float inner=stripe(radius*.83-r,.047);
    float flange=stripe((halfAngle-abs(angle))*r-.025,.052)*smoothstep(.34,.68,r/radius);
    if(phase<.5) {
      // The dark sector establishes the full range immediately. Its brightest
      // nick moves clockwise along the outside edge toward the destination.
      float cursor=mix(mix(.02,.98,smoothstep(.05,.91,t)),.78,calm);
      float lead=1.-smoothstep(.035,.26,abs(u-cursor));
      float chased=1.-smoothstep(cursor,cursor+.07,u);
      float teeth=0.;
      for(int i=0;i<3;i++) {
        float ac=mix(-halfAngle,halfAngle,.33+.23*float(i));
        vec2 arrow=vec2((angle-ac)*r,r-radius*.86);
        teeth=max(teeth,max(segment(arrow,vec2(-.16,-.10),vec2(.032,0.),.039),
                            segment(arrow,vec2(-.16,.080),vec2(.032,0.),.039)));
      }
      hot=max(rim*(.38+.39*lead+.23*lock),teeth*(.58+.24*lock));
      ink=max(.080+.035*lock,max(hot,max(inner*(.19+.40*chased),flange*.54)))*reveal;
    } else {
      float slice=mix(.70,1.03,t);
      float streak=stripe(r-radius*slice,.065)*(1.-smoothstep(.83,1.,u));
      float scrape=inner*(.28+.72*step(.1,cos(u*18.)));
      dust=grit(p+vec2(0.,calm>.5?0.:-.13*t),4.8)*smoothstep(.56,.80,r/radius);
      hot=max(rim*(1.-.6*t),streak);
      ink=max(hot,max(scrape*.49,dust*.72))*fade;
    }
    shadow=vec3(.40,.18,.076);
    highlight=phase<.5?vec3(.88,.64,.31):vec3(.91,.75,.49);
  } else {
    // During anticipation the hunter has not advanced yet. At impact the
    // caller supplies the actual planted position; the footprint starts there.
    float start=phase<.5?stride:0.;
    float stop=start+radius;
    if(abs(p.x)>halfWidth || p.y<0. || p.y>stop) discard;
    float ratio=clamp((p.y-start)/radius,0.,1.);
    float side=stripe(halfWidth-abs(p.x)-.035,.053);
    float end=stripe(stop-p.y-.039,.064);
    float jag=.74*sin(p.y*7.7)+.26*sin(p.y*15.1+.2);
    float center=clamp(jag*halfWidth*.19,-.13,.13);
    float fissure=stripe(p.x-center,.055);
    float fork=0.;
    for(int i=0;i<4;i++) {
      float yy=start+radius*(.17+.20*float(i));
      float signX=mod(float(i),2.)<.5?-1.:1.;
      fork=max(fork,segment(p,vec2(0.,yy),vec2(halfWidth*signX*.68,yy+.19),.035));
    }
    float tread=0.;
    if(stride>.13 && phase<.5) {
      vec2 foot=vec2(p.x,p.y-stride);
      float diamond=abs(foot.x)*1.08+abs(foot.y);
      tread=stripe(diamond-min(.20,halfWidth*.55),.048);
    }
    if(phase<.5) {
      float grow=smoothstep(.08,.74,t);
      float filled=1.-smoothstep(grow,grow+.085,ratio);
      float outer=side*(.38+.21*step(.1,cos(p.y*6.2))+.18*lock);
      hot=max(tread,max(end*(.70+.27*lock),fissure*filled*(.48+.52*lock)));
      ink=max(.079,max(hot,max(outer,fork*filled*.48)))*reveal;
    } else {
      float advance=mix(smoothstep(0.,.32,t),1.,calm);
      float edge=1.-smoothstep(advance,advance+.16,ratio);
      dust=grit(p+vec2(.15*t*(1.-calm),0.),5.)*smoothstep(.10,.47,abs(p.x)/halfWidth);
      hot=max(fissure*edge,end*(.53+.28*edge));
      ink=max(hot,max(fork*.67,max(dust*.78,side*.19)))*fade;
    }
    shadow=vec3(.45,.137,.067);
    highlight=phase<.5?vec3(.91,.52,.26):vec3(.99,.78,.47);
  }
  if(ink<.025)discard;
  vec3 col=mix(shadow,highlight,clamp(hot,0.,1.));
  col=mix(col,vec3(.49,.41,.27),dust*.7);
  gl_FragColor=vec4(col,min(ink,.94));
}`;

function footprint() {
  const geometry=new T.BufferGeometry();
  // Near and far edges are perpendicular to the attack direction, with no
  // perspective expansion. Scale and the shader use identical metre units.
  geometry.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,-.5,0,1,.5,0,1,.5,0,0],3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,0,1,1,1,1,0],2));
  geometry.setIndex([0,1,2,0,2,3]);
  return geometry;
}

export class HunterTells {
  constructor(scene,{reducedMotion=false}={}) {
    this.uniforms={
      radius:{value:1},halfAngle:{value:1},halfWidth:{value:.5},stride:{value:0},
      span:{value:new T.Vector2()},back:{value:0},phase:{value:0},progress:{value:0},
      chop:{value:0},calm:{value:reducedMotion?1:0}
    };
    const material=new T.ShaderMaterial({
      uniforms:this.uniforms,vertexShader:vertex,fragmentShader:fragment,
      transparent:true,depthWrite:false,toneMapped:false
    });
    this.mesh=new T.Mesh(footprint(),material);
    this.mesh.name='Hunter weapon tell';
    this.mesh.renderOrder=3;
    this.phase='idle';
    this.kind=null;
    this.mesh.visible=false;
    scene.add(this.mesh);
  }

  place(origin,dir,strike) {
    const u=this.uniforms;
    const length=u.radius.value;
    const angle=u.halfAngle.value;
    const chop=this.kind==='chop';
    const width=chop?u.halfWidth.value:length*Math.sin(Math.min(Math.PI*.5,angle));
    const back=chop?0:Math.max(0,-length*Math.cos(angle));
    const ahead=length+(chop&&!strike?u.stride.value:0);
    const yaw=Math.atan2(dir.x,dir.y);
    this.mesh.rotation.y=yaw;
    this.mesh.position.set(origin.x-back*Math.sin(yaw),origin.y+.088,origin.z-back*Math.cos(yaw));
    this.mesh.scale.set(width*2,1,ahead+back);
    this.mesh.visible=true;
    u.span.value.set(width*2,ahead+back);
    u.back.value=back;
    u.phase.value=strike?1:0;
    u.progress.value=0;
  }

  wind(origin,dir,kind,geometry) {
    this.kind=kind;
    this.phase='wind';
    const u=this.uniforms;
    u.chop.value=kind==='chop'?1:0;
    u.radius.value=Math.max(.01,geometry.range);
    u.halfAngle.value=T.MathUtils.clamp(geometry.halfAngle ?? Math.PI/2,.01,Math.PI);
    u.halfWidth.value=Math.max(.02,geometry.halfWidth ?? .5);
    u.stride.value=Math.max(0,geometry.step ?? 0);
    this.place(origin,dir,false);
  }

  strike(origin,dir,kind) {
    if(kind!==this.kind)return;
    this.phase='strike';
    this.place(origin,dir,true);
  }

  update(elapsedFraction) {
    if(this.phase==='idle')return;
    const t=T.MathUtils.clamp(elapsedFraction,0,1);
    this.uniforms.progress.value=t;
    if(this.phase==='strike'&&t===1)this.clear();
  }

  clear() {
    this.mesh.visible=false;
    this.kind=null;
    this.phase='idle';
  }
}

