import {CHARMS, HUNT_CLUE_COST, HUNTER_REWARD, UPGRADE_COST} from './charms.js';
import frontier from './frontier-data.json';
import {BUILD_LEVEL_XP,normalizeBuild,investAttribute,learnTalent,equipTalent,buildStats,activeTalent,TALENTS} from './character-build.js';
import {normalizeGear,gearStats,gearWear,rollLoot,storeLoot,gearAction as alterGear,BASES} from './reliquary.js';
import {mapAt,accessible,normalizeJourney,emptyRun,stageDone,roster,enemyBudget,shrines} from './expedition.js';
const stoneIds=frontier.sites.map(site=>site.id);

export const SAVE_KEY = 'blackrain.chapter.v1';
export const LEVEL_XP = BUILD_LEVEL_XP;
export const POTION_LIMIT = 6;
export const WICK_REWARD = Object.freeze({embers:18,xp:40});

export const WEAPONS = Object.freeze({
  sword: {
    name: '短剑', kind: 'weapon', price: 0, multiplier: 1,
    detail: '窄身直刃，起手轻快。连续挥剑可衔接左右横斩和下劈。',
  },
  axe: {
    name: '破钟斧', kind: 'weapon', price: 24, multiplier: 1.35,
    detail: '斧刃嵌着一截破钟铜。挥动较慢，正面劈击也能破开锈甲卫的盾势。',
  },
  glaive: {
    name: '巡灯长矛', kind: 'weapon', price: 28, multiplier: .90,
    detail: '狭长的银灰矛刃伸过盾沿，能从更远的位置连续刺斩。',
  },
});

export const SPELLS = Object.freeze({
  flare: {
    name: '灯焰', kind: 'spell', price: 0, cost: 35, cooldown: 2.4, damage: 30, range: 4.5,
    detail: '抬灯释放一圈火焰，击退近身敌人。',
  },
  frost: {
    name: '霜钉', kind: 'spell', price: 16, cost: 22, cooldown: 1.35, damage: 24, range: 10,
    detail: '放出一枚冰钉，可贯穿两名敌人，令其减速 2 秒。',
  },
  ward: {
    name: '护符', kind: 'spell', price: 20, cost: 30, cooldown: 5, damage: 0,
    detail: '在身旁点亮护符，4 秒内完全挡下一次伤害。',
  },
  recall: {
    name:'返照', kind:'spell', cost:26, cooldown:5.5, duration:4, earned:true,
    detail:'留下四秒镜印。印记消散前再次施法即可瞬间返回原处。第二次施法免费。',
  },
});

export const POTION = Object.freeze({
  name: '疗伤药剂', kind: 'supply', price: 7, heal: 50,
  detail: '压碎瓶颈的蜡封，立即恢复 50 点生命。',
});

export const VOCATIONS = Object.freeze({
  knight: {
    name: '提灯骑士', kind: 'vocation', maxHp: 110, melee: 1.12, magic: .95, oilRegen: 3.3,
    detail: '以铠甲承受冲击，用兵刃近身作战。起始武器为短剑，提灯可施放灯焰。',
  },
  lighter: {
    name: '巡灯人', kind: 'vocation', maxHp: 88, melee: .95, magic: 1.24, oilRegen: 4.7,
    detail: '沿古道补灯的行者，擅长从远处施法。首次转任时习得并装配霜钉。',
  },
});

const talentGlyphs={cleave:'axe',rush:'glaive',heal:'potion',eruption:'flare',chain:'lightning',frost:'frost'};
export function mouseSkill(state,key){
  if(key==='attack')return {key,name:'普通攻击',icon:state.weapon,detail:'使用当前武器攻击。'};
  if(typeof key!=='string')return null;
  const [kind,id]=key.split(':');if(key!==kind+':'+id)return null;
  if(kind==='spell'&&Object.hasOwn(SPELLS,id)&&state.owned.includes(id)){
    const spell=SPELLS[id];
    return {...spell,key,id,type:kind,icon:id,range:spell.range??0};
  }
  if(kind==='talent'&&id){
    const talent=activeTalent(state.build,state.level,id);
    if(talent)return {...talent,key,type:kind,icon:talentGlyphs[id],detail:TALENTS[id].detail};
  }
  return null;
}
function allowedMouseSkill(side,skill){return !!skill&&(side==='right'||skill.key==='attack'||skill.range>0)}
export function mouseSkills(state,side){
  const keys=['attack',...Object.keys(SPELLS).map(id=>'spell:'+id),...Object.keys(TALENTS).map(id=>'talent:'+id)];
  return keys.map(key=>mouseSkill(state,key)).filter(skill=>allowedMouseSkill(side,skill));
}

const EQUIPMENT = { ...WEAPONS, ...SPELLS };
const STOCK = { ...EQUIPMENT, potion: POTION };
const ZONES = ['camp', 'moor', 'chapel', 'court'];
export function canEnter(zone,state){
  if(mapAt(zone))return accessible(mapAt(zone),state.journey);
  return ZONES.includes(zone)&&(zone!=='chapel'||state.unlockedChapel)&&(zone!=='court'||state.complete);
}
const own = (collection, id) => typeof id === 'string' && Object.hasOwn(collection, id);
const count = (v, fallback = 0, max = 1000000) => Number.isSafeInteger(v) ? Math.max(0, Math.min(v, max)) : fallback;
const levelAt = xp => LEVEL_XP.filter(threshold => xp >= threshold).length;

function starter() {
  return {
    version: 1, zone: 'camp', vocation: 'knight', vocationChosen: false, weapon: 'sword', spell: 'flare',
    owned: ['sword', 'flare'], vocations: ['knight'], embers: 20,
    xp: 0, level: 1, potions: 2, rewards: [], unlockedChapel: false, complete: false, wick:'offered', courtCleared:false,
    charm:null, charms:{}, huntClue:false, pendingClaim:false, hunterWins:0, stones:[], fieldStone:null,
    gear:normalizeGear(null),build:normalizeBuild(null,1),journey:normalizeJourney(),
    mouse:{left:'attack',right:'spell:flare'},
  };
}

function validRewards(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(id => typeof id === 'string' && id.length > 0 && id.length <= 180))];
}

function decode(raw) {
  const state = starter();
  if (!raw) return state;
  let data;
  try { data = JSON.parse(raw); } catch { return state; }
  if (!data || data.version !== 1) return state;
  state.owned = [...new Set([...state.owned, ...(Array.isArray(data.owned) ? data.owned.filter(id => own(EQUIPMENT, id)) : [])])];
  state.vocation = own(VOCATIONS, data.vocation) ? data.vocation : 'knight';
  state.vocationChosen = data.vocationChosen === true;
  state.vocations = [...new Set(['knight', ...(Array.isArray(data.vocations) ? data.vocations.filter(id => own(VOCATIONS, id)) : []), state.vocation])];
  if (state.vocations.includes('lighter') && !state.owned.includes('frost')) state.owned.push('frost');
  state.weapon = own(WEAPONS, data.weapon) && state.owned.includes(data.weapon) ? data.weapon : 'sword';
  state.spell = own(SPELLS, data.spell) && state.owned.includes(data.spell) ? data.spell : 'flare';
  state.embers = count(data.embers, 20);
  state.potions = count(data.potions, 2, POTION_LIMIT);
  state.xp = count(data.xp);
  state.level = levelAt(state.xp);
  state.build=normalizeBuild(data.build,state.level);
  state.gear=normalizeGear(data.gear);
  state.journey=normalizeJourney(data.journey);
  state.rewards = validRewards(data.rewards);
  if (data.charms && typeof data.charms === 'object') {
    for (const id of Object.keys(CHARMS)) {
      const rank = count(data.charms[id],0,3);
      if (rank > 0) state.charms[id] = rank;
    }
  }
  state.charm = own(state.charms,data.charm) ? data.charm : null;
  state.huntClue = data.huntClue === true;
  const claimed = Object.keys(state.charms).length;
  state.pendingClaim = data.pendingClaim === true && claimed < Object.keys(CHARMS).length;
  state.hunterWins = Math.max(count(data.hunterWins,0,3), claimed + Number(state.pendingClaim));
  if(['searching','carrying','delivered'].includes(data.wick))state.wick=data.wick;
  state.complete = data.complete === true;
  state.unlockedChapel = data.unlockedChapel === true || state.complete;
  state.courtCleared=state.complete&&data.courtCleared===true;
  if(state.courtCleared&&!state.owned.includes('recall'))state.owned.push('recall');
  if (canEnter(data.zone,state)) state.zone = data.zone;
  if(Array.isArray(data.stones))state.stones=stoneIds.filter(id=>data.stones.includes(id));
  if(state.zone==='moor'&&state.stones.includes(data.fieldStone))state.fieldStone=data.fieldStone;
  state.mouse={
    left:allowedMouseSkill('left',mouseSkill(state,data.mouse?.left))?data.mouse.left:'attack',
    right:allowedMouseSkill('right',mouseSkill(state,data.mouse?.right))?data.mouse.right:'spell:'+state.spell,
  };
  return state;
}

function immutable(state) {
  for (const key of ['owned', 'rewards', 'vocations','charms','stones','mouse']) Object.freeze(state[key]);
  return Object.freeze(state);
}

export function vocationStats(id, level = 1) {
  const base = VOCATIONS[id] || VOCATIONS.knight;
  const growth = Math.max(0, Math.min(level - 1, LEVEL_XP.length - 1));
  return {
    maxHp: base.maxHp + 7 * growth, melee: +(base.melee + .04 * growth).toFixed(2),
    magic: +(base.magic + .05 * growth).toFixed(2), oilRegen: +(base.oilRegen + .12 * growth).toFixed(2),
  };
}

export function createProgress(storage) {
  if (storage === undefined) {
    try { storage = globalThis.localStorage; } catch { storage = null; }
  }
  let raw = null;
  if (storage) {
    try { raw = storage.getItem(SAVE_KEY); } catch { storage = null; }
  }
  let state = immutable(decode(raw));
  function refresh() {
    if (!storage) return;
    try {
      const latest = storage.getItem(SAVE_KEY);
      if (latest !== raw) { state = immutable(decode(latest)); raw = latest; }
    } catch { storage = null; }
  }
  function commit(patch) {
    if(patch.level!==undefined&&patch.level!==state.level&&!patch.build)patch={...patch,build:normalizeBuild(state.build,patch.level)};
    const next = immutable({ ...state, ...patch });
    if (storage) {
      const json = JSON.stringify(next);
      try { storage.setItem(SAVE_KEY, json); raw = json; } catch { storage = null; }
    }
    state = next;
  }
  function buildAction(fn,id){
    refresh();const result=fn(state.build,id,state.level);
    if(result.ok)commit({build:result.build});return result;
  }
  function withRun(journey,id,run){return {...journey,runs:{...journey.runs,[id]:run}}}
  function currentDrops(){
    return mapAt(state.zone)?state.journey.runs[state.zone]?.drops??[]:state.journey.local[state.zone]??[];
  }
  function gearContext(){const a=state.build.attributes;return {level:state.level,embers:state.embers,act:Math.min(5,1+Math.floor(state.journey.cleared.length/4)),camp:state.zone==='camp',str:10+a.str,dex:10+a.dex,vit:10+a.vit,eng:10+a.eng}}
  function vaultItems(map,run,key){
    const items=rollLoot({tier:map.act,seed:map.id+'/'+run.round+'/'+key,boss:key==='vault',box:key==='vault'?'relic':'supply'});
    if(key==='vault'&&run.oath==='pledge')items.push(...rollLoot({tier:map.act,seed:map.id+'/'+run.round+'/oath',box:'armory'}));
    return items;
  }
  if(raw){
    try{const old=JSON.parse(raw);if(old.version===1&&(!old.gear||!old.build||!old.journey)){refresh();commit({})}}catch{}
  }
  return {
    get state() { return state; },
    get persistent() { return Boolean(storage); },
    refresh,
    gearContext,
    stats() {
      const context=gearContext(),v=vocationStats(state.vocation,state.level),b=buildStats(state.build,state.level),g=gearStats(state.gear,context);
      const main=state.gear.items[state.gear.equipped.main],weaponBase=main&&main.durability!==0?BASES[main.base]:null;
      const stats={...v,...b,...g,...context,weaponBase,maxHp:Math.round(v.maxHp+b.hpBonus+g.hp),maxOil:Math.round(100+b.oilBonus+g.oil),
       melee:v.melee*(1+b.meleeBonus)*(1+g.melee/100),magic:v.magic*(1+b.magicBonus)*(1+g.magic/100),oilRegen:v.oilRegen+b.oilRegenBonus+g.regen};
      if(state.journey.runs[state.zone]?.oath==='bless'){const s=shrines[mapAt(state.zone).act-1];stats[s.stat]+=s.gain}
      return stats;
    },
    allocateStat:key=>buildAction(investAttribute,key),
    learnSkill:id=>buildAction(learnTalent,id),
    equipTalent:id=>buildAction(equipTalent,id),
    bindMouse(side,key){
      refresh();
      if(!['left','right'].includes(side)||!allowedMouseSkill(side,mouseSkill(state,key)))return false;
      if(state.mouse[side]!==key)commit({mouse:{...state.mouse,[side]:key}});
      return true;
    },
    gearAction(action){
      refresh();const r=alterGear(state.gear,action,gearContext());
      if(r.ok)commit({gear:r.gear,embers:count(state.embers+(r.emberDelta??0))});return r;
    },
    get drops(){return currentDrops()},
    wear(kind){
      refresh();const gear=gearWear(state.gear,{[kind]:1});if(gear===state.gear)return false;
      commit({gear});return true;
    },
    pickDrop(key){
      refresh();const drops=currentDrops(),item=drops.find(d=>d.key===key);
      if(!item)return {ok:false,message:'这份战利品已取走'};
      const result=storeLoot(state.gear,rollLoot({...item,seed:item.key}));if(!result.ok)return result;
      const rest=drops.filter(d=>d.key!==key),j=state.journey;
      const journey=mapAt(state.zone)?withRun(j,state.zone,{...j.runs[state.zone],drops:rest}):{...j,local:{...j.local,[state.zone]:rest}};
      commit({gear:result.gear,journey});return result;
    },
    campGift(){
      refresh();if(state.zone!=='camp'||state.journey.campGift)return {ok:false,message:'行旅赠箱已领取'};
      const r=storeLoot(state.gear,rollLoot({starter:true,box:true,seed:'camp-gift',tier:1}));
      if(r.ok)commit({gear:r.gear,journey:{...state.journey,campGift:true}});return r;
    },
    expeditionKill(id,round,stage,index,position){
      refresh();const map=mapAt(id),j=state.journey,run=j.runs[id];
      if(!map||state.zone!==id||!run||run.round!==round||!Number.isInteger(stage)||stage<0||stage>2||!roster(map,stage)[index])return false;
      if(stage===2&&![0,1].every(s=>stageDone(map,run,s)))return false;
      const key=stage+'-'+index;if(run.kills.includes(key))return false;
      const budget=enemyBudget(map,stage,index),total=count(state.xp+budget.xp);
      const drop={key:id+'/'+round+'/'+key,x:position.x,z:position.z,tier:map.act,boss:budget.finale,box:false};
      const next={...run,kills:[...run.kills,key],drops:[...run.drops,drop]};
      const journey=withRun(j,id,next);
      if(stageDone(map,next,2)&&!j.cleared.includes(id))journey.cleared=[...j.cleared,id];
      commit({journey,xp:total,level:levelAt(total),embers:count(state.embers+budget.coins)});return true;
    },
    openVault(id,key){
      refresh();const map=mapAt(id),j=state.journey,run=j.runs[id],stage=key==='cache'?1:2;
      if(!map||id!==state.zone||!run||!['cache','vault'].includes(key)||!stageDone(map,run,stage)||run.opened.includes(key))return {ok:false,message:'需先清除守卫，或宝箱已经打开'};
      const r=storeLoot(state.gear,vaultItems(map,run,key));
      if(r.ok)commit({gear:r.gear,journey:withRun(j,id,{...run,opened:[...run.opened,key]})});return r;
    },
    chooseOath(id,key){
      refresh();const j=state.journey,run=j.runs[id];if(state.zone!==id||!run||run.oath||run.opened.includes('vault')||!['pledge','bless'].includes(key))return false;
      const cost=key==='pledge'?12:0;if(state.embers<cost)return false;
      commit({embers:state.embers-cost,journey:withRun(j,id,{...run,oath:key})});return true;
    },
    replayMap(id){
      refresh();const j=state.journey,run=j.runs[id];
      if(!j.cleared.includes(id)||!run||!stageDone(mapAt(id),run,2))return false;
      // Transfer remaining ground items and earned chests before refreshing the monsters.
      const bundles=run.drops.flatMap(d=>rollLoot({...d,seed:d.key}));
      for(const key of ['cache','vault'])if(!run.opened.includes(key))bundles.push(...vaultItems(mapAt(id),run,key));
      const r=bundles.length?storeLoot(state.gear,bundles):{ok:true,gear:state.gear};
      if(!r.ok)return false;
      commit({gear:r.gear,journey:withRun(j,id,emptyRun(run.round+1))});return true;
    },
    recordHunterWin() {
      refresh();
      if (state.pendingClaim || Object.keys(state.charms).length === Object.keys(CHARMS).length) return false;
      const patch = {pendingClaim:true, hunterWins:Math.min(state.hunterWins+1,3)};
      if (state.hunterWins === 0 && !state.rewards.includes(HUNTER_REWARD.id)) {
        patch.rewards = [...state.rewards,HUNTER_REWARD.id];
        patch.embers = count(state.embers+HUNTER_REWARD.embers);
        patch.xp = count(state.xp+HUNTER_REWARD.xp);
        patch.level = levelAt(patch.xp);
      }
      commit(patch); return true;
    },
    claimCharm(id) {
      refresh();
      if (!state.pendingClaim || !own(CHARMS,id) || own(state.charms,id)) return false;
      const charm = Object.keys(state.charms).length ? state.charm : id;
      commit({pendingClaim:false, charms:{...state.charms,[id]:1}, charm}); return true;
    },
    equipCharm(id) {
      refresh();
      if ((id !== null && !own(state.charms,id)) || id === state.charm) return false;
      commit({charm:id}); return true;
    },
    buyHuntClue() {
      refresh();
      if (state.zone !== 'camp' || state.huntClue || state.embers < HUNT_CLUE_COST) return false;
      commit({huntClue:true, embers:state.embers-HUNT_CLUE_COST}); return true;
    },
    upgradeCharm(id) {
      refresh();
      if (state.zone !== 'camp' || !own(state.charms,id)) return false;
      const rank = state.charms[id];
      const cost = UPGRADE_COST[rank];
      if (cost === undefined || state.embers < cost) return false;
      commit({charms:{...state.charms,[id]:rank+1}, embers:state.embers-cost}); return true;
    },
    advanceWick(expected) {
      refresh();
      if(state.wick!==expected)return false;
      if(state.zone==='camp'&&state.wick==='offered'){commit({wick:'searching'});return true}
      if(state.zone==='moor'&&state.wick==='searching'){commit({wick:'carrying'});return true}
      if(state.zone==='camp'&&state.wick==='carrying'){
        const xp=count(state.xp+WICK_REWARD.xp);
        commit({wick:'delivered',embers:count(state.embers+WICK_REWARD.embers),xp,level:levelAt(xp)});return true;
      }
      return false;
    },
    buy(id) {
      refresh();
      if (!own(STOCK, id)) return { ok: false, reason: '商品不存在' };
      if (state.zone !== 'camp') return { ok: false, reason: '请在火塘营地购买' };
      const item = STOCK[id];
      if(item.earned)return {ok:false,reason:'由执镜石像掉落'};
      if (id === 'potion' && state.potions >= POTION_LIMIT) return { ok: false, reason: '药袋已满' };
      if (id !== 'potion' && state.owned.includes(id)) return { ok: false, reason: '已拥有' };
      if (state.embers < item.price) return { ok: false, reason: '余烬不足' };
      const contents = id === 'potion' ? { potions: state.potions + 1 } : { owned: [...state.owned, id] };
      commit({ ...contents, embers: state.embers - item.price });
      return { ok: true };
    },
    equip(id) {
      refresh();
      if (!own(EQUIPMENT, id) || !state.owned.includes(id)) return { ok: false, reason: '尚未拥有' };
      const key = EQUIPMENT[id].kind;
      const main=key==='weapon'&&state.gear.equipped.main;
      if (state[key] === id&&!main) return { ok: false, reason: '已装配' };
      if(main){
        const result=alterGear(state.gear,{type:'unequip',id:main},gearContext());
        if(!result.ok)return {ok:false,reason:result.message};
        commit({[key]:id,gear:result.gear});
      }else commit({ [key]: id });
      return { ok: true };
    },
    setVocation(id) {
      refresh();
      if (state.zone !== 'camp' || !own(VOCATIONS, id) || (state.vocation === id && state.vocationChosen)) return false;
      const patch = { vocation: id, vocationChosen: true };
      if (!state.vocations.includes(id)) {
        patch.vocations = [...state.vocations, id];
        if (id === 'lighter') {
          if (!state.owned.includes('frost')) patch.owned = [...state.owned, 'frost'];
          patch.spell = 'frost';
        }
      }
      commit(patch); return true;
    },
    reward(id, embers, xp, drop, groundDrop) {
      refresh();
      if (typeof id !== 'string' || !id.length || id.length > 180 || state.rewards.includes(id)) return false;
      if (![embers, xp].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000)) return false;
      const total = count(state.xp + xp);
      const reward={ rewards: [...state.rewards, id], embers: count(state.embers + embers), xp: total, level: levelAt(total) };
      if(groundDrop){const j=state.journey;reward.journey={...j,local:{...j.local,[state.zone]:[...currentDrops(),{key:id,...groundDrop}]}}}
      if(drop==='recall'&&state.zone==='court'&&state.complete){
        reward.courtCleared=true;
        if(!state.owned.includes(drop))reward.owned=[...state.owned,drop];
      }
      commit(reward);
      return true;
    },
    attuneStone(id) {
      refresh();
      if(state.zone!=='moor'||!stoneIds.includes(id))return false;
      const discovered=!state.stones.includes(id);
      if(discovered||state.fieldStone!==id)commit({stones:discovered?[...state.stones,id]:state.stones,fieldStone:id});
      return discovered;
    },
    checkpoint(zone,fieldStone=null) {
      refresh();
      if (!canEnter(zone,state))return false;
      const stone=zone==='moor'&&state.stones.includes(fieldStone)?fieldStone:null;
      const newRun=mapAt(zone)&&!state.journey.runs[zone];
      if(zone===state.zone&&stone===state.fieldStone&&!newRun)return false;
      commit({zone,fieldStone:stone,...(newRun?{journey:withRun(state.journey,zone,emptyRun())}:{})});return true;
    },
    unlockChapel() {
      refresh(); if (state.unlockedChapel) return false;
      commit({ unlockedChapel: true }); return true;
    },
    finishChapter() {
      refresh(); if (!state.unlockedChapel || state.complete) return false;
      commit({ complete: true }); return true;
    },
    usePotion() {
      refresh(); if (!state.potions) return false;
      commit({ potions: state.potions - 1 }); return true;
    },
    restockAtCamp() {
      refresh(); if (state.zone !== 'camp' || state.potions > 0) return false;
      commit({ potions: 1 }); return true;
    },
  };
}

