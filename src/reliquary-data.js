import {WEAPON_BASES} from './weapon-bases.js';

export const SLOTS = Object.freeze({main:'主手',off:'副手',head:'头部',chest:'躯干',hands:'双手',feet:'双足',belt:'腰带',ring1:'左戒',ring2:'右戒',neck:'颈部'});
export const GRIDS = Object.freeze({bag:[10,4],stash:[10,10],cube:[3,4]});
export const QUALITY = Object.freeze({
  normal:{name:'普通',color:'#dfdbce'},magic:{name:'魔法',color:'#91b9ff'},
  rare:{name:'稀有',color:'#f5db72'},set:{name:'套装',color:'#8fd692'},
  unique:{name:'暗金',color:'#dfb268'},crafted:{name:'制作',color:'#f3a16f'},
});
export const STAT_NAMES = Object.freeze({
  damage:'武器伤害',armor:'护甲',hp:'生命上限',oil:'灯油上限',melee:'近战伤害',magic:'法术伤害',
  crit:'暴击率',speed:'攻击速度',regen:'每秒回油',fireRes:'火焰抗性',coldRes:'冰寒抗性',
  lightRes:'雷电抗性',poisonRes:'毒素抗性',
});
export const PERCENT = new Set(['melee','magic','crit','speed','fireRes','coldRes','lightRes','poisonRes']);
export const FAMILIES = {blade:'长剑',knife:'匕首',axe:'战斧',hammer:'战锤',pole:'长柄',bow:'战弓',staff:'长杖',scepter:'权杖'};
const gearBases = Object.values(WEAPON_BASES).map(w=>({...w,slot:'main',kind:'weapon',icon:w.family,maxSockets:w.handed===2?3:2}));
const armorSeries=[
  ['hood','head','盔帽',2,2,2,['皮边铁盔','苔环兜帽','巡夜面甲','覆烬战盔','银钟冠']],
  ['coat','chest','护甲',2,3,4,['缀铁短衫','沼藤锁衣','古道鳞甲','熔钟胸甲','雾银板甲']],
  ['guard','off','盾牌',2,2,3,['灰木圆盾','铆铜鸢盾','寒纹步盾','守火塔盾','银枝祭盾']],
  ['glove','hands','手套',2,1,1,['鞣皮手套','铁扣护掌','雾纹鳞手','炭火臂铠','沁银手甲']],
  ['boot','feet','战靴',2,2,1,['猎户短靴','泥途钉鞋','银扣长靴','熔痕铁靴','雾径足甲']],
  ['girdle','belt','腰带',2,1,1,['编麻束带','铜牙腰带','守墓皮带','红岩战带','断星环带']],
  ['band','ring','戒指',1,1,0,['黄铜指环','黑苇戒圈','银纹指环','红砂戒','眠星戒']],
  ['torc','neck','项链',1,1,0,['杉籽坠','蛙眼坠','镜银挂坠','琥珀护链','霜月项圈']],
];
const levels=[1,5,10,15,20];
for(const [prefix,slot,kindName,w,h,armor,names] of armorSeries){
  names.forEach((name,index)=>{
    const tier=index+1;
    const jewelry=slot==='ring'||slot==='neck';
    gearBases.push({id:prefix+'_0'+tier,name,slot,kind:'armor',kindName,family:prefix,icon:prefix,tier,
      level:levels[index],str:jewelry?0:[5,12,19,26,34][index]+(slot==='chest'?2:0),
      dex:(slot==='hands'||slot==='feet')?[4,9,14,18,25][index]:0,
      armor:armor*tier,innate:slot==='neck'?{oil:2*tier}:slot==='ring'?{hp:2*tier}:{},
      handed:slot==='off'?1:0,w,h,maxSockets:jewelry?0:(slot==='chest'||slot==='off'?3:2)});
  });
}

export const RUNES = Object.freeze({
  reed:{name:'苇纹符',stats:{regen:.4}}, toll:{name:'鸣纹符',stats:{damage:2}},
  cinder:{name:'烬纹符',stats:{fireRes:7}}, mist:{name:'雾纹符',stats:{coldRes:7}},
  thorn:{name:'棘纹符',stats:{crit:3}},
});
export const GEMS=Object.freeze({
  amber:{name:'碎琥珀',icon:'amber',weapon:{damage:2},armor:{fireRes:7},next:'amber_cut'},
  amber_cut:{name:'精切琥珀',icon:'amber',weapon:{damage:5},armor:{fireRes:14}},
  jade:{name:'碎绿玉',icon:'jade',weapon:{crit:2},armor:{hp:8},next:'jade_cut'},
  jade_cut:{name:'精切绿玉',icon:'jade',weapon:{crit:5},armor:{hp:18}},
  opal:{name:'碎月石',icon:'opal',weapon:{magic:4},armor:{coldRes:7},next:'opal_cut'},
  opal_cut:{name:'精切月石',icon:'opal',weapon:{magic:9},armor:{coldRes:14}},
});
export const MATERIALS = Object.freeze({
  scroll:{name:'辨物卷',icon:'scroll',detail:'在野外鉴定一件物品时消耗一张。营地可免费鉴定。'},
  scrap:{name:'钟铁屑',icon:'scrap',detail:'拆解装备所得。三份铁屑可在方盒里熔成一枚铁锭。'},
  ingot:{name:'钟铁锭',icon:'ingot',detail:'可为无孔装备凿孔，也可锻造灰炉装备。'},
  glass:{name:'镜砂',icon:'glass',detail:'重铸魔法或稀有装备时，可重新生成其词缀。'},
  ...Object.fromEntries(Object.entries(RUNES).map(([id,rune])=>[id,{name:rune.name,icon:'rune',detail:'可按顺序嵌入装备的空孔。'}])),
  ...Object.fromEntries(Object.entries(GEMS).map(([id,gem])=>[id,{name:gem.name,icon:gem.icon,detail:'嵌入武器和防具时产生不同属性。'}])),
});
for (const [id,mat] of Object.entries(MATERIALS)) {
  gearBases.push({id,name:mat.name,slot:null,kind:RUNES[id]?'rune':GEMS[id]?'gem':'material',icon:mat.icon,tier:1,level:0,str:0,dex:0,w:1,h:1,maxSockets:0});
}
export const BASES=Object.freeze(Object.fromEntries(gearBases.map(item=>[item.id,item])));
export const RUNEWORDS=Object.freeze({
  fogbell:{name:'雾中钟',runes:['reed','toll'],slots:['main'],stats:{magic:12,regen:.8},detail:'两孔主手 · 苇 → 鸣'},
  ashroad:{name:'余烬古道',runes:['cinder','mist'],slots:['off','chest','head','feet'],stats:{armor:8,hp:15},detail:'两孔防具 · 烬 → 雾'},
  splitcrown:{name:'裂冠',runes:['thorn','toll','cinder'],slots:['main'],stats:{melee:20,crit:5},detail:'三孔主手 · 棘 → 鸣 → 烬'},
});
export const SETS=Object.freeze({
  watch:{name:'灰哨遗装',pieces:{hood_01:'灰哨的雨檐',coat_01:'灰哨的铆衣',girdle_01:'灰哨的腰扣'},
    bonuses:{2:{armor:6,hp:12},3:{melee:12,fireRes:12}}},
  ferry:{name:'摆渡人行装',pieces:{glove_02:'摆渡人的桨绳',boot_02:'摆渡人的涉水靴',band_02:'摆渡人的铜契'},
    bonuses:{2:{coldRes:15,oil:10},3:{magic:17,regen:1}}},
  mourner:{name:'送钟者圣衣',pieces:{guard_04:'送钟者的门扉',torc_04:'送钟者的哀铃',coat_04:'送钟者的铁衣'},
    bonuses:{2:{armor:14,lightRes:12},3:{hp:32,crit:6}}},
});
export const UNIQUES=Object.freeze({
  lastbell:{name:'无人敲响的钟',base:'hammer_01',stats:{damage:5,fireRes:10}},
  dimstar:{name:'泥中眠星',base:'band_01',stats:{crit:4,oil:12}},
  crossings:{name:'渡雾者',base:'bow_02',stats:{speed:9,coldRes:15}},
  salt:{name:'盐岸的誓言',base:'guard_02',stats:{armor:8,poisonRes:17}},
  frostglass:{name:'结霜的灯罩',base:'hood_03',stats:{magic:13,coldRes:18}},
  stillnight:{name:'静夜长钉',base:'pole_03',stats:{damage:8,crit:5}},
  cinderwake:{name:'余烬点名册',base:'scepter_04',stats:{magic:19,regen:1.2}},
  shore:{name:'黑岸来客',base:'knife_04',stats:{crit:8,speed:11}},
  king:{name:'空王的铁襟',base:'coat_05',stats:{armor:24,hp:35}},
  bluefire:{name:'薄明拾骨人',base:'staff_05',stats:{magic:25,oil:22}},
});
export const AFFIXES=Object.freeze({
  keen:{side:'prefix',name:'锐磨',stat:'damage',low:1,high:3,slots:['main']},
  plated:{side:'prefix',name:'藏铁',stat:'armor',low:1,high:4},
  warm:{side:'prefix',name:'暖灰',stat:'fireRes',low:3,high:8},
  rime:{side:'prefix',name:'凝霜',stat:'coldRes',low:3,high:8},
  storm:{side:'prefix',name:'避雷',stat:'lightRes',low:3,high:8},
  bitter:{side:'prefix',name:'苦苇',stat:'poisonRes',low:3,high:8},
  etched:{side:'prefix',name:'铭火',stat:'magic',low:2,high:5},
  giant:{side:'suffix',name:'蛮力',stat:'melee',low:2,high:5},
  heart:{side:'suffix',name:'长生',stat:'hp',low:3,high:8},
  oil:{side:'suffix',name:'深盏',stat:'oil',low:3,high:7},
  quick:{side:'suffix',name:'疾风',stat:'speed',low:1,high:4},
  hawk:{side:'suffix',name:'隼眼',stat:'crit',low:1,high:3},
  wisp:{side:'suffix',name:'灯息',stat:'regen',low:.1,high:.4},
});
export const RECIPES=Object.freeze([
  {id:'smelt',name:'熔铸钟铁',description:'将三份钟铁屑熔成一枚钟铁锭。',needs:[{base:'scrap',count:3}],target:false},
  {id:'etch',name:'研磨镜砂',description:'一枚钟铁锭与一张辨物卷磨出两份镜砂。',needs:[{base:'ingot',count:1},{base:'scroll',count:1}],target:false},
  {id:'reforge',name:'镜砂重铸',description:'重新生成一件已鉴定魔法或稀有装备的词缀。',needs:[{base:'glass',count:2}],target:true},
  {id:'socket',name:'炉锥打孔',description:'为已鉴定且尚无孔的装备开出该底材允许的全部孔位。',needs:[{base:'ingot',count:1}],target:true},
  {id:'forge',name:'灰炉锻造',description:'用一件普通无镶嵌装备锻出附带生命与护甲的制作装备。',needs:[{base:'ingot',count:1},{base:'glass',count:1}],target:true},
  {id:'rune',name:'炼制棘纹',description:'三枚苇纹符与一份镜砂炼成一枚棘纹符。',needs:[{base:'reed',count:3},{base:'glass',count:1}],target:false},
  ...Object.entries(GEMS).filter(([,gem])=>gem.next).map(([id,gem])=>({
    id:'cut_'+id,name:'精切'+gem.name.slice(1),description:'以三颗'+gem.name+'打磨出一颗'+GEMS[gem.next].name+'。',
    needs:[{base:id,count:3}],target:false,product:gem.next,
  })),
]);
