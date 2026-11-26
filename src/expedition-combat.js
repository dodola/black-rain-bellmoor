import {Vector2,Vector3} from 'three';

const along=(from,to)=>new Vector2(to.x-from.x,to.z-from.z).normalize();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const center=p=>new Vector3(p.x,.9,p.z);
export class FieldCombat {
 constructor(vfx){this.vfx=vfx;this.shots=[]}
 reset(){this.shots.length=0;this.vfx.reset()}
 shoot(kind,from,direction,range,damage){
  const pos=new Vector3(from.x,from.y??.9,from.z),speed=kind==='arrow'?17:12,vec=new Vector3(direction.x,0,direction.y);
  const end=pos.clone().addScaledVector(vec,range),flight=this.vfx.cast(kind,pos,end,{duration:range/speed});
  this.shots.push({kind,pos,vec,left:range,speed,damage,flight});
 }
 update(dt,foes,hit,clear){
  this.vfx.update(dt);
  for(let i=this.shots.length-1;i>=0;i--){
   const shot=this.shots[i],length=Math.min(shot.left,dt*shot.speed),end=shot.pos.clone().addScaledVector(shot.vec,length);
   let enemy=null,first=Infinity;
   for(const e of foes){
    if(e.dead)continue;const p=e.obj.position,dx=p.x-shot.pos.x,dz=p.z-shot.pos.z;
    const t=Math.max(0,Math.min(length,dx*shot.vec.x+dz*shot.vec.z));
    if(t<first&&(dx-shot.vec.x*t)**2+(dz-shot.vec.z*t)**2<(e.boss?.78:.57)**2){enemy=e;first=t}
   }
   const dest=enemy?shot.pos.clone().addScaledVector(shot.vec,first):end;
   if(!clear(shot.pos,dest)){shot.flight.active=shot.flight.mesh.visible=false;this.shots.splice(i,1);continue}
   if(enemy){shot.flight.active=shot.flight.mesh.visible=false;this.vfx.impact(shot.kind,center(enemy.obj.position));hit(enemy,shot.damage,new Vector2(shot.vec.x,shot.vec.z),false,shot.kind==='bolt');this.shots.splice(i,1);continue}
   shot.pos.copy(end);shot.left-=length;if(shot.left<=.001)this.shots.splice(i,1);
  }
 }
 talent(skill,{hero,a,foes,stats,world,target,aim,hit}){
  const origin=hero.position.clone(),direction=new Vector2(Math.sin(hero.rotation.y),Math.cos(hero.rotation.y));
  const alive=foes.filter(e=>!e.dead).sort((l,r)=>distance(origin,l.obj.position)-distance(origin,r.obj.position));
  if(aim){
   const bearing=along(origin,aim);
   if(bearing.lengthSq()){direction.copy(bearing);hero.rotation.y=Math.atan2(direction.x,direction.y)}
  }
  const physical=skill.mode==='rush'||skill.mode==='cleave';
  const damage=Math.round((skill.power+(physical?(stats.damage||0)*.5:0))*(physical?stats.melee:stats.magic));
  if(skill.mode==='heal'){
   a.hp=Math.min(a.maxHp,a.hp+damage);this.vfx.cast('ward',origin,origin,{radius:1.45});return 0;
  }
  if(skill.mode==='chain'){
   const candidates=alive.filter(e=>distance(origin,e.obj.position)<=skill.range&&world.clearShot(origin,e.obj.position));
   const first=candidates.includes(target)?target:candidates.find(e=>!aim||along(origin,e.obj.position).dot(direction)>.84);
   let p=origin,targets=0;const left=new Set(alive);
   while(targets<skill.targets){
    const next=targets===0?first:[...left].filter(e=>distance(p,e.obj.position)<skill.range).sort((l,r)=>distance(p,l.obj.position)-distance(p,r.obj.position))[0];
    if(!next)break;left.delete(next);const end=next.obj.position.clone();this.vfx.cast('chain',center(p),center(end));hit(next,Math.round(damage*(1-targets*.09)),along(p,end),false,true);p=end;targets++;
   }
   if(!targets)this.vfx.cast('chain',center(origin),new Vector3(origin.x+direction.x*2,.5,origin.z+direction.y*2));
   return targets;
  }
  let end=origin;
  if(skill.mode==='rush'){
   for(let i=0;i<24;i++)world.walk(hero.position,direction.x*skill.range/24,direction.y*skill.range/24);
   end=hero.position.clone();this.vfx.cast('lunge',center(origin),center(end));a.immune=.24;
  }else if(skill.mode==='cleave'){
   this.vfx.cast('lunge',center(origin),new Vector3(origin.x+direction.x*skill.range,.6,origin.z+direction.y*skill.range));
  }else this.vfx.cast(skill.mode==='frost'?'ward':'nova',origin,origin,{radius:skill.range});
  let hits=0;
  for(const e of alive){
   const p=e.obj.position,dx=p.x-origin.x,dz=p.z-origin.z,dist=Math.hypot(dx,dz);
   if(skill.mode==='rush'){
    const projection=Math.max(0,Math.min(distance(origin,end),dx*direction.x+dz*direction.y));
    if(Math.hypot(dx-projection*direction.x,dz-projection*direction.y)>1.45)continue;
   }else if(dist>skill.range||skill.mode==='cleave'&&dist>.2&&(dx*direction.x+dz*direction.y)/dist<.16)continue;
   if(skill.mode==='frost'){e.slow=skill.duration;e.slowFraction=skill.slow}
   this.vfx.impact(physical?'lunge':skill.mode==='frost'?'bolt':'nova',center(p));hit(e,damage,along(origin,p),physical,!physical);hits++;
  }
  return hits;
 }
}
