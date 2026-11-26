// Procedural foley. All sources run on the caller's audio clock so an impact
// can start on the contact frame even when the game briefly freezes its pose.
const buses = new WeakMap();

function getBus(context) {
  if (buses.has(context)) return buses.get(context);
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -13;
  limiter.knee.value = 5;
  limiter.ratio.value = 7;
  limiter.attack.value = .002;
  limiter.release.value = .085;
  limiter.connect(context.destination);

  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * 1.25), context.sampleRate);
  const pcm = noise.getChannelData(0);
  let seed = 27183;
  for (let i = 0; i < pcm.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pcm[i] = seed / 2147483648 - 1;
  }
  const bus = { limiter, noise, step: 0, offset: 0, lastHit: new Map() };
  buses.set(context, bus);
  return bus;
}

function envelope(context, output, time, attack, duration, level) {
  const gain = context.createGain();
  const stop = time + duration;
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(level, time + attack);
  gain.gain.exponentialRampToValueAtTime(Math.max(.000001, level * .009), stop - .003);
  gain.gain.linearRampToValueAtTime(0, stop);
  gain.connect(output);
  return gain;
}

function makeFoley(context, bus, weight) {
  const start = context.currentTime + .001;
  function tone(hz, endHz, duration, level, delay = 0, type = 'sine', attack = .003) {
    const time = start + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, time);
    oscillator.frequency.exponentialRampToValueAtTime(endHz, time + duration);
    const gain = envelope(context, bus.limiter, time, attack, duration, level * weight);
    oscillator.connect(gain);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(time);
    oscillator.stop(time + duration);
  }
  function rustle(hz, endHz, duration, level, attack, delay = 0, q = .8) {
    const time = start + delay;
    const source = context.createBufferSource();
    source.buffer = bus.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(hz, time);
    filter.frequency.exponentialRampToValueAtTime(endHz, time + duration);
    const gain = envelope(context, bus.limiter, time, attack, duration, level * weight);
    source.connect(filter).connect(gain);
    // Advance through the same noise buffer; rapid cuts have distinct textures.
    bus.offset = (bus.offset + .137) % .82;
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(time, bus.offset);
    source.stop(time + duration);
  }
  return { tone, rustle };
}

const cues = {
  slashA({ rustle }) {
    rustle(1250, 4200, .108, .27, .032, 0, .85);
    rustle(2900, 1150, .074, .20, .009, .042);
  },
  slashB({ rustle }) {
    rustle(3200, 910, .124, .30, .021, 0, 1.08);
    rustle(1450, 2900, .085, .14, .026, .026);
  },
  slashHeavy({ rustle }) {
    rustle(480, 1610, .184, .44, .055);
    rustle(1300, 3850, .122, .28, .043, .033, .95);
    rustle(2600, 740, .119, .23, .018, .086);
  },
  thrust({ rustle }) {
    // Short straight rush of air. Leave space after the narrow hiss so an
    // actual contact, if it happens, has its own transient.
    rustle(1480, 5100, .072, .34, .017, 0, 1.02);
    rustle(680, 1580, .046, .19, .012, .010, .7);
  },
  axeSwing({ rustle }) {
    rustle(395, 990, .215, .64, .063, 0, .68);
    rustle(940, 2400, .128, .32, .036, .054, .80);
    rustle(1190, 385, .093, .19, .009, .125, .72);
  },
  parry({ tone, rustle }) {
    // Two plates coincide almost instantly; their upper partials ring out
    // together instead of the low resonant body of a penetrating strike.
    rustle(5400, 2340, .034, .33, .002);
    tone(1470, 1395, .142, .148, 0, 'sine', .002);
    tone(2285, 2208, .092, .093, .002);
    tone(738, 722, .077, .103, .005, 'triangle');
  },
  shieldBreak({ tone, rustle }) {
    tone(188, 61, .175, .36, .001, 'triangle');
    rustle(2800, 380, .084, .53, .002);
    // After the crack, two separate pieces strike the ground.
    rustle(4220, 980, .060, .32, .002, .048);
    tone(803, 741, .133, .126, .049);
    tone(524, 486, .129, .103, .103, 'triangle');
    rustle(1830, 520, .072, .24, .003, .108);
  },
  pierceHit({ tone, rustle }) {
    rustle(3460, 850, .042, .52, .002, 0, 1.15);
    tone(196, 76, .083, .184, .002, 'triangle');
    rustle(1060, 355, .061, .22, .005, .018);
  },
  axeHit({ tone, rustle }) {
    tone(114, 39, .185, .385);
    tone(242, 105, .094, .17, .002, 'triangle');
    rustle(1800, 280, .114, .56, .002);
    rustle(3480, 660, .059, .28, .004, .029);
  },
  fleshHit({ tone, rustle }) {
    tone(147, 58, .132, .25);
    rustle(1190, 225, .083, .53, .002);
    rustle(3700, 1790, .037, .22, .002, .004, 1.4);
    tone(1073, 900, .044, .061, .012, 'triangle');
  },
  armorHit({ tone, rustle }) {
    tone(161, 78, .139, .21);
    rustle(5400, 1650, .043, .32, .002, 0, .9);
    // Inharmonic partials give the bell-plate a short bronze ring.
    tone(312, 296, .27, .17);
    tone(849, 825, .16, .092, .002);
    tone(1883, 1815, .084, .047, .003);
  },
  playerHit({ tone, rustle }) {
    tone(123, 45, .190, .29);
    rustle(1860, 310, .114, .48, .002);
    tone(538, 415, .111, .083, .006, 'triangle');
  },
  roll({ rustle, tone }) {
    rustle(1410, 650, .105, .21, .014);
    rustle(610, 1230, .129, .25, .026, .075);
    rustle(900, 270, .094, .23, .007, .187);
    tone(94, 58, .074, .063, .187);
  },
  footstep({ tone, rustle }, bus) {
    const pitch = (++bus.step % 2) ? 1 : .92;
    tone(86 * pitch, 54 * pitch, .062, .045, 0, 'sine', .005);
    rustle(640 * pitch, 215, .071, .145, .006);
    rustle(2090 * pitch, 1090, .052, .062, .007, .015);
  },
  bellSlam({ tone, rustle }) {
    tone(110, 39, .302, .38, 0, 'sine', .004);
    rustle(1980, 240, .18, .57, .003);
    tone(196, 188, .68, .196, .012);
    tone(461, 453, .43, .113, .014);
    tone(1027, 998, .245, .067, .012);
    rustle(1030, 480, .12, .16, .012, .072);
  },
  lampBurst({ tone, rustle }) {
    rustle(490, 2800, .19, .57, .014);
    tone(103, 54, .181, .21, 0, 'sine', .007);
    rustle(2180, 420, .25, .39, .052, .027);
    rustle(3900, 1960, .050, .13, .003, .082, 1.32);
  }
};

export function playCombatSound(context, name, weight = 1) {
  if (!context || context.state === 'closed' || !Object.hasOwn(cues, name)) return;
  const volume = Math.min(1.45, Math.max(0, weight));
  if (!Number.isFinite(volume) || volume <= 0) return;
  const bus = getBus(context);
  // When several foes share a contact frame, let one transient carry the hit.
  if (contactCues.has(name)) {
    const previous = bus.lastHit.get(name) ?? -Infinity;
    if (context.currentTime - previous < .024) return;
    bus.lastHit.set(name, context.currentTime);
  }
  cues[name](makeFoley(context, bus, volume), bus);
}

const contactCues = new Set(['armorHit', 'fleshHit', 'pierceHit', 'axeHit', 'parry', 'shieldBreak']);
