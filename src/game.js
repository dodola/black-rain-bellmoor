import * as T from 'three';
import {buildWorld,clamp} from './world.js';
import {icons} from './icons.js';
import {ui,hudData,setQuest,announce,clearAnnouncement,setAreaHUD,updateBossHUD,setWeatherHUD,showModal,hideModal,help,meters,drawMap,sound,toggleSound,combatSound,unlockAudio,updateChapterHUD,updateMouseHUD,createMapLegend,setWeatherSound} from './ui.js';
import {Effects} from './fx.js';
import {CombatEffects} from './combat-effects.js';
import {Motion,bladeContact,distalContact} from './motion.js';
import {STRIKES} from './strikes.js';
import {AREAS,ENEMIES,ENCOUNTERS} from './chapter.js';
import {createProgress,WEAPONS,SPELLS,canEnter,mouseSkill,mouseSkills} from './progression.js';
import {art} from './expedition-art.js';
import {createOutfitter,createCharmChoice} from './outfitter.js';
import {charmPower} from './charms.js';
import {readyHunter,hunterDefense,stepHunter,HUNTER_STANCE} from './hunter-fight.js';
import {HunterTells} from './hunter-tells.js';
import {equipHeroModel} from './armory-visual.js';
import {ChapterMagic} from './chapter-magic.js';
import {MirrorRays} from './mirror-ray.js';
import {WEATHER_LABELS} from './weather.js';
import {sites,districtAt} from './frontier.js';
import {Survey} from './survey.js';
import {drawFieldMap} from './field-map.js';
import {mapAt,nextMap,stageDone,roster,enemyBudget,guardianName,ACT_NAMES,shrines,loreFor} from './expedition.js';
import {createWorldbook} from './worldbook.js';
import {createExpeditionPanel} from './expedition-ui.js';
import {activeTalent} from './character-build.js';
import {equipExpeditionWeapon,clearExpeditionWeapon,setExpeditionWeaponPhase} from './weapon-models.js';
import {ExpeditionVFX} from './expedition-vfx.js';
import {FieldCombat} from './expedition-combat.js';
import {GroundLabels} from './ground-labels.js';
import {ScreenHUD} from './screen-hud.js';
import {EquipmentScreen} from './equipment-screen.js';
import {PIXEL_PRESETS} from './pixel.js';

const $=ui.id, keys=new Set(), V=(x=0,z=0)=>new T.Vector2(x,z);
const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const localDir=(p,q)=>V(q.x-p.x,q.z-p.z).normalize();
const vec3=d=>new T.Vector3(d.x,0,d.y);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const angleDiff=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
const dtStep=1/60;
const oldBase=new T.Vector3(),oldTip=new T.Vector3(),base=new T.Vector3(),tip=new T.Vector3();
const lensGeometry=new T.OctahedronGeometry(.19),lensMaterial=new T.MeshBasicMaterial({color:0xa4e8dd});
const events=[];
const progress=createProgress();
const survey=new Survey(progress);
const surveys=new Map([['moor',survey]]);
let fieldSurvey=survey,expeditionStage=null,fieldCombat,fieldVFX,groundLabels,mounted=null,technique=null,dropMarkers=[],dropSource=null;
let fieldFight=null,region='',overlayOn=false,overviewCanvas=null;
let magic,mirrors,characterStats,equipmentRevision='',hintMarker=null;
let hunterTells,huntHooks,hunter=null,huntEnding=0,huntDrop=null;
let screenHud,equipmentScreen,world,fx,combat,hero,heroRig,a,mode='loading',quest=0,foes=[],fallen=0;
let target=null,targetSkill='attack',destination=null,waypoints=[],goalInteraction=false,nextChasePath=0;
let time=0,simTime=0,accum=0,lastFrame=0,bossPause=0,lastHud=0,hitstop=0,ending=0;
let redraw=true,lastDrawMode='';

function note(type,detail={}){if(__DEVTEST__){events.push({type,at:simTime,...detail});if(events.length>256)events.shift()}}
function heroState(){return {hp:100,oil:100,potions:2,swing:0,swingDuration:.48,rollCd:0,roll:0,cooldowns:{},immune:0,hurt:0,
 attack:null,stage:-1,comboGrace:0,pending:0,swingAim:null,cast:0,lit:false,flinch:0,ward:0,
 recallTime:0,anchor:null,velocity:V(),rollDir:V(),rollYaw:0,rollTurn:0,knock:V(),
 footwork:0,footClip:null,spurReady:false}}
function face(obj,d,dt=1){if(d.lengthSq()<.001)return 0;
 const change=angleDiff(obj.rotation.y,Math.atan2(d.x,d.y))*Math.min(1,dt*16);
 obj.rotation.y+=change;return change}
function clearDestination(){target=null;targetSkill='attack';destination=null;goalInteraction=false;waypoints=[];nextChasePath=0}
function clearInput(){keys.clear();clearDestination();if(a){a.pending=0;a.swingAim=null;a.velocity.set(0,0)}}
function applyProfile(heal=false){
 const state=progress.state,stats=progress.stats(),oldMax=a.maxHp??stats.maxHp;
 a.maxHp=stats.maxHp;a.hp=heal?stats.maxHp:clamp(a.hp+(stats.maxHp-oldMax),1,stats.maxHp);
 const maxOil=a.maxOil??100;a.maxOil=stats.maxOil;a.oil=heal?a.maxOil:clamp(a.oil+a.maxOil-maxOil,0,a.maxOil);
 technique=activeTalent(state.build,state.level);a.technique=technique;
 a.potions=state.potions;
 characterStats=stats;
 world.setWickState(state.wick);
 world.setHuntMapped(state.huntClue||state.hunterWins>0);
 world.setFieldLights(state.stones);
 if(huntDrop&&!state.pendingClaim){huntDrop=null;world.showHuntSeal(null)}
 if(!charmPower(state,'spur'))a.spurReady=false;
 const visual=(stats.weaponBase?.id??state.weapon)+'|'+state.vocation;
 if(visual!==equipmentRevision){
  if(stats.weaponBase)mounted=equipExpeditionWeapon(hero,world.weaponLibrary,stats.weaponBase,state.vocation);
  else{if(mounted)clearExpeditionWeapon(hero,state.weapon,state.vocation);mounted=null;equipHeroModel(hero,state.weapon,state.vocation)}
  equipmentRevision=visual;combat.resetTrail();
 }
 const drops=progress.drops;
 if(dropSource!==drops){dropSource=drops;dropMarkers=groundLabels.replace(drops,state.gear);world.syncDrops(drops)}
 world.syncChests(state);
 updateChapterHUD(state,world.zone,stats);meters(a)
}
function newGame(){enterZone(progress.state.zone||'camp',progress.state.fieldStone)}
function enterZone(zone,stoneId=null){
 if(!canEnter(zone,progress.state))return;
 const site=zone==='moor'&&survey.unlocked(stoneId)?sites.find(s=>s.id===stoneId):null;
 fieldFight=null;expeditionStage=null;region='';overviewCanvas=null;dropSource=null;fieldCombat.reset();
 clearInput();for(const e of foes){world.scene.remove(e.obj);e.anim.dispose()}
 hunter=null;huntEnding=0;huntDrop=null;world.showHuntSeal(null);hunterTells.clear();
 foes=[];fx.clear();combat.clear();magic.clear();mirrors.clear();world.setZone(zone);heroRig.reset();a=heroState();fallen=0;quest=0;bossPause=0;hitstop=0;ending=0;accum=0;simTime=0;events.length=0;
 progress.checkpoint(zone,site?.id);if(zone==='camp')progress.restockAtCamp();
 const map=mapAt(zone);
 if(map&&!surveys.has(zone))surveys.set(zone,new Survey(progress,map));
 fieldSurvey=surveys.get(zone)??survey;
 applyProfile(true);const start=site||map?.start||AREAS[zone].start;hero.position.set(start.x,0,start.z);hero.rotation.set(0,.22,0);world.follow(1,true);mode='play';hideModal();
 clearAnnouncement();hudData.reset=true;
 if(zone==='camp'){setQuest(progress.state.complete?'钟声归于火塘':progress.state.unlockedChapel?'断钟之路':'荒原的钟声',progress.state.courtCleared?'在营地整备，从路标重访旧地':progress.state.complete?'从旅行路标前往雨镜庭院':progress.state.unlockedChapel?'整备后，从路标前往礼拜堂':'拜访灯油商，从路标前往荒原')}
 else if(map){fieldSurvey.reveal(start.x,start.z);expeditionObjective();announce(map.name)}
 else if(zone==='moor'){survey.reveal(start.x,start.z);setMoorObjective()}
 else if(zone==='court'){setQuest('雨歇之后','沿镜池边的石路，找到裂开的祭镜')}
 else{setQuest('沉默的唱诗席','走到残破祭坛前，唤醒看守者')}
 updateHUD();if(!progress.state.vocationChosen)openOutfitter('vocation')
}
function makeEnemy(name,x,z,slot){
 const spec=ENEMIES[name],obj=world.spawn(name,x,z),hp=spec.hp,boss=!!spec.boss;
 const e={kind:name,tag:world.zone+'/'+name+'/'+slot,obj,anim:new Motion(obj,world.clips[name]),boss,hp,max:hp,state:'chase',timer:0,dead:false,
 dir:V(),knock:V(),speed:spec.speed,wind:spec.wind,reach:spec.reach,damage:spec.damage,slow:0,broken:0,verse:0,phaseTwo:false,
 bell:name==='warden'?obj.getObjectByName('Bell'):null,smashDuration:name==='effigy'?.72:boss?.68:.57,smashHit:false,entered:0,corpse:0,route:[],nextPath:0};
 if(name==='effigy'){
  e.lens=new T.Mesh(lensGeometry,lensMaterial);
  obj.getObjectByName('MirrorFocus').add(e.lens);
 }
 foes.push(e);return e
}
function setMoorObjective(){
 if(quest===3)setQuest('礼拜堂之路','从北方岗哨进礼拜堂，或继续探索荒原');
 else setQuest('荒原的钟声','循车辙找到旧钟，沿岔路寻找传送石阵');
}
function roamingMode(){return quest===3&&world.zone!=='moor'?'explore':'play'}
function expeditionObjective(){
 const map=world.expedition,run=progress.state.journey.runs[map.id];
 const missing=map.sites.slice(0,2).filter((_,i)=>!stageDone(map,run,i));
 const copy=missing.length?'扫清哨地　'+missing.map(p=>p.name).join('、'):!stageDone(map,run,2)?'前往'+map.sites[2].name+'，击败'+guardianName(map):
  nextMap(map)?'守关者已败。打开宝箱，沿古道前往'+nextMap(map).name:'暮祷终钟已经熄灭。收取守关宝箱，或重返古道寻宝。';
 setQuest(map.name,copy);
}
function startExpeditionFight(stage){
 const map=world.expedition,run=progress.state.journey.runs[map.id],site=map.sites[stage];
 if(expeditionStage!==null||stageDone(map,run,stage))return;
 if(stage===2&&![0,1].every(i=>stageDone(map,run,i)))return;
 expeditionStage=stage;clearDestination();
 roster(map,stage).forEach((kind,i)=>{
  if(run.kills.includes(stage+'-'+i))return;
  const offset=[[-1.7,-1.1],[1.9,-.5],[.3,2.4]][i],e=makeEnemy(kind,site.x+offset[0],site.z+offset[1],stage+'-'+i);
  const budget=enemyBudget(map,stage,i);e.expedition={stage,index:i,round:run.round};e.hp=e.max=Math.round(e.hp*budget.hp);
  e.damage=Math.round(e.damage*budget.attack);fieldVFX.dressEnemy(e.obj,map.act,budget.finale?'boss':budget.elite);
  if(budget.finale)e.champion=true;
 });
 setQuest(site.name,stage===2?'击败'+guardianName(map):'击退守卫，打通古道');sound('bell');note('expeditionEncounter',{map:map.id,stage});
}
function updateExpedition(){
 const map=world.expedition;fieldSurvey.reveal(hero.position.x,hero.position.z);
 if(expeditionStage!==null){
  const site=map.sites[expeditionStage];if(dist(hero.position,site)<29)return;
  const lost=foes.filter(e=>!e.dead&&e.expedition);
  for(const e of lost){if(e.warning)fx.cancel(e.warning);if(target===e)clearDestination();world.scene.remove(e.obj);e.anim.dispose()}
  foes=foes.filter(e=>!lost.includes(e));expeditionStage=null;expeditionObjective();
 }
 const nearby=map.sites.findIndex(s=>dist(hero.position,s)<9);if(nearby>=0)startExpeditionFight(nearby);
}
function gearRoom(tab='gear'){
 if(!['play','explore','travel','fieldGear'].includes(mode))return;
 if(fieldFight||expeditionStage!==null||quest===1||quest===2||hunter&&!hunter.dead){announce('附近还有敌人，清场后可以整备');return}
 clearInput();cancelSwing();a.cast=0;mode='fieldGear';ui.hint.hidden=true;
 const body=createExpeditionPanel(progress,{tab,camp:world.zone==='camp',onChange:()=>applyProfile(),onClose:()=>{hideModal();mode=roamingMode()}});
 showModal('行旅手册','',body,[],{native:true});
}
function openWorldbook(){
 if(!['play','explore','travel','worldbook'].includes(mode))return;
 if(fieldFight||expeditionStage!==null||quest===1||quest===2||hunter&&!hunter.dead){announce('击退守敌后才能启程');return}
 clearInput();cancelSwing();mode='worldbook';ui.hint.hidden=true;
 const close=()=>{hideModal();mode=roamingMode()};
 const chart=createWorldbook(progress,{current:world.zone,enter:enterZone,close,replay:id=>{
  if(progress.replayMap(id))enterZone(id);else announce('装备空间已满，先整理行囊再出发');
 }});
 showModal('五幕远征',progress.state.journey.cleared.length+' / 20 地区已通关',chart,[['收起地图册',close]]);
}
function fieldSlot(site,i){return 'frontier-'+site.id+'-'+i}
function updateFrontier(){
 survey.reveal(hero.position.x,hero.position.z);
 const district=districtAt(hero.position.x,hero.position.z);
 if(region!==district){if(region)announce(district);region=district;setAreaHUD(region)}
 if(quest===1||quest===2||(hunter&&!hunter.dead)||mode!=='play')return;
 if(fieldFight){
  if(dist(hero.position,fieldFight)<22)return;
  for(const e of foes.filter(e=>e.field===fieldFight)){
   if(e.warning)fx.cancel(e.warning);if(target===e)clearDestination();
   world.scene.remove(e.obj);e.anim.dispose();
  }
  foes=foes.filter(e=>e.field!==fieldFight);fieldFight=null;setMoorObjective();
 }
 const site=sites.find(s=>dist(hero.position,s)<10);
 if(!site||survey.unlocked(site.id))return;
 site.enemies.forEach(([kind,x,z],i)=>{
  const slot=fieldSlot(site,i);
  if(!progress.state.rewards.includes('moor/'+kind+'/'+slot)){
   const e=makeEnemy(kind,x,z,slot);e.field=site;fieldFight=site;
  }
 });
 if(fieldFight){
  clearDestination();setQuest(site.name,'击退石阵旁的守敌，再触碰石阵');note('fieldEncounter',{id:site.id});
 }
}
function startEncounter(marker){
 if(mode!=='play'||quest!==0||hunter&&!hunter.dead)return;
 const stage=ENCOUNTERS[world.zone];clearInput();quest=1;sound('bell');fx.ring(marker.x,marker.z,1.4,0xffcb68,1,2);
 stage.minions.forEach((spawn,i)=>makeEnemy(...spawn,i));
 setQuest(stage.startTitle,stage.countLabel+'　0 / '+stage.minions.length);announce(stage.startMessage)
}
function showHuntChoice(){
 clearInput();mode='huntReward';ui.hint.hidden=true;
 const close=()=>{hideModal();mode='play';setMoorObjective();updateHUD()};
 if(progress.state.pendingClaim){
  const choices=createCharmChoice(progress,{onChange:()=>applyProfile(),onClose:close});
  showModal('断钟猎手的猎印','从猎手的挂链中取下一枚护符。',choices,[]);
 }else showModal('猎钟归寂','你已集齐这位猎手的三枚猎印。',null,[['返回荒原',close]]);
}
function beginHunt(){
 if(progress.state.pendingClaim){showHuntChoice();return}
 if(hunter){
  world.scene.remove(hunter.obj);hunter.anim.dispose();foes=foes.filter(e=>e!==hunter);
 }
 clearInput();hunter=makeEnemy('hunter',10,-7.4,'east');readyHunter(hunter);
 setQuest('东岔的断钟猎手','横扫退半步，重劈向侧方闪身');note('huntBegin');sound('bell');updateHUD();
}
function winHunt(){
 const first=progress.state.hunterWins===0;
 progress.recordHunterWin();applyProfile();clearInput();cancelSwing();a.cast=0;a.roll=0;
 hunterTells.clear();
 const p=hunter.obj.position;fx.ring(p.x,p.z,.71,0xedc577,.75,1.15);
 if(progress.state.pendingClaim){
  const spot=p.clone();world.walk(spot,.38,.43);world.showHuntSeal(spot);
  huntDrop={id:'huntDrop',name:'猎印坠',action:'拾取猎印',x:spot.x,z:spot.z,height:.55};
 }
 if(first)announce('断钟猎手倒下　余烬 +22　经验 +20');
 huntEnding=.78;mode='huntWon';note('huntWin',{claim:progress.state.pendingClaim});
}
function goTo(pos,interact=false){
 clearDestination();goalInteraction=interact;const end=world.limitPoint(pos);
 waypoints=world.route(hero.position,end);destination=waypoints.shift()||null;if(!interact&&destination)fx.ring(end.x,end.z,.32,0xf3d393,.52,.65)
}
function availableMarkers(){
 if(mode!=='play'&&mode!=='explore')return [];
 if(quest===1||quest===2||fieldFight||expeditionStage!==null||hunter&&!hunter.dead)return dropMarkers;
 const marks=world.markers.filter(marker=>marker.type!=='altar'||quest===0);
 if(huntDrop)marks.push(huntDrop);marks.push(...dropMarkers);return marks
}
function openOutfitter(kind){
 if(!['play','explore','fire'].includes(mode))return;
 if(quest===1||quest===2||fieldFight||expeditionStage!==null||hunter&&!hunter.dead){announce('先结束这场战斗再整备');return}
 const fieldMode=mode==='explore'?'explore':'play';clearInput();cancelSwing();a.cast=0;a.roll=0;mode=kind;ui.hint.hidden=true;
 const body=createOutfitter(progress,{kind,onChange:()=>{applyProfile(world.zone==='camp');heroRig.locomotion(0,4.1)},onClose:()=>{mode=fieldMode;applyProfile();hideModal()}});
 const titles={shop:'灯油商',gear:'行装',vocation:'选择职业'};
 showModal(titles[kind],'',body,[],{native:kind==='gear'})
}
function activate(marker){
 if(!marker||!availableMarkers().includes(marker))return;
 if(dist(hero.position,marker)>2.65){goTo(marker,marker);return}
 clearInput();ui.hint.hidden=true;
 if(marker.type==='drop'){const r=progress.pickDrop(marker.id);if(r.ok){applyProfile();sound('potion');note('groundPickup',{key:marker.id})}announce(r.message||'已拾取战利品');return}
 if(marker.id==='camp-stash'){
  if(!progress.state.journey.campGift){const r=progress.campGift();if(r.ok)applyProfile();announce(r.message||'行旅装备已收入背包');gearRoom('gear')}
  else gearRoom('stash');return;
 }
 if(world.expedition){
  const map=world.expedition,run=progress.state.journey.runs[map.id];
  if(marker.type==='oath'){
   const blessing=shrines[map.act-1],close=()=>{hideModal();mode='play'},pick=key=>{if(progress.chooseOath(map.id,key)){applyProfile();sound('bell');close();announce(key==='bless'?blessing.name:'已献上余烬，守关箱将多一份军械')}};
   const done=run.oath||run.opened.includes('vault'),buttons=done?[]:[[blessing.name+' · 受庇护',()=>pick('bless')]];
   if(!done&&progress.state.embers>=12)buttons.push(['献上 12 余烬',()=>pick('pledge')]);buttons.push(['离开',close]);
   mode='travel';showModal(marker.name,loreFor(map)[1],done?(run.oath==='bless'?blessing.effect:run.oath==='pledge'?'献礼已记入守关宝箱。':'本轮守关宝箱已打开。'):blessing.effect+'。也可献上 12 余烬，为本轮守关宝箱增加一份军械。',buttons);return;
  }
  if(marker.type==='encounter'){
   if(stageDone(map,run,marker.stage))announce(marker.name+'已清场');
   else if(marker.stage===2&&![0,1].every(i=>stageDone(map,run,i)))announce('先打通两处哨地，再挑战守关者');
   else startExpeditionFight(marker.stage);
   if(expeditionStage===null)expeditionObjective();return;
  }
  if(marker.type==='treasure'){
   if(run.opened.includes(marker.id)){gearRoom();return}
   const r=progress.openVault(map.id,marker.id);if(r.ok){applyProfile();sound('win');note('chestOpened',{id:marker.id});gearRoom()}else announce(r.message);return;
  }
  if(marker.id==='outbound'&&!stageDone(map,run,2)){announce('先击败本地守关者');return}
  mode='travel';const next=nextMap(map),buttons=[];
  if(marker.id==='outbound'&&next)buttons.push(['前往'+next.name,()=>enterZone(next.id)]);
  buttons.push(['展开五幕远征图',openWorldbook],['返回火塘营地',()=>enterZone('camp')],['留在此地',()=>{mode='play';hideModal()}]);
  showModal(marker.name,marker.id==='outbound'?'古道上的封印已经解开。':map.biome,null,buttons);return;
 }
 if(marker===huntDrop){showHuntChoice();return}
 if(marker.type==='waypoint'){
  const fresh=progress.attuneStone(marker.id);
  if(fresh){survey.revision++;world.setFieldLights(progress.state.stones);setMoorObjective();sound('bell');note('stoneLit',{id:marker.id})}
  mode='travel';const options=[['返回火塘营地',()=>enterZone('camp')],['前往旧钟平原',()=>enterZone('moor')]];
  for(const s of sites)if(s.id!==marker.id&&survey.unlocked(s.id))options.push(['传送至'+s.name,()=>enterZone('moor',s.id)]);
  if(marker.id==='ash'&&progress.state.unlockedChapel)options.push(['进入断钟礼拜堂',()=>enterZone('chapel')]);
  options.push(['留在此地',()=>{hideModal();mode='play'}]);
  showModal(marker.name,fresh?'石纹已点亮。可从营地或其他已点亮的石阵回到这里。':'这里是你在荒原的重生点。选择一个已点亮的地点。',null,options);return;
 }
 if(marker.id==='hunt'){beginHunt();return}
 if(marker.type==='altar'){startEncounter(marker);return}
 if(marker.id==='wick'){
  if(progress.advanceWick('searching')){
   applyProfile();sound('potion');announce('已拾取铜丝灯芯　回营交给灯油商');
  }
  updateHUD();return
 }
 if(marker.id==='merchant'){openOutfitter('shop');return}
 if(marker.id==='home'){enterZone('camp');return}
 if(marker.id==='fire'){
  mode='fire';progress.restockAtCamp();applyProfile(true);a.oil=a.maxOil;
  showModal('营地火塘','灯油与生命已经补足。',null,[['更换职业',()=>openOutfitter('vocation')],['整理行装',()=>openOutfitter('gear')],['离开火塘',()=>{mode='play';hideModal()}]]);return
 }
 mode='travel';const buttons=[['前往丧钟荒原',()=>enterZone('moor')]];
 buttons.push(['五幕远征地图册',openWorldbook]);
 for(const s of sites)if(survey.unlocked(s.id))buttons.push(['传送至'+s.name,()=>enterZone('moor',s.id)]);
 if(progress.state.unlockedChapel)buttons.push(['前往断钟礼拜堂',()=>enterZone('chapel')]);
 if(progress.state.complete)buttons.push(['前往雨镜庭院',()=>enterZone('court')]);
 buttons.push(['留在营地',()=>{mode='play';hideModal()}]);showModal('旅行路标',progress.state.complete?'雨后，礼拜堂外的旧庭院重新露出石路。':progress.state.unlockedChapel?'礼拜堂的路已通。':'击败荒原守钟人后，可前往断钟礼拜堂。',null,buttons)
}
function interact(){
 const ms=availableMarkers();if(!ms.length)return;
 const closest=ms.reduce((best,m)=>!best||dist(hero.position,m)<dist(hero.position,best)?m:best,null);
 activate(closest&&dist(hero.position,closest)<3.15?closest:(ms.find(m=>m.type==='altar'||m.id==='roads')||closest))
}
function stopOnContact(duration,direction,kick){
 hitstop=Math.max(hitstop,duration);
 if(!reduced.matches)world.impactCamera(direction,kick);
}
function startEnding(win){
 mode=win?'winning':'dying';ending=win?.92:.88;clearInput();cancelSwing();a.cast=0;a.roll=0;ui.hint.hidden=true;
 mirrors.clear();a.anchor=null;a.recallTime=0;
 hunterTells.clear();
 if(win){quest=3;magic.clear();a.ward=0;
  if(world.zone==='moor'){progress.unlockChapel();setQuest('礼拜堂之路','守钟人倒下，礼拜堂的封印已解开')}
  else if(world.zone==='court'){setQuest('镜雨已歇','执镜石像倒下，可在行装中装配返照')}
  else{progress.finishChapter();setQuest('断钟之路 · 完成','火塘营地重新听到了钟声')}
  heroRig.locomotion(0,4.1)}
 else heroRig.play('Fall',{duration:.80,fade:.07,restart:true});
}
function finishEnding(){
 const win=mode==='winning';mode=win?'victory':'death';sound(win?'win':'death');
 if(win&&world.zone==='moor'){showModal('钟声归寂','钟架上的封印熄灭，断钟礼拜堂已经开放。','',[['回营整备',()=>enterZone('camp')],['进入礼拜堂',()=>enterZone('chapel')],['继续探索荒原',()=>{mode='play';hideModal();setMoorObjective()}]])}
 else if(win&&world.zone==='court'){showModal('镜雨已歇','碎裂的银镜映出了你方才的身影。返照已收入行装。','',[['装配返照',()=>{progress.equip('recall');applyProfile();mode='explore';hideModal()}],['返回火塘营地',()=>enterZone('camp')],['留在庭院',()=>{mode='explore';hideModal()}]])}
 else if(win){showModal('断钟之路 · 章节完成','最后一道回声散去。穿过礼拜堂外的拱门，石阶通向雨镜庭院。','',[['返回火塘营地',()=>enterZone('camp')],['进入雨镜庭院',()=>enterZone('court')],['留在礼拜堂',()=>{mode='explore';hideModal()}]])}
 else showModal('提灯已熄','已取得的余烬和装备留在行囊中。你可以从本区入口重新出发。','',[['重新点灯',newGame],['回营整备',()=>enterZone('camp')]])
}
function damageEnemy(e,n,d,heavy,fromFlare=false,deflected=false,blow=d){
 if(e.dead)return;
 if(!deflected&&characterStats.crit&&Math.random()*100<characterStats.crit){n=Math.round(n*1.65);fieldVFX.impact('lunge',e.obj.position);note('critical',{damage:n})}
 if(e.kind==='effigy'&&e.state==='exposed'){n=Math.round(n*1.4);note('mirrorPunish',{damage:n})}
 e.hp=Math.max(0,e.hp-n);e.anim.flash(fromFlare?0xe0a35a:0xe9cf94,reduced.matches?.13:heavy?.65:.42);
 e.anim.recoil(blow,deflected?.075:e.boss?(heavy?.17:.095):heavy?.38:.25);
 e.knock.addScaledVector(d,deflected?.15:e.boss?(heavy?1.8:.58):heavy?5.3:2.8);
 if(e.hp>0){
  if(!deflected&&e.kind!=='hunter'&&(!e.boss||heavy&&e.state==='recover')){
   if(e.warning){fx.cancel(e.warning);e.warning=null}
   e.state='stagger';e.timer=e.boss?.27:heavy?.33:.19;e.anim.play('Stagger',{duration:e.timer,fade:.025,restart:true});
  }
  return;
 }
 if(e.warning){fx.cancel(e.warning);e.warning=null}e.dead=true;e.state='dead';e.corpse=0;if(e.lens)e.lens.visible=false;e.anim.play('Fall',{duration:e.kind==='effigy'?.96:.79,fade:.04,restart:true});if(target===e)clearDestination();
 if(e.expedition){
  const map=world.expedition,{round,stage,index}=e.expedition,budget=enemyBudget(map,stage,index),oldLevel=progress.state.level;
  if(progress.expeditionKill(map.id,round,stage,index,e.obj.position)){
   applyProfile();announce((progress.state.level>oldLevel?'升至 '+progress.state.level+' 级　':'')+'经验 +'+budget.xp+'　战利品落地');
  }
  const run=progress.state.journey.runs[map.id];
  if(stageDone(map,run,stage)){
   expeditionStage=null;expeditionObjective();note('expeditionStageClear',{map:map.id,stage});
   if(stage===2){sound('win');announce(nextMap(map)?'古道已开通　'+nextMap(map).name:'五幕远征完成　暮祷终钟已熄灭')}
  }
  return;
 }
 if(e.kind==='hunter'){winHunt();return}
 const loot=ENEMIES[e.kind],oldLevel=progress.state.level;
 const groundDrop=e.boss||e.kind==='guard'?{x:e.obj.position.x,z:e.obj.position.z,tier:world.zone==='moor'?1:2,boss:e.boss}:null;
 if(progress.reward(e.tag,loot.coins,loot.xp,e.kind==='effigy'?'recall':undefined,groundDrop)){applyProfile();announce((progress.state.level>oldLevel?'升至 '+progress.state.level+' 级　':'')+'余烬 +'+loot.coins+'　经验 +'+loot.xp)}
 if(e.field){
  a.oil=Math.min(a.maxOil,a.oil+8);
  if(!foes.some(other=>!other.dead&&other.field===e.field)){
   fieldFight=null;setQuest(e.field.name,'触碰石阵，将这里设为荒原传送点');note('fieldClear',{id:e.field.id});
  }
  return;
 }
 if(e.boss){startEnding(true);return}
 const fight=ENCOUNTERS[world.zone];fallen++;a.oil=Math.min(a.maxOil,a.oil+8);setQuest(fight.startTitle,fight.countLabel+'　'+fallen+' / '+fight.minions.length);
 if(fallen===fight.minions.length){quest=2;bossPause=1.05;setQuest(fight.bossTitle,world.zone==='court'?'躲到完整石镜后，反折石像的镜光':'击败'+ENEMIES[fight.boss[0]].name)}
}
function requestStrike(aim=null){
 if(mode!=='play')return false;
 a.swingAim=aim;
 if(a.attack){
  const {t,spec}=a.attack;
  // A deliberate second tap during the cut survives both hit-stop and recovery.
  a.pending=t>=spec.contact-.095?Math.max(.18,spec.chain-t+.055):.18;return true;
 }
 if(a.roll>0||a.cast>0||a.flinch>.04){a.pending=.18;return true}
 startSwing();return true;
}
function swingTarget(intent){
 const reach=mounted&&mounted.mode!=='melee'?mounted.base.reach:3.45;
 if(target&&!target.dead&&dist(hero.position,target.obj.position)<reach)return target;
 let best=null,score=Infinity;
 for(const e of foes){
  if(e.dead)continue;
  const distance=dist(hero.position,e.obj.position);if(distance>=reach)continue;
  const alignment=intent.dot(localDir(hero.position,e.obj.position));
  const cost=distance+(1-alignment)*.76;
  if(cost<score){score=cost;best=e}
 }
 return best;
}
function startSwing(){
 const aim=a.swingAim;a.swingAim=null;
 const dir=aim?.point?localDir(hero.position,aim.point):movement();
 if(!dir.lengthSq())dir.set(Math.sin(hero.rotation.y),Math.cos(hero.rotation.y));
 const focus=!aim?.point&&swingTarget(dir);if(focus)dir.copy(localDir(hero.position,focus.obj.position));
 a.stage=a.comboGrace>0?(a.stage+1)%3:0;
 const weapon=mounted?.moveset??progress.state.weapon,template=STRIKES[weapon][a.stage];
 const speed=(mounted?.base.speed??1)/(1+(characterStats.speed||0)/100),spec={...template};
 for(const key of ['time','contact','end','chain'])spec[key]*=speed;
 const ranged=mounted&&mounted.mode!=='melee';
 if(ranged){spec.time=(mounted.mode==='bow'?.76:.81)*speed;spec.contact=spec.time*mounted.release;spec.end=spec.contact+.04;spec.chain=spec.time*.89;spec.travel=0}
 const spur=a.spurReady&&a.stage<2?charmPower(progress.state,'spur'):0;
 const rolled=characterStats.minDamage+Math.random()*(characterStats.maxDamage-characterStats.minDamage);
 const strength=mounted?.mode==='cast'?characterStats.magic:characterStats.melee;
 const damage=Math.round((mounted?(spec.damage*.58+rolled)*(a.stage===2?1.15:1):spec.damage*WEAPONS[weapon].multiplier+(characterStats.damage||0))*strength*(1+spur));
 if(spur){a.spurReady=false;note('charmSpur',{bonus:spur,damage})}
 const yaw=hero.rotation.y,turn=angleDiff(yaw,Math.atan2(dir.x,dir.y));
 a.attack={t:0,spec,weapon,damage,dir,yaw,turn,ranged,planted:aim?.planted,hits:new Set(),whoosh:false,hasSample:false,punch:0,deflected:false,tipPaid:false};
 a.swing=a.swingDuration=spec.time;a.pending=0;a.comboGrace=0;
 a.velocity.multiplyScalar(.38);heroRig.play(spec.clip,{duration:spec.time,fade:.075,restart:true});
 combat.resetTrail();note('swing',{stage:a.stage,weapon,clip:spec.clip})
}
function cancelSwing(){if(mounted)setExpeditionWeaponPhase(mounted,0,false);a.attack=null;a.swing=0;a.pending=0;a.swingAim=null;a.comboGrace=0;combat.resetTrail()}
function continuesAttack(){return a.pending>0||keys.has('KeyJ')||targetSkill==='attack'&&target&&!target.dead&&dist(hero.position,target.obj.position)<meleeReach(target)}
function finishSwing(){
 const wear=mounted&&(a.attack?.ranged||a.attack?.hits.size>0)&&Math.random()<.16;
 if(mounted)setExpeditionWeaponPhase(mounted,0,false);a.attack=null;a.swing=0;a.comboGrace=.39;combat.resetTrail();
 if(wear&&progress.wear('weapon')){applyProfile();if(!mounted)announce('主手武器已损坏，回营地修理')}
}
function advanceSwing(dt){
 const s=a.attack,c=s.spec,start=s.t;s.t=Math.min(c.time,start+dt);a.swing=Math.max(0,c.time-s.t);
 hero.rotation.y=s.yaw+s.turn*ease(s.t/(c.contact*.81));
 if(!s.planted&&s.t<c.contact*.65)slide(hero.position,a.velocity,dt);else a.velocity.set(0,0);
 const fraction=t=>ease((t-(c.contact-.075))/(c.end-c.contact+.10));
 const step=c.travel*(fraction(s.t)-fraction(start));
 if(step>0&&!s.deflected&&!s.planted){let travel=step;for(const e of foes){if(e.dead)continue;const r=dist(hero.position,e.obj.position);
 const keep=e.kind==='hunter'&&s.weapon==='glaive'?1.83:e.boss?.95:.66;
 if(s.dir.dot(localDir(hero.position,e.obj.position))>.55)travel=Math.min(travel,Math.max(0,r-keep))}
 world.walk(hero.position,s.dir.x*travel,s.dir.y*travel)}
 heroRig.update(dt);
 if(mounted)setExpeditionWeaponPhase(mounted,s.t/c.time,true,vec3(s.dir));
 if(s.ranged){
  if(!s.whoosh&&s.t>=c.contact){s.whoosh=true;const kind=mounted.mode==='bow'?'arrow':'bolt',origin=mounted.muzzle.getWorldPosition(new T.Vector3());
   fieldCombat.shoot(kind,origin,s.dir,mounted.base.reach,s.damage);combatSound(kind==='arrow'?'thrust':'lampBurst',.62);note('rangedShot',{kind,weapon:mounted.base.id,damage:s.damage})}
  if(s.t>=c.chain&&continuesAttack()){finishSwing();startSwing()}
  else if(s.t>=c.time)finishSwing();
  return;
 }
 if(!s.whoosh&&s.t>=c.contact-.08){s.whoosh=true;combatSound(c.sound,a.stage===2?1.16:1);note('whoosh',{stage:a.stage})}
 heroRig.blade(base,tip);
 if(!s.hasSample){oldBase.copy(base);oldTip.copy(tip);s.hasSample=true}
 if(!s.deflected&&s.t>=c.contact-.055&&s.t<=c.end+.015)combat.bladeSample(base,tip,a.stage);
 if(!s.deflected&&s.t+1e-5>=c.contact&&s.t<=c.end+.001){
  for(const e of foes){
   if(e.dead||s.hits.has(e)||s.dir.dot(localDir(hero.position,e.obj.position))<-.13)continue;
   const point=bladeContact(oldBase,oldTip,base,tip,e);if(!point)continue;
   s.hits.add(e);const heavy=a.stage===2,d=localDir(hero.position,e.obj.position),dv=vec3(d);
   const armored=e.boss||e.kind==='guard';
   const bonus=heavy?charmPower(progress.state,'clapper'):0;
   let blocked=e.kind==='guard'&&e.broken<=0&&e.state!=='smash'&&e.state!=='recover'&&V(Math.sin(e.obj.rotation.y),Math.cos(e.obj.rotation.y)).dot(localDir(e.obj.position,hero.position))>.35;
   let crushed=blocked&&s.weapon==='axe';
   if(e.kind==='hunter'){
    const defense=hunterDefense(e,hero,s.weapon,heavy,bonus,hunterTells);
    blocked=defense.blocked;crushed=defense.broken;
    if(defense.loss)note('huntPosture',{weapon:s.weapon,stage:a.stage,loss:defense.loss,left:e.stance,bonus});
    if(e.state==='pullout')note('huntPunish',{weapon:s.weapon,stage:a.stage});
    if(bonus&&defense.loss)note('charmClapper',{bonus});
   }else if(blocked&&bonus){
    e.shieldWear=(e.shieldWear??0)+bonus;crushed=crushed||e.shieldWear>=4;note('charmClapper',{bonus});
   }
   const parried=blocked&&!crushed;
   const impact=parried?'block':crushed?'break':s.weapon==='glaive'?'pierce':armored?'armor':'cloth';
   const blow=V(tip.x-oldTip.x,tip.z-oldTip.z);
   if(blow.lengthSq()>.00001)blow.normalize().multiplyScalar(.52).add(d).normalize();else blow.copy(d);
   combat.impact(point,vec3(parried||crushed?d:blow),impact,crushed?1.55:heavy?1.38:1);
   const rank=crushed?3:parried?2:1,stop=parried?.052:crushed?Math.max(c.stop,.09):c.stop;
   if(rank>s.punch){
    const sound=parried?'parry':crushed?'shieldBreak':s.weapon==='glaive'?'pierceHit':s.weapon==='axe'?'axeHit':armored?'armorHit':'fleshHit';
    combatSound(sound,heavy?1.27:.96);stopOnContact(stop,dv,crushed?.145:heavy?.118:parried?.046:.061);s.punch=rank;
   }
   note('contact',{stage:a.stage,weapon:s.weapon,clip:c.clip,swingTime:s.t,boss:e.boss,kind:e.kind,impact,stop,distance:dist(hero.position,e.obj.position)});
   if(parried){
    s.deflected=true;heroRig.play('Deflect',{duration:.31,fade:.035,restart:true});heroRig.recoil(d.clone().negate(),.16);a.knock.addScaledVector(d,-1.25);combat.resetTrail();
    damageEnemy(e,Math.max(1,Math.round(s.damage*.32)),d,false,false,true);note('block',{kind:e.kind});
    if(!e.warned){announce(e.kind==='hunter'?'钟盾挡住了这一击　重斧和终击可削减架势':'盾面弹开了兵刃　绕背或用破钟斧');e.warned=true}
   }else{
    if(crushed){e.broken=2.2;e.shieldWear=0;announce('盾势已破');note('guardbreak',{kind:e.kind})}
    const oil=charmPower(progress.state,'wickpin');
    if(oil&&s.weapon==='glaive'&&!s.tipPaid&&distalContact(base,tip,e.obj.position)){
     s.tipPaid=true;const before=a.oil;a.oil=Math.min(a.maxOil,a.oil+oil);
     note('charmWickpin',{oil:a.oil-before,power:oil});if(a.oil>before)fx.ring(hero.position.x,hero.position.z,.45,0xe3ba73,.23,.36);
    }
    damageEnemy(e,s.damage,d,heavy||crushed,false,false,blow);
   }
   if(mode!=='play'||s.deflected)break;
  }
 }
 oldBase.copy(base);oldTip.copy(tip);
 if(a.attack!==s)return;
 if(s.t>=c.chain){
  if(continuesAttack()){finishSwing();startSwing();return}
  if(movement().lengthSq()||destination){finishSwing();note('stepOut');return}
 }
 if(s.t>=c.time-1e-6)finishSwing();
}
function dodge(){
 if(!['play','explore'].includes(mode)||a.rollCd>0||a.cast>.28)return;
 const d=movement();if(!d.lengthSq())d.set(Math.sin(hero.rotation.y),Math.cos(hero.rotation.y));
 cancelSwing();a.cast=0;a.spellAim=null;a.flinch=0;a.rollDir.copy(d.normalize());a.rollYaw=hero.rotation.y;
 a.rollTurn=angleDiff(a.rollYaw,Math.atan2(d.x,d.y));a.roll=.37;a.rollCd=1.05;a.immune=.36;clearDestination();
 a.velocity.set(0,0);heroRig.play('Roll',{duration:.37,fade:.045,restart:true});combatSound('roll');note('roll')
}
function canAimAt(foe,range){
 return range>0&&!!foe&&!foe.dead&&dist(hero.position,foe.obj.position)<=range&&world.clearShot(hero.position,foe.obj.position)
}
function spellTarget(range,point,foe){
 if(range<=0)return null;
 if(canAimAt(foe,range))return foe;
 if(point)return null;
 return foes.filter(e=>canAimAt(e,range)).sort((l,r)=>dist(hero.position,l.obj.position)-dist(hero.position,r.obj.position))[0]??null
}
function markSpellTarget(foe){
 const p=foe.obj.position;
 fx.ring(p.x,p.z,foe.boss?1.05:.68,0xf1ca84,.34,.05)
}
function flare(id=progress.state.spell,point=null,aim=target){
 const spell=SPELLS[id],key='spell:'+id;
 if((mode!=='play'&&!(mode==='explore'&&id==='recall'))||a.roll>0)return false;
 if(id==='recall'&&a.anchor){
  const from=hero.position.clone(),to=a.anchor.clone();
  clearDestination();cancelSwing();a.velocity.set(0,0);a.knock.set(0,0);a.cast=0;a.spellAim=null;a.flinch=0;
  hero.position.copy(to);mirrors.blink(from,to);releaseAnchor();a.immune=.18;
  combatSound('thrust',.72);note('recallReturn',{from:from.toArray(),to:to.toArray()});return true;
 }
 if(a.cooldowns[key]>0||a.oil<spell.cost||a.cast>0)return false;
 const focus=spellTarget(spell.range??0,point,aim);
 cancelSwing();a.flinch=0;a.cast=.42;a.spell=id;a.spellAim=focus;
 a.spellPoint=focus?.obj.position.clone()??point;a.lit=false;a.cooldowns[key]=spell.cooldown;a.oil-=spell.cost;
 if(a.spellPoint)face(hero,localDir(hero.position,a.spellPoint));
 if(focus)markSpellTarget(focus);
 heroRig.play('Flare',{duration:.42,fade:.055,restart:true});return true;
}
function releaseAnchor(){
 a.anchor=null;a.recallTime=0;a.cooldowns['spell:recall']=SPELLS.recall.cooldown;mirrors.unmark();
}
function releaseFlare(){
 const id=a.spell,spell=SPELLS[id],aim=a.spellAim;
 const point=aim&&!aim.dead?aim.obj.position:a.spellPoint;
 a.spellAim=null;
 if(id==='recall'){
  a.anchor=hero.position.clone();a.recallTime=spell.duration;delete a.cooldowns['spell:recall'];
  mirrors.mark(a.anchor,spell.duration);sound('potion');note('recallMark',{position:a.anchor.toArray()});return
 }
 if(id==='ward'){a.ward=4;magic.ward(hero.position,4);sound('potion');note('ward');return}
 if(id==='frost'){
  const d=point?localDir(hero.position,point):V();if(!d.lengthSq())d.set(Math.sin(hero.rotation.y),Math.cos(hero.rotation.y));
  face(hero,d);const origin=hero.position.clone().addScaledVector(vec3(d),.48);origin.y=1;
  magic.frost(origin,vec3(d),Math.round(spell.damage*characterStats.magic));combatSound('slashB',.75);
  if(__DEVTEST__)note('frost',{direction:d.toArray(),target:aim?.tag,origin:hero.position.toArray(),focus:point?.toArray()});return}
 fx.burst(hero.position);world.ignite();combatSound('lampBurst');let hit=false;
 for(const e of foes){if(e.dead||dist(hero.position,e.obj.position)>spell.range)continue;
  const d=localDir(hero.position,e.obj.position);const point=e.obj.position.clone();point.y=e.boss?1.5:.85;
  combat.impact(point,vec3(d),'flame',.95);damageEnemy(e,Math.round(spell.damage*characterStats.magic),d,true,true);hit=true;if(mode!=='play')break}
 if(hit)hitstop=Math.max(hitstop,.035);note('flare')
}
function castTechnique(skill=technique,point=null,aim=target){
 if(mode!=='play')return false;
 if(!skill){gearRoom('skills');return false}
 const key='talent:'+skill.id;
 if(a.cooldowns[key]>0||a.oil<skill.cost||a.roll||a.cast||a.flinch)return false;
 if(skill.mode==='heal'&&a.hp>=a.maxHp){announce('生命已满');return false}
 const focus=spellTarget(skill.range,point,aim);
 if(focus)markSpellTarget(focus);
 cancelSwing();clearDestination();a.oil-=skill.cost;a.cooldowns[key]=skill.cooldown;
 const hits=fieldCombat.talent(skill,{hero,a,foes,stats:characterStats,world,target:focus,aim:focus?.obj.position??point,hit:damageEnemy});
 heroRig.play(skill.mode==='cleave'||skill.mode==='rush'?'Breaker':'Flare',{duration:.36,fade:.04,restart:true});
 a.cast=.36;a.lit=true;combatSound(skill.mode==='heal'?'ward':'lampBurst',.66);note('talentCast',{id:skill.id,hits});announce(skill.name);return true;
}
function potion(){if(mode!=='play'||a.hp>=a.maxHp||!progress.usePotion())return;a.potions=progress.state.potions;a.hp=Math.min(a.maxHp,a.hp+50);fx.ring(hero.position.x,hero.position.z,.62,0xe8ac86,.55,.8);sound('potion');announce('药剂恢复了生命')}
const actions={strike:requestStrike,dodge,flare,potion,talent:castTechnique};
function takeHit(e){
 if(a.immune>0||mode!=='play')return;
 if(a.ward>0){a.ward=0;a.immune=.2;magic.burstShield(hero.position);combatSound('armorHit',.70);announce('护符挡下了一击');note('wardBlock');return}
 const resistance=e.element?clamp(characterStats[e.element+'Res']??0,-60,75)/100:0;
 const armor=e.element?0:characterStats.armor/(characterStats.armor+115);
 const amount=Math.max(1,Math.round(e.damage*(1-resistance)*(1-armor)*(1-characterStats.damageReduction)));
 const d=localDir(e.obj.position,hero.position),dv=vec3(d);a.hp=Math.max(0,a.hp-amount);a.immune=.50;a.hurt=.22;
 if(a.hp>0&&Math.random()<.20&&progress.wear('armor'))applyProfile();
 combatSound('playerHit',e.boss?1.18:.88);const point=hero.position.clone();point.y=.94;combat.impact(point,dv,'player',e.boss?1.25:.85);
 stopOnContact(e.boss?.064:.034,dv,e.boss?.135:.067);heroRig.flash(0xdd9f83,reduced.matches?.11:.39);
 heroRig.recoil(d,e.boss?.34:.22);
 a.knock.addScaledVector(d,e.boss?3.35:1.85);
 if(a.hp<=0){startEnding(false);return}
 if(!a.attack||a.attack.t<a.attack.spec.contact-.04){cancelSwing();a.cast=0;a.spellAim=null;a.flinch=.18;heroRig.play('Stagger',{duration:.21,fade:.03,restart:true})}
 note('hurt',{hp:a.hp});
}
function movement(){const x=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 const z=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));return V((x+z)*Math.SQRT1_2,(z-x)*Math.SQRT1_2).normalize()}
function slide(pos,velocity,dt){if(velocity.lengthSq()<.002){velocity.set(0,0);return}
 world.walk(pos,velocity.x*dt,velocity.y*dt);velocity.multiplyScalar(Math.exp(-11*dt))}
function enemyImpact(e){
 const p=e.obj.position,d=e.dir;
 if(e.kind==='effigy')return; // The locked ray resolves on the same clock as its telegraph.
 if(e.kind==='cantor'||e.kind==='prior'){
  const origin=p.clone();origin.y=e.boss?1.48:.95;
  if(e.kind==='prior'&&e.verse%2===0){magic.choir(origin,{phase:e.phaseTwo?2:1,damage:e.damage});sound('bell');note('choir',{phase:e.phaseTwo?2:1})}
  else{const shots=e.boss?(e.phaseTwo?[-.26,0,.26]:[-.13,.13]):[0];
   for(const angle of shots){const v=vec3(d).applyAxisAngle(new T.Vector3(0,1,0),angle);magic.enemyBolt(origin,v,{boss:e.boss,damage:e.damage})}
   combatSound('slashB',.66);note('bolt',{kind:e.kind})}
  return
 }
 const delta=V(hero.position.x-p.x,hero.position.z-p.z),along=delta.dot(d),cross=Math.abs(delta.x*d.y-delta.y*d.x);
 if(e.boss){const ground=e.bell.getWorldPosition(new T.Vector3());ground.y=.09;combat.impact(ground,vec3(d),'ground',1.25);combatSound('bellSlam');
  for(let j=1;j<=4;j++){const r=e.reach*j/4;fx.ring(p.x+d.x*r,p.z+d.y*r,.62,0xa4dedb,.28,.48)}}
 else combatSound('slashB',.52);
 if(along>=-.35&&along<e.reach+.16&&cross<(e.boss?.91:.72))takeHit(e);
 note('enemyImpact',{boss:e.boss})
}
function corpse(e,dt){e.corpse+=dt;e.anim.update(dt);slide(e.obj.position,e.knock,dt);if(e.corpse>2.1){e.obj.position.y-=dt*.88;if(e.obj.position.y<-1.7)e.obj.visible=false}}
function aimMirror(e){
 const origin=e.obj.position.clone(),aim=hero.position.clone(),wind=e.wind+.18;
 origin.y=0;mirrors.cast(origin,aim,{duration:wind,damage:e.damage,cover:world.cover});
 if(e.phaseTwo&&e.verse%2===0){
  const offset=(e.verse%4===0?1:-1)*.26;
  const direction=aim.clone().sub(origin).applyAxisAngle(new T.Vector3(0,1,0),offset);
  mirrors.cast(origin,origin.clone().add(direction),{duration:wind+.22,damage:e.damage,cover:world.cover});
 }
 note('mirrorAim',{origin:origin.toArray(),aim:aim.toArray(),phase:e.phaseTwo?2:1});
}
function resolveMirror(result){
 note('mirrorRay',result);if(mode!=='play')return;
 if(result.blocked)combatSound('parry',.61);else combatSound('thrust',.79);
 if(!result.sheltered)return;
 const effigy=foes.find(e=>e.kind==='effigy'&&!e.dead);
 if(!effigy||effigy.reflected===effigy.verse)return;
 effigy.reflected=effigy.verse;effigy.state='exposed';effigy.timer=2.2;
 effigy.anim.play('Stagger',{duration:.48,fade:.045,restart:true});
 effigy.anim.flash(0xadddcf,.38);announce('镜光反噬　石像露出了破绽');note('mirrorOpening');
}
function approachEnemy(e,dir,dt,speed){
 const p=e.obj.position;
 if(simTime>=e.nextPath||!e.route.length){e.route=world.route(p,hero.position);e.nextPath=simTime+.48}
 while(e.route.length>1&&dist(p,e.route[0])<.4)e.route.shift();
 const drift=e.route.length?localDir(p,e.route[0]):dir.clone();
 for(const other of foes){
  if(other===e||other.dead)continue;
  const dd=dist(p,other.obj.position);
  if(dd<1.05)drift.addScaledVector(localDir(other.obj.position,p),(1.05-dd)*1.7);
 }
 drift.normalize();world.walk(p,drift.x*dt*speed,drift.y*dt*speed);e.anim.locomotion(speed,e.kind==='hunter'?2.7:e.speed);
}
function championArt(e,dt){
 const act=world.expedition.act,p=e.obj.position;
 e.riteClock=(e.riteClock??3.4)-dt;
 if(e.riteClock>0)return;
 if(!e.rite){
  const anchor=act===3?p.clone():hero.position.clone(),radius=[2.1,2.65,3.25,2.45,2.85][act-1],color=[0x99ba75,0xe6a35d,0xd9c089,0x9acfe1,0xc49ab9][act-1];
  fx.ring(anchor.x,anchor.z,radius,color,.88,.01);fx.ring(anchor.x,anchor.z,radius*.87,color,.88,.08);
  e.rite={anchor,radius};e.riteClock=.88;return;
 }
 const {anchor,radius}=e.rite;e.rite=null;e.riteClock=act===5?4.1:5.8;
 fieldVFX.cast(['drain','nova','lunge','ward','drain'][act-1],anchor,act===5?p:anchor,{radius});const d=dist(hero.position,anchor);
 if(d>radius||act===3&&d<1.1||a.immune>0)return;
 const hp=a.hp;takeHit({obj:e.obj,damage:Math.round(e.damage*.8),boss:true,element:['poison','fire','light','cold','poison'][act-1]});
 if(a.hp>=hp)return;
 if(act===4)a.chilled=2.4;if(act===5)e.hp=Math.min(e.max,e.hp+Math.round((hp-a.hp)*.55));if(act===1)a.oil=Math.max(0,a.oil-4);
}
function enemyStep(e,dt){
 if(e.dead){if(e.obj.visible)corpse(e,dt);return}
 e.broken=Math.max(0,e.broken-dt);e.slow=Math.max(0,e.slow-dt);
 if(e.slow>0&&!(e.kind==='effigy'&&(e.state==='wind'||e.state==='smash')))dt*=1-(e.slowFraction??.43)*(e.boss?.5:1);
 if(e.champion)championArt(e,dt);
 if(e.kind==='prior'&&!e.phaseTwo&&e.hp<=e.max*.53){e.phaseTwo=true;announce('烛冠裂开　留意第二道回声');e.anim.flash(0xb4dbed,.23);note('secondPhase')}
 if(e.kind==='effigy'&&!e.phaseTwo&&e.hp<=e.max*.5){e.phaseTwo=true;announce('镜框断裂　下一束光将分岔');e.anim.flash(0xabcece,.22);note('mirrorFracture')}
 const p=e.obj.position,dir=localDir(p,hero.position),r=dist(p,hero.position);
 slide(p,e.knock,dt);
 if(e.kind==='hunter'){stepHunter(e,dt,huntHooks);return}
 if(e.state==='chase'){
  face(e.obj,dir,dt);
  if(r<e.reach*.81){e.state='wind';e.verse++;e.timer=e.wind;e.dir.copy(dir);e.anim.play('Wind',{duration:e.wind,fade:.07,restart:true});
   if(e.kind==='effigy')aimMirror(e);
   else if(e.kind!=='prior'||e.verse%2!==0)e.warning=fx.warn(p,vec3(dir),e.reach,e.boss,e.wind+.18);
   if(e.boss)sound('warn')}
  else approachEnemy(e,dir,dt,e.speed)
 }else if(e.state==='wind'){
  if(e.kind==='effigy')face(e.obj,e.dir,dt);
  e.timer-=dt;if(e.timer<=0){e.state='smash';e.entered=0;e.smashHit=false;e.anim.play('Smash',{duration:e.smashDuration,fade:.018,restart:true})}
 }else if(e.state==='smash'){
  e.entered+=dt;const t=.18;
  if(e.kind!=='effigy'&&e.entered<=t&&r>1.0)world.walk(p,e.dir.x*dt*.92,e.dir.y*dt*.92);
  if(e.entered>=t&&!e.smashHit){e.smashHit=true;e.warning=null;enemyImpact(e)}
  if(e.entered>=e.smashDuration){e.state='recover';e.timer=e.kind==='cantor'?.91:e.kind==='prior'?.86:e.boss?.48:.23;e.anim.play('Idle',{loop:true,fade:.10})}
 }else{e.timer-=dt;if(e.timer<=0)e.state='chase'}
 e.anim.update(dt);
 if(e.lens){
  const glow=e.state==='wind'?1.12+.85*(1-clamp(e.timer/e.wind,0,1)):e.state==='exposed'?1.65:e.state==='smash'?1.55:.78;
  e.lens.scale.setScalar(glow);
 }
 if(e.boss){const planted=e.anim.plantedFoot();if(planted)combat.foot(planted,vec3(dir),true)}
}
function requestedDirection(){
 const d=movement();if(d.lengthSq()){clearDestination();return d}
 if(target?.dead)clearDestination();
 if(target){
  const p=target.obj.position,skill=mouseSkill(progress.state,targetSkill);
  if(!skill){clearDestination();return d}
  const range=skill.key==='attack'?meleeReach(target):skill.range*.94;
  if(dist(hero.position,p)<range){
   if(mode==='play'&&!a.attack&&!a.roll&&!a.cast&&!a.flinch){
    if(skill.key==='attack')startSwing();
    else{const foe=target;clearDestination();castMouseSkill(skill,p.clone(),foe)}
   }
   return d
  }
  if(time>=nextChasePath||!destination){waypoints=world.route(hero.position,p);destination=waypoints.shift()||null;nextChasePath=time+.58}
  if(destination&&dist(hero.position,destination)<.22)destination=waypoints.shift()||null;
 }else if(destination){
  if(goalInteraction&&dist(hero.position,goalInteraction)<2.6){const marker=goalInteraction;activate(marker);return d}
  if(dist(hero.position,destination)<.22){destination=waypoints.shift()||null;if(!destination)goalInteraction=false}
 }
 if(destination)d.copy(localDir(hero.position,destination));return d
}
function meleeReach(enemy){
 if(mounted)return mounted.mode==='melee'?Math.max(.9,mounted.base.reach-.05):mounted.base.reach*.88;
 if(enemy.kind==='hunter'&&progress.state.weapon==='glaive')return 2.20;
 return (enemy.boss?1.55:1.33)+(progress.state.weapon==='glaive'?.55:0)
}
function tick(dt){
 if(!['play','explore','dying','winning','huntWon'].includes(mode))return;
 world.settle(dt);
 if(hitstop>0){hitstop=Math.max(0,hitstop-dt);return}
 simTime+=dt;fx.tick(dt);combat.update(dt);
 if(mode==='huntWon'){
  huntEnding-=dt;heroRig.locomotion(0,4.1);heroRig.update(dt);corpse(hunter,dt);
  if(huntEnding<=0)showHuntChoice();return
 }
 if(mode==='dying'||mode==='winning'){
  ending-=dt;heroRig.update(dt);for(const e of foes){if(e.dead&&e.obj.visible)corpse(e,dt)}
  if(ending<=0)finishEnding();return
 }
 for(const k of ['rollCd','immune','hurt','ward','comboGrace','pending'])a[k]=Math.max(0,a[k]-dt);
 for(const [key,value] of Object.entries(a.cooldowns)){
  if(value<=dt)delete a.cooldowns[key];else a.cooldowns[key]=value-dt
 }
 if(!a.pending)a.swingAim=null;
 if(a.anchor){a.recallTime=Math.max(0,a.recallTime-dt);if(!a.recallTime){releaseAnchor();note('recallExpired')}}
 a.oil=Math.min(a.maxOil,a.oil+dt*characterStats.oilRegen);slide(hero.position,a.knock,dt);
 const dir=requestedDirection();
 if(mode!=='play'&&mode!=='explore')return;
 if(!a.attack&&!a.roll&&!a.cast&&!a.flinch&&(a.pending>0||keys.has('KeyJ'))&&mode==='play')startSwing();
 if(a.attack){advanceSwing(dt)}
 else if(a.roll>0){const previous=1-a.roll/.37;a.roll=Math.max(0,a.roll-dt);const cur=1-a.roll/.37;
  hero.rotation.y=a.rollYaw+a.rollTurn*ease(cur/.30);
  const travel=t=>1-(1-t)**1.55;const dx=3.0*(travel(cur)-travel(previous));world.walk(hero.position,a.rollDir.x*dx,a.rollDir.y*dx);heroRig.update(dt);
  if(previous<.83&&cur>=.83)combat.foot(hero.position,vec3(a.rollDir),true);
  if(a.roll===0&&charmPower(progress.state,'spur'))a.spurReady=true}
 else if(a.cast>0){
  a.cast=Math.max(0,a.cast-dt);
  if(!a.lit&&a.spellAim&&!a.spellAim.dead)face(hero,localDir(hero.position,a.spellAim.obj.position),dt);
  heroRig.update(dt);if(!a.lit&&a.cast<=.22){a.lit=true;releaseFlare()}
 }
 else if(a.flinch>0){a.flinch=Math.max(0,a.flinch-dt);heroRig.update(dt)}
 else{
  const oldSpeed=a.velocity.length(),throttle=dir.lengthSq()>0;
  if(heroRig.active?.getClip().name!==a.footClip)a.footwork=0;
  const requestedTurn=throttle?angleDiff(hero.rotation.y,Math.atan2(dir.x,dir.y)):0;
  if(a.footwork<=0&&oldSpeed>2.15&&(!throttle||Math.abs(requestedTurn)>1.18)){
   a.footClip=!throttle?'Brake':requestedTurn>0?'PivotL':'PivotR';
   a.footwork=throttle?.30:.24;
   heroRig.play(a.footClip,{duration:a.footwork,fade:.045,restart:true});note('footwork',{clip:a.footClip})
  }
  if(a.footClip==='Brake'&&throttle)a.footwork=0;
  a.velocity.lerp(dir.multiplyScalar(4.1*(1+characterStats.moveBonus)*(a.chilled>0?.73:1)),1-Math.exp(-dt*(throttle?14:19)));
  let speed=0,turnRate=0;
  if(a.velocity.lengthSq()>.0056){
   turnRate=face(hero,a.velocity,dt)/dt;
   const px=hero.position.x,pz=hero.position.z;
   world.walk(hero.position,a.velocity.x*dt,a.velocity.y*dt);speed=Math.hypot(hero.position.x-px,hero.position.z-pz)/dt;
   if(destination&&speed<.15&&!goalInteraction)clearDestination()
  }
  const accel=(a.velocity.length()-oldSpeed)/dt;
  heroRig.posture.set(clamp(accel*.007,-.17,.19),clamp(-turnRate*speed*.009,-.20,.20));
  if(a.footwork>0)a.footwork=Math.max(0,a.footwork-dt);else heroRig.locomotion(speed,4.1);
  heroRig.update(dt);
  const planted=heroRig.plantedFoot();if(planted&&speed>.5){combat.foot(planted,vec3(a.velocity.clone().normalize()));combatSound('footstep',.64)}
 }
 if(world.zone==='moor')updateFrontier();
 if(world.expedition)updateExpedition();
 if(a.chilled>0)a.chilled-=dt;
 fieldCombat.update(dt,foes,damageEnemy,world.clearShot);
 if(quest===2&&bossPause>0){bossPause-=dt;if(bossPause<=0){const encounter=ENCOUNTERS[world.zone];makeEnemy(...encounter.boss,encounter.minions.length);sound('bell')}}
 if(mode==='play'||mode==='explore')for(const e of foes){enemyStep(e,dt);if(mode==='dying')break}
 if(mode==='play'||mode==='explore')magic.update(dt,{hero,foes,onPlayerHit:hit=>takeHit({obj:{position:hit.position},damage:hit.damage,boss:hit.kind==='choir',element:world.expedition?'fire':null}),onEnemyHit:(enemy,hit)=>{
  enemy.slow=hit.slow;enemy.slowFraction=.43;enemy.anim.flash(0x99cbd6,.35);damageEnemy(enemy,hit.damage,V(hit.dir.x,hit.dir.z),false);note('frostHit',{kind:enemy.kind,slow:hit.slow})}});
 if(mode==='play'||mode==='explore')mirrors.update(dt,{hero,onPlayerHit:hit=>takeHit({obj:{position:hit.position},damage:hit.damage,boss:true}),onResolve:resolveMirror});
 world.follow(dt)
}
function updateHUD(){
 const key=world.weather.key;setWeatherHUD(key,WEATHER_LABELS[key]);
 if(world.zone==='moor')setAreaHUD(region||districtAt(hero.position.x,hero.position.z));
 screenHud.updateMap(foes,world.zone==='moor'||world.expedition?fieldSurvey:null);
}
function drawHUD(dt,now){
 meters(a);
 hudData.hurt=a.hurt;
 hudData.playing=['play','explore'].includes(mode);
 hudData.overlay=overlayOn;hudData.foes=foes;
 hudData.survey=world.zone==='moor'||world.expedition?fieldSurvey:null;
 hudData.loot=groundLabels.paint(world,hero,hudData.playing);
 hudData.lootActive=groundLabels.on||groundLabels.held;
 const enemy=foes.find(e=>(e.boss||e.champion)&&!e.dead);
 hudData.boss=enemy?{key:enemy.tag,name:enemy.champion?guardianName(world.expedition):ENEMIES[enemy.kind].name,hp:enemy.hp,max:enemy.max,ratio:enemy.hp/enemy.max,
  stance:enemy===hunter?{max:HUNTER_STANCE,value:hunter.stance,label:hunter.state==='postureBreak'?'失衡':hunter.state==='pullout'?'拔刃':'架势'}:null}:null;
 updateBossHUD(hudData.boss);
 const near=hudData.playing?availableMarkers().filter(m=>dist(hero.position,m)<3.25).sort((l,r)=>dist(hero.position,l)-dist(hero.position,r))[0]:null;
 if(hintMarker!==near){hintMarker=near??null;if(near)ui.hint.textContent=near.action}
 hudData.hint=near;
 screenHud.render(hudData,dt,now/1000);
 hudData.reset=false;
}
let resumeTo='play';
function resume(){mode=resumeTo;overviewCanvas=null;hideModal();lastFrame=performance.now()}
function openMouseSkills(side){
 if(!['play','explore'].includes(mode))return;
 resumeTo=mode;mode='mouseSkills';clearInput();
 const body=document.createElement('div');body.className='mouse-chooser';
 const selected=progress.state.mouse[side],left=side==='left';
 for(const skill of mouseSkills(progress.state,side)){
  const button=document.createElement('button'),label=document.createElement('span');
  const name=document.createElement('strong'),details=document.createElement('small');
  button.type='button';button.dataset.skill=skill.key;
  button.setAttribute('aria-pressed',String(selected===skill.key));
  if(selected===skill.key)button.setAttribute('autofocus','');
  name.textContent=skill.name;
  details.textContent=skill.key==='attack'?'使用当前武器':`灯油 ${skill.cost} · 冷却 ${skill.cooldown} 秒`;
  label.append(name,details);button.append(art(skill.icon),label);
  button.onclick=()=>{if(progress.bindMouse(side,skill.key)){updateMouseHUD(progress.state);resume()}};
  body.append(button);
 }
 showModal(left?'左键技能':'右键技能',left?'点地移动，点敌人施放。按住 Shift 原地出招。':'施法时自动瞄准指针附近的敌人。',body,[['返回游戏',resume]],{native:true});
}
function displaySetting(name,title,choices,current,apply,storageKey){
 const field=document.createElement('fieldset'),legend=document.createElement('legend');
 field.className='grain';legend.textContent=title;field.append(legend);
 for(const [value,text] of choices){
  const label=document.createElement('label'),radio=document.createElement('input');
  radio.type='radio';radio.name=name;radio.value=value;radio.checked=current===value;
  radio.addEventListener('change',()=>{apply(value);redraw=true;updateHUD();try{localStorage.setItem(storageKey,value)}catch{}});
  label.append(radio,text);field.append(label);
 }
 return field;
}
function pause(){if(mode==='pause'||mode==='map'){resume();return}if(!['play','explore'].includes(mode))return;resumeTo=mode;mode='pause';clearInput();
 const body=document.createElement('div');body.innerHTML=help;
 const quality=displaySetting('grain','画面采样',PIXEL_PRESETS,world.getGrain(),value=>{
  world.setGrain(value);world.follow(1,true);updateSampling();
 },'bellmoor.pixel');
 const sample=document.createElement('p');sample.id='sceneSampling';sample.setAttribute('aria-live','polite');quality.append(sample);body.append(quality);
 const skies=Object.entries(WEATHER_LABELS).filter(([key])=>key!=='shelter');
 body.append(displaySetting('weather','室外天气',skies,world.weather.mode,value=>world.weather.select(value),'bellmoor.weather'));
 showModal('荒原暂歇','钟声和战斗都已暂停。',body,[['继续游戏',resume]]);updateSampling();
}
function updateSampling(){
 const output=$('sceneSampling');if(!output)return;
 const {width,height,step}=world.renderSampling;
 output.textContent=`${width} × ${height} 场景采样 · 每格 ${step} × ${step} 设备像素`;
}
function fitChart(canvas){
 const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
 if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
}
function paintOverview(){
 if(!overviewCanvas)return;fitChart(overviewCanvas);drawFieldMap(overviewCanvas,world,foes,fieldSurvey,'overview');
}
function map(){
 if(mode==='map'){resume();return}
 if(!['play','explore'].includes(mode))return;
 resumeTo=mode;mode='map';clearInput();
 const wrap=document.createElement('div'),c=document.createElement('canvas');
 if(world.zone!=='moor'&&!world.expedition){
  c.width=500;c.height=368;wrap.append(c,createMapLegend(world));drawMap(c,world,foes,true);
  showModal(AREAS[world.zone].name,'',wrap,[['收起地图',resume]]);return;
 }
 overviewCanvas=c;c.id='atlasOverview';c.dataset.worldMap=world.zone;c.setAttribute('role','img');c.setAttribute('aria-label','已探索道路、水岸与地标');
 if(world.expedition){
  const map=world.expedition,run=progress.state.journey.runs[map.id],list=document.createElement('div');list.className='atlas-routes';
  for(const [i,s] of map.sites.entries()){const row=document.createElement('span');row.textContent=(stageDone(map,run,i)?'✓ ':'◇ ')+s.name;list.append(row)}
  wrap.append(c,list);showModal(map.name,ACT_NAMES[map.act-1]+'　·　已探索 '+fieldSurvey.percent+'%　·　'+map.biome,wrap,[['收起地图',resume]]);
  paintOverview();return;
 }
 const legend=document.createElement('div');legend.className='atlas-key maplegend';
 for(const [text,mark,color] of [['你','▲','#ffe6aa'],['传送石','◇','#a4c9bb'],['敌人','●','#de8470'],['未探索','▧','#969887']]){
  const span=document.createElement('span');span.dataset.symbol=mark;span.style.setProperty('--pin',color);span.textContent=text;legend.append(span);
 }
 for(const [type,text] of [['hunt','猎桩'],['cache','灯匣']])if(world.mapMarkers.some(m=>m.type===type)){
  const span=document.createElement('span');span.dataset.symbol=type==='hunt'?'⚒':'▣';span.textContent=text;legend.append(span);
 }
 const routes=document.createElement('div');routes.className='atlas-routes';
 for(const [i,s] of sites.entries()){
  const span=document.createElement('span');span.textContent=['西 · ','北 · ','东 · '][i]+s.name;
  if(survey.unlocked(s.id)){span.className='lit';span.textContent+=' ✓'}routes.append(span);
 }
 wrap.append(c,legend,routes);
 showModal('丧钟荒原全图',(region||'旧钟平原')+'　·　已探索 '+survey.percent+'%　·　传送石 '+progress.state.stones.length+' / '+sites.length,wrap,[['收起地图',resume]]);
 paintOverview();
}
function toggleOverlay(){
 if(!['play','explore'].includes(mode))return;
 overlayOn=!overlayOn;$('overlayToggle').setAttribute('aria-pressed',String(overlayOn));redraw=true;
 $('world').focus({preventScroll:true});
}
function castMouseSkill(skill,point,foe){
 if(!skill)return false;
 const cast=skill.key==='attack'?requestStrike({point,planted:true}):
  skill.type==='talent'?castTechnique(skill,point,foe):flare(skill.id,skill.range>0?point:null,foe);
 if(!cast)return false;
 clearDestination();a.velocity.set(0,0);note('mouseCast',{skill:skill.key});return true
}
function pointedEnemy(ex,ey,spellRange=0){
 let best=null,score=Infinity;
 for(const foe of foes){
  if(spellRange?!canAimAt(foe,spellRange):foe.dead)continue;
  const head=world.project(foe.obj.position.clone().add(new T.Vector3(0,foe.boss?1.45:.88,0)));
  const s=Math.hypot(ex-head.x,(ey-head.y)*.78);
  const radius=spellRange?clamp(innerHeight*.065,32,56):Math.max(18,innerHeight*(foe.boss?.046:.03));
  if(s<radius&&s<score){best=foe;score=s}
 }
 return best
}
function handlePointer(e){
 if(!['play','explore'].includes(mode)||(e.button!==0&&e.button!==2))return;
 const point=world.pick(e);if(!point)return;
 const ex=e.clientX,ey=e.clientY,best=pointedEnemy(ex,ey);
 const skill=mouseSkill(progress.state,progress.state.mouse[e.button===2?'right':'left']);
 if(e.button===2||e.shiftKey){
  if(e.shiftKey&&e.button===0){clearDestination();a.velocity.set(0,0)}
  let aim=best;
  if(skill.key!=='attack'&&!canAimAt(aim,skill.range))aim=skill.range>0?pointedEnemy(ex,ey,skill.range):null;
  castMouseSkill(skill,aim?.obj.position.clone()??point,aim);return
 }
 if(best){clearDestination();target=best;targetSkill=skill.key;return}
 let match=null,bestDistance=Infinity;for(const marker of availableMarkers()){const pt=world.project(new T.Vector3(marker.x,marker.height,marker.z)),screenDist=Math.hypot(ex-pt.x,(ey-pt.y)*.77),groundDist=dist(point,marker);if((groundDist<1.24||screenDist<Math.max(18,innerHeight*.046))&&screenDist<bestDistance){match=marker;bestDistance=screenDist}}
 if(match){activate(match);return}goTo(point)}
function bind(){
 window.addEventListener('keydown',e=>{if((e.code==='AltLeft'||e.code==='AltRight')&&['play','explore'].includes(mode)){e.preventDefault();groundLabels.held=true;redraw=true}});
 window.addEventListener('keyup',e=>{if(e.code==='AltLeft'||e.code==='AltRight'){groundLabels.held=false;redraw=true}});
 window.addEventListener('blur',()=>{groundLabels.held=false});
 window.addEventListener('pointerdown',unlockAudio,{capture:true,once:true});window.addEventListener('keydown',unlockAudio,{capture:true,once:true});
 const canvas=$('world');canvas.addEventListener('pointerdown',e=>{canvas.focus({preventScroll:true});handlePointer(e)});canvas.addEventListener('contextmenu',e=>e.preventDefault());
 for(const b of document.querySelectorAll('[data-action]'))b.addEventListener('click',()=>{actions[b.dataset.action]();updateHUD()});
 $('hint').onclick=()=>activate(hintMarker);$('pause').onclick=pause;$('mapButton').onclick=map;$('sound').onclick=toggleSound;$('gear').onclick=()=>openOutfitter('gear');
 $('overlayToggle').onclick=toggleOverlay;
 $('mouse-left').onclick=()=>openMouseSkills('left');$('mouse-right').onclick=()=>openMouseSkills('right');
 $('journeyBtn').onclick=openWorldbook;$('bagBtn').onclick=()=>gearRoom('gear');
 window.addEventListener('keydown',e=>{if(e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
 if(mode==='loading')return;
 if(mode==='mouseSkills'){if(e.code==='Escape'){e.preventDefault();if(!e.repeat)resume()}return}
 if(['KeyB','KeyC','KeyT','KeyG'].includes(e.code)){
  if(e.repeat)return;e.preventDefault();
  const tab={KeyB:'gear',KeyC:'character',KeyT:'skills'}[e.code];
  const handBook=document.querySelector('#modalBody .expedition');
  if(mode==='fieldGear'&&tab&&handBook?.dataset.tab!==tab){
   handBook?.querySelector('[data-key="tab-'+tab+'"]').click();return;
  }
  if(mode==='worldbook'||mode==='fieldGear'){mode=roamingMode();hideModal();return}
  if(e.code==='KeyG')openWorldbook();else gearRoom(tab);return;
 }
 if(e.code==='Escape'&&['worldbook','fieldGear'].includes(mode)){e.preventDefault();hideModal();mode=roamingMode();return}
 if(e.code==='Tab'&&!e.shiftKey&&['play','explore'].includes(mode)&&(e.target===$('world')||e.target===document.body)){
  e.preventDefault();if(!e.repeat)toggleOverlay();return;
 }
 if(e.code==='Escape'&&overlayOn&&['play','explore'].includes(mode)){e.preventDefault();if(!e.repeat)toggleOverlay();return}
 if(e.code==='Escape'){e.preventDefault();if(!e.repeat){if(mode==='huntReward'){hideModal();mode='play';setMoorObjective();return}if(['shop','gear','vocation','fire','travel'].includes(mode)){if(mode==='vocation'&&!progress.state.vocationChosen)return;mode=roamingMode();hideModal()}else pause()}return}
 if(e.code==='KeyM'){if(!e.repeat)map();return}if(e.code==='KeyI'){if(!e.repeat){if(mode==='gear'){mode=roamingMode();hideModal()}else openOutfitter('gear')}return}
 if(!['play','explore'].includes(mode))return;if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return;
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.repeat)return;
 if(e.code==='KeyJ')requestStrike();if(e.code==='KeyE')interact();if(e.code==='Space')dodge();if(e.code==='KeyF')flare();if(e.code==='KeyQ')potion();if(e.code==='KeyR')castTechnique();
 });window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&['play','explore'].includes(mode))pause()});
 const resizeView=()=>{world.resize();world.follow(1,true);equipmentScreen.invalidate();redraw=true;updateHUD();paintOverview();updateSampling()};
 window.addEventListener('resize',resizeView);
 function watchPixelRatio(){
  matchMedia('(resolution: '+devicePixelRatio+'dppx)').addEventListener('change',()=>{resizeView();watchPixelRatio()},{once:true});
 }
 watchPixelRatio();
 reduced.addEventListener('change',()=>{redraw=true});
}
function frame(now){requestAnimationFrame(frame);let delta=Math.min(.09,(now-lastFrame)/1000||0);lastFrame=now;time+=delta;
 const active=['play','explore','dying','winning','huntWon'].includes(mode);
 if(active){accum+=delta;while(accum>=dtStep){tick(dtStep);accum-=dtStep}}else accum=0;
 if(active||redraw||mode!==lastDrawMode||equipmentScreen.needsRender){
  const dt=active?delta:0;
  world.showFrame(world.weather.time+dt,dt);
  if(time-lastHud>.075||redraw||mode!==lastDrawMode){updateHUD();lastHud=time}
  drawHUD(dt,now);
  equipmentScreen.render(world.renderer,screenHud.camera);
  const sky=world.weather.values;
  setWeatherSound(sky.rain,sky.wind,active&&!document.hidden&&['play','explore'].includes(mode));
  redraw=false;lastDrawMode=mode;
 }
}
async function boot(){try{icons();world=await buildWorld($('world'));try{const grain=localStorage.getItem('bellmoor.pixel');if(PIXEL_PRESETS.some(([id])=>id===grain))world.setGrain(grain)}catch{}hero=world.hero;heroRig=new Motion(hero,world.clips.hero);fx=new Effects(world.scene);combat=new CombatEffects(world.scene,{reducedMotion:reduced.matches});magic=new ChapterMagic(world.scene,{reducedMotion:reduced.matches});mirrors=new MirrorRays(world.scene,{reducedMotion:reduced.matches});
 hunterTells=new HunterTells(world.scene,{reducedMotion:reduced.matches});
 huntHooks={hero,world,tells:hunterTells,approach:approachEnemy,face,note,audio:kind=>kind==='warn'?sound('warn'):combatSound(kind),
  hit:(e,damage)=>{if(a.immune>0||mode!=='play')return false;takeHit({obj:e.obj,boss:damage>15,damage});return true}};
 try{world.weather.select(localStorage.getItem('bellmoor.weather'))}catch{}
 fieldVFX=new ExpeditionVFX(world.scene);fieldCombat=new FieldCombat(fieldVFX);groundLabels=new GroundLabels($('groundLabels'),$('lootBtn'),activate);screenHud=new ScreenHUD(world);equipmentScreen=new EquipmentScreen();bind();newGame();
 if(__DEVTEST__)window.moorQA={events:()=>events.slice(),state:()=>({mode,quest,zone:world.zone,markers:world.markers,profile:progress.state,fallen,hp:a.hp,maxHp:a.maxHp,oil:a.oil,ward:a.ward,recallTime:a.recallTime,anchor:a.anchor?.toArray(),cover:world.cover,rollCd:a.rollCd,sw:a.swing,fl:a.cooldowns['spell:'+progress.state.spell]??0,cooldowns:{...a.cooldowns},hitstop,weapon:progress.state.weapon,facing:hero.rotation.y,swingTime:a.attack?.t,clip:heroRig.active?.getClip().name,tip:tip.toArray(),stage:a.stage,position:hero.position.toArray(),spurReady:a.spurReady,foes:foes.map(e=>({kind:e.kind,hp:e.hp,boss:e.boss,x:e.obj.position.x,z:e.obj.position.z,state:e.state,move:e.move,stance:e.stance,elapsed:e.elapsed,slow:e.slow,tag:e.tag})),callCount:world.renderer.info.render.calls}),sight:(x,y,z)=>world.project(new T.Vector3(x,y,z))};
 if(__DEVTEST__)window.moorQA.hud=()=>({scene:screenHud.scene.isScene,passes:screenHud.scene.children.length,
  overlay:screenHud.overlay.mesh.visible,life:hudData.hpRatio,oil:hudData.oilRatio,boss:hudData.boss?.name??null,
  drawBuffer:[world.renderer.domElement.width,world.renderer.domElement.height],grid:world.renderer.domElement.dataset.grid});
 if(__DEVTEST__)window.moorQA.gearScreen=()=>({open:equipmentScreen.open,triangles:(equipmentScreen.batch.mesh.geometry.attributes.position?.count??0)/3});
 if(__DEVTEST__)window.moorQA.weather=()=>({key:world.weather.key,mode:world.weather.mode,time:world.weather.time,...world.weather.values});
 if(__DEVTEST__)window.moorQA.atlas=()=>({region,percent:survey.percent,cells:survey.count,stones:progress.state.stones,fieldStone:progress.state.fieldStone,fight:fieldFight?.id??null,overlay:overlayOn,bounds:world.bounds});
 if(__DEVTEST__)window.moorQA.expedition=()=>({id:world.zone,map:world.expedition,active:expeditionStage,stages:world.expedition?.sites.map((_,s)=>stageDone(world.expedition,progress.state.journey.runs[world.zone],s)),run:progress.state.journey.runs[world.zone],cleared:progress.state.journey.cleared,drops:progress.drops,gear:progress.state.gear,build:progress.state.build,stats:characterStats,technique:technique?.id,round:progress.state.journey.runs[world.zone]?.round,weapon:mounted?.base?.id,survey:fieldSurvey.percent});
 requestAnimationFrame(t=>{lastFrame=t;frame(t)})}catch(err){console.error(err);showModal('荒原未能载入','请使用支持 WebGL 2 的浏览器，或重新载入游戏。','',[['重新载入',()=>location.reload()]])}}
boot();

