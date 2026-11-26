import * as T from 'three';

const up = new T.Vector3(0,1,0);
const localPoint = new T.Vector3();
const nearest = new T.Vector3();
const difference = new T.Vector3();

// The game clock supplies locomotion and clip time. Pausing or hit-stop freezes
// the pose, weapon sockets and collision sweep on exactly the same frame.
export class Motion {
 constructor(root,clips){
  this.root=root;
  this.mixer=new T.AnimationMixer(root);
  this.actions=new Map(clips.map(clip=>[clip.name,this.mixer.clipAction(clip)]));
  this.active=null;
  this.base=root.getObjectByName('BladeBase');
  this.tip=root.getObjectByName('BladeTip');
  this.feet=[root.getObjectByName('FootL'),root.getObjectByName('FootR')];
  this.stepPhase=null;
  this.layers=new Map();
  this.spine=root.getObjectByName('Body');
  this.authoredSpine=new T.Quaternion();
  this.hasOverlay=false;
  this.lean=new T.Vector2();
  this.posture=new T.Vector2();
  this.bend=new T.Vector2();
  this.bendAge=1;
  this.offset=new T.Quaternion();
  this.euler=new T.Euler();
  this.flashTime=0;
  const unique=new Map();
  root.traverse(mesh=>{
   if(!mesh.isMesh||!mesh.material.emissive||mesh.material.emissiveIntensity>1.5)return;
   if(!unique.has(mesh.material))unique.set(mesh.material,mesh.material.clone());
   mesh.material=unique.get(mesh.material);
  });
  this.materials=[...unique.values()].map(mat=>({mat,rest:mat.emissive.clone()}));
  this.play('Idle',{loop:true,fade:0});
 }
 layer(action,loop,restart=false){
  let row=this.layers.get(action);
  if(!row||restart){
   action.reset().setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);
   action.clampWhenFinished=!loop;
   action.setEffectiveWeight(row?.weight??0).play();
   if(!row){row={weight:0,target:0};this.layers.set(action,row)}
  }
  return row;
 }
 play(name,{loop=false,duration,fade=.065,restart=false}={}){
  const next=this.actions.get(name);if(!next||this.active===next&&!restart)return;
  for(const row of this.layers.values())row.target=0;
  this.layer(next,loop,restart).target=1;
  if(duration)next.setDuration(duration);else next.setEffectiveTimeScale(1);
  this.fade=fade;this.active=next;this.stepPhase=null;
  if(!fade)this.mix(0);
 }
 locomotion(speed,nominal){
  const run=this.actions.get('Run'),idle=this.actions.get('Idle');
  if(!run||!idle)return;
  const ratio=T.MathUtils.clamp(speed/nominal,0,1.25);
  const weight=T.MathUtils.smoothstep(ratio,.025,.58);
  for(const row of this.layers.values())row.target=0;
  if(weight<1)this.layer(idle,true).target=1-weight;
  if(weight>0){this.layer(run,true).target=weight;run.setEffectiveTimeScale(ratio)}
  this.active=weight>.5?run:idle;this.fade=.11;
  if(this.active===idle)this.stepPhase=null;
 }
 mix(dt){
  const amount=this.fade?1-Math.exp(-3*dt/this.fade):1;
  for(const [action,row] of this.layers){
   row.weight+=(row.target-row.weight)*amount;
   if(row.target===0&&row.weight<.0002){action.stop();this.layers.delete(action)}
   else action.setEffectiveWeight(row.weight);
  }
 }
 // Bend the torso away from the actual contact. Feet stay in the baked pose.
 recoil(dir,strength){
  const yaw=this.root.rotation.y,s=Math.sin(yaw),c=Math.cos(yaw);
  this.bend.set((dir.x*s+dir.y*c)*strength,-(dir.x*c-dir.y*s)*strength);
  this.bendAge=0;this.poseSpine();
 }
 poseSpine(){
  if(!this.spine)return;
  if(this.hasOverlay)this.spine.quaternion.copy(this.authoredSpine);
  else this.authoredSpine.copy(this.spine.quaternion);
  const impulse=this.bendAge<.32?Math.exp(-this.bendAge*12)*Math.cos(this.bendAge*12):0;
  this.euler.set(this.lean.x+this.bend.x*impulse,0,this.lean.y+this.bend.y*impulse);
  this.spine.quaternion.multiply(this.offset.setFromEuler(this.euler));this.hasOverlay=true;
 }
 update(dt){
  if(this.hasOverlay){this.spine.quaternion.copy(this.authoredSpine);this.hasOverlay=false}
  this.mix(dt);
  this.mixer.update(dt);
  this.lean.lerp(this.posture,1-Math.exp(-dt*14));this.posture.set(0,0);
  this.bendAge+=dt;this.poseSpine();
  if(this.flashTime>0){
   this.flashTime=Math.max(0,this.flashTime-dt);
   const strength=(this.flashTime/this.flashLength)**1.6;
   for(const {mat,rest} of this.materials)mat.emissive.copy(this.flashColor).multiplyScalar(strength).add(rest);
  }
 }
 flash(color,strength){
  this.flashTime=this.flashLength=.11;
  this.flashColor=new T.Color(color).multiplyScalar(strength);
  for(const {mat,rest} of this.materials)mat.emissive.copy(rest).add(this.flashColor);
 }
 blade(hilt,tip){this.base.getWorldPosition(hilt);this.tip.getWorldPosition(tip)}
 plantedFoot(){
  if(this.active?.getClip().name!=='Run')return null;
  const phase=this.active.time/this.active.getClip().duration,previous=this.stepPhase;this.stepPhase=phase;
  if(previous===null)return null;
  const foot=phase<previous?this.feet[0]:previous<.5&&phase>=.5?this.feet[1]:null;
  return foot?.getWorldPosition(new T.Vector3())??null;
 }
 reset(){
  if(this.hasOverlay){this.spine.quaternion.copy(this.authoredSpine);this.hasOverlay=false}
  this.mixer.stopAllAction();this.layers.clear();this.active=null;this.flashTime=0;
  this.lean.set(0,0);this.posture.set(0,0);this.bendAge=1;
  for(const {mat,rest} of this.materials)mat.emissive.copy(rest);
  this.play('Idle',{loop:true,fade:0});this.mixer.update(0);
 }
 dispose(){this.mixer.stopAllAction();this.mixer.uncacheRoot(this.root);for(const {mat} of this.materials)mat.dispose()}
}

function testSegment(a,b,target,low,high){
 const dx=b.x-a.x,dz=b.z-a.z;
 const t=T.MathUtils.clamp(((target.x-a.x)*dx+(target.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
 localPoint.lerpVectors(a,b,t);
 if(localPoint.y<low||localPoint.y>high)return Infinity;
 return (localPoint.x-target.x)**2+(localPoint.z-target.z)**2;
}
// Sweep both long edges, the tip, and the diagonal through the swept surface.
// The slightly generous radius accounts for the pixel silhouette and one tick.
export function bladeContact(oldBase,oldTip,base,tip,enemy){
 const pos=enemy.obj.position,height=enemy.boss?3.1:1.65;
 let best=Infinity;
 const sample=(a,b)=>{const d=testSegment(a,b,pos,.12,height+.1);if(d<best){best=d;nearest.copy(localPoint)}};
 sample(base,tip);sample(oldBase,oldTip);sample(oldTip,tip);sample(oldBase,tip);sample(oldTip,base);
 const radius=enemy.boss?.79:.57;
 if(best>radius*radius)return null;
 difference.copy(nearest).sub(pos);difference.y=0;
 if(difference.lengthSq()>.00001)difference.normalize().multiplyScalar(Math.min(Math.sqrt(best),radius*.73));
 return pos.clone().add(difference).addScaledVector(up,Math.max(.26,nearest.y));
}

// A thrust earns tip credit only when the target lies in the outer third of
// the blade on the ground plane. A nearby target touching the haft gives none.
export function distalContact(base,tip,target){
 const x=tip.x-base.x,z=tip.z-base.z,length=x*x+z*z;
 return length>.04&&((target.x-base.x)*x+(target.z-base.z)*z)>=length*.67;
}

