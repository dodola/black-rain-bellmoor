import field from './frontier-data.json';

export const sites=field.sites;
export const fieldMarkers=sites.map(site=>({id:site.id,name:site.name+'石阵',type:'waypoint',action:'触碰传送石阵',x:site.x,z:site.z,height:.85}));
export function districtAt(x,z){
 let distance=x*x+(z-1)*(z-1),name='旧钟平原';
 for(const s of sites){const d=(x-s.x)**2+(z-s.z)**2;if(d<distance){distance=d;name=s.name}}
 return name;
}
const segments=field.roads.flatMap(line=>line.slice(1).map(([x,z],i)=>[...line[i],x-line[i][0],z-line[i][1]]));
function nearRoad(x,z,width){
 return segments.some(([px,pz,dx,dz])=>{
  const t=Math.max(0,Math.min(1,((x-px)*dx+(z-pz)*dz)/(dx*dx+dz*dz)));
  return (x-px-t*dx)**2+(z-pz-t*dz)**2<width*width;
 });
}
function wetGround(x,z){return field.water.some(p=>((x-p.x)/p.rx)**2+((z-p.z)/p.rz)**2<1.1)}
function clearing(x,z){return sites.some(s=>(x-s.x)**2+(z-s.z)**2<75||(x-s.modelX)**2+(z-s.modelZ)**2<24)}

export function dressFrontier(place,positions,obstacles,random){
 function tree(x,z,scale,yaw){place('tree',x,z,scale,yaw,.43);positions.trees.push([x,z])}
 const b=field.bounds;
 for(let i=0;i<2700;i++){
  const x=b.minX+random()*(b.maxX-b.minX),z=b.minZ+random()*(b.maxZ-b.minZ);
  if((Math.abs(x)<24&&Math.abs(z)<23)||clearing(x,z)||nearRoad(x,z,1.9)||wetGround(x,z))continue;
  const western=x<-19,eastern=x>20,burnt=z<-28&&!western&&!eastern;
  const roll=random(),yaw=random()*Math.PI*2;
  if(roll<(western?.050:.025)){tree(x,z,(burnt?.65:.82)+random()*.40,yaw);continue}
  if(roll<(eastern?.52:burnt?.41:.17)){place('rock',x,z,.35+random()*(eastern?1.65:.9),yaw);continue}
  if(roll<.62){place(burnt||eastern?'briar':'reeds',x,z,.50+random()*.72,yaw);continue}
  for(let j=0;j<4;j++)place('grass',x+random()-.5,z+random()-.5,.47+random()*.83,yaw+j*.42);
 }
 for(const p of field.water.slice(2)){
  // A chain of overlapping round obstacles follows the long axis inside the painted bank.
  const horizontal=p.rx>p.rz,major=Math.max(p.rx,p.rz),minor=Math.min(p.rx,p.rz);
  for(let i=-3;i<=3;i++){const t=i/3,along=(major-minor*.72)*t,r=minor*(.88-.33*t*t);
   obstacles.push({x:p.x+(horizontal?along:0),z:p.z+(horizontal?0:along),r})}
  for(let i=0;i<36;i++){const a=random()*Math.PI*2,x=p.x+Math.cos(a)*(p.rx+.3),z=p.z+Math.sin(a)*(p.rz+.3);
   if(!nearRoad(x,z,1.5)&&!clearing(x,z))place('reeds',x,z,.74+random()*.7,a)}
 }
 const runs=[[-24,5,.48,3],[-17,-34,1.38,3],[0,-45,-.42,3],[24,-23,.60,4],[40,-5,-.22,3],[-23,18,1.20,2],[19,23,.34,2]];
 for(const [cx,cz,yaw,n] of runs){
  for(let j=0;j<n;j++){const x=cx+j*Math.cos(yaw)*2.65,z=cz-j*Math.sin(yaw)*2.65;
   if(nearRoad(x,z,3.3)||clearing(x,z))continue;
   place('wall',x,z,1,yaw);positions.walls.push([x,z,yaw]);
   for(const t of [-1.2,-.4,.4,1.2])obstacles.push({x:x+Math.cos(yaw)*t,z:z-Math.sin(yaw)*t,r:.5});
  }
 }
 for(const [x,z,s] of [[-27,5,.9],[-3,-32,.9],[28,-7,1.1],[-27,25,.82],[16,-51,.9],[28,17,.9]])
  place('waystone',x,z,s,random()*4,.3);
 for(let i=0;i<180;i++){
  const t=random(),side=i%4,x=side===0?b.minX-1:side===1?b.maxX+1:b.minX+t*(b.maxX-b.minX);
  const z=side===2?b.minZ-1:side===3?b.maxZ+1:b.minZ+t*(b.maxZ-b.minZ);
  place(i%6===0?'tree':i%3===0?'briar':'rock',x,z,1+random()*1.5,random()*6);
 }
}

export async function buildFieldSites(loadModel,group,obstacles){
 const [stone,...models]=await Promise.all(['waypoint',...sites.map(s=>s.model)].map(id=>loadModel('frontier-'+id+'.glb')));
 // Local ground footprints of the waterwheel and dock, the tower supports, and the three standing stones.
 const footprints={
  mill:[[-1.95,.41,.76],[-.85,.43,.75],[-.1,.45,.64],[.62,-.47,.67],[1.53,-.48,.72],[2.05,-.49,.52]],
  beacon:[[-1.82,.85,.24],[1.01,.92,.24],[.96,-1.22,.24],[-1.82,-1.18,.24],[1.65,1.12,.35],[2.08,1.24,.22],[-.36,-.2,.87]],
  cairn:[[-1.02,-.35,.74],[.89,-.78,.71],[.58,.85,.64]]
 };
 const lights=new Map();
 sites.forEach((s,i)=>{
  const mark=models[i];mark.position.set(s.modelX,0,s.modelZ);mark.rotation.y=s.yaw;
  mark.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
  group.add(mark);
  const pad=stone.clone(true);pad.position.set(s.x,0,s.z);group.add(pad);
  const rune=pad.getObjectByName('RuneInlay');
  if(rune){rune.material=rune.material.clone();lights.set(s.id,rune.material)}
  const cos=Math.cos(s.yaw),sin=Math.sin(s.yaw);
  for(const [x,z,r] of footprints[s.model])obstacles.push({x:s.modelX+x*cos+z*sin,z:s.modelZ-x*sin+z*cos,r});
 });
 return ids=>{
  for(const [id,material] of lights){
   const on=ids.includes(id);material.emissive.setHex(on?0x58c3ae:0x222e2b);material.emissiveIntensity=on?1.35:.18;
   material.color.setHex(on?0x9bd6bb:0x6d7767);
  }
 };
}
