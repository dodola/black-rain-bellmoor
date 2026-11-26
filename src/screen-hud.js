import * as T from 'three';
import {drawIcon} from './icons.js';
import {drawVial,drawWeatherGlyph} from './hud-art.js';
import {drawMap} from './ui.js';
import {drawFieldMap} from './field-map.js';
import {renderWeaponIcon} from './expedition-weapon-icons.js';
import {hudPalette} from './hud-palette.js';

const {ink,soft:faded,serif,sans}=hudPalette;
const round=Math.round;
const clamp01=value=>Math.max(0,Math.min(1,value));
const quad=new T.PlaneGeometry(1,1);

function place(mesh,x,y,w,h){
 mesh.position.set(round(x)+w/2,-round(y)-h/2,0);
 mesh.scale.set(w,h,1);
}
function plane(scene,color,order,map=null){
 const mat=new T.MeshBasicMaterial({color,map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
 const mesh=new T.Mesh(quad,mat);
 mesh.renderOrder=order;mesh.frustumCulled=false;scene.add(mesh);return mesh;
}
function image(scene,w,h,order){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 function makeTexture(){
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.minFilter=texture.magFilter=T.NearestFilter;texture.generateMipmaps=false;
  return texture;
 }
 const texture=makeTexture();
 return {canvas,texture,mesh:plane(scene,0xffffff,order,texture),resize(width,height){
  if(canvas.width===width&&canvas.height===height)return;
  canvas.width=width;canvas.height=height;this.texture.dispose();
  this.texture=makeTexture();this.mesh.material.map=this.texture;
 }};
}
function cutPlate(scene,order){
 const geometry=new T.BufferGeometry();
 const positions=new Float32Array(24);geometry.setAttribute('position',new T.BufferAttribute(positions,3));
 geometry.setIndex([0,1,2,0,2,3,0,3,4,0,4,5,0,5,6,0,6,7]);
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({transparent:true,depthTest:false,depthWrite:false,toneMapped:false,side:T.DoubleSide,forceSinglePass:true}));
 mesh.renderOrder=order;mesh.frustumCulled=false;scene.add(mesh);
 return {mesh,move(x,y,w,h,r,color){
  const points=[[x+r,y],[x+w-r,y],[x+w,y+r],[x+w,y+h-r],[x+w-r,y+h],[x+r,y+h],[x,y+h-r],[x,y+r]];
  points.forEach(([a,b],i)=>{positions[i*3]=round(a);positions[i*3+1]=-round(b)});
  geometry.attributes.position.needsUpdate=true;mesh.material.color.set(color);
 }};
}
function frame(scene,order=5){
 const edges=cutPlate(scene,order),body=cutPlate(scene,order+1),inset=cutPlate(scene,order+2);
 let previous;
 return {
  show(visible){edges.mesh.visible=body.mesh.visible=inset.mesh.visible=visible},
  move(x,y,w,h,{edge='#767055',fill=hudPalette.surface,rim=hudPalette.rim,corner=6}={}){
   const key=[round(x),round(y),round(w),round(h),edge,fill,rim,corner].join('|');
   if(previous===key)return;previous=key;
   edges.move(x,y,w,h,corner,edge);body.move(x+1,y+1,w-2,h-2,Math.max(1,corner-1),rim);
   inset.move(x+3,y+3,w-6,h-6,Math.max(1,corner-2),fill);
  }
 };
}
function linesFor(ctx,value,width,count){
 let line='',lines=[];
 for(const glyph of value){
  if(ctx.measureText(line+glyph).width>width&&line){lines.push(line);line=glyph}
  else line+=glyph;
 }
 if(line)lines.push(line);
 if(lines.length>count){
  lines=lines.slice(0,count);let end=lines[count-1];
  while(ctx.measureText(end+'…').width>width)end=end.slice(0,-1);
  lines[count-1]=end+'…';
 }
 return lines;
}

class Caption{
 constructor(scene,order=12){this.art=image(scene,1,1,order);this.scene=scene}
 show(visible){this.art.mesh.visible=visible}
 draw(value,x,y,{size=14,width=300,count=1,color=ink,center=false,face=serif,strong=false}={}){
  const density=Math.min(2,devicePixelRatio||1);
  const key=[value,size,width,count,color,center,face,strong,density].join('|'),{canvas,mesh}=this.art;
  if(key!==this.key){
   const ctx=canvas.getContext('2d'),font=(strong?'bold ':'')+size+'px '+face;
   ctx.font=font;const lines=linesFor(ctx,value,width,count),lead=size+4;
   this.width=Math.ceil(Math.max(1,...lines.map(l=>ctx.measureText(l).width))+4);this.height=lead*Math.max(1,lines.length)+2;
   this.art.resize(Math.ceil(this.width*density),Math.ceil(this.height*density));
   ctx.setTransform(density,0,0,density,0,0);ctx.clearRect(0,0,this.width,this.height);
   ctx.font=font;ctx.fillStyle=color;ctx.textBaseline='top';ctx.textAlign=center?'center':'left';
   lines.forEach((line,i)=>ctx.fillText(line,center?this.width/2:2,i*lead+2));
   this.art.texture.needsUpdate=true;this.key=key;
  }
  place(mesh,center?x-this.width/2:x,y,this.width,this.height);
  this.show(Boolean(value));return this.height;
 }
 destroy(){this.art.texture.dispose();this.art.mesh.material.dispose();this.scene.remove(this.art.mesh)}
}

class ClickPlate{
 constructor(hud,id,title){
  this.el=document.getElementById(id);this.face=frame(hud.scene,8);this.caption=new Caption(hud.scene,13);this.title=title;
  this.el.addEventListener('pointerenter',()=>{this.hover=this.el.matches(':hover')});
  this.el.addEventListener('pointerleave',()=>{this.hover=false});
 }
 position(x,y,w,h){
  const key=[x,y,w,h].map(round).join('|');if(this.key===key)return;this.key=key;
  Object.assign(this.el.style,{left:round(x)+'px',top:round(y)+'px',width:round(w)+'px',height:round(h)+'px'});
 }
 draw(x,y,w,h,{title=this.title,visible=true,fill,edge,size=13,selected=false,outline=false}={}){
  this.el.hidden=!visible;this.position(x,y,w,h);
  const focus=this.el.matches(':focus-visible'),highlight=focus||this.hover&&!this.el.disabled;
  this.face.show(visible);
  if(visible)this.face.move(x,y,w,h,{fill:fill||(selected?'#314637':highlight?'#32392d':'#252e25'),edge:highlight?'#f1d59b':edge||(selected?'#acc29e':'#766747'),corner:outline?7:4});
  if(visible&&title)this.caption.draw(title,x+w/2,y+(h-size-4)/2,{center:true,size,width:w-8,color:selected?'#d4e7c6':ink});
  else this.caption.show(false);
 }
}

const skillKeys={strike:'J',dodge:'空格',flare:'F',talent:'R',potion:'Q'};

export class ScreenHUD{
 constructor(world){
  this.world=world;this.scene=new T.Scene();this.camera=new T.OrthographicCamera(0,1,0,-1,.1,20);this.camera.position.z=5;
  const scene=this.scene;
  this.plates=Object.fromEntries(['journal','foot','boss','toast'].map(id=>[id,frame(scene,id==='toast'?17:4)]));
  this.text=Object.fromEntries(['brand','quest','objective','level','area','weather','vocation','life','oil','boss','stance','toast'].map(id=>[id,new Caption(scene,id==='toast'?20:13)]));
  this.buttons=Object.fromEntries(Object.entries({gear:'行装',journeyBtn:'远征地图',bagBtn:'装备与技能',mapButton:'',
   sound:'',pause:'',overlayToggle:'叠加地图',lootBtn:'地面战利品',hint:'','mouse-left':'','mouse-right':''}).map(([id,title])=>[id,new ClickPlate(this,id,title)]));
  this.minimap=image(scene,228,146,11);this.overlay=image(scene,1,1,1);this.overlay.mesh.visible=false;
  this.crest=image(scene,32,32,12);drawIcon(this.crest.canvas,'bell');this.crest.texture.needsUpdate=true;
  this.weather=image(scene,16,16,13);
  this.vials={life:image(scene,48,48,12),oil:image(scene,48,48,12)};
  this.bossTrack=plane(scene,'#120e0c',8);this.bossLife=plane(scene,'#b34e42',10);this.trailing=plane(scene,'#d99f6f',9);
  this.stanceMarks=Array.from({length:7},()=>plane(scene,'#b99a66',10));
  this.xpBack=plane(scene,'#384439',8);this.xp=plane(scene,'#c7a464',10);
  this.rivets=Array.from({length:4},()=>plane(scene,'#a18455',10));
  this.journalRule=plane(scene,'#786342',8);
  this.soundIcon=new Caption(scene,15);this.pauseIcon=new Caption(scene,15);
  this.skills=Object.fromEntries(Object.keys(skillKeys).map(action=>[action,{
   button:new ClickPlate(this,'hud-'+action,''),symbol:image(scene,48,48,11),
   title:new Caption(scene,14),key:new Caption(scene,14),clock:new Caption(scene,15),
   cooldown:plane(scene,'#101918',12)}]));
  this.vignette=new T.Mesh(quad,new T.ShaderMaterial({
   vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy*2.,0.,1.);}',
   fragmentShader:'varying vec2 v;uniform float hurt;void main(){float edge=smoothstep(.47,.74,length(v-.5));gl_FragColor=vec4(.55,.14,.12,edge*hurt);}',
   uniforms:{hurt:{value:0}},transparent:true,depthTest:false,depthWrite:false
  }));
  this.vignette.renderOrder=0;this.vignette.frustumCulled=false;scene.add(this.vignette);
  this.scene.add(this.camera);
  this.safe=document.getElementById('hudInsets');this.loot=new Map();this.lowMotion=matchMedia('(prefers-reduced-motion: reduce)');
 }
 render(model,dt,time){
  const {world,scene,camera,text,plates,buttons}=this;
  const canvas=world.renderer.domElement,parent=canvas.parentElement;
  const w=parent.clientWidth,h=parent.clientHeight,compact=w<650,short=h<480;
  if(this.w!==w||this.h!==h||this.cw!==canvas.clientWidth||this.ch!==canvas.clientHeight){
   const safe=getComputedStyle(this.safe);
   this.insets=['Left','Top','Right','Bottom'].map(side=>parseFloat(safe['padding'+side])||0);
   this.w=w;this.h=h;this.cw=canvas.clientWidth;this.ch=canvas.clientHeight;
   camera.right=this.cw;camera.bottom=-this.ch;camera.updateProjectionMatrix();
  }
  const margin=short?8:compact?9:17,[inLeft,inTop,inRight,inBottom]=this.insets;
  const left=Math.max(margin,inLeft),top=Math.max(margin,inTop),right=w-Math.max(margin,inRight);
  const show=model.playing,muted=model.muted;
  this.vignette.material.uniforms.hurt.value=model.hurt*(this.lowMotion.matches?.5:1.55);
  this.vignette.visible=model.hurt>0;
  this.automap(model,w,h,show);
  const mapW=compact?108:short?127:174,mapH=compact?86:short?74:117,mapX=right-mapW;
  buttons.mapButton.draw(mapX,top,mapW,mapH,{outline:true,fill:'#19251f'});
  place(this.minimap.mesh,mapX+4,top+4,mapW-8,mapH-24);
  text.area.draw(model.area,mapX+mapW/2,top+mapH-22,{size:compact?12:14,center:true,width:mapW-9,strong:true});
  const controlY=top+mapH+4,buttonW=compact?44:short?32:36,toolH=compact&&!short?40:31;
  buttons.pause.draw(right-buttonW,controlY,buttonW,toolH);
  buttons.sound.draw(right-2*buttonW-3,controlY,buttonW,toolH,{selected:!muted});
  this.pauseIcon.draw('Ⅱ',right-buttonW/2,controlY+(toolH-20)/2,{center:true,size:16});
  this.soundIcon.draw(muted?'静音':'音效',right-1.5*buttonW-3,controlY+(toolH-16)/2,{center:true,size:12});
  const tidyWeather=compact||short;
  const weatherX=tidyWeather?mapX+mapW/2:mapX+43;
  const weatherY=tidyWeather?controlY+toolH+4:controlY+7;
  this.updateWeather(model.weatherKey);
  place(this.weather.mesh,weatherX-29,weatherY+1,16,16);text.weather.draw(model.weatherLabel,weatherX+7,weatherY,{size:12,color:faded,center:true,width:60});
  const overlayY=tidyWeather?weatherY+22:controlY+toolH+4,touchHeight=compact&&!short?35:29;
  buttons.overlayToggle.draw(mapX,overlayY,mapW,touchHeight,{title:compact?'叠加地图':'叠加地图  Tab',selected:model.overlay});
  buttons.lootBtn.draw(mapX,overlayY+touchHeight+4,mapW,touchHeight,{visible:model.loot.available,selected:model.lootActive});
  this.journal(model,left,top,Math.min(compact?202:short?209:256,mapX-left-12),compact,short);
  const belt=this.belt(model,w,h,Math.max(margin,inBottom),compact,short,dt);
  this.boss(model,w,top,belt,compact,short,dt);
  this.worldLabels(model,top,w,h,belt);
  const toastY=compact?belt-(model.boss?94:43):belt-46;
  const toast=show&&model.toastUntil>time?model.toast:'';
  plates.toast.show(Boolean(toast));
  text.toast.draw(toast,w/2,toastY,{center:true,width:w-45,size:14});
  if(toast)plates.toast.move((w-text.toast.width)/2-12,toastY-4,text.toast.width+24,text.toast.height+8,{edge:'#a78a59',fill:'#272b20'});
  const renderer=world.renderer;
  const auto=renderer.autoClear;renderer.autoClear=false;renderer.render(scene,camera);renderer.autoClear=auto;
 }
 journal(model,x,y,w,compact,short){
  const {text,plates,buttons}=this,head=short?25:compact?29:38;
  place(this.crest.mesh,x,y-2,head,head);
  text.brand.draw('黑雨圣堂',x+head+4,y+(short?0:2),{size:short?18:compact?21:26,strong:true,width:w-head-3});
  const start=y+head+1;
  text.quest.draw(model.quest,x+10,start+6,{size:compact?14:17,width:w-21,strong:true});
  const wraps=text.objective.draw(model.objective,x+10,start+28,{size:compact?12:13,count:short?2:3,width:w-23,color:faded,face:sans});
  const bottom=start+29+wraps;
  plates.journal.move(x,start,w,bottom-start+32,{edge:'#806a48',fill:'#1b241e'});
  place(this.journalRule,x+5,start+9,2,bottom-start-7);
  text.level.draw('等级 '+model.level+'  ·  余烬 '+model.embers,x+10,bottom+6,{size:compact?11:12,width:w-68,color:'#d9c79f',face:sans});
  buttons.gear.draw(x+w-53,bottom+2,48,28);
  const gap=4,col=(w-gap)/2,btnH=compact&&!short?37:31;
  buttons.journeyBtn.draw(x,bottom+36,col,btnH,{size:compact?12:13});
  buttons.bagBtn.draw(x+col+gap,bottom+36,col,btnH,{size:compact?12:13});
 }
 belt(model,w,h,bottom,compact,short,dt){
  const {skills,text,plates}=this;
  const vialW=w<350?39:compact?46:short?55:77;
  const slotW=compact?Math.min(54,Math.floor((w-18-2*vialW-18)/5)):short?45:59;
  const slotH=short?47:compact?52:63,gap=compact?3:5,barW=5*slotW+4*gap;
  const width=barW+2*vialW+18,x=round((w-width)/2);
  const height=slotH+(short?23:33),y=h-bottom-height,l=x+9+vialW;
  plates.foot.move(x,y,width,height,{corner:9,edge:'#a78753',fill:'#1d2822'});
  this.rivets.forEach((r,i)=>place(r,x+(i%2?width-9:7),y+(i<2?7:height-9),2,2));
  const kick=1-Math.exp(-dt*13),size=w<350?43:compact?49:short?56:78;
  if(model.reset){this.lifeRatio=model.hpRatio;this.oilRatio=model.oilRatio;this.bossRatio=undefined}
  this.lifeRatio=this.lowMotion.matches?model.hpRatio:(this.lifeRatio??model.hpRatio)+kick*(model.hpRatio-(this.lifeRatio??model.hpRatio));
  this.oilRatio=this.lowMotion.matches?model.oilRatio:(this.oilRatio??model.oilRatio)+kick*(model.oilRatio-(this.oilRatio??model.oilRatio));
  for(const [id,cx,ratio,value,label] of [['life',x+vialW/2+4,this.lifeRatio,model.hp,'生命'],['oil',x+width-vialW/2-4,this.oilRatio,model.oil,'灯油']]){
   const art=this.vials[id],step=round(ratio*30);
   if(step!==art.fill){art.fill=step;drawVial(art.canvas,id==='life'?'health':'oil',step/30);art.texture.needsUpdate=true}
   place(art.mesh,cx-size/2,y+height-size-16,size,size);
   text[id].draw(label+' '+value,cx,y+height-21,{size:w<350?10:compact?11:14,color:id==='life'?'#f0cdc0':'#edcd91',center:true,width:vialW+9,strong:true});
  }
  const tagY=y+(short?0:3);text.vocation.draw(model.vocation,w/2,tagY,{size:short?11:12,center:true,color:'#decb9e',width:barW});
  const slotY=y+(short?14:20),iconWidth=compact?31:short?30:37;
  Object.entries(skills).forEach(([action,s],i)=>{
   const bx=l+i*(slotW+gap),data=model.skills[action],ready=!data.disabled;
   s.button.draw(bx,slotY,slotW,slotH,{edge:ready?'#8e7955':'#505547',fill:ready?'#2d362b':'#222b25'});
   const icon=data.base??data.icon;
   if(s.symbol.key!==icon){
    s.symbol.key=icon;
    if(!data.base||!renderWeaponIcon(s.symbol.canvas,data.base))drawIcon(s.symbol.canvas,data.icon);
    s.symbol.texture.needsUpdate=true;
   }
   place(s.symbol.mesh,bx+(slotW-iconWidth)/2,slotY+3,iconWidth,iconWidth);
   s.symbol.mesh.material.opacity=ready?1:.62;
   const fraction=clamp01(data.time/data.duration);
   s.cooldown.visible=fraction>.01;s.cooldown.material.opacity=.58;
   if(s.cooldown.visible)place(s.cooldown,bx+2,slotY+slotH-3-(slotH-6)*fraction,slotW-4,(slotH-6)*fraction);
   s.title.draw(data.name,bx+slotW/2,slotY+slotH-18,{center:true,size:compact?11:12,width:slotW-4});
   s.key.draw(compact?'':skillKeys[action],bx+3,slotY+1,{size:10,width:30,color:'#ddccab',face:sans});
   const shown=action==='potion'?String(model.potions):action!=='strike'&&fraction>.02?String(Math.ceil(data.time)):'';
   s.clock.draw(shown,bx+slotW-8,slotY+2,{center:true,size:11,color:action==='potion'?'#edcd91':'#f5e6c4',width:19,strong:true});
  });
  const railY=y+height-7;
  place(this.xpBack,l,railY,barW,4);this.xp.visible=model.xp>0;
  if(this.xp.visible)place(this.xp,l+1,railY+1,Math.max(1,(barW-2)*model.xp),2);
  const chipH=compact?32:27,chipW=Math.min((width-8)/2,compact?134:157),chipY=y-chipH-4;
  for(const [side,prefix] of [['left','左键'],['right','右键']]){
   const skill=model.mouse[side],label=prefix+' · '+skill.name+(skill.time>.1?' '+Math.ceil(skill.time):'');
   this.buttons['mouse-'+side].draw(side==='left'?x:x+width-chipW,chipY,chipW,chipH,
    {title:label,size:compact?12:13,fill:skill.ready?'#29382c':'#222b24',edge:skill.ready?'#947953':'#65634d'});
  }
  return chipY;
 }
 boss(model,w,top,belt,compact,short,dt){
  const {plates,text}=this,b=model.boss;
  plates.boss.show(!!b);this.bossTrack.visible=this.bossLife.visible=this.trailing.visible=!!b;
  this.stanceMarks.forEach((m,i)=>m.visible=!!b?.stance&&i<b.stance.max);
  if(!b){this.bossKey=null;text.boss.show(false);text.stance.show(false);return}
  if(this.bossKey!==b.key){this.bossRatio=b.ratio;this.bossKey=b.key}
  this.bossRatio=this.lowMotion.matches?b.ratio:Math.max(b.ratio,this.bossRatio-dt*.36);
  const width=compact?Math.min(245,w-30):short?Math.min(210,w*.31):Math.min(378,w*.35),x=(w-width)/2;
  const y=compact?belt-(b.stance?59:49):top;
  plates.boss.move(x,y,width,b.stance?52:41,{edge:'#997253',corner:8,fill:'#27241d'});
  text.boss.draw(b.name,w/2,y+4,{center:true,size:compact?14:16,strong:true,width:width-22});
  place(this.bossTrack,x+10,y+27,width-20,7);
  this.bossLife.visible=b.ratio>0;this.trailing.visible=this.bossRatio>b.ratio;
  place(this.trailing,x+11,y+28,(width-22)*this.bossRatio,5);
  place(this.bossLife,x+11,y+28,(width-22)*b.ratio,5);
  if(b.stance){
   this.stanceMarks.forEach((m,i)=>{place(m,x+12+11*i,y+40,9,4);m.material.color.set(i<b.stance.value?'#d3ad66':'#51483b')});
   text.stance.draw(b.stance.label,x+94,y+33,{size:11,width:75,color:faded});
  }else text.stance.show(false);
 }
 updateWeather(key){
  if(this.weather.key===key)return;
  this.weather.key=key;drawWeatherGlyph(this.weather.canvas,key);this.weather.texture.needsUpdate=true;
 }
 updateMap(foes,survey){
  const {canvas,texture}=this.minimap,world=this.world;
  if(survey)drawFieldMap(canvas,world,foes,survey,'mini');else drawMap(canvas,world,foes);
  texture.needsUpdate=true;
 }
 automap(model,w,h,visible){
  const {canvas,mesh}=this.overlay;
  mesh.visible=visible&&model.overlay;
  if(!mesh.visible)return;
  this.overlay.resize(w,h);
  drawFieldMap(canvas,this.world,model.foes,model.survey,'overlay');
  this.overlay.texture.needsUpdate=true;place(mesh,0,0,w,h);
 }
 worldLabels(model,top,w,h,belt){
  const {scene,world,buttons}=this,el=buttons.hint.el,near=model.playing?model.hint:null;
  if(near){
   const p=world.project({x:near.x,y:near.height+.48,z:near.z}),title='E  '+near.action;
   const width=Math.min(w-18,Math.max(104,title.length*13+22)),height=34;
   const x=Math.max(8,Math.min(w-width-8,p.x-width/2)),y=Math.max(top+18,Math.min(belt-37,p.y-height));
   buttons.hint.draw(x,y,width,height,{title,edge:'#a89161',size:13});
  }else{el.hidden=true;buttons.hint.face.show(false);buttons.hint.caption.show(false)}
  for(const [item,art] of this.loot){
   if(!model.loot.labels.includes(item)){
    art.caption.destroy();art.background.material.dispose();scene.remove(art.background);this.loot.delete(item);
   }
  }
  for(const item of model.loot.labels){
   let art=this.loot.get(item);
   if(!art){art={caption:new Caption(scene,17),background:plane(scene,'#141a16',16)};this.loot.set(item,art)}
   art.caption.draw(item.node.textContent,item.labelX,item.labelY-22,{size:13,center:true,color:item.color,width:148});
   place(art.background,item.labelX-item.labelWidth/2,item.labelY-22,item.labelWidth,22);
   art.background.material.opacity=.94;
  }
 }
}
