import {rollLoot,describeItem,QUALITY} from './reliquary.js';

const order=['normal','magic','rare','crafted','set','unique'];
export class GroundLabels{
 constructor(container,button,pick){
  this.container=container;this.button=button;this.pick=pick;this.markers=[];this.on=false;this.held=false;
  button.onclick=()=>{this.on=!this.on;button.setAttribute('aria-pressed',String(this.on));document.getElementById('world').focus()};
 }
 replace(drops,gear){
  this.container.replaceChildren();
  this.markers=drops.map(drop=>{
   const items=rollLoot({...drop,seed:drop.key});
   const item=items.reduce((best,i)=>order.indexOf(i.quality)>order.indexOf(best.quality)?i:best,items[0]);
   const name=describeItem(item,gear).name,color=QUALITY[item.quality].color;
   const node=document.createElement('button');node.type='button';node.className='ground-item';
   node.textContent=name+(items.length>1?' +'+(items.length-1):'');node.hidden=true;
   const marker={id:drop.key,x:drop.x,z:drop.z,type:'drop',name,action:'拾取'+name,height:.55,node,color};
   node.ariaLabel='拾取'+name;node.onclick=()=>this.pick(marker);this.container.append(node);return marker;
  });
  return this.markers;
 }
 paint(world,hero,active){
  const near=this.markers.map(m=>({m,d:Math.hypot(m.x-hero.position.x,m.z-hero.position.z)})).filter(v=>v.d<14).sort((a,b)=>a.d-b.d).slice(0,8);
  this.container.hidden=!active||!(this.on||this.held);
  const placed=[];
  for(const {m} of this.container.hidden?[]:near){
   const p=world.project({x:m.x,y:.78,z:m.z});let {x,y}=p;
   if(x<12||x>innerWidth-12||y<24||y>innerHeight-45)continue;
   x=Math.max(73,Math.min(innerWidth-73,x));
   while(placed.some(box=>Math.abs(box.labelX-x)<142&&Math.abs(box.labelY-y)<23))y-=24;
   if(y<24)continue;
   m.labelX=x;m.labelY=y;m.labelWidth=Math.min(162,m.node.textContent.length*13+14);placed.push(m);
   m.node.style.left=x+'px';m.node.style.top=y+'px';m.node.style.width=m.labelWidth+'px';
  }
  for(const m of this.markers)m.node.hidden=!placed.includes(m);
  return {available:active&&near.length>0,labels:placed};
 }
}
