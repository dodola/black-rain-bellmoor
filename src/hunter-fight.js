import * as T from 'three';

export const HUNTER_STANCE = 7;
const moves={
 sweep:{wind:.56,clip:.58,contact:.14,end:.30,range:1.65,halfAngle:Math.PI*50/180,halfWidth:0,step:0,damage:10},
 chop:{wind:.74,clip:.65,contact:.18,end:.28,range:1.72,halfAngle:0,halfWidth:.40,step:.76,damage:22}
};
const clamp=T.MathUtils.clamp;
const facing=new T.Vector2(),delta=new T.Vector2();
const bladeTip=new T.Vector3();
const angleBetween=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

export function readyHunter(e){
 e.state='guard';e.timer=.68;e.stance=HUNTER_STANCE;e.move=null;e.verse=0;
 e.anim.play('Guard',{loop:true,fade:.08});
}

// Called once for each distinct melee contact. A turned back never catches the blade.
export function hunterDefense(e,hero,weapon,finisher,bonus,tells){
 const guarding=e.state==='guard'||e.state==='chase';
 facing.set(Math.sin(e.obj.rotation.y),Math.cos(e.obj.rotation.y));
 delta.set(hero.position.x-e.obj.position.x,hero.position.z-e.obj.position.z).normalize();
 const blocked=guarding&&facing.dot(delta)>.30;
 if(e.state==='postureBreak'||e.state==='pullout')return {blocked:false,broken:false,loss:0};
 const pressure=(weapon==='axe'?4:1)+(finisher?1+bonus:0);
 const before=e.stance;
 e.stance=Math.max(0,before-pressure);
 const broken=e.stance===0;
 if(broken){
  e.state='postureBreak';e.timer=1.42;e.knock.set(0,0);tells.clear();
  e.anim.play('Stagger',{duration:.58,fade:.03,restart:true});
 }
 return {blocked,broken,loss:before-e.stance};
}

function beginMove(e,world,dir,tells,note){
 e.move=e.verse++%2===0?'sweep':'chop';
 const m=moves[e.move],p=e.obj.position;
 e.state='wind';e.elapsed=0;e.dir.copy(dir);e.hit=false;e.connected=false;e.touched=false;e.logged=false;
 e.base=p.clone();e.end=p.clone();
 // Probe the actual walkable stride, including walls. The preview uses the reachable length.
 for(let i=0;i<8;i++)world.walk(e.end,dir.x*m.step/8,dir.y*m.step/8);
 e.travel=clamp((e.end.x-p.x)*dir.x+(e.end.z-p.z)*dir.y,0,m.step);
 e.walked=0;e.knock.set(0,0);
 e.anim.play(e.move==='sweep'?'SweepWind':'ChopWind',{duration:m.wind,fade:.065,restart:true});
 tells.wind(p,dir,e.move,{...m,step:e.travel});
 note('huntWind',{move:e.move,range:m.range,step:e.travel,wind:m.wind});
}

function connect(e,hero,hit,previous,current){
 const m=moves[e.move],p=e.obj.position;
 delta.set(hero.position.x-p.x,hero.position.z-p.z);
 const distance=delta.length(),along=delta.dot(e.dir),side=Math.abs(delta.cross(e.dir));
 const target=Math.atan2(delta.x,delta.y),swept=angleBetween(previous,current);
 const radial=angleBetween(previous,target)*Math.sign(swept||1);
 const margin=Math.atan2(.28,Math.max(.3,distance));
 const inside=e.move==='sweep'
  ? distance<=m.range&&along>=distance*Math.cos(m.halfAngle)&&radial>=-margin&&radial<=Math.abs(swept)+margin
  : along>=-.16&&along<=m.range&&side<=m.halfWidth;
 if(inside){e.touched=true;e.connected=hit(e,m.damage)}
}

export function stepHunter(e,dt,{hero,world,tells,approach,face,hit,note,audio}){
 const p=e.obj.position;
 const dir=new T.Vector2(hero.position.x-p.x,hero.position.z-p.z);
 const distance=dir.length();if(distance>.0001)dir.divideScalar(distance);else dir.copy(e.dir);
 if(e.state==='guard'||e.state==='chase'){
  face(e.obj,dir,dt);e.timer=Math.max(0,e.timer-dt);
  const threshold=e.verse%2===0?2.12:2.8;
  if(distance>threshold){
   e.state='chase';approach(e,dir,dt,e.speed);
  }else{
   if(e.state!=='guard'){e.state='guard';e.anim.play('Guard',{loop:true,fade:.11})}
   if(e.timer===0){beginMove(e,world,dir,tells,note);if(e.move==='chop')audio('warn')}
  }
 }else if(e.state==='wind'){
  const m=moves[e.move];e.elapsed+=dt;face(e.obj,e.dir,dt);
  tells.update(clamp(e.elapsed/m.wind,0,1));
  if(e.elapsed>=m.wind){
   e.state='smash';e.elapsed=0;e.bladeYaw=null;
   e.anim.play(e.move==='sweep'?'Sweep':'Chop',{duration:m.clip,fade:.025,restart:true});
  }
 }else if(e.state==='smash'){
  const m=moves[e.move];e.elapsed+=dt;
  if(!e.hit){
   const t=clamp(e.elapsed/m.contact,0,1),land=e.travel*t*t*(3-2*t);
   world.walk(p,e.dir.x*(land-e.walked),e.dir.y*(land-e.walked));e.walked=land;
   if(e.elapsed>=m.contact){e.hit=true;tells.strike(p,e.dir,e.move);audio(e.move==='chop'?'bellSlam':'slashB')}
  }else tells.update(clamp((e.elapsed-m.contact)/.25,0,1));
  e.anim.update(dt);
  e.anim.tip.getWorldPosition(bladeTip);
  const yaw=Math.atan2(bladeTip.x-p.x,bladeTip.z-p.z);
  if(!e.touched&&e.elapsed>=m.contact&&e.elapsed<=m.end+.0001)connect(e,hero,hit,e.bladeYaw??yaw,yaw);
  e.bladeYaw=yaw;
  if(!e.logged&&e.elapsed>=m.end){
   e.logged=true;note('huntStrike',{move:e.move,hit:e.connected,inside:e.touched,distance,range:m.range});
  }
  if(e.elapsed>=m.clip){
   tells.clear();
   const embedded=e.move==='chop'&&!e.connected;
   e.state=embedded?'pullout':'recover';e.timer=embedded?1.28:e.move==='sweep'?.30:.45;
   e.anim.play(embedded?'Pullout':'Guard',{duration:e.timer,fade:.055,restart:true});
   if(embedded)note('huntOpening',{duration:e.timer});
  }
  return;
 }else{
  e.timer-=dt;
  if(e.timer<=0){
   if(e.state==='postureBreak')e.stance=HUNTER_STANCE;
   e.state='guard';e.timer=.72;e.anim.play('Guard',{loop:true,fade:.12,restart:true});
  }
 }
 e.anim.update(dt);
}
