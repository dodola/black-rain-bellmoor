import {GRIDS,SLOTS,QUALITY,BASES,RECIPES,RUNEWORDS,PERCENT} from './reliquary-data.js';
import {describeItem,compareItem,gearAction as previewGearAction,gambleOffers} from './reliquary.js';
import {ATTRIBUTES,TREES,TALENTS,BUILD_LEVEL_XP,talentRequirement,activeTalent} from './character-build.js';
import {VOCATIONS} from './progression.js';
import {art} from './expedition-art.js';

const tabs={gear:['行囊','bag'],character:['人物','head'],skills:['技能','book'],cube:['方盒','cube'],stash:['储藏','stash']};
const containers={bag:'背包',stash:'储藏箱',cube:'方盒'};
const attributeIcons={str:'hammer',dex:'bow',vit:'chest',eng:'flare'};
const talentIcons={edge:'sword',cleave:'axe',ironhide:'chest',vanguard:'feet',rush:'glaive',bulwark:'off',
  kindling:'embers',heal:'potion',reservoir:'flare',hearth:'ward',eruption:'clapper',sunwick:'wickpin',
  stride:'dodge',chain:'lightning',tempo:'bell',stormglass:'gem',frost:'frost',tempest:'recall'};
const treeIcon={steel:'sword',ember:'flare',storm:'lightning'};
const permutation=['head','neck','main','off','chest','hands','belt','ring1','feet','ring2'];
const nodePositions=[[2,1],[1,2],[3,2],[1,3],[2,4],[2,5]];

function el(tag,cls='',text) {
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!==undefined)n.textContent=String(text);
  return n;
}
function button(label,cls,fn,key) {
  const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);
  if(key)b.dataset.key=key;
  return b;
}
function titled(text,cls='') {return el('h3',cls,text);}
function actionText(r,fallback){return r?.message||r?.reason||fallback;}
function location(gear,id) {
  if(!id)return null;
  for(const key of Object.keys(containers))if(Object.hasOwn(gear[key],id))return key;
  if(Object.values(gear.equipped).includes(id))return 'equipped';
  return gear.pending.includes(id)?'pending':null;
}
function slotName(slot){return SLOTS[slot]??(slot==='ring'?'戒指':'材料');}
function pct(num){return Math.round((num??0)*100)+'%';}
function number(num){return Number((num??0).toFixed(2));}
function row(label,value,style='') {
  const r=el('div','exp-row '+style);r.append(el('dt','',label),el('dd','',value));return r;
}
function wrapGroup(name,cls) {
  const group=el('div',cls);group.setAttribute('role','group');group.setAttribute('aria-label',name);return group;
}
function selectedButton(b,active){b.setAttribute('aria-pressed',String(active));return b;}
function heading(name,count){
  const head=el('div','exp-heading');head.append(titled(name));if(count!==undefined)head.append(el('small','',count));return head;
}
function itemName(info){return info.name+(info.quantity>1?' ×'+info.quantity:'');}
function itemQuality(info){return QUALITY[info.quality]?.name??info.quality;}
function kindGear(info){return info.kind==='weapon'||info.kind==='armor';}

export function createExpeditionPanel(progress,{tab='gear',camp=false,onChange=()=>{},onClose=()=>{}}={}) {
  const root=el('section','expedition');root.setAttribute('aria-label','远征行装');
  const frame=el('div','exp-frame'),nav=wrapGroup('行装分页','exp-nav');
  const notice=el('div','exp-notice');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
  const footer=el('footer','exp-footer');
  root.append(nav,frame,footer);
  const alias={inventory:'gear',bag:'gear',equipment:'gear',attributes:'character',stats:'character',talents:'skills',skill:'skills',chest:'stash',market:'stash'};
  let active=tabs[tab]?tab:(alias[tab]??'gear');
  let pick=null,mobileSource=active==='stash'?'stash':'bag',tree='steel',talent='edge';
  let plan=null,recipe=RECIPES[0].id,target=null,confirmed=null,runeChoice=null,ringSlot=null,menu=null;
  let campView=tab==='market'?'market':'stash',offerId='weapon',lastGamble=null;
  let message='',failed=false,initial=true;
  const gear=()=>progress.state.gear;
  const context=()=>({...progress.gearContext(),embers:progress.state.embers,camp});
  const info=id=>describeItem(gear().items[id],gear());
  function focusKey(key,fallback) {
    const candidates=Array.from(root.querySelectorAll('button:not(:disabled),select:not(:disabled),[tabindex="0"]')).filter(n=>n.getClientRects().length);
    const found=candidates.find(x=>x.dataset.key===key)??candidates.find(x=>x.dataset.key===fallback);
    found?.focus({preventScroll:true});
  }
  function clearMode(){confirmed=null;plan=null;runeChoice=null;ringSlot=null;menu=null;}
  function navigate(next){
    if(next==='stash'&&!camp)return;
    active=next;mobileSource=next==='stash'?'stash':next==='cube'?'cube':'bag';
    pick=null;campView='stash';clearMode();message='';render('tab-'+next);
  }
  function inspect(id,key){
    if(plan)return;
    pick=id;clearMode();message='';
    if(active==='cube'&&location(gear(),id)==='cube'&&kindGear(info(id)))target=id;
    render(key);
  }
  function changed(action,id,result,fallback) {
    failed=result===false||result?.ok===false;
    message=actionText(result,failed?'无法完成这项操作。':fallback);
    if(!failed)onChange({action,id,state:progress.state,result});
  }
  function apply(command,fallback){
    const result=progress.gearAction(command);
    changed(command.type,command.id??command.recipe,result,fallback);
    if(!failed){
      clearMode();
      if(command.type==='craft')target=null;
      if(!gear().items[pick])pick=null;
    }
    render(failed&&plan&&Number.isInteger(command.x)?'cell-'+command.x+'-'+command.y:pick?'item-'+pick:'tab-'+active);
  }
  function setPick(g){
    if(pick&&g.items[pick]&&(camp||location(g,pick)!=='stash'))return;
    const source=active==='stash'?'stash':active==='cube'?'cube':'bag';
    pick=Object.keys(g[source])[0]??Object.keys(g.bag)[0]??Object.values(g.equipped).find(Boolean)??g.pending[0]??null;
  }
  function render(key){
    progress.refresh?.();
    if(active==='stash'&&!camp)active='gear';
    const panel=root.closest('.panel'), scroll=panel?.scrollTop??0;
    root.dataset.tab=active;root.dataset.mobileSource=mobileSource;
    frame.replaceChildren();nav.replaceChildren();footer.replaceChildren();
    for(const [id,[name,iconKey]] of Object.entries(tabs)){
      const tabButton=button('','exp-nav-btn',()=>navigate(id),'tab-'+id);
      selectedButton(tabButton,id===active);tabButton.append(art(iconKey),el('span','',name));
      if(id==='stash'&&!camp){tabButton.disabled=true;tabButton.title='回到营地可使用储藏箱';tabButton.setAttribute('aria-label','储藏，营地内可用');}
      nav.append(tabButton);
    }
    if(active==='character')characterPage();
    else if(active==='skills')skillsPage();
    else {
      if(active==='stash'){
        const switches=wrapGroup('营地设施','exp-camp-tabs');
        for(const [id,label] of [['stash','储藏箱'],['market','黑市赌装']]){
          const b=button(label,'exp-subtle',()=>{campView=id;clearMode();message='';render('facility-'+id);},'facility-'+id);
          switches.append(selectedButton(b,campView===id));
        }
        switches.append(el('span','exp-balance','余烬 '+progress.state.embers));
        frame.append(switches);
      }
      if(active==='stash'&&campView==='market')marketPage();else {setPick(gear());inventoryPage();}
    }
    notice.textContent=message;notice.dataset.error=String(failed);
    const close=button('返回游戏','exp-subtle exp-close',onClose,'close');
    footer.append(notice,close);
    if(!initial&&key)focusKey(key,'tab-'+active);
    if(panel)panel.scrollTop=scroll;
    initial=false;
  }
  function paperDoll(){
    const g=gear(),section=el('section','exp-bin exp-worn');
    section.dataset.source='equipped';section.append(heading('穿戴',Object.values(g.equipped).filter(Boolean).length+' / 10'));
    const display=wrapGroup('已穿戴装备','exp-figure');
    display.append(art('figure','exp-silhouette',progress.state.vocation));
    for(const [n,slot] of permutation.entries()){
      const id=g.equipped[slot],item=id?info(id):null;
      const b=button('','exp-slot',()=>inspect(id,'item-'+id),id?'item-'+id:'slot-'+slot);
      b.dataset.empty=String(!id);b.style.gridColumn=n%2?'3':'1';b.style.gridRow=String(Math.floor(n/2)+1);
      b.title=item?SLOTS[slot]+' · '+item.name:SLOTS[slot]+'空置';b.setAttribute('aria-label',b.title);
      if(item){b.style.setProperty('--rarity',item.color);selectedButton(b,pick===id);}else {b.disabled=true;}
      b.append(art(item?.icon??slot,'',item?g.items[id].base:''),el('span','',SLOTS[slot]));display.append(b);
    }
    section.append(display);return section;
  }
  function grid(name) {
    const g=gear(),[cols,rows]=GRIDS[name],mapping=g[name],area=el('section','exp-bin exp-bin-'+name);area.dataset.source=name;
    const items=Object.entries(mapping);let occupied=0;
    for(const [id] of items){const [x,y]=info(id).size;occupied+=x*y;}
    area.append(heading(containers[name],occupied+' / '+cols*rows+' 格'));
    const board=wrapGroup(containers[name]+'物品','exp-grid');board.style.setProperty('--cols',cols);board.style.setProperty('--rows',rows);
    board.dataset.grid=name;
    for(const [id,[x,y]] of items){
      const item=info(id),[w,h]=item.size;
      const b=button('','exp-grid-item',()=>inspect(id,'item-'+id),'item-'+id);
      b.style.gridArea=(y+1)+' / '+(x+1)+' / span '+h+' / span '+w;
      b.style.setProperty('--rarity',item.color);b.style.setProperty('--span',Math.min(w,h));
      selectedButton(b,pick===id);b.title=itemName(item)+' · '+itemQuality(item)+' · '+w+'×'+h;
      b.setAttribute('aria-label',b.title);b.append(art(item.icon,'',g.items[id].base));
      if(item.quantity>1)b.append(el('small','exp-quantity',item.quantity));
      else if(!item.identified)b.append(el('small','exp-unknown','?'));
      board.append(b);
    }
    area.append(board);
    if(!items.length&&name!=='bag')area.append(el('p','exp-note','选中背包物品后，点「移至'+containers[name]+'」。'));
    if(plan===name){
      const moveBoard=wrapGroup('选择'+containers[name]+'落点，方向键移格','exp-placement');board.append(moveBoard);
      moveBoard.style.gridTemplateColumns='repeat('+cols+',1fr)';
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
        const cell=button('','exp-cell',()=>apply({type:'move',id:pick,to:name,x,y},'已调整物品位置。'),'cell-'+x+'-'+y);
        cell.tabIndex=x+y===0?0:-1;cell.setAttribute('aria-label','第 '+(y+1)+' 行，第 '+(x+1)+' 列');
        cell.onkeydown=e=>{
          const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
          if(!d)return;e.preventDefault();
          const idx=Math.max(0,Math.min(rows-1,y+d[1]))*cols+Math.max(0,Math.min(cols-1,x+d[0]));
          cell.tabIndex=-1;moveBoard.children[idx].tabIndex=0;moveBoard.children[idx].focus();
        };
        moveBoard.append(cell);
      }
      const cancel=button('取消摆放','exp-subtle',()=>{plan=null;render('reposition');},'cancel-position');
      area.append(el('p','exp-note','点格子确定物品左上角。'),cancel);
    }
    return area;
  }
  function inventoryPage(){
    const g=gear(),desktopSide=active==='gear'?'equipped':active;
    const parts=wrapGroup('查看容器','exp-source-tabs');
    for(const src of ['bag',desktopSide]){
      const b=button(src==='equipped'?'穿戴':containers[src],'exp-subtle',()=>{
        mobileSource=src;clearMode();message='';
        if(location(g,pick)!==src){
          const first=src==='equipped'?Object.values(g.equipped).find(Boolean):Object.keys(g[src])[0];
          if(first)pick=first;
        }
        render('source-'+src);
      },'source-'+src);selectedButton(b,src===mobileSource);parts.append(b);
    }
    frame.append(parts);
    const bench=el('div','exp-bench');
    if(active==='gear')bench.append(paperDoll());
    else bench.append(grid(active));
    const pack=el('div','exp-pack');pack.dataset.source='bag';pack.append(grid('bag'));
    if(g.pending.length){
      const claims=el('section','exp-pending');claims.append(heading('待领取',g.pending.length+' 件'));
      for(const id of g.pending){
        const item=info(id),b=button(itemName(item),'exp-pending-item',()=>inspect(id,'item-'+id),'item-'+id);
        selectedButton(b,pick===id);b.style.setProperty('--rarity',item.color);claims.append(b);
      }
      pack.append(claims);
    }
    if(active==='gear') {
      const legend=el('div','exp-quality');legend.setAttribute('aria-label','装备品质');
      for(const q of Object.values(QUALITY)){const i=el('span','',q.name);i.style.setProperty('--rarity',q.color);legend.append(i);}
      pack.append(legend);
      if(camp)pack.append(button('营地黑市','exp-subtle exp-market-link',()=>{
        active='stash';campView='market';clearMode();message='';render('facility-market');
      },'open-market'));
    }
    bench.append(pack,itemCard());frame.append(bench);
    if(active==='cube')recipesPage();
  }
  function operation(actions,label,command,fallback,cls='exp-subtle'){
    const b=button(label,cls,()=>apply(command,fallback),'op-'+command.type+(command.to??command.slot??''));
    actions.append(b);return b;
  }
  function picker(label,key,choices,current,choose){
    const group=wrapGroup(label,'exp-picker');
    const toggle=button(choices.find(([id])=>id===current)?.[1]??'先将装备放入方盒','exp-subtle exp-picker-toggle',()=>{
      menu=menu===key?null:key;render(key);
    },key);
    toggle.disabled=!choices.length;toggle.setAttribute('aria-expanded',String(menu===key));
    group.append(el('b','',label),toggle);
    if(menu===key&&choices.length){
      const options=wrapGroup(label+'选项','exp-picker-options');
      for(const [id,name] of choices)options.append(selectedButton(button(name,'exp-subtle',()=>{
        menu=null;choose(id);
      },key+'-choice-'+id),id===current));
      group.append(options);
      group.addEventListener('keydown',event=>{
        if(event.key==='Escape'){
          event.preventDefault();event.stopPropagation();menu=null;render(key);return;
        }
        const direction=event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0;
        if(!direction)return;
        event.preventDefault();
        const all=[...options.querySelectorAll('button')],index=all.indexOf(document.activeElement);
        all[index<0?(direction>0?0:all.length-1):(index+direction+all.length)%all.length].focus();
      });
    }
    return group;
  }
  function itemCard(){
    const card=el('article','exp-inspect');
    if(!pick){
      card.append(art(active==='cube'?'cube':active==='stash'?'stash':'bag','exp-empty-art'),titled('尚未收纳物品'),
        el('p','exp-note',camp&&!progress.state.journey?.campGift?'打开火塘旁的行旅赠箱，领取猎弓、符文与辨物卷。':'从敌人或远征宝箱取得装备后，可在这里查看与穿戴。'));return card;
    }
    const g=gear(),item=info(pick),where=location(g,pick),isGear=kindGear(item);
    card.style.setProperty('--rarity',item.color);
    const head=el('div','exp-item-head'),copy=el('div','exp-item-title');
    head.append(art(item.icon,'exp-detail-art',g.items[pick].base));
    copy.append(el('div','exp-kicker',itemQuality(item)+' · '+(isGear?slotName(item.slot):item.kind==='rune'?'符文':item.kind==='gem'?'宝石':'材料')),
      titled(itemName(item)));head.append(copy);card.append(head);
    const req=item.requirements??{};
    if(isGear){
      const whereLabel=where==='equipped'?'已穿戴':where==='pending'?'待领取':containers[where];
      card.append(el('div','exp-baseline',[whereLabel,item.baseName!==item.name?item.baseName:null,item.size.join('×')+' 格'].filter(Boolean).join(' · ')));
      if(Number.isFinite(item.maxDurability)&&item.maxDurability>0){
        const wear=el('div','exp-wear'),bar=el('meter');bar.min=0;bar.max=item.maxDurability;bar.value=item.durability;
        bar.setAttribute('aria-label','装备耐久');wear.dataset.broken=String(item.broken);
        wear.append(el('span','',item.broken?'已损坏 · 耐久':'耐久'),bar,el('b','',item.durability+' / '+item.maxDurability));card.append(wear);
      }
    }
    if(item.lines?.length){
      const list=el('ul','exp-lines');
      for(const line of item.lines)if(!line.startsWith('镶孔 '))list.append(el('li','',line));
      if(list.childNodes.length)card.append(list);
    }
    if(item.identified&&item.sockets>0){
      const sockets=el('div','exp-sockets');sockets.setAttribute('aria-label','镶孔');sockets.append(el('b','','镶孔'));
      for(let i=0;i<item.sockets;i++){
        const filled=item.inserted?.[i];sockets.append(el('span',filled?'filled':'',filled?BASES[filled]?.name??String(filled):'空孔'));
      }
      card.append(sockets);
    }
    const ctx=context(),canWear=isGear&&where!=='equipped'&&where!=='pending'&&item.identified;
    if(isGear&&[req.level,req.str,req.dex].some(Boolean)){
      const reqBox=el('div','exp-req');
      for(const [k,n] of [['level','等级'],['str','力量'],['dex','敏捷']])if(req[k]){
        const fact=el('span',ctx[k]<req[k]?'exp-short':'',n+' '+req[k]);reqBox.append(fact);
      }
      card.append(reqBox);
    }
    let comparison=null;
    if(canWear) {
      if(item.slot==='ring'){
        const rings=wrapGroup('比较戒指位置','exp-ring');
        for(const id of ['ring1','ring2']){
          const b=button(SLOTS[id],'exp-subtle',()=>{ringSlot=id;render('ring-'+id);},'ring-'+id);
          selectedButton(b,(ringSlot??(!g.equipped.ring1?'ring1':!g.equipped.ring2?'ring2':'ring1'))===id);rings.append(b);
        }
        card.append(rings);
      }
      comparison=compareItem(g,pick,ctx,ringSlot??undefined);
      const section=el('div','exp-compare');
      section.append(el('b','',comparison.otherId?'对比 '+info(comparison.otherId).name:'对比空置'+slotName(comparison.slot??item.slot)));
      if(comparison.deltas?.length){
        for(const d of comparison.deltas){
          const term=el('span',d.value>0?'exp-up':'exp-short',d.name+' '+(d.value>0?'+':'')+number(d.value)+(PERCENT.has(d.key)?'%':''));section.append(term);
        }
      }
      if(!comparison.ok&&comparison.message)section.append(el('span','exp-short',comparison.message));
      card.append(section);
    }
    const actions=el('div','exp-actions');
    if(where==='pending')operation(actions,'领取到背包',{type:'collect',id:pick},'已领取。','exp-primary');
    else {
      if(canWear){
        const b=operation(actions,'穿戴',{type:'equip',id:pick,slot:ringSlot??undefined},'已穿戴。','exp-primary');
        b.disabled=!comparison.ok;b.title=comparison.message??'';
      }
      if(where==='equipped')operation(actions,'卸至背包',{type:'unequip',id:pick},'已卸下。','exp-primary');
      if(isGear&&!item.identified){
        const enough=camp||Object.keys(g.bag).some(id=>g.items[id].base==='scroll');
        const b=operation(actions,camp?'免费鉴定':enough?'鉴定 · 辨物卷 ×1':'背包缺少辨物卷',{type:'identify',id:pick},'鉴定完成。','exp-primary');
        b.disabled=!enough;
      }
      if(where!=='equipped'){
        for(const to of ['bag','cube',...(camp?['stash']:[])])if(to!==where)operation(actions,'移至'+containers[to],{type:'move',id:pick,to},'已放入'+containers[to]+'。');
        if(containers[where]&&(where==='bag'||where===active))actions.append(button('调整格位','exp-subtle',()=>{
          plan=where;mobileSource=where;message='';render('cell-0-0');
        },'reposition'));
      }
      if(item.canSocket&&item.identified&&(item.inserted?.length??0)<item.sockets){
        const runes=Object.keys(g.items).filter(id=>['rune','gem'].includes(info(id).kind)&&['bag','cube',...(camp?['stash']:[])].includes(location(g,id)));
        if(runes.length){
          runeChoice=runes.includes(runeChoice)?runeChoice:runes[0];
          actions.append(picker('镶嵌材料','rune',runes.map(id=>[id,itemName(info(id))]),runeChoice,id=>{
            runeChoice=id;confirmed=null;render('rune');
          }));
          const mat=info(runeChoice);
          confirmAction(actions,mat.kind==='gem'?'镶嵌宝石':'镶嵌符文',mat.name+'将固定在这个孔位。',{type:'socket',id:pick,runeId:runeChoice});
        }
      }
      if(camp){
        if(item.repairCost!=null){
          const b=operation(actions,'修理 · '+item.repairCost+' 余烬',{type:'repair',id:pick},'装备已修复。');
          if(progress.state.embers<item.repairCost){b.disabled=true;b.textContent='修理尚缺 '+(item.repairCost-progress.state.embers)+' 余烬';}
        }
        if(isGear&&where!=='equipped')confirmAction(actions,'拆解','将拆成钟铁屑，装备与镶嵌物都会消耗。',{type:'salvage',id:pick});
        if(where!=='equipped'&&Number.isFinite(item.sellPrice)){
          confirmAction(actions,'出售 · '+item.sellPrice+' 余烬','卖出'+itemName(item)+'，无法买回。',{type:'sell',id:pick});
        }
      }
    }
    card.append(actions);return card;
  }
  function marketPage(){
    const offers=gambleOffers(context()), section=el('section','exp-market');
    const head=heading('黑市赌装');section.append(head,el('p','exp-note','挑选货类，付清余烬后揭示物品。'));
    const shelf=wrapGroup('黑市货类','exp-offers');
    for(const offer of offers){
      const b=button('','exp-offer',()=>{offerId=offer.id;message='';render('offer-'+offer.id);},'offer-'+offer.id);
      b.append(art({weapon:'sword',armor:'chest',jewelry:'ring'}[offer.id]),el('strong','',offer.name),el('small','',offer.price+' 余烬'));
      selectedButton(b,offer.id===offerId);shelf.append(b);
    }
    section.append(shelf);
    const offer=offers.find(o=>o.id===offerId)??offers[0],order=el('div','exp-market-order'),copy=el('div');
    copy.append(titled(offer.name),el('p','exp-note',offer.description));
    const affordable=progress.state.embers>=offer.price;
    const buy=button(affordable?'赌选 · '+offer.price+' 余烬':'尚缺 '+(offer.price-progress.state.embers)+' 余烬','exp-primary',()=>{
      const result=progress.gearAction({type:'gamble',offer:offer.id});
      changed('gamble',result.itemId,result,'已收到黑市装备。');
      if(result.ok)lastGamble=result.itemId;
      render('gamble');
    },'gamble');buy.disabled=!affordable;
    order.append(copy,buy);section.append(order);
    if(lastGamble&&gear().items[lastGamble]){
      const recent=info(lastGamble),result=el('div','exp-market-result');
      result.style.setProperty('--rarity',recent.color);
      const show=button('查看物品','exp-subtle',()=>{
        active='gear';mobileSource='bag';pick=lastGamble;clearMode();message='';render('item-'+pick);
      },'last-gamble');
      result.append(art(recent.icon,'',gear().items[lastGamble].base),el('strong','',recent.name),show);section.append(result);
    }
    frame.append(section);
  }
  function confirmAction(parent,label,note,command){
    const key=command.type+':'+command.id;
    if(confirmed!==key){
      parent.append(button(label,'exp-subtle',()=>{confirmed=key;render('cancel-risk');},key));return;
    }
    const block=el('div','exp-confirm');block.append(el('p','exp-note',note),
      button('取消','exp-subtle',()=>{confirmed=null;render(key);},'cancel-risk'),
      button('确认'+label,'exp-warn',()=>apply(command,'已'+label+'。'),'confirm-'+command.type));parent.append(block);
  }
  function recipesPage(){
    const g=gear(),section=el('section','exp-workshop');
    section.append(heading('方盒配方'));
    const recipeTabs=wrapGroup('选择配方','exp-recipes');
    for(const r of RECIPES){
      const b=button(r.name,'exp-subtle',()=>{recipe=r.id;confirmed=null;render('recipe-'+r.id);},'recipe-'+r.id);
      selectedButton(b,r.id===recipe);recipeTabs.append(b);
    }
    section.append(recipeTabs);
    const r=RECIPES.find(v=>v.id===recipe), ids=Object.keys(g.cube),detail=el('div','exp-recipe-info');
    detail.append(el('p','exp-note',r.description));
    const needs=el('div','exp-ingredients');
    let ready=true;
    for(const need of r.needs){
      const total=ids.filter(id=>g.items[id].base===need.base).reduce((sum,id)=>sum+(info(id).quantity??1),0);
      if(total<need.count)ready=false;
      needs.append(el('span',total<need.count?'exp-short':'exp-up',BASES[need.base].name+' '+total+' / '+need.count));
    }
    detail.append(needs);
    if(r.target){
      const available=ids.filter(id=>kindGear(info(id)));
      if(!available.includes(target))target=available[0]??null;
      if(!target)ready=false;
      detail.append(picker('目标装备','recipe-target',available.map(id=>[id,info(id).name]),target,id=>{
        target=id;confirmed=null;render('recipe-target');
      }));
    }
    const command={type:'craft',recipe:r.id,targetId:r.target?target:undefined};
    const preview=ready?previewGearAction(g,command,context()):null;
    if(preview&&!preview.ok){ready=false;detail.append(el('span','exp-short',preview.message));}
    if(r.target&&ready)confirmAction(detail,'转化装备','将消耗所列材料并改变目标装备。',{...command,id:target});
    else{
      const b=operation(detail,'转化',{...command},'方盒转化完成。','exp-primary');b.disabled=!ready;
    }
    section.append(detail);
    const words=el('details','exp-words');words.append(el('summary','','符文之语'));
    for(const w of Object.values(RUNEWORDS))words.append(el('p','exp-note',w.name+'　'+w.detail));
    section.append(words);frame.append(section);
  }
  function characterPage(){
    const s=progress.state,b=s.build,stats=progress.stats(),ctx=context(),job=VOCATIONS[s.vocation];
    const frameBody=el('div','exp-character'),portrait=el('section','exp-portrait');
    const img=el('img');const file='portrait-'+s.vocation+'.png';
    img.src=globalThis.MOOR_ASSETS?.[file]??'assets/'+file;img.alt='';img.width=184;img.height=112;
    const portraitText=el('div');portraitText.append(titled(job.name),el('small','','等级 '+s.level));
    portrait.append(img,portraitText);
    const sheet=el('section','exp-sheet');sheet.append(heading('战斗数值'));
    const values=el('dl','exp-stats');
    const facts=[['生命上限',stats.maxHp],['灯油上限',stats.maxOil??100],['近战伤害',pct(stats.melee)],
      ['法术伤害',pct(stats.magic)],['每秒回油',number(stats.oilRegen)],['护甲',stats.armor??0]];
    for(const [key,value] of facts)values.append(row(key,value));
    sheet.append(values);
    const defenses=el('details','exp-defenses');defenses.append(el('summary','','攻击与抗性'));
    const secondary=el('dl','exp-stats');
    if(stats.maxDamage>0)secondary.append(row('武器伤害',stats.minDamage+'–'+stats.maxDamage));
    for(const [id,name] of [['crit','暴击率'],['speed','攻速加成'],['fireRes','火焰抗性'],['coldRes','冰寒抗性'],['lightRes','雷电抗性'],['poisonRes','毒素抗性']]){
      secondary.append(row(name,number(stats[id])+'%'));
    }
    defenses.append(secondary);sheet.append(defenses);
    const end=BUILD_LEVEL_XP[s.level],start=BUILD_LEVEL_XP[s.level-1]??0;
    const xp=el('div','exp-xp'),bar=el('progress');bar.max=end?end-start:1;bar.value=end?s.xp-start:1;bar.setAttribute('aria-label','等级经验');
    xp.append(el('span','','经验 '+s.xp+(end?' / '+end:' · 已满级')),bar);sheet.append(xp);
    const attrs=el('section','exp-attrs');attrs.append(heading('属性',b.attributePoints+' 点可分配'));
    for(const [id,a] of Object.entries(ATTRIBUTES)){
      const block=el('article','exp-attr'),txt=el('div'),name=titled(a.name);
      txt.append(name,el('p','exp-note',a.detail));
      const add=button('＋','exp-add',()=>{
        const result=progress.allocateStat(id);changed('allocateStat',id,result,a.name+' +1');render('attribute-'+id);
      },'attribute-'+id);
      add.disabled=b.attributePoints<1;add.setAttribute('aria-label','为'+a.name+'分配一点');
      block.append(art(attributeIcons[id]),txt,el('b','exp-value',ctx[id]??b.attributes[id]),add);attrs.append(block);
    }
    const bio=el('div','exp-bio');bio.append(portrait,sheet);frameBody.append(bio,attrs);frame.append(frameBody);
  }
  function skillsPage(){
    const s=progress.state,b=s.build,nodes=Object.values(TALENTS).filter(v=>v.tree===tree),selected=TALENTS[talent];
    const header=el('div','exp-skill-top'),branches=wrapGroup('选择技能系','exp-branches');
    for(const [id,t] of Object.entries(TREES)){
      const branch=button('','exp-branch',()=>{tree=id;talent=Object.values(TALENTS).find(v=>v.tree===id).id;message='';render('tree-'+id);},'tree-'+id);
      selectedButton(branch,id===tree);branch.append(art(treeIcon[id]),el('span','',t.name));branches.append(branch);
    }
    header.append(branches,el('b','exp-points',b.skillPoints+' 点可研习'));frame.append(header);
    const atlas=el('div','exp-skill-page'),constellation=wrapGroup(TREES[tree].name+'技能树','exp-tree');
    constellation.dataset.tree=tree;
    for(const [i,node] of nodes.entries()){
      const rank=b.talents[node.id]??0, req=talentRequirement(b,node.id,s.level);
      const n=button('','exp-node',()=>{talent=node.id;message='';render('node-'+node.id);},'node-'+node.id);
      n.style.gridArea=nodePositions[i][1]+' / '+nodePositions[i][0];n.dataset.locked=String(!rank&&!req.canLearn);n.dataset.talent=node.id;
      n.dataset.learned=String(rank>0);selectedButton(n,talent===node.id);n.title=node.name+' · '+rank+' / '+node.maxRank;
      n.setAttribute('aria-label',n.title);const seal=el('span','exp-seal');seal.append(art(talentIcons[node.id]));
      n.append(seal,el('span','exp-node-name',node.name),el('small','',rank+' / '+node.maxRank));constellation.append(n);
    }
    const detail=el('article','exp-talent'),rank=b.talents[talent]??0,req=talentRequirement(b,talent,s.level);
    detail.append(art(talentIcons[talent],'exp-talent-art'),el('div','exp-kicker',TREES[tree].name+' · '+(selected.kind==='active'?'主动技能':'被动技能')),titled(selected.name),el('p','exp-note',selected.detail));
    const facts=el('dl','exp-stats');
    facts.append(row('当前阶数',rank+' / '+selected.maxRank),row('研习等级',req.level));
    if(selected.requires.length)facts.append(row('前置技能',selected.requires.map(k=>TALENTS[k].name).join('、')));
    if(b.active===talent){
      const equipped=activeTalent(b,s.level);
      facts.append(row('灯油消耗',equipped.cost),row('冷却',number(equipped.cooldown)+' 秒'));
    }
    detail.append(facts);
    const learn=button(rank?'研习下一阶':'研习技能','exp-primary',()=>{
      const result=progress.learnSkill(talent);changed('learnSkill',talent,result,'已研习'+selected.name+'。');render('learn');
    },'learn');
    learn.disabled=!req.canLearn;detail.append(learn);
    if(req.reason)detail.append(el('p','exp-note',req.reason));
    if(selected.kind==='active'&&rank){
      const equipped=b.active===talent;
      detail.append(button(equipped?'卸下技能':'装配技能','exp-subtle',()=>{
        const id=equipped?null:talent,result=progress.equipTalent(id);
        changed('equipTalent',id,result,equipped?'已卸下技能。':'已装配'+selected.name+'。');render('equip-skill');
      },'equip-skill'));
    }
    atlas.append(constellation,detail);frame.append(atlas);
  }
  render();return root;
}
