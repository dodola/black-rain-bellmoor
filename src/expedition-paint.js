// Pigments in display-space sRGB: dark soil, dominant turf, exposed deposit,
// compacted road, deep water, shallow water, architectural trim.
const pigments = [
  ['303c32','596347','88905f','816950','304443','80968c','b59c69'],
  ['304744','697b54','909068','866f54','344d51','89a6a0','b4a87a'],
  ['3a4133','716f48','948459','846348','304648','83a29a','bb9865'],
  ['283d38','52624b','787d58','756754','273d43','789d98','a7a57d'],
  ['353332','786451','94654a','966549','41443f','918472','bb875b'],
  ['413834','88654b','aa805c','9c6e52','484943','908677','c6986b'],
  ['373a3b','68675f','918678','866653','454a4b','87918c','b5a084'],
  ['493a35','806044','a76d50','a37d56','3c4948','998c79','bf956b'],
  ['434534','787854','989276','847253','364649','8b9a90','c1b583'],
  ['3b4543','657370','8b9281','8e826a','34474c','879d9c','bbc0a1'],
  ['45493f','737558','999c83','93866b','344d4f','8eaaa2','c2b993'],
  ['46473d','83836a','a7a188','918367','3e5354','97aaa2','cbbf9b'],
  ['435455','788782','a2a99a','8b8474','35505a','a1bab5','c4ccaf'],
  ['354957','6d8090','9badb0','81858a','304957','a2c0c8','c1cfd0'],
  ['34484c','637a79','94a79d','839391','2f4852','a5bfba','c3d5ca'],
  ['465358','788782','a6a795','9b9481','38565b','a1bab8','c6c7a8'],
  ['383338','756961','968672','85725f','424448','938e87','c2aa89'],
  ['403532','725448','986849','956b4d','384448','8c8a78','ba8d6a'],
  ['35303c','685b67','8b7674','8a7162','39424a','9b9398','bd9b90'],
  ['302e36','645754','887667','94735c','38424a','9b9292','d0a176'],
];

export function randomStream(seed) {
  let state=seed>>>0;
  return () => { state=(Math.imul(1664525,state)+1013904223)>>>0; return state/4294967296; };
}

function canvas2d(width,height) {
  const canvas=document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  return canvas;
}

function makeNoise(random) {
  const lattice = new Float32Array(256*256);
  for(let i=0;i<lattice.length;i++)lattice[i]=random()*2-1;
  return (x,z)=>{
    const ix=Math.floor(x),iz=Math.floor(z);
    let tx=x-ix,tz=z-iz;tx*=tx*(3-2*tx);tz*=tz*(3-2*tz);
    const x0=ix&255,x1=(ix+1)&255,y0=(iz&255)<<8,y1=((iz+1)&255)<<8;
    const a=lattice[y0+x0]+tx*(lattice[y0+x1]-lattice[y0+x0]);
    const b=lattice[y1+x0]+tx*(lattice[y1+x1]-lattice[y1+x0]);
    return a+tz*(b-a);
  };
}
const unit=v=>Math.max(0,Math.min(1,v));
const unpack=hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));

// World space ripples, erosion and geological banding. Each district has its
// own deposition pattern as well as its authored river and road geometry.
const strata = [
  (x,z,h,d)=>.42*d+.22*Math.sin(z*.71+x*.16+2*h),
  (x,z,h,d)=>.28*Math.sin(.24*z+.7*Math.sin(.21*x)+d)+.37*h,
  (x,z,h,d)=>.34*Math.cos(x*1.65+z*.23+.25*d)+.24*Math.sin(z*.58)+.25*h,
  (x,z,h,d)=>.38*Math.sin(x*.42+.18*z+1.67*h)+.24*d,
  (x,z,h,d)=>.58*Math.abs(Math.sin(.82*x+.29*z+1.8*h))-.22+.27*d,
  (x,z,h,d)=>.41*Math.cos(x*.17-z*.12+h)+.35*d,
  (x,z,h,d)=>.51*Math.cos(.91*z+.12*x+1.1*h)+.13*Math.cos(2.3*z+d),
  (x,z,h,d)=>.56*Math.cos(Math.sqrt(.54*x*x+z*z)*.74+1.1*h)+.19*d,
  (x,z,h,d)=>.49*Math.sin(x*.71+z*.41+1.8*h)+.18*d,
  (x,z,h,d)=>.52*Math.cos(Math.sqrt((x-6)**2+.71*(z+1)**2)*.47+d)+.20*h,
  (x,z,h,d)=>.36*Math.sin(.7*x-.3*z+1.9*Math.sin(z*.13)+h)+.31*d,
  (x,z,h,d)=>.46*Math.cos(.39*x+.62*z+2.2*h)+.22*Math.sin(x*1.17+d),
  (x,z,h,d)=>.30*Math.cos(x*.83+z*.54+d)+.33*h,
  (x,z,h,d)=>.50*Math.cos(x*1.04-z*.18+1.38*h)+.16*Math.cos(2.7*x+d),
  (x,z,h,d)=>.32*Math.cos(.42*z+.16*x+1.7*d)+.33*h,
  (x,z,h,d)=>.47*Math.sin(z*.69-.17*x+1.9*Math.cos(x*.12)+.57*h)+.20*d,
  (x,z,h,d)=>.37*Math.cos(x*.36-z*.24+1.4*h)+.31*d,
  (x,z,h,d)=>.52*Math.cos((x*.52+z*.76)*2.13+.33*h)+.15*d,
  (x,z,h,d)=>.52*Math.cos(Math.sqrt((x+2)**2+(z+7)**2)*.59+1.08*h)+.15*d,
  (x,z,h,d)=>.39*Math.sin(.36*Math.sqrt(x*x+z*z)+Math.atan2(z,x)*2+h)+.28*d,
];

function maskFor(map,width,height,scale) {
  const bitmap=canvas2d(width,height),ctx=bitmap.getContext('2d',{willReadFrequently:true});
  const {minX,minZ}=map.bounds;
  ctx.setTransform(scale,0,0,scale,-minX*scale,-minZ*scale);
  ctx.lineCap='round'; ctx.lineJoin='round';
  for(const [n,pool] of map.water.entries()){
    for(const [size,blue] of [[1.15,62],[1.06,110],[1,240]]){
      ctx.fillStyle='rgb(0,0,'+blue+')';ctx.beginPath();
      for(let i=0;i<80;i++){
        const angle=i/80*Math.PI*2;
        const edge=1+.034*Math.sin(6*angle+n+map.tier)+.040*Math.cos(3*angle-n)+.015*Math.sin(13*angle);
        const x=pool.x+Math.cos(angle)*pool.rx*edge*size,z=pool.z+Math.sin(angle)*pool.rz*edge*size;
        if(i===0)ctx.moveTo(x,z);else ctx.lineTo(x,z);
      }
      ctx.closePath();ctx.fill();
    }
  }
  function trace(points,offset){
    ctx.beginPath();
    points.forEach(([x,z],i)=>{
      const a=points[Math.max(i-1,0)],b=points[Math.min(i+1,points.length-1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)||1;
      const u=x-dz/length*offset,v=z+dx/length*offset;
      if(!i)ctx.moveTo(u,v);else ctx.lineTo(u,v);
    });
    ctx.stroke();
  }
  for(const [index,road] of map.roads.entries()) {
    const width=index<3?3.16:2.38;
    for(const [extra,red] of [[1.46,36],[.83,70],[.38,98],[0,136]]) {
      ctx.lineWidth=width+extra; ctx.strokeStyle='rgb('+red+',0,0)';trace(road,0);
    }
    ctx.lineWidth=index<3?.39:.30;ctx.strokeStyle='rgb(210,0,0)';
    trace(road,-width*.24); trace(road,width*.24);
  }
  // Make the locations readable as well-worn spaces on the ground, including
  // when small props or the enemy are hidden behind the hero.
  for(const [i,site] of [map.start,...map.sites].entries()){
    ctx.fillStyle='rgb(92,0,0)';ctx.beginPath();
    ctx.ellipse(site.x,site.z,i===3?5.6:3.8,i===3?4.8:3.1,(map.tier+i)*.27,0,Math.PI*2);ctx.fill();
  }
  return ctx.getImageData(0,0,width,height).data;
}

function paintRitual(ctx,map,palette,ppm) {
  const {minX,minZ}=map.bounds;
  ctx.save();ctx.setTransform(ppm,0,0,ppm,-minX*ppm,-minZ*ppm);
  for(const [i,place] of [map.start,...map.sites].entries()){
    ctx.save();ctx.translate(place.x,place.z);ctx.rotate((map.tier+i)*.62);
    const final=i===3, radius=final?4.8:i===0?2.4:3.3;
    const count=final?19:12, arch=i===0?Math.PI*1.43:Math.PI*2;
    for(let j=0;j<count;j++){
      if(!final && (j+map.tier)%9===4)continue;
      ctx.save();ctx.rotate(j/count*arch);ctx.translate(radius*(.99+.035*Math.sin(j*1.9)),0);
      const width=map.act===1?.22:map.act===3?.55:.34,len=.38+.48*Math.abs(Math.sin(3.1*j+i));
      ctx.fillStyle='#'+palette[0];ctx.fillRect(-width*.5,-len*.5,width+.11,len+.09);
      ctx.fillStyle='#'+palette[2];ctx.fillRect(-width*.5,-len*.5,width,len*.76);
      ctx.restore();
    }
    if(final){
      ctx.globalAlpha=.52;ctx.strokeStyle='#'+palette[6];ctx.lineWidth=.095;
      for(let j=0;j<map.act+2;j++){
        ctx.save();ctx.rotate(j*Math.PI*2/(map.act+2));ctx.beginPath();
        ctx.moveTo(radius-.25,0);ctx.lineTo(radius-.86,0);ctx.stroke();ctx.restore();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

export function paintExpedition(map) {
  const {minX,maxX,minZ,maxZ}=map.bounds,ppm=10;
  const width=Math.round((maxX-minX)*ppm),height=Math.round((maxZ-minZ)*ppm);
  const canvas=canvas2d(width,height),ctx=canvas.getContext('2d');
  const palette=pigments[map.tier-1],colors=palette.map(unpack);
  const mask=maskFor(map,width,height,ppm);
  const random=randomStream(723067+map.tier*7229),noise=makeNoise(random);
  const form=strata[map.tier-1],pixels=ctx.createImageData(width,height),out=pixels.data;
  const seedShift=map.tier*9.17;
  for(let z=0,i=0;z<height;z++){
    const wz=minZ+(z+.5)/ppm;
    for(let x=0;x<width;x++,i+=4){
      const wx=minX+(x+.5)/ppm;
      const h=noise(wx*.105+seedShift,wz*.108),d=noise(wx*.42,wz*.34+seedShift);
      const detail=noise(wx*2.12+wz*.46,wz*2.67), tooth=noise(wx*7.1-wz*.36,wz*7.6);
      const pattern=form(wx,wz,h,d);
      const groundMix=unit(.53+.30*h+.24*d+.11*detail+pattern*.19);
      const exposed=unit((pattern+detail*.29+d*.23-.095)*.92);
      const red=mask[i],blue=mask[i+2];
      const roadMix=red?unit(red/133+detail*.20+d*.18-.13):0;
      const bank=blue&&blue<180?.50:0;
      const liquid=blue>=180?unit((blue-160)/70):0;
      const glint=liquid?unit(.39+h*.18+d*.12+noise(wx*.54,wz*3.64-wx)*.23):0;
      const valley=red>170?-11:0;
      const grain=detail*6.1+tooth*5.1+d*2.4+valley;
      for(let c=0;c<3;c++){
        let value=colors[0][c]+(colors[1][c]-colors[0][c])*groundMix;
        value+=(colors[2][c]-value)*exposed;
        if(roadMix)value+=(colors[3][c]-value)*roadMix*.89;
        if(bank)value+=(colors[4][c]-value)*bank;
        if(liquid)value+=(colors[4][c]+(colors[5][c]-colors[4][c])*glint-value)*liquid;
        out[i+c]=value+grain*(liquid?.31:1);
      }
      out[i+3]=255;
    }
  }
  ctx.putImageData(pixels,0,0);
  // A scale of wear between the colour fields and the real Blender props.
  // Paint clusters in batches to keep entry-time allocation modest.
  for(let band=0;band<4;band++){
    ctx.strokeStyle='#'+palette[[0,2,3,5][band]];ctx.globalAlpha=[.31,.43,.36,.32][band];
    ctx.lineWidth=band===2?1.4:1;ctx.beginPath();
    const samples=Math.round(width*height/112);
    for(let k=0;k<samples;k++){
      const x=random()*width|0,z=random()*height|0,i=(x+z*width)*4;
      const wet=mask[i+2]>180,road=mask[i]>88,r=random();
      if(wet&&band!==3 || !wet&&band===3&&r>.14 || road&&band!==2&&r>.10)continue;
      if(band===2){
        if(!road&&r>.25)continue;
        ctx.moveTo(x-2,z);ctx.lineTo(x,z-1.4);ctx.lineTo(x+1.7,z);
      }else{
        const len=wet?2.7+random()*6:.8+random()*(map.act===1?4.4:2.7);
        ctx.moveTo(x,z);ctx.lineTo(x+len,z-(wet?len*.19:len*.76));
        if(!wet&&r>.65){ctx.moveTo(x-1,z+1);ctx.lineTo(x+len*.36,z-len*.67)}
      }
    }
    ctx.stroke();
  }
  ctx.globalAlpha=1;paintRitual(ctx,map,palette,ppm);
  return {canvas, palette};
}
