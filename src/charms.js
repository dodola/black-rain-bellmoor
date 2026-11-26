export const HUNT_CLUE_COST = 4;
export const HUNT_CLUE = '在荒原旧道的车辙拐弯处向东，沿弃盾和拖刃痕走到挂着小钟的断桩。';
export const HUNTER_REWARD = Object.freeze({id:'hunt:hunter:first', embers:22, xp:20});
export const UPGRADE_COST = Object.freeze({1:14, 2:22});

export const CHARMS = Object.freeze({
  clapper: {
    name:'响舌印', powers:[2, 3, 4], material:'钟铜',
    effect:power=>'近战连段的收招命中时，额外削减 '+power+' 点架势。',
  },
  wickpin: {
    name:'灯芯针', powers:[5, 7, 9], material:'蓝钢',
    effect:power=>'长矛以矛尖命中时，回复 '+power+' 点灯油。每次突刺触发一次。',
  },
  spur: {
    name:'猎骑刺', powers:[.25, .35, .45], material:'乌铁',
    effect:power=>'翻滚后的第一次轻斩伤害提高 '+Math.round(power*100)+'%。',
  },
});

export function charmPower(state, id) {
  if (state.charm !== id || !Object.hasOwn(CHARMS,id)) return 0;
  return CHARMS[id].powers[state.charms?.[id]-1] ?? 0;
}
