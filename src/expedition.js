import {EXPEDITIONS} from './expedition-maps.js';

export const REGIONS=new Map(EXPEDITIONS.map(m=>[m.id,m]));
export const ACT_NAMES=['黑苇水泽','灰烬炉场','燧石朝圣道','霜镜海岸','蚀钟墓城'];
export const ACT_COLORS=['#9ab49a','#d59b72','#c0b399','#99cccf','#c7a5b3'];
const fieldNotes=[
 ['断缆灯','最后一盏渡灯挂在岔道上。水退时才能看见刻在系缆桩上的名字。'],
 ['柳皮浮标','旧堰三次改道，河工把能走的浅滩记在柳木浮标上。'],
 ['果农的压榨石','果树淹死以后，压榨石旁还留着一只给采果人盛水的碗。'],
 ['无主闸钥','守闸人把铜钥匙埋在干岸。他最后一次关闸，把自己留在了下游。'],
 ['未冷的铸模','矿沟里有一段始终温热的铁，沿着红土绕行就能找到铸模。'],
 ['第七炉火','六座窑炉只剩灰，第七座的烟囱却还冒着一缕青烟。'],
 ['运炭秤','运炭人把旧秤留在背阴处。秤盘里还剩最后一批灯芯。'],
 ['矿工的哨管','风穿过露矿里的铜管。三声长鸣，曾是矿井换班的暗号。'],
 ['归乡刻石','行脚人在侧路的石面刻下家乡。朝圣者倒在石前，字迹仍在。'],
 ['断环日晷','环坑中央没有日光，老日晷的影子却每天转一圈。'],
 ['燧火石碗','洪水把道路分了三股。一只浅碗守着不会被雨打灭的火。'],
 ['朝冠石印','石冢的四指原各戴一枚戒指，最细的指根还刻着葬礼誓词。'],
 ['冻住的船灯','镜草下埋着半截船舷。点亮冻住的灯，冰面会映出旧航道。'],
 ['裂冰绳桩','探路人的绳桩横跨蓝冰，最后一根牢牢钉在西边的岔路上。'],
 ['引潮银镜','旧堤上的银镜向着海面，背后却刻着一弯残月。'],
 ['搁浅潮钟','每逢落潮，河口的钟就会响。四周只有十年前留下的空船。'],
 ['盐骨祭灯','埋骨道的守夜人用盐拢住灯芯，以免迷路的魂从岔道回来。'],
 ['止犁石','锈犁经过的地方不长草，只有止犁石后留着一小片青草。'],
 ['半枚日轮','祭司把日轮折成两半。一半立在废环边，一半沉进了灰。'],
 ['守陵人的灯座','暮祷前，守陵人会替归来的旅人留一盏灯。今晚轮到你添油。']
];
export const loreFor=map=>fieldNotes[map.tier-1];
export const shrines=[
 {name:'渡灯庇佑',effect:'本轮本地受到的毒素伤害降低 25%',stat:'poisonRes',gain:25},
 {name:'炉火庇佑',effect:'本轮本地受到的火焰伤害降低 25%',stat:'fireRes',gain:25},
 {name:'石誓庇佑',effect:'本轮本地护甲提高 18 点',stat:'armor',gain:18},
 {name:'引潮庇佑',effect:'本轮本地受到的冰寒伤害降低 25%',stat:'coldRes',gain:25},
 {name:'不灭灯芯',effect:'本轮本地每秒额外回复 2 点灯油',stat:'oilRegen',gain:2}
];
const guardians=['拦渡的锈盔','泥井守夜人','枯枝颂者','黑闸监守','灰沟守炉人','断钳铸师','焚阶颂者','赤矿司钟','苔石巡礼者','断碑卫长','燧谷吟者','石冠执事','冻雾引航人','霜脊哨长','残月祭司','白潮长老','盐骨司祭','铁犁督军','食光唱诗者','末钟执刑人'];
const marches=[
 ['hh','gh','g'],['hc','hh','g'],['gh','hc','c'],['hc','gh','w'],
 ['hh','gc','g'],['gh','cc','g'],['ch','gg','c'],['gh','gc','w'],
 ['gg','ch','g'],['hhc','gh','g'],['ch','gc','c'],['gh','gc','p'],
 ['ch','hh','c'],['gc','ch','g'],['cc','gh','c'],['ghc','gc','p'],
 ['hc','gc','c'],['gg','hhc','g'],['ch','gc','p'],['gg','hc','w']
];
const breeds={h:'hollow',g:'guard',c:'cantor',w:'warden',p:'prior'};
export const mapAt=id=>REGIONS.get(id);
export const nextMap=map=>EXPEDITIONS[map.tier]??null;
export function accessible(map,journey){return !!map&&(map.tier===1||journey.cleared.includes(EXPEDITIONS[map.tier-2].id))}
export function roster(map,stage){return [...marches[map.tier-1][stage]].map(code=>breeds[code])}
export const guardianName=map=>guardians[map.tier-1];
export function emptyRun(round=1){return {round,kills:[],opened:[],drops:[],oath:null}}
export const stageDone=(map,run,index)=>roster(map,index).every((_,i)=>run.kills.includes(index+'-'+i));
export function normalizeJourney(data={}){
 const cleared=[];for(const m of EXPEDITIONS){if(!data?.cleared?.includes?.(m.id))break;cleared.push(m.id)}
 const runs={};
 for(const m of EXPEDITIONS){
  const source=data?.runs?.[m.id];if(!source||typeof source!=='object')continue;
  const r=emptyRun(Math.max(1,Math.min(100000,Number.isSafeInteger(source.round)?source.round:1)));
  r.kills=[...new Set((Array.isArray(source.kills)?source.kills:[]).filter(key=>/^[0-2]-[0-2]$/.test(key)))];
  r.opened=['cache','vault'].filter(key=>source.opened?.includes?.(key));
  r.oath=['bless','pledge'].includes(source.oath)?source.oath:null;r.drops=cleanDrops(source.drops);runs[m.id]=r;
 }
 const local={};
 for(const zone of ['camp','moor','court','chapel'])if(data?.local?.[zone])local[zone]=cleanDrops(data.local[zone]);
 return {cleared,runs,local,campGift:!!data?.campGift};
}
function cleanDrops(list){
 return (Array.isArray(list)?list:[]).filter(d=>d&&typeof d.key==='string'&&d.key.length<180&&Number.isFinite(d.x)&&Number.isFinite(d.z)&&Number.isInteger(d.tier)&&d.tier>=1&&d.tier<=5).map(d=>({key:d.key,x:d.x,z:d.z,tier:d.tier,boss:!!d.boss,box:!!d.box}));
}
export function mapMarkers(map){
 const entry=map.start,last=map.sites[2],middle=map.sites[1];
 const branch=map.roads[3],side=branch[Math.floor(branch.length/2)];
 const points=map.sites.slice(0,3).map((p,i)=>({id:['gate-a','gate-b','finale'][i],x:p.x,z:p.z,height:1.2,name:p.name,action:i===2?'挑战守关者':'查看哨地',type:'encounter',stage:i}));
 return [
  ...points,{id:'home',x:entry.x,z:entry.z,height:1.1,type:'travel',name:'远征界碑',action:'查看远征路标'},
  {id:'pilgrim',x:side[0],z:side[1],height:.9,type:'oath',name:loreFor(map)[0],action:'查看路祭遗物'},
  {id:'cache',x:middle.x+2.6,z:middle.z+1.4,height:.75,type:'treasure',name:'行旅装备箱',action:'打开行旅装备箱'},
  {id:'vault',x:last.x+2.5,z:last.z+1.4,height:.75,type:'treasure',name:'守关宝箱',action:'打开守关宝箱'},
  {id:'outbound',x:last.x-2.8,z:last.z-1.7,height:1.1,type:'travel',name:'下一段古道',action:'沿古道继续远征'}
 ];
}
export function enemyBudget(map,stage,i){
 const finale=stage===2,elite=finale||i===1&&stage===1,level=map.tier;
 return {elite,finale,hp:(finale?1.38:1)*(1+.095*(level-1)),attack:(finale?1.08:1)*(1+.045*(level-1)),
  xp:(finale?60:20)+level*(finale?12:4),coins:(finale?12:4)+Math.ceil(level*.7)};
}
