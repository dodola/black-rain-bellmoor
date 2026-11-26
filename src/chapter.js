export const AREAS={
 camp:{name:'火塘营地',start:{x:0,z:4.5},markers:[
  {id:'merchant',name:'灯油商',action:'查看货品',type:'shop',x:-3,z:2,height:1.45},
  {id:'fire',name:'营地火塘',action:'在火塘整备',type:'camp',x:0,z:-.7,height:.8},
  {id:'roads',name:'旅行路标',action:'选择目的地',type:'travel',x:4,z:-3,height:1.6},
  {id:'camp-stash',name:'行旅赠箱与储藏箱',action:'打开营地装备箱',type:'treasure',x:2.7,z:3.8,height:.75}]},
 moor:{name:'丧钟荒原',start:{x:0,z:6.5},markers:[
  {id:'bell',name:'荒原旧钟',action:'敲响旧钟',type:'altar',x:4,z:-4,height:2.4},
  {id:'hunt',name:'断钟猎桩',action:'摇响猎桩的小钟',type:'hunt',x:10,z:-4,height:1.65},
  {id:'wick',name:'倾倒的灯匣',action:'拾取铜丝灯芯',type:'cache',x:-8.2,z:.15,height:.65},
  {id:'home',name:'返营旧道',action:'返回营地',type:'travel',x:-3.6,z:8.1,height:1}]},
 chapel:{name:'断钟礼拜堂',start:{x:0,z:7},markers:[
  {id:'altar',name:'沉默祭坛',action:'触碰祭坛',type:'altar',x:1,z:-5,height:1.35},
  {id:'home',name:'回程石阶',action:'返回营地',type:'travel',x:-4,z:6,height:1.3}]},
 court:{name:'雨镜庭院',start:{x:0,z:8},markers:[
  {id:'mirror',name:'裂开的祭镜',action:'擦去镜上的水珠',type:'altar',x:0,z:-3,height:1.22},
  {id:'home',name:'旧廊出口',action:'返回营地',type:'travel',x:-4,z:8,height:1.1}]}
};
export const ENEMIES={
 hollow:{name:'钟仆',hp:40,speed:2.15,wind:.52,reach:1.92,damage:9,coins:7,xp:8},
 hunter:{name:'断钟猎手',hp:220,speed:2.35,wind:.72,reach:2.7,damage:17,boss:true},
 warden:{name:'失声的守钟人',hp:215,speed:2.05,wind:.94,reach:4.45,damage:23,coins:34,xp:32,boss:true},
 guard:{name:'锈甲卫',hp:68,speed:2.05,wind:.70,reach:2.12,damage:13,coins:10,xp:12},
 cantor:{name:'执烛侍僧',hp:48,speed:1.85,wind:.67,reach:8.2,damage:12,coins:13,xp:15},
 prior:{name:'无面唱诗者',hp:295,speed:2,wind:.79,reach:8.9,damage:17,coins:56,xp:53,boss:true},
 effigy:{name:'执镜石像',hp:326,speed:1.8,wind:.85,reach:13,damage:24,coins:46,xp:62,boss:true}
};
export const ENCOUNTERS={
 moor:{startTitle:'钟声惊醒了荒原',countLabel:'驱散钟仆',startMessage:'三名钟仆循着钟声走来',minions:[['hollow',-2,-7.8],['hollow',5.9,-7.9],['hollow',8.5,-1.4]],boss:['warden',-2.2,-10],bossTitle:'最后一响'},
 chapel:{startTitle:'熄灭唱诗席',countLabel:'击败守坛者',startMessage:'烛火同时亮起，锈甲卫举起了盾',minions:[['guard',-3.2,-3.5],['cantor',4.1,-7.5],['guard',3.7,-2.5],['cantor',-4.1,-7.3]],boss:['prior',0,-7.8],bossTitle:'无声弥撒'},
 court:{startTitle:'涉过镜池',countLabel:'驱散守镜人',startMessage:'镜池泛起涟漪，守镜人从回廊走出',minions:[['guard',-5,-4],['cantor',4,-5],['hollow',1,-6]],boss:['effigy',0,-8],bossTitle:'水中的先兆'}
};
