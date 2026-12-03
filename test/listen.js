// Pitch detector and scorer, driven with synthetic guitar-like audio.
const E = require('../src/engine.js');
const assert = require('assert');
const SR = 48000, N = 2048, HOP = 576; // 12 ms polling
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;

// plucked string: decaying harmonics, slightly stretched partials, weak fundamental on low notes
function pluck(out, startSample, midi, durS, amp) {
  const f = hz(midi), n = Math.floor(durS * SR);
  const weakFund = midi < 50 ? 0.35 : 1;
  for (let i = 0; i < n && startSample + i < out.length; i++) {
    const t = i / SR; let v = 0;
    for (let h = 1; h <= 8; h++) { const fh = f * h * Math.sqrt(1 + 0.00012 * h * h); if (fh > 9000) break;
      v += (h === 1 ? weakFund : 1 / h) * Math.exp(-t * (1.6 + 1.1 * h)) * Math.sin(2 * Math.PI * fh * t + h); }
    const att = Math.min(1, i / (0.004 * SR));
    out[startSample + i] += amp * att * v * 0.35;
  }
}
// 1. every guitar note, steady state, with noise
let wrong = 0, oct = 0, total = 0;
for (let m = 40; m <= 84; m++) for (const off of [0.03, 0.12, 0.3]) {
  const a = new Float32Array(SR); pluck(a, 0, m, 1, 0.5); for (let i = 0; i < a.length; i++) a[i] += rnd() * 0.01;
  const r = E.detectPitch(a.subarray(Math.floor(off * SR), Math.floor(off * SR) + N), SR);
  const got = r.freq ? Math.round(E.freqToMidi(r.freq)) : null; total++;
  if (got !== m) { if (got != null && Math.abs(got - m) === 12) oct++; else { wrong++; console.log('miss', m, got, r.clarity.toFixed(2)); } }
}
console.log(`steady notes: ${total - wrong - oct}/${total} exact, ${oct} octave slips, ${wrong} wrong`);
assert(wrong === 0 && oct <= 3);
// silence and noise give no pitch
const noise = new Float32Array(N).map(() => rnd() * 0.05); const rn = E.detectPitch(noise, SR);
assert(!(rn.freq > 0 && rn.clarity > 0.85), 'noise read as pitch'); assert.strictEqual(E.detectPitch(new Float32Array(N), SR).freq, 0);

// 2. a performance of a real generated line, pushed through detector + scorer exactly as the page does
function perform(song, opts, tempo, bars, play) {
  const an = E.analyze(E.SONGS.find(s => s.id === song), 0);
  const line = E.generateLine(an, { from: 0, to: bars - 1 }, opts, null).notes;
  const spt = 60 / tempo / E.TPB, lead = 0.5;
  const audio = new Float32Array(Math.ceil((lead + bars * an.ticksPerBar * spt + 1) * SR));
  const exp = line.map((n, i) => ({ idx: i, time: lead + n.tick * spt, dur: n.dur * spt, pitch: n.pitch }));
  exp.forEach((e, i) => { const p = play(e, i); if (p) pluck(audio, Math.floor((e.time + p.offset) * SR), p.pitch, Math.min(e.dur * 1.5, 1.2), 0.5); });
  for (let i = 0; i < audio.length; i++) audio[i] += rnd() * 0.004;
  const sc = E.createScorer({ latency: 0 }); const verdicts = []; let k = 0;
  for (let end = N; end <= audio.length; end += HOP) {
    const now = end / SR;
    while (k < exp.length && exp[k].time < now + 0.14) sc.expect(exp[k++]);         // scheduler runs ahead of the clock
    sc.pushFrame(now, E.detectPitch(audio.subarray(end - N, end), SR));
    verdicts.push(...sc.advance(now));
  }
  verdicts.push(...sc.advance(1e9));
  return verdicts;
}
const tally = v => v.reduce((a, x) => (a[x.result] = (a[x.result] || 0) + 1, a), {});
const mean = v => { const o = v.filter(x => x.offset != null).map(x => x.offset * 1000); return o.length ? (o.reduce((a, b) => a + b, 0) / o.length).toFixed(1) : 'n/a'; };
const base = { material: 'arp', mode: 'connect', startTone: 0, dir: 1, subdiv: 'eighth', pos: 5, span: 5 };
for (const [name, song, opts, tempo] of [
  ['connected arps, 8ths @100', 'autumn-leaves', base, 100],
  ['connected arps, 8ths @180', 'autumn-leaves', base, 180],
  ['connected arps, 8ths @240', 'all-the-things', base, 240],
  ['scales, 16ths @120', 'blue-bossa', { ...base, material: 'scale', subdiv: 'sixteenth' }, 120],
  ['from the 3rd, triplets @120', 'all-the-things', { ...base, mode: 'restart', startTone: 1, subdiv: 'triplet' }, 120],
  ['whole notes @120, pos 1', 'so-what', { ...base, mode: 'restart', subdiv: 'whole', pos: 1 }, 120],
  ['quarter notes @80, pos 10', 'st-thomas', { ...base, mode: 'restart', subdiv: 'quarter', pos: 10 }, 80],
  ['open position scales @100', 'blues-for-alice', { ...base, material: 'scale', pos: 0 }, 100],
  ['pos 13 triads @140', 'solar', { ...base, material: 'triad', mode: 'restart', pos: 13 }, 140],
]) {
  const v = perform(song, opts, tempo, 8, e => ({ pitch: e.pitch, offset: 0 }));
  const t = tally(v); console.log(`perfect take | ${name.padEnd(28)} | ${JSON.stringify(t)} | mean offset ${mean(v)} ms`);
  assert(!t.wrong && !t.missed, name + ': a right note was marked wrong or missed');
  assert((t.ok || 0) / v.length >= 0.95, name + ': too many right notes marked off-time');
}
// wrong notes must never pass: a semitone, a tone, a third away
for (const [label, shift] of [['semitone flat', i => -1], ['semitone sharp', i => 1], ['tone sharp', i => 2], ['a third off', i => (i % 2 ? 3 : -4)]]) {
  const v = perform('autumn-leaves', base, 120, 8, (e, i) => ({ pitch: e.pitch + (i % 3 === 2 ? shift(i) : 0), offset: 0 }));
  const passed = v.filter((x, i) => i % 3 === 2 && (x.result === 'ok' || x.result === 'off')).length;
  const lost = v.filter((x, i) => i % 3 !== 2 && (x.result === 'wrong' || x.result === 'missed')).length;
  console.log(`every 3rd note ${label.padEnd(14)} | wrong notes let through: ${passed}/21 | right notes rejected: ${lost}/43`);
  assert.strictEqual(passed, 0); assert.strictEqual(lost, 0);
}
// a mixed take: every 7th note left out (the note before rings on, so "wrong" is as fair as "missed"), every 4th 110 ms late
const v = perform('autumn-leaves', base, 100, 8, (e, i) => i % 7 === 6 ? null : { pitch: e.pitch, offset: i % 4 === 3 ? 0.11 : 0 });
const want = v.map((x, i) => i % 7 === 6 ? ['missed', 'wrong'] : i % 4 === 3 ? ['off'] : ['ok']);
const agree = v.filter((x, i) => want[i].includes(x.result)).length;
console.log(`skips and late notes         | ${JSON.stringify(tally(v))} | verdicts matching what was played: ${agree}/${v.length}`);
assert(agree / v.length >= 0.92);
for (const [label, off] of [['rushing 40 ms', -0.04], ['dragging 40 ms', 0.04]]) {
  const r = perform('autumn-leaves', base, 100, 8, e => ({ pitch: e.pitch, offset: off }));
  console.log(`${label.padEnd(28)} | ${JSON.stringify(tally(r))} | mean offset ${mean(r)} ms`);
  assert(Math.abs(parseFloat(mean(r)) - off * 1000) < 15);
}
const sil = perform('autumn-leaves', base, 120, 4, () => null); assert.strictEqual(tally(sil).missed, sil.length);
console.log('listen tests passed');
