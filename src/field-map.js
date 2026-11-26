import frontier from './frontier-data.json';

// The orthographic camera looks from (1, 0, 1), 24 metres above a 31 m run.
const TILT = 24 / Math.hypot(24, 31);
const ROOT_HALF = Math.SQRT1_2;
const fullCircle = Math.PI * 2;
const geometryCache = new WeakMap();
const fogCache = new WeakMap();
const paperCache = new WeakMap();
const symbolPaths = new Map();
const ink = '#121815';
const pointsOfInterest = {
  oath:['M0 -5L2 -1L4 0L2 2L0 5L-2 2L-4 0L-2 -1Z','#8fd8b1'],
  treasure:['M-5 -2L-3 -4H3L5 -2V4H-5ZM-5 0H5M0 -2V2','#e5c96c'],
  encounter:['M-4 -4L4 4M3 -4L-4 3M-4 1L-1 4M1 4L4 1','#dc9c86'],
  travel: ['M-4 -4H1L4 -1L1 1H-1V4H-3V1H-4Z', '#a6c6c2'],
  shop: ['M-4 -2L-3 -4H3L4 -2V0H3V4H-3V0H-4Z', '#e7b673'],
  cache: ['M-4 -2L-2 -4H3L4 -2V3H-4ZM-4 -1H4', '#ddb078'],
  altar: ['M-4 2L-3 1V-1L-1 -4H1L3 -1V1L4 2ZM-1 4H1', '#d8bd87'],
  camp: ['M-4 4L0 -4L4 4H1L0 1L-1 4Z', '#deaa73'],
  hunt: ['M-4 -3L-2 -4L3 2L4 4L2 3ZM2 -3L4 -4L3 -2L-3 4L-4 2Z', '#db9a7f'],
  cover: ['M-4 -3H4L3 1L0 4L-3 1Z', '#94bcb7']
};
const playerPath = 'M0 -5.4L3.6 4.1L0 2.5L-3.6 4.1Z';

function path(d) {
  if (!symbolPaths.has(d)) symbolPaths.set(d, new Path2D(d));
  return symbolPaths.get(d);
}

function markLine(p, x1, z1, x2, z2) {
  p.moveTo(x1, z1);
  p.lineTo(x2, z2);
}

function trace(p, coords, close = false) {
  if (!coords.length) return;
  p.moveTo(...coords[0]);
  for (let i = 1; i < coords.length; i++) p.lineTo(...coords[i]);
  if (close) p.closePath();
}

function roadGeometry(roads) {
  const spine = new Path2D(), edges = new Path2D(), segments = [];
  for (const road of roads) {
    trace(spine, road);
    for (let i = 1; i < road.length; i++) {
      const [x, z] = road[i - 1], dx = road[i][0] - x, dz = road[i][1] - z;
      const length = Math.hypot(dx, dz);
      if (length) segments.push({road, x, z, dx, dz, length});
    }
  }
  // Trim the edges where branches meet so junctions read as openings.
  function inJunction(road, x, z) {
    return segments.some(s => {
      if (s.road === road) return false;
      const t = Math.max(0, Math.min(1, ((x-s.x)*s.dx + (z-s.z)*s.dz) / (s.length*s.length)));
      return Math.hypot(x - s.x - t*s.dx, z - s.z - t*s.dz) < 1.23;
    });
  }
  for (const [index, road] of roads.entries()) {
    for (const side of [-1, 1]) {
      const rail = road.map(([x,z], i) => {
        const before = road[Math.max(0,i-1)], after = road[Math.min(road.length-1,i+1)];
        const dx=after[0]-before[0], dz=after[1]-before[1], length=Math.hypot(dx,dz)||1;
        return [x-side*dz*1.28/length,z+side*dx*1.28/length];
      });
      let pen = false;
      for (let i=1;i<rail.length;i++) {
        const [x,z]=rail[i-1],dx=rail[i][0]-x,dz=rail[i][1]-z,length=Math.hypot(dx,dz);
        const steps=Math.max(1,Math.ceil(length/.8));
        for(let j=i===1?0:1;j<=steps;j++) {
          const t=j/steps, wear=.09*Math.sin((x+dx*t)*1.9+(z+dz*t)*.82+index)*Math.sin(t*Math.PI);
          const px=x+dx*t-dz/(length||1)*wear, pz=z+dz*t+dx/(length||1)*wear;
          if(inJunction(road,px,pz)){pen=false;continue;}
          if(pen)edges.lineTo(px,pz);else edges.moveTo(px,pz);
          pen=true;
        }
      }
    }
  }
  return {spine,edges};
}

function makeGeometry(world) {
  const isMoor=world.zone==='moor',layout=world.expedition??(isMoor?frontier:null), b=world.bounds ?? frontier.bounds;
  const roads=roadGeometry(layout?.roads??[]);
  const ground=new Path2D(), walls=new Path2D(), mortar=new Path2D(), woods=new Path2D();
  const water=new Path2D(), shore=new Path2D(), waves=new Path2D(), reeds=new Path2D();
  const rock=new Path2D(), char=new Path2D();
  ground.rect(b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ);
  for(const [x,z,angle] of world.positions?.walls ?? []) {
    const dx=Math.cos(angle), dz=-Math.sin(angle), wx=-dz*.21,wz=dx*.21;
    trace(walls,[[x-dx*1.55+wx,z-dz*1.55+wz],[x+dx*1.55+wx,z+dz*1.55+wz],
      [x+dx*1.55-wx,z+dz*1.55-wz],[x-dx*1.55-wx,z-dz*1.55-wz]],true);
    for(const t of [-1,-.28,.5,1.15]) markLine(mortar,x+dx*t+wx*1.5,z+dz*t+wz*1.5,x+dx*t-wx,z+dz*t-wz);
  }
  // Small forked marks locate the trees already present in the scene.
  for(const [x,z] of world.positions?.trees ?? []) {
    markLine(woods,x,z+.3,x-.63,z-.7);
    markLine(woods,x-.25,z-.16,x+.30,z-.78);
    markLine(woods,x-.43,z-.4,x-.93,z-.42);
  }
  const pools=layout?.water??[];
  for(const [i,pool] of pools.entries()) {
    const {x,z,rx,rz}=pool, ring=[];
    for(let n=0;n<48;n++) {
      const a=n/48*fullCircle, edge=1+.04*Math.sin(3*a+i)+.025*Math.cos(7*a-i);
      ring.push([x+Math.cos(a)*rx*edge,z+Math.sin(a)*rz*edge]);
    }
    trace(water,ring,true);
    for(let n=0;n<48;n++) {
      const p=ring[n],q=ring[(n+1)%48],cx=(p[0]+q[0])/2,cz=(p[1]+q[1])/2;
      if(!pools.some(o=>o!==pool&&((cx-o.x)/o.rx)**2+((cz-o.z)/o.rz)**2<1)) markLine(shore,...p,...q);
    }
    for(let j=0;j<3;j++) {
      const cx=x+(j===0?-.25:.20)*rx,cz=z+(j-1)*.34*rz,span=rx*(j===1?.32:.16);
      markLine(waves,cx-span,cz+span,cx+span,cz-span);
    }
    if(rx>3)for(const a of [.3,1.6,3.8]) {
      const px=x+Math.cos(a)*rx*1.10,pz=z+Math.sin(a)*rz*1.10;
      for(const off of [-.5,0,.5]) markLine(reeds,px+off,pz-off,px+off*.5-.2,pz-off*1.5-.65);
    }
  }
  // Keep the regional hatching light. The west is marsh, the north is burned
  // scrub, and the eastern ground is scattered with boulders.
  if(isMoor) {
    const routes=frontier.roads.flatMap(line=>line.slice(1).map(([x,z],i)=>[...line[i],x-line[i][0],z-line[i][1]]));
    for(let iz=0;iz<12;iz++)for(let ix=0;ix<13;ix++){
      const h=Math.sin(ix*76.071+iz*49.119)*4338.23, n=h-Math.floor(h);
      const x=-56+ix*9+(n-.5)*5,z=-60+iz*9+Math.cos(h)*2.5;
      if(n<.33||pools.some(o=>((x-o.x)/(o.rx+1.4))**2+((z-o.z)/(o.rz+1.4))**2<1))continue;
      const road=routes.some(([ox,oz,dx,dz])=>{
        const t=Math.max(0,Math.min(1,((x-ox)*dx+(z-oz)*dz)/(dx*dx+dz*dz)));
        return Math.hypot(x-ox-t*dx,z-oz-t*dz)<3.1;
      });
      if(road)continue;
      if(x>20){
        trace(rock,[[x-1.3,z+.6],[x-1.1,z-.4],[x-.2,z-1],[x+.6,z-.3],[x+.8,z+.25]]);
        markLine(rock,x-.2,z-1,x-.2,z-.25);
        markLine(rock,x+1.3,z+.1,x+1.8,z-.45);
      }else if(x<-17){
        for(const j of [-.7,0,.65])markLine(reeds,x+j,z-j,x+j*.8-.6,z-j*1.15-.77);
        markLine(reeds,x+.5,z+.5,x+1.45,z-.35);
      }else if(z<-24){
        markLine(char,x+.25,z+.25,x-.65,z-.65);
        markLine(char,x-.3,z-.3,x+.25,z-.88);
        markLine(char,x-.3,z+.7,x-.65,z+.3);
      }
    }
  }
  return {roads,ground,walls,mortar,woods,water,shore,waves,reeds,rock,char};
}

function geography(world) {
  const key=world.positions ?? world, current=geometryCache.get(key);
  if(current?.zone===world.zone)return current.art;
  const art=makeGeometry(world);
  geometryCache.set(key,{zone:world.zone,art});
  return art;
}

function fogGeometry(survey,b) {
  if(!survey?.cells)return null;
  const previous=fogCache.get(survey.cells);
  if(previous?.revision===survey.revision&&survey.revision!==undefined)return previous;
  const {cells,cols,rows,originX,originZ,cellSize}=survey;
  const revealed=new Path2D(),rim=new Path2D();
  const filled=(c,r)=>c>=0&&r>=0&&c<cols&&r<rows&&cells[r*cols+c]!==0;
  for(let r=0;r<rows;r++) {
    const top=Math.max(b.minZ,originZ+r*cellSize),bottom=Math.min(b.maxZ,originZ+(r+1)*cellSize);
    if(bottom<=top)continue;
    let runStart=-1;
    for(let c=0;c<=cols;c++) {
      if(!filled(c,r)) {
        if(runStart>=0) {
          const left=Math.max(b.minX,originX+runStart*cellSize),right=Math.min(b.maxX,originX+c*cellSize);
          if(right>left)revealed.rect(left,top,right-left,bottom-top);
          runStart=-1;
        }
        continue;
      }
      if(runStart<0)runStart=c;
      const left=Math.max(b.minX,originX+c*cellSize),right=Math.min(b.maxX,originX+(c+1)*cellSize);
      if(right<=left)continue;
      if(!filled(c,r-1))markLine(rim,left,top,right,top);
      if(!filled(c,r+1))markLine(rim,left,bottom,right,bottom);
      if(!filled(c-1,r))markLine(rim,left,top,left,bottom);
      if(!filled(c+1,r))markLine(rim,right,top,right,bottom);
    }
  }
  const result={revision:survey.revision,revealed,rim};
  fogCache.set(cells,result);
  return result;
}

function projection(canvas,world,view,b) {
  const {width:w,height:h}=canvas;
  const player=world.hero.position;
  let a,bx,c,d,e,f;
  if(view==='overlay') {
    const o=world.project({x:player.x,y:0,z:player.z});
    const i=world.project({x:player.x+1,y:0,z:player.z}),j=world.project({x:player.x,y:0,z:player.z+1});
    const sx=w/(canvas.clientWidth||w),sy=h/(canvas.clientHeight||h);
    a=(i.x-o.x)*sx;bx=(i.y-o.y)*sy;c=(j.x-o.x)*sx;d=(j.y-o.y)*sy;
    e=o.x*sx-a*player.x-c*player.z;f=o.y*sy-bx*player.x-d*player.z;
  } else {
    const css=w/(canvas.clientWidth||w);
    const overview=view==='overview', margin=Math.min(24*css,w*.065,h*.08);
    const total=((b.maxX-b.minX)+(b.maxZ-b.minZ))*ROOT_HALF;
    const scale=overview ? Math.min((w-margin*2)/total,(h-margin*2)/(total*TILT)) : w/35;
    const cx=overview?(b.maxX+b.minX)/2:player.x, cz=overview?(b.maxZ+b.minZ)/2:player.z;
    a=scale*ROOT_HALF;bx=scale*ROOT_HALF*TILT;c=-a;d=bx;
    e=w/2-a*cx-c*cz;f=(overview?h/2:h*.45)-bx*cx-d*cz;
  }
  return {a,b:bx,c,d,e,f,scale:Math.hypot(a,c),at:(x,z)=>({x:a*x+c*z+e,y:bx*x+d*z+f})};
}

function grain(ctx) {
  if(paperCache.has(ctx))return paperCache.get(ctx);
  const tile=typeof OffscreenCanvas==='function'?new OffscreenCanvas(48,48):document.createElement('canvas');
  tile.width=tile.height=48;
  const t=tile.getContext('2d');
  let seed=327;
  for(let j=0;j<230;j++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    t.fillStyle=j%3?'#a6b3900a':'#060d0e15';
    t.fillRect(seed%48,Math.floor(seed/512)%48,j%11===0?2:1,1);
  }
  const pattern=ctx.createPattern(tile,'repeat');
  paperCache.set(ctx,pattern);
  return pattern;
}

function stroke(ctx,shape,color,width) {
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(shape);
}

function fill(ctx,shape,color) {
  ctx.fillStyle=color;ctx.fill(shape);
}

function terrain(ctx,geo,fog,m,view,pixel) {
  const overlay=view==='overlay';
  const unit=pixel/m.scale;
  ctx.save();ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);
  ctx.lineJoin='round';ctx.lineCap='round';
  if(!overlay) {
    fill(ctx,geo.ground,'#202722');
    stroke(ctx,geo.ground,'#58604b',unit*.85);
    fill(ctx,fog?.revealed??geo.ground,'#414737');
    if(fog)stroke(ctx,fog.rim,'#89906c',unit*1.2);
  }
  ctx.clip(geo.ground);
  if(fog)ctx.clip(fog.revealed);
  if(overlay) {
    stroke(ctx,geo.roads.edges,'#1c1e17a6',unit*3.2);
    stroke(ctx,geo.roads.edges,'#e5d6a6b5',unit*1.35);
    stroke(ctx,geo.shore,'#172724b3',unit*3.8);
    stroke(ctx,geo.shore,'#a6d3c7cc',unit*1.6);
    stroke(ctx,geo.walls,'#23241de0',unit*3.8);
    stroke(ctx,geo.walls,'#ded9bac9',unit*1.55);
    stroke(ctx,geo.mortar,'#bdba9cab',unit*.95);
  } else {
    stroke(ctx,geo.roads.spine,'#5e5b43',2.38);
    stroke(ctx,geo.roads.edges,'#b5a57a',Math.max(.11,unit*.95));
    fill(ctx,geo.water,'#344846');
    stroke(ctx,geo.shore,'#8fafa1',unit*1.1);
    stroke(ctx,geo.waves,'#718e83',unit*.7);
    stroke(ctx,geo.reeds,'#9da47d',unit*.85);
    stroke(ctx,geo.rock,'#95977c',unit*.82);
    stroke(ctx,geo.char,'#88826c',unit*.85);
    stroke(ctx,geo.woods,'#788166',Math.max(.12,unit*.75));
    fill(ctx,geo.walls,'#7e8069');
    stroke(ctx,geo.walls,'#c1bb97',Math.max(.12,unit*.85));
    stroke(ctx,geo.mortar,'#595e4c',unit*.8);
  }
  ctx.restore();
}

function icon(ctx,type,x,y,r,lit=false,angle=0) {
  ctx.save();ctx.translate(x,y);ctx.scale(r/5,r/5);
  ctx.lineJoin='round';ctx.lineCap='round';
  if(type==='waypoint') {
    // Three standing stones on a lozenge. Lit stones have a turquoise core.
    const ring=path('M-5 1L0 -2L5 1L0 4Z');
    const stones=path('M-5 1L-5 -2L-4 -3L-3 -2V2ZM-1 -1V-5L0 -6L1 -5V-1ZM3 2V-2L4 -3L5 -2V1Z');
    stroke(ctx,ring,ink,2.6);fill(ctx,ring,lit?'#557b6d':'#5d5744');
    stroke(ctx,ring,lit?'#b4ebcf':'#d3bc8a',1);
    stroke(ctx,stones,ink,1.9);fill(ctx,stones,lit?'#b6eed1':'#ddc597');
    if(lit)fill(ctx,path('M0 0L1.3 1L0 2L-1.3 1Z'),'#f1ffcf');
  } else if(type==='enemy'||type==='boss') {
    const cut=path(type==='boss'?'M-4 3L-5 -3L-2 -1L0 -5L2 -1L5 -3L4 3Z':'M0 -3.3L3 .1L0 3.3L-3 .1Z');
    stroke(ctx,cut,ink,2);fill(ctx,cut,type==='boss'?'#f5b28c':'#de856d');
  } else if(type==='player') {
    ctx.rotate(angle);
    const arrow=path(playerPath);
    stroke(ctx,arrow,ink,2.9);fill(ctx,arrow,'#ffebac');
    fill(ctx,path('M0 -4.4V2.2L2.7 3.2Z'),'#cfaa6e');
  } else {
    const [shape,color]=pointsOfInterest[type]??pointsOfInterest.travel;
    stroke(ctx,path(shape),ink,2.5);fill(ctx,path(shape),color);
  }
  ctx.restore();
}

function paintLabels(ctx,labels,obstacles,w,h,pixel) {
  const compact=w/pixel<400;
  const shortNames={'荒原旧钟':'旧钟','返营旧道':'返营','断钟猎桩':'猎桩'};
  const font=Math.min(13,Math.max(12,w/pixel*.024))*pixel;
  const gap=(compact?2.6:1.7)*pixel, height=font+3*pixel, margin=4*pixel;
  ctx.textBaseline='middle';ctx.lineJoin='round';
  const overlaps=(a,b)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
  const occupied=[...obstacles];
  for(const label of labels) {
    const district=label.type==='waypoint'||label.type==='district';
    ctx.font=district?'600 '+font+'px "SimSun","Songti SC",serif':'500 '+(font*.95)+'px "Microsoft YaHei","PingFang SC",sans-serif';
    const name=compact?(shortNames[label.name]??label.name):label.name;
    const width=ctx.measureText(name).width+4*pixel;
    const offset=label.r+3*pixel;
    const xs=[label.x+offset,label.x-width-offset,label.x-width*.5];
    const ys=[label.y-height/2,label.y-offset-height,label.y+offset];
    const options=[[0,0],[1,0],[2,1],[2,2],[0,1],[1,2],[0,2],[1,1]];
    let box;
    for(let level=0;level<4&&!box;level++){
      for(const [i,j] of options) {
        if(level&&(j===0||i===2&&level===3))continue;
        const choice={x:xs[i],y:ys[j]+(j===1?-1:1)*level*(height+gap),w:width,h:height};
        if(choice.x<margin||choice.y<margin||choice.x+width>w-margin||choice.y+height>h-margin)continue;
        if(!occupied.some(other=>overlaps(choice,other))){box=choice;break;}
      }
    }
    if(!box)continue;
    occupied.push(box);
    const x=box.x+2*pixel, y=box.y+box.h/2;
    const edgeX=Math.max(box.x,Math.min(box.x+box.w,label.x)),edgeY=Math.max(box.y,Math.min(box.y+box.h,label.y));
    const dx=edgeX-label.x,dy=edgeY-label.y,length=Math.hypot(dx,dy);
    if(length>label.r+5*pixel){
      ctx.beginPath();ctx.moveTo(label.x+dx/length*(label.r+2*pixel),label.y+dy/length*(label.r+2*pixel));
      ctx.lineTo(edgeX,edgeY);ctx.strokeStyle='#b1ae887d';ctx.lineWidth=.85*pixel;ctx.stroke();
    }
    ctx.lineWidth=2.7*pixel;ctx.strokeStyle='#252a24';ctx.strokeText(name,x,y);
    ctx.fillStyle=label.type==='waypoint'?(label.lit?'#c4e7cf':'#f0cf96'):district?'#d8c89d':'#d0d6c1';
    ctx.fillText(name,x,y);
  }
}

function actors(ctx,world,foes,survey,m,view,w,h,pixel) {
  const player=world.hero.position, overview=view==='overview', mini=view==='mini';
  const labels=[],obstacles=[],inView=p=>p.x>=-6&&p.y>=-6&&p.x<=w+6&&p.y<=h+6;
  const seen=(x,z)=>!survey?.seen||survey.seen(x,z);
  const list=world.mapMarkers??world.markers??[];
  const markers=[...list,...(world.cover??[]).map(c=>({...c,type:'cover'}))];
  for(const marker of markers) {
    const knownLead=overview&&(marker.type==='hunt'||marker.type==='cache');
    if(!knownLead&&!seen(marker.x,marker.z))continue;
    const p=m.at(marker.x,marker.z);
    if(!inView(p))continue;
    const waypoint=marker.type==='waypoint';
    const lit=waypoint&&!!survey?.unlocked?.(marker.id);
    const r=(waypoint?(mini?4.8:6.5):mini?3.8:overview?4.2:5)*pixel;
    icon(ctx,marker.type,p.x,p.y,r,lit);
    obstacles.push({x:p.x-r,y:p.y-r,w:2*r,h:2*r});
    if(overview&&marker.name) {
      const site=waypoint&&frontier.sites.find(s=>s.id===marker.id);
      labels.push({...p,r,type:marker.type,name:site?.name??marker.name,lit});
    }
  }
  for(const foe of foes??[]) {
    const pos=foe.obj?.position;
    if(foe.dead||!pos||Math.hypot(pos.x-player.x,pos.z-player.z)>17||!seen(pos.x,pos.z))continue;
    const p=m.at(pos.x,pos.z);
    if(!inView(p))continue;
    const r=(foe.boss?4.9:mini?3.1:3.6)*pixel;
    icon(ctx,foe.boss?'boss':'enemy',p.x,p.y,r);
    obstacles.push({x:p.x-r,y:p.y-r,w:2*r,h:2*r});
  }
  const p=m.at(player.x,player.z), facing=world.hero.rotation?.y??0;
  const dx=Math.sin(facing),dz=Math.cos(facing);
  const angle=Math.atan2(m.a*dx+m.c*dz,-(m.b*dx+m.d*dz));
  const r=(mini?4.7:overview?5.4:6)*pixel;
  if(!mini){
    ctx.beginPath();ctx.ellipse(p.x,p.y,r*1.48,r*1.02,0,0,fullCircle);
    ctx.strokeStyle='#eacf8f87';ctx.lineWidth=pixel;ctx.stroke();
  }
  icon(ctx,'player',p.x,p.y,r,false,angle);
  if(overview){
    obstacles.push({x:p.x-r*1.5,y:p.y-r,w:r*3,h:r*2});
    if(world.zone==='moor'&&seen(0,1)){
      labels.push({...m.at(0,1),r:7*pixel,type:'district',name:'旧钟平原'});
    }
    const rank=type=>type==='waypoint'?3:type==='district'?2:type==='hunt'||type==='cache'?1:0;
    labels.sort((a,b)=>rank(b.type)-rank(a.type));
    paintLabels(ctx,labels,obstacles,w,h,pixel);
  }
}

function compass(ctx,w,h,pixel,m) {
  if(w/pixel<170||h/pixel<105)return;
  const x=21*pixel,y=23*pixel;
  const north=Math.atan2(-m.c,m.d);
  ctx.save();ctx.translate(x,y);ctx.scale(pixel,pixel);ctx.rotate(north);
  ctx.strokeStyle='#6a7058';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(0,0,6.4,0,fullCircle);ctx.stroke();
  stroke(ctx,path('M-9 0H9M0 -9V9'),'#7b7e62',.8);
  fill(ctx,path('M0 -11L2.4 2L0 1Z'),'#cfb788');
  fill(ctx,path('M0 -11L-2.4 2L0 1Z'),'#889278');
  fill(ctx,path('M0 7L-1.4 1L0 2L1.4 1Z'),'#a79875');
  ctx.restore();ctx.fillStyle='#c0ba98';ctx.font='bold '+(9*pixel)+'px Georgia,serif';ctx.textBaseline='middle';
  ctx.fillText('N',x+Math.sin(north)*14*pixel,y-Math.cos(north)*14*pixel);
  const length=[1,2,5,10,20,50].filter(v=>v*m.scale<55*pixel).pop()??1;
  const right=w-10*pixel,bottom=h-10*pixel,left=right-length*m.scale;
  ctx.lineWidth=pixel;ctx.strokeStyle='#9e9c7b';ctx.beginPath();
  ctx.moveTo(left,bottom-3*pixel);ctx.lineTo(left,bottom);ctx.lineTo(right,bottom);ctx.lineTo(right,bottom-3*pixel);ctx.stroke();
  ctx.textAlign='right';ctx.fillStyle='#b1b39a';ctx.font=(9*pixel)+'px "Microsoft YaHei",sans-serif';
  ctx.fillText(length+' 米',right,bottom-8*pixel);
}

export function drawFieldMap(canvas,world,foes,survey,view='overview') {
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  if(!w||!h)return;
  const b=world.bounds??frontier.bounds;
  const pixel=w/(canvas.clientWidth||w);
  const m=projection(canvas,world,view,b),geo=geography(world),fog=fogGeometry(survey,b);
  ctx.save();
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
  if(view!=='overlay'){
    ctx.fillStyle='#141b18';ctx.fillRect(0,0,w,h);
  }
  terrain(ctx,geo,fog,m,view,pixel);
  if(view!=='overlay'){ctx.fillStyle=grain(ctx);ctx.fillRect(0,0,w,h);}
  actors(ctx,world,foes,survey,m,view,w,h,pixel);
  if(view==='overview')compass(ctx,w,h,pixel,m);
  ctx.restore();
}
