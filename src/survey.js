import frontier from './frontier-data.json';

export class Survey {
 constructor(progress,map){
  this.progress=progress;this.cellSize=4;this.key='blackrain.survey.'+(map?.id??'moor')+'.v1';
  const b=this.bounds=map?.bounds??frontier.bounds;
  this.originX=b.minX;this.originZ=b.minZ;
  this.cols=Math.ceil((b.maxX-b.minX)/this.cellSize);this.rows=Math.ceil((b.maxZ-b.minZ)/this.cellSize);
  this.cells=new Uint8Array(this.cols*this.rows);this.count=0;this.revision=0;this.lastCell=-1;
  this.storage=null;try{this.storage=window.localStorage;this.merge(this.storage.getItem(this.key))}catch{}
  window.addEventListener('storage',e=>{if(e.key===this.key)this.merge(e.newValue)});
 }
 get percent(){return Math.round(this.count*100/this.cells.length)}
 unlocked(id){return this.progress.state.stones.includes(id)}
 mark(i){if(this.cells[i])return false;this.cells[i]=1;this.count++;this.revision++;return true}
 merge(raw){
  if(typeof raw!=='string'||raw.length!==Math.ceil(this.cells.length/4)||!/^[0-9a-f]+$/.test(raw))return;
  for(let n=0;n<raw.length;n++){const mask=parseInt(raw[n],16);
   for(let bit=0;bit<4&&n*4+bit<this.cells.length;bit++)if(mask&(1<<bit))this.mark(n*4+bit);
  }
 }
 seen(x,z){
  const b=this.bounds;if(x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ)return false;
  const col=Math.min(this.cols-1,Math.floor((x-this.originX)/this.cellSize));
  const row=Math.min(this.rows-1,Math.floor((z-this.originZ)/this.cellSize));
  return !!this.cells[row*this.cols+col];
 }
 reveal(x,z){
  const col=Math.min(this.cols-1,Math.max(0,Math.floor((x-this.originX)/this.cellSize)));
  const row=Math.min(this.rows-1,Math.max(0,Math.floor((z-this.originZ)/this.cellSize))),id=row*this.cols+col;
  if(id===this.lastCell)return;this.lastCell=id;
  const before=this.count;
  for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
   if(dx*dx+dz*dz>5||col+dx<0||col+dx>=this.cols||row+dz<0||row+dz>=this.rows)continue;
   this.mark((row+dz)*this.cols+col+dx);
  }
  if(this.count===before||!this.storage)return;
  try{
   this.merge(this.storage.getItem(this.key));let packed='';
   for(let i=0;i<this.cells.length;i+=4)packed+=((this.cells[i])|(this.cells[i+1]<<1)|(this.cells[i+2]<<2)|(this.cells[i+3]<<3)).toString(16);
   this.storage.setItem(this.key,packed);
  }catch{this.storage=null}
 }
}
