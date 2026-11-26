import {SLOTS,GRIDS,QUALITY,BASES,STAT_NAMES,PERCENT,RUNES,RUNEWORDS,SETS,UNIQUES,AFFIXES,MATERIALS,GEMS,RECIPES} from './reliquary-data.js';
export {SLOTS,GRIDS,QUALITY,BASES,STAT_NAMES,RUNES,RUNEWORDS,SETS,UNIQUES,AFFIXES,MATERIALS,GEMS,RECIPES} from './reliquary-data.js';

const own=(obj,key)=>typeof key==='string'&&Object.hasOwn(obj,key);
const safeId=id=>typeof id==='string'&&id.length>0&&id.length<=120&&/^[a-zA-Z0-9:_./-]+$/.test(id)&&!Object.hasOwn(Object.prototype,id);
const whole=(value,fallback=0,min=0,max=1000000)=>Number.isFinite(value)?Math.max(min,Math.min(max,Math.floor(value))):fallback;
const wearable=base=>base.kind==='weapon'||base.kind==='armor';
const choice=(random,list)=>list[Math.floor(random()*list.length)];
const round=value=>Math.round(value*100)/100;
const containers=Object.keys(GRIDS);
const baseList=Object.values(BASES).filter(wearable);
const runeIds=Object.keys(RUNES);
const roughGems=Object.keys(GEMS).filter(id=>GEMS[id].next);
const canonical=new WeakSet();
const wears=base=>wearable(base)&&base.slot!=='ring'&&base.slot!=='neck';
const broken=item=>item.durability===0;
function capacity(base,ethereal=false,superior=false){
  if(!wears(base))return null;
  const standard=24+base.tier*7+(base.slot==='chest'?8:base.kind==='weapon'?5:0);
  return Math.round(standard*(ethereal ? .55 : 1)*(superior ? 1.20 : 1));
}
function basePower(value,item){
  return Math.ceil(value*(item.ethereal?1.4:1)*(item.superior?1.15:1)-1e-8);
}
function gradeItem(item,random){
  const base=BASES[item.base];
  if(wears(base)){
    item.ethereal=random()<.065;
    item.superior=item.quality==='normal'&&random()<.18;
    item.durability=item.maxDurability=capacity(base,item.ethereal,item.superior);
  }
  return item;
}

function seedHash(input,basis=2166136261){
  let h=basis;
  for(const c of String(input)){h^=c.codePointAt(0);h=Math.imul(h,16777619)}
  return h>>>0;
}
function seeded(input){
  let h=seedHash(input);
  return ()=>{
    h=(h+0x6d2b79f5)|0;
    let n=Math.imul(h^(h>>>15),1|h);
    n^=n+Math.imul(n^(n>>>7),61|n);
    return ((n^(n>>>14))>>>0)/4294967296;
  };
}
function blankItem(id,base,quality='normal'){
  const maxDurability=capacity(BASES[base]);
  return {id,base,quality,identified:quality==='normal',ilvl:BASES[base].tier,quantity:1,affixes:[],sockets:0,inserted:[],
    ethereal:false,superior:false,durability:maxDurability,maxDurability};
}
function rollAffixes(base,quality,random){
  const count=quality==='magic'?1+Math.floor(random()*2):quality==='rare'?3+Math.floor(random()*3):quality==='crafted'?2:1;
  const pool=Object.entries(AFFIXES).filter(([,a])=>!a.slots||a.slots.includes(base.slot));
  const first=random()<.5?'prefix':'suffix',result=[];
  for(let i=0;i<count;i++){
    const side=i%2?(first==='prefix'?'suffix':'prefix'):first;
    const options=pool.filter(([id,a])=>a.side===side&&!result.some(x=>x.key===id));
    if(!options.length)continue;
    const [key,a]=choice(random,options);
    const rolled=(a.low+(a.high-a.low)*random())*(1+(base.tier-1)*.65);
    result.push({key,value:a.stat==='regen'?Math.max(.1,Math.round(rolled*10)/10):Math.max(1,Math.round(rolled))});
  }
  return result;
}

/** Stable event seeds produce identical instances. Pass a different seed for every fresh encounter. */
export function rollLoot({tier=1,seed,boss=false,box=false,starter=false}={}){
  tier=whole(tier,1,1,5);
  const source=String(seed??(globalThis.crypto?.randomUUID?.()||String(Math.random())))+'|'+tier+'|'+String(box)+'|'+String(boss)+'|'+starter;
  const random=seeded(source),prefix='drop-'+seedHash(source).toString(36)+'-'+seedHash(source,5381).toString(36);
  const drops=[];
  function add(base,quality='normal',quantity=1){
    const item=blankItem(prefix+'-'+drops.length,base,quality);
    if(!starter)gradeItem(item,seeded(item.id+'|quality'));
    item.quantity=quantity;drops.push(item);return item;
  }
  function addGear(quality){
    const baseTier=tier>1&&random()<.24?tier-1:tier;
    const pool=baseList.filter(b=>b.tier===baseTier);
    if(quality==='unique'){
      const uniques=Object.entries(UNIQUES).filter(([,u])=>BASES[u.base]?.tier<=tier);
      const [id,unique]=choice(random,uniques);const item=add(unique.base,quality);item.unique=id;return;
    }
    if(quality==='set'){
      const pieces=Object.entries(SETS).flatMap(([id,set])=>Object.keys(set.pieces).filter(base=>BASES[base].tier<=tier).map(base=>({id,base})));
      const piece=choice(random,pieces),item=add(piece.base,quality);item.set=piece.id;return;
    }
    const base=choice(random,pool),item=add(base.id,quality);
    if(quality!=='normal')item.affixes=rollAffixes(base,quality,random);
    if(base.maxSockets&&random()<.19)item.sockets=1+Math.floor(random()*base.maxSockets);
  }
  function finish(){
    const jewel=seeded(source+'|gems');
    const chance=box==='runic' ? .92 : box||boss ? .56 : .19;
    if(jewel()<chance){
      let gem=choice(jewel,roughGems);
      if(tier>=3&&jewel()<.12*(tier-2))gem=GEMS[gem].next;
      add(gem);
    }
    return drops;
  }
  if(starter){
    const bow=add('bow_01');bow.sockets=2;
    add('hood_01');add('reed');add('toll');add('scrap','normal',3);add('scroll','normal',2);
    return drops;
  }
  const p=random();
  const quality=boss||box==='relic'?(p<.19?'unique':p<.41?'set':'rare'):
    p<.38?'normal':p<.73?'magic':p<.91?'rare':p<.965?'set':'unique';
  if(box==='supply'){
    add('scroll','normal',2);add('scrap','normal',3);add('glass');return finish();
  }
  if(box==='runic'){
    add(choice(random,runeIds));add(choice(random,runeIds));add('glass');return finish();
  }
  addGear(quality);
  if(boss||box||random()<.45){
    const material=choice(random,['scrap','scrap','scroll','glass',...runeIds]);
    add(material,'normal',material==='scrap'?2:1);
  }
  if(box==='armory'||box===true||boss)addGear(random()<.6?'magic':'normal');
  if(box===true||box==='relic')add(choice(random,runeIds));
  return finish();
}

function cleanItem(raw){
  if(!raw||!safeId(raw.id)||!own(BASES,raw.base))return null;
  const base=BASES[raw.base],quality=wearable(base)&&own(QUALITY,raw.quality)?raw.quality:'normal';
  const item=blankItem(raw.id,raw.base,quality);
  item.ethereal=wears(base)&&raw.ethereal===true;
  item.superior=wears(base)&&raw.superior===true;
  item.maxDurability=wears(base)?whole(raw.maxDurability,capacity(base,item.ethereal,item.superior),1,500):null;
  item.durability=item.maxDurability===null?null:whole(raw.durability,item.maxDurability,0,item.maxDurability);
  item.identified=quality==='normal'||raw.identified===true;
  item.quantity=wearable(base)?1:whole(raw.quantity,1,1,9999);
  item.ilvl=whole(raw.ilvl,base.tier,1,5);
  item.sockets=whole(raw.sockets,0,0,base.maxSockets);
  item.inserted=(Array.isArray(raw.inserted)?raw.inserted:[]).filter(id=>own(RUNES,id)||own(GEMS,id)).slice(0,item.sockets);
  if(quality==='set'&&own(SETS,raw.set)&&own(SETS[raw.set].pieces,raw.base))item.set=raw.set;
  if(quality==='unique'&&own(UNIQUES,raw.unique)&&UNIQUES[raw.unique].base===raw.base)item.unique=raw.unique;
  if(quality==='magic'||quality==='rare'||quality==='crafted'){
    for(const mod of Array.isArray(raw.affixes)?raw.affixes:[]){
      if(item.affixes.length>=5||!mod||!own(AFFIXES,mod.key)||!Number.isFinite(mod.value)||item.affixes.some(x=>x.key===mod.key))continue;
      item.affixes.push({key:mod.key,value:round(Math.max(.1,Math.min(mod.value,200)))});
    }
  }
  if((quality==='set'&&!item.set)||(quality==='unique'&&!item.unique)){item.quality='normal';item.identified=true}
  return item;
}
function blankGear(){return {v:1,items:{},bag:{},stash:{},cube:{},equipped:{},pending:[],received:[],nonce:0}}
function fits(gear,area,id,x,y){
  const base=BASES[gear.items[id].base],bounds=GRIDS[area];
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x+base.w>bounds[0]||y+base.h>bounds[1])return false;
  return !Object.entries(gear[area]).some(([other,[ox,oy]])=>{
    if(other===id)return false;
    const shape=BASES[gear.items[other].base];
    return x<ox+shape.w&&x+base.w>ox&&y<oy+shape.h&&y+base.h>oy;
  });
}
function place(gear,area,id,coords){
  let x=coords?.[0],y=coords?.[1];
  if(coords){if(!fits(gear,area,id,x,y))return false}
  else{
    const [w,h]=GRIDS[area];let found=false;
    for(y=0;y<h&&!found;y++)for(x=0;x<w;x++)if(fits(gear,area,id,x,y)){found=true;break}
    if(!found)return false;
    y--;
  }
  gear[area][id]=[x,y];return true;
}
function slotFits(base,slot){return base.slot===slot||(base.slot==='ring'&&(slot==='ring1'||slot==='ring2'))}
function location(gear,id){
  for(const area of containers)if(own(gear[area],id))return area;
  for(const [slot,equipped] of Object.entries(gear.equipped))if(equipped===id)return slot;
  return gear.pending.includes(id)?'pending':null;
}
function removeFrom(gear,id){
  const loc=location(gear,id);
  if(loc==='pending')gear.pending.splice(gear.pending.indexOf(id),1);
  else if(containers.includes(loc))delete gear[loc][id];
  else if(loc)delete gear.equipped[loc];
}

function copyGear(raw){
  const g=blankGear();
  if(!raw||typeof raw!=='object')return g;
  g.nonce=whole(raw.nonce,0);
  g.received=[...new Set((Array.isArray(raw.received)?raw.received:[]).filter(safeId))];
  for(const [uid,value] of Object.entries(raw.items||{})){
    const item=cleanItem(value);
    if(item&&item.id===uid)g.items[uid]=item;
  }
  const placed=new Set();
  for(const slot of Object.keys(SLOTS)){
    const id=raw.equipped?.[slot],item=g.items[id];
    if(!own(g.items,id)||placed.has(id)||!item.identified||!slotFits(BASES[item.base],slot))continue;
    if(slot==='off'&&BASES[g.items[g.equipped.main]?.base]?.handed===2)continue;
    g.equipped[slot]=id;placed.add(id);
  }
  for(const area of containers){
    for(const [id,cell] of Object.entries(raw[area]||{})){
      if(!own(g.items,id)||placed.has(id))continue;
      if((Array.isArray(cell)&&place(g,area,id,cell))||place(g,area,id))placed.add(id);
    }
  }
  for(const id of Array.isArray(raw.pending)?raw.pending:[]){
    if(own(g.items,id)&&!placed.has(id)){g.pending.push(id);placed.add(id)}
  }
  for(const id of Object.keys(g.items)){
    if(!placed.has(id)&&!place(g,'bag',id))g.pending.push(id);
  }
  return g;
}
function snapshot(g){
  for(const item of Object.values(g.items)){
    item.affixes.forEach(Object.freeze);
    Object.freeze(item.affixes);Object.freeze(item.inserted);Object.freeze(item);
  }
  for(const area of containers){
    Object.values(g[area]).forEach(Object.freeze);Object.freeze(g[area]);
  }
  for(const key of ['equipped','pending','received','items'])Object.freeze(g[key]);
  canonical.add(g);
  return Object.freeze(g);
}
/** Old chapter saves have no gear field. The original equipped weapon stays active until the first new weapon is worn. */
export function normalizeGear(raw){
  return raw&&canonical.has(raw)?raw:snapshot(copyGear(raw));
}

function runeword(item){
  const base=BASES[item.base];
  if(item.quality!=='normal'||item.sockets===0||item.inserted.length!==item.sockets)return null;
  return Object.values(RUNEWORDS).find(w=>w.slots.includes(base.slot)&&w.runes.length===item.sockets&&w.runes.every((r,i)=>r===item.inserted[i]))||null;
}
function addStats(into,stats){
  for(const [stat,n] of Object.entries(stats||{}))into[stat]=round((into[stat]||0)+n);
}
function statsOn(item){
  const b=BASES[item.base],stats={...b.innate};
  if(b.armor)stats.armor=basePower(b.armor,item);
  if(!item.identified)return stats;
  for(const affix of item.affixes)addStats(stats,{[AFFIXES[affix.key].stat]:affix.value});
  if(item.unique)addStats(stats,UNIQUES[item.unique].stats);
  if(item.set)addStats(stats,{hp:3*b.tier,armor:b.tier});
  if(item.quality==='crafted')addStats(stats,{hp:6*b.tier,armor:2*b.tier});
  for(const gem of item.inserted){
    addStats(stats,RUNES[gem]?.stats||GEMS[gem][b.kind==='weapon'?'weapon':'armor']);
  }
  addStats(stats,runeword(item)?.stats);
  return stats;
}
function fmt(stat,value){return (value>0?'+':'')+round(value)+(PERCENT.has(stat)?'%':'')+' '+STAT_NAMES[stat]}
function requirements(base,item){
  const factor=item?.ethereal ? .8 : 1;
  return {level:base.level||0,str:Math.floor((base.str||0)*factor),dex:Math.floor((base.dex||0)*factor)};
}
function attr(context,stat,fallback){
  const alias={level:'level',str:'strength',dex:'dexterity'}[stat];
  const source=context?.attributes||context?.attrs||context||{};
  return source[stat]??source[alias]??context?.[stat]??context?.[alias]??fallback;
}
function unmet(base,context,item){
  const r=requirements(base,item);
  return Object.keys(r).some(key=>attr(context,key,key==='level'?1:8)<r[key]);
}

export function describeItem(item,gear){
  const b=BASES[item.base],q=QUALITY[item.quality],word=item.identified?runeword(item):null;
  let name=b.name;
  if(!item.identified)name='未鉴定的'+b.name;
  else if(word)name=word.name;
  else if(item.unique)name=UNIQUES[item.unique].name;
  else if(item.set)name=SETS[item.set].pieces[item.base];
  else if(item.quality==='crafted')name='灰炉铸'+b.name;
  else if(item.affixes.length){
    const prefix=item.affixes.find(v=>AFFIXES[v.key].side==='prefix');
    const suffix=item.affixes.find(v=>AFFIXES[v.key].side==='suffix');
    name=(prefix?AFFIXES[prefix.key].name:'')+b.name+(suffix?'·'+AFFIXES[suffix.key].name:'');
  }
  if(item.superior)name='精工'+name;
  if(item.ethereal)name='无形'+name;
  const lines=[];
  if(b.kind==='weapon')lines.push((b.handed===2?'双手':'单手')+' · 伤害 '+basePower(b.min,item)+'–'+basePower(b.max,item));
  if(item.superior)lines.push('精工底材 · 基础攻防提高 15%，耐久提高 20%。');
  if(item.ethereal)lines.push('无形 · 基础攻防提高 40%，力敏需求降低 20%，无法修理。');
  if(broken(item))lines.push('已损坏 · 佩戴属性与套装效果停止生效。');
  if(!item.identified)lines.push('鉴定后揭示属性并允许佩戴。');
  else {
    if(!wearable(b))lines.push(MATERIALS[item.base].detail);
    if(b.kind==='rune')for(const [k,v] of Object.entries(RUNES[b.id].stats))lines.push(fmt(k,v));
    if(b.kind==='gem')for(const [group,label] of [['weapon','武器'],['armor','防具']]){
      lines.push(label+' · '+Object.entries(GEMS[b.id][group]).map(([k,v])=>fmt(k,v)).join('，'));
    }
    for(const [key,value] of Object.entries(statsOn(item)))lines.push(fmt(key,value));
    if(word)lines.push('符文之语 · '+word.name);
    if(item.sockets)lines.push('镶孔 '+item.inserted.length+' / '+item.sockets+(item.inserted.length?' · '+item.inserted.map(r=>BASES[r].name).join(' → '):''));
    if(item.set){
      const set=SETS[item.set];
      const worn=new Set(Object.values(gear?.equipped||{}).map(uid=>gear.items[uid]).filter(i=>i?.set===item.set&&!broken(i)).map(i=>i.base)).size;
      lines.push(set.name+' · '+worn+' / '+Object.keys(set.pieces).length);
      for(const [pieces,bonus] of Object.entries(set.bonuses))lines.push(pieces+' 件 · '+Object.entries(bonus).map(([k,v])=>fmt(k,v)).join('，'));
    }
  }
  return {name,baseName:b.name,kind:b.kind,slot:b.slot,quality:item.quality,color:q.color,qualityName:q.name,identified:item.identified,
    size:[b.w,b.h],requirements:requirements(b,item),lines,icon:b.icon,family:b.family||b.id,quantity:item.quantity,
    sockets:item.sockets,inserted:item.inserted,canSocket:item.identified&&item.sockets>item.inserted.length,
    durability:item.durability,maxDurability:item.maxDurability,superior:item.superior,ethereal:item.ethereal,broken:broken(item),
    sellPrice:salePrice(item),repairCost:repairCost(item),
    runeWord:word?.name||null};
}

export function gearStats(gear,attributes){
  const result=Object.fromEntries(Object.keys(STAT_NAMES).map(key=>[key,0]));
  const sets={},activeSets=[];
  let min=0,max=0;
  for(const id of Object.values(gear?.equipped||{})){
    const item=gear.items[id];
    if(!item?.identified||broken(item))continue;
    const b=BASES[item.base];
    if(attributes && unmet(b,attributes,item))continue;
    addStats(result,statsOn(item));
    if(b.kind==='weapon'){min=basePower(b.min,item);max=basePower(b.max,item)}
    if(item.set)(sets[item.set]??=new Set()).add(item.base);
  }
  for(const [id,pieces] of Object.entries(sets)){
    for(const [n,bonus] of Object.entries(SETS[id].bonuses)){
      if(pieces.size>=Number(n)){addStats(result,bonus);activeSets.push({id,pieces:Number(n)})}
    }
  }
  result.minDamage=min+result.damage;result.maxDamage=max+result.damage;
  result.damage+=Math.floor((min+max)/2);result.activeSets=activeSets;
  return result;
}

function equipSlot(gear,base,slot){
  if(slot)return own(SLOTS,slot)&&slotFits(base,slot)?slot:null;
  if(base.slot==='ring')return gear.equipped.ring1&&!gear.equipped.ring2?'ring2':'ring1';
  return base.slot;
}
function displaced(gear,slot,base){
  const items=[gear.equipped[slot]];
  if(slot==='main'&&base.handed===2)items.push(gear.equipped.off);
  if(slot==='off'&&BASES[gear.items[gear.equipped.main]?.base]?.handed===2)items.push(gear.equipped.main);
  return [...new Set(items.filter(Boolean))];
}
export function compareItem(gear,id,context={},slot){
  const item=own(gear?.items||{},id)?gear.items[id]:null;
  if(!item||!wearable(BASES[item.base]))return {ok:false,message:'此物品无法佩戴',slot:null,otherId:null,deltas:[]};
  const base=BASES[item.base],target=equipSlot(gear,base,slot);
  const otherId=gear.equipped[target]||null;
  if(!item.identified||!target)return {ok:false,message:!item.identified?'须先鉴定物品':'装备栏位不符',slot:target,otherId,deltas:[]};
  const next={...gear,equipped:{...gear.equipped}};
  for(const conflict of displaced(gear,target,base)){
    for(const s of Object.keys(next.equipped))if(next.equipped[s]===conflict)delete next.equipped[s];
  }
  for(const s of Object.keys(next.equipped))if(next.equipped[s]===id)delete next.equipped[s];
  next.equipped[target]=id;
  const before=gearStats(gear),after=gearStats(next),deltas=[];
  for(const [key,name] of Object.entries(STAT_NAMES)){
    const value=round(after[key]-before[key]);if(value)deltas.push({key,name,value});
  }
  const qualified=!unmet(base,context,item);
  return {ok:qualified,message:qualified?'可佩戴':'等级、力量或敏捷不足',slot:target,otherId,deltas};
}

function obtain(g,item){
  const isStack=!wearable(BASES[item.base]);
  if(isStack){
    const old=Object.keys(g.bag).map(id=>g.items[id]).find(i=>i.base===item.base&&i.quantity+item.quantity<=9999);
    if(old){old.quantity+=item.quantity;return}
  }
  g.items[item.id]=item;
  if(!place(g,'bag',item.id))g.pending.push(item.id);
}
/** Returns a new snapshot. Full bags send loot to pending until it can be collected. */
export function storeLoot(gear,items){
  const g=copyGear(gear),known=new Set(g.received),accepted=[];
  for(const raw of Array.isArray(items)?items:[]){
    const item=cleanItem(raw);
    if(!item||known.has(item.id)||own(g.items,item.id))continue;
    known.add(item.id);accepted.push(item.id);obtain(g,item);
  }
  if(!accepted.length)return {ok:false,gear,message:'没有新的战利品',accepted:[]};
  g.received.push(...accepted);
  const overflow=accepted.filter(id=>g.pending.includes(id)).length;
  return {ok:true,gear:snapshot(g),message:'收下 '+accepted.length+' 件战利品'+(overflow?'，其中 '+overflow+' 件待取':''),accepted,overflow};
}
function takeUnits(g,id,amount){
  const item=g.items[id];
  if(amount===item.quantity){removeFrom(g,id);delete g.items[id]}else item.quantity-=amount;
}
function makeId(g){
  do {g.nonce++} while(own(g.items,'forge-'+g.nonce)||g.received.includes('forge-'+g.nonce));
  return 'forge-'+g.nonce;
}
function putProduct(g,base,quantity,area){
  const stack=Object.keys(g[area]).map(id=>g.items[id]).find(i=>i.base===base&&i.quantity+quantity<=9999);
  if(stack){stack.quantity+=quantity;return true}
  const item=blankItem(makeId(g),base);item.quantity=quantity;g.items[item.id]=item;
  return place(g,area,item.id);
}
function campAccess(context){return context?.camp===true||context?.zone==='camp'}
function accessible(loc,camp){return loc==='bag'||loc==='cube'||own(SLOTS,loc)||(camp&&loc==='stash')}
const qualityValue={normal:2,magic:4,rare:7,set:8,unique:10,crafted:7};
function salePrice(item){
  const b=BASES[item.base];
  if(!wearable(b)){
    const individual=b.kind==='gem'?(GEMS[item.base].next?2:5):b.kind==='rune'?3:({scroll:2,scrap:1,ingot:3,glass:2}[b.id]||1);
    return item.quantity*individual;
  }
  const value=item.identified?qualityValue[item.quality]:3;
  const grade=(item.ethereal?1.1:1)*(item.superior?1.15:1);
  const wear=item.maxDurability ? .35+.65*item.durability/item.maxDurability : 1;
  return Math.max(1,Math.floor((b.tier*value+item.inserted.length)*grade*wear));
}
function repairCost(item){
  if(item.ethereal||!item.maxDurability||item.durability===item.maxDurability)return null;
  const wear=item.maxDurability-item.durability, tier=BASES[item.base].tier;
  return Math.max(1,Math.ceil(wear*(.19+tier*.06)*(1+qualityValue[item.quality]/10)));
}
const blackMarket={
  weapon:{name:'封蜡兵匣',description:'一件未鉴定的主手武器。',price:16},
  armor:{name:'封蜡甲匣',description:'一件未鉴定的护甲、盾牌或行装。',price:14},
  jewelry:{name:'封蜡饰匣',description:'一件未鉴定的戒指或项链。',price:18},
};
export function gambleOffers(context={}){
  const level=whole(context.level,1,1,40),act=whole(context.act,1,1,5);
  const tier=Math.min(act,1+Math.floor(level/5));
  return Object.entries(blackMarket).map(([id,spec])=>({
    id,name:spec.name,description:spec.description,tier,price:spec.price+12*(tier-1)+2*Math.floor((level-1)/5),
  }));
}
function gambleItem(g,offer){
  const uid=makeId(g),rng=seeded('trader|'+uid+'|'+offer.id+'|'+offer.tier),p=rng();
  const pool=baseList.filter(b=>{
    if(b.tier!==offer.tier)return false;
    const jewelry=b.slot==='ring'||b.slot==='neck';
    return offer.id==='weapon'?b.kind==='weapon':offer.id==='jewelry'?jewelry:b.kind==='armor'&&!jewelry;
  });
  const valid=new Set(pool.map(b=>b.id));
  const gold=Object.entries(UNIQUES).filter(([,u])=>valid.has(u.base));
  const green=Object.entries(SETS).flatMap(([id,s])=>Object.keys(s.pieces).filter(base=>valid.has(base)).map(base=>({id,base})));
  let item;
  if(p<.03&&gold.length){
    const [id,unique]=choice(rng,gold);item=blankItem(uid,unique.base,'unique');item.unique=id;
  }else if(p<.09&&green.length){
    const set=choice(rng,green);item=blankItem(uid,set.base,'set');item.set=set.id;
  }else{
    const base=choice(rng,pool);item=blankItem(uid,base.id,p<.35?'rare':'magic');
    item.affixes=rollAffixes(base,item.quality,rng);
    if(base.maxSockets&&rng()<.2)item.sockets=1+Math.floor(rng()*base.maxSockets);
  }
  return gradeItem(item,rng);
}

/** Wear one active weapon and/or one armor piece. Jewelry has no durability. */
export function gearWear(gear,{weapon=0,armor=0}={}){
  const g=normalizeGear(gear),updates={};
  function wearDown(item,amount){
    const points=amount===true?1:whole(amount,0);
    if(!points||!(item?.durability>0))return;
    updates[item.id]=Object.freeze({...item,durability:Math.max(0,item.durability-points)});
  }
  wearDown(g.items[g.equipped.main],weapon);
  if(armor){
    let chosen=null;
    for(const [slot,uid] of Object.entries(g.equipped)){
      const item=g.items[uid];
      if(slot==='main'||!(item.durability>0))continue;
      if(!chosen||item.durability/item.maxDurability>chosen.durability/chosen.maxDurability)chosen=item;
    }
    wearDown(chosen,armor);
  }
  if(!Object.keys(updates).length)return gear;
  const next=Object.freeze({...g,items:Object.freeze({...g.items,...updates})});
  canonical.add(next);return next;
}
function moveItem(g,item,to,coords){
  const old=location(g,item.id);
  if(old===to&&!coords)return '物品已在此处';
  if(!wearable(BASES[item.base])&&!coords){
    const target=Object.keys(g[to]).map(uid=>g.items[uid]).find(i=>i.id!==item.id&&i.base===item.base&&i.quantity+item.quantity<=9999);
    if(target){target.quantity+=item.quantity;removeFrom(g,item.id);delete g.items[item.id];return ''}
  }
  removeFrom(g,item.id);
  return place(g,to,item.id,coords)?'':'空间不足，或指定格子已占用';
}
function craft(g,action){
  const recipe=RECIPES.find(r=>r.id===action.recipe);
  if(!recipe)return '没有这项配方';
  const target=g.items[action.targetId];
  if(recipe.target){
    if(!own(g.cube,action.targetId)||!wearable(BASES[target.base])||!target.identified)return '请将一件已鉴定的目标装备放入方盒';
    if(recipe.id==='reforge'&&!['magic','rare'].includes(target.quality))return '仅可重铸魔法或稀有装备';
    if(recipe.id==='socket'&&(target.sockets>0||!BASES[target.base].maxSockets))return '目标已有孔位，或底材不可打孔';
    if(recipe.id==='forge'&&(target.quality!=='normal'||target.inserted.length))return '锻造需要普通且未镶嵌的底材';
  }
  const payments=[];
  for(const need of recipe.needs){
    let missing=need.count;
    for(const id of Object.keys(g.cube)){
      const item=g.items[id];
      if(item.base!==need.base)continue;
      const amount=Math.min(item.quantity,missing);payments.push([id,amount]);missing-=amount;
      if(!missing)break;
    }
    if(missing)return '方盒缺少 '+missing+' 份'+BASES[need.base].name;
  }
  for(const [id,amount] of payments)takeUnits(g,id,amount);
  if(!recipe.target){
    const products={smelt:['ingot',1],etch:['glass',2],rune:['thorn',1]};
    const [base,count]=recipe.product?[recipe.product,1]:products[recipe.id];
    if(!putProduct(g,base,count,'cube'))return '方盒没有空间放下成品';
  } else if(recipe.id==='socket')target.sockets=BASES[target.base].maxSockets;
  else {
    const random=seeded(target.id+'|'+makeId(g));
    if(recipe.id==='forge'){target.quality='crafted';target.sockets=0;target.inserted=[]}
    target.affixes=rollAffixes(BASES[target.base],target.quality,random);
  }
  return '';
}

/** Every action edits a disposable snapshot. On any failure the exact original snapshot is returned. */
export function gearAction(gear,action={},context={}){
  if(action?.type==='loot')return storeLoot(gear,action.items);
  const g=copyGear(gear),camp=campAccess(context);
  const fail=message=>({ok:false,message,gear,emberDelta:0});
  const done=(message,emberDelta=0,extra)=>({ok:true,message,gear:snapshot(g),emberDelta,...extra});
  const balance=whole(context.embers);
  if(action?.type==='gamble'){
    if(!camp)return fail('黑市只在营地开张');
    const offer=gambleOffers(context).find(entry=>entry.id===action.offer);
    if(!offer)return fail('请选择一种封蜡匣');
    if(balance<offer.price)return fail('余烬不足，还需 '+(offer.price-balance)+' 余烬');
    const purchased=gambleItem(g,offer);
    obtain(g,purchased);
    return done('以 '+offer.price+' 余烬换得未鉴定的'+BASES[purchased.base].name+(g.pending.includes(purchased.id)?'，已放入待取区':''),
      -offer.price,{itemId:purchased.id});
  }
  if(action?.type==='craft'){
    const why=craft(g,action);
    return why?fail(why):done('方盒转化完成');
  }
  if(!action||!own(g.items,action.id))return fail('物品已不在此处');
  const item=g.items[action.id],base=BASES[item.base],loc=location(g,item.id);
  if(action.type==='collect'){
    if(loc!=='pending')return fail('此物品无需领取');
    const why=moveItem(g,item,'bag');
    return why?fail(why):done('已取入背包');
  }
  if(!accessible(loc,camp))return fail(loc==='pending'?'请先领取物品':'请回营地取用');
  if(action.type==='sell'){
    if(!camp)return fail('请回营地出售物品');
    if(own(SLOTS,loc))return fail('请先卸下装备');
    const price=salePrice(item);removeFrom(g,item.id);delete g.items[item.id];
    return done('售得 '+price+' 余烬',price);
  }
  if(action.type==='repair'){
    if(!camp)return fail('请回营地修理');
    if(item.ethereal)return fail('无形装备无法修理');
    const price=repairCost(item);
    if(price===null)return fail('物品无需修理');
    if(balance<price)return fail('修理还需 '+(price-balance)+' 余烬');
    item.durability=item.maxDurability;return done('已修复，花费 '+price+' 余烬',-price);
  }
  if(action.type==='move'){
    if(!own(GRIDS,action.to))return fail('未知容器');
    if(action.to==='stash'&&!camp)return fail('请在营地存放');
    const explicit=action.x!==undefined||action.y!==undefined;
    const why=moveItem(g,item,action.to,explicit?[action.x,action.y]:null);
    return why?fail(why):done('已移动物品');
  }
  if(action.type==='identify'){
    if(item.identified)return fail('物品已经鉴定');
    if(!camp){
      const scroll=Object.keys(g.bag).find(id=>g.items[id].base==='scroll');
      if(!scroll)return fail('背包缺少辨物卷，可回营地免费鉴定');
      takeUnits(g,scroll,1);
    }
    item.identified=true;return done('已鉴定 · '+describeItem(item).name);
  }
  if(action.type==='equip'){
    const view=compareItem(g,item.id,context,action.slot);
    if(!view.ok)return fail(view.message);
    if(g.equipped[view.slot]===item.id)return fail('已佩戴在此栏位');
    const conflicts=displaced(g,view.slot,base);
    removeFrom(g,item.id);
    for(const id of conflicts){
      removeFrom(g,id);
      if(!place(g,'bag',id))return fail('背包无法容纳换下的装备');
    }
    g.equipped[view.slot]=item.id;return done('已佩戴 · '+describeItem(item).name);
  }
  if(action.type==='unequip'){
    if(!own(SLOTS,loc))return fail('这件装备尚未佩戴');
    const why=moveItem(g,item,'bag');return why?fail(why):done('装备已收入背包');
  }
  if(action.type==='socket'){
    const rune=g.items[action.runeId];
    if(!item.identified||!wearable(base)||item.sockets<=item.inserted.length)return fail('目标没有可用空孔');
    if(!own(g.items,action.runeId)||(!own(RUNES,rune.base)&&!own(GEMS,rune.base))||!accessible(location(g,rune.id),camp))return fail('未找到可用的符文或宝石');
    item.inserted.push(rune.base);takeUnits(g,rune.id,1);
    const word=runeword(item);return done(word?'符文之语 · '+word.name:'已嵌入'+BASES[rune.base].name);
  }
  if(action.type==='salvage'){
    if(!camp)return fail('请在营地拆解');
    if(!wearable(base)||own(SLOTS,loc))return fail('只能拆解已经卸下的装备');
    const quantity=base.tier+({normal:0,magic:1,rare:2,set:3,unique:4,crafted:2}[item.quality]);
    removeFrom(g,item.id);delete g.items[item.id];
    if(!putProduct(g,'scrap',quantity,loc))return fail('此容器已满');
    return done('拆得 '+quantity+' 份钟铁屑');
  }
  return fail('未知物品操作');
}
