import {EXPEDITIONS} from './expedition-maps.js';
import {ACT_NAMES,ACT_COLORS,accessible,stageDone,guardianName,loreFor} from './expedition.js';

const element=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
function button(label,action){const b=element('button','',label);b.type='button';b.onclick=action;return b}
function paintChart(canvas,map){
 const ctx=canvas.getContext('2d'),w=canvas.width=620,h=canvas.height=320,b=map.bounds;
 ctx.fillStyle='#171e1a';ctx.fillRect(0,0,w,h);
 const project=(x,z)=>[w*.5+(x-z)*1.63,h*.5+(x+z)*.84];
 ctx.lineJoin='round';ctx.lineCap='round';
 function trace(points,close=false){ctx.beginPath();points.forEach(([x,z],i)=>ctx[i?'lineTo':'moveTo'](...project(x,z)));if(close)ctx.closePath()}
 trace([[b.minX,b.minZ],[b.maxX,b.minZ],[b.maxX,b.maxZ],[b.minX,b.maxZ]],true);
 ctx.fillStyle='#30372c';ctx.fill();ctx.strokeStyle='#58634d';ctx.stroke();
 ctx.save();ctx.clip();
 for(let y=0;y<h;y+=7)for(let x=0;x<w;x+=8){const f=Math.sin(x*2.33+y*5.1+map.tier);if(f>.64){ctx.fillStyle='#a2ac8420';ctx.fillRect(x,y,2+f*2,1)}}
 for(const p of map.water){const pts=Array.from({length:30},(_,i)=>{const t=i*Math.PI/15;return [p.x+Math.cos(t)*p.rx,p.z+Math.sin(t)*p.rz]});trace(pts,true);ctx.fillStyle='#30464a';ctx.fill();ctx.strokeStyle='#73928b';ctx.lineWidth=1;ctx.stroke()}
 for(const path of map.roads){trace(path);ctx.strokeStyle='#756c51';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#3b392e';ctx.lineWidth=2;ctx.stroke()}
 ctx.restore();
 for(const [i,p] of [map.start,...map.sites].entries()){const [x,y]=project(p.x,p.z),r=i===3?7:5;ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();ctx.fillStyle=i===3?'#df9a7c':i?'#c7bf8e':'#91c9bf';ctx.strokeStyle='#171c19';ctx.lineWidth=2;ctx.fill();ctx.stroke()}
}
export function createWorldbook(progress,{current,enter,replay,close}){
 const j=progress.state.journey;
 let selected=EXPEDITIONS.find(m=>m.id===current)??EXPEDITIONS.find(m=>!j.cleared.includes(m.id))??EXPEDITIONS.at(-1);
 let act=selected.act;const root=element('div','worldbook');
 function render(focus=''){
  root.replaceChildren();root.style.setProperty('--act-ink',ACT_COLORS[act-1]);
  const nav=element('nav','march-acts');nav.setAttribute('aria-label','远征五幕');
  ACT_NAMES.forEach((name,i)=>{const b=button(name,()=>{act=i+1;const maps=EXPEDITIONS.filter(m=>m.act===act);selected=maps.find(m=>!j.cleared.includes(m.id))??maps.at(-1);render('act')});
   b.dataset.act=i+1;b.setAttribute('aria-pressed',String(i+1===act));nav.append(b)});
  const body=element('div','march-body'),list=element('div','march-roads');
  for(const m of EXPEDITIONS.filter(m=>m.act===act)){
   const b=button('',()=>{selected=m;render('map')});b.dataset.map=m.id;b.setAttribute('aria-pressed',String(m===selected));
   b.append(element('span','march-rune',j.cleared.includes(m.id)?'◆':accessible(m,j)?'◇':'·'),element('span','',m.name),
    element('small','',j.cleared.includes(m.id)?'已通关':accessible(m,j)?'可出发':'未开通'));list.append(b);
  }
  const detail=element('section','march-detail'),map=selected,can=accessible(map,j);
  const atlas=element('canvas','march-chart');atlas.setAttribute('aria-label',map.name+'道路与两处哨地、守关位置');atlas.setAttribute('role','img');paintChart(atlas,map);
  const caption=element('div','march-caption');
  caption.append(element('strong','',map.name),element('span','',map.biome+'　'+(map.bounds.maxX-map.bounds.minX)+' × '+(map.bounds.maxZ-map.bounds.minZ)+' 米'));
  detail.append(caption,atlas,element('p','march-sites',map.sites.map(s=>s.name).join('　·　')),element('p','march-lore',loreFor(map)[1]));
  const foot=element('div','march-foot');
  const run=j.runs[map.id],done=run&&stageDone(map,run,2);
  foot.append(element('span','',can?'守关者　'+guardianName(map):'先通关「'+EXPEDITIONS[map.tier-2].name+'」'));
  const b=button(map.id===current?'返回该地区':done?'重访该地区':'前往'+map.name,()=>map.id===current?close():enter(map.id));
  b.disabled=!can;foot.append(b);
  if(done)foot.append(button('重新挑战',()=>replay(map.id)));
  body.append(list,detail);root.append(nav,body,foot);
  if(focus)root.querySelector(focus==='act'?'[data-act="'+act+'"]':'[data-map="'+selected.id+'"]').focus({preventScroll:true});
 }
 render();return root;
}
