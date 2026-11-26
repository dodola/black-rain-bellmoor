import * as T from 'three';

const TRAIL_SEGMENTS = 22;
const PARTICLES = 112;
const MAX_TRAIL_AGE = [0.105, 0.125, 0.165];
const TRAIL_INK = [0x728793, 0x596b75, 0xb26f30].map(value => new T.Color(value));
const TRAIL_EDGE = [0xe0e6d9, 0xbdd0cb, 0xffe19b].map(value => new T.Color(value));
const IMPACT = {
  armor:  {core: 0xfff0bf, chips: [0xffe19b, 0xb6ac77, 0xbdcfcb], count: 9, speed: 3.1, lift: 1.6, gravity: 8, life: 0.31},
  // The shield returns sparks toward the attacker. A broken plate parts to
  // either side; a narrow line of grit follows the spear into the target.
  block:  {core: 0xe7f5f0, chips: [0xd9f0ed, 0x96adb3, 0xffe19b], count: 5, speed: 3.5, lift: 0.86, gravity: 5.5, life: .22,
           fan: .84, offset: Math.PI, split: .72, coreSize: [.27,.085,.12], chipSize: [.69,.74,3.85]},
  break:  {core: 0xffebac, chips: [0xd7a754, 0x728793, 0xc8a76c, 0x526961], count: 8, speed: 3.35, lift: 1.86, gravity: 10.8, life: .39,
           fan: 1.07, split: 1.07, coreSize: [.23,.23,.16], chipSize: [1.9,1.02,2.2]},
  pierce: {core: 0xe6efdf, chips: [0xbdd0cb, 0x849195, 0xbd9974], count: 4, speed: 3.9, lift: .38, gravity: 3.4, life: .19,
           fan: .74, coreSize: [.083,.10,.30], chipSize: [.68,.69,3.1]},
  cloth:  {core: 0xedd5ad, chips: [0xc89a6b, 0x826448, 0x9f8056], count: 6, speed: 2.1, lift: 1.15, gravity: 7, life: 0.25},
  player: {core: 0xffe19b, chips: [0xd78359, 0xb7664d, 0xe3c18b], count: 6, speed: 2.7, lift: 1.5, gravity: 9, life: 0.27},
  ground: {core: 0xc1c5b5, chips: [0x826448, 0x6b523a, 0xa2ab98], count: 12, speed: 2.6, lift: 2.1, gravity: 11, life: 0.43},
  flame:  {core: 0xfff0bf, chips: [0xffe19b, 0xd7a754, 0xb7664d], count: 8, speed: 1.7, lift: 2.2, gravity: 2.5, life: 0.40}
};
const DUST = [0x6b5d46, 0x8e805c, 0x635842];
const TAU = Math.PI * 2;

function trailBuffers() {
  // Each segment has an inner veil and a narrow, brighter cutting edge.
  // Sharing one buffer and one material keeps all simultaneous trails in a single draw.
  const count = TRAIL_SEGMENTS * 6;
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const color = new T.BufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage);
  const indices = [];
  for (let i = 0; i < count; i += 6) {
    indices.push(i, i+3, i+1, i+1, i+3, i+4, i+1, i+4, i+2, i+2, i+4, i+5);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', color);
  geometry.setIndex(indices);
  geometry.setDrawRange(0, 0);
  const material = new T.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide});
  material.forceSinglePass = true;
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return {position, color, mesh};
}

export class CombatEffects {
  constructor(scene, {reducedMotion = false} = {}) {
    this.reduced = reducedMotion;
    this.ribbon = trailBuffers();
    this.ribbon.mesh.name = 'Blade path';
    this.joints = Array.from({length: TRAIL_SEGMENTS + 1}, () => ({
      base: new T.Vector3(), tip: new T.Vector3(), time: -Infinity, stroke: -1, stage: 0
    }));
    this.clock = 0;
    this.nextJoint = 0;
    this.stroke = 0;
    this.previousStage = -1;
    this.sparks = Array.from({length: PARTICLES}, () => ({
      position: new T.Vector3(), velocity: new T.Vector3(), scale: new T.Vector3(),
      age: 0, life: 0, gravity: 0, tilt: 0, spin: 0, yaw: 0, color: 0, flash: false
    }));
    this.nextParticle = 0;
    this.instance = new T.Object3D();
    this.tint = new T.Color();
    this.cloud = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), PARTICLES);
    this.cloud.name = 'Combat sparks and earth';
    this.cloud.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.cloud.frustumCulled = false;
    this.cloud.setColorAt(0, this.tint);
    this.cloud.instanceColor.setUsage(T.DynamicDrawUsage);
    this.cloud.count = 0;
    scene.add(this.ribbon.mesh, this.cloud);
  }

  resetTrail() {
    // Existing mesh fragments finish fading. The next stroke starts a fresh strip.
    this.stroke++;
    this.previousStage = -1;
  }

  bladeSample(baseWorld, tipWorld, stage = 0) {
    const index = Math.max(0, Math.min(2, Math.trunc(stage)));
    const previous = this.joints[(this.nextJoint + this.joints.length - 1) % this.joints.length];
    if (this.previousStage !== index || this.clock - previous.time > 0.055 ||
        previous.tip.distanceToSquared(tipWorld) > 2.25) this.stroke++;
    if (previous.stroke === this.stroke && previous.tip.distanceToSquared(tipWorld) < 0.00004 &&
        previous.base.distanceToSquared(baseWorld) < 0.00004) return;
    const joint = this.joints[this.nextJoint];
    joint.base.copy(baseWorld);
    joint.tip.copy(tipWorld);
    joint.stage = this.previousStage = index;
    joint.time = this.clock;
    joint.stroke = this.stroke;
    this.nextJoint = (this.nextJoint + 1) % this.joints.length;
  }

  writeJoint(vertex, joint, visibility) {
    const {position, color} = this.ribbon;
    const base = joint.base, tip = joint.tip;
    const dx = base.x - tip.x, dy = base.y - tip.y, dz = base.z - tip.z;
    const ink = TRAIL_INK[joint.stage], edge = TRAIL_EDGE[joint.stage];
    const width = visibility * (joint.stage === 2 ? 0.92 : 0.77);
    position.setXYZ(vertex,   tip.x + dx * width, tip.y + dy * width, tip.z + dz * width);
    position.setXYZ(vertex+1, tip.x + dx * width * 0.22, tip.y + dy * width * 0.22, tip.z + dz * width * 0.22);
    position.setXYZ(vertex+2, tip.x, tip.y, tip.z);
    color.setXYZW(vertex, ink.r, ink.g, ink.b, visibility * 0.08);
    color.setXYZW(vertex+1, edge.r, edge.g, edge.b, visibility * 0.46);
    color.setXYZW(vertex+2, edge.r, edge.g, edge.b, visibility * 0.93);
  }

  paintRibbon() {
    let segments = 0;
    let previous = this.joints[this.nextJoint];
    for (let i = 1; i < this.joints.length; i++) {
      const current = this.joints[(this.nextJoint+i) % this.joints.length];
      const lifetime = MAX_TRAIL_AGE[current.stage] * (this.reduced ? 0.62 : 1);
      const front = 1 - (this.clock - current.time) / lifetime;
      if (current.stroke === previous.stroke && front > 0) {
        const tail = Math.max(0, 1 - (this.clock - previous.time) / lifetime);
        this.writeJoint(segments*6, previous, tail);
        this.writeJoint(segments*6+3, current, front);
        segments++;
      }
      previous = current;
    }
    const {mesh,position,color} = this.ribbon;
    mesh.geometry.setDrawRange(0, segments*12);
    mesh.visible = segments > 0;
    if (segments) position.needsUpdate = color.needsUpdate = true;
  }

  particle(origin, color, lifetime) {
    const p = this.sparks[this.nextParticle];
    this.nextParticle = (this.nextParticle + 1) % PARTICLES;
    p.position.copy(origin);
    p.position.y = Math.max(0.04, p.position.y);
    p.velocity.set(0, 0, 0);
    p.age = 0;
    p.life = lifetime;
    p.gravity = p.tilt = p.spin = p.yaw = 0;
    p.color = color;
    p.flash = false;
    return p;
  }

  impact(pointWorld, dirWorld, kind, weight = 1) {
    const style = IMPACT[kind] || IMPACT.cloth;
    const power = T.MathUtils.clamp(weight, 0.5, 1.8);
    const angle = Math.atan2(dirWorld.x, dirWorld.z);
    // One bright contact pixel cluster lasts long enough to read at 30 Hz.
    const core = this.particle(pointWorld, style.core, this.reduced ? 0.055 : 0.085);
    if (style.coreSize) core.scale.fromArray(style.coreSize).multiplyScalar(Math.sqrt(power));
    else {
      const width = (kind === 'ground' ? 0.22 : 0.16) * Math.sqrt(power);
      core.scale.set(width, width * 1.55, width * 0.68);
    }
    core.yaw = angle;
    core.tilt = kind === 'pierce' ? 0 : -0.54;
    core.flash = true;
    const count = Math.max(2, Math.round(style.count * Math.sqrt(power) * (this.reduced ? 0.4 : 1)));
    for (let i = 0; i < count; i++) {
      const r = (i + Math.random()) / count;
      const spread = kind === 'ground' ? TAU : (style.fan ?? 2.9);
      const lobe = (i % 2 ? 1 : -1) * (style.split ?? 0);
      const fan = angle + (style.offset ?? 0) + lobe + (r - 0.5) * spread;
      const speed = style.speed * power * (0.55 + Math.random() * 0.61) * (this.reduced ? 0.65 : 1);
      const color = style.chips[i % style.chips.length];
      const p = this.particle(pointWorld, color, style.life * (0.77 + Math.random()*0.43));
      // Give individual chips a small starting separation at the contact point.
      p.position.x += Math.sin(fan) * 0.065;
      p.position.z += Math.cos(fan) * 0.065;
      p.position.y += Math.random() * 0.065;
      p.velocity.set(Math.sin(fan)*speed, style.lift * (0.55 + Math.random()*0.85), Math.cos(fan)*speed);
      p.gravity = style.gravity;
      p.yaw = fan;
      p.tilt = -0.3 + Math.random() * 0.65;
      p.spin = kind === 'pierce' ? 0.4 : 3 + Math.random() * 6;
      const size = (0.042 + 0.030*Math.random()) * Math.sqrt(power);
      if (style.chipSize) p.scale.fromArray(style.chipSize).multiplyScalar(size);
      else p.scale.set(size, size, size * (kind === 'armor' ? 3.4 : 1.8));
    }
    this.paintParticles(0);
  }

  foot(posWorld, dirWorld, heavy = false) {
    const count = this.reduced ? 1 : heavy ? 5 : 2;
    const angle = Math.atan2(dirWorld.x, dirWorld.z) + Math.PI;
    for (let i = 0; i < count; i++) {
      const fan = angle + (Math.random() - 0.5)*1.8;
      const p = this.particle(posWorld, DUST[i % DUST.length], 0.16 + Math.random()*0.12);
      p.position.y = Math.max(0.04, Math.min(0.14, posWorld.y));
      p.velocity.set(Math.sin(fan)*0.72, 0.44+Math.random()*.45, Math.cos(fan)*0.72);
      p.gravity = 3.7;
      p.scale.set(heavy ? .10 : .075, .054, heavy ? .13 : .09);
      p.yaw = fan;
    }
  }

  paintParticles(dt) {
    let count = 0;
    for (const p of this.sparks) {
      if (p.age >= p.life) continue;
      p.age += dt;
      if (p.age >= p.life) continue;
      p.position.addScaledVector(p.velocity, dt);
      p.velocity.y -= p.gravity * dt;
      if (p.position.y < 0.028) p.position.y = 0.028;
      const fraction = p.age / p.life;
      const size = p.flash ? 1.22 - fraction * 0.80 : Math.min(1, (1 - fraction) * 3);
      this.instance.position.copy(p.position);
      this.instance.rotation.set(p.tilt + p.spin*p.age, p.yaw, p.flash ? 0.35 : 0, 'YXZ');
      this.instance.scale.copy(p.scale).multiplyScalar(size);
      this.instance.updateMatrix();
      this.cloud.setMatrixAt(count, this.instance.matrix);
      this.cloud.setColorAt(count, this.tint.setHex(p.color));
      count++;
    }
    this.cloud.count = count;
    this.cloud.visible = count > 0;
    if (count) this.cloud.instanceMatrix.needsUpdate = this.cloud.instanceColor.needsUpdate = true;
  }

  update(dt) {
    this.clock += dt;
    this.paintRibbon();
    this.paintParticles(dt);
  }

  clear() {
    this.clock = 0;
    this.nextJoint = this.nextParticle = 0;
    for (const joint of this.joints) joint.time = -Infinity;
    for (const spark of this.sparks) spark.life = 0;
    this.resetTrail();
    this.paintRibbon();
    this.paintParticles(0);
  }
}

