// The textures are generated once per audio context. During playback the
// browser only mixes two short looping buffers and their gain envelopes.
const environments = new WeakMap();
const sampleRate = 16000;

function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeTexture(context, rain) {
  const channels = rain ? 2 : 1;
  const length = Math.round((rain ? 8.9 : 11.7) * sampleRate);
  const join = Math.round(.19 * sampleRate);
  const buffer = context.createBuffer(channels, length, sampleRate);

  for (let ch = 0; ch < channels; ch++) {
    const random = randomStream(294071 + 8953 * ch + (rain ? 601 : 0));
    const data = new Float32Array(length + join);
    let low = 0, high = 0, air = 0, tick = 0, tickStep = 0, phase = 0;
    let untilDrop = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const n = (random() - .5) * 2;
      if (rain) {
        low += .17 * (n - low);
        high += .76 * (n - high);
        const sheet = .90 + .06 * Math.sin(t * 1.41) + .04 * Math.sin(t * 3.73);
        if (--untilDrop <= 0) {
          untilDrop = Math.round((.027 + random() * .157) * sampleRate);
          tick = .010 + random() * .031;
          tickStep = (650 + random() * 1250) * 2 * Math.PI / sampleRate;
          phase = 0;
        }
        phase += tickStep;
        tick *= .977;
        data[i] = sheet * (.086 * (high - low) + tick * Math.sin(phase));
      } else {
        // A changing band of noise suggests gusts without a pitched whistle.
        const swell = .5 + .30 * Math.sin(t * .89) + .19 * Math.sin(t * 1.63 + .71);
        low += .022 * (n - low);
        high += (.093 + .087 * swell) * (n - high);
        air += .36 * (n - air);
        data[i] = (.55 + .42 * swell) * (.26 * (high - low) + .018 * (air - high));
      }
    }

    const target = buffer.getChannelData(ch);
    target.set(data.subarray(0, length));
    // The end naturally continues into data[length]. Blend that continuation
    // into the first few samples to keep the loop edge inaudible.
    for (let i = 0; i < join; i++) {
      const f = i / (join - 1);
      const blend = f * f * (3 - 2 * f);
      target[i] = data[length + i] * (1 - blend) + target[i] * blend;
    }
  }
  return buffer;
}

function weatherLoop(context, rain) {
  let buffer, voice, requested = 0, releaseEnd = 0;
  const cap = rain ? .29 : .20;
  function ramp(v, to, seconds) {
    const now = Math.max(context.currentTime, v.began);
    const f = Math.max(0, Math.min(1, (now - v.start) / (v.end - v.start || 1)));
    const level = v.from + (v.to - v.from) * f;
    const gain = v.gain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(level, now);
    gain.linearRampToValueAtTime(to, now + seconds);
    v.start = now; v.end = now + seconds; v.from = level; v.to = to;
  }
  function start() {
    buffer ??= makeTexture(context, rain);
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(context.destination);
    // A rapid off/on starts at the former source's scheduled stop time. Audio
    // stays sample-accurate even if the browser delivers onended much later.
    const began = Math.max(context.currentTime, releaseEnd);
    const v = { source, gain, began, start: began, end: began, from: 0, to: 0 };
    voice = v;
    source.onended = () => {
      source.disconnect(); gain.disconnect();
    };
    source.start(began, (began * .71) % buffer.duration);
    ramp(v, requested * cap, .45);
  }
  return level => {
    if (level === requested) return;
    requested = level;
    if (!voice) { if (level > 0) start(); return; }
    if (level > 0) { ramp(voice, level * cap, .42); return; }
    if (context.currentTime < voice.began) {
      voice.source.stop(context.currentTime);
    } else {
      ramp(voice, 0, .15);
      releaseEnd = voice.end;
      voice.source.stop(releaseEnd);
    }
    voice = null;
  };
}

function intensity(value) {
  return Number.isFinite(value) ? Math.round(Math.max(0, Math.min(1, value)) * 100) / 100 : 0;
}

export function createWeatherAudio(context) {
  if (environments.has(context)) return environments.get(context);
  const rainLoop = weatherLoop(context, true), windLoop = weatherLoop(context, false);
  const environment = {
    set(rain, wind, active) {
      if (context.state === 'closed') return;
      rainLoop(active ? intensity(rain) : 0);
      windLoop(active ? intensity(wind) : 0);
    }
  };
  environments.set(context, environment);
  return environment;
}
