import * as T from 'three';

const pools = [[-6,-.35],[6.15,.85]];
const bounds = {minX:-11,maxX:11,minZ:-12,maxZ:12};

function createBasins(group, ground, farGround) {
  const vertices=[],indices=[];
  const hw=1.72,hl=4.61,cut=.59;
  for(const [cx,cz] of pools) {
    const start=vertices.length/3;
    for(const [x,z] of [[-hw+cut,-hl],[hw-cut,-hl],[hw,-hl+cut],[hw,hl-cut],[hw-cut,hl],[-hw+cut,hl],[-hw,hl-cut],[-hw,-hl+cut]]) {
      vertices.push(cx+x,.025,cz+z);
    }
    for(let i=1;i<7;i++) indices.push(start,start+i+1,start+i);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  const target=new T.WebGLRenderTarget(240,150,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false});
  const virtual=new T.OrthographicCamera();
  const transform=new T.Matrix4();
  const sky=new T.Color(0x6e8590), eye=new T.Vector3(), direction=new T.Vector3(), up=new T.Vector3();
  const material=new T.ShaderMaterial({
    uniforms:{picture:{value:target.texture},projector:{value:transform},clock:{value:0}},
    vertexShader:`
      uniform mat4 projector;
      varying vec4 projected;
      varying vec2 groundXZ;
      void main() {
        vec4 w=modelMatrix*vec4(position,1.0);
        groundXZ=w.xz; projected=projector*w;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      precision highp float;
      uniform sampler2D picture;
      uniform float clock;
      varying vec4 projected;
      varying vec2 groundXZ;
      float hash2(vec2 p) { return fract(sin(dot(p,vec2(31.714,47.113)))*31442.3); }
      void main() {
        vec2 section=groundXZ*0.87;
        float seed=hash2(floor(section));
        vec2 offset=vec2(hash2(floor(section)+.3),hash2(floor(section)-.13))*.32+.34;
        float distanceToDrop=length(fract(section)-offset);
        float phase=fract(clock*.56+seed*3.);
        float rain=(1.-smoothstep(.013,.043,abs(distanceToDrop-phase*.42)))*(1.-phase);
        rain*=smoothstep(.05,.29,phase)*smoothstep(.28,.72,seed);
        vec2 uv=projected.xy/projected.w*.5+.5;
        uv.x+=sin(groundXZ.y*9.+clock*1.6+sin(groundXZ.x*2.3))*.0016+rain*.003;
        uv.y+=cos(groundXZ.x*7.-clock)*.0010;
        vec3 reflection=texture2D(picture,clamp(uv,.002,.998)).rgb;
        float skyBreak=smoothstep(-.83,.84,sin(groundXZ.y*.62-groundXZ.x*.50+sin(groundXZ.y*.91)*.44));
        float wet=.32+.31*skyBreak;
        float lightBar=smoothstep(.992,.999,cos(groundXZ.y*13.8+sin(groundXZ.x*1.75)+clock*.38));
        vec3 water=mix(vec3(.042,.089,.108),reflection,wet);
        water+=lightBar*skyBreak*vec3(.016,.028,.027)+rain*vec3(.081,.128,.141);
        gl_FragColor=vec4(water,1.);
      }`
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.name='TwinRainBasins';group.add(mesh);
  // Both basins share a throttled orthographic reflection. The real player and
  // enemies therefore appear on the water at the same scale as the architecture.
  let lastUpdate=-Infinity;
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    if(!camera.isOrthographicCamera ||material.uniforms.clock.value-lastUpdate<.095)return;
    lastUpdate=material.uniforms.clock.value;
    virtual.copy(camera,false);
    camera.getWorldPosition(eye);camera.getWorldDirection(direction);
    up.setFromMatrixColumn(camera.matrixWorld,1);
    eye.y=.05-eye.y;direction.y*=-1;up.y*=-1;
    virtual.position.copy(eye);virtual.up.copy(up);virtual.lookAt(direction.add(eye));virtual.updateMatrixWorld();
    transform.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse);
    const previousTarget=renderer.getRenderTarget(),previousBackground=scene.background,shadowUpdate=renderer.shadowMap.autoUpdate;
    const oldGround=ground.visible,oldFar=farGround.visible;
    mesh.visible=ground.visible=farGround.visible=false;
    try {
      scene.background=sky;renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);renderer.render(scene,virtual);
    } finally {
      renderer.setRenderTarget(previousTarget);renderer.shadowMap.autoUpdate=shadowUpdate;
      scene.background=previousBackground;ground.visible=oldGround;farGround.visible=oldFar;mesh.visible=true;
    }
  };
  return time=>{
    if(time<material.uniforms.clock.value)lastUpdate=-Infinity;
    material.uniforms.clock.value=time;
  };
}

export async function buildMirrorCourt({models,loadModel,loadTexture}) {
  const names=['court-mirror','court-cracked-mirror','court-arcade','court-urn'];
  const [assets,texture]=await Promise.all([
    Promise.all(names.map(name=>loadModel(name+'.glb'))),
    loadTexture('mirror-court-ground.png')
  ]);
  const library={...models,...Object.fromEntries(names.map((name,i)=>[name,assets[i]]))};
  const group=new T.Group();group.name='mirror';
  texture.magFilter=T.NearestFilter;texture.anisotropy=4;
  const ground=new T.Mesh(new T.PlaneGeometry(64,64),new T.MeshLambertMaterial({map:texture,color:0xc7d3d2}));
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;group.add(ground);
  const far=new T.Mesh(new T.PlaneGeometry(320,320),new T.MeshLambertMaterial({color:0x394549}));
  far.rotation.x=-Math.PI/2;far.position.y=-.040;group.add(far);
  const cover=[{x:-3,z:-1,r:.78},{x:3,z:1,r:.78}];
  const obstacles=[...cover],positions={trees:[],walls:[]},placements=new Map();
  function place(key,x,z,rot=0,scale=1) {
    if(!placements.has(key))placements.set(key,[]);
    placements.get(key).push([x,z,rot,scale]);
  }
  for(const [i,base] of cover.entries())place('court-mirror',base.x,base.z,i===0?.58:.96);
  place('court-cracked-mirror',0,-3.88,.70,.91);
  obstacles.push({x:0,z:-3.88,r:.41});
  place('waystone',-4,8,.78,.94);
  obstacles.push({x:-4,z:8,r:.26});
  for(const [x,z,angle,scale] of [[-6.47,-10.7,-.01,1.10],[-1.37,-10.72,.01,1.10],[4.02,-10.7,-.06,1.06],[-10.55,-7.8,Math.PI/2,1.06],[-10.59,-2.48,Math.PI/2,1.06],[-10.64,2.88,1.61,.98],[9.75,-8.99,-.78,.83]]) {
    place('court-arcade',x,z,angle,scale);
    for(const offset of [-2.42,0,2.42])obstacles.push({x:x+Math.cos(angle)*offset*scale,z:z-Math.sin(angle)*offset*scale,r:.38*scale});
    positions.walls.push([x,z,angle]);
  }
  for(const [x,z,angle,scale] of [[-6,-5.74,.55,.89],[-6,5.21,-.27,.84],[6.15,6.40,.36,.91],[6.15,-4.63,.67,.82],[-8.67,-9.69,.68,1.17],[7.00,-10.6,.27,.99]]) {
    place('court-urn',x,z,angle,scale);obstacles.push({x,z,r:.34*scale});
  }
  let seed=78931;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  for(let i=0;i<64;i++) {
    const x=i%2===0?(i%4===0?-1:1)*(9.7+random()*2.4):random()*23-11.5;
    const z=i%2===0?random()*23-11.5:(i%4===1?-1:1)*(10.66+random()*1.7);
    place('rock',x,z,random()*tau,.16+random()*.45);
    if(i%8===0)place('briar',x+.44,z-.19,random()*tau,.45+random()*.29);
  }
  for(const [x,z,scale] of [[-13.8,-10.9,1.14],[-3.5,-14.3,1.11],[5.9,-13.7,.94],[-13.61,-5.31,1.04],[14.4,-8.6,1.12],[-11.67,10.9,.75]]) {
    place('tree',x,z,random()*tau,scale);positions.trees.push([x,z]);
  }
  const dummy=new T.Object3D(),matrix=new T.Matrix4();
  for(const [key,entries] of placements) {
    const model=library[key];model.updateMatrixWorld(true);
    model.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const instanced=new T.InstancedMesh(mesh.geometry,mesh.material,entries.length);
      instanced.name=key;instanced.castShadow=!['rock','briar'].includes(key);instanced.receiveShadow=true;
      entries.forEach(([x,z,rot,s],i)=>{
        dummy.position.set(x,0,z);dummy.rotation.set(0,rot,0);dummy.scale.setScalar(s);dummy.updateMatrix();
        instanced.setMatrixAt(i,matrix.multiplyMatrices(dummy.matrix,mesh.matrixWorld));
      });
      instanced.computeBoundingSphere();group.add(instanced);
    });
  }
  const update=createBasins(group,ground,far);
  return {group,ground,bounds:{...bounds},cover,obstacles,positions,groundImage:texture.image,update};
}

const tau=Math.PI*2;
