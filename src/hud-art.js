// The emblems are painted on whole-pixel grids, then enlarged with nearest sampling.
const IRON = {
  ink:'#151719', deep:'#24282a', body:'#383f3d', face:'#56625c',
  edge:'#849188', cool:'#a7afa1', copper:'#846344', brass:'#b18c5d', light:'#e0c599'
};
const GLASS = {
  health:{
    top:7, bottom:37,
    outline:[[20,7],[27,7],[31,9],[35,12],[38,17],[39,22],[38,28],[36,31],[32,35],[28,37],[19,37],[15,35],[11,32],[8,28],[7,23],[8,17],[11,12],[16,9]],
    fluid:['#4c1723','#72222c','#982b32','#bd3839','#da5147','#ed7258','#ffad83'],
    empty:['#201b20','#2b2329','#3c3033'], center:23, radius:16
  },
  oil:{
    top:12, bottom:36,
    outline:[[23,12],[25,12],[31,15],[35,19],[35,31],[32,34],[28,36],[20,36],[16,34],[13,31],[13,19],[17,15]],
    fluid:['#55351f','#79502b','#a16b32','#c5893b','#dda54d','#f2be68','#ffe19b'],
    empty:['#201f1a','#2c291f','#413b2c'], center:24, radius:12
  }
};
const pictures = new Map();
const displayed = new WeakMap();

function createSprite(size) {
  const canvas = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(size,size)
    : document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
}

function rect(ctx,x,y,w,h,color) {
  ctx.fillStyle = color;
  ctx.fillRect(x,y,w,h);
}

// Rasterizing at row centres produces square step edges with no antialiasing.
function rows(points,visit) {
  const ys = points.map(p=>p[1]);
  for(let y=Math.min(...ys);y<=Math.max(...ys);y++) {
    const intersections=[];
    for(let i=0;i<points.length;i++) {
      const a=points[i], b=points[(i+1)%points.length], mid=y+.5;
      if((a[1]<=mid&&mid<b[1])||(b[1]<=mid&&mid<a[1])) {
        intersections.push(a[0]+(mid-a[1])*(b[0]-a[0])/(b[1]-a[1]));
      }
    }
    intersections.sort((a,b)=>a-b);
    for(let i=0;i+1<intersections.length;i+=2) {
      const left=Math.ceil(intersections[i]-.5),right=Math.ceil(intersections[i+1]-.5)-1;
      if(right>=left)visit(y,left,right);
    }
  }
}

function plate(ctx,color,points) {
  ctx.fillStyle=color;
  rows(points,(y,left,right)=>ctx.fillRect(left,y,right-left+1,1));
}

function line(ctx,color,points) {
  ctx.fillStyle=color;
  for(let i=1;i<points.length;i++) {
    let [x,y]=points[i-1];
    const [tx,ty]=points[i],dx=Math.abs(tx-x),dy=Math.abs(ty-y);
    const sx=x<tx?1:-1,sy=y<ty?1:-1;
    let err=dx-dy;
    while(true) {
      ctx.fillRect(x,y,1,1);
      if(x===tx&&y===ty)break;
      const twice=2*err;
      if(twice>-dy){err-=dy;x+=sx}
      if(twice<dx){err+=dx;y+=sy}
    }
  }
}

function glass(ctx,kind,filledRows) {
  const g=GLASS[kind], surface=g.bottom-filledRows, liquid=g.fluid;
  rows(g.outline,(y,left,right)=>{
    let start=left,previous='';
    for(let x=left;x<=right+1;x++){
      let color='';
      if(x<=right) {
        const lip=surface-((x-left<2||right-x<2)&&filledRows>1?1:0);
        const wx=(x-g.center)/g.radius, wy=(y-(g.top+g.bottom)/2)/((g.bottom-g.top)/2);
        const distance=wx*wx+wy*wy;
        if(filledRows===0||y<lip) {
          color=g.empty[distance>.67?0:wx<-.13&&wy<.3?2:1];
        }else if(y===lip&&filledRows<g.bottom-g.top){
          color=liquid[(wx<-.54||wx>.62)?4:wx<.15?6:5];
        }else{
          let band=distance>.79?0:distance>.59?1:distance>.29?2:3;
          if(wx<-.18&&wy<.23)band++;
          if(Math.abs(wx+.25)<.40&&Math.abs(wy+.32)<.33)band++;
          if(wx>.55)band=Math.max(0,band-1);
          if(y===lip+1&&filledRows<g.bottom-g.top)band=Math.max(0,band-1);
          color=liquid[Math.min(5,band)];
        }
      }
      if(color!==previous) {
        if(previous)rect(ctx,start,y,x-start,1,previous);
        previous=color;start=x;
      }
    }
  });
}

function rivet(ctx,x,y) {
  rect(ctx,x,y,3,3,IRON.ink);
  rect(ctx,x,y,2,2,IRON.copper);
  rect(ctx,x,y,1,1,IRON.light);
}

function bloodReliquary(ctx,fill) {
  const m=IRON;
  // The crimson orb rests in a pair of opposed, hooked iron talons.
  plate(ctx,m.ink,[[19,4],[28,4],[36,8],[41,15],[43,22],[42,29],[38,35],[31,40],[16,40],[9,36],[5,30],[4,23],[6,15],[11,9]]);
  plate(ctx,m.body,[[18,6],[28,5],[36,10],[40,16],[41,23],[40,28],[34,35],[29,38],[17,38],[11,34],[7,29],[6,22],[8,15],[13,10]]);
  line(ctx,m.brass,[[6,21],[8,14],[12,10],[18,7],[22,6],[28,6],[35,9]]);
  line(ctx,m.copper,[[40,18],[40,25],[38,30],[32,36]]);
  glass(ctx,'health',fill);
  line(ctx,'#cbbbaf',[[12,17],[14,14],[17,12]]);
  rect(ctx,14,15,2,1,'#e1c7b6');
  rect(ctx,11,20,1,3,'#9a8a83');
  const talon=[[9,41],[4,37],[2,31],[3,26],[0,22],[0,17],[3,20],[6,21],[7,17],[9,15],[9,22],[8,26],[11,29],[11,32],[15,34],[18,39],[21,42],[16,44]];
  const mirrored=pts=>pts.map(([x,y])=>[47-x,y]);
  for(const flip of [false,true]) {
    const shape=pts=>flip?mirrored(pts):pts;
    plate(ctx,m.ink,shape(talon));
    plate(ctx,m.body,shape([[2,21],[5,23],[7,22],[7,26],[10,30],[9,33],[13,35],[17,39],[17,42],[11,40],[6,36],[4,31],[5,26]]));
    line(ctx,flip?m.face:m.edge,shape([[2,21],[4,23],[6,24],[6,27],[9,31],[8,33]]));
    line(ctx,flip?m.copper:m.brass,shape([[6,33],[8,36],[12,37],[15,40]]));
    rect(ctx,flip?40:6,28,2,1,flip?m.copper:m.light);
  }
  plate(ctx,m.ink,[[11,38],[16,38],[20,40],[27,40],[31,38],[36,38],[34,42],[30,44],[30,46],[18,46],[17,44],[13,43]]);
  line(ctx,m.face,[[14,40],[18,41],[29,41],[33,39]]);
  rect(ctx,18,43,12,2,m.body);
  rect(ctx,19,44,9,1,m.brass);
  plate(ctx,m.copper,[[19,38],[24,37],[29,38],[27,42],[24,44],[21,42]]);
  plate(ctx,'#632a2f',[[21,39],[24,38],[27,39],[26,41],[24,43],[22,41]]);
  rect(ctx,23,39,2,1,'#d87762');
  rivet(ctx,12,38);rivet(ctx,33,38);
  // An old brass clamp interrupts the silhouette above the glass.
  rect(ctx,20,3,8,3,m.ink);rect(ctx,21,3,6,1,m.copper);
  rect(ctx,22,2,4,2,m.body);rect(ctx,22,2,3,1,m.edge);
}

function lampReliquary(ctx,fill) {
  const m=IRON;
  // The handle, pitched cap and long window make this a standing lantern.
  plate(ctx,m.ink,[[18,9],[18,4],[21,1],[27,1],[30,4],[30,9],[27,9],[27,5],[25,4],[22,4],[21,5],[21,9]]);
  line(ctx,m.brass,[[19,7],[19,4],[22,2],[27,2],[29,4],[29,6]]);
  plate(ctx,m.ink,[[22,7],[26,7],[28,9],[35,12],[39,17],[40,19],[37,21],[37,31],[35,35],[30,39],[29,42],[33,44],[33,46],[15,46],[15,44],[19,42],[18,39],[13,36],[10,32],[10,21],[8,19],[9,16],[14,12],[20,9]]);
  plate(ctx,m.body,[[10,17],[15,13],[21,11],[23,8],[25,8],[27,11],[34,13],[38,17],[35,20],[35,32],[30,37],[26,39],[21,39],[14,35],[12,32],[12,19]]);
  line(ctx,m.brass,[[9,17],[15,12],[21,10],[23,8],[25,8],[28,11],[34,13]]);
  line(ctx,m.face,[[10,18],[17,16],[22,12]]);
  glass(ctx,'oil',fill);
  line(ctx,'#bdbea6',[[15,23],[15,19],[18,17]]);
  rect(ctx,16,20,1,2,'#ead3ac');
  line(ctx,'#7f7964',[[32,31],[33,29],[33,26]]);
  // Two outward braces travel down the sides, leaving the fluid level visible.
  plate(ctx,m.ink,[[9,17],[13,17],[14,20],[14,33],[19,37],[19,40],[14,38],[10,34],[9,31]]);
  plate(ctx,m.body,[[10,18],[12,18],[13,21],[12,31],[16,36],[17,37],[14,36],[11,33]]);
  line(ctx,m.brass,[[10,18],[11,20],[11,31],[13,34],[16,36]]);
  plate(ctx,m.ink,[[35,17],[39,17],[39,31],[37,35],[32,39],[29,40],[29,37],[34,33],[34,21]]);
  line(ctx,m.copper,[[37,19],[36,22],[36,32],[33,35],[31,36]]);
  rivet(ctx,10,17);rivet(ctx,36,17);
  plate(ctx,m.ink,[[15,35],[20,37],[28,37],[33,35],[32,39],[28,42],[28,43],[32,44],[32,46],[16,46],[16,44],[20,43],[20,41],[16,39]]);
  line(ctx,m.brass,[[16,36],[20,38],[28,38],[32,36]]);
  rect(ctx,21,40,6,2,m.body);
  rect(ctx,17,44,14,1,m.copper);rect(ctx,18,44,7,1,m.light);
  rect(ctx,22,10,4,2,m.brass);
}

function cloud(ctx,dense) {
  const m=IRON;
  plate(ctx,m.ink,[[0,7],[2,5],[4,5],[6,2],[10,2],[12,4],[14,4],[16,6],[16,9],[14,10],[2,10],[0,9]]);
  plate(ctx,dense?'#606e71':'#84928a',[[1,7],[3,6],[5,6],[6,4],[8,3],[10,4],[11,6],[13,5],[15,7],[15,8],[13,9],[2,9]]);
  rect(ctx,6,4,4,1,dense?m.edge:'#c5c5aa');
  rect(ctx,2,7,3,1,dense?m.face:'#a2a799');
  rect(ctx,7,8,6,1,'#475352');
}

function weather(ctx,key) {
  const m=IRON;
  if(key==='clear') {
    plate(ctx,m.ink,[[6,3],[10,3],[13,6],[13,10],[10,13],[6,13],[3,10],[3,6]]);
    plate(ctx,m.brass,[[6,4],[10,4],[12,6],[12,9],[9,12],[6,12],[4,9],[4,6]]);
    rect(ctx,6,5,4,2,'#efd99c');rect(ctx,5,7,2,2,'#e4bd78');
    for(const [x,y,w,h] of [[7,0,2,2],[7,14,2,2],[0,7,2,2],[14,7,2,2],[2,2,1,1],[13,2,1,1],[2,13,1,1],[13,13,1,1]]) rect(ctx,x,y,w,h,m.copper);
  }else if(key==='drizzle'||key==='rain') {
    cloud(ctx,key==='rain');
    const drops=key==='rain'?[[4,10,2,13],[9,10,7,14],[14,10,12,13]]:[[5,11,4,12],[11,12,10,13]];
    for(const [x,y,xx,yy] of drops) {
      line(ctx,'#364952',[[x+1,y],[xx+1,yy]]);
      line(ctx,key==='rain'?'#9bbbc1':'#aab6af',[[x,y],[xx,yy]]);
    }
  }else if(key==='fog') {
    for(const [x,y,w] of [[4,3,8],[1,6,9],[12,6,3],[3,9,11],[0,12,7],[9,12,3]]) {
      rect(ctx,x,y+1,w,1,m.deep);
      rect(ctx,x,y,w,1,y===6||y===9?'#b2b4a1':m.edge);
      rect(ctx,x,y,2,1,m.face);
    }
  }else if(key==='shelter') {
    plate(ctx,m.ink,[[0,8],[7,2],[9,2],[16,8],[16,10],[14,10],[14,15],[2,15],[2,10],[0,10]]);
    line(ctx,m.brass,[[1,8],[7,3],[8,3],[14,8]]);
    rect(ctx,3,9,10,5,m.body);
    rect(ctx,4,10,1,4,m.edge);rect(ctx,12,9,1,5,m.face);
    rect(ctx,6,11,5,3,m.ink);rect(ctx,7,10,3,1,m.ink);
    rect(ctx,8,11,2,3,'#d69750');rect(ctx,9,11,1,2,'#ffe19b');
    rect(ctx,2,14,12,1,m.copper);
  }
}

function present(canvas,key,size,paint) {
  const last=displayed.get(canvas);
  if(last?.key===key&&last.width===canvas.width&&last.height===canvas.height)return;
  let sprite=pictures.get(key);
  if(!sprite) {
    sprite=createSprite(size);
    paint(sprite.getContext('2d'));
    pictures.set(key,sprite);
  }
  const ctx=canvas.getContext('2d');
  ctx.save();ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingEnabled=false;
  const edge=Math.min(canvas.width,canvas.height);
  ctx.drawImage(sprite,Math.floor((canvas.width-edge)/2),Math.floor((canvas.height-edge)/2),edge,edge);
  ctx.restore();
  displayed.set(canvas,{key,width:canvas.width,height:canvas.height});
}

export function drawVial(canvas,kind,ratio) {
  const type=kind==='oil'?'oil':'health';
  const glass=GLASS[type];
  const amount=Number.isFinite(ratio)?Math.max(0,Math.min(1,ratio)):0;
  const fill=amount>0?Math.max(1,Math.round(amount*(glass.bottom-glass.top))):0;
  present(canvas,type+fill,48,ctx=>{
    if(type==='oil')lampReliquary(ctx,fill);else bloodReliquary(ctx,fill);
  });
}

export function drawWeatherGlyph(canvas,key) {
  const type=['clear','drizzle','rain','fog','shelter'].includes(key)?key:'clear';
  present(canvas,type,16,ctx=>weather(ctx,type));
}

