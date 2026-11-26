// Obstacles occupy every bucket touched by the actor's clearance. Walking and
// pathfinding therefore agree at a wall, while the remote districts cost no work.
export function indexObstacles(obstacles){
 const size=6,buckets=new Map(),empty=[];
 const key=(x,z)=>x+','+z;
 for(const obstacle of obstacles){
  const r=obstacle.r+.35;
  for(let x=Math.floor((obstacle.x-r)/size);x<=Math.floor((obstacle.x+r)/size);x++)
   for(let z=Math.floor((obstacle.z-r)/size);z<=Math.floor((obstacle.z+r)/size);z++){
    const k=key(x,z);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(obstacle);
   }
 }
 function nearby(x,z){return buckets.get(key(Math.floor(x/size),Math.floor(z/size)))??empty}
 function clear(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz;
  const x0=Math.floor(Math.min(a.x,b.x)/size),x1=Math.floor(Math.max(a.x,b.x)/size);
  const z0=Math.floor(Math.min(a.z,b.z)/size),z1=Math.floor(Math.max(a.z,b.z)/size);
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(const o of buckets.get(key(x,z))??empty){
   const t=len?Math.max(0,Math.min(1,((o.x-a.x)*dx+(o.z-a.z)*dz)/len)):0;
   const px=a.x+t*dx-o.x,pz=a.z+t*dz-o.z;if(px*px+pz*pz<(o.r+.31)**2)return false;
  }
  return true;
 }
 return {nearby,clear};
}

// A binary min-heap keeps a long detour from repeatedly scanning the entire frontier.
function push(heap,item){
 let i=heap.length;heap.push(item);
 while(i){const parent=(i-1)>>1;if(heap[parent].f<=item.f)break;heap[i]=heap[parent];i=parent}
 heap[i]=item;
}
function pop(heap){
 const first=heap[0],tail=heap.pop();if(!heap.length)return first;
 let i=0;
 while(i*2+1<heap.length){
  let child=i*2+1;if(child+1<heap.length&&heap[child+1].f<heap[child].f)child++;
  if(heap[child].f>=tail.f)break;
  heap[i]=heap[child];i=child;
 }
 heap[i]=tail;return first;
}
const steps=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
export function makeRouteFinder(obstacles,bounds={minX:-18,maxX:18,minZ:-21,maxZ:21},index=indexObstacles(obstacles)){
 const cell=bounds.maxX-bounds.minX>80?.75:.6;
 const cols=Math.floor((bounds.maxX-bounds.minX)/cell)+1,rows=Math.floor((bounds.maxZ-bounds.minZ)/cell)+1;
 const nodes=Array.from({length:cols*rows},(_,i)=>({x:i%cols*cell+bounds.minX,z:Math.floor(i/cols)*cell+bounds.minZ}));
 const open=nodes.map(p=>index.clear(p,p));
 function closest(p,from){
  const col=Math.max(0,Math.min(cols-1,Math.round((p.x-bounds.minX)/cell)));
  const row=Math.max(0,Math.min(rows-1,Math.round((p.z-bounds.minZ)/cell)));
  let best=-1,distance=Infinity;
  for(let ring=0;ring<Math.max(rows,cols);ring++){
   for(let z=Math.max(0,row-ring);z<=Math.min(rows-1,row+ring);z++)for(let x=Math.max(0,col-ring);x<=Math.min(cols-1,col+ring);x++){
    if(Math.max(Math.abs(x-col),Math.abs(z-row))!==ring)continue;
    const i=z*cols+x,n=nodes[i];if(!open[i])continue;
    const d=(n.x-p.x)**2+(n.z-p.z)**2;
    if(d<distance&&(!from||index.clear(from,n))){best=i;distance=d}
   }
   if(best>=0&&distance<((ring+.5)*cell)**2)break;
   if(from&&ring>=3&&best<0)return -1;
  }
  return best;
 }
 return function route(a,b){
  if(index.clear(a,b))return [b];
  // Actual movement uses .28 clearance. A start only .29 from a wall must
  // be allowed to take its first outward step onto the clearance grid.
  let start=closest(a,a);if(start<0)start=closest(a);
  const goal=closest(b);if(start<0||goal<0)return [];
  const heap=[],prev=new Map(),cost=new Map([[start,0]]);
  const h=i=>Math.hypot(nodes[i].x-nodes[goal].x,nodes[i].z-nodes[goal].z);
  push(heap,{id:start,g:0,f:h(start)});
  while(heap.length){
   const {id:cur,g}=pop(heap);if(g!==cost.get(cur))continue;if(cur===goal)break;
   for(const [dx,dz] of steps){
    const x=cur%cols+dx,z=Math.floor(cur/cols)+dz;
    if(x<0||z<0||x>=cols||z>=rows)continue;
    const i=z*cols+x;if(!open[i])continue;
    const next=g+cell*(dx&&dz?Math.SQRT2:1);
    if(next>=(cost.get(i)??Infinity)||!index.clear(nodes[cur],nodes[i]))continue;
    cost.set(i,next);prev.set(i,cur);push(heap,{id:i,g:next,f:next+h(i)});
   }
  }
  if(start!==goal&&!prev.has(goal))return [];
  const raw=[];for(let i=goal;i!==start;i=prev.get(i))raw.push(nodes[i]);
  raw.push(nodes[start]);raw.reverse();if(index.clear(nodes[goal],b))raw.push(b);
  const result=[];let anchor=a;
  for(let i=0;i<raw.length;){let j=raw.length-1;while(j>i&&!index.clear(anchor,raw[j]))j--;result.push(raw[j]);anchor=raw[j];i=j+1}
  return result;
 }
}
