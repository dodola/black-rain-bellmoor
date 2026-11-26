// Thresholds are cumulative XP. The first six entries retain the chapter's
// original levels. The expedition continues the curve with a rising XP cost.
const thresholds = [0,25,65,120,200,280];
for (let level = 7; level <= 40; level++) {
  thresholds.push(thresholds.at(-1) + 90 + 7 * (level - 7));
}
export const BUILD_LEVEL_XP = Object.freeze(thresholds);

export const ATTRIBUTES = Object.freeze({
  str: {name:'力量', detail:'每点使近战伤害提高 1%。'},
  dex: {name:'敏捷', detail:'每点使近战伤害提高 0.65%，移动速度提高 0.3%。'},
  vit: {name:'体魄', detail:'每点使生命上限增加 3。'},
  eng: {name:'精力', detail:'每点使法术伤害提高 0.8%，灯油上限增加 1。'},
});
export const TREES = Object.freeze({
  steel: {name:'誓刃', detail:'以兵刃打开缺口，顶住敌人的反扑。'},
  ember: {name:'圣焰', detail:'守住灯火，在治疗与焚击之间取舍。'},
  storm: {name:'风暴', detail:'借风抢位，以雷链与霜压制敌群。'},
});

function talent(id, tree, name, kind, maxRank, level, requires, detail) {
  return Object.freeze({id, tree, name, kind, maxRank, level, requires:Object.freeze(requires), detail});
}
// Each branch is ordered from roots to capstone. This is also the validation
// order when importing a save from an older version.
const nodes = [
  talent('edge','steel','磨刃','passive',4,2,[],'每阶使近战伤害提高 5%。'),
  talent('cleave','steel','破阵横扫','active',3,3,['edge'],'挥出扇形剑弧。每阶提高伤害与扫击范围。'),
  talent('ironhide','steel','铁衣','passive',3,5,['edge'],'每阶使承受的伤害降低 4%。'),
  talent('vanguard','steel','先锋步','passive',3,8,['cleave'],'每阶使移动速度提高 3%，近战伤害提高 2%。'),
  talent('rush','steel','断钟突袭','active',3,12,['vanguard','ironhide'],'向前冲锋并击打沿路敌人。每阶提高伤害与冲锋距离。'),
  talent('bulwark','steel','壁垒誓约','passive',3,18,['rush'],'每阶使生命上限增加 12，承受的伤害降低 3%。'),
  talent('kindling','ember','余火','passive',4,2,[],'每阶使法术伤害提高 5%。'),
  talent('heal','ember','续灯祈祷','active',3,3,['kindling'],'消耗灯油立即恢复生命。每阶提高治疗量。'),
  talent('reservoir','ember','深油盏','passive',3,5,['kindling'],'每阶使灯油上限增加 6，每秒灯油回复增加 0.25。'),
  talent('hearth','ember','余温','passive',3,8,['heal'],'每阶使生命上限增加 9，法术伤害提高 2%。'),
  talent('eruption','ember','灯火喷涌','active',3,12,['hearth','reservoir'],'引爆身边一圈灯火。每阶扩大半径并提高伤害。'),
  talent('sunwick','ember','长明灯芯','passive',3,18,['eruption'],'每阶使每秒灯油回复增加 0.5，法术伤害提高 4%。'),
  talent('stride','storm','踏风','passive',4,2,[],'每阶使移动速度提高 3%。'),
  talent('chain','storm','连锁雷鸣','active',3,3,['stride'],'闪电跳向相邻敌人。每阶提高伤害，多跳转一个目标。'),
  talent('tempo','storm','回响节拍','passive',3,5,['stride'],'每阶使远征技能冷却时间缩短 5%。'),
  talent('stormglass','storm','风暴棱镜','passive',3,8,['chain'],'每阶使法术伤害提高 3%，灯油上限增加 3。'),
  talent('frost','storm','寒潮','active',3,12,['stormglass','tempo'],'在周身释放寒潮并减速敌人。每阶提高伤害、减速幅度与持续时间。'),
  talent('tempest','storm','风暴之眼','passive',3,18,['frost'],'每阶使远征技能冷却时间缩短 4%，移动速度提高 2%。'),
];
export const TALENTS = Object.freeze(Object.fromEntries(nodes.map(n=>[n.id,n])));

const canonical = new WeakMap();
const finiteCount = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const effectiveLevel = n => Math.max(1, Math.min(BUILD_LEVEL_XP.length, finiteCount(n)));
const rankLevel = (node, previousRank) => node.level + 2 * previousRank;
const has = (object, key) => typeof key === 'string' && Object.hasOwn(object,key);

export function normalizeBuild(raw, characterLevel) {
  const level = effectiveLevel(characterLevel);
  if (raw && canonical.get(raw) === level) return raw;
  const attributes = {}, talents = {};
  let attributePoints = (level-1)*5, skillPoints = level-1;
  for (const key of Object.keys(ATTRIBUTES)) {
    const points = Math.min(attributePoints, finiteCount(raw?.attributes?.[key]));
    attributes[key] = points;
    attributePoints -= points;
  }
  for (const node of nodes) {
    if (!node.requires.every(id=>talents[id] > 0)) continue;
    const allowed = Math.max(0, 1 + Math.floor((level-node.level)/2));
    const rank = Math.min(finiteCount(raw?.talents?.[node.id]),node.maxRank,allowed,skillPoints);
    if (rank) { talents[node.id] = rank; skillPoints -= rank; }
  }
  const id = raw?.active;
  const active = has(TALENTS,id) && TALENTS[id].kind === 'active' && talents[id] > 0 ? id : null;
  const build = Object.freeze({attributes:Object.freeze(attributes), talents:Object.freeze(talents),
    active,attributePoints,skillPoints});
  canonical.set(build,level);
  return build;
}

export function investAttribute(raw, key, level) {
  const build = normalizeBuild(raw,level);
  if (!has(ATTRIBUTES,key)) return {ok:false,build,reason:'未知属性'};
  if (!build.attributePoints) return {ok:false,build,reason:'没有可分配的属性点'};
  const attributes = {...build.attributes,[key]:build.attributes[key]+1};
  return {ok:true,build:normalizeBuild({...build,attributes},level),reason:''};
}

export function talentRequirement(raw, id, characterLevel) {
  const level = effectiveLevel(characterLevel), build = normalizeBuild(raw,level);
  if (!has(TALENTS,id)) return {level:0,requires:[],reason:'未知天赋',canLearn:false};
  const node = TALENTS[id], rank = build.talents[id] ?? 0;
  const needed = rankLevel(node,Math.min(rank,node.maxRank-1));
  const missing = node.requires.filter(prerequisite=>!build.talents[prerequisite]);
  let reason = '';
  if (rank >= node.maxRank) reason = '已达最高阶';
  else if (level < needed) reason = '需角色等级 '+needed;
  else if (missing.length) reason = '需先学习'+missing.map(key=>'「'+TALENTS[key].name+'」').join('、');
  else if (!build.skillPoints) reason = '没有可用的天赋点';
  return {level:needed,requires:node.requires,reason,canLearn:!reason};
}

export function learnTalent(raw, id, level) {
  const build = normalizeBuild(raw,level), needed = talentRequirement(build,id,level);
  if (!needed.canLearn) return {ok:false,build,reason:needed.reason};
  const talents = {...build.talents,[id]:(build.talents[id] ?? 0)+1};
  const firstActive = TALENTS[id].kind === 'active' && !Object.keys(build.talents).some(key=>TALENTS[key].kind==='active');
  const active = firstActive ? id : build.active;
  return {ok:true,build:normalizeBuild({...build,talents,active},level),reason:''};
}

export function equipTalent(raw, id, level) {
  const build = normalizeBuild(raw,level);
  if (id !== null && (!has(TALENTS,id) || TALENTS[id].kind !== 'active' || !build.talents[id]))
    return {ok:false,build,reason:'需先学习这项主动技能'};
  if (id === build.active) return {ok:false,build,reason:id ? '已经装备' : '远征技槽已空'};
  return {ok:true,build:normalizeBuild({...build,active:id},level),reason:''};
}

const derived = new WeakMap();
const round = n => Math.round(n*10000)/10000;

export function buildStats(raw, level) {
  const build = normalizeBuild(raw,level);
  if (derived.has(build)) return derived.get(build);
  const {str,dex,vit,eng} = build.attributes;
  const r = key => build.talents[key] ?? 0;
  const stats = Object.freeze({
    meleeBonus:round(.01*str+.0065*dex+.05*r('edge')+.02*r('vanguard')),
    magicBonus:round(.008*eng+.05*r('kindling')+.02*r('hearth')+.04*r('sunwick')+.03*r('stormglass')),
    hpBonus:3*vit+12*r('bulwark')+9*r('hearth'),
    oilBonus:eng+6*r('reservoir')+3*r('stormglass'),
    oilRegenBonus:round(.25*r('reservoir')+.5*r('sunwick')),
    moveBonus:round(.003*dex+.03*r('vanguard')+.03*r('stride')+.02*r('tempest')),
    damageReduction:round(.04*r('ironhide')+.03*r('bulwark')),
    skillCooldownFactor:round(1-.05*r('tempo')-.04*r('tempest')),
  });
  derived.set(build,stats);
  return stats;
}

const actives = {
  cleave:   {cost:14,cooldown:2.8,power:20,powerStep:9, range:2.7,rangeStep:.20,targets:0},
  rush:     {cost:21,cooldown:4.5,power:36,powerStep:13,range:4.4,rangeStep:.45,targets:0},
  heal:     {cost:22,cooldown:7,  power:32,powerStep:15,range:0,  rangeStep:0,targets:1},
  eruption: {cost:32,cooldown:5.4,power:45,powerStep:15,range:3.7,rangeStep:.35,targets:0},
  chain:    {cost:25,cooldown:4.2,power:22,powerStep:7, range:6,  rangeStep:.25,targets:3},
  frost:    {cost:28,cooldown:5,  power:26,powerStep:10,range:4.3,rangeStep:.25,targets:0},
};
export function activeTalent(raw, level, selected) {
  const build = normalizeBuild(raw,level), id = selected??build.active;
  if (!id||!Object.hasOwn(actives,id)||!build.talents[id]) return null;
  const base = actives[id], step = build.talents[id]-1;
  // targets = 0 denotes an uncapped area. slow is the fraction of movement
  // speed removed; duration and final cooldown are in seconds, range in metres.
  return {id,name:TALENTS[id].name,mode:id,rank:step+1,cost:base.cost,
    cooldown:round(base.cooldown*buildStats(build,level).skillCooldownFactor),
    power:base.power+step*base.powerStep,range:round(base.range+step*base.rangeStep),
    targets:base.targets+(id==='chain'?step:0),slow:id==='frost'?round(.38+step*.08):0,
    duration:id==='frost'?2+step*.5:0};
}
