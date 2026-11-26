import {clamp,SHRINE} from './world.js';
import {playCombatSound} from './combat-audio.js';
import {drawIcon} from './icons.js';
import {WEAPONS,SPELLS,VOCATIONS,LEVEL_XP,mouseSkill} from './progression.js';
import {AREAS} from './chapter.js';
import {createWeatherAudio} from './weather-audio.js';
import {mapAt} from './expedition.js';
import {activeTalent} from './character-build.js';

const id=name=>document.getElementById(name);
export const ui={id,hint:id('hint')};
export const hudData={quest:'',objective:'',toast:'',toastUntil:0,skills:{}};
export const ZONE_NAMES=Object.fromEntries(Object.entries(AREAS).map(([key,area])=>[key,area.name]));
const markerLabels={shop:'商人',travel:'路标',altar:'祭坛',cache:'灯匣',hunt:'猎桩',cover:'护身石镜',camp:'归营',enemy:'敌人',player:'你'};
const markerColors={shop:'#f2c578',travel:'#a5c3c8',altar:'#e7c78d',cache:'#edaa5d',hunt:'#dc9b78',cover:'#9edbd5',camp:'#df9e71',enemy:'#e58270',player:'#fff5ca'};
const backgroundInert=new Map();
let focusBeforeModal=null;
let equippedSpell=SPELLS.flare;
let equippedSpellId='flare',mouseBindings;

export function setQuest(name,text){
 hudData.quest=name;hudData.objective=text;
 id('qname').textContent=name;id('qtext').textContent=text;
}

export function announce(text){
 hudData.toast=text;hudData.toastUntil=performance.now()/1000+2.3;
 id('announce').textContent=text;
}
export function clearAnnouncement(){hudData.toast='';hudData.toastUntil=0;id('announce').textContent=''}

function tabStops(panel){
 const selector='button, input, select, textarea, a[href], [contenteditable="true"], [tabindex]';
 const candidates=[...panel.querySelectorAll(selector)].filter(el=>el.tabIndex>=0&&!el.matches(':disabled')&&!el.closest('[inert]')&&el.getClientRects().length);
 return candidates.filter(el=>{
  if(el.type!=='radio'||!el.name)return true;
  const group=candidates.filter(other=>other.type==='radio'&&other.name===el.name&&other.form===el.form);
  return el===(group.find(radio=>radio.checked)??group[0]);
 });
}

function trapTab(event){
 if(event.key!=='Tab')return;
 const veil=id('veil');
 if(veil.hidden)return;
 const controls=tabStops(veil);
 const index=controls.indexOf(document.activeElement);
 if(controls.length===0){
  event.preventDefault();
  veil.querySelector('.panel').focus();
 }else if(index<0||(event.shiftKey?index===0:index===controls.length-1)){
  event.preventDefault();
  controls[event.shiftKey?controls.length-1:0].focus();
 }
 event.stopPropagation();
}
id('veil').addEventListener('keydown',trapTab,true);

export function showModal(title,copy,body,buttons=[],{native=false}={}){
 setWeatherSound(0,0,false);
 const veil=id('veil');
 if(native)veil.dataset.renderer='three';else delete veil.dataset.renderer;
 if(!backgroundInert.size){
  const active=document.activeElement;
  focusBeforeModal=active instanceof HTMLElement&&!veil.contains(active)&&active!==document.body?active:id('world');
  for(const el of veil.parentElement.children){
   if(el===veil||!(el instanceof HTMLElement))continue;
   backgroundInert.set(el,el.inert);
   el.inert=true;
  }
 }
 id('modalTitle').textContent=title;
 id('modalCopy').textContent=copy;
 const content=id('modalBody');
 content.replaceChildren();
 if(typeof body==='string')content.innerHTML=body;
 else if(body)content.append(body);
 const actions=id('modalBtns');
 actions.replaceChildren();
 for(const [label,callback] of buttons){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=label;
  button.onclick=callback;
  actions.append(button);
 }
 veil.hidden=false;
 const panel=veil.querySelector('.panel');
 panel.scrollTop=0;
 const first=content.querySelector('[autofocus]')??actions.firstElementChild??tabStops(panel)[0]??panel;
 first.focus({preventScroll:true});
}

export function hideModal(){
 id('veil').hidden=true;
 delete id('veil').dataset.renderer;
 for(const [el,value] of backgroundInert)el.inert=value;
 backgroundInert.clear();
 const restore=focusBeforeModal;
 focusBeforeModal=null;
 (restore?.isConnected&&!restore.matches(':disabled')&&!restore.closest('[hidden],[inert]')?restore:id('world')).focus({preventScroll:true});
}

export const help='<div class="helpgrid"><kbd>WASD / 方向键</kbd><span>移动</span><kbd>左键</kbd><span>点地移动，点敌人用左槽技能</span><kbd>右键</kbd><span>朝指针施放右槽技能</span><kbd>Shift + 左键</kbd><span>原地使用左槽技能</span><kbd>J / 空格</kbd><span>普攻 / 翻滚</span><kbd>F / Q</kbd><span>施法 / 治疗</span><kbd>E / 点击提示</kbd><span>与附近目标互动</span><kbd>Tab</kbd><span>边走边看叠加地图</span><kbd>B / C / T</kbd><span>装备行囊 / 属性 / 技能树</span><kbd>G / R</kbd><span>五幕远征 / 施放战技</span><kbd>I / M</kbd><span>行装 / 暂停查看全图</span><kbd>Esc</kbd><span>暂停或返回</span></div>';

function write(idName,value){
 const element=id(idName),text=String(value);
 if(element.textContent!==text)element.textContent=text;
}
function description(button,label){
 if(button.title!==label){button.title=label;button.setAttribute('aria-label',label)}
}
function metric(name,value,max){
 const element=id(name);
 if(element.getAttribute('aria-valuemax')!==String(max))element.setAttribute('aria-valuemax',max);
 if(element.getAttribute('aria-valuenow')!==String(value))element.setAttribute('aria-valuenow',value);
}
function setSlot(action,name,icon,details,base=null){
 const slot=hudData.skills[action]??={time:0,duration:1,disabled:false};
 slot.name=name;slot.icon=icon;slot.base=base;description(id('hud-'+action),details);
}
export function updateChapterHUD(profile,zone,stats){
 const weaponId=profile.weapon,spellId=profile.spell,weapon=WEAPONS[weaponId];
 equippedSpell=SPELLS[spellId];equippedSpellId=spellId;
 updateMouseHUD(profile);
 const level=profile.level,xp=profile.xp,nextXp=LEVEL_XP[level],floor=LEVEL_XP[level-1];
 hudData.level=level;hudData.embers=profile.embers;
 hudData.vocation=VOCATIONS[profile.vocation].name;
 hudData.xp=nextXp===undefined?1:clamp((xp-floor)/(nextXp-floor),0,1);
 write('heroLevel',level);write('heroEmbers',hudData.embers);write('vocationName',hudData.vocation);
 metric('xpRail',Math.round(hudData.xp*100),100);
 setAreaHUD(mapAt(zone)?.name??ZONE_NAMES[zone]??ZONE_NAMES.moor);
 setSlot('strike',weapon.name,weaponId,weapon.name+' (J)，连按或按住发动连击');
 if(stats.weaponBase){
  const b=stats.weaponBase,action=b.family==='bow'?'射击':['staff','scepter'].includes(b.family)?'杖击':b.family==='pole'?'突刺':'挥击';
  setSlot('strike',action,'sword',b.name+' (J)　'+stats.minDamage+'–'+stats.maxDamage+' 伤害',b.id);
 }
 const tech=activeTalent(profile.build,level);
 setSlot('talent',tech?.name??'战技',tech?.mode==='heal'?'ward':tech?.mode==='frost'?'frost':'clapper',tech?tech.name+' (R)，消耗 '+tech.cost+' 灯油':'打开技能树 (R)');
 setSlot('flare',equippedSpell.name,spellId,equippedSpell.name+' (F)，消耗 '+equippedSpell.cost+' 灯油');
 setSlot('potion','药剂','potion','喝下疗伤药剂 (Q)');
 setSlot('dodge','翻滚','dodge','闪避翻滚 (空格)');
}
export function updateMouseHUD(profile){
 mouseBindings=Object.fromEntries(['left','right'].map(side=>[side,mouseSkill(profile,profile.mouse[side])]));
 for(const [side,skill] of Object.entries(mouseBindings)){
  const label=side==='left'?'左键':'右键';
  description(id('mouse-'+side),label+' · '+skill.name+'。点击更换绑定技能');
 }
}
export function setAreaHUD(area){
 if(area===hudData.area)return;
 hudData.area=area;write('mapCaption',area);description(id('mapButton'),'展开'+area+'地图 (M)');
}
export function meters(a){
 const maxHp=a.maxHp??100,maxOil=a.maxOil??100;
 hudData.hp=Math.ceil(clamp(a.hp,0,maxHp));hudData.oil=Math.floor(clamp(a.oil,0,maxOil));hudData.potions=a.potions;
 hudData.hpRatio=clamp(a.hp/maxHp,0,1);hudData.oilRatio=clamp(a.oil/maxOil,0,1);
 write('hp',hudData.hp);write('oil',hudData.oil);write('pots',a.potions);
 metric('healthOrb',hudData.hp,maxHp);metric('oilOrb',hudData.oil,maxOil);
 const spellTime=a.cooldowns['spell:'+equippedSpellId]??0,talentTime=a.cooldowns['talent:'+a.technique?.id]??0;
 if(equippedSpell===SPELLS.recall){
  const returning=a.recallTime>0;
  setSlot('flare',returning?'回到镜印':'返照','recall',returning?'返回镜印 (F)，剩余 '+Math.ceil(a.recallTime)+' 秒':'返照 (F)，消耗 26 灯油留下镜印');
 }
 const states={
  strike:[a.swing,a.swingDuration||.48,false],
  dodge:[a.rollCd,1.05,a.rollCd>.01],
  flare:[spellTime,equippedSpell.cooldown,!(equippedSpellId==='recall'&&a.recallTime>0)&&(a.oil<equippedSpell.cost||spellTime>.01)],
  talent:[talentTime,a.technique?.cooldown??1,!!a.technique&&(talentTime>.01||a.oil<a.technique.cost)],
  potion:[0,1,a.potions<1||a.hp>=maxHp],
 };
 for(const [action,[time,duration,disabled]] of Object.entries(states)){
  Object.assign(hudData.skills[action],{time,duration,disabled});
  const button=id('hud-'+action);if(button.disabled!==disabled)button.disabled=disabled;
 }
 hudData.mouse=Object.fromEntries(Object.entries(mouseBindings).map(([side,skill])=>{
  const time=a.cooldowns[skill.key]??0,returning=skill.key==='spell:recall'&&a.recallTime>0;
  return [side,{name:returning?'回到镜印':skill.name,time,ready:returning||time<.01&&a.oil>=(skill.cost??0)}];
 }));
}
export function updateBossHUD(boss){
 const element=id('bossStatus');element.hidden=!boss;
 if(boss){description(element,boss.name+'的生命');metric('bossStatus',Math.ceil(boss.hp),boss.max)}
}
export function setWeatherHUD(key,label){
 if(key===hudData.weatherKey)return;
 hudData.weatherKey=key;hudData.weatherLabel=label;write('weatherName',label);
}

const isometricAngle=Math.PI/4;
const cos=Math.cos(isometricAngle);
const sin=Math.sin(isometricAngle);
const defaultBounds={minX:-18,maxX:18,minZ:-21,maxZ:21};

function symbol(ctx,type,x,y,r,direction=0){
 ctx.save();
 ctx.translate(x,y);
 ctx.scale(r,r);
 ctx.fillStyle=markerColors[type]??markerColors.travel;
 ctx.strokeStyle='#191d17';
 ctx.lineWidth=.37;
 ctx.lineJoin='round';
 ctx.beginPath();
 if(type==='player'){
  ctx.rotate(direction);
  ctx.moveTo(0,-1.24);ctx.lineTo(.86,.93);ctx.lineTo(0,.5);ctx.lineTo(-.86,.93);
 }else if(type==='shop'){
  ctx.moveTo(-.88,-.24);ctx.lineTo(-.62,-.91);ctx.lineTo(.62,-.91);ctx.lineTo(.88,-.24);
  ctx.lineTo(.64,-.03);ctx.lineTo(.64,.88);ctx.lineTo(-.64,.88);ctx.lineTo(-.64,-.03);
 }else if(type==='travel'){
  ctx.moveTo(-.95,-.75);ctx.lineTo(.26,-.75);ctx.lineTo(1.06,-.15);ctx.lineTo(.26,.46);
  ctx.lineTo(-.12,.46);ctx.lineTo(-.12,.98);ctx.lineTo(-.55,.98);ctx.lineTo(-.55,.46);ctx.lineTo(-.95,.46);
 }else if(type==='altar'){
  ctx.moveTo(0,-1.16);ctx.lineTo(.91,0);ctx.lineTo(0,1.16);ctx.lineTo(-.91,0);
 }else if(type==='cache'){
  ctx.rect(-.9,-.62,1.8,1.32);ctx.moveTo(-.88,-.14);ctx.lineTo(.88,-.14);
 }else if(type==='hunt'){
  ctx.moveTo(-.8,-1);ctx.lineTo(.77,.38);ctx.lineTo(.82,.91);ctx.lineTo(.32,.68);
  ctx.lineTo(0,.34);ctx.lineTo(-.65,.96);ctx.lineTo(-.92,.58);ctx.lineTo(-.24,-.03);
 }else if(type==='cover'){
  ctx.moveTo(-.77,-.75);ctx.lineTo(.77,-.75);ctx.lineTo(.74,.25);ctx.lineTo(0,1.05);ctx.lineTo(-.74,.25);
 }else if(type==='camp'){
  ctx.moveTo(-1,.86);ctx.lineTo(0,-1.01);ctx.lineTo(1,.86);ctx.lineTo(.28,.86);
  ctx.lineTo(0,.25);ctx.lineTo(-.28,.86);
 }else{
  ctx.arc(0,0,.82,0,Math.PI*2);
 }
 ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
}

export function createMapLegend(world){
 const element=document.createElement('div');
 element.className='maplegend area-legend';
 const present=new Set((world.mapMarkers??world.markers??[]).map(marker=>marker.type));
 if(world.cover?.length)present.add('cover');
 const types=['player','shop','travel','altar','cache','hunt','cover','camp','enemy'].filter(type=>type==='player'||present.has(type)||(type==='enemy'&&world.zone!=='camp'));
 for(const type of types){
  const item=document.createElement('span');
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=28;canvas.setAttribute('aria-hidden','true');
  symbol(canvas.getContext('2d'),type,14,14,8.5);
  item.append(canvas,markerLabels[type]);element.append(item);
 }
 return element;
}

export function drawMap(el,world,foes,big=false){
 const ctx=el.getContext('2d'),w=el.width,h=el.height;
 const player=world.hero.position;
 const bounds=world.bounds??defaultBounds;
 const center=big?{x:(bounds.minX+bounds.maxX)/2,z:(bounds.minZ+bounds.maxZ)/2}:player;
 const span=(bounds.maxX-bounds.minX)*cos+(bounds.maxZ-bounds.minZ)*sin;
 const scale=big?(Math.min(w,h)-26)/Math.max(18,span):Math.min(w,h)/22;
 const fallbackWidth=big?Math.min(500,Math.max(180,innerWidth*.92-58)):150;
 const displayPixel=w/(el.clientWidth||fallbackWidth);
 const point=(x,z)=>({x:w/2+((x-center.x)*cos-(z-center.z)*sin)*scale,y:h/2+((x-center.x)*sin+(z-center.z)*cos)*scale});
 el.dataset.worldMap=world.zone??'moor';
 ctx.imageSmoothingEnabled=false;
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#202720';ctx.fillRect(0,0,w,h);
 ctx.save();ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.rotate(isometricAngle);ctx.translate(-center.x,-center.z);
 if(world.groundImage){ctx.globalAlpha=.61;ctx.drawImage(world.groundImage,-32,-32,64,64);ctx.globalAlpha=1}
 ctx.strokeStyle='#aaa58b';ctx.lineWidth=.2;ctx.beginPath();
 for(const [x,z,a] of world.positions?.walls??[]){
  const dx=Math.cos(a)*1.8,dz=-Math.sin(a)*1.8;ctx.moveTo(x-dx,z-dz);ctx.lineTo(x+dx,z+dz);
 }
 ctx.stroke();ctx.restore();
 const marks=world.mapMarkers??world.markers??[{x:SHRINE.x,z:SHRINE.z,type:'altar',name:'荒原钟架'}];
 for(const cover of world.cover??[]){
  const p=point(cover.x,cover.z);symbol(ctx,'cover',p.x,p.y,(big?5.3:3.7)*displayPixel);
 }
 for(const e of foes??[]){
  if(e.dead)continue;
  const p=point(e.obj.position.x,e.obj.position.z);
  symbol(ctx,'enemy',p.x,p.y,(e.boss?4.6:3.0)*displayPixel);
 }
 const labels=[];
 for(const mark of marks){
  const p=point(mark.x,mark.z),type=mark.type;
  if(p.x<-8||p.y<-8||p.x>w+8||p.y>h+8)continue;
  symbol(ctx,type,p.x,p.y,(big?5.8:4.1)*displayPixel);
  if(big&&mark.name)labels.push({x:p.x,y:p.y,name:mark.name});
 }
 const p=point(player.x,player.z);
 symbol(ctx,'player',p.x,p.y,(big?5.2:4.3)*displayPixel,Math.PI+isometricAngle-(world.hero.rotation?.y??0));
 if(big){
  const labelHeight=14*displayPixel;
  ctx.font=(12.5*displayPixel)+'px "Microsoft YaHei", sans-serif';ctx.textBaseline='middle';ctx.lineJoin='round';
  const occupied=[];
  for(const {x,y,name} of labels){
   const width=ctx.measureText(name).width;
   const left=clamp(x+8*displayPixel,3,w-width-3);
   let top=clamp(y,labelHeight,h-labelHeight);
   while(top+labelHeight<h&&occupied.some(b=>Math.abs(top-b.y)<labelHeight&&left<b.x+b.w&&left+width>b.x))top+=labelHeight;
   occupied.push({x:left,y:top,w:width});
   ctx.strokeStyle='#1c211c';ctx.lineWidth=2.5*displayPixel;ctx.strokeText(name,left,top);
   ctx.fillStyle='#eee4cc';ctx.fillText(name,left,top);
  }
 }
}
let context,muted=false,weatherAudio;
export function setWeatherSound(rain,wind,active){
 if(!context)return;
 const audible=!muted&&active&&context.state==='running';
 if(!weatherAudio&&audible&&(rain>0||wind>0))weatherAudio=createWeatherAudio(context);
 weatherAudio?.set(rain,wind,audible);
}
export function unlockAudio(){if(muted)return;try{context??=new AudioContext();if(context.state==='suspended')context.resume().catch(()=>{})}catch{}}
export function combatSound(name,weight=1){if(context&&!muted){playCombatSound(context,name,weight);if(__DEVTEST__)window.dispatchEvent(new CustomEvent('moor-foley',{detail:{name,weight}}))}}
export function sound(action){if(muted)return;try{context??=new AudioContext();if(context.state==='suspended')context.resume().catch(()=>{});const notes={bell:[174,.85,'sine'],swing:[145,.12,'triangle'],hit:[80,.14,'triangle'],dodge:[230,.13,'sine'],flare:[520,.4,'sine'],potion:[430,.25,'sine'],death:[95,.7,'triangle'],warn:[165,.31,'sine'],win:[390,.7,'sine']}[action];if(!notes)return;
 const [hz,d,type]=notes,now=context.currentTime;for(let n=0;n<(action==='bell'?4:2);n++){const o=context.createOscillator(),g=context.createGain();o.type=type;o.frequency.setValueAtTime(hz*(n===0?1:n*2.3),now);o.frequency.exponentialRampToValueAtTime(hz*(action==='win'?1.5:.68)*(n===0?1:n*2.3),now+d);g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.075/(n+1),now+.012);g.gain.exponentialRampToValueAtTime(.0001,now+d*(1+n*.2));o.connect(g).connect(context.destination);o.start(now);o.stop(now+d*2)}}catch{}}
export function toggleSound(){muted=!muted;const btn=id('sound');hudData.muted=muted;btn.setAttribute('aria-pressed',String(!muted));btn.title=muted?'开启声音':'关闭声音';if(muted)setWeatherSound(0,0,false);else sound('potion');announce(muted?'声音已关闭':'声音已开启')}

