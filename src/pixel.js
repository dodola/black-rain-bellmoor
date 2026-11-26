import * as T from 'three';

export const PIXEL_PRESETS=[['hd','高清像素'],['fine','细致'],['classic','经典'],['coarse','粗颗粒']];
export const DEFAULT_PIXEL_PRESET=PIXEL_PRESETS[0][0];
const maxScenePixels=3_750_000;

function sampleGrid(w,h,dpr,style){
 const nominal=T.MathUtils.clamp(Math.min(w/210,h/310),1.75,4.5);
 const classic=Math.max(2,Math.round(nominal*dpr));
 const deviceW=w*dpr,deviceH=h*dpr;
 let step;
 if(style==='hd'){
  // On high-DPI screens, keep roughly one scene sample per CSS pixel.
  step=Math.max(1,Math.round(dpr),Math.ceil(Math.sqrt(deviceW*deviceH/maxScenePixels)));
 }else if(style==='fine'){
  step=Math.max(1,Math.floor(classic*.70));
 }else{
  step=style==='coarse'?Math.max(classic+1,Math.round(classic*1.46)):classic;
 }
 return {step,width:Math.ceil(deviceW/step),height:Math.ceil(deviceH/step)};
}

// Palette entries are display-space sRGB. Keep adjoining values close enough
// for stable shade ramps on metal, skin, earth, fabric and the lantern flame.
const colors=[
 '10151a','191e23','252a2d','353a3d','4a5153','687172','849195','a4aeaa','c1c5b5','eee2c4',
 '151d1c','1c2826','283730','344536','455540','58664a','74815c','949575','b2ad85',
 '262a23','343727','46482e','595a35','6c6b41','87804b','9e945e','b6ac77',
 '211d1c','302923','40342a','544231','6b523a','826448','9f8056','b69b70','d1bc90',
 '291d25','462932','63333b','803e41','9c4f44','b7664d','d78359',
 '382c24','52402d','715332','97703d','bb8a49','d7a754','edc76f','ffe19b','fff0bf','fffae1',
 '202a31','2e3b45','43525e','596b75','728793','96adb3','bdd0cb','e0e6d9',
 '2a3638','3c4b48','54645c','72816c','97a18b',
 '20292a','314048','455958','626e62','777963','726045','59483c','a66052','bd7663'
];
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const rgb=colors.map(h=>[0,2,4].map(n=>parseInt(h.slice(n,n+2),16)));
function nearestPairTexture(){
 const size=32, bytes=new Uint8Array(size**3*4);
 const scale=255/(size-1);
 for(let b=0;b<size;b++)for(let g=0;g<size;g++)for(let r=0;r<size;r++){
  const red=r*scale,green=g*scale,blue=b*scale;
  let first=0,second=0,d1=Infinity,d2=Infinity;
  for(let i=0;i<rgb.length;i++){const v=rgb[i],dr=red-v[0],dg=green-v[1],db=blue-v[2];
   const err=.28*dr*dr+.53*dg*dg+.19*db*db;
   if(err<d1){second=first;d2=d1;first=i;d1=err}else if(err<d2){second=i;d2=err}}
  const a=rgb[first],z=rgb[second],dr=z[0]-a[0],dg=z[1]-a[1],db=z[2]-a[2];
  const dot=.28*(red-a[0])*dr+.53*(green-a[1])*dg+.19*(blue-a[2])*db,len=.28*dr*dr+.53*dg*dg+.19*db*db;
  const offset=(r+g*size+b*size*size)*4;bytes[offset]=first;bytes[offset+1]=second;bytes[offset+2]=Math.round(T.MathUtils.clamp(dot/(len||1),0,.5)*255);bytes[offset+3]=255;
 }
 const tex=new T.DataTexture(bytes,size,size*size,T.RGBAFormat);tex.magFilter=tex.minFilter=T.NearestFilter;tex.needsUpdate=true;return tex;
}
const vertex=`
varying vec2 uvOut;
void main(){uvOut=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const fragment=`
precision highp float;
uniform sampler2D picture;
uniform sampler2D depthMap;
uniform sampler2D lut;
uniform sampler2D palette;
uniform sampler2D matrixMap;
uniform vec2 texel;
uniform vec2 patternOffset;
uniform vec2 sky;
uniform float paletteCount;
uniform float depthSpan;
uniform float pixelWorld;
uniform float clarity;
varying vec2 uvOut;
vec3 toDisplay(vec3 x){return mix(x*12.92,1.055*pow(max(x,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),x));}
float z(vec2 offset){return texture2D(depthMap,uvOut+offset*texel).r*depthSpan;}
vec3 similar(vec3 center,vec2 delta){
 vec3 other=texture2D(picture,uvOut+delta*texel).rgb;
 vec3 difference=other-center;
 // Merge near-identical grass and soil tones, leaving the edge of a blade or a light intact.
 float gate=1.-smoothstep(.00010,.00185,dot(difference,difference));
 return difference*gate;
}
void main(){
 vec3 lit=texture2D(picture,uvOut).rgb;
 if(clarity<.5){
  // Coarser grids merge similar neighboring tones. At full resolution use each
  // texel's original lighting and skip these four color reads.
  lit+=.14*(similar(lit,vec2(1,0))+similar(lit,vec2(-1,0))+similar(lit,vec2(0,1))+similar(lit,vec2(0,-1)));
 }
 vec3 c=pow(clamp(toDisplay(max(vec3(0.),lit)),0.,1.),vec3(.855));
 float y=dot(c,vec3(.27,.57,.16));
 // Cool the wet shadows and let the lantern stay in its warm ramp.
 c=mix(vec3(y),c,1.07);
 c=(c-.28)*1.09+.285;
 c+=vec3(-.016,.002,.033)*(1.-smoothstep(.12,.55,y));
 c.r+=.018*smoothstep(.36,.85,y);
 c+=(1.-smoothstep(.35,.83,y))*(sky.x*vec3(-.012,.005,.023)+sky.y*vec3(.020,.032,.037)*mix(1.,.73,clarity));
 // The front surface owns the dark outline. Smooth sloped terrain has
 // constant depth gradient, so its second difference vanishes.
 float center=z(vec2(0.)),l=z(vec2(-1,0)),r=z(vec2(1,0)),u=z(vec2(0,1)),d=z(vec2(0,-1));
 float jump=max(max(l-center,r-center),max(u-center,d-center));
 float curvature=max(abs(l+r-2.*center),abs(u+d-2.*center));
 float contour=smoothstep(max(mix(.15,.09,clarity),pixelWorld*2.5),max(mix(.42,.30,clarity),pixelWorld*5.),jump)
   *smoothstep(mix(.13,.075,clarity),mix(.42,.27,clarity),curvature);
 c=mix(c,c*mix(vec3(.54,.60,.68),vec3(.70,.75,.79),clarity),contour*.87);
 c=clamp(c,0.,1.);
 vec3 q=floor(c*31.+.5);
 vec3 pair=texture2D(lut,vec2((q.r+.5)/32.,(q.g+q.b*32.+.5)/1024.)).rgb;
 vec2 pixel=floor(uvOut/texel)+patternOffset;float threshold=texture2D(matrixMap,(mod(pixel,4.)+.5)/4.).r;
 float amount=pair.b*mix(.60,.27,smoothstep(.12,.64,y))*(1.-.78*contour)*mix(1.,.31,clarity);
 float idx=floor((threshold<amount?pair.g:pair.r)*255.+.5);
 vec3 pigment=texture2D(palette,vec2((idx+.5)/paletteCount,.5)).rgb;
 // Keep the painted palette present while retaining small material and light gradients.
 gl_FragColor=vec4(mix(pigment,c,.51*clarity),1.);
}`;
export function pixelPipeline(renderer,camera){
 const rt=new T.WebGLRenderTarget(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,format:T.RGBAFormat,type:T.HalfFloatType,generateMipmaps:false,depthBuffer:true});
 const graded=new T.WebGLRenderTarget(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false,generateMipmaps:false});
 rt.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);rt.depthTexture.minFilter=rt.depthTexture.magFilter=T.NearestFilter;
 const palette=new T.DataTexture(Uint8Array.from(rgb.flatMap(c=>[...c,255])),rgb.length,1);palette.needsUpdate=true;
 const pattern=new T.DataTexture(Uint8Array.from(bayer.flatMap(v=>[Math.round((v+.5)/16*255),0,0,255])),4,4);pattern.needsUpdate=true;
 const mat=new T.ShaderMaterial({uniforms:{picture:{value:rt.texture},depthMap:{value:rt.depthTexture},lut:{value:nearestPairTexture()},palette:{value:palette},matrixMap:{value:pattern},texel:{value:new T.Vector2(1,1)},patternOffset:{value:new T.Vector2()},paletteCount:{value:rgb.length},depthSpan:{value:camera.far-camera.near},pixelWorld:{value:.06},clarity:{value:0}},vertexShader:vertex,fragmentShader:fragment,depthTest:false,depthWrite:false,toneMapped:false});
 const screen=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);quad.frustumCulled=false;screen.add(quad);const ortho=new T.Camera();
 // Shade the low-resolution image once, then stretch it by whole device pixels.
 const present=new T.Scene();
 const output=new T.Mesh(quad.geometry,new T.ShaderMaterial({
  uniforms:{frame:{value:graded.texture}},vertexShader:vertex,depthTest:false,depthWrite:false,
  fragmentShader:'uniform sampler2D frame; varying vec2 uvOut; void main(){gl_FragColor=texture2D(frame,uvOut);}',
 }));
 output.frustumCulled=false;present.add(output);
 mat.uniforms.sky={value:new T.Vector2()};
 let pixelSize=1,sampling;
 const right=new T.Vector3(),up=new T.Vector3(),canvas=renderer.domElement;
 return {
  get pixelWorld(){return pixelSize},
  get sampling(){return sampling},
  resize(w,h,style=DEFAULT_PIXEL_PRESET){
   // Scale by whole device pixels even on fractional-DPR screens. Crop the extra row/column at the frame.
   const dpr=window.devicePixelRatio||1;
   const {step,width,height}=sampling=sampleGrid(w,h,dpr,style);
   canvas.style.width=(width*step/dpr)+'px';canvas.style.height=(height*step/dpr)+'px';
   camera.right=camera.top*width/height;camera.left=-camera.right;camera.updateProjectionMatrix();
   pixelSize=(camera.top-camera.bottom)/height;
   if(canvas.width!==width*step||canvas.height!==height*step)renderer.setSize(width*step,height*step,false);
   rt.setSize(width,height);graded.setSize(width,height);
   mat.uniforms.texel.value.set(1/width,1/height);mat.uniforms.pixelWorld.value=pixelSize;
   mat.uniforms.clarity.value=style==='hd'?1:0;
   canvas.dataset.grid=width+'×'+height;canvas.dataset.pixelStep=String(step);
  },
  snap(camera){const p=camera.position;right.setFromMatrixColumn(camera.matrixWorld,0);up.setFromMatrixColumn(camera.matrixWorld,1);
   const x=p.dot(right),y=p.dot(up);p.addScaledVector(right,Math.round(x/pixelSize)*pixelSize-x);p.addScaledVector(up,Math.round(y/pixelSize)*pixelSize-y);camera.updateMatrixWorld()},
  render(scene,overcast=0,mist=0){
   const p=camera.position;
   mat.uniforms.sky.value.set(overcast,mist);
   mat.uniforms.patternOffset.value.set(Math.round(p.dot(right)/pixelSize)%4,Math.round(p.dot(up)/pixelSize)%4);
   renderer.setRenderTarget(rt);renderer.render(scene,camera);
   renderer.setRenderTarget(graded);renderer.render(screen,ortho);
   renderer.setRenderTarget(null);renderer.render(present,ortho);
  }
 }
}
