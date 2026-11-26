import * as T from 'three';
export class Effects{
 constructor(scene){this.scene=scene;this.items=[]}
 add(geo,color,x,z,life,{y=.07,opacity=.8,angle=0,grow=0,tilt=0}={}){const mat=new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});const o=new T.Mesh(geo,mat);o.rotation.order='YXZ';o.rotation.y=angle;o.rotation.x=-Math.PI/2+tilt;o.position.set(x,y,z);this.scene.add(o);this.items.push({o,life,max:life,opacity,grow});return o}
 ring(x,z,r,color,d=.55,grow=.4){return this.add(new T.RingGeometry(r*.945,r,40),color,x,z,d,{grow})}
 burst(pos){for(let i=0;i<3;i++)this.ring(pos.x,pos.z,1.05+i*.55,0xffb25b,.42+i*.06,1.2)}
 warn(start,dir,len,boss,life){const wide=boss?.64:.38,first=this.items.length;
  const mesh=this.add(new T.PlaneGeometry(wide*2,len),boss?0x7fc4c5:0xd7945d,start.x+dir.x*len/2,start.z+dir.z*len/2,life,{angle:Math.atan2(dir.x,dir.z),opacity:.25});mesh.renderOrder=1;
  for(let k=1;k<=3;k++){const d=len*k/3;this.add(new T.RingGeometry(wide*.8,wide,14,1,-.9,1.8),boss?0xd0ffed:0xfbc188,start.x+dir.x*d,start.z+dir.z*d,life,{angle:Math.atan2(dir.x,dir.z)+Math.PI/2,opacity:.88})}
  return this.items.slice(first)}
 cancel(effects){for(const e of effects){e.life=0;e.o.visible=false}}
 tick(dt){for(let i=this.items.length-1;i>=0;i--){const e=this.items[i];e.life-=dt;if(e.life<=0){this.scene.remove(e.o);e.o.geometry.dispose();e.o.material.dispose();this.items.splice(i,1)}else{const f=1-e.life/e.max;e.o.scale.setScalar(1+f*e.grow);e.o.material.opacity=e.opacity*(1-f*.9)}}}
 clear(){this.tick(999)}
}

