const E = require('../src/engine.js');
const assert = require('assert');
const NAMES = ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const pn = p => NAMES[p%12] + (Math.floor(p/12)-1);

// 1. every built-in chart parses, bar counts
const expectBars = {'jazz-blues-f':12,'d-natural-blues':12,'west-coast-blues':24,'donna-lee':32,'someday-my-prince':32,'in-a-sentimental-mood':32,'autumn-leaves':32,'blue-bossa':16,'so-what':32,'how-high-the-moon':32,'all-the-things':36,'blues-for-alice':12,'st-thomas':16,'fly-me-to-the-moon':32,'take-the-a-train':32,'satin-doll':32,'girl-from-ipanema':40,'summertime':16,'all-of-me':32,'misty':32,'never-be-another-you':32,'stella-by-starlight':32,'my-funny-valentine':36,'just-friends':32,'green-dolphin-street':32,'solar':12,'tune-up':16,'black-orpheus':32,'have-you-met-miss-jones':32,'days-of-wine-and-roses':32,'nows-the-time':12,'oleo':32,'what-is-this-thing':32};
assert.strictEqual(E.SONGS.length, 33);
for (const s of E.SONGS) {
  const an = E.analyze(s, 0);
  assert.deepStrictEqual(an.errors, [], s.title);
  assert.strictEqual(an.bars.length, expectBars[s.id], s.title + ' bars ' + an.bars.length);
  for (const b of an.bars) assert.strictEqual(b.chords.reduce((a,c)=>a+c.durTicks,0), an.ticksPerBar);
}

// 2. scale choices
function scales(id, tr=0) {
  const an = E.analyze(E.SONGS.find(s=>s.id===id), tr);
  const seen = []; let last='';
  an.bars.forEach(b => b.chords.forEach(c => { const k=c.display+' → '+c.scale.name; if (k!==last) seen.push((b.index+1)+': '+k); last=k; }));
  return seen;
}
for (const id of Object.keys(expectBars).slice(7)) { const u=[...new Set(scales(id).map(x=>x.replace(/^\d+: /,'')))]; console.log('\n== '+id+'\n'+u.join('; ')); }

// 3. transposition spelling
for (const [id,tr] of [['autumn-leaves',9],['blues-for-alice',2],['all-the-things',4],['st-thomas',7],['blue-bossa',1]]) {
  const s = E.SONGS.find(s=>s.id===id); const an = E.analyze(s,tr);
  console.log('\n'+s.title+' in '+E.keyNameFor(s,tr)+': '+an.bars.map(b=>b.chords.map(c=>c.display).join(' ')).join(' | '));
}

// 4. lines
function tab(an, line, bars) {
  const rows = [5,4,3,2,1,0].map(()=>'');
  const per = an.ticksPerBar;
  let out = ['','','','','',''];
  for (let b=0;b<bars;b++) {
    const ns = line.notes.filter(n => Math.floor(n.tick/per)===b);
    for (let s=5;s>=0;s--) { out[5-s] += '|' + ns.map(n => n.s===s ? String(n.f).padStart(2,'-')+'-' : '---').join(''); }
  }
  return out.join('\n');
}
const al = E.analyze(E.SONGS[0],0);
const base = {material:'arp', mode:'restart', startTone:0, dir:1, subdiv:'eighth', pos:5, span:5};
let L = E.generateLine(al, {from:0,to:3}, base, null);
console.log('\nAutumn Leaves bars 1-4, arp from root asc, pos 5, 8ths'); console.log(tab(al,L,4));
console.log(L.notes.slice(0,16).map(n=>pn(n.pitch)).join(' '));
L = E.generateLine(al, {from:0,to:3}, {...base, startTone:1, dir:-1}, null);
console.log('\nfrom 3rd desc'); console.log(L.notes.slice(0,16).map(n=>pn(n.pitch)).join(' '));
L = E.generateLine(al, {from:0,to:7}, {...base, mode:'connect'}, null);
console.log('\nconnect mode bars 1-8'); console.log(tab(al,L,8));
console.log(L.notes.map(n=>pn(n.pitch)).join(' '));
// connect invariants: strictly moving, direction only flips at the edge
const pm = E.positionMap(5,5); const lo=Math.min(...pm.keys()), hi=Math.max(...pm.keys());
for (let i=1;i<L.notes.length;i++) assert.notStrictEqual(L.notes[i].pitch, L.notes[i-1].pitch);
for (const n of L.notes) { assert(n.f>=5 && n.f<=9, 'fret in window'); assert.strictEqual(E.TUNING[n.s]+n.f, n.pitch); }
// chorus carry-over
const full = E.generateLine(al, {from:0,to:31}, {...base, mode:'connect'}, null);
const second = E.generateLine(al, {from:0,to:31}, {...base, mode:'connect'}, full.endState);
console.log('\nchorus 1 ends', pn(full.notes.at(-1).pitch), 'dir', full.endState.dir, '→ chorus 2 starts', pn(second.notes[0].pitch));
// all subdivisions and materials, all songs, all positions: every note belongs to the chord's material and the window
let count=0;
for (const s of E.SONGS) for (const tr of [0,5]) { const an=E.analyze(s,tr);
  for (const material of ['arp','triad','scale']) for (const mode of ['restart','connect']) for (const subdiv of ['whole','half','quarter','eighth','triplet','sixteenth'])
  for (const pos of [0,3,7,12]) for (const span of [4,5,6]) {
    for (const dir of [-1, 2]) { const o={material,mode,startTone:3,dir,subdiv,pos,span};
    const l=E.generateLine(an,{from:0,to:an.bars.length-1},o,null);
    const per = subdiv==='whole'?1:Math.ceil(an.ticksPerBar/({half:24,quarter:12,eighth:6,triplet:4,sixteenth:3}[subdiv])); // a bar of 3 holds two half notes
    assert.strictEqual(l.notes.length, an.bars.length*per);
    for (const n of l.notes) { const ch=an.bars[n.bar].chords[n.ci]; const ivs = material==='triad'?ch.triad:material==='scale'?ch.scale.ivs:ch.arp;
      assert(ivs.includes(n.iv), s.title+' '+ch.display+' iv '+n.iv); assert(n.f>=pos&&n.f<pos+span); count++; } }
  }}
console.log('\nchecked', count, 'generated notes');
// chord parsing spot checks
for (const [sym,kind,arp] of [['C7b9','dom',[0,4,7,10]],['Cmaj7#11','maj',[0,4,7,11]],['C-7','min',[0,3,7,10]],['Cø','hdim',[0,3,6,10]],['Co7','dim',[0,3,6,9]],['C7sus4','sus',[0,5,7,10]],['CmMaj7','minmaj',[0,3,7,11]],['C6/9','maj',[0,4,7,9]],['C7alt','dom',[0,4,7,10]],['C/E','maj',[0,4,7]],['CΔ','maj',[0,4,7]],['C13','dom',[0,4,7,10]],['Cm6','min',[0,3,7,9]],['C+7','dom',[0,4,8,10]],['CM7','maj',[0,4,7,11]]]) {
  const c=E.parseChord(sym); assert(c, sym); assert.strictEqual(c.kind,kind,sym+' kind '+c.kind); assert.deepStrictEqual(c.arp,arp,sym);
}
assert.strictEqual(E.parseChord('Xyz'), null); assert.strictEqual(E.parseChord('Cfoo'), null);
// alternating direction: each chord slot flips, and each one still starts on the chosen tone
{
  const an = E.analyze(E.SONGS.find(s => s.id === 'autumn-leaves'), 0);
  for (const [dir, startTone] of [[2, 0], [-2, 0], [2, 1], [-2, 3]]) {
    const l = E.generateLine(an, { from: 0, to: 7 }, { material: 'arp', mode: 'restart', startTone, dir, subdiv: 'eighth', pos: 5, span: 5 }, null).notes;
    const bars = [...new Set(l.map(n => n.bar))].map(b => l.filter(n => n.bar === b));
    const went = bars.map(ns => Math.sign(ns[1].pitch - ns[0].pitch));
    const want = bars.map((_, i) => (i % 2 === 0 ? 1 : -1) * Math.sign(dir));
    assert.deepStrictEqual(went, want, 'dir ' + dir);
    bars.forEach(ns => { const ch = an.bars[ns[0].bar].chords[0]; assert.strictEqual(ns[0].iv, ch.arp[startTone], 'starts on the chosen tone'); });
    if (dir === 2 && startTone === 0) console.log('\nup then down, from the root, bars 1-4:\n' + bars.slice(0, 4).map(ns => '  ' + an.bars[ns[0].bar].chords[0].display.padEnd(7) + ns.map(n => pn(n.pitch)).join(' ')).join('\n'));
  }
  // two chords in a bar flip within the bar; connect mode ignores alternation
  const bb = E.analyze(E.SONGS.find(s => s.id === 'blues-for-alice'), 0);
  const l2 = E.generateLine(bb, { from: 1, to: 2 }, { material: 'arp', mode: 'restart', startTone: 0, dir: 2, subdiv: 'eighth', pos: 5, span: 5 }, null).notes;
  const slots = [0, 4, 8, 12].map(i => Math.sign(l2[i + 1].pitch - l2[i].pitch));
  assert.deepStrictEqual(slots, [1, -1, 1, -1]);
  // connected + alternating: the line turns round on every chord slot, still moving to the nearest note that way
  for (const [song, material, dir] of [['autumn-leaves', 'arp', 2], ['autumn-leaves', 'arp', -2], ['all-the-things', 'scale', 2], ['blues-for-alice', 'arp', 2], ['so-what', 'triad', -2]]) {
    const sn = E.analyze(E.SONGS.find(s => s.id === song), 0);
    const o = { material, mode: 'connect', startTone: 0, dir, subdiv: 'eighth', pos: 5, span: 5 };
    const l = E.generateLine(sn, { from: 0, to: sn.bars.length - 1 }, o, null).notes;
    let joins = 0, kept = 0, slot = 0;
    for (let i = 1; i < l.length; i++) {
      assert.notStrictEqual(l[i].pitch, l[i - 1].pitch);
      if (l[i].bar !== l[i - 1].bar || l[i].ci !== l[i - 1].ci) {
        slot++; joins++;
        const want = (slot % 2 === 0 ? 1 : -1) * Math.sign(dir);
        assert.strictEqual(l[i].sd, want, 'slot heading');
        if (Math.sign(l[i].pitch - l[i - 1].pitch) === want) kept++;   // the rest ran out of room at the edge of the position
      }
    }
    assert(kept / joins >= 0.8, song + ' turned the scheduled way only ' + kept + '/' + joins);
    // carrying the line on from the middle gives the same notes as writing it straight through
    const cut = Math.floor(sn.bars.length / 2), head = l.filter(n => n.bar < cut), last = head[head.length - 1];
    const tail = E.generateLine(sn, { from: cut, to: sn.bars.length - 1 }, o, { pitch: last.pitch, dir: last.d, slot: last.sd }).notes;
    assert.deepStrictEqual(tail.map(n => n.pitch), l.filter(n => n.bar >= cut).map(n => n.pitch), song + ' continuation');
    if (song === 'autumn-leaves' && dir === 2) console.log('\nconnected, up then down, bars 1-4:\n' + [0, 1, 2, 3].map(b => '  ' + sn.bars[b].chords[0].display.padEnd(7) + l.filter(n => n.bar === b).map(n => pn(n.pitch)).join(' ')).join('\n') + '\n  turned the scheduled way at ' + kept + ' of ' + joins + ' chord changes');
  }
  // plain connected lines are untouched by any of this
  const plain = E.generateLine(an, { from: 0, to: 31 }, { material: 'arp', mode: 'connect', startTone: 0, dir: 1, subdiv: 'eighth', pos: 5, span: 5 }, null).notes.map(n => pn(n.pitch)).slice(0, 12).join(' ');
  assert.strictEqual(plain, 'Bb2 C3 Eb3 G3 Bb3 C4 Eb4 G4 A4 C5 A4 F4');
}
console.log('all assertions passed');

// ---- scales per chord: options, the dominant rule, picks
{
  const al = E.SONGS.find((s) => s.id === 'autumn-leaves');
  const plain = E.analyze(al, 0), mel = E.analyze(al, 0, { domRule: 'melodic' }), har = E.analyze(al, 0, { domRule: 'harmonic' });
  const ch = (an, bar, i) => an.bars[bar].chords[i || 0];
  // every mode is its parent scale started somewhere else
  for (const [id, sc] of Object.entries(E.SCALES)) {
    if (!sc.parent) continue;
    const rot = E.SCALES[sc.parent[1]].ivs.map((v) => (v + sc.parent[0]) % 12).sort((a, b) => a - b);
    assert.deepStrictEqual(sc.ivs.slice().sort((a, b) => a - b), rot, id + ' parent');
  }
  // the automatic choice is always on offer, in all tunes
  for (const s of E.SONGS) for (const b of E.analyze(s, 0).bars) for (const c of b.chords) {
    assert.ok(c.scale.options.includes(c.scale.id) || c.scale.options.length === 0, s.title + ' ' + c.display);
    assert.strictEqual(c.scale.id, c.scale.auto); assert.strictEqual(c.scale.picked, false);
  }
  // F7 -> Bbmaj7 resolves down a fifth: altered, played as it is (no natural 5th, both 9ths)
  assert.strictEqual(ch(plain, 1).scale.id, 'mixolydian');
  assert.strictEqual(ch(mel, 1).scale.id, 'altered');
  assert.deepStrictEqual(ch(mel, 1).scale.ivs, [0, 1, 3, 4, 6, 8, 10]);
  assert.strictEqual(ch(har, 1).scale.id, 'phrygDom');
  assert.strictEqual(ch(mel, 0).scale.id, ch(plain, 0).scale.id); // the rule only touches dominant 7ths
  // a dominant that does not resolve down a fifth: Lydian dominant (Blues for Alice bar 7, D7 -> Abm7)
  const bfa = E.analyze(E.SONGS.find((s) => s.id === 'blues-for-alice'), 0, { domRule: 'melodic' });
  const d7 = bfa.bars[6].chords.find((c) => c.display === 'D7');
  assert.strictEqual(d7.scale.id, 'lydDom');
  // the home chord of a blues stays as it was; a symbol that spells its alterations wins over the rule
  const ntt = E.analyze(E.SONGS.find((s) => s.id === 'nows-the-time'), 0, { domRule: 'melodic' });
  assert.strictEqual(ntt.bars[0].chords[0].scale.id, 'mixolydian');
  const train = E.analyze(E.SONGS.find((s) => s.id === 'take-the-a-train'), 0, { domRule: 'melodic' });
  assert.strictEqual(train.bars[2].chords[0].scale.id, 'lydDom'); // D7#11
  // a pick wins over the rule, covers every bar of that chord, and survives transposition; a wrong pick is ignored
  const occ = ch(plain, 1).occ;
  const picked = E.analyze(al, 3, { domRule: 'melodic', picks: { [occ]: 'lydDom', [ch(plain, 0).occ]: 'altered' } });
  assert.strictEqual(ch(picked, 1).scale.id, 'lydDom'); assert.strictEqual(ch(picked, 1).scale.picked, true);
  assert.strictEqual(ch(picked, 1).scale.auto, 'mixolydian');
  assert.strictEqual(ch(picked, 0).scale.id, ch(plain, 0).scale.id); // altered is not a scale for a minor 7th
  // backing: no natural 5th under an altered dominant, in the chord or the bass
  const back = E.buildBacking(mel, { from: 1, to: 1 });
  const evs = [...back.values()].flat();
  const root = ch(mel, 1).rootPc;
  assert.ok(evs.filter((e) => e.type === 'chord').every((e) => e.pitches.every((p) => (p - root + 120) % 12 !== 7)));
  assert.ok(evs.filter((e) => e.type === 'bass').every((e) => (e.pitch - root + 120) % 12 === 0));
  console.log('scales: rule, picks and options ok');
}

// ---- lead-in notes: half step below, and enclosures
{
  let lines = 0, leadIns = 0, fallbacks = 0;
  for (const s of E.SONGS) {
    const an = E.analyze(s, 0);
    const nb = an.bars.length;
    for (const approach of ['below', 'enclosure']) for (const mode of ['restart', 'connect']) for (const subdiv of ['quarter', 'eighth', 'triplet', 'sixteenth'])
      for (const [pos, span] of [[0, 4], [5, 5], [9, 4], [12, 6]]) for (const material of ['arp', 'triad']) {
        const base = { material, mode, startTone: 1, dir: 2, subdiv, pos, span };
        const L = E.generateLine(an, { from: 0, to: nb - 1 }, Object.assign({ approach }, base));
        const plain = E.generateLine(an, { from: 0, to: nb - 1 }, Object.assign({ approach: 'none' }, base));
        assert.strictEqual(L.notes.length, plain.notes.length, 'same number of notes');
        lines++;
        const tones = L.notes.map((n, i) => (n.ap ? -1 : i)).filter((i) => i >= 0);
        let seen = null;
        L.notes.forEach((n, i) => {
          assert.ok(n.f >= Math.max(0, pos - 1) && n.f <= pos + span, 'at most one fret outside the position');
          assert.strictEqual(E.TUNING[n.s] + n.f, n.pitch);
          const key = n.bar + ':' + n.ci;
          if (key !== seen) { assert.ok(!n.ap, s.title + ': every chord starts on a chord tone'); seen = key; }
          if (!n.ap) {
            const c = an.bars[n.bar].chords[n.ci];
            assert.ok((material === 'triad' ? c.triad : c.arp).includes(n.iv), 'chord tone');
            assert.strictEqual(n.cp, n.pitch);
            return;
          }
          leadIns++;
          const ti = tones.find((k) => k > i) ?? tones[0];
          const tg = L.notes[ti], tch = an.bars[tg.bar].chords[tg.ci];
          const dist = ti > i ? ti - i : L.notes.length - i + ti;
          if (n.ap === 'low' && dist === 1) { if (n.pitch !== tg.pitch - 1) fallbacks++; }
          else if (n.ap === 'up') {
            assert.ok(n.pitch > tg.pitch && n.pitch - tg.pitch <= 4 && tch.scale.ivs.includes((n.pitch - tch.rootPc + 120) % 12), 'scale step above its target');
            if (approach === 'enclosure' && dist === 2) assert.strictEqual(L.notes[i + 1 < L.notes.length ? i + 1 : 0].ap ? 'low' : 'tone', 'low');
          } else fallbacks++;
          assert.ok(Math.abs(n.pitch - tg.pitch) <= 4, 'a lead-in note stays next to its target');
        });
      }
  }
  // the textbook cases, bar 1 of Autumn Leaves (Cm7) in fifth position
  const an = E.analyze(E.SONGS.find((s) => s.id === 'autumn-leaves'), 0);
  const o = { material: 'arp', mode: 'restart', startTone: 0, dir: 1, pos: 5, span: 5 };
  const names = (L, bar) => L.notes.filter((n) => n.bar === bar).map((n) => pn(n.pitch)).join(' ');
  assert.strictEqual(names(E.generateLine(an, { from: 0, to: 0 }, Object.assign({ approach: 'below', subdiv: 'eighth' }, o)), 0), 'C3 D3 Eb3 F#3 G3 A3 Bb3 B2');
  assert.strictEqual(names(E.generateLine(an, { from: 0, to: 0 }, Object.assign({ approach: 'enclosure', subdiv: 'triplet' }, o)), 0), 'C3 F3 D3 Eb3 A3 F#3 G3 C4 A3 Bb3 D3 B2');
  // scales are left alone
  const sc = Object.assign({}, o, { material: 'scale', subdiv: 'eighth' });
  assert.deepStrictEqual(E.generateLine(an, { from: 0, to: 3 }, Object.assign({ approach: 'enclosure' }, sc)).notes.map((n) => n.pitch),
    E.generateLine(an, { from: 0, to: 3 }, Object.assign({ approach: 'none' }, sc)).notes.map((n) => n.pitch));
  console.log('lead-in notes:', lines, 'lines,', leadIns, 'lead-in notes,', fallbacks, 'fell back to another side (edge of the neck)');
}

// ---- a connected line can begin on a chosen chord tone
{
  const base = { material: 'arp', mode: 'connect', dir: 1, subdiv: 'eighth', pos: 5, span: 5, approach: 'none' };
  for (const id of ['drill-251', 'drill-m251']) {
    const an = E.analyze(E.DRILLS.find((d) => d.id === id), 0), first = an.bars[0].chords[0];
    const plain = (tone) => E.generateLine(an, { from: 0, to: 3 }, Object.assign({ startTone: tone }, base)).notes.map((n) => n.pitch);
    assert.deepStrictEqual(plain(2), plain(0), id + ': without fromTone the start tone changes nothing');
    for (let tone = 0; tone < 4; tone++) {
      const notes = E.generateLine(an, { from: 0, to: 3 }, Object.assign({ startTone: tone, fromTone: true }, base)).notes;
      assert.strictEqual(E.mod(notes[0].pitch - first.rootPc, 12), first.arp[tone], id + ': starts on tone ' + tone);
      assert.strictEqual(notes.length, 32, id + ': a note on every 8th');
      assert.ok(notes.every((n) => n.f >= 4 && n.f <= 10), id + ': stays in the position');
    }
  }
  assert.ok(E.DRILLS.some((d) => d.id === 'drill-cm6'), 'the Cm6 drill exists');
  console.log('connected lines from a chord tone ok');
}

// ---- backing rhythms
{
  const flat = (m) => [...m.entries()].flatMap(([t, evs]) => evs.map((e) => Object.assign({ t }, e)));
  for (const s of E.SONGS) {
    const an = E.analyze(s, 0), nb = an.bars.length;
    assert.ok(['swing', 'bossa', 'ballad'].includes(s.style), s.title + ' has a backing rhythm');
    for (const style of ['swing', 'bossa', 'ballad']) for (const swung of [false, true]) {
      const evs = flat(E.buildBacking(an, { from: 0, to: nb - 1 }, { style, swung }));
      assert.ok(evs.every((e) => e.t >= 0 && e.t < nb * an.ticksPerBar && e.dur > 0), s.title + ' ' + style);
      assert.ok(evs.filter((e) => e.type === 'bass').every((e) => e.pitch >= 28 && e.pitch <= 55), s.title + ' bass range');
      // every chord is heard, and the bass plays its root (or the slash bass) where it starts
      for (const b of an.bars) for (const c of b.chords) {
        const t0 = b.index * an.ticksPerBar + c.startTick;
        const here = evs.filter((e) => e.t >= t0 && e.t < t0 + c.durTicks);
        assert.ok(here.some((e) => e.type === 'chord'), s.title + ' ' + style + ' chord ' + c.display);
        const first = evs.find((e) => e.t === t0 && e.type === 'bass');
        assert.ok(first && (first.pitch - (c.bassPc != null ? c.bassPc : c.rootPc)) % 12 === 0, s.title + ' ' + style + ' root under ' + c.display);
      }
    }
  }
  const al = E.analyze(E.SONGS.find((s) => s.id === 'autumn-leaves'), 0);
  const sw = flat(E.buildBacking(al, { from: 0, to: 0 }, { style: 'swing', swung: true }));
  assert.deepStrictEqual(sw.filter((e) => e.type === 'bass').map((e) => e.t), [0, 12, 24, 36]); // four to the bar
  assert.deepStrictEqual(sw.filter((e) => e.type === 'chord').map((e) => e.t), [0, 20]);        // 1 and the swung "and" of 2
  assert.deepStrictEqual(flat(E.buildBacking(al, { from: 0, to: 0 }, { style: 'swing' })).filter((e) => e.type === 'chord').map((e) => e.t), [0, 18]);
  assert.deepStrictEqual(flat(E.buildBacking(al, { from: 0, to: 0 }, { style: 'bossa' })).filter((e) => e.type === 'chord').map((e) => e.t), [0, 18, 36]);
  const wz = flat(E.buildBacking(E.analyze(E.SONGS.find((s) => s.id === 'someday-my-prince'), 0), { from: 0, to: 0 }, { style: 'swing' }));
  assert.deepStrictEqual(wz.map((e) => e.type + e.t), ['bass0', 'chord12', 'chord24']);          // a tune in 3 is a waltz
  console.log('backing rhythms ok');
}
