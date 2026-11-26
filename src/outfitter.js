import {WEAPONS, SPELLS, VOCATIONS, POTION, POTION_LIMIT, LEVEL_XP, WICK_REWARD, vocationStats} from './progression.js';
import {STRIKES} from './strikes.js';
import {drawIcon} from './icons.js';
import {CHARMS,HUNT_CLUE,HUNT_CLUE_COST,UPGRADE_COST} from './charms.js';

const STOCK = {...WEAPONS, ...SPELLS, potion:POTION};
const GROUPS = {
  weapon: {name:'兵器', items:['axe','glaive','sword']},
  spell: {name:'法术', items:['frost','ward','flare','recall']},
  supply: {name:'补给', items:['potion']},
};
const percent = value => Math.round(value * 100) + '%';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function icon(name) {
  const canvas = el('canvas', 'out-icon');
  canvas.width = 32; canvas.height = 32;
  canvas.setAttribute('aria-hidden','true');
  drawIcon(canvas, name);
  return canvas;
}
function button(text, style, run, key) {
  const b=el('button',style,text);
  b.type='button'; b.dataset.focus=key; b.addEventListener('click',run);
  return b;
}
function facts(pairs, className='') {
  const dl = el('dl', 'out-facts '+className);
  for (const [name, value] of pairs) {
    const row = el('div');
    row.append(el('dt','',name),el('dd','',String(value)));
    dl.append(row);
  }
  return dl;
}
function itemFacts(id, item, state) {
  if(item.kind==='weapon') return [
    ['伤害倍率',percent(item.multiplier)],['首击出手',STRIKES[id][0].contact.toFixed(2)+' 秒'],
  ];
  if(item.kind==='spell') {
    const info=[['耗用灯油',item.cost],['冷却',item.cooldown+' 秒']];
    if(item.duration)info.push(['镜印时长',item.duration+' 秒']);
    else info.push(item.damage?['基础伤害',item.damage]:['护佑时长','4 秒']);
    return info;
  }
  return [['恢复生命','+50'],['药袋',state.potions+' / '+POTION_LIMIT]];
}

function charmEffect(id,rank) {
  const item=CHARMS[id];
  return item.effect(item.powers[rank-1]);
}

function charmOffers(state,claim) {
  const list=el('div','out-offers');
  list.setAttribute('role','group');list.setAttribute('aria-label','可领取的猎印');
  for (const [id,item] of Object.entries(CHARMS)) {
    if (Object.hasOwn(state.charms,id)) continue;
    const card=el('article','out-offer');
    const plate=el('div','out-still');plate.dataset.family=id;plate.append(icon(id));
    const copy=el('div','out-offer-text');
    copy.append(el('span','out-alloy',item.material+' · 一阶'),el('h3','',item.name),
      el('p','out-copy',charmEffect(id,1)));
    const take=button('领取','out-primary',()=>claim(id),'claim-'+id);
    take.setAttribute('aria-label','领取'+item.name);
    copy.append(take);card.append(plate,copy);list.append(card);
  }
  return list;
}

export function createCharmChoice(progress,{onChange=()=>{},onClose=()=>{}}={}) {
  const root=el('section','outfitter out-bounty');
  root.setAttribute('aria-label','领取猎印');
  function draw() {
    progress.refresh();
    const state=progress.state;
    root.replaceChildren();
    if (state.pendingClaim) {
      const first=Object.keys(state.charms).length===0;
      root.append(el('p','out-copy',first?'挑选一枚猎印。首枚将自动佩戴。':'挑选一枚尚未收藏的猎印。可在行囊中更换。'));
      root.append(charmOffers(state,id=>{
        if (!progress.claimCharm(id)) {draw();return}
        onChange({action:'claimCharm',id,state:progress.state});
        onClose();
      }));
    } else {
      root.append(el('p','out-copy','猎印已收入行囊。'));
    }
    const footer=el('footer','out-footer');
    if (state.pendingClaim) footer.append(el('span','out-local','暂缓领取后，可前往行囊挑选。'));
    footer.append(button(state.pendingClaim?'稍后领取':'返回游戏','out-close',onClose,'close'));
    root.append(footer);
  }
  draw();return root;
}

export function createOutfitter(progress, {kind='shop', onChange=()=>{}, onClose=()=>{}}={}) {
  const root = el('section','outfitter');
  root.dataset.kind=kind;
  const openingChoice = kind==='vocation' && !progress.state.vocationChosen;
  const frame = el('div');
  const notice = el('p','out-notice');
  notice.setAttribute('role','status'); notice.setAttribute('aria-live','polite');
  const footer = el('footer','out-footer');
  root.append(frame,notice,footer);
  let category = kind==='shop'?'spell':kind==='gear'&&progress.state.pendingClaim?'charms':'weapon';
  let selected = kind==='shop'?'frost':progress.state.weapon;
  let lastMessage='';
  function rerender(focusId) {
    progress.refresh();
    frame.replaceChildren(); footer.replaceChildren();
    if(kind==='vocation') renderVocations(); else renderStock();
    notice.textContent=lastMessage;
    if(!progress.persistent) footer.append(el('span','out-local','本次进度仅保留在此窗口'));
    if(!openingChoice||progress.state.vocationChosen) footer.append(button(kind==='gear'?'返回游戏':'返回营地','out-close',onClose,'close'));
    if(focusId) root.querySelector('[data-focus="'+focusId+'"]:not(:disabled)')?.focus({preventScroll:true});
  }
  function done(action,id,message) {
    lastMessage=message;onChange({action,id,state:progress.state});
    if(openingChoice && action==='vocation') {onClose();return;}
    rerender('act');if(!root.contains(document.activeElement))root.querySelector('[data-focus="pick-'+id+'"]')?.focus({preventScroll:true});
  }
  function summary(state) {
    const strip=el('div','out-summary');
    if(kind==='shop'){
      const wallet=el('div','out-wallet');wallet.append(icon('embers'),el('span','','余烬'),el('b','',String(state.embers)));strip.append(wallet);
      strip.append(el('span','out-statsline','药剂 '+state.potions+' / '+POTION_LIMIT));
    }else{
      strip.append(el('strong','out-who',VOCATIONS[state.vocation].name));
      const threshold=LEVEL_XP[state.level];
      strip.append(el('span','out-statsline','等级 '+state.level+(threshold?'　经验 '+state.xp+' / '+threshold:'　经验 '+state.xp)));
    }
    return strip;
  }
  function renderStock() {
    const state=progress.state;frame.append(summary(state));
    const tabs=el('div','out-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','物品分类');
    const available=cat=>GROUPS[cat].items.filter(id=>(kind==='shop'&&!STOCK[id].earned)||state.owned.includes(id));
    for(const cat of Object.keys(GROUPS)){
      if(!available(cat).length)continue;
      const tab=button(GROUPS[cat].name,'out-tab',()=>{
        category=cat;selected=available(cat).find(id=>kind==='gear'?state[cat]===id:false)||available(cat)[0];lastMessage='';rerender('tab-'+cat);
      },'tab-'+cat);
      tab.setAttribute('aria-pressed',String(cat===category));tabs.append(tab);
    }
    if(kind==='shop'){
      const tab=button('委托','out-tab',()=>{category='wick';lastMessage='';rerender('tab-wick')},'tab-wick');
      tab.setAttribute('aria-pressed',String(category==='wick'));tabs.append(tab);
    }
    const huntTab=button(kind==='shop'?'狩猎':'猎印','out-tab',()=>{category='charms';lastMessage='';rerender('tab-charms')},'tab-charms');
    huntTab.setAttribute('aria-pressed',String(category==='charms'));tabs.append(huntTab);
    frame.append(tabs);
    if(category==='wick'){renderCommission(state);return}
    if(category==='charms'){renderCharms(state);return}
    const products=available(category);
    if(!products.includes(selected))selected=products[0];
    const rack=el('div','out-rack'),list=el('div','out-list');
    list.setAttribute('role','group');list.setAttribute('aria-label',GROUPS[category].name+'列表');
    for(const id of products) {
      const item=STOCK[id];
      const b=button('','out-item',()=>{selected=id;lastMessage='';rerender('pick-'+id)},'pick-'+id);
      const equipped=state[item.kind]===id&&!(item.kind==='weapon'&&state.gear?.equipped.main);
      const cost=id==='potion'?item.price+' 余烬':equipped?'已装配':state.owned.includes(id)?'已拥有':item.price+' 余烬';
      const label=el('span','out-item-label');label.append(el('b','',item.name),el('small','',cost));
      b.setAttribute('aria-pressed',String(id===selected));b.append(icon(id),label);list.append(b);
    }
    rack.append(list);
    const detail=el('article','out-detail');
    const item=STOCK[selected];
    const display=el('div','out-still');display.dataset.family=item.kind;display.append(icon(selected));detail.append(display);
    const meta=el('div','out-detail-text');
    meta.append(el('h3','',item.name),el('p','out-copy',item.detail),facts(itemFacts(selected,item,state)));
    const owned=state.owned.includes(selected),equipped=state[item.kind]===selected&&!(item.kind==='weapon'&&state.gear?.equipped.main);
    let verb,label,disabled=false;
    if(equipped){label='已装配';disabled=true}
    else if(owned){verb='equip';label='装配'+item.name}
    else{verb='buy';const short=item.price-state.embers;
      if(selected==='potion'&&state.potions>=POTION_LIMIT){disabled=true;label='药袋已满'}
      else if(short>0){disabled=true;label='还需 '+short+' 余烬'}
      else label=(item.kind==='spell'?'研习':'购买')+' · '+item.price+' 余烬';
    }
    const act=button(label,'out-primary',()=>{
      const id=selected,result=progress[verb](id);
      if(!result.ok){lastMessage=result.reason;rerender('pick-'+id);return}
      const text=verb==='equip'?'已装配'+item.name: id==='potion'?'药剂已放入药袋':(item.kind==='spell'?'已习得':'已购得')+item.name+'，可立即装配';
      done(verb,id,text);
    },'act');
    act.disabled=disabled;act.setAttribute('aria-label',item.name+'，'+label);meta.append(act);detail.append(meta);
    rack.append(detail);frame.append(rack);
    if(kind==='gear'){
      const s=progress.stats();
      frame.append(facts([['生命上限',s.maxHp],['近战',percent(s.melee)],['法术',percent(s.magic)],['每秒回油',s.oilRegen]],'out-character-facts'));
    }
  }
  function huntAction(action,id,success,message,focusId) {
    lastMessage=success?message:'行囊记录已更新，请重新查看。';
    if (success) onChange({action,id,state:progress.state});
    rerender(focusId);
    if (!root.contains(document.activeElement)) root.querySelector('[data-focus="tab-charms"]')?.focus({preventScroll:true});
  }
  function renderCharms(state) {
    const owned=Object.keys(CHARMS).filter(id=>Object.hasOwn(state.charms,id));
    const rack=el('div','out-hunt-rack');
    const shop=kind==='shop';
    if (shop) {
      const clue=el('article','out-hunt-row');
      const picture=el('div','out-insignia');picture.append(icon('huntclue'));
      const copy=el('div','out-hunt-text');
      copy.append(el('h3','','猎桩路引'),el('p','out-copy',state.huntClue?HUNT_CLUE+' 地图上已标出断钟猎桩。':'商人能在地图上标出断钟猎桩。沿途留下的实物痕迹也能指路。'));
      const price=HUNT_CLUE_COST;
      const label=state.huntClue?'已记入地图':state.embers<price?'还需 '+(price-state.embers)+' 余烬':'购买路引 · '+price+' 余烬';
      const buy=button(label,'out-primary',()=>huntAction('buyHuntClue','huntclue',progress.buyHuntClue(),'已在地图标出断钟猎桩。','tab-charms'),'hunt-clue');
      buy.disabled=state.huntClue||state.embers<price;
      clue.append(picture,copy,buy);rack.append(clue);
    } else if (state.pendingClaim) {
      const reward=el('section','out-hunt-claim');
      reward.append(el('h3','','领取猎印'),el('p','out-copy',owned.length?'挑选一枚加入行囊。':'挑选一枚猎印。首枚将自动佩戴。'));
      reward.append(charmOffers(state,id=>huntAction('claimCharm',id,progress.claimCharm(id),'已领取'+CHARMS[id].name+'。','hunt-'+id)));
      rack.append(reward);
    }
    if (owned.length) {
      const heading=el('div','out-hunt-heading');
      heading.append(el('h3','',shop?'锻修猎印':'收藏的猎印'));
      heading.append(el('span','out-statsline',shop?'最高三阶':state.charm?'佩戴中 · '+CHARMS[state.charm].name:'佩戴槽空置'));
      rack.append(heading);
    } else if (shop||!state.pendingClaim) {
      rack.append(el('p','out-copy out-hunt-empty',shop?'猎印可在这里锻修。击败断钟猎手即可取得首枚。':'击败断钟猎手后，可从三枚猎印中挑选一枚佩戴。'));
    }
    for (const id of owned) {
      const item=CHARMS[id], rank=state.charms[id], active=state.charm===id;
      const row=el('article','out-hunt-row');
      const picture=el('div','out-insignia');picture.dataset.family=id;picture.append(icon(id));
      const copy=el('div','out-hunt-text');
      const tiers=['','一阶','二阶','三阶'];
      copy.append(el('span','out-alloy',tiers[rank]+(active?' · 已佩戴':'')),el('h3','',item.name),el('p','out-copy',charmEffect(id,rank)));
      const key='hunt-'+id;
      let act;
      if (shop) {
        const cost=UPGRADE_COST[rank];
        if (cost) copy.append(el('p','out-next',tiers[rank+1]+' · '+charmEffect(id,rank+1)));
        const label=!cost?'已达三阶':cost>state.embers?'还需 '+(cost-state.embers)+' 余烬':'锻修 · '+cost+' 余烬';
        act=button(label,'out-primary',()=>huntAction('upgradeCharm',id,progress.upgradeCharm(id),item.name+'已升至'+tiers[rank+1]+'。',key),key);
        act.disabled=!cost||cost>state.embers;
        act.setAttribute('aria-label',item.name+'，'+label);
      } else {
        act=button(active?'卸下':'佩戴','out-primary',()=>huntAction('equipCharm',active?null:id,progress.equipCharm(active?null:id),(active?'已卸下':'已佩戴')+item.name+'。',key),key);
        act.setAttribute('aria-label',(active?'卸下':'佩戴')+item.name);
      }
      row.append(picture,copy,act);rack.append(row);
    }
    frame.append(rack);
  }
  function renderCommission(state) {
    const letters={
      offered:'昨夜过荒原，马在西岔路惊了。我把一匣铜丝灯芯摔在断墙脚下。你若经过，替我捎回来。',
      searching:'从荒原的车辙向西走。找断墙脚下那只翻倒的木匣，灯芯还缠在铜轴上。',
      carrying:'就是这卷。把它给我，营地这些灯今夜就不用熄了。',
      delivered:'你的灯芯已经装进了营地的风灯。报酬已结清。'
    };
    const article=el('article','out-detail-text out-letter');
    article.append(el('h3','','失落的灯芯'),el('p','out-copy',letters[state.wick]));
    if(state.wick!=='delivered')article.append(facts([['报酬',WICK_REWARD.embers+' 余烬'],['经验','+'+WICK_REWARD.xp]]));
    if(state.wick==='offered'||state.wick==='carrying'){
      article.append(button(state.wick==='offered'?'接下委托':'交付铜丝灯芯','out-primary',()=>{
        if(progress.advanceWick(state.wick)){
          lastMessage=progress.state.wick==='delivered'?'已收到 '+WICK_REWARD.embers+' 余烬与 '+WICK_REWARD.xp+' 经验。':'已记下荒原西侧断墙的位置。';
          onChange({action:'wick',state:progress.state});
        }
        rerender('tab-wick');
      },'commission-act'));
    }
    frame.append(article);
  }
  function renderVocations() {
    const state=progress.state;const choices=el('div','out-roles');
    for(const [id,job] of Object.entries(VOCATIONS)){
      const card=el('article','out-role');card.dataset.job=id;
      const standard=el('div','out-standard');
      const portrait=el('img','out-portrait'),file='portrait-'+id+'.png';
      portrait.alt='';portrait.width=184;portrait.height=112;
      portrait.src=window.MOOR_ASSETS?.[file]||'assets/'+file;
      standard.append(portrait);card.append(standard);
      const copy=el('div','out-role-text'),s=vocationStats(id,state.level);
      copy.append(el('h3','',job.name),el('p','out-copy',job.detail));
      copy.append(facts([['生命上限',s.maxHp],['近战伤害',percent(s.melee)],['法术伤害',percent(s.magic)],['每秒回油',s.oilRegen]]));
      const current=state.vocationChosen&&state.vocation===id;
      const b=button(current?'当前职业':(openingChoice?'选择':'转任')+job.name,'out-primary',()=>{
        if(progress.setVocation(id))done('vocation',id,'已转任'+job.name);
        else{lastMessage='请在火塘营地转任';rerender('pick-'+id)}
      },'pick-'+id);
      b.disabled=current;copy.append(b);card.append(copy);choices.append(card);
    }
    frame.append(choices);
  }
  rerender();
  return root;
}

