import * as T from 'three';
import {equipHeroModel} from './armory-visual.js';

const bindings = new WeakMap();
const holdOffset = new T.Vector3(-.003,-.048,.022);
const heldAxis = new T.Vector3(-.34,-.34,.66).normalize();
const up = new T.Vector3(0,1,0);
const forward = new T.Vector3(0,0,1);
const side = new T.Vector3(1,0,0);
const clamp = T.MathUtils.clamp;
const ease = x => {const u=clamp(x,0,1);return u*u*(3-2*u)};
const poses = Object.freeze({
  blade:['melee','sword'],knife:['melee','sword'],axe:['melee','axe'],hammer:['melee','axe'],
  pole:['melee','glaive'],bow:['bow','glaive'],staff:['cast','glaive'],scepter:['cast','sword']
});

export function expeditionWeaponProfile(base) {
  const profile=poses[base?.family];
  if(!profile)throw new Error('未知远征武器类别');
  return {mode:profile[0],moveset:profile[1],release:profile[0]==='bow'?.48:profile[0]==='cast'?.52:null};
}

function facing(dir,vertical) {
  const z=dir.clone().normalize(),x=new T.Vector3().crossVectors(vertical,z);
  if(x.lengthSq()<.00001)x.copy(side).addScaledVector(z,-side.dot(z));
  if(x.lengthSq()<.00001)x.copy(forward).addScaledVector(z,-forward.dot(z));
  x.normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,new T.Vector3().crossVectors(z,x),z));
}

function restorePose(binding) {
  for(const [node,entry] of binding.overrides){
    // The mixer may already have written the next authored frame.
    if(1-Math.abs(node.quaternion.dot(entry.applied))<1e-9)node.quaternion.copy(entry.authored);
  }
  binding.overrides.clear();
}

function joint(binding,node,q) {
  let entry=binding.overrides.get(node);
  if(!entry){entry={authored:node.quaternion.clone(),applied:new T.Quaternion()};binding.overrides.set(node,entry)}
  node.quaternion.copy(q).normalize();entry.applied.copy(node.quaternion);
  node.updateWorldMatrix(true,false);
}

function worldOrient(binding,node,q) {
  joint(binding,node,node.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
}

function reach(binding,arm,target,pole) {
  const [upper,lower,hand]=arm;
  const at=upper.getWorldPosition(new T.Vector3());
  const axis=target.clone().sub(at);const requested=axis.length();
  if(requested<.0001)return;
  axis.multiplyScalar(1/requested);
  const scale=Math.abs(upper.getWorldScale(new T.Vector3()).x);
  const a=lower.position.length()*scale,b=hand.position.length()*scale;
  const dist=clamp(requested,Math.abs(a-b)+.0001,a+b-.0001);
  const h=(a*a-b*b+dist*dist)/(2*dist);
  const bend=pole.clone().addScaledVector(axis,-axis.dot(pole));
  if(bend.lengthSq()<.00001)bend.copy(up).cross(axis);
  const elbow=at.clone().addScaledVector(axis,h).addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,a*a-h*h)));
  const inverse=upper.parent.getWorldQuaternion(new T.Quaternion()).invert();
  const ray=elbow.clone().sub(at).applyQuaternion(inverse).normalize();
  joint(binding,upper,new T.Quaternion().setFromUnitVectors(lower.position.clone().normalize(),ray));
  const lowerRay=at.addScaledVector(axis,dist).sub(elbow).applyQuaternion(upper.getWorldQuaternion(inverse).invert()).normalize();
  joint(binding,lower,new T.Quaternion().setFromUnitVectors(hand.position.clone().normalize(),lowerRay));
}

function placeModel(binding,world) {
  binding.model.quaternion.copy(binding.model.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world));
  binding.model.updateWorldMatrix(true,true);
}

function point(root,x,y,z) {
  return root.localToWorld(new T.Vector3(x,y,z));
}

function linkSocket(node,to) {
  to.add(node);node.position.set(0,0,0);node.quaternion.identity();node.scale.setScalar(1);
}

function originalLoadout(root) {
  const active=n=>{const p=root.getObjectByName(n);return p?.visible&&p.scale.lengthSq()>.01};
  return {
    weapon:active('WeaponAxe')?'axe':active('WeaponGlaive')?'glaive':'sword',
    vocation:active('LighterHood')?'lighter':'knight'
  };
}

function makeString(binding) {
  const positions=new Float32Array(9);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
  const mat=new T.LineBasicMaterial({color:0xd8c799,toneMapped:false});
  const line=new T.Line(geometry,mat);line.name='DrawnCord';line.frustumCulled=false;
  binding.model.add(line);binding.cord=line;
}

/** Attach one gallery GLB root to an existing animated hero instance. */
export function equipExpeditionWeapon(root,library,base,vocationId) {
  if(!root?.isObject3D)throw new TypeError('装备武器需要角色模型');
  const source=(library?.scene??library)?.getObjectByName(base?.model);
  if(!source)throw new Error('缺少武器模型 '+String(base?.model));
  const profile=expeditionWeaponProfile(base),previous=bindings.get(root);
  const original=previous?.original??originalLoadout(root);
  const vocation=vocationId??previous?.vocation??original.vocation;
  if(previous?.base===base&&previous.vocation===vocation)return previous;
  const left=['ArmL','ElbowL','HandL'].map(n=>root.getObjectByName(n));
  const right=['ArmR','ElbowR','HandR'].map(n=>root.getObjectByName(n));
  const oldBase=root.getObjectByName('BladeBase'),oldTip=root.getObjectByName('BladeTip');
  if([...left,...right,oldBase,oldTip].some(n=>!n))throw new Error('角色缺少装备关节');
  const model=source.clone(true);
  model.position.copy(holdOffset);model.quaternion.identity();model.scale.setScalar(1);
  const socket=key=>model.getObjectByName(base.model+'_'+key);
  const baseSocket=socket('Base'),tipSocket=socket('Tip'),muzzle=socket('Muzzle');
  if(!baseSocket||!tipSocket||!muzzle||!socket('Support')||!socket('Aim'))throw new Error('武器挂点不全 '+base.model);
  if(previous)clearExpeditionWeapon(root,original.weapon,vocation);
  equipHeroModel(root,'sword',vocation);
  for(const name of ['WeaponSword','WeaponAxe','WeaponGlaive'])root.getObjectByName(name).visible=false;
  const hand=profile.mode==='bow'?left[2]:right[2];
  hand.add(model);
  model.quaternion.copy(facing(heldAxis,up));
  linkSocket(oldBase,baseSocket);linkSocket(oldTip,tipSocket);
  const binding={...profile,root,model,base,vocation,original,left,right,baseSocket,tipSocket,muzzle,
    aim:socket('Aim'),support:socket('Support'),overrides:new Map(),lamp:root.getObjectByName('Lantern')};
  binding.oldLampVisible=binding.lamp?.visible;
  if(base.handed===2&&binding.lamp){
    const hip=root.getObjectByName('Hips');
    if(hip){
      const lantern=binding.lamp.clone(true);
      // A named duplicate would compete with the authored lamp's animation tracks.
      lantern.traverse((p)=>{p.name='Belt_'+p.name});
      lantern.visible=true;lantern.position.set(.243,.144,-.050);lantern.quaternion.identity();
      lantern.scale.setScalar(.86);hip.add(lantern);binding.beltLantern=lantern;
      binding.lamp.visible=false;
    }
  }
  if(profile.mode==='bow'){
    for(const [name,key] of Object.entries({upper:'UpperLimb',lower:'LowerLimb',top:'StringTop',bottom:'StringBottom',
                                           nock:'Nock',arrow:'Arrow',staticString:'RestString'}))binding[name]=socket(key);
    binding.staticString.visible=false;
    // Bind the endpoints to the bending meshes; their coordinates already share the grip origin.
    binding.upper.add(binding.top);binding.lower.add(binding.bottom);
    binding.nockRest=binding.nock.position.clone();makeString(binding);
  }
  if(profile.mode==='cast'){
    binding.core=socket('Core');
    if(binding.core?.isMesh){
      binding.coreMaterial=binding.core.material.clone();binding.core.material=binding.coreMaterial;
      binding.coreMaterial.emissive.setHex(base.family==='staff'?0x70a6ac:0xddab64);
    }
  }
  bindings.set(root,binding);
  setExpeditionWeaponPhase(binding,0,false);
  return binding;
}

/** Restore the chapter weapon and preserve the BladeBase/BladeTip object identity. */
export function clearExpeditionWeapon(root,weaponId,vocationId) {
  const b=bindings.get(root);
  if(!b)return;
  restorePose(b);
  equipHeroModel(root,weaponId??b.original.weapon,vocationId??b.vocation);
  if(b.lamp)b.lamp.visible=b.oldLampVisible;
  b.beltLantern?.removeFromParent();b.model.removeFromParent();
  if(b.cord){b.cord.geometry.dispose();b.cord.material.dispose()}
  b.coreMaterial?.dispose();bindings.delete(root);root.updateWorldMatrix(true,true);
}

function updateBow(b,phase,active,direction,qRoot,vertical) {
  const u=b.release,draw=active?(phase<u?ease(phase/u):.09*(1-ease((phase-u)/.075))):0;
  const raised=active?ease(phase/.19)*(1-ease((phase-.73)/.27)):0;
  const pole=side.clone().applyQuaternion(qRoot);
  if(raised>0){
    const wrist=b.left[2].getWorldPosition(new T.Vector3()).lerp(point(b.root,.105,1.19+.11*draw,.30+.22*draw),raised);
    reach(b,b.left,wrist,pole);
  }
  placeModel(b,facing(direction,vertical));
  b.upper.rotation.x=-.116*draw;b.lower.rotation.x=.116*draw;
  b.nock.position.copy(b.nockRest);b.nock.position.z-=.30*draw;
  b.arrow.position.z=-.30*draw;b.arrow.visible=active&&phase<u;
  if(raised>.001){
    const grip=b.nock.getWorldPosition(new T.Vector3());
    const hand=b.right[2].getWorldPosition(new T.Vector3()).lerp(grip,raised*(1-ease((phase-u)/.18)));
    reach(b,b.right,hand,pole.negate());
  }
  b.model.updateWorldMatrix(true,true);
  const attr=b.cord.geometry.getAttribute('position');
  [b.top,b.nock,b.bottom].forEach((n,i)=>{
    const at=b.model.worldToLocal(n.getWorldPosition(new T.Vector3()));
    attr.setXYZ(i,at.x,at.y,at.z);
  });attr.needsUpdate=true;
}

function supportHand(b,qRoot) {
  const pole=side.clone().applyQuaternion(qRoot);
  const wrist=b.right[2],start=wrist.getWorldPosition(new T.Vector3()),orient=wrist.getWorldQuaternion(new T.Quaternion());
  const target=b.support.getWorldPosition(new T.Vector3()),shoulder=b.left[0].getWorldPosition(new T.Vector3());
  const dist=target.distanceTo(shoulder);
  if(dist>.395&&b.mode==='melee'){
    const offset=shoulder.sub(target).normalize().multiplyScalar(Math.min(.18,dist-.395));
    reach(b,b.right,start.add(offset),pole.clone().negate());worldOrient(b,wrist,orient);
    b.model.updateWorldMatrix(true,true);
  }
  reach(b,b.left,b.support.getWorldPosition(new T.Vector3()),pole);
}

/**
 * Call immediately after Motion.update() and before sampling impact or projectile sockets.
 * phase is normalized 0..1. An optional world-space direction aims the ranged launcher.
 */
export function setExpeditionWeaponPhase(binding,phase=0,attacking=false,aimDirection) {
  const b=binding;
  if(!b||bindings.get(b.root)!==b)return;
  restorePose(b);b.root.updateWorldMatrix(true,true);
  const qRoot=b.root.getWorldQuaternion(new T.Quaternion()),vertical=up.clone().applyQuaternion(qRoot);
  const direction=aimDirection?.isVector3&&aimDirection.lengthSq()>.00001?
    aimDirection.clone().normalize():forward.clone().applyQuaternion(qRoot);
  const p=clamp(Number.isFinite(phase)?phase:0,0,1);
  if(b.mode==='bow')updateBow(b,p,attacking,direction,qRoot,vertical);
  else if(b.mode==='cast'){
    const charge=attacking?ease(p/b.release)*(1-ease((p-b.release)/.29)):0;
    const pitch=b.base.family==='staff'?.23:.43;
    const axis=vertical.clone().lerp(direction,pitch+.50*charge).normalize();
    placeModel(b,facing(axis,vertical));
    if(b.core){
      b.core.scale.setScalar(1+.19*charge);
      if(b.coreMaterial)b.coreMaterial.emissiveIntensity=.18+1.28*charge;
    }
    if(b.base.handed===2)supportHand(b,qRoot);
  }else if(b.base.handed===2)supportHand(b,qRoot);
  if(b.mode!=='melee'){
    const target=b.muzzle.getWorldPosition(new T.Vector3()).addScaledVector(direction,.35);
    b.aim.position.copy(b.aim.parent.worldToLocal(target));
  }
  b.root.updateWorldMatrix(true,true);
}
