/* Changes Trainer — music engine (no DOM). Chords, scales, positions, line generation. */
(function (root) {
  'use strict';

  const TPB = 12; // ticks per beat (divisible by 2, 3 and 4)
  const TUNING = [40, 45, 50, 55, 59, 64]; // E A D G B E, string 0 = low E
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const DEFAULT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const MAJOR_TONICS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const DEGREE_LABELS = ['R', 'b2', '2', 'b3', '3', '4', 'b5', '5', '#5', '6', 'b7', '7'];
  const SUBDIV = { half: 24, quarter: 12, eighth: 6, triplet: 4, sixteenth: 3 };
  const mod = (n, m) => ((n % m) + m) % m;

  const SCALES = {
    ionian: { name: 'major', ivs: [0, 2, 4, 5, 7, 9, 11] },
    dorian: { name: 'Dorian', ivs: [0, 2, 3, 5, 7, 9, 10] },
    phrygian: { name: 'Phrygian', ivs: [0, 1, 3, 5, 7, 8, 10] },
    lydian: { name: 'Lydian', ivs: [0, 2, 4, 6, 7, 9, 11] },
    mixolydian: { name: 'Mixolydian', ivs: [0, 2, 4, 5, 7, 9, 10] },
    aeolian: { name: 'natural minor', ivs: [0, 2, 3, 5, 7, 8, 10] },
    locrian: { name: 'Locrian', ivs: [0, 1, 3, 5, 6, 8, 10] },
    melMinor: { name: 'melodic minor', ivs: [0, 2, 3, 5, 7, 9, 11] },
    lydDom: { name: 'Lydian dominant', ivs: [0, 2, 4, 6, 7, 9, 10] },
    altered: { name: 'altered', ivs: [0, 1, 3, 4, 6, 8, 10] },
    phrygDom: { name: 'Phrygian dominant', ivs: [0, 1, 4, 5, 7, 8, 10] },
    mixb6: { name: 'Mixolydian b6', ivs: [0, 2, 4, 5, 7, 8, 10] },
    wholeTone: { name: 'whole tone', ivs: [0, 2, 4, 6, 8, 10] },
    dimWH: { name: 'diminished (whole-half)', ivs: [0, 2, 3, 5, 6, 8, 9, 11] },
    lydAug: { name: 'Lydian augmented', ivs: [0, 2, 4, 6, 8, 9, 11] },
    harmMinor: { name: 'harmonic minor', ivs: [0, 2, 3, 5, 7, 8, 11] },
    locrian2: { name: 'Locrian natural 2', ivs: [0, 2, 3, 5, 6, 8, 10] },
    dimHW: { name: 'diminished (half-whole)', ivs: [0, 1, 3, 4, 6, 7, 9, 10] },
  };
  // Where each mode comes from: [semitones up from the chord root to the parent's root, parent scale].
  // G altered is Ab melodic minor; G Lydian dominant is D melodic minor; G Phrygian dominant is C harmonic minor.
  const PARENTS = {
    dorian: [10, 'ionian'], phrygian: [8, 'ionian'], lydian: [7, 'ionian'], mixolydian: [5, 'ionian'],
    aeolian: [3, 'ionian'], locrian: [1, 'ionian'],
    altered: [1, 'melMinor'], lydDom: [7, 'melMinor'], mixb6: [5, 'melMinor'], locrian2: [3, 'melMinor'], lydAug: [9, 'melMinor'],
    phrygDom: [5, 'harmMinor'],
  };
  Object.keys(PARENTS).forEach((id) => { SCALES[id].parent = PARENTS[id]; });
  const MODE_BY_OFFSET = { 0: 'ionian', 2: 'dorian', 4: 'phrygian', 5: 'lydian', 7: 'mixolydian', 9: 'aeolian', 11: 'locrian' };

  /* ---------- note + chord parsing ---------- */

  function parseNoteName(str) {
    const m = /^([A-G])([#b♯♭]?)/.exec(str || '');
    if (!m) return null;
    const acc = m[2] === '♯' ? '#' : m[2] === '♭' ? 'b' : m[2];
    const pc = mod(LETTER_PC[m[1]] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0), 12);
    return { pc, len: m[0].length, name: m[1] + acc };
  }

  function parseQuality(raw) {
    let r = raw.replace(/\s+/g, '')
      .replace(/♭/g, 'b').replace(/♯/g, '#')
      .replace(/[Δ^]/g, 'maj').replace(/[øØ]/g, 'm7b5').replace(/[°º]/g, 'dim')
      .replace(/[−–]/g, '-').replace(/[(),]/g, '')
      .replace(/^h7?/, 'm7b5');
    const eat = (re) => { const m = re.exec(r); if (m) { r = r.slice(m[0].length); return m[0]; } return null; };

    let fam = 'plain';
    if (eat(/^(maj|Maj|MAJ|M(?![a-z]))/)) fam = 'maj';
    else if (eat(/^(min|mi(?!x)|m|-)/)) fam = 'min';
    else if (eat(/^(dim|o)/)) fam = 'dim';
    else if (eat(/^(aug|\+)/)) fam = 'aug';

    let minMaj = false;
    if (fam === 'min' && eat(/^(maj|Maj|M)/)) minMaj = true;

    const ext = eat(/^(6\/9|69|13|11|9|7|6|5|2|4)/);
    const flags = { sus: null, alt: false, b9: false, s9: false, s11: false, b13: false, b5: false, s5: false };
    let guard = 0;
    while (r.length && guard++ < 12) {
      if (eat(/^sus2/)) flags.sus = 2;
      else if (eat(/^sus4?/)) flags.sus = 5;
      else if (eat(/^alt/)) flags.alt = true;
      else if (eat(/^b9/)) flags.b9 = true;
      else if (eat(/^#9/)) flags.s9 = true;
      else if (eat(/^#11/) || eat(/^#4/)) flags.s11 = true;
      else if (eat(/^b13/) || eat(/^b6/)) flags.b13 = true;
      else if (eat(/^b5/)) flags.b5 = true;
      else if (eat(/^(#5|\+)/)) flags.s5 = true;
      else if (eat(/^(add)?(9|11|13|2|4|6)/)) { /* colour only */ }
      else if (eat(/^maj7/) || eat(/^7/)) { /* tolerated */ }
      else if (eat(/^\//)) { /* stray slash */ }
      else return null; // unknown text
    }

    const has7 = ext && ['7', '9', '11', '13'].includes(ext);
    const has6 = ext && ['6', '69', '6/9'].includes(ext);
    let third = 4, fifth = 7, seventh = null, kind;

    if (fam === 'maj') { kind = 'maj'; if (has7) seventh = 11; }
    else if (fam === 'min') {
      third = 3;
      if (minMaj) { seventh = 11; kind = 'minmaj'; }
      else { kind = 'min'; if (has7) seventh = 10; }
    }
    else if (fam === 'dim') { third = 3; fifth = 6; seventh = 9; kind = 'dim'; }
    else if (fam === 'aug') { fifth = 8; if (has7) { seventh = 10; kind = 'dom'; } else kind = 'aug'; }
    else { if (has7) { seventh = 10; kind = 'dom'; } else kind = 'maj'; if (ext === '5') third = null; }

    if (flags.b5) fifth = 6;
    if (flags.s5) fifth = 8;
    if (flags.sus != null) { third = flags.sus; if (kind === 'maj' || kind === 'dom') kind = 'sus'; }
    if (kind === 'min' && fifth === 6) kind = seventh === 10 ? 'hdim' : 'dim';
    if (kind === 'dim' && seventh == null) seventh = 9;
    if (kind === 'maj' && fifth === 8 && seventh == null && fam !== 'maj') kind = 'aug';

    const fourth = seventh != null ? seventh : (has6 ? 9 : null);
    const triad = [0, third, fifth].filter((v) => v != null);
    const arp = fourth != null ? triad.concat([fourth]) : triad.slice();
    return { kind, third, fifth, seventh, sixth: has6, flags, triad, arp };
  }

  function parseChord(sym) {
    const s = (sym || '').trim();
    const rootN = parseNoteName(s);
    if (!rootN) return null;
    let rest = s.slice(rootN.len);
    let bass = null;
    const slash = rest.lastIndexOf('/');
    if (slash >= 0) {
      const b = parseNoteName(rest.slice(slash + 1));
      if (b && b.len === rest.length - slash - 1) { bass = b; rest = rest.slice(0, slash); }
    }
    const q = parseQuality(rest);
    if (!q) return null;
    return Object.assign({
      sym: s, rootPc: rootN.pc, rootName: rootN.name, suffix: rest,
      bassPc: bass ? bass.pc : null, bassName: bass ? bass.name : null,
    }, q);
  }

  /* ---------- chart parsing ---------- */

  function parseChart(text) {
    const bars = [];
    const errors = [];
    const cleaned = (text || '').replace(/\r/g, '').replace(/\n+/g, ' | ').replace(/[‖\[\]:]/g, '|');
    const parts = cleaned.split('|').map((s) => s.trim()).filter((s) => s.length);
    for (const p of parts) {
      if (p === '%') {
        if (bars.length) bars.push(bars[bars.length - 1].slice());
        else errors.push('"%" repeats the bar before it, so it cannot come first.');
        continue;
      }
      const bar = [];
      for (const s of p.split(/\s+/)) {
        if (!parseChord(s)) errors.push('Bar ' + (bars.length + 1) + ': cannot read "' + s + '".');
        else bar.push(s);
      }
      if (bar.length) bars.push(bar);
    }
    return { bars, errors };
  }

  /* ---------- keys, spelling, transposition ---------- */

  function keyInfo(keyStr) {
    const n = parseNoteName(keyStr || 'C') || { pc: 0, len: 1, name: 'C' };
    const minor = /^(m|min|-)(?!aj)/.test((keyStr || '').slice(n.len).trim());
    return { pc: n.pc, minor, majorPc: minor ? mod(n.pc + 3, 12) : n.pc, name: n.name + (minor ? 'm' : '') };
  }

  // Note names for a key: diatonic notes by letter, chromatic ones as b2 b3 #4 b6 b7
  // (the leading tone, #5 of the relative major, in minor keys).
  function makeSpeller(majorPc, minor) {
    const tonic = MAJOR_TONICS[majorPc];
    const tl = LETTERS.indexOf(tonic[0]);
    const names = new Array(12).fill(null);
    const nameFor = (letterIdx, pc) => {
      const L = LETTERS[mod(letterIdx, 7)];
      const acc = mod(pc - LETTER_PC[L] + 6, 12) - 6;
      return acc === 0 ? L : acc === 1 ? L + '#' : acc === -1 ? L + 'b' : null;
    };
    MAJOR.forEach((iv, d) => { const pc = mod(majorPc + iv, 12); names[pc] = nameFor(tl + d, pc); });
    [[1, 1], [3, 2], [6, 3], [8, minor ? 4 : 5], [10, 6]].forEach(([iv, d]) => {
      const pc = mod(majorPc + iv, 12);
      let n = nameFor(tl + d, pc);
      if (!n || ['Cb', 'Fb', 'E#', 'B#'].includes(n)) n = DEFAULT_NAMES[pc];
      names[pc] = n;
    });
    return (pc) => names[mod(pc, 12)] || DEFAULT_NAMES[mod(pc, 12)];
  }

  /* ---------- scale choice ---------- */

  function fixedScale(c) {
    const f = c.flags;
    if (c.kind === 'dom') {
      if (f.alt || f.s9 || (f.b9 && c.fifth !== 7)) return 'altered';
      if (f.b9) return 'phrygDom';
      if (f.b13) return 'mixb6';
      if (f.s11 || c.fifth === 6) return 'lydDom';
      if (c.fifth === 8) return 'wholeTone';
      return null;
    }
    if (c.kind === 'maj') {
      if (c.fifth === 8) return 'lydAug';
      if (f.s11 || c.fifth === 6) return 'lydian';
      return null;
    }
    if (c.kind === 'minmaj') return 'melMinor';
    if (c.kind === 'dim') return 'dimWH';
    if (c.kind === 'aug') return 'wholeTone';
    if (c.kind === 'sus') return 'mixolydian';
    return null;
  }

  const fitsKey = (ch, k) => ch.arp.every((iv) => MAJOR.includes(mod(ch.rootPc + iv - k, 12)));

  function keyFitMode(i, occs, songMajorPc) {
    const c = occs[i];
    const n = occs.length;
    const defKey = c.kind === 'maj' ? c.rootPc : c.kind === 'min' ? mod(c.rootPc - 2, 12) : mod(c.rootPc + 1, 12);
    let best = null;
    for (let k = 0; k < 12; k++) {
      if (!fitsKey(c, k)) continue;
      if (c.sixth && c.kind === 'maj' && mod(c.rootPc - k, 12) === 7) continue; // a 6 chord is a tonic sound, not a V
      let score = 3;
      for (const [off, w] of [[-2, 1], [-1, 2], [1, 2], [2, 1]]) {
        if (n <= Math.abs(off)) continue;
        const o = occs[mod(i + off, n)];
        if (o !== c && fitsKey(o, k)) score += w;
      }
      if (c.kind === 'maj' && c.rootPc === songMajorPc && k === songMajorPc) score += 2; // home chord leans home
      const pri = (k === defKey ? 2 : 0) + (k === songMajorPc ? 1 : 0);
      if (!best || score > best.score || (score === best.score && pri > best.pri)) best = { k, score, pri };
    }
    return best ? MODE_BY_OFFSET[mod(c.rootPc - best.k, 12)] : null;
  }

  function chooseScaleId(i, occs, songMajorPc, tonic) {
    const c = occs[i];
    const n = occs.length;
    const fixed = fixedScale(c);
    if (fixed) return fixed;
    if (c.kind === 'dom') {
      if (n > 1) {
        const prev = occs[mod(i - 1, n)], next = occs[mod(i + 1, n)], next2 = occs[mod(i + 2, n)];
        const up = (a, b) => mod(b.rootPc - a.rootPc, 12);
        if (prev.kind === 'hdim' && up(c, prev) === 7) return 'phrygDom';
        const toMinor = (next.kind === 'min' || next.kind === 'minmaj') && up(c, next) === 5;
        const nextIsTwo = next.seventh === 10 && next2.kind === 'dom' && up(next, next2) === 5;
        if (toMinor && !nextIsTwo) return 'phrygDom';
        const prevIsOwnTwo = (prev.kind === 'min' || prev.kind === 'hdim') && up(c, prev) === 7;
        if (up(next, c) === 1 && !prevIsOwnTwo) return 'lydDom';
      }
      return 'mixolydian';
    }
    if (c.kind === 'maj' || c.kind === 'min' || c.kind === 'hdim') {
      const m = keyFitMode(i, occs, songMajorPc);
      if (c.kind === 'min' && tonic && c.rootPc === tonic.pc) {
        if (c.sixth || !tonic.minor) return 'dorian';
        return m === 'dorian' ? 'dorian' : 'aeolian';
      }
      if (m === 'phrygian' && n > 1) {
        const prev = occs[mod(i - 1, n)];
        if (prev.kind === 'dom' && mod(prev.rootPc - c.rootPc, 12) === 7) return 'aeolian'; // arrived at from its own V7
      }
      if (m) return m;
    }
    return c.kind === 'min' ? 'dorian' : c.kind === 'hdim' ? 'locrian' : 'ionian';
  }

  // The scales worth offering on one chord, most usual first. The automatic choice is always among them.
  function scaleOptions(c, autoId) {
    let ids;
    if (c.kind === 'dom') ids = ['mixolydian', 'lydDom', 'altered', 'phrygDom', 'mixb6', 'dimHW', 'wholeTone'];
    else if (c.kind === 'maj') ids = c.fifth === 8 ? ['lydAug', 'ionian', 'lydian'] : ['ionian', 'lydian'];
    else if (c.kind === 'min') ids = ['dorian', 'aeolian', 'phrygian', 'melMinor', 'harmMinor'];
    else if (c.kind === 'minmaj') ids = ['melMinor', 'harmMinor'];
    else if (c.kind === 'hdim') ids = ['locrian', 'locrian2'];
    else if (c.kind === 'aug') ids = ['wholeTone', 'lydAug'];
    else ids = [];
    if (autoId && !ids.includes(autoId)) ids = [autoId].concat(ids);
    return ids;
  }

  /*
   * A rule for dominant 7ths whose symbol does not already spell out its alterations.
   *   'melodic'  : altered when it resolves down a fifth, Lydian dominant when it does not
   *   'harmonic' : Phrygian dominant (harmonic minor of the chord it resolves to) when it resolves down a fifth
   * Returns null where the rule leaves the chord alone.
   */
  function ruleScale(i, occs, tonic, rule) {
    const c = occs[i];
    if ((rule !== 'melodic' && rule !== 'harmonic') || c.kind !== 'dom' || fixedScale(c)) return null;
    const n = occs.length;
    let j = 1;
    while (j < n && occs[mod(i + j, n)].kind === 'dom' && occs[mod(i + j, n)].rootPc === c.rootPc) j++; // G7 G7b9 counts as one G7
    const next = occs[mod(i + j, n)];
    const resolves = n > 1 && mod(next.rootPc - c.rootPc, 12) === 5;
    const prev = occs[mod(i - 1, n)];
    const ownTwo = n > 1 && (prev.kind === 'min' || prev.kind === 'hdim') && mod(prev.rootPc - c.rootPc, 12) === 7;
    // the home chord of a blues is a dominant 7th that is not on its way anywhere
    if (tonic && !tonic.minor && c.rootPc === tonic.pc && !ownTwo) return null;
    if (rule === 'harmonic') return resolves ? 'phrygDom' : null;
    const natural = /(^|[^b#])(9|13)/.test(c.suffix); // G9 and G13 ask for a natural 9 or 13, which altered does not have
    if (resolves) return natural ? null : 'altered';
    return 'lydDom';
  }

  /* ---------- analysis: song -> bars of timed, transposed chords with scales ---------- */

  /*
   * opts.domRule: 'chart' (default) | 'melodic' | 'harmonic', see ruleScale.
   * opts.picks: { occ index: scale id } chosen by hand. A pick wins over the rule, the rule over the automatic choice.
   * Each chord gets scale = { id, name, ivs, auto, picked, options } and occ, the index picks are keyed by.
   */
  function analyze(song, transpose, opts) {
    const parsed = parseChart(song.chart);
    const key = keyInfo(song.key);
    const tr = mod(transpose || 0, 12);
    const majorPc = mod(key.majorPc + tr, 12);
    const spell = makeSpeller(majorPc, key.minor);
    const bpb = song.beatsPerBar || 4;
    const ticksPerBar = bpb * TPB;
    const bars = [];
    const flat = [];

    parsed.bars.forEach((syms, bi) => {
      const n = syms.length;
      let durs;
      if (n <= bpb) {
        const base = Math.floor(bpb / n), rem = bpb - base * n;
        durs = syms.map((_, i) => (base + (i < rem ? 1 : 0)) * TPB);
      } else {
        const d = Math.floor(ticksPerBar / n);
        durs = syms.map(() => d);
        durs[n - 1] = ticksPerBar - d * (n - 1);
      }
      let t = 0;
      const chords = syms.map((sym, i) => {
        const c = parseChord(sym);
        c.rootPc = mod(c.rootPc + tr, 12);
        if (c.bassPc != null) c.bassPc = mod(c.bassPc + tr, 12);
        if (tr !== 0) {
          c.rootName = spell(c.rootPc);
          if (c.bassPc != null) c.bassName = spell(c.bassPc);
        }
        c.display = c.rootName + c.suffix + (c.bassName ? '/' + c.bassName : '');
        c.bar = bi; c.index = i; c.startTick = t; c.durTicks = durs[i];
        t += durs[i];
        flat.push(c);
        return c;
      });
      bars.push({ index: bi, chords });
    });

    // After transposing, keep ii-V root motion a letter-fourth apart (C#m7 F#7, not Dbm7 F#7).
    if (tr !== 0) {
      const ENH = { 1: ['C#', 'Db'], 3: ['D#', 'Eb'], 6: ['F#', 'Gb'], 8: ['G#', 'Ab'], 10: ['A#', 'Bb'] };
      const letterGap = (a, b) => mod(LETTERS.indexOf(b[0]) - LETTERS.indexOf(a[0]), 7);
      for (let i = flat.length - 2; i >= 0; i--) {
        const c = flat[i], nx = flat[i + 1];
        if (mod(nx.rootPc - c.rootPc, 12) !== 5 || !ENH[c.rootPc]) continue;
        if (letterGap(c.rootName, nx.rootName) === 3) continue;
        const alt = ENH[c.rootPc].find((nm) => nm !== c.rootName);
        if (alt && letterGap(alt, nx.rootName) === 3) {
          c.rootName = alt;
          c.display = c.rootName + c.suffix + (c.bassName ? '/' + c.bassName : '');
        }
      }
    }

    // Group consecutive identical chords so "four bars of Cm7" counts once as harmonic context.
    const occs = [];
    flat.forEach((c) => {
      const last = occs[occs.length - 1];
      if (last && last.rootPc === c.rootPc && last.suffix === c.suffix) c.occ = occs.length - 1;
      else { occs.push(c); c.occ = occs.length - 1; }
    });
    const tonic = { pc: mod(key.pc + tr, 12), minor: key.minor };
    const o = opts || {};
    const picks = o.picks && typeof o.picks === 'object' ? o.picks : {};
    const occScale = occs.map((c, i) => {
      const auto = chooseScaleId(i, occs, majorPc, tonic);
      const ruled = ruleScale(i, occs, tonic, o.domRule);
      const options = scaleOptions(c, auto);
      const pick = options.includes(picks[i]) ? picks[i] : null;
      return { auto, options, picked: !!pick, id: pick || ruled || auto };
    });
    flat.forEach((c) => {
      const os = occScale[c.occ];
      const sc = SCALES[os.id];
      const ivs = sc.ivs.slice();
      // The automatic scale is stretched to hold every chord tone. A scale asked for by hand or by rule is
      // played as it is: altered has no natural 5th even when the chord symbol is a plain G7.
      if (os.id === os.auto) c.arp.forEach((iv) => { if (!ivs.includes(iv)) ivs.push(iv); });
      ivs.sort((a, b) => a - b);
      c.scale = { id: os.id, name: sc.name, ivs, auto: os.auto, picked: os.picked, options: os.options };
    });

    const keyPc = mod(key.pc + tr, 12);
    return {
      bars, errors: parsed.errors, beatsPerBar: bpb, ticksPerBar, spell,
      keyName: (tr === 0 ? key.name.replace(/m$/, '') : spell(keyPc)) + (key.minor ? 'm' : ''),
    };
  }

  function keyNameFor(song, transpose) {
    const key = keyInfo(song.key);
    const tr = mod(transpose || 0, 12);
    if (tr === 0) return key.name;
    return makeSpeller(mod(key.majorPc + tr, 12), key.minor)(mod(key.pc + tr, 12)) + (key.minor ? 'm' : '');
  }

  /* ---------- positions ---------- */

  // Every pitch reachable in the fret window -> one string/fret (lower fret wins when two strings offer it).
  function positionMap(pos, span) {
    const map = new Map();
    for (let s = 0; s < 6; s++) {
      for (let f = pos; f < pos + span; f++) {
        const p = TUNING[s] + f;
        const cur = map.get(p);
        if (!cur || f < cur.f) map.set(p, { s, f });
      }
    }
    return map;
  }

  // 'tone' is one note of the chord: tone 0 the root, 1 the 3rd, 2 the 5th, 3 the 7th (the root again on a triad).
  function materialIvs(ch, material, tone) {
    if (material === 'tone') return [ch.arp[tone] != null ? ch.arp[tone] : ch.arp[0]];
    if (material === 'triad') return ch.triad;
    if (material === 'scale') return ch.scale.ivs;
    return ch.arp;
  }

  function availPitches(ch, material, pmap, tone) {
    const pcs = new Set(materialIvs(ch, material, tone).map((iv) => mod(ch.rootPc + iv, 12)));
    return Array.from(pmap.keys()).filter((p) => pcs.has(mod(p, 12))).sort((a, b) => a - b);
  }

  // Dots to draw on the fretboard for one chord.
  function chordDots(ch, material, pos, span, tone) {
    const pmap = positionMap(pos, span);
    const arpSet = new Set(ch.arp);
    return availPitches(ch, material, pmap, tone).map((p) => {
      const loc = pmap.get(p);
      const iv = mod(p - ch.rootPc, 12);
      return { pitch: p, s: loc.s, f: loc.f, iv, root: iv === 0, chordTone: arpSet.has(iv) };
    });
  }

  /* ---------- line generation ---------- */

  function chordIndexAt(bar, t) {
    for (let i = bar.chords.length - 1; i >= 0; i--) if (t >= bar.chords[i].startTick) return i;
    return 0;
  }

  function stepFrom(avail, pitch, dir) {
    if (dir > 0) { for (let i = 0; i < avail.length; i++) if (avail[i] > pitch) return avail[i]; }
    else { for (let i = avail.length - 1; i >= 0; i--) if (avail[i] < pitch) return avail[i]; }
    return null;
  }

  // Where to play a note that may sit just outside the position: inside it if it is there, otherwise one fret
  // below or above the window, on the string nearest to the note it leads to.
  function locate(pitch, pmap, pos, span, nearS) {
    const hit = pmap.get(pitch);
    if (hit) return hit;
    const lo = Math.max(0, pos - 1), hi = pos + span;
    let best = null;
    for (let s = 0; s < 6; s++) {
      const f = pitch - TUNING[s];
      if (f < lo || f > hi) continue;
      const cost = Math.abs(s - nearS);
      if (!best || cost < best.cost) best = { s, f, cost };
    }
    return best ? { s: best.s, f: best.f } : null;
  }

  // The next note of the chord's scale above a pitch.
  function scaleStepAbove(ch, pitch) {
    for (let d = 1; d <= 4; d++) if (ch.scale.ivs.includes(mod(pitch + d - ch.rootPc, 12))) return pitch + d;
    return pitch + 2;
  }

  /*
   * opts: { material: 'arp'|'triad'|'scale', mode: 'restart'|'connect', startTone: 0..3,
   *         dir: 1|-1|2|-2, subdiv: 'whole'|'half'|'quarter'|'eighth'|'triplet'|'sixteenth', pos, span,
   *         approach: 'none'|'below'|'enclosure', fromTone }
   * fromTone: a connected line begins on the start tone of its first chord, not on the lowest (or highest) note in the position.
   * range: { from, to } bar indices, inclusive. state carries the connected line across choruses.
   *
   * approach (arpeggios and triads only) leads into every chord tone:
   *   'below'     : chord tone, then the half step below the next chord tone
   *   'enclosure' : chord tone, then the scale step above the next chord tone, then the half step below it
   * Every chord starts on a chord tone; the notes before a change lead into the first tone of the new chord.
   * Lead-in notes carry ap: 'low' | 'up'. Every note carries cp, the chord tone the line last landed on.
   */
  function generateLine(an, range, opts, state) {
    const pmap = positionMap(opts.pos, opts.span);
    const step = opts.subdiv === 'whole' ? an.ticksPerBar : SUBDIV[opts.subdiv];
    const group = opts.material === 'scale' ? 1 : opts.approach === 'below' ? 2 : opts.approach === 'enclosure' ? 3 : 1;
    const notes = [];
    const chordOf = []; // the chord sounding under each note
    // dir: 1 up, -1 down, 2 up on one chord then down on the next, -2 the reverse
    const baseDir = opts.dir < 0 ? -1 : 1;
    const alternate = Math.abs(opts.dir) === 2;
    const st = state ? { pitch: state.pitch, dir: state.dir } : { pitch: null, dir: baseDir };
    const cache = new Map();
    let seg = null, segCount = 0;
    // connected + alternating: every chord slot has a heading; the next slot takes the opposite one
    let slotKey = null;
    let slotDir = state ? (state.slot != null ? state.slot : state.dir) : -baseDir; // heading of the slot before this range
    let hereKey = null, hereAt = 0; // which chord we are in, and how many notes into it
    let lastTone = null;

    for (let b = range.from; b <= range.to; b++) {
      const bar = an.bars[b];
      for (let t = 0; t < an.ticksPerBar; t += step) {
        const ci = chordIndexAt(bar, t);
        const ch = bar.chords[ci];
        let avail = cache.get(ch);
        if (!avail) { avail = availPitches(ch, opts.material, pmap, opts.startTone); cache.set(ch, avail); }
        if (!avail.length) continue;
        const key = b + ':' + ci;
        if (key !== hereKey) { hereKey = key; hereAt = 0; } else hereAt++;
        const tick = (b - range.from) * an.ticksPerBar + t;

        if (group > 1 && hereAt % group !== 0 && lastTone) { // a lead-in note, filled in below once its target is known
          notes.push({ tick, dur: step, pitch: 0, s: 0, f: 0, iv: 0, bar: b, ci, d: lastTone.d, sd: lastTone.sd, cp: lastTone.pitch, ap: 'low' });
          chordOf.push(ch);
          continue;
        }
        let pitch;

        if (opts.mode === 'connect') {
          if (key !== slotKey) {
            slotKey = key;
            slotDir = -slotDir;
            if (alternate) st.dir = slotDir; // turn round for the new chord; edges of the position still turn it too
          }
          if (st.pitch == null) {
            pitch = st.dir > 0 ? avail[0] : avail[avail.length - 1];
            if (opts.fromTone) { // begin on the chosen chord tone (the lowest one going up) instead of at the edge of the position
              const pc = mod(ch.rootPc + (ch.arp[opts.startTone] != null ? ch.arp[opts.startTone] : 0), 12);
              const cands = avail.filter((p) => mod(p, 12) === pc);
              if (cands.length) pitch = st.dir > 0 ? cands[0] : cands[cands.length - 1];
            }
          } else {
            pitch = stepFrom(avail, st.pitch, st.dir);
            if (pitch == null) { st.dir = -st.dir; pitch = stepFrom(avail, st.pitch, st.dir); }
            if (pitch == null) pitch = avail[0];
          }
          st.pitch = pitch;
        } else {
          if (!seg || seg.key !== key) {
            let pc = mod(ch.rootPc + (ch.arp[opts.startTone] != null ? ch.arp[opts.startTone] : 0), 12);
            let cands = avail.filter((p) => mod(p, 12) === pc);
            if (!cands.length) cands = avail.filter((p) => mod(p, 12) === ch.rootPc);
            const dir = alternate && segCount % 2 === 1 ? -baseDir : baseDir;
            segCount++;
            let idx;
            if (cands.length) idx = avail.indexOf(dir > 0 ? cands[0] : cands[cands.length - 1]);
            else idx = dir > 0 ? 0 : avail.length - 1;
            seg = { key, idx, dir };
          } else {
            let ni = seg.idx + seg.dir;
            if (ni < 0 || ni >= avail.length) { seg.dir = -seg.dir; ni = seg.idx + seg.dir; }
            if (ni < 0 || ni >= avail.length) ni = seg.idx;
            seg.idx = ni;
          }
          pitch = avail[seg.idx];
        }

        const loc = pmap.get(pitch);
        lastTone = {
          tick, dur: step, pitch,
          s: loc.s, f: loc.f, iv: mod(pitch - ch.rootPc, 12), bar: b, ci,
          d: opts.mode === 'connect' ? st.dir : seg.dir,
          sd: opts.mode === 'connect' ? slotDir : seg.dir,
          cp: pitch,
        };
        notes.push(lastTone);
        chordOf.push(ch);
      }
    }

    if (group > 1) {
      // Walk back from the end so each lead-in note knows the chord tone it leads to and how far away it is.
      // The last ones in the range lead round to the first chord tone again.
      let target = notes.findIndex((n) => !n.ap), dist = 0;
      const first = target;
      for (let i = notes.length - 1; i >= 0 && first >= 0; i--) {
        const n = notes[i];
        if (!n.ap) { target = i; dist = 0; continue; }
        dist = target > i ? target - i : notes.length - i + first;
        const tg = notes[target], tch = chordOf[target];
        const tries = dist >= 2 && group === 3
          ? [['up', scaleStepAbove(tch, tg.pitch)], ['low', tg.pitch - 2]]   // no room above: two half steps from below
          : [['low', tg.pitch - 1], ['up', scaleStepAbove(tch, tg.pitch)]];  // below the lowest note: come from above
        let done = false;
        for (const [kind, p] of tries) {
          const loc = locate(p, pmap, opts.pos, opts.span, tg.s);
          if (!loc) continue;
          n.pitch = p; n.s = loc.s; n.f = loc.f; n.ap = kind; done = true;
          break;
        }
        if (!done) { n.pitch = tg.pitch; n.s = tg.s; n.f = tg.f; n.ap = 'low'; }
        n.iv = mod(n.pitch - chordOf[i].rootPc, 12);
      }
    }
    return { notes, endState: st };
  }

  /* ---------- backing track events ---------- */

  const lowestAtOrAbove = (pc, floor) => floor + mod(pc - floor, 12);

  /*
   * opts.style: 'ballad' (default: one long chord, bass on the root and the fifth)
   *             'swing'  (walking bass in quarter notes, chords on 1 and the "and" of 2)
   *             'bossa'  (bass on root and fifth with pick-ups, chords in a 3-3-2 pattern, straight 8ths)
   * A tune in 3 is played as a waltz for swing and bossa: bass on 1, chords on 2 and 3.
   * opts.swung: the "and" of a beat falls on the last triplet (swing style only).
   */
  function buildBacking(an, range, opts) {
    const style = (opts && opts.style) || 'ballad';
    const and = opts && opts.swung ? 8 : 6;
    const events = new Map(); // tick -> [{type, ...}]
    const add = (tick, ev) => { if (!events.has(tick)) events.set(tick, []); events.get(tick).push(ev); };
    const list = [];
    for (let b = range.from; b <= range.to; b++) {
      for (const ch of an.bars[b].chords) list.push({ ch, t0: (b - range.from) * an.ticksPerBar + ch.startTick });
    }
    const bassOf = (ch) => lowestAtOrAbove(ch.bassPc != null ? ch.bassPc : ch.rootPc, 33); // A1 and up, so it survives laptop speakers
    list.forEach(({ ch, t0 }, i) => {
      const has5 = !ch.scale || ch.scale.ivs.includes(ch.fifth); // altered and whole tone have no natural 5th
      const tones = (ch.arp.length >= 4 ? ch.arp.slice(1) : ch.arp).filter((iv) => has5 || iv !== ch.fifth);
      const pitches = tones.map((iv) => lowestAtOrAbove(mod(ch.rootPc + iv, 12), 52)).sort((a, c) => a - c);
      const chord = (tick, dur) => add(tick, { type: 'chord', pitches, dur });
      const low = (tick, pitch, dur) => add(tick, { type: 'bass', pitch, dur });
      const bass = bassOf(ch);
      const fifth = ch.bassPc != null || !has5 ? bass : (bass + ch.fifth <= 47 ? bass + ch.fifth : bass + ch.fifth - 12);
      const beats = Math.floor(ch.durTicks / TPB);

      if (style !== 'ballad' && an.beatsPerBar === 3) { // waltz
        low(t0, bass, ch.durTicks);
        if (beats < 2) chord(t0, ch.durTicks);
        for (let k = 1; k < beats; k++) chord(t0 + k * TPB, TPB - 2);
      } else if (style === 'swing' && beats >= 1) {
        const above = (iv) => lowestAtOrAbove(mod(ch.rootPc + iv, 12), bass + 1);
        const mid = [above(ch.third != null ? ch.third : 5), above(has5 ? ch.fifth : (ch.seventh != null ? ch.seventh : 10))];
        const nextBass = bassOf(list[(i + 1) % list.length].ch);
        let prev = bass;
        for (let k = 0; k < beats; k++) {
          let p;
          if (k === 0) p = bass;
          else if (k === beats - 1) p = nextBass === bass ? fifth : (prev <= nextBass ? nextBass - 1 : nextBass + 1); // lead into the next root by a half step
          else p = mid[(k - 1) % 2];
          low(t0 + k * TPB, p, TPB);
          prev = p;
        }
        chord(t0, TPB + 3);
        if (beats >= 2) chord(t0 + TPB + and, TPB - 2);
      } else if (style === 'bossa' && beats >= 2) {
        low(t0, bass, 18); low(t0 + 18, fifth, 6);
        chord(t0, 15); chord(t0 + 18, beats >= 4 ? 15 : 6);
        if (beats >= 4) { low(t0 + 24, fifth, 18); low(t0 + 42, bass, 6); chord(t0 + 36, 10); }
      } else {
        chord(t0, ch.durTicks);
        if (ch.durTicks >= 4 * TPB) { low(t0, bass, 2 * TPB); low(t0 + 2 * TPB, fifth, 2 * TPB); }
        else low(t0, bass, ch.durTicks);
      }
    });
    return events;
  }

  /* ---------- listening: pitch detection and scoring ---------- */

  const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);
  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const DET_LAG = 0.03; // a new note shows up this long after it starts, measured from the end of the frame
  let yinScratch = null;

  /*
   * YIN pitch detector for one mono frame. Returns { freq, clarity (0..1), rms, probe }.
   * freq 0 = no clear single pitch. probe(midi) answers a narrower question that survives other
   * strings still ringing: "is this particular note sounding?" It is only valid until the next call.
   */
  function detectPitch(buf, sampleRate, minHz, maxHz) {
    const n = buf.length;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / n);
    if (rms < 1e-4) return { freq: 0, clarity: 0, rms, probe: () => false };
    const tauMin = Math.max(2, Math.floor(sampleRate / (maxHz || 1150)));
    const tauMax = Math.min(Math.floor(sampleRate / (minHz || 72)), (n >> 1) - 1);
    const W = n - tauMax;
    if (!yinScratch || yinScratch.length < tauMax + 2) yinScratch = new Float32Array(tauMax + 2);
    const d = yinScratch;
    let running = 0;
    d[0] = 1;
    for (let tau = 1; tau <= tauMax; tau++) {
      let acc = 0;
      for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; acc += x * x; }
      running += acc;
      d[tau] = running > 0 ? (acc * tau) / running : 1;
    }
    const at = (tau) => {
      if (tau < 1 || tau >= tauMax) return 1;
      const i = Math.floor(tau), f = tau - i;
      return d[i] * (1 - f) + d[i + 1] * f;
    };
    const probe = (midi) => {
      const t0 = sampleRate / midiToFreq(midi);
      if (t0 >= tauMax - 1 || t0 < 3) return false;
      let v = 1;
      for (let c = -30; c <= 30; c += 15) v = Math.min(v, at(t0 * Math.pow(2, -c / 1200)));
      // periodic at this note's period, and more so than a semitone either side
      return v < 0.45 && v < 0.9 * at(t0 * Math.pow(2, 1 / 12)) && v < 0.9 * at(t0 * Math.pow(2, -1 / 12));
    };

    let best = -1;
    for (let tau = tauMin; tau < tauMax; tau++) {
      if (d[tau] < 0.15) {
        while (tau + 1 < tauMax && d[tau + 1] < d[tau]) tau++;
        best = tau;
        break;
      }
    }
    if (best < 0) {
      let m = tauMin;
      for (let tau = tauMin + 1; tau < tauMax; tau++) if (d[tau] < d[m]) m = tau;
      if (d[m] > 0.3) return { freq: 0, clarity: 1 - Math.min(1, d[m]), rms, probe };
      best = m;
    }
    let tau = best;
    if (best > 1 && best < tauMax - 1) {
      const y0 = d[best - 1], y1 = d[best], y2 = d[best + 1];
      const den = y0 - 2 * y1 + y2;
      if (den !== 0) tau = best + (y0 - y2) / (2 * den);
    }
    return { freq: sampleRate / tau, clarity: 1 - Math.min(1, d[best]), rms, probe };
  }

  /*
   * Judges expected notes against what the microphone hears.
   * pushFrame(frameEndTime, detectPitch result) once per analysis frame; expect(note) as notes are scheduled;
   * advance(now) returns verdicts for notes whose time has passed.
   * latency = how long after a note is due the player's sound reaches the detector.
   * Verdict: { ...note, result: 'ok' | 'off' | 'wrong' | 'missed', offset (s, + = late) | null, heard (midi) | null }
   */
  function createScorer(opts) {
    const o = opts || {};
    const st = { latency: o.latency || 0, floor: o.floor || 0.005, pending: [], events: [], cur: null, cand: null, lastPitchT: -1 };
    const same = (m, p) => m === p || Math.abs(m - p) === 12; // octave slips are the detector's, not the player's
    const span = (nt) => ({
      due: nt.time + st.latency,
      early: Math.min(0.4 * nt.dur, 0.15),
      late: Math.min(0.5 * nt.dur, 0.2),
      tol: Math.max(0.035, Math.min(0.25 * nt.dur, 0.08)),
    });

    function pushFrame(frameEnd, r) {
      const t = frameEnd - DET_LAG;
      const loud = r.rms > st.floor;
      const midi = loud && r.freq > 0 && r.clarity > 0.85 ? Math.round(freqToMidi(r.freq)) : null;

      // free-running note-on events (used for calibration and for naming a wrong note)
      if (midi == null) { st.cand = null; if (st.cur != null && t - st.lastPitchT > 0.05) st.cur = null; }
      else {
        st.lastPitchT = t;
        if (midi !== st.cur) {
          if (st.cand && st.cand.midi === midi) { st.cur = midi; st.events.push({ t: st.cand.t, midi }); st.cand = null; }
          else st.cand = { midi, t };
        } else {
          const quiet = Math.min(st.rmsA || 0, st.rmsB || 0); // the same note struck again
          const last = st.events.length ? st.events[st.events.length - 1].t : -1;
          if (quiet > 0 && r.rms > 1.5 * quiet && t - last > 0.15) st.events.push({ t, midi });
        }
      }
      while (st.events.length && st.events[0].t < t - 6) st.events.shift();
      st.prevRms = Math.min(st.rmsA || 0, st.rmsB || 0); // quieter of the last two frames

      // each expected note watches for itself
      for (const nt of st.pending) {
        const w = span(nt);
        if (t < w.due - w.early || t > w.due + Math.max(w.late, nt.dur * 0.9)) continue;
        // A clear different pitch outranks the probe, which an older ringing note can satisfy.
        const other = midi != null && !same(midi, nt.pitch);
        const loose = loud && ((midi != null && same(midi, nt.pitch)) || r.probe(nt.pitch)); // for timing
        const here = loose && !other;                                                        // for the verdict
        // First frame where it starts to sound: it was absent a frame ago, or the level jumps (a fresh
        // attack over an older note that already contains this pitch as an overtone or octave).
        const attack = st.prevRms > 0 && r.rms > 1.25 * st.prevRms;
        if (loose && nt._first == null && (nt._was === false || attack)) nt._first = t;
        nt._was = loose;
        if (t >= w.due) {
          nt._frames = (nt._frames || 0) + 1;
          if (here) nt._seen = (nt._seen || 0) + 1;
          else if (other) { nt._miss = (nt._miss || 0) + 1; nt._other = nt._other || new Map(); nt._other.set(midi, (nt._other.get(midi) || 0) + 1); }
        }
      }
      st.rmsA = st.rmsB; st.rmsB = r.rms;
      return midi;
    }

    function judge(nt) {
      const w = span(nt);
      const base = { idx: nt.idx, chorus: nt.chorus, time: nt.time, dur: nt.dur, pitch: nt.pitch };
      let heard = null, top = 1;
      if (nt._other) nt._other.forEach((c, m) => { if (c > top) { top = c; heard = m; } });
      const seen = nt._seen || 0, miss = nt._miss || 0;
      if (miss > 2 * seen + 2 && heard != null) return Object.assign(base, { result: 'wrong', offset: null, heard }); // mostly another note
      if (nt._first != null && seen >= 2) { // it started somewhere in its slot: right note, timing as measured
        const offset = nt._first - w.due;
        return Object.assign(base, { result: Math.abs(offset) <= w.tol ? 'ok' : 'off', offset, heard: nt.pitch });
      }
      if (nt._frames && seen / nt._frames >= 0.4) return Object.assign(base, { result: 'ok', offset: null, heard: nt.pitch });
      return Object.assign(base, { result: heard != null ? 'wrong' : 'missed', offset: null, heard });
    }

    return {
      pushFrame,
      expect(nt) { st.pending.push(Object.assign({}, nt)); },
      advance(now) {
        const out = [];
        while (st.pending.length) {
          const nt = st.pending[0];
          const w = span(nt);
          if (now - DET_LAG < w.due + Math.max(w.late, nt.dur * 0.9) + 0.03) break;
          st.pending.shift();
          out.push(judge(nt));
        }
        return out;
      },
      clear() { st.pending.length = 0; },
      setLatency(v) { st.latency = v; },
      eventsBetween(a, b) { return st.events.filter((e) => e.t >= a && e.t <= b); },
    };
  }

  /* ---------- built-in tunes ---------- */

  const SONGS = [
    { id: 'autumn-leaves', title: 'Autumn Leaves', key: 'Gm', beatsPerBar: 4, chart:
      'Cm7 | F7 | Bbmaj7 | Ebmaj7 | Am7b5 | D7 | Gm6 | %\n' +
      'Cm7 | F7 | Bbmaj7 | Ebmaj7 | Am7b5 | D7 | Gm6 | %\n' +
      'Am7b5 | D7 | Gm6 | % | Cm7 | F7 | Bbmaj7 | Ebmaj7\n' +
      'Am7b5 | D7 | Gm7 C7 | Fm7 Bb7 | Ebmaj7 | Am7b5 D7 | Gm6 | %' },
    { id: 'blue-bossa', title: 'Blue Bossa', key: 'Cm', beatsPerBar: 4, chart:
      'Cm7 | % | Fm7 | % | Dm7b5 | G7 | Cm7 | %\n' +
      'Ebm7 | Ab7 | Dbmaj7 | % | Dm7b5 | G7 | Cm7 | Dm7b5 G7' },
    { id: 'so-what', title: 'So What', key: 'Dm', beatsPerBar: 4, chart:
      'Dm7 | % | % | % | % | % | % | %\n' +
      'Dm7 | % | % | % | % | % | % | %\n' +
      'Ebm7 | % | % | % | % | % | % | %\n' +
      'Dm7 | % | % | % | % | % | % | %' },
    { id: 'how-high-the-moon', title: 'How High the Moon', key: 'G', beatsPerBar: 4, chart:
      'Gmaj7 | % | Gm7 | C7 | Fmaj7 | % | Fm7 | Bb7\n' +
      'Ebmaj7 | Am7b5 D7 | Gm6 | Am7b5 D7 | Gmaj7 | Am7 D7 | Bm7 Bb7 | Am7 D7\n' +
      'Gmaj7 | % | Gm7 | C7 | Fmaj7 | % | Fm7 | Bb7\n' +
      'Ebmaj7 | Am7b5 D7 | Gmaj7 | Am7 D7 | Bm7 Bb7 | Am7 D7 | G6 | Am7 D7' },
    { id: 'all-the-things', title: 'All the Things You Are', key: 'Ab', beatsPerBar: 4, chart:
      'Fm7 | Bbm7 | Eb7 | Abmaj7 | Dbmaj7 | Dm7 G7 | Cmaj7 | %\n' +
      'Cm7 | Fm7 | Bb7 | Ebmaj7 | Abmaj7 | Am7 D7 | Gmaj7 | %\n' +
      'Am7 | D7 | Gmaj7 | % | F#m7 | B7 | Emaj7 | C7#5\n' +
      'Fm7 | Bbm7 | Eb7 | Abmaj7 | Dbmaj7 | Dbm7 | Cm7 | Bdim7\n' +
      'Bbm7 | Eb7 | Abmaj7 | Gm7b5 C7' },
    { id: 'blues-for-alice', title: 'Blues for Alice', key: 'F', beatsPerBar: 4, chart:
      'Fmaj7 | Em7b5 A7 | Dm7 G7 | Cm7 F7\n' +
      'Bb7 | Bbm7 Eb7 | Am7 D7 | Abm7 Db7\n' +
      'Gm7 | C7 | F6 Dm7 | Gm7 C7' },
    { id: 'st-thomas', title: 'St. Thomas', key: 'C', beatsPerBar: 4, chart:
      'C6 | Em7 A7 | Dm7 G7 | C6 | C6 | Em7 A7 | Dm7 G7 | C6\n' +
      'Em7b5 | A7 | Dm7 | G7 | C6 C7 | F6 F#dim7 | C6/G G7 | C6' },
    { id: 'fly-me-to-the-moon', title: 'Fly Me to the Moon', key: 'C', beatsPerBar: 4, chart:
      'Am7 | Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7 | Am7 A7\n' +
      'Dm7 | G7 | Cmaj7 | Em7 A7 | Dm7 | G7 | Cmaj7 | Bm7b5 E7\n' +
      'Am7 | Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7 | Am7 A7\n' +
      'Dm7 | G7 | Em7 | A7 | Dm7 | G7 | C6 | Bm7b5 E7' },
    { id: 'take-the-a-train', title: 'Take the "A" Train', key: 'C', beatsPerBar: 4, chart:
      'C6 | % | D7#11 | % | Dm7 | G7 | C6 | Dm7 G7\n' +
      'C6 | % | D7#11 | % | Dm7 | G7 | C6 | Gm7 C7\n' +
      'Fmaj7 | % | % | % | D7 | % | Dm7 | G7\n' +
      'C6 | % | D7#11 | % | Dm7 | G7 | C6 | Dm7 G7' },
    { id: 'satin-doll', title: 'Satin Doll', key: 'C', beatsPerBar: 4, chart:
      'Dm7 G7 | Dm7 G7 | Em7 A7 | Em7 A7 | Am7 D7 | Abm7 Db7 | Cmaj7 | Em7 A7\n' +
      'Dm7 G7 | Dm7 G7 | Em7 A7 | Em7 A7 | Am7 D7 | Abm7 Db7 | Cmaj7 | %\n' +
      'Gm7 C7 | Gm7 C7 | Fmaj7 | % | Am7 D7 | Am7 D7 | G7 | Dm7 G7\n' +
      'Dm7 G7 | Dm7 G7 | Em7 A7 | Em7 A7 | Am7 D7 | Abm7 Db7 | Cmaj7 | Em7 A7' },
    { id: 'girl-from-ipanema', title: 'The Girl from Ipanema', key: 'F', beatsPerBar: 4, chart:
      'Fmaj7 | % | G7 | % | Gm7 | Gb7 | Fmaj7 | Gb7\n' +
      'Fmaj7 | % | G7 | % | Gm7 | Gb7 | Fmaj7 | %\n' +
      'Gbmaj7 | % | B7 | % | F#m7 | % | D7 | %\n' +
      'Gm7 | % | Eb7 | % | Am7 | D7b9 | Gm7 | C7b9\n' +
      'Fmaj7 | % | G7 | % | Gm7 | Gb7 | Fmaj7 | Gb7' },
    { id: 'summertime', title: 'Summertime', key: 'Am', beatsPerBar: 4, chart:
      'Am7 | Bm7b5 E7 | Am7 | Em7b5 A7 | Dm7 | % | Bm7b5 | E7\n' +
      'Am7 | Bm7b5 E7 | Am7 | D7 | Cmaj7 Am7 | Bm7b5 E7 | Am7 | Bm7b5 E7' },
    { id: 'all-of-me', title: 'All of Me', key: 'C', beatsPerBar: 4, chart:
      'C6 | % | E7 | % | A7 | % | Dm7 | %\n' +
      'E7 | % | Am7 | % | D7 | % | Dm7 | G7\n' +
      'C6 | % | E7 | % | A7 | % | Dm7 | %\n' +
      'Fmaj7 | Fm6 | Cmaj7 Em7 | A7 | Dm7 | G7 | C6 | Dm7 G7' },
    { id: 'misty', title: 'Misty', key: 'Eb', beatsPerBar: 4, chart:
      'Ebmaj7 | Bbm7 Eb7 | Abmaj7 | Abm7 Db7 | Ebmaj7 Cm7 | Fm7 Bb7 | Gm7 C7 | Fm7 Bb7\n' +
      'Ebmaj7 | Bbm7 Eb7 | Abmaj7 | Abm7 Db7 | Ebmaj7 Cm7 | Fm7 Bb7 | Eb6 | %\n' +
      'Bbm7 | Eb7b9 | Abmaj7 | % | Am7 | D7 F7 | Gm7b5 C7b9 | Fm7 Bb7\n' +
      'Ebmaj7 | Bbm7 Eb7 | Abmaj7 | Abm7 Db7 | Ebmaj7 Cm7 | Fm7 Bb7 | Eb6 | Fm7 Bb7' },
    { id: 'never-be-another-you', title: 'There Will Never Be Another You', key: 'Eb', beatsPerBar: 4, chart:
      'Ebmaj7 | % | Dm7b5 | G7b9 | Cm7 | % | Bbm7 | Eb7\n' +
      'Abmaj7 | Db7 | Ebmaj7 | Cm7 | F7 | % | Fm7 | Bb7\n' +
      'Ebmaj7 | % | Dm7b5 | G7b9 | Cm7 | % | Bbm7 | Eb7\n' +
      'Abmaj7 | Db7 | Ebmaj7 | Am7b5 D7 | Ebmaj7 Ab7 | Gm7 C7 | Fm7 Bb7 | Eb6' },
    { id: 'stella-by-starlight', title: 'Stella by Starlight', key: 'Bb', beatsPerBar: 4, chart:
      'Em7b5 | A7b9 | Cm7 | F7 | Fm7 | Bb7 | Ebmaj7 | Ab7\n' +
      'Bbmaj7 | Em7b5 A7b9 | Dm7 | Bbm7 Eb7 | Fmaj7 | Em7b5 A7 | Am7b5 | D7b9\n' +
      'G7#5 | % | Cm7 | % | Ab7 | % | Bbmaj7 | %\n' +
      'Em7b5 | A7b9 | Dm7b5 | G7b9 | Cm7b5 | F7b9 | Bbmaj7 | %' },
    { id: 'my-funny-valentine', title: 'My Funny Valentine', key: 'Cm', beatsPerBar: 4, chart:
      'Cm | CmMaj7 | Cm7 | Cm6 | Abmaj7 | Fm7 | Dm7b5 | G7b9\n' +
      'Cm | CmMaj7 | Cm7 | Cm6 | Abmaj7 | Fm7 | Fm7b5 | Bb7b9\n' +
      'Ebmaj7 Fm7 | Gm7 Fm7 | Ebmaj7 Fm7 | Gm7 Fm7 | Ebmaj7 G7 | Cm7 Bbm7 A7 | Abmaj7 | Dm7b5 G7b9\n' +
      'Cm | CmMaj7 | Cm7 | Cm6 | Abmaj7 | Dm7b5 G7b9 | Cm7 | Bbm7 A7\n' +
      'Abmaj7 | Fm7 Bb7 | Eb6 | Dm7b5 G7b9' },
    { id: 'just-friends', title: 'Just Friends', key: 'G', beatsPerBar: 4, chart:
      'Cmaj7 | % | Cm7 | F7 | Gmaj7 | % | Bbm7 | Eb7\n' +
      'Am7 | D7 | Bm7 | Em7 | A7 | % | Am7 | D7\n' +
      'Cmaj7 | % | Cm7 | F7 | Gmaj7 | % | Bbm7 | Eb7\n' +
      'Am7 | D7 | Bm7 | Em7 | A7 | Am7 D7 | G6 | Dm7 G7' },
    { id: 'green-dolphin-street', title: 'On Green Dolphin Street', key: 'C', beatsPerBar: 4, chart:
      'Cmaj7 | % | Cm7 | % | D7/C | Dbmaj7/C | Cmaj7 | %\n' +
      'Dm7 | G7 | Cmaj7 | % | Fm7 | Bb7 | Ebmaj7 | Dm7 G7\n' +
      'Cmaj7 | % | Cm7 | % | D7/C | Dbmaj7/C | Cmaj7 | %\n' +
      'Dm7 | Dm7/C | Bm7b5 | E7 | Am7 Am7/G | F#m7b5 B7 | Em7 A7 | Dm7 G7' },
    { id: 'solar', title: 'Solar', key: 'Cm', beatsPerBar: 4, chart:
      'CmMaj7 | % | Gm7 | C7 | Fmaj7 | % | Fm7 | Bb7\n' +
      'Ebmaj7 | Ebm7 Ab7 | Dbmaj7 | Dm7b5 G7b9' },
    { id: 'tune-up', title: 'Tune Up', key: 'D', beatsPerBar: 4, chart:
      'Em7 | A7 | Dmaj7 | % | Dm7 | G7 | Cmaj7 | %\n' +
      'Cm7 | F7 | Bbmaj7 | % | Em7 | F7 | Bbmaj7 | Em7 A7' },
    { id: 'black-orpheus', title: 'Black Orpheus', key: 'Am', beatsPerBar: 4, chart:
      'Am | Bm7b5 E7b9 | Am | Bm7b5 E7b9 | Am | Dm7 G7 | Cmaj7 | C#dim7\n' +
      'Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7b9 | Am | Bm7b5 E7b9\n' +
      'Am | Bm7b5 E7b9 | Am | Bm7b5 E7b9 | Em7b5 | A7b9 | Dm | %\n' +
      'Dm7 | Bm7b5 E7b9 | Am | Fmaj7 | Bm7b5 | E7b9 | Am | Bm7b5 E7b9' },
    { id: 'have-you-met-miss-jones', title: 'Have You Met Miss Jones', key: 'F', beatsPerBar: 4, chart:
      'Fmaj7 | F#dim7 | Gm7 | C7 | Am7 | Dm7 | Gm7 | C7\n' +
      'Fmaj7 | F#dim7 | Gm7 | C7 | Am7 | Dm7 | Cm7 | F7\n' +
      'Bbmaj7 | Abm7 Db7 | Gbmaj7 | Em7 A7 | Dmaj7 | Abm7 Db7 | Gbmaj7 | Gm7 C7\n' +
      'Fmaj7 | F#dim7 | Gm7 | C7 | Am7 D7 | Gm7 C7 | F6 | Gm7 C7' },
    { id: 'days-of-wine-and-roses', title: 'Days of Wine and Roses', key: 'F', beatsPerBar: 4, chart:
      'Fmaj7 | Eb7#11 | Am7 | D7 | Gm7 | % | Bbm7 | Eb7\n' +
      'Am7 | Dm7 | Gm7 | % | Em7b5 | A7b9 | Dm7 G7 | Gm7 C7\n' +
      'Fmaj7 | Eb7#11 | Am7 | D7 | Gm7 | % | Bbm7 | Eb7\n' +
      'Am7 | Dm7 | Bm7b5 | E7b9 | Am7 Dm7 | Gm7 C7 | F6 | Gm7 C7' },
    { id: 'nows-the-time', title: "Now's the Time (F blues)", key: 'F', beatsPerBar: 4, chart:
      'F7 | Bb7 | F7 | Cm7 F7\n' +
      'Bb7 | Bdim7 | F7 | Am7 D7\n' +
      'Gm7 | C7 | F7 D7 | Gm7 C7' },
    { id: 'oleo', title: 'Oleo (rhythm changes)', key: 'Bb', beatsPerBar: 4, chart:
      'Bb6 G7 | Cm7 F7 | Dm7 G7 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Edim7 | Dm7 G7 | Cm7 F7\n' +
      'Bb6 G7 | Cm7 F7 | Dm7 G7 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Edim7 | Cm7 F7 | Bb6\n' +
      'D7 | % | G7 | % | C7 | % | F7 | %\n' +
      'Bb6 G7 | Cm7 F7 | Dm7 G7 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Edim7 | Cm7 F7 | Bb6' },
    { id: 'jazz-blues-f', title: 'Jazz Blues in F (12 bars)', key: 'F', beatsPerBar: 4, chart:
      'F7 | Bb7 | F7 | Cm7 F7\n' +
      'Bb7 | Bdim7 | F7 | Am7 D7\n' +
      'Gm7 | C7 | F7 D7 | Gm7 C7' },
    { id: 'd-natural-blues', title: 'D Natural Blues', key: 'D', beatsPerBar: 4, chart:
      'D7 | G7 | D7 | Am7 D7\n' +
      'G7 | G#dim7 | D7 | F#m7 B7\n' +
      'Em7 | A7 | D7 B7 | Em7 A7' },
    { id: 'west-coast-blues', title: 'West Coast Blues', key: 'Bb', beatsPerBar: 3, chart:
      'Bb7 | % | Ab7 | % | Bb7 | % | Bm7 | E7\n' +
      'Eb7 | % | Ebm7 | Ab7 | Dm7 | G7 | Dbm7 | Gb7\n' +
      'Cm7 | % | F7 | % | Bb7 | Db7 | Gbmaj7 | B7' },
    { id: 'donna-lee', title: 'Donna Lee', key: 'Ab', beatsPerBar: 4, chart:
      'Abmaj7 | F7 | Bb7 | % | Bbm7 | Eb7 | Abmaj7 | Ebm7 Ab7\n' +
      'Dbmaj7 | Dbm7 | Abmaj7 | F7 | Bb7 | % | Bbm7 | Eb7\n' +
      'Abmaj7 | F7 | Bb7 | % | Gm7b5 | C7 | Fm7 | C7\n' +
      'Fm7 | C7 | Fm7 | Bdim7 | Cm7 Bdim7 | Bbm7 Eb7 | Abmaj7 | Bbm7 Eb7' },
    { id: 'someday-my-prince', title: 'Someday My Prince Will Come', key: 'Bb', beatsPerBar: 3, chart:
      'Bbmaj7 | D7#5 | Ebmaj7 | G7#5 | Cm7 | G7#5 | C7 | F7\n' +
      'Dm7 | Dbdim7 | Cm7 | F7 | Dm7 | Dbdim7 | Cm7 | F7\n' +
      'Bbmaj7 | D7#5 | Ebmaj7 | G7#5 | Cm7 | G7#5 | C7 | F7\n' +
      'Fm7 | Bb7 | Ebmaj7 | Edim7 | Bbmaj7/F | F7 | Bbmaj7 | F7' },
    { id: 'in-a-sentimental-mood', title: 'In a Sentimental Mood', key: 'F', beatsPerBar: 4, chart:
      'Dm Dmmaj7 | Dm7 Dm6 | Gm Gmmaj7 | Gm7 A7 | Dm | D7 | Gm7 Gb7 | Fmaj7 A7\n' +
      'Dm Dmmaj7 | Dm7 Dm6 | Gm Gmmaj7 | Gm7 A7 | Dm | D7 | Gm7 Gb7 | Fmaj7 Ab7\n' +
      'Dbmaj7 Bbm7 | Ebm7 Ab7 | Dbmaj7 Bbm7 | Ebm7 Ab7 | Dbmaj7 Bbm7 | Ebm7 Ab7 | Gm7 | C7\n' +
      'Dm Dmmaj7 | Dm7 Dm6 | Gm Gmmaj7 | Gm7 A7 | Dm | D7 | Gm7 Gb7 | Fmaj7 A7' },
    { id: 'what-is-this-thing', title: 'What Is This Thing Called Love', key: 'C', beatsPerBar: 4, chart:
      'Gm7b5 | C7b9 | Fm7 | % | Dm7b5 | G7b9 | Cmaj7 | %\n' +
      'Gm7b5 | C7b9 | Fm7 | % | Dm7b5 | G7b9 | Cmaj7 | %\n' +
      'Cm7 | F7 | Bbmaj7 | % | Ab7 | % | Dm7b5 | G7b9\n' +
      'Gm7b5 | C7b9 | Fm7 | % | Dm7b5 | G7b9 | Cmaj7 | %' },
  ];
  // The backing rhythm each tune is usually played with. Everything else swings.
  const SONG_STYLE = {
    'blue-bossa': 'bossa', 'girl-from-ipanema': 'bossa', 'black-orpheus': 'bossa', 'st-thomas': 'bossa',
    misty: 'ballad', 'my-funny-valentine': 'ballad', 'in-a-sentimental-mood': 'ballad',
  };
  SONGS.forEach((song) => { song.style = SONG_STYLE[song.id] || 'swing'; });

  // Short vamps to drill one chord type or one cadence. They behave like tunes.
  const DRILLS = [
    { id: 'drill-open-e', title: 'First notes: open E', key: 'Em', chart: 'Em | % | % | %', style: 'ballad' },
    { id: 'drill-e-g', title: 'First notes: E and G', key: 'Em', chart: 'Em | G | Em | G', style: 'ballad' },
    { id: 'drill-maj', title: 'One chord: Cmaj7', key: 'C', chart: 'Cmaj7 | % | % | %' },
    { id: 'drill-min', title: 'One chord: Dm7', key: 'C', chart: 'Dm7 | % | % | %' },
    { id: 'drill-dom', title: 'One chord: G7', key: 'C', chart: 'G7 | % | % | %' },
    { id: 'drill-251', title: 'Major 2-5-1: Dm7 G7 Cmaj7', key: 'C', chart: 'Dm7 | G7 | Cmaj7 | %' },
    { id: 'drill-hdim', title: 'One chord: Dm7b5', key: 'Cm', chart: 'Dm7b5 | % | % | %' },
    { id: 'drill-cm6', title: 'One chord: Cm6', key: 'Cm', chart: 'Cm6 | % | % | %' },
    { id: 'drill-m251', title: 'Minor 2-5-1: Dm7b5 G7 Cm6', key: 'Cm', chart: 'Dm7b5 | G7 | Cm6 | %' },
  ].map((d) => Object.assign({ beatsPerBar: 4, style: 'swing', drill: true }, d));

  const api = {
    TPB, TUNING, SUBDIV, SCALES, DEGREE_LABELS, SONGS, DRILLS, mod,
    scaleOptions,
    parseNoteName, parseChord, parseChart, keyInfo, keyNameFor, makeSpeller,
    analyze, positionMap, chordDots, generateLine, buildBacking,
    detectPitch, freqToMidi, midiToFreq, createScorer, DET_LAG,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
