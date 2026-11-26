import * as T from 'three';
import {TALENTS} from './character-build.js';
import {hudPalette as theme} from './hud-palette.js';

const position=(mesh,x,y,w,h)=>{
 mesh.position.set(x+w/2,-y-h/2,0);mesh.scale.set(w,h,1);
};
const view=node=>node.getBoundingClientRect();
const overlap=(a,b)=>a.width>0&&a.height>0&&a.right>b.left&&a.left<b.right&&a.bottom>b.top&&a.top<b.bottom;
const owns=(el,classes)=>classes.some(c=>el.classList.contains(c));
const shape=new T.PlaneGeometry(1,1);
const tones=new Map();

class PanelGeometry{
 constructor(scene){
  this.material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false,transparent:true,forceSinglePass:true});
  this.mesh=new T.Mesh(new T.BufferGeometry(),this.material);this.mesh.frustumCulled=false;scene.add(this.mesh);
  this.vertices=[];this.colors=[];
 }
 polygon(points,fill){
  if(!tones.has(fill))tones.set(fill,new T.Color(fill).toArray());
  const rgb=tones.get(fill);
  for(let i=1;i<points.length-1;i++)for(const [x,y] of [points[0],points[i],points[i+1]]){
   this.vertices.push(x,-y,0);this.colors.push(...rgb);
  }
 }
 rect(x,y,w,h,fill){
  if(w<=0||h<=0)return;
  this.polygon([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],fill);
 }
 cut(x,y,w,h,r,fill){
  this.polygon([[x+r,y],[x+w-r,y],[x+w,y+r],[x+w,y+h-r],[x+w-r,y+h],[x+r,y+h],[x,y+h-r],[x,y+r]],fill);
 }
 frame(box,{edge=theme.edge,fill=theme.surface,radius=5}={}){
  const {x,y,width:w,height:h}=box;if(w<5||h<5)return;
  this.cut(x,y,w,h,radius,edge);this.cut(x+1,y+1,w-2,h-2,Math.max(1,radius-1),theme.rim);
  this.cut(x+2,y+2,w-4,h-4,Math.max(1,radius-2),fill);
 }
 diamond(x,y,r,fill){this.polygon([[x,y-r],[x+r,y],[x,y+r],[x-r,y]],fill)}
 rule(x,y,w,fill=theme.edge){this.rect(x,y,w,1,fill)}
 finish(){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
  this.mesh.geometry.dispose();this.mesh.geometry=geometry;this.vertices.length=0;this.colors.length=0;
 }
}

function surface(scene,material,order=0){
 const mesh=new T.Mesh(shape,material);mesh.frustumCulled=false;mesh.renderOrder=order;scene.add(mesh);return mesh;
}
const unlit={depthTest:false,depthWrite:false,toneMapped:false,transparent:true};
const cards=['exp-inspect','exp-talent','exp-attrs','exp-sheet','exp-market','exp-portrait','out-detail','out-hunt-row','out-hunt-claim'];
const racks=['exp-figure','exp-tree','exp-market-order','exp-market-result','out-summary','out-still','out-insignia','out-character-facts'];
const strips=['exp-footer','exp-compare','exp-workshop','exp-lines','out-footer','out-detail-text'];
const hue={steel:'#202922',ember:'#30291e',storm:'#1d2d29'};
const picked=el=>el.getAttribute('aria-pressed')==='true';
const highlighted=el=>el.matches(':focus-visible,:hover')&&!el.disabled;
const rarity=el=>getComputedStyle(el).getPropertyValue('--rarity').trim()||theme.gold;

function textTint(el,owner){
 if(el.matches('.exp-item-title h3,.exp-pending-item,.exp-quality span,.exp-unknown,.exp-market-result strong'))return rarity(el);
 if(el.matches('.exp-up'))return theme.positive;
 if(el.matches('.exp-short,.exp-notice[data-error=true]'))return theme.warning;
 if(owner?.disabled||owner?.dataset.locked==='true'&&!picked(owner))return '#a6ae9d';
 if(picked(owner??el)||el.matches('#modalTitle,.exp-kicker,.exp-points,.exp-value,.out-alloy,.exp-quantity,.exp-node small'))return theme.lightGold;
 if(el.matches('small,p,dt,.exp-baseline,.exp-notice,.exp-req span'))return theme.soft;
 return theme.ink;
}

export class EquipmentScreen{
 constructor(){
  this.veil=document.getElementById('veil');this.panel=this.veil.querySelector('.panel');
  this.scene=new T.Scene();this.backdrop=new T.Scene();this.batch=new PanelGeometry(this.scene);
  this.dim=surface(this.backdrop,new T.MeshBasicMaterial({...unlit,color:'#060b09',opacity:.72}));
  this.canvas=document.createElement('canvas');
  this.art=surface(this.scene,new T.MeshBasicMaterial({...unlit}),1);
  this.dirty=true;
  this.invalidate=()=>{this.dirty=true};
  this.observer=new MutationObserver(this.invalidate);
  this.observer.observe(this.veil,{childList:true,subtree:true,characterData:true,attributes:true,
   attributeFilter:['data-renderer','hidden','open','aria-pressed','aria-expanded','disabled','style','data-tab','data-mobile-source']});
  this.layoutObserver=new ResizeObserver(this.invalidate);this.layoutObserver.observe(this.panel);
  for(const type of ['scroll','focusin','focusout','pointerover','pointerout','load','toggle'])this.veil.addEventListener(type,this.invalidate,true);
  document.fonts?.ready.then(this.invalidate);
 }
 get open(){return !this.veil.hidden&&this.veil.dataset.renderer==='three'}
 get needsRender(){return this.open&&this.dirty}
 render(renderer,camera){
  if(!this.open)return;
  if(this.dirty)this.rebuild();
  const box=this.bounds;
  if(!box?.width||!box.height)return;
  const output=renderer.domElement,sx=output.width/output.clientWidth,sy=output.height/output.clientHeight;
  const x=Math.floor(box.left*sx),y=Math.floor(output.height-box.bottom*sy);
  const w=Math.ceil(box.right*sx)-x,h=Math.ceil(output.height-box.top*sy)-y;
  position(this.dim,0,0,output.clientWidth,output.clientHeight);
  const auto=renderer.autoClear;renderer.autoClear=false;
  renderer.render(this.backdrop,camera);
  renderer.setScissor(x,y,w,h);renderer.setScissorTest(true);
  renderer.render(this.scene,camera);
  renderer.setScissorTest(false);renderer.autoClear=auto;
 }
 rebuild(){
  const panel=this.panel,bounds=this.bounds=view(panel),b=this.batch;
  this.dirty=false;
  this.prepareTexture(bounds);
  b.frame(bounds,{edge:theme.gold,fill:theme.surface,radius:12});
  b.cut(bounds.x+4,bounds.y+4,bounds.width-8,bounds.height-8,9,'#222c25');
  for(const x of [bounds.left+9,bounds.right-9])for(const y of [bounds.top+8,bounds.bottom-8])b.diamond(x,y,2,theme.gold);
  for(const el of panel.querySelectorAll('header,footer,h2,article,section,div,button,summary,span,dl,meter,progress')){
   const box=view(el);if(!overlap(box,bounds))continue;
   this.paintGeometry(el,box);
  }
  this.paintScroll(panel,bounds);
  b.finish();
  this.paintArtwork(panel,bounds);
  this.paintText(panel,bounds);
  this.art.material.map.needsUpdate=true;
 }
 prepareTexture(bounds){
  const density=Math.min(2,devicePixelRatio||1),w=Math.max(1,Math.ceil(bounds.width*density)),h=Math.max(1,Math.ceil(bounds.height*density));
  const c=this.canvas,material=this.art.material;
  if(!material.map||c.width!==w||c.height!==h){
   material.map?.dispose();c.width=w;c.height=h;
   const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=false;
   texture.minFilter=texture.magFilter=T.NearestFilter;material.map=texture;material.needsUpdate=true;
  }
  const ctx=c.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
  ctx.setTransform(density,0,0,density,-bounds.x*density,-bounds.y*density);ctx.imageSmoothingEnabled=false;
  position(this.art,bounds.x,bounds.y,w/density,h/density);
 }
 paintGeometry(el,box){
  const b=this.batch,{x,y,width:w,height:h}=box;
  if(el.matches('h2')){
   b.rule(x,y+h+4,w,theme.gold);return;
  }
  if(cards.some(c=>el.classList.contains(c))){
   b.frame(box,{edge:el.matches('.exp-inspect')?rarity(el):theme.edge,fill:'#1a251e',radius:6});return;
  }
  if(el.matches('.exp-grid')){
   this.paintGrid(el,box);return;
  }
  if(owns(el,racks)){
   b.frame(box,{fill:hue[el.dataset.tree]??theme.inset});
   if(el.matches('.exp-figure')){
    b.cut(x+w*.23,y+11,w*.54,h-22,12,'#354035');
    b.cut(x+w*.24,y+12,w*.52,h-24,10,'#26342b');
    b.diamond(x+w/2,y+12,3,theme.edge);
   }
   if(el.matches('.exp-tree'))this.paintBranches(el);
   return;
  }
  if(owns(el,strips)||el.matches('.exp-row,.out-fact')){
   b.rule(x,y,w,'#4b5240');return;
  }
  if(el.tagName==='BUTTON'){
   if(!el.matches('.exp-node'))this.paintButton(el,box);
   return;
  }
  if(el.matches('.exp-seal')){
   const node=el.closest('.exp-node'),active=node.dataset.learned==='true',select=picked(node);
   b.frame(box,{edge:select||highlighted(node)?theme.lightGold:active?'#a7bc8c':theme.edge,fill:active?'#354939':'#202b25',radius:5});
   if(active)b.diamond(x+w-1,y+1,3,theme.positive);
   return;
  }
  if(el.matches('progress,meter')){
   const fraction=Math.max(0,Math.min(1,(el.value-(el.min||0))/Math.max(1,el.max-(el.min||0))));
   b.rect(x,y,w,h,theme.rim);
   b.rect(x+1,y+1,(w-2)*fraction,Math.max(1,h-2),el.closest('[data-broken="true"]')?theme.warning:theme.gold);return;
  }
  if(el.matches('summary')){
   const open=el.parentElement.open;b.frame(box,{fill:'#233028',radius:3});
   b.diamond(x+8,y+h/2,3,open?theme.lightGold:theme.edge);
  }else if(el.matches('.exp-quality span')){
   b.diamond(x+2,y+h/2,2,rarity(el));
  }else if(el.matches('.exp-sockets span')){
   b.diamond(x+3,y+h/2,3,el.matches('.filled')?theme.positive:theme.edge);
  }else if(el.matches('.exp-quantity,.exp-unknown,.exp-node-name,.exp-node small')){
   b.rect(x,y,w,h,'#152019');
  }
 }
 paintButton(button,box){
  const b=this.batch,active=picked(button),focus=highlighted(button);
  const primary=button.matches('.exp-primary,.out-primary,.exp-warn'),item=button.matches('.exp-slot,.exp-grid-item,.exp-pending-item');
  const edge=focus||active?theme.lightGold:item&&button.dataset.empty!=='true'?rarity(button):button.disabled?'#495243':theme.edge;
  const fill=button.disabled?'#1c251f':primary?'#594831':active?theme.selected:focus?theme.hover:item?'#27352c':'#29342b';
  if(button.matches('.exp-cell')){
   if(focus)b.frame(box,{edge:theme.lightGold,fill:'#4e5036',radius:3});
   else b.rule(box.x+box.width*.5-1,box.y+box.height*.5,3,theme.soft);
   return;
  }
  b.frame(box,{edge,fill,radius:item?3:5});
  if(active&&button.matches('.exp-nav-btn,.exp-branch')){
   b.rect(box.x+7,box.bottom-4,box.width-14,2,theme.gold);
  }
  if(button.classList.contains('exp-picker-toggle'))b.diamond(box.right-10,box.y+box.height/2,3,theme.gold);
 }
 paintGrid(el,box){
  const b=this.batch,{x,y,width:w,height:h}=box;
  b.frame(box,{fill:theme.inset,radius:4});
  const cols=Number(el.style.getPropertyValue('--cols')),rows=Number(el.style.getPropertyValue('--rows'));
  for(let col=1;col<cols;col++)b.rect(Math.round(x+col*w/cols),y+1,1,h-2,'#475040');
  for(let row=1;row<rows;row++)b.rule(x+1,Math.round(y+row*h/rows),w-2,'#475040');
 }
 paintBranches(el){
  const b=this.batch,nodes=new Map([...el.querySelectorAll('[data-talent]')].map(node=>[node.dataset.talent,node]));
  const center=node=>{const r=view(node.querySelector('.exp-seal'));return [Math.round(r.left+r.width/2),Math.round(r.top+r.height/2)]};
  for(const [id,node] of nodes){
   const [x,y]=center(node);
   for(const prerequisite of TALENTS[id].requires){
    const parent=nodes.get(prerequisite);if(!parent)continue;
    const [px,py]=center(parent),step=Math.round((y+py)/2),active=parent.dataset.learned==='true';
    const color=active?'#b79d65':'#596351',weight=active?2:1;
    b.rect(px,py,weight,step-py,color);b.rect(x,step,weight,y-step,color);
    if(x!==px){b.rect(Math.min(x,px),step,Math.abs(x-px)+weight,weight,color);b.diamond(x,step,2,color)}
   }
  }
 }
 paintScroll(panel,box){
  if(panel.scrollHeight<=panel.clientHeight+1)return;
  const t=box.height-20,window=t*panel.clientHeight/panel.scrollHeight;
  const pos=panel.scrollTop/(panel.scrollHeight-panel.clientHeight);
  this.batch.rect(box.right-6,box.top+10,2,t,theme.rim);
  this.batch.rect(box.right-6,box.top+10+(t-window)*pos,2,window,theme.gold);
 }
 paintArtwork(panel,bounds){
  const ctx=this.canvas.getContext('2d');
  for(const source of panel.querySelectorAll('canvas,img')){
   const r=view(source);if(!overlap(r,bounds))continue;
   const sw=source.naturalWidth??source.width,sh=source.naturalHeight??source.height;
   if(!sw||!sh)continue;
   const cover=source.localName==='img',scale=(cover?Math.max:Math.min)(r.width/sw,r.height/sh),w=sw*scale,h=sh*scale;
   const owner=source.closest('button');ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.width,r.height);ctx.clip();
   ctx.globalAlpha=owner?.disabled||owner?.dataset.locked==='true' ? .55 : 1;
   ctx.drawImage(source,r.x+(r.width-w)/2,r.y+(r.height-h)/2,w,h);ctx.restore();
  }
 }
 paintText(panel,bounds){
  const ctx=this.canvas.getContext('2d'),walk=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT),range=document.createRange();
  for(let node=walk.nextNode();node;node=walk.nextNode()){
   const value=node.textContent,el=node.parentElement;if(!value.trim())continue;
   range.selectNodeContents(node);
   const boxes=range.getClientRects();
   if(![...boxes].some(r=>overlap(r,bounds)))continue;
   const style=getComputedStyle(el);
   ctx.font=[style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(' ');
   ctx.letterSpacing=style.letterSpacing==='normal'?'0px':style.letterSpacing;
   ctx.fillStyle=textTint(el,el.closest('button'));ctx.textBaseline='middle';
   if(boxes.length===1){this.writeLine(ctx,value,boxes[0]);continue}
   // Range positions keep wrapped Chinese text in the same rows as the focus and scroll layout.
   let cursor=0,line=null;
   for(const glyph of value){
    range.setStart(node,cursor);cursor+=glyph.length;range.setEnd(node,cursor);
    const r=range.getBoundingClientRect();if(!r.width)continue;
    if(line&&Math.abs(line.box.top-r.top)>.5){this.writeLine(ctx,line.text,line.box);line=null}
    if(line)line.text+=glyph;else line={text:glyph,box:r};
   }
   if(line)this.writeLine(ctx,line.text,line.box);
  }
 }
 writeLine(ctx,text,box){ctx.fillText(text.replace(/\s+/g,' '),box.left,box.top+box.height/2+.5)}
}
