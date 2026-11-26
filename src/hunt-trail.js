import * as T from 'three';

// The old cart stopped at the shield. The finer, single furrow continues alone.
const route = [[1.78,3.22],[2.78,3.21],[3.95,3.35],[5.16,3.24],[6.10,2.99],[7.13,2.39],[8.10,1.48],[8.95,.36],[9.40,-.71],[9.65,-1.84],[9.91,-2.90],[10.10,-3.80]];

function seedGenerator() {
  let n=479135;
  return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
}

function trailDecal() {
  const minX=.5,maxX=11.8,minZ=-5.2,maxZ=5.1;
  const pixel=36,width=Math.ceil((maxX-minX)*pixel),height=Math.ceil((maxZ-minZ)*pixel);
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const brush=canvas.getContext('2d');const random=seedGenerator();
  const curve=new T.SplineCurve(route.map(([x,z])=>new T.Vector2(x,z)));
  const length=curve.getLength();
  const uv=(x,z)=>[Math.round((x-minX)/(maxX-minX)*width),Math.round((z-minZ)/(maxZ-minZ)*height)];
  const point=(distance,side)=>{
    const t=T.MathUtils.clamp(distance/length,0,1),center=curve.getPointAt(t),dir=curve.getTangentAt(t);
    return uv(center.x-dir.y*side,center.y+dir.x*side);
  };
  function patch(poly,col) {
    brush.fillStyle=col;brush.beginPath();brush.moveTo(...poly[0]);
    for(let i=1;i<poly.length;i++)brush.lineTo(...poly[i]);
    brush.closePath();brush.fill();
  }
  function scar(from,to,side,width,color) {
    const left=[],right=[],steps=Math.max(2,Math.ceil((to-from)*8));
    for(let i=0;i<=steps;i++) {
      const t=i/steps,s=from+(to-from)*t,end=.25+.75*Math.sin(Math.PI*t)**.4,ragged=.77+random()*.35;
      left.push(point(s,side-width*end*ragged));right.push(point(s,side+width*end*ragged));
    }
    patch([...left,...right.reverse()],color);
  }
  // Matted ochre grass at the shoulders keeps the path irregular against the original ground.
  for(let i=0;i<940;i++) {
    const d=random()*length;const side=(random()-.5)*(d<5.2?1.78:1.34);
    if(d>6&&random()<.40)continue;
    const [x,z]=point(d,side);
    const color=random()<.46?'rgba(125,99,59,.36)':'rgba(87,72,48,.36)';
    patch([[x,z],[x+1,z-2],[x+2+random()*5,z-2],[x+2+random()*4,z]],color);
  }
  for(const flank of [-1,1]) {
    let d=.08+random()*.13;
    while(d<7.82) {
      const end=Math.min(7.91,d+.33+random()*.83),side=flank*(.31+.032*Math.sin(d*1.1));
      scar(d,end,side,.135,'rgba(121,91,53,.79)');
      scar(d+.015,end-.014,side-.030,.064,'rgba(63,56,42,.90)');
      scar(d+.044,end-.042,side+.063,.041,'rgba(163,132,83,.86)');
      d=end+.08+random()*(d>5?.62:.27);
    }
  }
  // The exposed light edge of the dragged blade is a narrow second stroke, with skips at each stone.
  let d=4.62;
  while(d<length-.17) {
    const end=Math.min(length-.05,d+.38+random()*.96),side=-.08+.069*Math.sin(d*2.05);
    scar(d,end,side,.122,'rgba(126,96,58,.85)');
    scar(d+.018,end-.023,side-.013,.065,'rgba(59,58,47,.92)');
    scar(d+.044,end-.046,side+.053,.035,'rgba(184,161,112,.96)');
    if(random()>.54)scar(end-.20,end+.03,side+.21,.020,'rgba(138,121,81,.80)');
    d=end+.09+random()*.28;
  }
  for(let i=0;i<14;i++) {
    const distance=5.0+i*.47; if(distance>length-.10)break;
    const side=.32+(i%2)*.13;
    const [x,z]=point(distance,side);
    patch([[x-2,z],[x-2,z-3],[x,z-5],[x+2,z-4],[x+2,z-1]],'rgba(73,65,47,.78)');
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.magFilter=T.NearestFilter;
  const material=new T.MeshLambertMaterial({map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const mesh=new T.Mesh(new T.PlaneGeometry(maxX-minX,maxZ-minZ),material);
  mesh.name='RutsAndBladeFurrow';mesh.rotation.x=-Math.PI/2;
  mesh.position.set((minX+maxX)/2,.012,(minZ+maxZ)/2);mesh.receiveShadow=true;
  return mesh;
}

export async function buildHuntTrail({loadModel,group}) {
  const [shield,stake]=await Promise.all([loadModel('hunt-shield.glb'),loadModel('hunt-stake.glb')]);
  const trail=new T.Group();trail.name='EasternHuntTrail';
  shield.name='DiscardedHuntShield';shield.position.set(6.22,0,2.78);shield.rotation.y=.83;
  stake.name='BrokenHuntStake';stake.position.set(10.26,0,-4.89);stake.rotation.y=2.63;
  for(const model of [shield,stake])model.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}});
  trail.add(trailDecal(),shield,stake);group.add(trail);
  return trail;
}
