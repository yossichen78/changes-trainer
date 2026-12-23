/* Changes Trainer — page logic: state, audio, scheduler, drawing. */
(function () {
  'use strict';
  const E = window.Engine;
  const mod = E.mod;
  const $ = (id) => document.getElementById(id);
  const SVGNS = 'http://www.w3.org/2000/svg';
  const STORE_KEY = 'changes-trainer-v1';
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
  const MAX_POS = 15;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function sv(tag, attrs, parent) {
    const n = document.createElementNS(SVGNS, tag);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  const prettyAcc = (s) => s.replace(/b/g, '♭').replace(/#/g, '♯');
  const prettySuffix = (s) => s.replace(/b(?=\d)/g, '♭').replace(/#(?=\d)/g, '♯');

  /* ---------- state ---------- */

  const DEFAULTS = {
    songId: 'autumn-leaves', transpose: 0, tempo: 96, countIn: true, click24: false, swing: false, guide: 'always',
    material: 'arp', mode: 'restart', startTone: 0, dir: 1, subdiv: 'eighth', pos: 5, span: 5, fromTone: false,
    approach: 'none', domRule: 'chart', scalePicks: {}, style: 'auto',
    course: { cur: null, done: {} }, view: 'practice', helpSeen: false,
    labels: 'deg', loop: null, tabFull: false, theme: 'auto', // colours: the device's, or always light or dark
    vol: { click: 0.7, chords: 0.55, bass: 0.6, line: 0.7 }, custom: [],
    trainer: { on: false, from: 80, to: 140, step: 5 },
    exercises: [], exGone: [], exCurrent: null, templates: [], micLatency: null, repeat: 'continue',
    paper: 'chart', lineView: 'tab', // which paper pane shows under 1000 px, and tab or notation
  };
  // Older pages saved `order` and `folds` for draggable, folding sections. They are not in DEFAULTS, so
  // loadState never copies them and the next save drops them.
  const S = JSON.parse(JSON.stringify(DEFAULTS));

  let FRESH = false; // nothing saved yet: a first visit
  function loadState(extra) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { /* storage may be unavailable */ }
    FRESH = !saved;
    if (saved && saved.helpSeen === undefined) S.helpSeen = true; // someone who was here before the pointer existed
    for (const src of [saved, extra]) {
      if (!src || typeof src !== 'object') continue;
      for (const k of Object.keys(DEFAULTS)) if (src[k] !== undefined) S[k] = src[k];
    }
    S.vol = Object.assign({}, DEFAULTS.vol, S.vol && typeof S.vol === 'object' ? S.vol : {});
    S.custom = Array.isArray(S.custom) ? S.custom.filter((c) => c && c.id && typeof c.chart === 'string') : [];
    S.exercises = (Array.isArray(S.exercises) ? S.exercises : []).map(normalizeEx).filter(Boolean);
    S.templates = (Array.isArray(S.templates) ? S.templates : []).map(normalizeTpl).filter(Boolean);
    S.exGone = Array.isArray(S.exGone) ? S.exGone.filter((x) => typeof x === 'string').slice(-200) : [];
    if (!S.exercises.some((e) => e.id === S.exCurrent)) S.exCurrent = null;
    sanitize();
  }
  function sanitize() {
    if (!['chart', 'tab', 'staff'].includes(S.paper)) S.paper = 'chart';
    if (!['tab', 'staff'].includes(S.lineView)) S.lineView = 'tab';
    S.micLatency = S.micLatency == null || !Number.isFinite(+S.micLatency) ? null : clamp(Math.round(+S.micLatency), 0, 400);
    S.tempo = clamp(Math.round(+S.tempo) || 96, 40, 260);
    const tr = S.trainer && typeof S.trainer === 'object' ? S.trainer : {};
    S.trainer = {
      on: !!tr.on,
      from: clamp(Math.round(+tr.from) || 80, 40, 260),
      to: clamp(Math.round(+tr.to) || 140, 40, 260),
      step: clamp(Math.round(+tr.step) || 5, 1, 40),
    };
    S.transpose = mod(Math.round(+S.transpose) || 0, 12);
    S.pos = clamp(Math.round(+S.pos) || 0, 0, MAX_POS);
    S.span = [4, 5, 6].includes(+S.span) ? +S.span : 5;
    S.startTone = clamp(Math.round(+S.startTone) || 0, 0, 3);
    S.dir = [1, -1, 2, -2].includes(+S.dir) ? +S.dir : 1;
    if (!['tone', 'arp', 'triad', 'scale'].includes(S.material)) S.material = 'arp';
    if (!['restart', 'connect'].includes(S.mode)) S.mode = 'restart';
    S.fromTone = S.fromTone === true; // a connected line begins on the start tone (the course sets this; choosing a mode by hand clears it)
    if (!['whole', 'half', 'quarter', 'eighth', 'triplet', 'sixteenth'].includes(S.subdiv)) S.subdiv = 'eighth';
    if (!['deg', 'note'].includes(S.labels)) S.labels = 'deg';
    if (!['auto', 'light', 'dark'].includes(S.theme)) S.theme = 'auto';
    if (!['continue', 'same'].includes(S.repeat)) S.repeat = 'continue';
    if (!['none', 'below', 'enclosure'].includes(S.approach)) S.approach = 'none';
    if (!['auto', 'swing', 'bossa', 'ballad'].includes(S.style)) S.style = 'auto';
    if (!['always', 'trade', 'off'].includes(S.guide)) S.guide = 'always';
    if (!['practice', 'course'].includes(S.view)) S.view = 'practice';
    sanitizeCourse();
    S.swing = !!S.swing && S.subdiv === 'eighth'; // swing is a way of playing 8ths
    if (!['chart', 'melodic', 'harmonic'].includes(S.domRule)) S.domRule = 'chart';
    const sp = S.scalePicks && typeof S.scalePicks === 'object' && !Array.isArray(S.scalePicks) ? S.scalePicks : {};
    S.scalePicks = {};
    Object.keys(sp).slice(0, 200).forEach((id) => { const p = cleanPicks(sp[id]); if (p) S.scalePicks[id] = p; });
    if (!allSongs().some((s) => s.id === S.songId)) S.songId = DEFAULTS.songId;
  }
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* fine without it */ }
  }

  const allSongs = () => E.SONGS.concat(E.DRILLS, S.custom);
  // Scales chosen by hand for one tune: { index of the chord in the form: scale id }.
  function cleanPicks(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    Object.keys(raw).slice(0, 400).forEach((k) => {
      if (/^\d{1,3}$/.test(k) && typeof raw[k] === 'string' && Object.prototype.hasOwnProperty.call(E.SCALES, raw[k])) out[k] = raw[k];
    });
    return Object.keys(out).length ? out : null;
  }
  // Scales only matter to the line when it plays them, or when an enclosure takes its upper note from them.
  const usesScales = () => S.material === 'scale' || S.approach === 'enclosure';
  const currentSong = () => allSongs().find((s) => s.id === S.songId) || E.SONGS[0];

  /* ---------- model: analysed song + backing ---------- */

  // M.total is the whole form in ticks; a loop (M.range, in bars) is a window on it.
  const M = { song: null, an: null, range: { from: 0, to: 0 }, total: 0, backing: new Map() };
  // P.tick is the playhead, in ticks from the top of the form. P.chorus counts times round since the last Stop.
  const P = { playing: false, fresh: true, tick: 0, countIn: 0, nextTime: 0, chorus: 0, base: 0, lines: new Map(), queue: [], timer: 0, raf: 0 };
  const V = { chorus: 0, line: null, tick: 0, bar: -1, ci: -1, note: -1, cells: [], tabEls: [], tabRows: [], curRow: null };
  let FB = null;

  function setRange() {
    const nb = M.an.bars.length;
    if (S.loop && (S.loop.from >= nb || S.loop.to >= nb || S.loop.from > S.loop.to)) S.loop = null;
    M.range = S.loop ? { from: S.loop.from, to: S.loop.to } : { from: 0, to: Math.max(0, nb - 1) };
  }
  function buildModel() {
    M.song = currentSong();
    M.an = E.analyze(M.song, S.transpose, { domRule: S.domRule, picks: S.scalePicks[M.song.id] });
    const nb = M.an.bars.length;
    M.total = nb * M.an.ticksPerBar;
    buildBacking();
    setRange();
  }
  // The backing rhythm: the one chosen, or the one the tune is usually played with.
  const STYLE_NAMES = { swing: 'Swing', bossa: 'Bossa nova', ballad: 'Ballad' };
  const tuneStyle = () => (M.song && M.song.style) || 'swing';
  const styleNow = () => (S.style === 'auto' ? tuneStyle() : S.style);
  function buildBacking() {
    const nb = M.an.bars.length;
    // the chords swing along unless the line itself is in even 8ths or 16ths
    const swung = !((S.subdiv === 'eighth' && !S.swing) || S.subdiv === 'sixteenth');
    M.backing = nb ? E.buildBacking(M.an, { from: 0, to: nb - 1 }, { style: styleNow(), swung }) : new Map();
  }
  const loopStart = () => M.range.from * M.an.ticksPerBar;
  const loopEnd = () => (M.range.to + 1) * M.an.ticksPerBar;
  const barOf = (tick) => clamp(Math.floor(Math.max(0, tick) / M.an.ticksPerBar), 0, Math.max(0, M.an.bars.length - 1));

  const lineOpts = () => ({
    material: S.material, mode: S.mode, startTone: S.startTone, dir: S.dir, subdiv: S.subdiv, pos: S.pos, span: S.span,
    approach: S.approach, fromTone: S.fromTone,
  });

  function indexLine(L) {
    L.byTick = new Map();
    L.noteAt = new Int32Array(Math.max(1, M.total)).fill(-1);
    L.notes.forEach((n, i) => {
      L.byTick.set(n.tick, i);
      const end = i + 1 < L.notes.length ? L.notes[i + 1].tick : M.total;
      for (let t = n.tick; t < end; t++) L.noteAt[t] = i;
    });
    return L;
  }

  // The line for one time round, always written out for the whole form.
  // "Same notes again" reuses the last one. "The line carries on" rewrites it from the first looped
  // bar onward, continuing from where the looped bars ended; bars before the loop keep what they had.
  function getLine(ch) {
    let L = P.lines.get(ch);
    if (L) return L;
    const nb = M.an.bars.length;
    const prev = ch > P.base ? getLine(ch - 1) : null;
    if (!prev) L = indexLine(E.generateLine(M.an, { from: 0, to: nb - 1 }, lineOpts(), null));
    else if (S.repeat === 'same' || S.mode !== 'connect') L = prev;
    else {
      let last = null;
      for (const n of prev.notes) { if (n.bar > M.range.to) break; last = n; }
      const gen = E.generateLine(M.an, { from: M.range.from, to: nb - 1 }, lineOpts(), last ? { pitch: last.cp != null ? last.cp : last.pitch, dir: last.d, slot: last.sd } : null);
      const shift = loopStart();
      gen.notes.forEach((n) => { n.tick += shift; });
      L = indexLine({ notes: prev.notes.filter((n) => n.bar < M.range.from).concat(gen.notes) });
    }
    P.lines.set(ch, L);
    for (const k of Array.from(P.lines.keys())) if (k < ch - 3) P.lines.delete(k);
    return L;
  }
  // Forget lines prepared for later times round, so a changed loop or repeat setting applies from the next one.
  function dropFutureLines() {
    for (const k of Array.from(P.lines.keys())) if (k > V.chorus) P.lines.delete(k);
  }

  /* ---------- audio ---------- */

  const GAIN = { click: 0.9, chords: 0.9, bass: 1.0, line: 1.0 };
  const A = {
    ctx: null, master: null, bus: {},
    init() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = this.ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4;
      comp.attack.value = 0.004; comp.release.value = 0.2;
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(comp); comp.connect(ctx.destination);
      ['click', 'chords', 'bass', 'line'].forEach((k) => {
        const g = ctx.createGain();
        g.gain.value = S.vol[k] * S.vol[k] * GAIN[k];
        g.connect(this.master);
        this.bus[k] = g;
      });
      this.cut();
      return true;
    },
    // Silence everything already sounding or queued, without touching what gets scheduled next.
    cut() {
      const ctx = this.ctx, t = ctx.currentTime, old = this.in;
      this.in = {};
      Object.keys(this.bus).forEach((k) => { const g = ctx.createGain(); g.connect(this.bus[k]); this.in[k] = g; });
      if (old) {
        Object.keys(old).forEach((k) => old[k].gain.setTargetAtTime(0, t, 0.012));
        setTimeout(() => Object.keys(old).forEach((k) => old[k].disconnect()), 500);
      }
    },
    setVol(k, v) {
      if (this.ctx) this.bus[k].gain.setTargetAtTime(v * v * GAIN[k], this.ctx.currentTime, 0.03);
    },
    open() { /* kept for callers; cut() already leaves a clean, open path */ },
    close() { if (this.ctx) this.cut(); },
    hz(p) { return 440 * Math.pow(2, (p - 69) / 12); },
    click(t, accent) {
      const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      const hz = accent ? 1760 : 1175;
      o.type = 'square'; o.frequency.value = hz;
      f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 3;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(accent ? 0.55 : 0.34, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(f); f.connect(g); g.connect(this.in.click);
      o.start(t); o.stop(t + 0.08);
    },
    chord(t, pitches, dur) {
      const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain();
      const end = t + Math.max(0.18, dur - 0.04);
      lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.4;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.085, t + Math.min(0.55, (end - t) * 0.6));
      g.gain.linearRampToValueAtTime(0.06, end);
      g.gain.linearRampToValueAtTime(0.0001, end + 0.07);
      lp.connect(g); g.connect(this.in.chords);
      pitches.forEach((p) => {
        [0, 5].forEach((cents) => {
          const o = c.createOscillator();
          o.type = 'triangle'; o.frequency.value = this.hz(p); o.detune.value = cents;
          o.connect(lp); o.start(t); o.stop(end + 0.1);
        });
      });
    },
    bass(t, pitch, dur) {
      const c = this.ctx, o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
      const len = Math.max(0.15, Math.min(dur, 1.6));
      o.type = 'triangle'; o.frequency.value = this.hz(pitch);
      lp.type = 'lowpass'; lp.frequency.value = 700;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.6, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.2, t + len * 0.75);
      g.gain.linearRampToValueAtTime(0.0001, t + len);
      o.connect(lp); lp.connect(g); g.connect(this.in.bass);
      o.start(t); o.stop(t + len + 0.03);
    },
    pluck(t, pitch, dur) {
      const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain();
      const f = this.hz(pitch), len = Math.max(0.28, Math.min(dur * 1.6, 1.4));
      lp.type = 'lowpass'; lp.Q.value = 1;
      lp.frequency.setValueAtTime(Math.min(6500, f * 9), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(500, f * 2), t + 0.22);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.36, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      lp.connect(g); g.connect(this.in.line);
      [['sawtooth', 0], ['triangle', -6]].forEach(([type, cents]) => {
        const o = c.createOscillator();
        o.type = type; o.frequency.value = f; o.detune.value = cents;
        o.connect(lp); o.start(t); o.stop(t + len + 0.03);
      });
    },
  };

  /* ---------- speed trainer ---------- */

  function showTempo() { $('tempo').value = S.tempo; $('tempo-num').value = S.tempo; if (!$('brief').hidden) $('b-bpm').textContent = S.tempo; }

  // Called each time the loop comes round: move the tempo one step toward the target and hold there.
  function stepTrainer() {
    const t = S.trainer;
    if (!t.on) return;
    const up = t.to >= t.from;
    if (up ? S.tempo < t.to : S.tempo > t.to) {
      S.tempo = up ? Math.min(t.to, S.tempo + t.step) : Math.max(t.to, S.tempo - t.step);
      showTempo();
    }
    trainerStatus();
  }

  function trainerStatus() {
    const t = S.trainer;
    let txt = '';
    if (t.on && t.from === t.to) txt = 'Start and end are the same tempo.';
    else if (t.on && !P.playing) {
      const loops = Math.ceil(Math.abs(t.to - t.from) / t.step);
      txt = 'Reaches ' + t.to + ' after ' + loops + (loops === 1 ? ' loop' : ' loops') + ', then stays there.';
    } else if (t.on) {
      const up = t.to >= t.from;
      const done = up ? S.tempo >= t.to : S.tempo <= t.to;
      const next = up ? Math.min(t.to, S.tempo + t.step) : Math.max(t.to, S.tempo - t.step);
      txt = 'Loop ' + (P.chorus + 1) + ' at ' + S.tempo + ' bpm, ' + (done ? 'holding here' : 'next loop ' + next);
    }
    $('trainer-status').textContent = txt;
    $('trainer-sum').textContent = !t.on ? 'Off'
      : P.playing ? 'Loop ' + (P.chorus + 1) + ', ' + S.tempo + ' bpm'
        : t.from + ' to ' + t.to + ' bpm, ' + (t.to >= t.from ? '+' : '−') + t.step + ' each loop';
    toolsFlag();
  }

  /* ---------- scheduler ---------- */

  function scheduleCount(left, time) {
    const bt = M.an.ticksPerBar - left;
    const onBeat = bt % E.TPB === 0;
    if (onBeat) A.click(time, bt === 0);
    P.queue.push({ time, tick: -1, chorus: P.chorus, beat: onBeat });
  }

  function guidePlays(bar, chorus) {
    if (CR.phase === 'demo' || S.guide === 'always') return true;
    if (S.guide === 'off') return false;
    const bars = M.range.to - M.range.from + 1;
    return Math.floor((chorus * bars + bar - M.range.from) / 4) % 2 === 0;
  }

  function scheduleTick(tick, time) {
    const spt = 60 / S.tempo / E.TPB;
    const bt = tick % M.an.ticksPerBar;
    if (bt % E.TPB === 0) {
      const beat = bt / E.TPB;
      if (!S.click24) A.click(time, beat === 0);
      else if (beat % 2 === 1) A.click(time, false);
    }
    const evs = M.backing.get(tick);
    if (evs) {
      for (const ev of evs) {
        if (ev.type === 'chord') A.chord(time, ev.pitches, ev.dur * spt);
        else A.bass(time, ev.pitch, ev.dur * spt);
      }
    }
    const L = getLine(P.chorus);
    const i = L.byTick.get(tick);
    if (i != null) {
      const n = L.notes[i];
      const late = S.swing && S.subdiv === 'eighth' && tick % E.TPB === 6 ? 2 * spt : 0;
      if (T.on && CR.phase !== 'demo') {
        // Under test the guide line stays silent and the note goes to the scorer instead.
        T.scorer.expect({ idx: i, chorus: P.chorus, time: time + late, dur: n.dur * spt, pitch: n.pitch });
        if (T.simBus) simNote(i, time + late, n.pitch);
      } else if (guidePlays(n.bar, P.chorus)) A.pluck(time + late, n.pitch, n.dur * spt);
    }
    P.queue.push({ time, tick, chorus: P.chorus });
  }

  function pump() {
    if (!P.playing) return;
    if (S.course.cur && CR.phase === 'ending') return; // the run is over; the last bar is being judged
    const ahead = document.hidden ? 1.4 : 0.14;
    const now = A.ctx.currentTime;
    if (P.nextTime < now - 0.25) P.nextTime = now + 0.05; // tab was asleep; pick the beat back up
    while (P.nextTime < now + ahead) {
      if (P.countIn > 0) { scheduleCount(P.countIn, P.nextTime); P.countIn--; }
      else {
        if (S.course.cur && P.tick % M.an.ticksPerBar === 0) { courseBar(P.nextTime); if (CR.phase === 'ending') return; }
        scheduleTick(P.tick, P.nextTime);
        P.tick++;
        // round again at the end of the looped bars, or at the end of the form if the playhead is past them
        if (P.tick === loopEnd() || P.tick >= M.total) { P.tick = loopStart(); P.chorus++; stepTrainer(); }
      }
      P.nextTime += 60 / S.tempo / E.TPB;
    }
  }

  function frame() {
    if (!P.playing) return;
    const now = A.ctx.currentTime;
    let ev = null, beat = false;
    while (P.queue.length && P.queue[0].time <= now) { ev = P.queue.shift(); if (ev.beat) beat = true; }
    if (ev) showTick(ev.tick, ev.chorus, beat);
    const wall = performance.now();
    if (P.wall && CR.base !== 'demo') practiceTick(Math.min(0.5, (wall - P.wall) / 1000)); // a demo is listening, not practice
    P.wall = wall;
    if (S.course.cur) courseClock(now);
    P.raf = requestAnimationFrame(frame);
  }

  function setPlayUI() {
    if (P.playing) hideBrief(); // Play from anywhere starts the drill
    if (S.course.cur) $('cs-status').textContent = courseStatus();
    const b = $('play');
    b.classList.toggle('on', P.playing);
    b.setAttribute('aria-pressed', String(P.playing));
    $('play-label').textContent = P.playing ? 'Pause' : P.fresh ? 'Play' : 'Resume';
    $('stop').disabled = P.fresh && !P.playing;
  }

  // Play and Resume are the same move: come in at the top of the bar the playhead is on.
  function play() {
    if (P.playing || !M.total) return;
    if (!A.init()) { $('now-label').textContent = 'This browser has no Web Audio'; return; }
    if (!$('result').hidden && showResult.R?.kind === 'confirm') {
      const { st, unit } = showResult.R;
      startStep(st.id, { phase: 'test', unit, play: true });
      return;
    }
    if (!$('result').hidden) hideResult();
    if (S.course.cur && CR.phase === 'ask') { answer(ASK.view === 'slower' ? 'practise' : 'work'); return; } // Play at the question: practise this (in a set: on to the next)
    if (S.course.cur && CR.phase === 'demo-end') { demoAct('start'); return; }
    if (S.course.cur && CR.phase === 'done') { newRun('practice'); CR.bpm = S.tempo; } // after a test out, Play keeps practising from this tempo
    const go = () => {
      if (P.playing) return;
      if (P.fresh) {
        V.chorus = P.chorus; V.note = -1;
        renderTab();
        resetScore();
        if (S.trainer.on) { S.tempo = S.trainer.from; showTempo(); }
      }
      P.fresh = false; P.playing = true; P.queue.length = 0; P.wall = 0;
      V.stale = true; // the first tick replaces "Ready" or "Paused" even on the bar already shown
      P.tick = barOf(P.tick) * M.an.ticksPerBar;
      P.countIn = S.countIn || (S.course.cur && CR.phase === 'demo') ? M.an.ticksPerBar : 0; // each part of a demo is counted in
      P.nextTime = A.ctx.currentTime + 0.08;
      trainerStatus(); setPlayUI();
      P.timer = setInterval(pump, 25);
      pump();
      P.raf = requestAnimationFrame(frame);
    };
    const r = A.ctx.resume();
    if (r && typeof r.then === 'function') r.then(go, go); else go();
  }

  // Pause holds the bar, its chord and shape, and the line as it was being played.
  function pause() {
    if (!P.playing) return;
    if (S.course.cur && CR.phase === 'ending') { courseChecks(Infinity); return; } // the run is over anyway: show its result
    CR.t0 = null; CR.hist = []; CR.checks = []; // a hold is four bars in a row; a pass keeps its count of bars
    P.playing = false;
    clearInterval(P.timer); cancelAnimationFrame(P.raf);
    if (T.on) T.scorer.clear(); // notes queued past the pause are not counted
    A.close();
    P.queue.length = 0; P.countIn = 0;
    P.chorus = V.chorus;
    P.tick = (V.bar >= 0 ? V.bar : barOf(P.tick)) * M.an.ticksPerBar;
    dropFutureLines();
    if (V.bar >= 0) {
      const txt = 'Paused, bar ' + (V.bar + 1) + ' of ' + M.an.bars.length;
      $('now-label').textContent = txt;
      $('tp-sub').textContent = 'paused, bar ' + (V.bar + 1) + ' of ' + M.an.bars.length;
    } else showCursor();
    setPlayUI(); trainerStatus();
  }

  // Stop goes back to the start and lets the line begin afresh.
  function stop() {
    const was = P.playing;
    courseStopped();
    P.playing = false;
    clearInterval(P.timer); cancelAnimationFrame(P.raf);
    if (T.on) T.scorer.clear();
    A.close();
    P.chorus = 0; P.base = 0; P.lines.clear(); P.queue.length = 0; P.countIn = 0; P.fresh = true;
    P.tick = M.total ? loopStart() : 0;
    setPlayUI();
    resetView();
    const review = T.on && was; // under test the last loop stays on screen with its marks
    if (!review) renderTab();
    showCursor(review);
    trainerStatus();
  }

  // While playing: jump to the top of a bar. Otherwise: move the cursor there.
  function goToBar(bar) {
    const nb = M.an.bars.length;
    if (!nb) return;
    P.tick = mod(bar, nb) * M.an.ticksPerBar;
    if (P.playing) {
      A.cut();
      if (T.on) T.scorer.clear();
      P.countIn = 0; P.queue.length = 0;
      P.nextTime = A.ctx.currentTime + 0.06;
    } else showCursor();
  }
  function stepBar(dir) {
    if (!M.total) return;
    const tpbar = M.an.ticksPerBar;
    if (!P.playing) { goToBar(barOf(P.tick) + dir); return; }
    const cur = V.bar >= 0 ? V.bar : barOf(P.tick);
    const into = V.tick - cur * tpbar;
    // back: the top of this bar, or the bar before if this one has only just begun
    goToBar(dir < 0 ? (into < E.TPB ? cur - 1 : cur) : cur + 1);
  }

  /* ---------- drawing: chords ---------- */

  function fillChord(node, ch) {
    node.textContent = '';
    node.append(el('span', 'r', prettyAcc(ch.rootName)));
    if (ch.suffix) node.append(el('span', 'q', prettySuffix(ch.suffix)));
    if (ch.bassName) node.append(el('span', 'b', '/' + prettyAcc(ch.bassName)));
    return node;
  }
  const chordText = (ch) => prettyAcc(ch.rootName) + prettySuffix(ch.suffix) + (ch.bassName ? '/' + prettyAcc(ch.bassName) : '');

  function degreeLabel(ch, iv) {
    if (iv === 9 && ch.kind === 'dim') return '°7';
    if (iv === 8) return ch.fifth === 8 ? '♯5' : '♭6';
    if (iv === 6) return ch.fifth === 6 ? '♭5' : '♯4';
    return E.DEGREE_LABELS[iv].replace(/^b/, '♭').replace(/^#/, '♯');
  }
  const noteName = (pc) => prettyAcc(M.an.spell(pc));

  /* ---------- drawing: chart ---------- */

  function renderChart() {
    const host = $('chart');
    host.textContent = '';
    V.cells = [];
    const nb = M.an.bars.length;
    const keyName = E.keyNameFor(M.song, S.transpose);
    $('tune-name').textContent = M.song.title;
    $('key-name').textContent = prettyAcc(keyName.replace(/m$/, '')) + (/m$/.test(keyName) ? ' minor' : ' major');
    $('tune-meta').textContent = nb ? nb + ' bars, ' + M.an.beatsPerBar + '/4' : 'No bars yet';
    const unpicked = S.scalePicks[M.song.id] ? E.analyze(M.song, S.transpose, { domRule: S.domRule }) : M.an; // what each chord is without a pick
    M.an.bars.forEach((bar, b) => {
      const cell = el('div', 'bar' + (bar.chords.length > 1 ? ' multi' : ''));
      const hit = el('button', 'bar-hit');
      hit.type = 'button';
      hit.setAttribute('aria-label', 'Bar ' + (b + 1) + ': ' + bar.chords.map(chordText).join(', '));
      hit.append(el('span', 'num', String(b + 1)));
      const chs = el('span', 'chs');
      const scs = el('div', 'scs');
      bar.chords.forEach((ch) => {
        const c = el('span', 'ch');
        c.style.flex = ch.durTicks + ' 1 0';
        c.append(fillChord(el('span', 'chord'), ch));
        chs.append(c);
        const w = el('span', 'scw');
        w.style.flex = ch.durTicks + ' 1 0';
        w.append(scaleChip(ch, b, unpicked.bars[b].chords[ch.index].scale.id));
        scs.append(w);
      });
      hit.append(chs);
      cell.append(hit, scs);
      cell.addEventListener('click', (e) => { if (!e.target.closest('.scs')) onBarClick(b); });
      host.append(cell);
      V.cells.push(cell);
    });
    if (!nb) host.append(el('p', 'empty', 'This chart has no bars yet. Open the tune and edit the chart to add some.'));
    paintLoop();
  }

  const SCALE_SHORT = {
    ionian: 'Major', dorian: 'Dorian', phrygian: 'Phryg.', lydian: 'Lydian', mixolydian: 'Mixo.', aeolian: 'Nat. min', locrian: 'Locrian',
    melMinor: 'Mel. min', harmMinor: 'Harm. min', lydDom: 'Lyd. ♭7', altered: 'Altered', phrygDom: 'Phr. dom', mixb6: 'Mixo. ♭6',
    wholeTone: 'Whole t.', dimWH: 'Dim.', dimHW: 'Dim. ½-1', lydAug: 'Lyd. ♯5', locrian2: 'Loc. ♮2',
  };
  // three letters, for two chords sharing a bar on a phone
  const SCALE_TINY = {
    ionian: 'Maj', dorian: 'Dor', phrygian: 'Phr', lydian: 'Lyd', mixolydian: 'Mix', aeolian: 'Min', locrian: 'Loc',
    melMinor: 'Mel', harmMinor: 'Har', lydDom: 'L♭7', altered: 'Alt', phrygDom: 'PhD', mixb6: 'M♭6',
    wholeTone: 'WT', dimWH: 'Dim', dimHW: 'D½', lydAug: 'L♯5', locrian2: 'L♮2',
  };
  // "G altered · A♭ melodic minor": the scale on this chord, and the plain scale it is a mode of.
  function scaleLong(ch, id) {
    const sc = E.SCALES[id];
    let txt = prettyAcc(ch.rootName) + ' ' + prettySuffix(sc.name).replace('natural 2', '♮2');
    if (sc.parent) txt += ' · ' + noteName(ch.rootPc + sc.parent[0]) + ' ' + E.SCALES[sc.parent[1]].name;
    return txt;
  }

  // The scale under one chord of the chart. Where there is a choice it opens the system's own picker.
  function scaleChip(ch, b, ruled) {
    const opts = ch.scale.options;
    const lab = el('label', 'sc' + (ch.scale.picked ? ' picked' : '') + (opts.length > 1 ? '' : ' fixed'));
    lab.append(el('span', 'sc-t', SCALE_SHORT[ch.scale.id] || ch.scale.name), el('span', 'sc-x', SCALE_TINY[ch.scale.id] || '?'));
    lab.title = scaleLong(ch, ch.scale.id);
    if (opts.length < 2) return lab;
    const sel = el('select');
    sel.setAttribute('aria-label', 'Scale for ' + chordText(ch) + ', bar ' + (b + 1));
    const o0 = el('option', null, 'Automatic · ' + scaleLong(ch, ruled)); o0.value = '';
    sel.append(o0);
    opts.forEach((id) => { const o = el('option', null, scaleLong(ch, id)); o.value = id; sel.append(o); });
    sel.value = ch.scale.picked ? ch.scale.id : '';
    sel.addEventListener('change', () => setScalePick(ch.occ, sel.value));
    lab.append(sel);
    return lab;
  }

  // One chord's scale changed by hand ('' goes back to automatic). The playhead, loop and tempo stay put.
  function setScalePick(occ, id) {
    const picks = Object.assign({}, S.scalePicks[M.song.id]);
    if (id) picks[occ] = id; else delete picks[occ];
    if (Object.keys(picks).length) S.scalePicks[M.song.id] = picks; else delete S.scalePicks[M.song.id];
    rescale();
  }
  function rescale() {
    buildModel();
    renderChart();
    refresh(false);
  }

  function paintLoop() {
    const nb = M.an.bars.length;
    V.cells.forEach((c, b) => c.classList.toggle('out', b < M.range.from || b > M.range.to));
    const looping = !!S.loop;
    $('loop-clear').hidden = !looping; $('loop-all').hidden = !looping;
    $('loop-info').textContent = looping
      ? (S.loop.from === S.loop.to ? 'Looping bar ' + (S.loop.from + 1) : 'Looping bars ' + (S.loop.from + 1) + '–' + (S.loop.to + 1))
      : (nb ? 'Looping the whole form' : '');
    if (looping) $('loop-chip-t').textContent = S.loop.from === S.loop.to ? 'Bar ' + (S.loop.from + 1) : 'Bars ' + (S.loop.from + 1) + '–' + (S.loop.to + 1);
  }

  // Changing the loop never rewrites the line: the looped bars keep the notes they already had.
  function applyLoop() {
    setRange();
    paintLoop();
    dropFutureLines();
    const bar = barOf(P.playing ? V.tick : P.tick);
    const outside = bar < M.range.from || bar > M.range.to;
    renderTab();
    if (P.playing) { if (outside) goToBar(M.range.from); }
    else { if (outside || P.fresh) P.tick = loopStart(); showCursor(); }
    saveState();
  }

  function onBarClick(b) {
    if (!S.loop) S.loop = { from: b, to: b };
    else if (S.loop.from === S.loop.to && b === S.loop.from) S.loop = null;
    else if (S.loop.from === S.loop.to) S.loop = { from: Math.min(b, S.loop.from), to: Math.max(b, S.loop.from) };
    else S.loop = { from: b, to: b };
    applyLoop();
  }

  /* ---------- drawing: fretboard ---------- */

  const FBW = { drawn: 0, last: 0 }; // the width the fretboard was last drawn for (0: out of sight), and the last width seen
  function fbCheck() {
    const w = Math.round($('fb').parentNode.clientWidth);
    if (w && w !== FBW.drawn && M.an) relayout();
  }
  function drawFretboard() {
    const svg = $('fb');
    svg.textContent = '';
    const lo = S.pos, hi = S.pos + S.span - 1;
    const first = lo === 0 ? 0 : Math.max(1, lo - 1), last = hi + 1;
    const n = last - first + 1;
    // Match the drawing width to the space it gets, so dots stay finger-sized on a phone.
    // Drawn out of sight (under the brief or the question, or on the course path) there is no width to read: use the
    // last one seen, and fbCheck() redraws when the board comes back at a different width.
    const seen = Math.round(svg.parentNode.clientWidth);
    FBW.drawn = seen;
    if (seen) FBW.last = seen;
    const W = clamp(seen || FBW.last || 760, 400, 760);
    const H = 236, L = 40, R = 12, T = 24, B = 40;
    const cw = (W - L - R) / n, gap = (H - T - B) / 5;
    const x = (f) => L + (f - first + 0.5) * cw;
    const y = (s) => T + (5 - s) * gap;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

    sv('rect', { class: 'fb-window', x: L + (lo - first) * cw, y: T - 16, width: S.span * cw, height: 5 * gap + 32, rx: 12 }, svg);
    for (let f = first; f <= last; f++) {
      if ([3, 5, 7, 9, 15, 17, 19, 21].includes(f)) sv('circle', { class: 'fb-inlay', cx: x(f), cy: T + 2.5 * gap, r: 5.5 }, svg);
      if (f === 12) {
        sv('circle', { class: 'fb-inlay', cx: x(f), cy: T + 1.5 * gap, r: 5.5 }, svg);
        sv('circle', { class: 'fb-inlay', cx: x(f), cy: T + 3.5 * gap, r: 5.5 }, svg);
      }
    }
    const wire = (xx, nut) => sv('line', { class: nut ? 'fb-nut' : 'fb-fret', x1: xx, x2: xx, y1: T, y2: T + 5 * gap }, svg);
    if (first >= 1) wire(L, first === 1);
    for (let f = first; f <= last; f++) wire(L + (f - first + 1) * cw, f === 0);
    for (let s = 0; s < 6; s++) sv('line', { class: 'fb-string', x1: L, x2: W - R, y1: y(s), y2: y(s), 'stroke-width': (1 + (5 - s) * 0.42).toFixed(2) }, svg);
    for (let f = first; f <= last; f++) {
      const t = sv('text', { class: 'fb-num' + (f >= lo && f <= hi ? ' in' : ''), x: x(f), y: H - 12 }, svg);
      t.textContent = f === 0 ? 'open' : String(f);
    }
    ['E', 'A', 'D', 'G', 'B', 'e'].forEach((nm, s) => {
      const t = sv('text', { class: 'fb-sname', x: 16, y: y(s) + 4 }, svg);
      t.textContent = nm;
    });
    FB = { x, y, dots: sv('g', {}, svg), cur: sv('circle', { class: 'fb-cur', r: 17.5, cx: -60, cy: -60 }, svg) };
  }

  function drawDots(ch) {
    FB.dots.textContent = '';
    if (!ch) return;
    E.chordDots(ch, S.material, S.pos, S.span, S.startTone).forEach((d) => {
      const g = sv('g', { class: 'dot ' + (d.root ? 'root' : d.chordTone ? 'tone' : 'scale') }, FB.dots);
      sv('circle', { cx: FB.x(d.f), cy: FB.y(d.s), r: 13 }, g);
      const t = sv('text', { x: FB.x(d.f), y: FB.y(d.s) + 0.5 }, g);
      t.textContent = S.labels === 'note' ? noteName(d.pitch) : degreeLabel(ch, d.iv);
    });
  }

  /* ---------- drawing: tab ---------- */

  function renderTab() {
    const host = $('tab');
    host.textContent = '';
    host.classList.toggle('full', !!S.tabFull);
    V.tabEls = []; V.tabRows = []; V.curRow = null;
    if (!M.total) { host.append(el('p', 'empty', 'Nothing to play yet.')); $('line-meta').textContent = ''; return; }
    const line = getLine(V.chorus);
    V.line = line;
    const tpbar = M.an.ticksPerBar, nb = M.range.to - M.range.from + 1;
    const step = S.subdiv === 'whole' ? tpbar : E.SUBDIV[S.subdiv];
    const perBar = Math.ceil(tpbar / step);
    const W = Math.max(280, Math.floor(lineWidth()) - 2);
    const PAD = 8;
    // phones get a slightly tighter minimum, so a bar of 8ths still fits two to a row
    const fit = Math.floor((W - 2 * PAD) / (W < 420 ? Math.max(perBar * 15.5 + 18, 96) : Math.max(perBar * 17 + 26, 100)));
    const bpr = fit >= 4 ? 4 : fit >= 2 ? 2 : 1;
    const barW = (W - 2 * PAD) / bpr;
    const G = 15, TOP = 34, H = TOP + 5 * G + 24;
    const byBar = new Map();
    line.notes.forEach((n, i) => { if (!byBar.has(n.bar)) byBar.set(n.bar, []); byBar.get(n.bar).push(i); });

    for (let r = 0; r * bpr < nb; r++) {
      const count = Math.min(bpr, nb - r * bpr);
      const firstBar = M.range.from + r * bpr;
      const row = el('div', 'row');
      const svg = sv('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img',
        'aria-label': 'Tab for bars ' + (firstBar + 1) + ' to ' + (firstBar + count) }, row);
      const x0 = PAD, x1 = PAD + count * barW;
      for (let s = 0; s < 6; s++) sv('line', { class: 't-line', x1: x0, x2: x1, y1: TOP + (5 - s) * G, y2: TOP + (5 - s) * G }, svg);
      for (let k = 0; k <= count; k++) sv('line', { class: 't-bar', x1: x0 + k * barW, x2: x0 + k * barW, y1: TOP, y2: TOP + 5 * G }, svg);
      for (let k = 0; k < count; k++) {
        const b = firstBar + k, bx = x0 + k * barW, bar = M.an.bars[b];
        const nx = (t) => bx + 15 + (t / tpbar) * (barW - 20);
        const tight = barW / bar.chords.length < 70;
        bar.chords.forEach((ch) => {
          const t = sv('text', { class: 't-chord', x: nx(ch.startTick) - 7, y: 20 }, svg);
          if (tight) t.style.fontSize = '13px';
          sv('tspan', {}, t).textContent = prettyAcc(ch.rootName);
          if (ch.suffix) { const q = sv('tspan', { class: 'q' }, t); q.textContent = prettySuffix(ch.suffix); if (tight) q.style.fontSize = '10.5px'; }
          if (ch.bassName) sv('tspan', { class: 'q' }, t).textContent = '/' + prettyAcc(ch.bassName);
        });
        sv('text', { class: 't-num', x: bx + 3, y: H - 6 }, svg).textContent = String(b + 1);
        (byBar.get(b) || []).forEach((i) => {
          const n = line.notes[i];
          const x = nx(n.tick - b * tpbar), y = TOP + (5 - n.s) * G;
          const g = sv('g', { class: 'n' + (n.ap ? ' ap' : n.iv === 0 ? ' rt' : ''), 'data-b': b }, svg);
          const w = n.f > 9 ? 17 : 12;
          sv('rect', { x: x - w / 2, y: y - 7, width: w, height: 14, rx: 4 }, g);
          sv('text', { x, y: y + 0.5 }, g).textContent = String(n.f);
          V.tabEls[i] = g; V.tabRows[i] = row;
        });
      }
      host.append(row);
    }
    V.lay = { W, PAD, bpr, byBar };
    renderStaff();
    if (V.note >= 0) noteOn(V.note, true);
    describeLine(line);
  }

  const noteOn = (i, on) => { [V.tabEls[i], V.stEls && V.stEls[i]].forEach((g) => { if (g) g.classList.toggle('on', on); }); };
  // Keep the row with note i at the top of the tab and of the staff, unless the whole form is shown.
  function followNote(i, smooth) {
    if (S.tabFull) return;
    [[$('tab'), V.tabRows[i]], [$('staff'), V.stRows && V.stRows[i]]].forEach(([box, row]) => {
      if (row) box.scrollTo({ top: Math.max(0, row.offsetTop - 2), behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  /*
   * Standard notation for the line in the tab, laid out bar for bar like it. Guitar music is written an
   * octave above where it sounds. There is no key signature: every accidental is written, once per bar.
   */
  function renderStaff() {
    const host = $('staff');
    host.textContent = '';
    host.classList.toggle('full', !!S.tabFull);
    V.stEls = []; V.stRows = [];
    const line = V.line, lay = V.lay;
    if (!line || !lay || !M.total) return;
    const { W, PAD, bpr, byBar } = lay;
    const tpbar = M.an.ticksPerBar, nb = M.range.to - M.range.from + 1;
    const step = S.subdiv === 'whole' ? tpbar : E.SUBDIV[S.subdiv];
    const G = 9, HALF = G / 2, CLEF = 30;
    const barW = (W - 2 * PAD - CLEF) / bpr;
    const LET = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 }, NAT = [0, 2, 4, 5, 7, 9, 11];
    // st: steps above the bottom line, which is E4 as written
    const at = line.notes.map((n) => {
      const name = M.an.spell(E.mod(n.pitch, 12));
      const acc = (name.match(/#/g) || []).length - (name.match(/b/g) || []).length;
      const L = LET[name[0]];
      const oct = Math.floor((n.pitch + 12 - acc - NAT[L]) / 12) - 1;
      return { st: oct * 7 + L - 30, acc, key: name[0] + oct };
    });
    const hi = Math.max(11, ...at.map((a) => a.st + 2)), lo = Math.min(-4, ...at.map((a) => a.st - 2));
    const Y0 = 26 + hi * HALF, H = Y0 - lo * HALF + 14;
    const y = (st) => Y0 - st * HALF;
    const beamed = step < E.TPB;

    for (let r = 0; r * bpr < nb; r++) {
      const count = Math.min(bpr, nb - r * bpr);
      const firstBar = M.range.from + r * bpr;
      const row = el('div', 'row');
      const svg = sv('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img',
        'aria-label': 'Notation for bars ' + (firstBar + 1) + ' to ' + (firstBar + count) }, row);
      const x0 = PAD, x1 = PAD + CLEF + count * barW;
      for (let k = 0; k < 5; k++) sv('line', { class: 's-line', x1: x0, x2: x1, y1: y(2 * k), y2: y(2 * k) }, svg);
      sv('line', { class: 't-bar', x1: x0, x2: x0, y1: y(8), y2: y(0) }, svg);
      const clef = sv('g', { class: 's-clef', transform: 'translate(' + (x0 + 5) + ',' + y(8) + ') scale(' + G + ')' }, svg);
      sv('path', { d: 'M1 3C1.5 2.75 1.75 3.3 1.35 3.75C.95 4.15 .2 3.9 .2 3.1C.2 2.3 .9 1.7 1.25 1C1.6 .3 1.65-.6 1.3-1C1.05-1.25 .8-.6 .85 0L1.35 4.3C1.45 5 .95 5.3 .6 4.95' }, clef);
      sv('circle', { cx: 0.74, cy: 4.82, r: 0.17 }, clef);
      for (let k = 0; k < count; k++) {
        const b = firstBar + k, bx = x0 + CLEF + k * barW, bar = M.an.bars[b];
        const nx = (t) => bx + 16 + (t / tpbar) * (barW - 20);
        sv('line', { class: 't-bar', x1: bx + barW, x2: bx + barW, y1: y(8), y2: y(0) }, svg);
        const tight = barW / bar.chords.length < 70;
        bar.chords.forEach((ch) => {
          const t = sv('text', { class: 't-chord', x: nx(ch.startTick) - 7, y: 18 }, svg);
          if (tight) t.style.fontSize = '13px';
          t.textContent = chordText(ch);
        });
        sv('text', { class: 't-num', x: bx + 3, y: H - 3 }, svg).textContent = String(b + 1);
        const held = new Map(); // accidentals already written in this bar
        const ids = byBar.get(b) || [];
        const groups = new Map(); // notes that share a beam: one beat's worth
        ids.forEach((i) => {
          const n = line.notes[i], a = at[i];
          const beat = beamed ? Math.floor((n.tick - b * tpbar) / E.TPB) : 'n' + i;
          if (!groups.has(beat)) groups.set(beat, []);
          groups.get(beat).push(i);
          const x = nx(n.tick - b * tpbar), ny = y(a.st);
          const g = sv('g', { class: 'sn' + (step >= 2 * E.TPB ? ' hollow' : '') }, svg);
          for (let l = -2; l >= a.st; l -= 2) sv('line', { class: 's-ledger', x1: x - 8.5, x2: x + 8.5, y1: y(l), y2: y(l) }, g);
          for (let l = 10; l <= a.st; l += 2) sv('line', { class: 's-ledger', x1: x - 8.5, x2: x + 8.5, y1: y(l), y2: y(l) }, g);
          if ((held.has(a.key) ? held.get(a.key) : 0) !== a.acc) {
            held.set(a.key, a.acc);
            const sign = a.acc === 0 ? '♮' : (a.acc > 0 ? '♯' : '♭').repeat(Math.abs(a.acc));
            sv('text', { class: 's-acc', x: x - 8, y: ny + 4.5 }, g).textContent = sign;
          }
          sv('ellipse', { cx: x, cy: ny, rx: 5.1, ry: 3.6, transform: 'rotate(-20 ' + x + ' ' + ny + ')' }, g);
          V.stEls[i] = g; V.stRows[i] = row;
        });
        if (!(S.subdiv === 'whole' && tpbar >= 4 * E.TPB)) groups.forEach((members) => { // whole notes have no stems
          const up = members.reduce((sum, i) => sum + at[i].st, 0) / members.length < 4;
          const ys = members.map((i) => y(at[i].st));
          const tip = up ? Math.min(...ys) - 29 : Math.max(...ys) + 29;
          const sx = (i) => nx(line.notes[i].tick - b * tpbar) + (up ? 4.7 : -4.7);
          members.forEach((i) => sv('line', { class: 's-stem', x1: sx(i), x2: sx(i), y1: y(at[i].st), y2: tip }, V.stEls[i]));
          if (!beamed) return;
          const xa = sx(members[0]), xb = sx(members[members.length - 1]);
          const beams = step <= 3 ? 2 : 1;
          for (let q = 0; q < beams; q++) {
            const by = tip + (up ? 1 : -1) * (2 + q * 6);
            if (members.length > 1) sv('line', { class: 's-beam', x1: xa, x2: xb, y1: by, y2: by }, svg);
            else sv('line', { class: 's-beam', x1: xa, x2: xa + 7, y1: by, y2: by + (up ? 5 : -5) }, svg); // a lone note gets a flag
          }
          if (step === 4 && members.length > 1) sv('text', { class: 's-tuplet', x: (xa + xb) / 2, y: up ? tip - 4 : tip + 12 }, svg).textContent = '3';
        });
      }
      host.append(row);
    }
  }

  function describeLine(line) {
    const what = { tone: ['Roots', '3rds', '5ths', '7ths'][S.startTone], arp: 'Arpeggios', triad: 'Triads', scale: 'Scales' }[S.material];
    const rhythm = { whole: 'whole notes', half: 'half notes', quarter: 'quarter notes', eighth: S.swing ? 'swing 8ths' : '8ths', triplet: '8th triplets', sixteenth: '16ths' }[S.subdiv];
    const turns = { '2': 'up on one chord, down on the next', '-2': 'down on one chord, up on the next' }[String(S.dir)];
    const how = S.mode === 'connect'
      ? 'connected through the changes, ' + (turns || 'starting ' + (S.fromTone ? 'from the ' + ['root', '3rd', '5th', '7th'][S.startTone] : S.dir > 0 ? 'from the lowest note' : 'from the highest note'))
      : (S.material === 'tone' ? '' : 'from the ' + ['root', '3rd', '5th', '7th'][S.startTone] + ', ')
        + { '1': 'ascending', '-1': 'descending', '2': 'up on one chord, down on the next', '-2': 'down on one chord, up on the next' }[String(S.dir)];
    const lead = S.material === 'scale' ? '' : { below: ' with a half step below each note', enclosure: ' with an enclosure around each note' }[S.approach] || '';
    let txt = what + lead + ' in ' + rhythm;
    if (S.material === 'tone' && S.subdiv === 'whole' && S.mode === 'restart') txt += ', one note on beat one of each bar';
    else txt += ', ' + how;
    if (S.mode === 'connect' && S.repeat !== 'same' && !P.fresh && V.chorus > 0) txt += ', time ' + (V.chorus + 1) + ' round';
    if (!line.notes.length) txt = 'No notes of these chords fall inside this position. Try a wider reach.';
    $('line-meta').textContent = txt;
    $('line-meta').classList.toggle('warn', !line.notes.length);
  }

  /* ---------- what is sounding now ---------- */

  function resetView() {
    if (V.bar >= 0 && V.cells[V.bar]) V.cells[V.bar].classList.remove('cur');
    if (V.note >= 0) noteOn(V.note, false);
    V.chorus = P.chorus; V.bar = -1; V.ci = -1; V.note = -1; V.curRow = null;
    if (FB) { FB.cur.setAttribute('cx', -60); FB.cur.setAttribute('cy', -60); }
  }

  function nextChord(bar, ci) {
    const chords = M.an.bars[bar].chords;
    if (ci + 1 < chords.length) return chords[ci + 1];
    const nx = bar === M.range.to || bar + 1 >= M.an.bars.length ? M.range.from : bar + 1;
    return M.an.bars[nx].chords[0];
  }

  function showChord(bar, ci, label) {
    const ch = M.an.bars[bar].chords[ci];
    $('now-label').textContent = label;
    fillChord($('now-chord'), ch);
    const one = ch.arp[S.startTone] != null ? ch.arp[S.startTone] : ch.arp[0];
    const ivs = S.material === 'tone' ? [one] : S.material === 'triad' ? ch.triad : S.material === 'scale' ? ch.scale.ivs : ch.arp;
    $('now-scale').textContent = S.material === 'scale'
      ? prettyAcc(ch.rootName) + ' ' + prettySuffix(ch.scale.name)
      : S.material === 'tone' ? 'The ' + (one === 0 ? 'root' : ['root', '3rd', '5th', '7th'][S.startTone]) + ' of the chord'
      : (S.material === 'triad' ? 'Triad' : 'Arpeggio') + ', fits ' + prettyAcc(ch.rootName) + ' ' + prettySuffix(ch.scale.name);
    $('now-notes').textContent = ivs.map((iv) => noteName(ch.rootPc + iv)).join('  ');
    $('now-next').textContent = chordText(nextChord(bar, ci));
    $('tp-chord').textContent = chordText(ch);
    $('tp-sub').textContent = label.charAt(0).toLowerCase() + label.slice(1);
    drawDots(ch);
  }

  // Not playing: show the bar the playhead is parked on, with its chord, shape and first note.
  function showCursor(keepTab) {
    if (!M.total) {
      $('now-label').textContent = 'No chart'; $('now-chord').textContent = '–'; $('tp-chord').textContent = ''; $('tp-sub').textContent = '';
      $('now-scale').textContent = ''; $('now-notes').textContent = ''; $('now-next').textContent = '';
      if (FB) drawDots(null);
      return;
    }
    const nb = M.an.bars.length, bar = barOf(P.tick);
    const atStart = P.fresh && P.tick === loopStart();
    if (V.bar >= 0 && V.cells[V.bar]) V.cells[V.bar].classList.remove('cur');
    if (V.note >= 0) noteOn(V.note, false);
    V.bar = bar; V.ci = 0; V.note = -1; V.tick = bar * M.an.ticksPerBar; V.chorus = P.chorus;
    if (!atStart && V.cells[bar]) { V.cells[bar].classList.add('cur'); revealBar(bar); }
    const span = M.range.to - M.range.from + 1;
    showChord(bar, 0, atStart
      ? 'Ready, ' + (span === 1 ? 'bar ' + (M.range.from + 1) : 'bars ' + (M.range.from + 1) + '–' + (M.range.to + 1))
      : (P.fresh ? 'Ready' : 'Paused') + ', bar ' + (bar + 1) + ' of ' + nb);
    FB.cur.setAttribute('cx', -60); FB.cur.setAttribute('cy', -60);
    if (keepTab || atStart) return;
    const L = getLine(P.chorus);
    if (L !== V.line) renderTab();
    const idx = L.noteAt[bar * M.an.ticksPerBar];
    if (idx >= 0 && L.notes[idx].bar === bar) {
      V.note = idx;
      const n = L.notes[idx];
      FB.cur.setAttribute('cx', FB.x(n.f)); FB.cur.setAttribute('cy', FB.y(n.s));
      if (V.tabEls[idx]) { noteOn(idx, true); followNote(idx, false); }
    }
  }
  const showIdle = showCursor;

  function pulse() {
    const b = $('beat');
    if (reduceMotion || !b.animate) return;
    b.animate([{ opacity: 1, transform: 'scale(1.5)' }, { opacity: 0.25, transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' });
  }

  function showTick(tick, chorus, beat) {
    if (tick < 0) { if (beat) pulse(); $('now-label').textContent = 'Count-in'; $('tp-sub').textContent = 'count-in'; return; }
    if (tick % E.TPB === 0) pulse();
    if (tick >= M.total) return;
    const L = getLine(chorus);
    if (chorus !== V.chorus || L !== V.line) {
      if (V.note >= 0) noteOn(V.note, false);
      V.chorus = chorus; V.note = -1;
      if (L !== V.line) renderTab();
    }
    V.tick = tick;
    const tpbar = M.an.ticksPerBar;
    const bar = Math.floor(tick / tpbar);
    const bt = tick - bar * tpbar;
    const chords = M.an.bars[bar].chords;
    let ci = 0;
    for (let i = chords.length - 1; i >= 0; i--) if (bt >= chords[i].startTick) { ci = i; break; }
    if (bar !== V.bar || ci !== V.ci || V.stale || $('now-label').textContent === 'Count-in') {
      V.stale = false;
      if (V.bar >= 0 && V.cells[V.bar]) V.cells[V.bar].classList.remove('cur');
      V.bar = bar; V.ci = ci;
      if (V.cells[bar]) { V.cells[bar].classList.add('cur'); if (bar !== V.shownBar) revealBar(bar); }
      V.shownBar = bar;
      const turn = S.guide === 'trade' && !T.on && CR.phase !== 'demo'
        ? (guidePlays(bar, chorus) ? 'Listen · ' : 'Your turn · ') : '';
      showChord(bar, ci, turn + 'Bar ' + (bar + 1) + ' of ' + M.an.bars.length + (chorus > 0 ? ', time ' + (chorus + 1) + ' round' : ''));
    }
    const idx = L.noteAt[tick];
    if (idx !== V.note) {
      if (V.note >= 0) noteOn(V.note, false);
      V.note = idx;
      if (idx >= 0) {
        const n = L.notes[idx];
        FB.cur.setAttribute('cx', FB.x(n.f)); FB.cur.setAttribute('cy', FB.y(n.s));
        if (V.tabEls[idx]) {
          noteOn(idx, true);
          if (V.tabRows[idx] !== V.curRow) { V.curRow = V.tabRows[idx]; followNote(idx, !reduceMotion); }
        }
      }
    }
  }

  /* ---------- controls ---------- */

  // 'auto' follows the device; 'light' and 'dark' override it. A line in the page's head does the same before first paint.
  function applyTheme() {
    if (S.theme === 'light' || S.theme === 'dark') document.documentElement.dataset.theme = S.theme;
    else delete document.documentElement.dataset.theme;
  }

  function syncControls() {
    if (S.material === 'triad' && S.startTone === 3) S.startTone = 0;
    document.querySelectorAll('.seg').forEach((seg) => {
      const key = seg.dataset.key;
      if (!key) return; // the daily goal keeps its own choices
      seg.querySelectorAll('button').forEach((b) => {
        const cur = key === 'subdiv' && S.swing && S.subdiv === 'eighth' ? 'swing' : String(S[key]);
        b.setAttribute('aria-checked', String(cur === b.dataset.val));
        let off = false;
        if (key === 'startTone') off = S.material !== 'tone' && (S.mode === 'connect' || (S.material === 'triad' && b.dataset.val === '3'));
        if (key === 'repeat') off = S.mode !== 'connect'; // a line that restarts on each chord is the same every time anyway
        if (key === 'approach') off = S.material === 'scale'; // lead-in notes go around chord tones
        if (key === 'domRule') off = !usesScales();
        b.disabled = off;
      });
    });
    $('l-dir').textContent = S.mode === 'connect' && Math.abs(S.dir) === 1 ? 'Start going' : 'Direction';
    $('l-repeat').textContent = S.mode === 'connect' ? 'Each time round' : 'Each time round, for connected lines only';
    $('l-start').textContent = S.material === 'tone' ? 'Which note' : 'Start each chord on';
    $('l-approach').textContent = S.material === 'scale' ? 'Lead-in notes, for arpeggios and triads' : 'Lead-in notes';
    $('l-domrule').textContent = usesScales() ? 'Scales on dominant 7ths' : 'Scales on dominant 7ths, for scales and enclosures';
    $('chart').classList.toggle('with-scales', usesScales());
    $('scale-hint').hidden = !usesScales();
    $('scale-hint').textContent = {
      chart: 'Each chord on the chart shows its scale under it. Tap one to choose another for that chord.',
      melodic: 'Dominant 7ths that resolve down a fifth take the altered scale; the others take Lydian dominant. Tap a scale on the chart to change one chord.',
      harmonic: 'Dominant 7ths that resolve down a fifth take the harmonic minor of the chord they resolve to. Tap a scale on the chart to change one chord.',
    }[S.domRule];
    $('tempo').value = S.tempo; $('tempo-num').value = S.tempo;
    $('countin').checked = !!S.countIn; $('click24').checked = !!S.click24;
    $('style').value = S.style;
    $('guide-mode').value = S.guide;
    $('style').options[0].textContent = "The tune's own: " + STYLE_NAMES[tuneStyle()] + (M.an && M.an.beatsPerBar === 3 && tuneStyle() !== 'ballad' ? ' waltz' : '');
    $('tab-full').checked = !!S.tabFull;
    $('trainer-on').checked = S.trainer.on;
    $('trainer-from').value = S.trainer.from; $('trainer-to').value = S.trainer.to; $('trainer-step').value = S.trainer.step;
    $('trainer').classList.toggle('off', !S.trainer.on);
    trainerStatus();
    ['click', 'chords', 'bass', 'line'].forEach((k) => { $('vol-' + k).value = Math.round(S.vol[k] * 100); });
    const hi = S.pos + S.span - 1;
    $('pos-out').textContent = S.pos === 0 ? 'Open position' : 'Position ' + ROMAN[S.pos];
    $('pos-frets').textContent = 'Frets ' + S.pos + '–' + hi;
    soundSummary();
    courseStrip();
    fillTemplates();
    syncChips();
  }

  // Each chip shows the choice it holds, so the pattern row reads as one sentence.
  const CHIP_NAMES = { material: 'Play', subdiv: 'Rhythm', dir: 'Direction', mode: 'Line', startTone: 'Start each chord on', span: 'Reach' };
  function chipText(key) {
    const seg = document.querySelector('.seg[data-key="' + key + '"]');
    const on = seg && seg.querySelector('button[aria-checked="true"]');
    const txt = on ? on.textContent : '';
    if (key === 'startTone') return S.material === 'tone' ? ['The root', 'The 3rd', 'The 5th', 'The 7th'][S.startTone] : 'From the ' + ['root', '3rd', '5th', '7th'][S.startTone];
    if (key === 'dir' && S.mode === 'connect' && Math.abs(S.dir) === 1) return S.dir > 0 ? 'Start going up' : 'Start going down';
    if (key === 'span') return 'Reach ' + S.span + ' frets';
    return txt;
  }
  function syncChips() {
    document.querySelectorAll('.chip[data-chip]').forEach((c) => {
      const key = c.dataset.chip, txt = chipText(key);
      c.querySelector('.chip-v').textContent = txt;
      c.setAttribute('aria-label', (key === 'startTone' && S.material === 'tone' ? 'Which note' : CHIP_NAMES[key]) + ': ' + txt);
      // a choice that cannot change the line right now leaves the sentence
      const seg = document.querySelector('.seg[data-key="' + key + '"]');
      c.hidden = !!seg && Array.from(seg.querySelectorAll('button')).every((b) => b.disabled);
    });
    const extra = [S.approach !== 'none' && S.material !== 'scale', S.domRule !== 'chart' && usesScales(), S.repeat !== 'continue' && S.mode === 'connect'].filter(Boolean).length;
    const more = $('more-chip');
    more.classList.toggle('set', extra > 0);

    more.setAttribute('aria-label', 'More pattern settings' + (extra ? ', ' + extra + ' changed' : ''));
  }

  function soundSummary() {
    $('sound-sum').textContent = [STYLE_NAMES[styleNow()] + (M.an && M.an.beatsPerBar === 3 && styleNow() !== 'ballad' ? ' waltz' : ''), S.countIn ? 'count-in' : 'no count-in', S.click24 ? 'click on 2 and 4' : '']
      .filter(Boolean).join(', ');
  }

  function fillSongSelect() {
    const sel = $('song');
    sel.textContent = '';
    const g1 = el('optgroup'); g1.label = 'Standards';
    E.SONGS.slice().sort((a, b) => a.title.replace(/^The /, '').localeCompare(b.title.replace(/^The /, '')))
      .forEach((s) => { const o = el('option', null, s.title); o.value = s.id; g1.append(o); });
    sel.append(g1);
    const g3 = el('optgroup'); g3.label = 'Chord drills';
    E.DRILLS.forEach((d) => { const o = el('option', null, d.title); o.value = d.id; g3.append(o); });
    sel.append(g3);
    if (S.custom.length) {
      const g2 = el('optgroup'); g2.label = 'My charts';
      S.custom.forEach((s) => { const o = el('option', null, s.title); o.value = s.id; g2.append(o); });
      sel.append(g2);
    }
    sel.value = S.songId;
  }

  function fillKeySelect() {
    const sel = $('key');
    sel.textContent = '';
    for (let t = 0; t < 12; t++) {
      const o = el('option', null, prettyAcc(E.keyNameFor(currentSong(), t).replace(/m$/, '')) + (/m$/.test(E.keyNameFor(currentSong(), t)) ? 'm' : '') + (t === 0 ? ' (original)' : ''));
      o.value = String(t);
      sel.append(o);
    }
    sel.value = String(S.transpose);
  }

  // full: the song, key or chart changed. Otherwise only how the line is built.
  function refresh(full) {
    if (full) {
      buildModel();
      P.tick = M.total ? loopStart() : 0; P.countIn = 0;
      if (!P.playing) { P.fresh = true; P.chorus = 0; P.base = 0; }
      fillKeySelect();
      renderChart();
    }
    if (!full) buildBacking(); // the rhythm of the line decides how the chords swing
    P.lines.clear(); P.base = P.chorus; P.queue.length = 0;
    if (P.tick >= M.total) P.tick = M.total ? loopStart() : 0;
    if (T.on) { T.scorer.clear(); T.loop = null; }
    resetView();
    syncControls();
    drawFretboard();
    renderTab();
    if (!M.total && P.playing) stop();
    if (!P.playing) showCursor();
    else if (M.total) drawDots(M.an.bars[barOf(P.tick)].chords[0]);
    setPlayUI();
    saveState();
  }

  /* ---------- exercises: save, load, share ---------- */

  const EX_FIELDS = ['transpose', 'tempo', 'swing', 'click24', 'countIn', 'guide', 'material', 'mode', 'startTone', 'dir', 'subdiv', 'pos', 'span', 'repeat', 'approach', 'domRule', 'style', 'fromTone'];
  const newExId = () => 'ex_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const num = (v, lo, hi, d) => (Number.isFinite(+v) ? clamp(Math.round(+v), lo, hi) : d);
  const oneOf = (v, list, d) => (list.includes(v) ? v : d);

  // Everything that comes from storage, the account or a pasted code passes through here.
  function normalizeEx(r) {
    if (!r || typeof r !== 'object') return null;
    const ex = {
      kind: 'exercise', v: 1,
      id: typeof r.id === 'string' && /^[A-Za-z0-9_]{3,40}$/.test(r.id) ? r.id : newExId(),
      name: String(r.name || 'Untitled exercise').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Untitled exercise',
      updatedAt: Number.isFinite(+r.updatedAt) ? +r.updatedAt : Date.now(),
    };
    if (r.song && typeof r.song === 'object') {
      const chart = String(r.song.chart || '').slice(0, 8000);
      const key = String(r.song.key || 'C').trim().slice(0, 6);
      const parsed = E.parseChart(chart);
      if (parsed.errors.length || !parsed.bars.length || !E.parseNoteName(key)) return null;
      ex.song = { title: String(r.song.title || 'Untitled').trim().slice(0, 80) || 'Untitled', key, beatsPerBar: +r.song.beatsPerBar === 3 ? 3 : 4, chart };
    } else if (typeof r.songId === 'string' && r.songId) ex.songId = r.songId.slice(0, 60);
    else return null;
    ex.transpose = num(r.transpose, 0, 11, 0);
    ex.tempo = num(r.tempo, 40, 260, 96);
    ex.swing = !!r.swing; ex.click24 = !!r.click24; ex.countIn = r.countIn !== false;
    ex.material = oneOf(r.material, ['tone', 'arp', 'triad', 'scale'], 'arp');
    ex.mode = oneOf(r.mode, ['restart', 'connect'], 'restart');
    ex.startTone = num(r.startTone, 0, 3, 0);
    ex.dir = [1, -1, 2, -2].includes(+r.dir) ? +r.dir : 1;
    ex.subdiv = oneOf(r.subdiv, ['whole', 'half', 'quarter', 'eighth', 'triplet', 'sixteenth'], 'eighth');
    ex.pos = num(r.pos, 0, MAX_POS, 5);
    ex.repeat = oneOf(r.repeat, ['continue', 'same'], 'continue');
    ex.span = oneOf(+r.span, [4, 5, 6], 5);
    ex.approach = oneOf(r.approach, ['none', 'below', 'enclosure'], 'none');
    ex.style = oneOf(r.style, ['auto', 'swing', 'bossa', 'ballad'], 'auto');
    ex.guide = oneOf(r.guide, ['always', 'trade', 'off'], 'always');
    ex.swing = ex.swing && ex.subdiv === 'eighth';
    ex.domRule = oneOf(r.domRule, ['chart', 'melodic', 'harmonic'], 'chart');
    ex.scales = cleanPicks(r.scales);
    const lp = r.loop;
    ex.loop = lp && Number.isFinite(+lp.from) && Number.isFinite(+lp.to) && +lp.from >= 0 && +lp.to >= +lp.from
      ? { from: Math.round(+lp.from), to: Math.round(+lp.to) } : null;
    const t = r.trainer && typeof r.trainer === 'object' ? r.trainer : {};
    ex.trainer = { on: !!t.on, from: num(t.from, 40, 260, 80), to: num(t.to, 40, 260, 140), step: num(t.step, 1, 40, 5) };
    return ex;
  }

  function captureExercise(name, id) {
    const song = currentSong();
    const raw = { id, name, updatedAt: Date.now(), loop: S.loop, trainer: S.trainer, scales: S.scalePicks[song.id] };
    EX_FIELDS.forEach((k) => { raw[k] = S[k]; });
    if (song.custom) raw.song = { title: song.title, key: song.key, beatsPerBar: song.beatsPerBar, chart: song.chart };
    else raw.songId = song.id;
    return normalizeEx(raw);
  }

  function applyExercise(ex) {
    let songId = ex.songId;
    if (ex.song) {
      let mine = S.custom.find((c) => c.title === ex.song.title && c.chart === ex.song.chart && c.key === ex.song.key);
      if (!mine) {
        mine = Object.assign({ id: 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), custom: true }, ex.song);
        S.custom.push(mine);
      }
      songId = mine.id;
    } else if (!E.SONGS.concat(E.DRILLS).some((s) => s.id === songId)) {
      exMsg('"' + ex.name + '" uses a tune this page does not have.', true);
      return false;
    }
    stop();
    EX_FIELDS.forEach((k) => { S[k] = ex[k]; });
    S.songId = songId; S.course.cur = null;
    if (ex.scales) S.scalePicks[songId] = Object.assign({}, ex.scales); else delete S.scalePicks[songId];
    S.loop = ex.loop ? { from: ex.loop.from, to: ex.loop.to } : null;
    S.trainer = Object.assign({}, ex.trainer);
    if (S.trainer.on) S.tempo = S.trainer.from;
    sanitize();
    fillSongSelect();
    refresh(true);
    if (!$('editor').hidden) fillEditor();
    return true;
  }

  const b64 = {
    enc(str) { let bin = ''; new TextEncoder().encode(str).forEach((c) => { bin += String.fromCharCode(c); }); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec(code) { const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/')); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); },
  };
  function encodeEx(ex) {
    const o = Object.assign({}, ex);
    delete o.id; delete o.updatedAt; delete o.kind;
    return 'CT1.' + b64.enc(JSON.stringify(o));
  }
  function decodeEx(text) {
    const m = /CT1\.([A-Za-z0-9_-]+)/.exec(String(text || ''));
    if (!m) return null;
    try { const raw = JSON.parse(b64.dec(m[1])); delete raw.id; return normalizeEx(raw); } catch (e) { return null; }
  }

  function exMsg(text, bad) { const m = $('ex-msg'); m.textContent = text || ''; m.classList.toggle('bad', !!bad); }

  function renderExercises() {
    const sel = $('ex-select');
    sel.textContent = '';
    const n = S.exercises.length;
    const first = el('option', null, n ? 'Choose one of ' + n + ' saved…' : 'Nothing saved yet');
    first.value = '';
    sel.append(first);
    S.exercises.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((ex) => {
      const o = el('option', null, ex.name);
      o.value = ex.id;
      sel.append(o);
    });
    sel.value = S.exCurrent || '';
    sel.disabled = !n;
    $('ex-delete').hidden = !S.exCurrent;
    const cur = S.exercises.find((x) => x.id === S.exCurrent);
    $('ex-current').textContent = cur ? cur.name : '';
    $('ex-sum').textContent = n ? n + ' saved' : 'none saved yet';
    $('ex-where').textContent = 'An exercise keeps everything: the tune, key, looped bars, tempo, speed trainer, position and pattern. '
      + (Cloud.ok ? 'Yours are saved to your Claude account and follow you across devices.' : 'Yours are saved in this browser.');
  }

  // Optional account storage. Without it everything still works from this browser's storage.
  const Cloud = { col: null, ok: false };
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  async function cloudPut(ex) {
    if (!Cloud.ok) return;
    try { await Cloud.col.doc(ex.id).set(JSON.parse(JSON.stringify(ex))); }
    catch (e) { Cloud.ok = false; renderExercises(); }
  }
  async function cloudDelete(id) {
    if (Cloud.ok) {
      try { await Cloud.col.doc(id).delete(); return; } catch (e) { Cloud.ok = false; renderExercises(); }
    }
    S.exGone.push(id); S.exGone = S.exGone.slice(-200); saveState();
  }
  async function cloudInit() {
    try {
      if (!window.claude || typeof window.claude.use !== 'function') return;
      const db = await window.claude.use('db');
      const user = await window.claude.use('user');
      if (!db || !user) return;
      const uid = await user.id();
      if (!uid) return;
      Cloud.col = db.collection('data/users/' + uid);
      const snap = await withTimeout(Cloud.col.get(), 10000);
      Cloud.ok = true;
      const remote = new Map();
      snap.docs.forEach((d) => {
        const body = d.exists ? d.data() : null;
        const norm = body && body.kind === 'exercise' ? normalizeEx : body && body.kind === 'template' ? normalizeTpl : null;
        if (!norm) return;
        const item = norm(Object.assign({}, body, { id: d.id }));
        if (item) remote.set(item.id, item);
      });
      const gone = new Set(S.exGone);
      S.exGone = [];
      for (const [id, ex] of remote) {
        if (gone.has(id)) { await cloudDelete(id); continue; }
        const list = ex.kind === 'template' ? S.templates : S.exercises;
        const i = list.findIndex((e) => e.id === id);
        if (i < 0) list.push(ex);
        else if (ex.updatedAt > list[i].updatedAt) list[i] = ex;
      }
      for (const ex of S.exercises.concat(S.templates)) {
        const r = remote.get(ex.id);
        if (!r || r.updatedAt < ex.updatedAt) await cloudPut(ex);
      }
      saveState();
    } catch (e) { Cloud.ok = false; }
    renderExercises();
    fillTemplates();
  }

  function wireExercises() {
    $('ex-select').addEventListener('change', (e) => {
      const ex = S.exercises.find((x) => x.id === e.target.value);
      if (!ex) { S.exCurrent = null; renderExercises(); saveState(); return; }
      if (!applyExercise(ex)) { renderExercises(); return; }
      S.exCurrent = ex.id; $('ex-name').value = ex.name;
      exMsg('Loaded "' + ex.name + '".');
      renderExercises(); saveState();
    });
    $('ex-save').addEventListener('click', () => {
      const name = $('ex-name').value.replace(/\s+/g, ' ').trim();
      if (!name) { exMsg('Give the exercise a name first.', true); $('ex-name').focus(); return; }
      const old = S.exercises.find((x) => x.name.toLowerCase() === name.toLowerCase());
      const ex = captureExercise(name, old ? old.id : newExId());
      if (!ex) { exMsg('This setup cannot be saved. Check the chart in the editor.', true); return; }
      if (old) S.exercises[S.exercises.indexOf(old)] = ex; else S.exercises.push(ex);
      S.exCurrent = ex.id;
      exMsg(old ? 'Updated "' + ex.name + '".' : 'Saved "' + ex.name + '".');
      renderExercises(); saveState();
      cloudPut(ex);
    });
    $('ex-delete').addEventListener('click', () => {
      const ex = S.exercises.find((x) => x.id === S.exCurrent);
      if (!ex) return;
      S.exercises = S.exercises.filter((x) => x.id !== ex.id);
      S.exCurrent = null;
      exMsg('Deleted "' + ex.name + '".');
      renderExercises(); saveState();
      cloudDelete(ex.id);
    });
    $('ex-copy').addEventListener('click', () => {
      const name = $('ex-name').value.replace(/\s+/g, ' ').trim() || M.song.title + ' exercise';
      const ex = captureExercise(name, newExId());
      if (!ex) { exMsg('This setup cannot be shared. Check the chart in the editor.', true); return; }
      const code = encodeEx(ex);
      const manual = () => {
        $('ex-code').value = code; $('ex-code').focus(); $('ex-code').select();
        exMsg('Copying is blocked here. The code is in the box below, selected, ready to copy.', true);
      };
      const done = () => exMsg('Code for "' + ex.name + '" copied. Send it to anyone; they paste it under "Open code".');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, manual);
        else manual();
      } catch (e) { manual(); }
    });
    const openCode = () => {
      const ex = decodeEx($('ex-code').value);
      if (!ex) { exMsg('That is not a Changes Trainer code. It starts with "CT1." and has no spaces.', true); return; }
      if (!applyExercise(ex)) return;
      const same = S.exercises.find((x) => x.name.toLowerCase() === ex.name.toLowerCase());
      if (same) { ex.id = same.id; S.exercises[S.exercises.indexOf(same)] = ex; } else S.exercises.push(ex);
      ex.updatedAt = Date.now();
      S.exCurrent = ex.id; $('ex-name').value = ex.name; $('ex-code').value = '';
      exMsg('Opened "' + ex.name + '" and added it to your saved exercises.');
      renderExercises(); saveState();
      cloudPut(ex);
    };
    $('ex-open').addEventListener('click', openCode);
    $('ex-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); openCode(); } });
    $('ex-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('ex-save').click(); } });
  }

  /* ---------- test mode: listen through the microphone and score the line ---------- */

  // Test mode is switched off for now. The code stays; `window.__ctTestMode = true` before load brings it back (the tests do).
  const HAS_TEST = window.__ctTestMode === true;
  if (HAS_TEST) document.body.classList.add('has-test');
  const T = { on: false, stream: null, src: null, an: null, buf: null, timer: 0, scorer: null, simBus: null, loop: null, history: [], frames: 0, calibrating: false };
  const defaultLatency = () => { const c = A.ctx; return Math.min(0.4, ((c && (c.outputLatency || c.baseLatency)) || 0.02) + 0.03); };
  const micLatency = () => (S.micLatency != null ? S.micLatency / 1000 : defaultLatency());

  function testMsg(text, bad) { const m = $('test-msg'); m.textContent = text; m.classList.toggle('bad', !!bad); }

  function resetScore() {
    T.loop = null; T.history = [];
    V.tabEls.forEach((g) => { if (g) g.classList.remove('ok', 'off', 'bad'); });
    if (T.on) { T.scorer.clear(); paintScore(); }
  }

  const pctOf = (L) => (L.total ? Math.round((100 * (L.ok + 0.5 * L.off)) / L.total) : 0);

  function paintScore() {
    const L = T.loop;
    $('score-pct').textContent = L && L.total ? pctOf(L) + '%' : '–';
    let txt = 'Play to get a score.';
    if (L && L.total) {
      const bad = L.wrong + L.missed;
      txt = (L.ok + L.off) + ' of ' + L.total + ' notes right, ' + L.ok + ' on time';
      if (L.off) txt += ', ' + L.off + ' early or late';
      if (bad) txt += ', ' + bad + ' wrong or missed';
      if (L.n >= 4) {
        const ms = Math.round((L.sum / L.n) * 1000);
        txt += Math.abs(ms) < 12 ? ', timing centred' : ', ' + Math.abs(ms) + ' ms ' + (ms > 0 ? 'late' : 'early') + ' on average';
      }
    }
    $('score-detail').textContent = txt;
    $('score-history').textContent = T.history.length ? 'Loops before this one: ' + T.history.map((h) => pctOf(h) + '%').join(', ') : '';
    $('test-sum').textContent = !T.on ? 'Off' : L && L.total ? pctOf(L) + '% this loop' : 'Listening';
  }

  function applyVerdict(v) {
    if (!T.loop || T.loop.chorus !== v.chorus) {
      if (T.loop && T.loop.total) T.history = T.history.concat(T.loop).slice(-6);
      T.loop = { chorus: v.chorus, total: 0, ok: 0, off: 0, wrong: 0, missed: 0, sum: 0, n: 0 };
    }
    const L = T.loop;
    L.total++; L[v.result]++;
    courseVerdict(v);
    if (v.offset != null) { L.sum += v.offset; L.n++; }
    if (P.lines.get(v.chorus) === V.line) {
      const g = V.tabEls[v.idx];
      if (g) { g.classList.remove('ok', 'off', 'bad'); g.classList.add(v.result === 'ok' ? 'ok' : v.result === 'off' ? 'off' : 'bad'); }
    }
  }

  function listen() {
    const ctx = A.ctx;
    T.an.getFloatTimeDomainData(T.buf);
    const r = E.detectPitch(T.buf, ctx.sampleRate);
    const now = ctx.currentTime;
    const midi = T.scorer.pushFrame(now, r);
    if (++T.frames % 5 === 0) {
      const db = 20 * Math.log10(Math.max(r.rms, 1e-5));
      $('mic-level').style.width = clamp(((db + 60) / 60) * 100, 0, 100).toFixed(0) + '%';
      $('mic-note').textContent = midi == null ? '–' : prettyAcc(M.an.spell(midi % 12)) + (Math.floor(midi / 12) - 1);
    }
    const verdicts = T.scorer.advance(now);
    if (verdicts.length) { verdicts.forEach(applyVerdict); paintScore(); }
  }

  async function testOn() {
    if (T.on) return true;
    const refuse = (text) => { $('test-on').checked = false; testMsg(text, true); return false; };
    const IN_CLAUDE = 'Pages inside Claude cannot use a microphone. Open the trainer at its own web address to use test mode.';
    if (!A.init()) return refuse('This browser has no Web Audio, so test mode cannot run.');
    try { await A.ctx.resume(); } catch (e) { /* resumes on Play */ }
    const ctx = A.ctx;
    const an = ctx.createAnalyser();
    an.fftSize = 2048; an.smoothingTimeConstant = 0;
    if (window.__ctSim) { T.simBus = ctx.createGain(); T.simBus.connect(an); } // self-test: a scripted player instead of a microphone
    else {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return refuse(window.claude ? IN_CLAUDE : 'This browser cannot reach a microphone on this page. Test mode needs an https or localhost address.');
      try {
        T.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
      } catch (e) {
        return refuse(window.claude ? IN_CLAUDE : 'The microphone is blocked. Allow it for this site in the browser\'s address bar, then tick the box again.');
      }
      T.src = ctx.createMediaStreamSource(T.stream);
      T.src.connect(an);
    }
    T.an = an; T.buf = new Float32Array(an.fftSize);
    T.scorer = E.createScorer({ latency: micLatency() });
    T.on = true; T.loop = null; T.history = [];
    $('mic-latency').value = Math.round(micLatency() * 1000);
    $('score').hidden = false;
    toolsFlag();
    testMsg('Listening. Wear headphones so the microphone hears only your guitar. The guide line is silent while test mode is on.');
    paintScore();
    T.timer = setInterval(listen, 12);
    return true;
  }

  function testOff() {
    if (!T.on) return;
    clearInterval(T.timer);
    if (T.stream) T.stream.getTracks().forEach((t) => t.stop());
    if (T.src) T.src.disconnect();
    if (T.simBus) T.simBus.disconnect();
    T.on = false; T.stream = null; T.src = null; T.simBus = null; T.an = null;
    $('score').hidden = true;
    toolsFlag();
    $('mic-level').style.width = '0'; $('mic-note').textContent = '–';
    V.tabEls.forEach((g) => { if (g) g.classList.remove('ok', 'off', 'bad'); });
    testMsg('Wear headphones so the microphone hears only your guitar. The guide line is silent while test mode is on.');
    paintScore();
  }

  function simTone(pitch, t, len) {
    const c = A.ctx, o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = A.hz(pitch);
    lp.type = 'lowpass'; lp.frequency.value = 3000;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0005, t + (len || 0.45));
    o.connect(lp); lp.connect(g); g.connect(T.simBus);
    o.start(t); o.stop(t + (len || 0.45) + 0.05);
  }
  function simNote(i, time, pitch) {
    const sim = window.__ctSim;
    if (sim.skipEvery && i % sim.skipEvery === sim.skipEvery - 1) return;
    const wrong = sim.wrongEvery && i % sim.wrongEvery === sim.wrongEvery - 1;
    const late = sim.lateEvery && i % sim.lateEvery === sim.lateEvery - 1;
    simTone(pitch + (wrong ? 2 : 0), time + (sim.offset || 0) + (late ? sim.lateBy || 0.11 : 0));
  }

  // Eight clicks, one note on each: the middle gap between click and note becomes the timing offset.
  function calibrate() {
    if (T.calibrating) return;
    if (!T.on) { testMsg('Turn test mode on first, then calibrate.', true); return; }
    pause();
    const ctx = A.ctx, beat = 60 / 84, lead = 4, count = 8, t0 = ctx.currentTime + 0.3;
    T.calibrating = true;
    A.open();
    for (let k = 0; k < lead + count; k++) {
      A.click(t0 + k * beat, k === 0 || k === lead);
      if (T.simBus && k >= lead) simTone(52, t0 + k * beat + (window.__ctSim.calOffset || 0), 0.3);
    }
    testMsg('Four clicks to get ready, then play any one note on each of the next eight clicks.');
    setTimeout(() => {
      T.calibrating = false;
      if (!T.on) return;
      const gaps = [];
      for (let k = lead; k < lead + count; k++) {
        const c = t0 + k * beat;
        const ev = T.scorer.eventsBetween(c - 0.1, c + 0.4).sort((x, y) => Math.abs(x.t - c) - Math.abs(y.t - c))[0];
        if (ev) gaps.push(ev.t - c);
      }
      if (gaps.length < 5) { testMsg('Heard only ' + gaps.length + ' of the 8 notes, so nothing was changed. Check the level meter moves when you play, then calibrate again.', true); return; }
      gaps.sort((x, y) => x - y);
      S.micLatency = clamp(Math.round((gaps[Math.floor(gaps.length / 2)] - 0.02) * 1000), 0, 400);
      $('mic-latency').value = S.micLatency;
      T.scorer.setLatency(micLatency());
      saveState();
      testMsg('Timing offset set to ' + S.micLatency + ' ms from ' + gaps.length + ' notes.');
    }, (0.3 + (lead + count) * beat + 0.5) * 1000);
  }

  function wireTest() {
    $('test-on').addEventListener('change', (e) => { if (e.target.checked) testOn(); else testOff(); });
    $('mic-latency').addEventListener('change', (e) => {
      S.micLatency = clamp(Math.round(+e.target.value) || 0, 0, 400);
      e.target.value = S.micLatency;
      if (T.on) T.scorer.setLatency(micLatency());
      saveState();
    });
    $('mic-cal').addEventListener('click', calibrate);
    if (S.micLatency != null) $('mic-latency').value = S.micLatency;
  }

  /* ---------- course: a graded path, one minute a step, progress kept ---------- */

  const PAT0 = { material: 'arp', mode: 'restart', startTone: 0, dir: 1, subdiv: 'quarter', swing: false, approach: 'none', domRule: 'chart', fromTone: false };
  // [id, title, what to do and why, pattern settings that differ from PAT0]
  const CHORD_STEPS = [
    ['root', 'Play the root', 'Find every root inside these frets, low to high. The root is home: every other note is heard against it.', { material: 'tone', startTone: 0, subdiv: 'half' }],
    ['3rd', 'Play the 3rd', 'Only the 3rd. It is the note that makes a chord major or minor, so it is the first one to aim for.', { material: 'tone', startTone: 1, subdiv: 'half' }],
    ['7th', 'Play the 7th', 'Only the 7th. With the 3rd it tells the ear which kind of chord this is.', { material: 'tone', startTone: 3, subdiv: 'half' }],
    ['triad', 'Play the triad', 'Root, 3rd and 5th in quarter notes, up from the lowest root. Say the numbers as you play them.', { material: 'triad' }],
    ['arp', 'Play the arpeggio', 'Root, 3rd, 5th, 7th: the whole chord, one note at a time. Everything after this is built from it.', {}],
    ['scale', 'Play the scale', 'Play the scale in eighth notes. Listen for chord tones as you pass them.', { material: 'scale', subdiv: 'eighth' }],
  ];
  const CONNECT_STEPS = [
    ['arp-connect', 'Connect the arpeggios', 'No restarts: keep going up, continue to the next available note in that direction at each change, and turn at the edge of the position. This is what playing through changes means.', { mode: 'connect', subdiv: 'eighth' }],
    ['scale-connect', 'Connect the scales', 'One unbroken line of scale notes through the changes, turning at the edge of the position.', { material: 'scale', mode: 'connect', subdiv: 'eighth' }],
  ];
  const LEAD_STEPS = [
    ['below', 'Half step below each note', 'Arpeggio in 8ths, with the note a half step below slipped in before each chord tone. The outside note leans into the chord tone after it.', { subdiv: 'eighth', approach: 'below' }],
    ['enclosure', 'Enclosures', 'Triplets: each chord tone is circled first, from the scale step above it and then the half step below it.', { subdiv: 'triplet', approach: 'enclosure' }],
  ];
  const TUNE_TIPS = {
    root: 'Play the root on beats 1 and 3. When a bar has two chords, change roots on beat 3.',
    '3rd': 'Play the 3rd on beats 1 and 3. Sing its pitch before a change, then check it on the guitar.',
    '7th': 'Sing each 7th against the bass, then play it on beats 1 and 3. Use the 6th on a sixth chord.',
    arp: 'Play one chord tone per beat. Look ahead to the next root before the bar ends.',
    'arp-connect': 'Keep the eighth notes going across each chord change. Follow the new arpeggio in the same direction until the line turns.',
    'scale-connect': 'Connect the scales in eighth notes. Sing the first note over the next chord while the bass changes.',
  };
  const POS_MAJOR = [2, 7, 10, 12];  // with position V, the five places the key of C sits on the neck (the CAGED shapes)
  const POS_MINOR = [3, 8, 10, 12];  // and the key of C minor
  const KEYS = [5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7]; // semitones up from C, round the cycle of fourths
  const TONES = ['root', '3rd', '5th', '7th'];
  const CHORD_SOUNDS = {
    'drill-maj': {
      triad: 'C–E–G', arp: 'C–E–G–B', scale: 'C major',
      triadEar: 'Sing E, the major 3rd, before you pick it.',
      arpEar: 'Hear how close B sits to the next C. Sing that last half step.',
      scaleEar: 'Hear E and G from the triad inside the longer scale.',
    },
    'drill-min': {
      triad: 'D–F–A', arp: 'D–F–A–C', scale: 'D Dorian',
      triadEar: 'Sing the distance from D to F. That minor 3rd gives the triad its colour.',
      arpEar: 'Hear C against the bass D. It is a whole step below the next root.',
      scaleEar: 'Listen for B natural above A. That major 6th gives Dorian its colour.',
    },
    'drill-dom': {
      triad: 'G–B–D', arp: 'G–B–D–F', scale: 'G Mixolydian',
      triadEar: 'Sing B against the bass G. It gives this triad its major sound.',
      arpEar: 'Sing B, then F. These are the 3rd and flat 7th of G7.',
      scaleEar: 'Listen for F natural. Sing it, then find G a whole step above.',
    },
    'drill-hdim': {
      triad: 'D–F–A♭', arp: 'D–F–A♭–C', scale: 'D Locrian',
      triadEar: 'Hum A♭ against the bass D. Compare it with A natural after the loop.',
      arpEar: 'Listen for A♭ in the middle of the arpeggio. That flat 5th separates Dm7♭5 from Dm7.',
      scaleEar: 'Hear the half step from D to E♭, then find the flat 5th, A♭.',
    },
    'drill-cm6': {
      triad: 'C–E♭–G', arp: 'C–E♭–G–A', scale: 'C Dorian',
      triadEar: 'Sing E♭ over C. Compare it with the E natural you heard on Cmaj7.',
      arpEar: 'Hear A natural above G. That major 6th completes Cm6.',
      scaleEar: 'Find E♭ and A natural by ear. Both belong to the Cm6 arpeggio.',
    },
  };

  const TUNE_PASSAGES = {
    'autumn-leaves': [5, 8, 'Hear Am7♭5–D7 arrive on Gm6 in bar 7. The last two bars share one tonic.'],
    'blue-bossa': [9, 12, 'E♭m7–A♭7 lands on D♭maj7 in bar 11. Sing the new tonic over both bars.'],
    'so-what': [15, 18, 'Count two bars of Dm7, then hear the whole shape move up one fret to E♭m7 in bar 17.'],
    'jazz-blues-f': [4, 7, 'Cm7–F7 leads to B♭7. Hear the bass rise to B in bar 6 before F7 returns.'],
    'girl-from-ipanema': [5, 7, 'Follow the bass down in half steps, G–G♭–F. The last note brings the opening key back.'],
    'all-the-things': [5, 8, 'D♭maj7 gives way to Dm7–G7 in bar 6. Hear Cmaj7 arrive in bar 7.'],
    'blues-for-alice': [6, 9, 'B♭m7, Am7, A♭m7, Gm7: follow the first root of each bar down one fret.'],
    'stella-by-starlight': [25, 28, 'Hear Em7♭5–A7♭9 answered a whole step lower by Dm7♭5–G7♭9.'],
    'donna-lee': [3, 6, 'B♭7 becomes B♭m7 in bar 5. Hear its 3rd drop from D to D♭ before E♭7.'],
  };

  const TUNE_CHECKS = {
    root: 'Could you sing the next root at the landmark before the bass played it?',
    '3rd': 'Could you find each new 3rd at the landmark without looking for its root first?',
    '7th': 'Could you hear and land on the written guide tone at each change in the landmark?',
    arp: 'Could you start each new arpeggio at the landmark on the same beat as the bass?',
    'arp-connect': 'Did your eighth notes keep moving through the landmark without a pause to change shapes?',
    'scale-connect': 'Could you keep the pulse and hear the harmony change under the scale line at the landmark?',
    below: 'Did each chromatic pickup lead into a clear chord tone on the beat?',
    enclosure: 'Could you sing the target note before playing its two approach notes?',
  };

  const COLOUR_CUES = {
    alt: ['On G7, try A♭ (♭9). After the line, sing it down to G over Cmaj7.', 'Could you sing the A♭–G resolution without the guide?'],
    lyd: ['Listen for F♯ over Cmaj7 in bar 3. Compare F♯–G with F–G after the loop.', 'Could you hear the raised 4th over the tonic?'],
    'alt-connect': ['Hear A♭ on G7 and F♯ on Cmaj7 as different neighbours of G.', 'Could you sing a resolution to G over the change?'],
    'm-harm': ['Over G7, find the wide interval from A♭ to B. Sing B up to C as Cm6 arrives.', 'Could you hear B pull into the minor tonic?'],
    'm-alt': ['Try D♭ over G7 and sing it down to C as Cm6 arrives.', 'Could you resolve an altered G7 note into a note of Cm6?'],
    'm-loc2': ['Compare E natural with E♭ over Dm7♭5. The line uses E natural, its 2nd.', 'Could you find the natural 2nd of Dm7♭5 by ear?'],
    'm-mel': ['Over Cm6, listen for A and B natural. Sing the last half step, B–C.', 'Could you return to C from B natural by ear?'],
    'm-all': ['Track one colour per chord: E on Dm7♭5, A♭ on G7, then B natural on Cm6.', 'Could you name and sing one colour note on each chord?'],
  };

  function lessonGuidance(st, unit, sid) {
    if (st.check) return {};
    if (unit.startsWith('tune-')) {
      const [first, last, listen] = TUNE_PASSAGES[st.song];
      return { listen, check: TUNE_CHECKS[sid], passage: { from: first - 1, to: last - 1 } };
    }
    if (unit === 'colours') {
      const [listen, check] = COLOUR_CUES[sid];
      return { listen, check };
    }
    if (unit === 'lead') {
      const chord = CHORD_SOUNDS[st.song];
      const target = chord ? chord.arp.split('–')[1] : 'the first note after the chord changes';
      return st.set.approach === 'below'
        ? { listen: 'Listen for the pickup leaning up into ' + target + '. Give the arrival more weight.', check: TUNE_CHECKS.below }
        : { listen: 'Hear two pickups point to ' + target + '. Keep the three notes evenly spaced.', check: TUNE_CHECKS.enclosure };
    }
    if (unit.startsWith('keys-')) {
      const an = E.analyze(E.DRILLS.find((d) => d.id === st.song), st.transpose);
      const [ii, v, i] = an.bars.slice(0, 3).map((b) => b.chords[0]);
      return {
        tip: 'Name the chords, then connect their arpeggios in one fret window: ' + [ii, v, i].map(chordText).join(' → ') + '.',
        listen: 'Sing the 3rd of ' + chordText(v) + ' up a half step to ' + prettyAcc(i.rootName) + ', the tonic.',
        check: 'Could you hear the tonic coming and find it here without shifting the whole shape?',
      };
    }
    const minor = st.song === 'drill-m251';
    if (minor || st.song === 'drill-251') {
      const cadence = minor ? 'Dm7♭5–G7–Cm6' : 'Dm7–G7–Cmaj7';
      const landing = minor ? 'E♭' : 'E';
      const scaleEar = minor
        ? 'Listen for A♭ on Dm7♭5, B natural on G7 and A natural on Cm6.'
        : 'The seven notes stay the same. Hear the bass give D, G and C different jobs.';
      const listen = st.set.material === 'scale' ? scaleEar
        : 'Hear F in both opening chords. Sing it down to ' + landing + ' when the tonic arrives.';
      if (st.set.mode === 'connect') {
        return { listen, check: 'Did you carry the pulse across both changes without restarting the line?' };
      }
      const pattern = { triad: 'each triad from its root', arp: 'each arpeggio from its root', scale: 'eight scale notes per bar' };
      return {
        tip: 'Play ' + pattern[st.set.material] + ' through ' + cadence + '. The tonic lasts two bars.',
        listen, check: 'Could you land with the bass on all three chords and keep counting through the extra tonic bar?',
      };
    }
    const chord = CHORD_SOUNDS[st.song];
    if (!chord || !['triad', 'arp', 'scale'].includes(sid)) return {};
    const named = chord[sid];
    const cues = {
      triad: 'Pick ' + named + ' one note at a time. Say each note name as you cross strings.',
      arp: 'Pick ' + named + ', one note per beat. Keep each note ringing until the next one sounds.',
      scale: 'Play ' + named + ' in eighth notes. Count “1 and 2 and” as you cross strings.',
    };
    const checks = {
      triad: 'Could you play ' + named + ' from memory with the click?',
      arp: 'Could you sing the fourth note of ' + named + ' before playing it?',
      scale: 'Could you play one bar of ' + named + ' with even eighth notes across the strings?',
    };
    const check = unit.startsWith('cg-')
      ? 'Could you find ' + (sid === 'scale' ? chord.scale : named) + ' in position ' + ROMAN[st.pos] + ' without returning to your familiar shape?'
      : checks[sid];
    return { tip: cues[sid], listen: chord[sid + 'Ear'], check };
  }

  const COURSE = (() => {
    const units = [];
    // a unit's `extra` goes on every one of its steps (a position, say); a step's own fifth entry wins over it
    const unit = (id, title, song, steps, extra) => units.push({ id, title, steps: steps.map(([sid, t, tip, set, ex]) => {
      const st = Object.assign({ id: id + '/' + sid, title: t, tip, song, set: Object.assign({}, PAT0, set) }, extra, ex);
      return Object.assign(st, lessonGuidance(st, id, sid));
    }) });
    const only = (ids, tips) => ids.map((id) => CHORD_STEPS.concat(CONNECT_STEPS, LEAD_STEPS).find((x) => x[0] === id))
      .map((x) => (tips && tips[x[0]] ? [x[0], x[1], tips[x[0]], x[3]] : x));
    const three = () => only(['triad', 'arp', 'scale']); // from the root: triad, arpeggio, scale

    const downbeat = { material: 'tone', subdiv: 'whole' };
    unit('first-notes', 'First notes on guitar', null, [
      ['open-e', 'Find the first beat', 'The bottom line of TAB is your thickest string. A 0 means leave it open. Count “one, two, three, four” and pick that string only on one.', downbeat,
        { song: 'drill-open-e', listen: 'Let the low E ring while you count two, three, four.', check: 'Did all four open E notes land on beat one?' }],
      ['two-notes', 'Move one finger', 'Stay on the thickest string. Play it open for E, then press just behind the third fret for G. Change on beat one: open, 3, open, 3.', downbeat,
        { song: 'drill-e-g', listen: 'Hear the pitch rise to G. Keep counting while your finger moves.', check: 'Did both G notes ring clearly without interrupting the count?' }],
      ['cadence', 'Hear the changes in the bass', 'Play D on the open fourth string, G at fret 3 on the thickest string, then C at fret 3 on the fifth string. Play C again in bar four.', downbeat,
        { song: 'drill-251', listen: 'Sing D, G, C with the bass. Hear how the last two bars rest on C.', check: 'Could you play D, G, C, C on the downbeats while the chords changed?' }],
    ], { pos: 0, transpose: 0 });

    // Modules 1 and 2: position V, each chord from its root, then the cadence
    const positionV = { pos: 5 };
    unit('maj', 'Cmaj7', 'drill-maj', three(), positionV);
    unit('min', 'Dm7', 'drill-min', three(), positionV);
    unit('dom', 'G7', 'drill-dom', three(), positionV);
    unit('251', 'The major 2-5-1', 'drill-251', three(), positionV);
    unit('hdim', 'Dm7♭5', 'drill-hdim', three(), positionV);
    unit('cm6', 'Cm6', 'drill-cm6', three(), positionV);
    unit('m251', 'The minor 2-5-1', 'drill-m251', three(), positionV);

    const upTheNeck = (prefix, name, song, positions) => positions.forEach((p) =>
      unit(prefix + '-p' + p, name + ', position ' + ROMAN[p], song, three(), { pos: p }));
    upTheNeck('cg-maj', 'Cmaj7', 'drill-maj', POS_MAJOR);
    upTheNeck('cg-min', 'Cm6', 'drill-cm6', POS_MINOR);
    upTheNeck('pos-251', 'Major 2-5-1', 'drill-251', POS_MAJOR);
    upTheNeck('pos-m251', 'Minor 2-5-1', 'drill-m251', POS_MINOR);

    // Modules 7 and 8: one unbroken line through the cadence, begun on each chord tone in turn
    const con = { mode: 'connect', subdiv: 'eighth' };
    const fromTip = [
      'Start on D. Keep the eighth notes moving into the next chord. Turn back at the edge of the fret window.',
      'Start on F, the 3rd of the first chord. Keep the line moving when the bass changes to G.',
      'Start on the first chord’s 5th. Keep ascending until the tab turns. Prepare the next string before the change.',
      'Start on C, the flat 7th of the first chord. Listen for the next D and keep the line going across the bar.',
    ];
    [['con-251', 'Connected through the major 2-5-1', 'drill-251'], ['con-m251', 'Connected through the minor 2-5-1', 'drill-m251']].forEach(([id, title, song]) =>
      unit(id, title, song, TONES.map((tn, k) => ['from-' + tn, 'Connected arpeggios from the ' + tn, fromTip[k], Object.assign({ startTone: k, fromTone: true }, con)])
        .concat([['scales', 'Connected scales', 'One unbroken line of scale notes through the changes, begun on the root.', Object.assign({ material: 'scale', fromTone: true }, con)]]), positionV));

    const drills = [['drill-maj', 'Cmaj7'], ['drill-min', 'Dm7'], ['drill-dom', 'G7'], ['drill-hdim', 'Dm7♭5'], ['drill-251', 'major 2-5-1'], ['drill-m251', 'minor 2-5-1']];
    unit('lead', 'Approach notes and enclosures', null, drills.flatMap(([song, name]) =>
      LEAD_STEPS.map(([sid, t, tip, set]) => [sid + '-' + song.slice(6), t + ' · ' + name, tip, set, { song }])));
    const sc = { material: 'scale', subdiv: 'eighth' }, scc = { material: 'scale', mode: 'connect', subdiv: 'eighth' };
    unit('colours', 'Other scales on the 2-5-1s', null, [
      ['alt', 'Altered on the V · major 2-5-1', 'Play G altered in bar 2. It uses the notes of A♭ melodic minor over G7.', Object.assign({ domRule: 'melodic' }, sc), { song: 'drill-251' }],
      ['lyd', 'Lydian on the I · major 2-5-1', 'Play C Lydian over the tonic in bars 3 and 4. Its raised 4th gives the major chord a different colour.', sc, { song: 'drill-251', scales: { 2: 'lydian' } }],
      ['alt-connect', 'Altered V and Lydian I, connected', 'Both colours in one line through the cadence.', Object.assign({ domRule: 'melodic' }, scc), { song: 'drill-251', scales: { 2: 'lydian' } }],
      ['m-harm', 'Harmonic minor on the V · minor 2-5-1', 'G7 takes C harmonic minor (Phrygian dominant): the scale of the chord it is going to.', sc, { song: 'drill-m251', scales: { 1: 'phrygDom' } }],
      ['m-alt', 'Altered on the V · minor 2-5-1', 'G7 takes the altered scale, A♭ melodic minor.', sc, { song: 'drill-m251', scales: { 1: 'altered' } }],
      ['m-loc2', 'Locrian ♮2 on the ii · minor 2-5-1', 'Dm7♭5 takes F melodic minor: Locrian with a natural 2nd.', sc, { song: 'drill-m251', scales: { 0: 'locrian2' } }],
      ['m-mel', 'Melodic minor on the i · minor 2-5-1', 'Play C melodic minor over Cm6 in bars 3 and 4.', sc, { song: 'drill-m251', scales: { 2: 'melMinor' } }],
      ['m-all', 'All three, connected · minor 2-5-1', 'Connect D Locrian ♮2, G altered and C melodic minor. Keep the eighth notes even as the scale changes.', scc, { song: 'drill-m251', scales: { 0: 'locrian2', 1: 'altered', 2: 'melMinor' } }],
    ]);
    // On a tune: the form in single notes, then the arpeggios, then unbroken lines, then the lead-in notes.
    const tune = only(['root', '3rd', '7th', 'arp', 'arp-connect', 'scale-connect', 'below', 'enclosure'], TUNE_TIPS);
    [['autumn-leaves', 'Autumn Leaves'], ['blue-bossa', 'Blue Bossa'], ['so-what', 'So What'], ['jazz-blues-f', 'Jazz blues in F'],
      ['girl-from-ipanema', 'The Girl from Ipanema'], ['all-the-things', 'All the Things You Are'], ['blues-for-alice', 'Blues for Alice'],
      ['stella-by-starlight', 'Stella by Starlight'], ['donna-lee', 'Donna Lee']]
      .forEach(([song, title]) => unit('tune-' + song, title, song, tune));
    // Every key: the connected line in the other eleven keys. Each step sets `transpose`.
    [['251', 'Major', 'drill-251'], ['m251', 'Minor', 'drill-m251']].forEach(([id, name, song]) => {
      const drill = E.DRILLS.find((d) => d.id === song);
      unit('keys-' + id, name + ' 2-5-1 in every key', song, KEYS.map((t) => {
        const k = E.keyNameFor(drill, t), key = prettyAcc(k.replace(/m$/, '')) + (/m$/.test(k) ? ' minor' : ' major');
        return ['key-' + t, 'Connect the arpeggios · ' + key, 'The cadence in ' + key + ', in the position you are in. Staying put while the key moves is how every shape gets used.', con, { transpose: t, key }];
      }));
    });
    return units;
  })();
  // The path: modules of units. A step's number and "next" follow this order. A module's `demo` is its end result, played
  // before its first step: [step id, bars] in turn.
  const UNIT = {};
  COURSE.forEach((u) => { UNIT[u.id] = u; });
  const each = (prefix, positions, step, bars) => positions.map((p) => [prefix + '-p' + p + '/' + step, bars]);
  const CHAPTERS = [
    { id: 'm1', title: 'Major 2-5-1, position V', blurb: 'Each chord from its root: triad, arpeggio, scale. Then the three chords together.',
      units: ['first-notes', 'maj', 'min', 'dom', '251'], demo: [['251/triad', 4], ['251/arp', 4], ['251/scale', 4]] },
    { id: 'm2', title: 'Minor 2-5-1, position V', blurb: 'The two new chords from their roots, then the minor cadence.',
      units: ['hdim', 'cm6', 'm251'], demo: [['m251/triad', 4], ['m251/arp', 4], ['m251/scale', 4]] },
    { id: 'm3', title: 'The major chord in every position', blurb: 'Cmaj7 in the other four CAGED positions: triad, arpeggio, scale.',
      units: POS_MAJOR.map((p) => 'cg-maj-p' + p), demo: each('cg-maj', POS_MAJOR, 'arp', 2) },
    { id: 'm4', title: 'The minor chord in every position', blurb: 'Cm6 in the other four CAGED positions: triad, arpeggio, scale.',
      units: POS_MINOR.map((p) => 'cg-min-p' + p), demo: each('cg-min', POS_MINOR, 'arp', 2) },
    { id: 'm5', title: 'Major 2-5-1 in every position', blurb: 'The cadence in the other four positions.',
      units: POS_MAJOR.map((p) => 'pos-251-p' + p), demo: each('pos-251', POS_MAJOR, 'arp', 4) },
    { id: 'm6', title: 'Minor 2-5-1 in every position', blurb: 'The minor cadence in the other four positions.',
      units: POS_MINOR.map((p) => 'pos-m251-p' + p), demo: each('pos-m251', POS_MINOR, 'arp', 4) },
    { id: 'm7', title: 'Major 2-5-1, connected through the changes', blurb: 'One unbroken line in position V, begun on the root, the 3rd, the 5th and the 7th.',
      units: ['con-251'], demo: [['con-251/from-root', 4], ['con-251/from-3rd', 4], ['con-251/scales', 4]] },
    { id: 'm8', title: 'Minor 2-5-1, connected through the changes', blurb: 'The same unbroken lines through the minor cadence.',
      units: ['con-m251'], demo: [['con-m251/from-root', 4], ['con-m251/from-3rd', 4], ['con-m251/scales', 4]] },
    { id: 'colour', title: 'Colour', blurb: 'Approach notes, enclosures, and other scales on the 2-5-1s.',
      units: ['lead', 'colours'], demo: [['lead/enclosure-251', 4], ['colours/alt-connect', 4], ['colours/m-all', 4]] },
    { id: 'tunes', title: 'Tunes', tunes: true, blurb: 'Nine standards, from Autumn Leaves to Donna Lee.',
      units: COURSE.filter((u) => u.id.indexOf('tune-') === 0).map((u) => u.id), demo: [['tune-autumn-leaves/arp-connect', 8]] },
    { id: 'keys', title: 'Every key', blurb: 'The connected line in the other eleven keys, round the cycle of fourths.',
      units: ['keys-251', 'keys-m251'], demo: [['keys-251/key-5', 4], ['keys-251/key-10', 4], ['keys-251/key-3', 4]] },
  ];
  CHAPTERS.forEach((c, ci) => { c.n = ci + 1; c.list = c.units.map((id) => UNIT[id]); c.list.forEach((u) => { u.ch = c; }); });
  // What each starting door marks as skipped. Nothing is locked: this only moves "next up".
  const DOOR_SKIP = { new: [], arps: ['first-notes', 'maj', 'min', 'dom', 'hdim', 'cm6'], tunes: CHAPTERS.slice(0, CHAPTERS.findIndex((c) => c.tunes)).flatMap((c) => c.units) };
  const PATH = CHAPTERS.flatMap((c) => c.list);
  const STEPS = PATH.flatMap((u, ui) => u.steps.map((st, si) => Object.assign(st, { unit: u, un: ui + 1, sn: si + 1 })));
  const clockRate = () => (window.__ctClock > 0 ? window.__ctClock : 1); // tests speed up practice time with this

  // Stars are tempo: a star for each target held for four bars (and, with the microphone on, 80% of the notes right).
  const STAR_BPM = { whole: [60, 80, 100], half: [90, 130, 180], quarter: [80, 120, 160], eighth: [66, 96, 132], triplet: [60, 84, 112] };
  // The base tempo: where a first pass plays, one per note value, moved by the player's answers. The doors seed it.
  const DOOR_BPM = {
    new: { whole: 60, half: 72, quarter: 64, eighth: 54, triplet: 50 },
    arps: { whole: 80, half: 96, quarter: 84, eighth: 72, triplet: 64 },
    tunes: { whole: 96, half: 116, quarter: 100, eighth: 86, triplet: 76 },
  };
  const BASE_LO = 40;
  const PASS_TIMES = 4;      // a first pass: four times through a drill, once through a tune's form
  const AGAIN_UP = 0.15;     // "Again, faster": this much above the tempo just played
  const EASY_UP = 0.12;      // "Easy": the base goes this much above the tempo just played
  const REVIEW_DAYS = [1, 3, 7, 14, 30];
  const TOO_FAST = 0.85;     // "Too fast": the slower tempo offered, as a share of the tempo just played
  const SLOWER = 0.1;        // "Slower" in practice: this much down (at least 4 bpm)
  const BASE_STEP = 2;       // the steppers on the brief and on "Too fast"
  const ASK_SECS = 8;        // in today's set the question waits this long, then continues unrated
  const BRIEF_SECS = 4;      // and the brief this long before the pass starts
  const nv = (st) => (STAR_BPM[st.set.subdiv] ? st.set.subdiv : 'eighth');
  const baseHi = (k) => STAR_BPM[k][2];
  const clampBase = (k, v) => clamp(Math.round(v), BASE_LO, baseHi(k));
  const baseOf = (st) => rec(st.id)?.retryBpm || S.course.base[nv(st)];
  const setBase = (st, v) => { S.course.base[nv(st)] = clampBase(nv(st), v); return S.course.base[nv(st)]; };
  const pct2 = (v, f) => Math.round(v * f);
  function passBars() {
    if (window.__ctPassBars > 0) return window.__ctPassBars;
    const bars = M.an.bars.length;
    if (curStep()?.unit.id === 'first-notes') return 4;
    if (CR.set && !M.song.drill && S.loop) return Math.max(4, S.loop.to - S.loop.from + 1);
    if (CR.set) return bars;
    return M.song.drill ? PASS_TIMES * bars : bars;
  }
  const ACC_NEED = 80;
  const targets = (st) => STAR_BPM[st.set.subdiv] || STAR_BPM.eighth;
  const starsFor = (st, bpm) => targets(st).filter((t) => bpm >= t).length;
  const rec = (id) => S.course.done[id] || null;
  const starsOf = (id) => (rec(id) ? rec(id).stars : 0);
  const unitStars = (u) => u.steps.reduce((a, x) => a + starsOf(x.id), 0);
  const POINTS = { minute: 10, star: 20, quest: 10, testStep: 10 };
  const LEVELS = [['Woodshed', 0], ['Rehearsal', 100], ['Jam session', 300], ['Sideman', 800], ['Bandleader', 2000], ['Headliner', 4000]];
  const levelAt = (pts) => LEVELS.reduce((k, l, i) => (pts >= l[1] ? i : k), 0);

  // The player's own calendar day, as YYYY-MM-DD. All the daily goal and streak logic reads the day from here;
  // a test moves "today" with window.__ctToday = '2026-03-04'.
  const dayKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function today() {
    const t = window.__ctToday;
    return typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : dayKey(new Date());
  }
  const dayShift = (key, by) => { const p = key.split('-').map(Number); return dayKey(new Date(p[0], p[1] - 1, p[2] + by)); };
  function reviewDate(r) {
    if (r.due) return r.due;
    if (!r.at) return today();
    return dayShift(dayKey(new Date(r.at)), [1, 3, 7, 14][r.stars]);
  }
  function scheduleReview(r, easy) {
    if (easy && r.answeredOn === today() && r.due > today()) return;
    r.interval = easy ? (REVIEW_DAYS.find((n) => n > (r.interval || 0)) || 30) : 0;
    r.answeredOn = today();
    r.due = dayShift(r.answeredOn, r.interval);
  }

  // Course state, checked field by field. A save without base tempos gets the defaults.
  function sanitizeCourse() {
    const raw = S.course && typeof S.course === 'object' ? S.course : {};
    const cz = raw.v === 4 ? raw : {}; // the course was rebuilt into modules at v4: progress saved before it starts over
    const C = {
      v: 4, cur: typeof cz.cur === 'string' && !cz.demoing && STEPS.some((x) => x.id === cz.cur) ? cz.cur : null, done: {}, seen: {},
      place: ['new', 'arps', 'tunes'].includes(cz.place) ? cz.place : null, skip: {},
      pts: clamp(Math.round(+cz.pts) || 0, 0, 1e7), acc: clamp(+cz.acc || 0, 0, 60),
      goal: [5, 10, 15].includes(+cz.goal) ? +cz.goal : 5, days: {}, streak: { n: 0, last: null }, warm: {},
      base: {}, prac: null, home: Number.isFinite(cz.home) ? clamp(Math.round(cz.home), 0, MAX_POS) : null, keyed: !!cz.keyed,
    };
    if (STEPS.some((st) => st.id === cz.returnLesson && st.passage)) C.returnLesson = cz.returnLesson;
    const bz = cz.base && typeof cz.base === 'object' ? cz.base : {};
    if (bz.whole == null && (cz.place === 'arps' || cz.place === 'tunes' || cz.cur || Object.keys(cz.done || {}).length)) C.skip['first-notes'] = true;
    Object.keys(STAR_BPM).forEach((k) => { C.base[k] = Number.isFinite(+bz[k]) && +bz[k] > 0 ? clampBase(k, +bz[k]) : DOOR_BPM.new[k]; });
    if (cz.done && typeof cz.done === 'object') Object.keys(cz.done).slice(0, 600).forEach((id) => {
      const d = cz.done[id];
      if (!d || typeof d !== 'object') return;
      const step = STEPS.find((x) => x.id === id);
      if (!step) return;
      const r = { n: clamp(Math.round(+d.n) || 0, 0, 9999), bpm: clamp(Math.round(+d.bpm) || 0, 0, 300), at: +d.at || 0, stars: clamp(Math.round(+d.stars) || 0, 0, 3) };
      if (d.mic) r.mic = true;
      if (d.known && !r.stars) r.known = true;
      if (d.more) r.more = true;
      if (Number.isFinite(d.retryBpm)) r.retryBpm = clampBase(nv(step), d.retryBpm);
      if (REVIEW_DAYS.includes(d.interval)) r.interval = d.interval;
      for (const key of ['due', 'answeredOn']) {
        if (typeof d[key] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d[key])) r[key] = d[key];
      }
      C.done[id] = r;
    });
    // practice in progress when the page was closed: the step and the tempo it had reached
    const pz = cz.prac && typeof cz.prac === 'object' ? cz.prac : null;
    if (pz && pz.id === C.cur && Number.isFinite(+pz.bpm)) C.prac = { id: pz.id, bpm: clamp(Math.round(+pz.bpm), BASE_LO, 260) };
    if (cz.skip && typeof cz.skip === 'object') Object.keys(cz.skip).forEach((u) => { if (UNIT[u] && cz.skip[u]) C.skip[u] = true; });
    if (cz.seen && typeof cz.seen === 'object') CHAPTERS.forEach((c) => { if (cz.seen[c.id]) C.seen[c.id] = true; }); // modules whose demo has played
    if (cz.days && typeof cz.days === 'object') Object.keys(cz.days).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().slice(-60)
      .forEach((k) => { const s = +cz.days[k]; if (s > 0) C.days[k] = Math.min(s, 86400); });
    const sk = cz.streak && typeof cz.streak === 'object' ? cz.streak : {};
    if (typeof sk.last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sk.last)) C.streak = { n: clamp(Math.round(+sk.n) || 0, 0, 9999), last: sk.last };
    if (cz.warm && typeof cz.warm === 'object') QUESTS.forEach((q) => { if (cz.warm[q.id]) C.warm[q.id] = true; });
    S.course = C;
  }

  // CR is this run of the current step. phase: pass (the first pass, or "Again, faster"), ask (the question is on the stage),
  // practice (looping at the chosen tempo), test (a unit's test out), ending (waiting for the last check), done.
  const CR = { phase: 'pass', base: 'pass', t0: null, bars: 0, hist: [], barT: 0, barBpm: 0, checks: [], verdicts: [], best: 0, held: 0, pts0: 0, lv0: 0, stars0: 0, gained: 0, unit: null, set: null, bpm: 0, again: false, played: 0 };
  const curStep = () => (S.course.cur ? STEPS.find((x) => x.id === S.course.cur) || null : null);
  // A player can finish the unit they opened, then continue past skipped units.
  const nextStep = (st) => {
    const i = STEPS.indexOf(st), nx = STEPS[i + 1] || null;
    if (!nx || nx.unit === st.unit) return nx;
    return STEPS.slice(i + 1).find((x) => !S.course.skip[x.unit.id]) || null;
  };
  const eligible = (st) => !S.course.skip[st.unit.id] && !rec(st.id)?.known;
  function byReview(a, b) {
    const ra = rec(a.id), rb = rec(b.id);
    return Number(!!rb.more) - Number(!!ra.more) || reviewDate(ra).localeCompare(reviewDate(rb)) ||
      ra.stars - rb.stars || ra.at - rb.at;
  }
  const nextUnit = (unit) => PATH.slice(PATH.indexOf(unit) + 1).find((u) => !S.course.skip[u.id]);
  function nextUp() {
    const open = STEPS.filter(eligible);
    return open.find((st) => !rec(st.id)) || open.sort(byReview)[0] || null;
  }
  // A unit's test out plays its hardest step: the most notes to the beat, the later one on a tie.
  const NPB = { whole: 0.25, half: 0.5, quarter: 1, eighth: 2, triplet: 3 };
  const hardest = (u) => u.steps.reduce((a, x) => ((NPB[x.set.subdiv] || 2) >= (NPB[a.set.subdiv] || 2) ? x : a), u.steps[0]);
  const recOf = (st) => S.course.done[st.id] || (S.course.done[st.id] = { n: 0, bpm: 0, at: Date.now(), stars: 0 });

  // Steps in "The whole neck" set the position or the key themselves. The player's own position is kept in course.home and
  // comes back with the next step that sets none (or on leaving the course); a key set by a step is dropped the same way.
  function courseHome(st) {
    const C = S.course;
    if (st && st.pos != null) { if (C.home == null) C.home = S.pos; S.pos = st.pos; }
    else if (C.home != null) { S.pos = C.home; C.home = null; }
    if (st && st.transpose != null) { S.transpose = st.transpose; C.keyed = true; }
    else if (C.keyed || st) { S.transpose = 0; C.keyed = false; }
  }

  /* ---------- the demo: each module opens by playing its end result, so a player who can already do it skips the module ---------- */
  // CR.demo: { ch, items: [[step id, bars]], i, then (the step the player was opening) } while a demo plays or its card shows.
  const demoOff = () => window.__ctNoDemo === true; // tests of single steps turn the demos off
  const needsDemo = (st) => st.unit.id !== 'first-notes' && !demoOff() && !CR.set && !S.course.seen[st.unit.ch.id];
  const chapterSkipped = (ch) => ch.list.every((u) => S.course.skip[u.id]);
  function startDemo(ch, then) {
    hideDemo(); hideBrief(); hideAsk(); hideResult();
    CR.set = null;
    CR.demo = { ch, items: ch.demo, i: 0, then: then || ch.list[0].steps[0].id };
    S.course.seen[ch.id] = true; S.course.demoing = true;
    demoPart();
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); // from a Start far down the path, up to the lesson
  }
  function demoPart() {
    const D = CR.demo;
    startStep(D.items[D.i][0], { phase: 'demo' });
    play();
    if (A.bus && A.bus.line && !(S.vol.line >= 0.5)) A.setVol('line', 0.8); // a demo is heard even if the player keeps the line quiet; their setting is untouched
  }
  function demoNext() {
    const D = CR.demo;
    if (!D) return;
    D.i++;
    if (D.i < D.items.length) demoPart(); else showDemo();
  }
  // The card after a demo (or when it is skipped): start the module, skip it, or hear it again.
  function showDemo() {
    const D = CR.demo;
    if (!D) return;
    CR.phase = 'done'; stop(); CR.phase = 'demo-end';
    $('dm-where').textContent = 'Module ' + D.ch.n + ' of ' + CHAPTERS.length;
    $('dm-head').textContent = D.ch.title;
    $('dm-tip').textContent = 'That is where this module ends. If you can already play it at that tempo, skip the module. If not, it takes you there one step at a time.';
    $('dm-skip').textContent = chapterSkipped(D.ch) ? 'Keep it skipped' : 'I can play this: skip the module';
    $('demo').hidden = false;
    document.body.classList.add('result-on', 'brief-on');
    courseStrip();
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    $('dm-start').focus({ preventScroll: true });
  }
  function hideDemo() {
    if ($('demo').hidden) return;
    $('demo').hidden = true;
    document.body.classList.remove('brief-on');
    if ($('result').hidden && $('ask').hidden && $('brief').hidden) document.body.classList.remove('result-on');
    fbCheck();
  }
  function endDemo() { CR.demo = null; delete S.course.demoing; hideDemo(); }
  function demoAct(which) {
    const D = CR.demo;
    if (!D) return;
    if (which === 'again') { hideDemo(); D.i = 0; demoPart(); return; }
    endDemo();
    if (which === 'start') { if (chapterSkipped(D.ch)) skipModule(D.ch, false); startStep(D.then, { play: true }); return; } // starting a skipped module brings it back
    skipModule(D.ch, true);
    const next = STEPS.slice(STEPS.indexOf(D.ch.list[D.ch.list.length - 1].steps.slice(-1)[0]) + 1).find((x) => !S.course.skip[x.unit.id]);
    if (next) startStep(next.id, { play: true }); else leaveStep();
  }
  // Skipping a module marks its units as skipped, as a starting door does: nothing is locked, "next up" moves past it.
  function skipModule(ch, on) {
    ch.list.forEach((u) => { if (on) S.course.skip[u.id] = true; else delete S.course.skip[u.id]; });
    S.course.seen[ch.id] = true;
    saveState();
  }

  // Set the page up for one step: its tune, its pattern, the player's base tempo. The position and key stay yours unless the step sets them.
  // opts: play (open on the brief, or start a test out), phase ('test' or 'demo'), unit (for a test out), practice (resume practice at this bpm).
  function startStep(id, opts) {
    const o = opts || {};
    const st = STEPS.find((x) => x.id === id);
    if (!st) return;
    delete S.course.returnLesson;
    if (o.play && !o.phase && needsDemo(st)) { startDemo(st.unit.ch, st.id); return; } // a module opens with its demo
    if (o.phase !== 'demo' && CR.demo) endDemo();
    hideResult(); hideAsk();
    CR.phase = 'done'; // so stopping does not reset a run that is about to be replaced
    stop();
    courseHome(st);
    S.songId = st.song; S.loop = null; S.trainer.on = false; S.style = 'auto'; S.exCurrent = null;
    if (CR.set && st.passage) {
      const lastBar = E.parseChart(currentSong().chart).bars.length - 1;
      const { from, to } = st.passage;
      const end = S.course.place === 'new' ? Math.min(to, from + 3) : from + (S.course.place === 'tunes' ? 16 : 8) - 1;
      S.loop = { from, to: Math.min(lastBar, end) };
    }
    Object.keys(PAT0).forEach((k) => { S[k] = st.set[k]; });
    if (st.scales) S.scalePicks[st.song] = Object.assign({}, st.scales);
    else if (st.song.indexOf('drill-') === 0) delete S.scalePicks[st.song];
    S.course.cur = st.id;
    S.course.prac = o.practice ? { id: st.id, bpm: o.practice } : null;
    newRun(o.phase || (o.practice ? 'practice' : 'pass'));
    CR.unit = o.unit || null;
    S.tempo = CR.phase === 'test' || CR.phase === 'demo' ? targets(st)[1] : o.practice || baseOf(st); // a demo plays at the two-star tempo
    CR.bpm = S.tempo;
    saveState();
    $('song').value = S.songId;
    refresh(true);
    showTempo();
    renderExercises();
    UI.open = st.unit.id; UI.sel = st.id;
    renderCourse();
    relayout(); // sections may have appeared or gone
    if (o.scroll) window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    if (o.play && CR.phase === 'pass') showBrief(st);
    else if (o.play) play();
  }

  /* ---------- the brief: before a drill plays, the stage says what it is, and the tempo of its first pass ---------- */
  let briefTimer = 0;
  function hideBrief() {
    clearInterval(briefTimer); briefTimer = 0;
    if ($('brief').hidden) return;
    $('brief').hidden = true;
    document.body.classList.remove('brief-on');
    if ($('result').hidden && $('ask').hidden && $('demo').hidden) document.body.classList.remove('result-on');
    fbCheck();
  }
  function passWords() {
    if (!M.an) return '';
    if (curStep()?.unit.id === 'first-notes') return 'Four bars';
    if (CR.set && !M.song.drill && S.loop) return 'Bars ' + (S.loop.from + 1) + '–' + (S.loop.to + 1) + ', for ' + passBars() + ' bars';
    if (CR.set) return 'One ' + passBars() + '-bar pass';
    return M.song.drill ? PASS_TIMES + ' times through' : 'Once through the form, ' + M.an.bars.length + ' bars,';
  }
  function paintBriefTempo() {
    const st = curStep();
    if (!st) return;
    $('b-bpm').textContent = S.tempo;
    $('b-down').disabled = S.tempo <= BASE_LO; $('b-up').disabled = S.tempo >= baseHi(nv(st));
    $('b-tnote').textContent = passWords() + ' at the same tempo. Then say how it went.';
  }
  function showBrief(st) {
    const set = CR.set;
    $('b-where').textContent = set ? 'Today\'s set, ' + (set.i + 1) + ' of ' + set.items.length + '. ' + set.items[set.i].why
      : st.unit.title + ', step ' + st.sn + ' of ' + st.unit.steps.length;
    $('b-head').textContent = st.title;
    $('b-tip').textContent = st.tip;
    const list = $('b-list');
    list.textContent = '';
    const row = (label, value) => {
      const li = el('li'), detail = el('span', null, value);
      li.append(el('strong', null, label), detail);
      list.append(li);
      return detail;
    };
    const first = getLine(0).notes.find((n) => n.bar === M.range.from);
    if (first) {
      const strings = ['low E', 'A', 'D', 'G', 'B', 'high E'];
      const location = noteName(first.pitch) + ' · ' + strings[first.s] + ' string, ' + (first.f ? 'fret ' + first.f : 'open');
      const start = row('Start on', location);
      if (!set) {
        const hear = el('button', 'b-audition', 'Hear ' + location);
        hear.type = 'button';
        hear.addEventListener('click', async () => {
          if (!S.vol.line) { toast('Raise Line in Sound to hear the starting note.'); return; }
          try {
            if (!A.init()) { toast('This browser cannot play the reference note.'); return; }
            await A.ctx.resume();
            if (hear.isConnected && !$('brief').hidden) A.pluck(A.ctx.currentTime + 0.015, first.pitch, 0.8);
          } catch { toast('The reference note could not play. Try again.'); }
        });
        start.replaceChildren(hear);
      }
    }
    const cue = row(st.passage ? 'Landmark' : 'Listen for', st.listen);
    if (st.passage && !set) {
      const button = el('button', 'btn ghost b-passage', 'Loop bars ' + (st.passage.from + 1) + '–' + (st.passage.to + 1) + ' in Practice');
      button.type = 'button';
      button.addEventListener('click', () => {
        leaveStep();
        S.course.returnLesson = st.id;
        S.loop = { ...st.passage };
        applyLoop();
        location.hash = '#/practice';
      });
      cue.append(document.createElement('br'), button);
    }
    paintBriefTempo();
    $('b-skip').hidden = !!rec(st.id); // already played or already marked
    $('brief').hidden = false;
    document.body.classList.add('result-on', 'brief-on');
    $('b-start').focus({ preventScroll: true });
    $('b-count').hidden = !set;
    if (set) { // a set plays through by itself: the brief starts the drill after a few seconds
      const end = Date.now() + BRIEF_SECS * 1000;
      const tick = () => {
        const left = Math.max(0, end - Date.now());
        $('b-count').textContent = 'Starts in ' + Math.ceil(left / 1000);
        if (left <= 0) { hideBrief(); play(); }
      };
      tick();
      briefTimer = setInterval(tick, 200);
    }
  }
  // The brief's minus and plus: this pass's tempo, and the base for this note value from now on.
  function nudgeBase(dir) {
    const st = curStep();
    if (!st || CR.phase !== 'pass') return;
    if (briefTimer) { clearInterval(briefTimer); briefTimer = 0; $('b-count').hidden = true; } // the player is choosing: wait for Start
    const r = rec(st.id);
    if (r && r.retryBpm) S.tempo = r.retryBpm = clampBase(nv(st), S.tempo + dir * BASE_STEP);
    else S.tempo = setBase(st, S.tempo + dir * BASE_STEP);
    CR.bpm = S.tempo;
    showTempo(); saveState(); paintBriefTempo(); paintTrack();
  }
  // "I know this": no proof asked. The step is marked as known, with no stars, and the course moves on.
  function knowStep(id) {
    const st = STEPS.find((x) => x.id === id);
    if (!st) return;
    const r = recOf(st);
    if (!r.stars) r.known = true;
    saveState();
    if (CR.set) { hideBrief(); hideAsk(); stop(); setNext(); return; }
    const n = nextStep(st);
    if (n) startStep(n.id, { play: true });
    else { hideBrief(); stop(); renderCourse(); }
  }
  function newRun(phase) {
    Object.assign(CR, { phase, base: phase, t0: null, bars: 0, hist: [], checks: [], verdicts: [], best: 0, measuredBest: 0, held: 0, gained: 0, again: false });
    CR.pts0 = S.course.pts; CR.lv0 = levelAt(S.course.pts); CR.stars0 = S.course.cur ? starsOf(S.course.cur) : 0;
  }
  // The first pass, or "Again, faster": the drill at one tempo, no speeding up, then the question.
  function startPass(bpm, again) {
    hideAsk();
    stop();
    newRun('pass');
    CR.again = !!again;
    S.tempo = CR.bpm = bpm;
    S.course.prac = null; saveState();
    showTempo(); courseStrip();
    play();
  }
  // Practice stays at the chosen tempo until the player checks the line again.
  function startPractice(bpm) {
    hideAsk();
    stop();
    newRun('practice');
    S.tempo = CR.bpm = clamp(Math.round(bpm), BASE_LO, 260);
    S.course.prac = { id: S.course.cur, bpm: S.tempo }; saveState();
    showTempo(); courseStrip();
    play();
  }
  function practiceSlower() {
    if (CR.phase !== 'practice') return;
    S.tempo = Math.max(BASE_LO, S.tempo - Math.max(4, pct2(S.tempo, SLOWER)));
    recOf(curStep()).retryBpm = clampBase(nv(curStep()), S.tempo);
    S.course.prac = { id: S.course.cur, bpm: S.tempo }; saveState();
    showTempo(); courseStrip();
  }
  function toggleMark() {
    const st = curStep();
    if (!st) return;
    const r = recOf(st);
    if (r.more) delete r.more; else r.more = true;
    saveState(); renderCourse();
  }

  /* ---------- pages: Practice is the whole tool, Course is the syllabus beside a cut-down tool ---------- */
  function relayout() { renderTab(); drawFretboard(); if (P.playing) { V.bar = -1; V.ci = -1; } else showIdle(); }
  function setView(view, quiet) {
    const v = view === 'home' ? 'home' : view === 'course' ? 'course' : 'practice';
    if (v !== 'home') S.view = v; // the intro page is somewhere you pass through, not somewhere you come back to
    document.body.dataset.view = v;
    document.querySelectorAll('.views a').forEach((a) => { if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    Layer.close(false);
    $('nudge').hidden = true;
    if (v === 'home') { if (P.playing) pause(); heroStart(); if (!quiet) window.scrollTo(0, 0); return; }
    heroStop();
    if (!S.helpSeen && (window.__ctNudge || !navigator.webdriver)) $('nudge').hidden = false;
    if (v !== 'practice' && QS.on) questClose(); // the warm-up happens on Practice
    const courseLink = document.querySelector('.views [data-view="course"]');
    courseLink.textContent = v === 'practice' && S.course.returnLesson ? 'Lesson' : 'Course';
    if (v === 'course' && S.course.returnLesson) {
      const lesson = S.course.returnLesson;
      startStep(lesson, { play: true });
    } else if (v === 'course') renderCourse();
    else courseStrip();
    showPaper();
    if (M.an) relayout();
    if (!quiet) { saveState(); window.scrollTo(0, 0); }
  }
  function wireViews() {
    const fromHash = () => { const h = location.hash; return h.indexOf('course') >= 0 ? 'course' : h.indexOf('practice') >= 0 ? 'practice' : (h === '#/' || h.indexOf('home') >= 0) ? 'home' : null; };
    window.addEventListener('hashchange', () => { const v = fromHash(); if (v && v !== document.body.dataset.view) setView(v); });
    const seen = () => { S.helpSeen = true; $('nudge').hidden = true; saveState(); };
    $('nudge-x').addEventListener('click', seen);
    $('open-help').addEventListener('click', seen);
    $('nudge-help').addEventListener('click', () => { seen(); $('open-help').click(); });
    $('cs-expand').addEventListener('click', () => { location.hash = S.view === 'course' ? '#/practice' : '#/course'; });
    setView(fromHash() || (FRESH ? 'home' : S.view), true); // a first visit lands on the intro page
  }

  /* ---------- home: the fretboard on the intro page walks a line through a 2-5-1, silently ---------- */
  const HERO = { timer: 0 };
  function heroStop() { clearInterval(HERO.timer); HERO.timer = 0; }
  function heroStart() {
    heroStop();
    const host = $('hero-fb');
    host.textContent = '';
    const an = E.analyze(E.DRILLS.find((d) => d.id === 'drill-251'), 0);
    const notes = E.generateLine(an, { from: 0, to: 3 }, { material: 'arp', mode: 'connect', startTone: 0, dir: 1, subdiv: 'eighth', pos: 5, span: 5, approach: 'none' }).notes;
    const W = 560, H = 196, X0 = 14, FW = (W - 28) / 7, Y0 = 18, GAP = 32; // frets 4 to 10
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H }, host);
    for (let k = 0; k <= 7; k++) sv('line', { class: 'h-fret', x1: X0 + k * FW, x2: X0 + k * FW, y1: Y0, y2: Y0 + 5 * GAP }, svg);
    for (let st = 0; st < 6; st++) sv('line', { class: 'h-str', x1: X0, x2: W - X0, y1: Y0 + st * GAP, y2: Y0 + st * GAP, 'stroke-width': 1 + st * 0.35 }, svg);
    const dots = new Map();
    notes.forEach((n) => {
      const key = n.s + ':' + n.f;
      if (!dots.has(key)) dots.set(key, sv('circle', { class: 'h-dot', cx: X0 + (n.f - 4 + 0.5) * FW, cy: Y0 + (5 - n.s) * GAP, r: 12 }, svg));
    });
    let i = -1;
    const step = () => {
      i = (i + 1) % notes.length;
      const n = notes[i];
      if (i === 0) dots.forEach((d) => d.classList.remove('was'));
      dots.forEach((d) => { if (d.classList.contains('on')) { d.classList.remove('on'); d.classList.add('was'); } });
      dots.get(n.s + ':' + n.f).classList.add('on');
      $('hero-chord').textContent = chordText(an.bars[n.bar].chords[n.ci]);
      host.dataset.bar = String(n.bar);
    };
    step();
    if (!reduceMotion) HERO.timer = setInterval(step, 400);
  }

  // A bar is about to start at audio time `time`: the bar before it has been played. Tempo is counted bar by bar;
  // four bars in a row at or above a tempo hold it.
  function courseBar(time) {
    if (CR.t0 == null) { CR.t0 = time; CR.barT = time; CR.barBpm = S.tempo; CR.hist = []; return; }
    CR.bars++;
    CR.hist.push({ from: CR.barT, to: time, bpm: Math.min(CR.barBpm, S.tempo) });
    if (CR.hist.length > 4) CR.hist.shift();
    CR.barT = time;
    if (CR.hist.length === 4 && CR.base !== 'demo') CR.checks.push({ at: time, from: CR.hist[0].from, to: time, bpm: Math.min.apply(null, CR.hist.map((h) => h.bpm)) });
    if (CR.phase === 'demo') { // the app is playing, not the player: nothing is held or earned
      if (CR.demo && CR.bars >= (window.__ctDemoBars > 0 ? window.__ctDemoBars : CR.demo.items[CR.demo.i][1])) { CR.phase = 'ending'; CR.checks.push({ at: time, end: 'demo' }); }
    } else if (CR.phase === 'pass') {
      if (CR.bars >= passBars()) { CR.phase = 'ending'; CR.checks.push({ at: time, end: 'pass' }); }

    } else if (CR.phase === 'test' && CR.hist.length === 4) {
      CR.phase = 'ending'; CR.checks.push({ at: time, end: 'test' });
    }
    CR.barBpm = S.tempo;
  }
  // Under test mode each note's verdict comes in a moment after it was due; the run keeps them to judge its four-bar holds.
  function courseVerdict(v) {
    if (!S.course.cur) return;
    CR.verdicts.push({ time: v.time, result: v.result });
    if (CR.verdicts.length > 600) CR.verdicts.splice(0, 200);
  }
  const pct = (list) => (list.length ? Math.round((100 * list.reduce((a, v) => a + (v.result === 'ok' ? 1 : v.result === 'off' ? 0.5 : 0), 0)) / list.length) : 0);
  const windowAcc = (from, to) => pct(CR.verdicts.filter((v) => v.time >= from - 0.03 && v.time < to - 0.03));
  // Run from each animation frame: judge the holds once their notes have all been heard, and end the pass or test when it is due.
  function courseChecks(now) {
    const lag = T.on ? 1.1 : 0;
    while (CR.checks.length && now >= CR.checks[0].at + lag) {
      const c = CR.checks.shift(), st = curStep();
      if (!st) return;
      if (c.end === 'demo') { demoNext(); return; }
      if (c.end === 'pass') { finishPass(); return; }
      if (c.end === 'test') { finishTest(); return; }
      const acc = T.on ? windowAcc(c.from, c.to) : null;
      CR.held = Math.max(CR.held, c.bpm);
      if (acc != null) CR.lastAcc = acc;
      if (acc != null && acc < ACC_NEED) continue; // heard, and not right enough to count
      if (c.bpm > CR.best) { CR.best = c.bpm; CR.bestAcc = acc; }
      if (acc == null) continue;
      CR.measuredBest = Math.max(CR.measuredBest, c.bpm);
      if (CR.base === 'test') continue;
      const got = award(st, c.bpm);
      if (got) starMoment(st, got);
    }
  }
  // A tempo held: raise the best tempo and the stars it is worth. Returns the number of new stars.
  function award(st, bpm, atLeast) {
    const r = recOf(st);
    r.bpm = Math.max(r.bpm, bpm);
    const was = r.stars;
    r.stars = Math.max(r.stars, starsFor(st, bpm), atLeast || 0);
    if (r.stars) delete r.known; // played and starred: no longer taken on trust
    if (T.on && r.stars > was) r.mic = true;
    const got = r.stars - was;
    if (got > 0) { CR.gained += got; addPoints(got * POINTS.star); }
    saveState();
    return got;
  }
  // A star earned while playing: a moment on the stage and the track. The music goes on.
  let starTimer = 0;
  function starMoment(st, got) {
    const s = starsOf(st.id), t = targets(st)[s - 1];
    const box = $('star-pop');
    box.textContent = '';
    box.append(starRow(s, 'pip'), el('span', null, (got > 1 ? got + ' new stars' : ['', 'First star', 'Second star', 'Third star'][s]) + ', ' + t + ' bpm held'));
    box.hidden = false;
    box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
    burst(false, $('stage-wrap'));
    clearTimeout(starTimer);
    starTimer = setTimeout(() => { box.hidden = true; }, 2600);
    courseStrip();
  }
  function addPoints(n) {
    const C = S.course, lv = levelAt(C.pts);
    C.pts += n;
    if (levelAt(C.pts) > lv && !CR.finishing) celebrateLevel(); // a test out's card shows it instead
    paintGame();
  }
  // Playing time anywhere in the page fills today's ring and earns points by the minute.
  let gameShown = -1;
  function practiceTick(dt) {
    const C = S.course, d = today(), add = dt * clockRate();
    const before = C.days[d] || 0, goal = C.goal * 60;
    C.days[d] = before + add;
    C.acc += add;
    while (C.acc >= 60) { C.acc -= 60; addPoints(POINTS.minute); saveState(); }
    if (before < goal && C.days[d] >= goal) goalMet(d, true);
    const q = Math.floor(C.days[d]);
    if (q !== gameShown) { gameShown = q; paintGame(); }
  }
  function goalMet(d, say) {
    const s = S.course.streak;
    if (s.last === d) return;
    s.n = s.last === dayShift(d, -1) ? s.n + 1 : 1;
    s.last = d;
    saveState();
    if (say) toast('Daily goal met. ' + s.n + (s.n === 1 ? ' day' : ' days') + ' in a row.');
  }
  // A missed day resets the count quietly: it shows 0 until the goal is met again.
  const streakNow = () => { const s = S.course.streak, d = today(); return s.last === d || s.last === dayShift(d, -1) ? s.n : 0; };
  const minsToday = () => (S.course.days[today()] || 0) / 60;

  // The first pass is over: it counts as played, and the stage asks how it was.
  function finishPass() {
    const st = curStep();
    if (!st) return;
    CR.played = Math.min(CR.bpm || S.tempo, S.tempo);
    CR.phase = 'ask';
    stop();
    renderCourse();
    showAsk('q');
  }
  // A test out has played its four bars.
  function finishTest() {
    const st = curStep();
    if (!st) return;
    const t = targets(st), unit = CR.unit;
    CR.phase = 'done';
    const accAll = T.on ? pct(CR.verdicts) : null;
    stop();
    const best = T.on ? CR.measuredBest : CR.best;
    const R = { kind: 'test', st, acc: accAll, self: !T.on, best, held: CR.held, unit, need: t[1], pass: best >= t[1] };
    if (R.self && R.pass) {
      R.kind = 'confirm';
      showResult(R);
      return;
    }
    scoreCheckpoint(R);
  }
  function scoreCheckpoint(R) {
    const { unit, st } = R, C = S.course;
    CR.finishing = true;
    if (R.pass) {
      award(st, R.best, 2);
      UNIT[unit].steps.forEach((x) => {
        const r = recOf(x); // marked, not played
        if (r.stars < 1) { r.stars = 1; delete r.known; R.marked = (R.marked || 0) + 1; CR.gained++; addPoints(POINTS.testStep); }
        if (!r.more) scheduleReview(r, true);
      });
      delete C.skip[unit];
    }
    R.pts = C.pts - CR.pts0;
    R.lvUp = levelAt(C.pts) > CR.lv0 ? LEVELS[levelAt(C.pts)][0] : null;
    saveState();
    renderCourse();
    CR.finishing = false;
    showResult(R);
  }
  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.hidden = true; }, 3200);
  }
  function celebrateLevel() {
    toast('New level: ' + LEVELS[levelAt(S.course.pts)][0]);
    burst(true, $('stage-wrap').offsetParent ? $('stage-wrap') : null);
  }

  // The celebration: a short burst on the stage and one phrase from the app's own synth. Once, never looping.
  function burst(big, host) {
    chime(big);
    const box = host || ($('result').hidden ? $('stage-wrap') : $('result'));
    if (reduceMotion || !box || !box.offsetParent) return;
    const b = el('div', 'burst' + (big ? ' big' : ''));
    b.setAttribute('aria-hidden', 'true');
    const n = big ? 16 : 10;
    for (let i = 0; i < n; i++) {
      const p = el('i');
      const a = (i / n) * Math.PI * 2 + (i % 2) * 0.2, d = (big ? 120 : 80) + (i % 3) * 26;
      p.style.setProperty('--x', Math.round(Math.cos(a) * d) + 'px');
      p.style.setProperty('--y', Math.round(Math.sin(a) * d * 0.7) + 'px');
      p.style.animationDelay = (i % 4) * 30 + 'ms';
      b.append(p);
    }
    box.append(b);
    setTimeout(() => b.remove(), 1100);
  }
  function chime(big) {
    if (!A.ctx || !(S.vol.line > 0)) return; // the line's volume is the mute for the app's own sounds
    const t = A.ctx.currentTime + 0.03;
    (big ? [72, 76, 79, 84] : [76, 79, 84]).forEach((p, i) => A.pluck(t + i * 0.085, p, 0.35));
  }

  // Stop starts a pass or a test again from its tempo; practice keeps the tempo it had reached.
  function courseStopped() {
    CR.t0 = null; CR.bars = 0; CR.hist = []; CR.checks = [];
    const st = curStep();
    if (st && CR.phase === 'ending') CR.phase = CR.base;
    if (st && (CR.phase === 'pass' || CR.phase === 'test') && CR.bpm && S.tempo !== CR.bpm) { S.tempo = CR.bpm; showTempo(); }
  }
  function passProgress() {
    const nb = M.an.bars.length, done = Math.min(CR.bars, passBars() - 1);
    if (CR.set || curStep()?.unit.id === 'first-notes' || window.__ctPassBars > 0) return 'bar ' + (done + 1) + ' of ' + passBars();
    return M.song.drill ? 'time ' + (Math.floor(done / nb) + 1) + ' of ' + PASS_TIMES : 'bar ' + (done + 1) + ' of ' + nb;
  }
  function courseStatus() {
    const st = curStep();
    if (!st || !M.an) return '';
    const t = targets(st), mic = T.on ? ' with ' + ACC_NEED + '% of the notes right' : '', s = starsOf(st.id);
    const holdN = CR.hist.length;
    const nextStar = s < 3 ? ' Next star at ' + t[s] + '.' : '';
    switch (CR.phase) {
      case 'test': return P.playing ? 'Test out at ' + t[1] + ' bpm: bar ' + Math.min(4, holdN + 1) + ' of 4' : 'Test out: 4 bars of the hardest step at ' + t[1] + ' bpm' + mic + '.';
      case 'ask': return 'How was that?';
      case 'demo': return 'Demo at ' + S.tempo + ' bpm' + (CR.demo && CR.demo.items.length > 1 ? ', part ' + (CR.demo.i + 1) + ' of ' + CR.demo.items.length : '') + '.';
      case 'demo-end': return '';
      case 'practice': return P.playing ? 'Steady at ' + S.tempo + ' bpm. Check this tempo when the line feels clean.' + nextStar
        : 'Practice at ' + S.tempo + ' bpm. Press Play to carry on.';
      case 'ending': return 'One moment.';
      case 'done': return 'Play to keep practising from ' + S.tempo + ' bpm, or pick the next step.';
      default: {
        const what = CR.again ? 'Again, faster' : 'First pass';
        if (P.playing) return what + ' at ' + S.tempo + ' bpm: ' + passProgress();
        if (CR.bars > 0) return 'Paused, ' + passProgress() + '.';
        return what + ': ' + passWords().charAt(0).toLowerCase() + passWords().slice(1).replace(/,$/, '') + ' at ' + S.tempo + ' bpm, no speeding up.';
      }
    }
  }
  function courseClock(now) {
    courseChecks(now);
    const q = Math.floor(now * 4);
    if (q === CR.shown) return;
    CR.shown = q;
    if (S.course.cur) { $('cs-status').textContent = courseStatus(); paintTrack(); }
  }

  /* ---------- the course's pieces of page: header, path, lesson card, result card ---------- */

  const STAR_D = 'M12 2.4l2.85 6.05 6.65.78-4.92 4.55 1.3 6.57L12 17.07l-5.88 3.28 1.3-6.57L2.5 9.23l6.65-.78z';
  function star(on, cls) {
    const s = sv('svg', { viewBox: '0 0 24 24', class: 'star' + (on ? ' on' : '') + (cls ? ' ' + cls : ''), 'aria-hidden': 'true', focusable: 'false' });
    sv('path', { d: STAR_D }, s);
    return s;
  }
  function starRow(n, cls) { const w = el('span', 'stars'); for (let i = 0; i < 3; i++) w.append(star(i < n, cls)); return w; }
  const starWord = (n) => ['No stars', 'One star', 'Two stars', 'Three stars'][n];

  // The header: level, points, today's ring, the streak and the way into today's set.
  function paintGame() {
    const C = S.course, lv = levelAt(C.pts), nx = LEVELS[lv + 1];
    $('g-lv').textContent = LEVELS[lv][0];
    $('g-pts').textContent = C.pts + ' points';
    $('g-next').textContent = nx ? (nx[1] - C.pts) + ' to ' + nx[0] : 'Top level';
    $('g-level').title = $('g-next').textContent;
    $('g-bar').style.width = (nx ? (100 * (C.pts - LEVELS[lv][1])) / (nx[1] - LEVELS[lv][1]) : 100) + '%';
    const m = minsToday(), f = Math.min(1, m / C.goal);
    $('g-ring-fill').style.strokeDashoffset = String(100 - 100 * f);
    $('g-ring').classList.toggle('met', f >= 1);
    $('g-min').textContent = Math.floor(m) + ' of ' + C.goal;
    const n = streakNow();
    $('g-streak').textContent = n > 1 ? n + ' days in a row' : '';
    $('g-ring').setAttribute('aria-label', 'Today: ' + Math.floor(m) + ' of ' + C.goal + ' minutes. Daily goal, change it');
    document.querySelectorAll('[data-goal] button').forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.val === C.goal)));
    $('set-go').textContent = CR.set ? 'Today\'s set, ' + (CR.set.i + 1) + ' of ' + CR.set.items.length : 'Play today\'s set';
    $('set-go').hidden = !CR.set && (!Object.keys(C.done).length || !STEPS.some(eligible));
  }

  const UI = { open: null, sel: null, chaps: {} };
  const needPlacement = () => !S.course.place && !Object.keys(S.course.done).length;
  const warmDone = () => QUESTS.filter((q) => S.course.warm[q.id]).length;

  // The path: a warm-up station until it is done, then the modules and their stations. Rebuilt when progress changes, not on every control.
  function renderCourse() {
    paintGame();
    const doors = needPlacement();
    $('doors').hidden = !doors;
    $('course-next').hidden = doors;
    const host = $('path');
    host.hidden = doors;
    $('course-reset').parentNode.hidden = doors;
    courseStrip();
    if (doors) return;
    const C = S.course, nu = nextUp(), cur = curStep();
    $('course-next').hidden = !nu;
    if (nu) {
      $('course-next-name').textContent = (rec(nu.id) ? 'Recall · ' : '') + nu.title;
      $('course-next').setAttribute('aria-label', (rec(nu.id) ? 'Recall: ' : 'Next lesson: ') + nu.title + ' (' + nu.unit.title + ')');
      if (UI.open == null && !cur) UI.open = nu.unit.id;
    }
    host.textContent = '';
    // warm-up station
    const w = warmDone();
    if (w < QUESTS.length) { // once done it leaves the path; Help still opens it
      const ws = el('button', 'station warm');
      ws.type = 'button'; ws.dataset.act = 'warm';
      const wm = el('span', 'mark'); wm.style.setProperty('--f', String(w / QUESTS.length));
      ws.append(wm, el('span', 'st-t', 'Warm-up: find your way around'), el('span', 'st-m', w ? w + ' of ' + QUESTS.length : 'Optional'));
      host.append(ws);
    }
    CHAPTERS.forEach((ch) => {
      const got = ch.list.reduce((a, u) => a + unitStars(u), 0), max = ch.list.reduce((a, u) => a + 3 * u.steps.length, 0);
      const skipped = ch.list.every((u) => C.skip[u.id]) && !got;
      const has = ch.list.includes(nu?.unit) || (cur && ch.list.includes(cur.unit)) || ch.list.some((u) => u.id === UI.open);
      const open = UI.chaps[ch.n] != null ? UI.chaps[ch.n] : has;
      const sec = el('section', 'chap' + (open ? ' open' : '') + (skipped ? ' skipped' : ''));
      const hd = el('button', 'chap-h');
      hd.type = 'button'; hd.dataset.act = 'chap'; hd.dataset.n = ch.n; hd.setAttribute('aria-expanded', String(open));
      const cm = el('span', 'chap-m');
      if (skipped) cm.textContent = 'Skipped';
      else if (got) cm.append(star(true, 'tiny'), document.createTextNode(String(got)));
      hd.append(el('span', 'chap-n', String(ch.n)), el('span', 'chap-t', ch.title), cm, el('span', 'caret'));
      hd.setAttribute('aria-label', 'Module ' + ch.n + ', ' + ch.title + (skipped ? ', skipped' : ', ' + got + ' of ' + max + ' stars'));
      sec.append(hd);
      if (open) {
        sec.append(el('p', 'chap-b', ch.blurb));
        // the module's first row: hear where it ends, and skip it if that is already easy
        const row = el('div', 'mod-row');
        const dm = el('button', 'link-btn', 'Hear where it ends'); dm.type = 'button'; dm.dataset.act = 'demo'; dm.dataset.ch = ch.id;
        const sk = el('button', 'link-btn', skipped ? 'Bring this module back' : 'Skip this module'); sk.type = 'button'; sk.dataset.act = 'skipmod'; sk.dataset.ch = ch.id;
        row.append(dm, sk);
        sec.append(row);
        const ol = el('ol', 'stations');
        ch.list.forEach((u) => ol.append(stationEl(u, nu, cur)));
        sec.append(ol);
      }
      host.append(sec);
    });
  }
  function stationEl(u, nu, cur) {
    const C = S.course, got = unitStars(u), max = 3 * u.steps.length;
    const isNext = nu?.unit === u, open = UI.open === u.id, skipped = C.skip[u.id] && !got;
    const li = el('li', 'stn' + (isNext ? ' next' : '') + (open ? ' open' : '') + (skipped ? ' skipped' : '') + (u.steps.every((x) => starsOf(x.id)) ? ' full' : ''));
    const b = el('button', 'station');
    b.type = 'button'; b.dataset.act = 'unit'; b.dataset.unit = u.id; b.setAttribute('aria-expanded', String(open));
    const mk = el('span', 'mark'); mk.style.setProperty('--f', String(got / max));
    const tag = isNext ? el('span', 'tag', 'Next up') : skipped ? el('span', 'tag quiet', 'Skipped') : null;
    const t = el('span', 'st-t', u.title);
    if (tag) t.append(tag);
    const meta = el('span', 'st-m');
    const marked = u.steps.filter((x) => rec(x.id) && rec(x.id).more).length;
    if (marked) { const m = el('span', 'st-more', String(marked)); m.title = marked + ' marked for more practice'; meta.append(m); }
    if (got) meta.append(star(true, 'tiny'), document.createTextNode(String(got)));
    b.append(mk, t, meta);
    b.setAttribute('aria-label', u.title + ', ' + got + ' of ' + max + ' stars' + (marked ? ', ' + marked + ' marked for more practice' : '') + (isNext ? ', next up' : '') + (skipped ? ', skipped' : ''));
    li.append(b);
    if (open) li.append(unitEl(u, nu, cur));
    return li;
  }
  // An open unit: its steps as a strip of nodes, the selected step, and the unit's test out.
  function unitEl(u, nu, cur) {
    const box = el('div', 'unit-open');
    const sel = u.steps.find((x) => x.id === UI.sel) || (cur && cur.unit === u ? cur : null) || (nu?.unit === u ? nu : null) || u.steps.find((x) => !rec(x.id)) || u.steps[0];
    UI.sel = sel.id;
    const strip = el('div', 'nodes');
    strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Steps in ' + u.title);
    u.steps.forEach((x, i) => {
      const known = !!(rec(x.id) && rec(x.id).known), more = !!(rec(x.id) && rec(x.id).more);
      const n = el('button', 'node' + (rec(x.id) ? ' done' : '') + (known ? ' known' : '') + (more ? ' more' : '') + (x === nu ? ' next' : '') + (x === sel ? ' sel' : '') + (cur === x ? ' cur' : ''));
      n.type = 'button'; n.dataset.act = 'step'; n.dataset.step = x.id;
      n.setAttribute('aria-pressed', String(x === sel));
      n.setAttribute('aria-label', 'Step ' + (i + 1) + ', ' + x.title + ', ' + (known ? 'marked as known' : starWord(starsOf(x.id)).toLowerCase()) + (more ? ', marked for more practice' : ''));
      n.title = x.title;
      n.append(el('span', 'node-n', String(i + 1)));
      if (known) n.append(el('span', 'node-k', 'known')); else if (starsOf(x.id)) n.append(starRow(starsOf(x.id), 'pip'));
      strip.append(n);
    });
    box.append(strip);
    // the selected step
    const d = el('div', 'detail');
    const r = rec(sel.id);
    const head = el('div', 'd-head');
    head.append(el('strong', 'd-t', sel.title));
    d.append(head, el('p', 'd-tip', sel.tip));
    // tempos and stars are on the brief and the lesson card; here only what the player has done with this step
    const best = r && r.bpm ? 'Best ' + r.bpm + ' bpm, ' + starWord(starsOf(sel.id)).toLowerCase() + '.' : r && r.known ? 'Marked as known.' : '';
    const review = r?.due && !r.known ? (r.due <= today() ? 'Due for recall today.' : 'Recall on ' + new Date(r.due + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + '.') : '';
    d.append(el('p', 'meta d-best', [best, r && r.more ? 'Marked for more practice.' : '', review].filter(Boolean).join(' ')));
    const btns = el('div', 'd-btns');
    const go = el('button', 'btn', r ? 'Play it again' : 'Start'); go.type = 'button'; go.dataset.act = 'start'; go.dataset.step = sel.id;
    const pr = el('button', 'btn ghost', 'I know this'); pr.type = 'button'; pr.dataset.act = 'prove'; pr.dataset.step = sel.id;
    pr.title = 'Mark this step as known and go to the next one. No stars: those are for playing it.';
    btns.append(go, pr);
    if (r) pr.hidden = true;
    d.append(btns);
    box.append(d);
    // the unit's checkpoint
    const h = hardest(u);
    if (u.steps.some((x) => !starsOf(x.id))) {
      const to = el('div', 'testout');
      const tb = el('button', 'link-btn', 'Test out of this unit'); tb.type = 'button'; tb.dataset.act = 'test'; tb.dataset.unit = u.id;
      tb.title = 'Hold ' + targets(h)[1] + ' bpm for 4 bars on the hardest step, "' + h.title + '", and every step here gets a star.';
      to.append(tb, el('span', 'meta', '4 bars of its hardest step at ' + targets(h)[1] + ' bpm.'));
      box.append(to);
    }
    return box;
  }

  // The lesson card above the stage and the tempo track in it. Cheap: runs with every control change.
  function courseStrip() {
    const st = curStep();
    if (!st && CR.set) endSet(true);
    if (!st && !$('result').hidden && !CR.setEnd) hideResult();
    if (!st) hideAsk();
    $('course-strip').hidden = !st;
    document.body.classList.toggle('in-step', !!st || !!CR.setEnd);
    const firstNotes = !!st && st.unit.id === 'first-notes' && S.view === 'course';
    document.body.classList.toggle('no-chart', firstNotes || (!!st && ['drill-maj', 'drill-min', 'drill-dom', 'drill-hdim', 'drill-cm6'].includes(st.song)));
    $('pos-down').disabled = firstNotes || S.pos <= 0;
    $('pos-up').disabled = firstNotes || S.pos >= MAX_POS;
    showPaper();
    $('cs-expand').hidden = S.view === 'course'; // on the Practice page it is the way back to the course; from the course, Practice in the top bar opens the full tool
    $('cs-leave').textContent = S.view === 'course' ? 'Course' : 'Leave the course';
    $('cs-leave').setAttribute('aria-label', S.view === 'course' ? 'Back to the course path' : 'Leave the course');
    document.body.classList.toggle('is-drill', !!st && st.song.indexOf('drill-') === 0); // four bars are the whole form
    document.querySelectorAll('#path .node.cur').forEach((r) => r.classList.remove('cur'));
    if (!st) return;
    const node = document.querySelector('#path .node[data-step="' + st.id + '"]');
    if (node) node.classList.add('cur');
    const set = CR.set, prac = CR.phase === 'practice', r = rec(st.id);
    $('course-strip').classList.toggle('practising', prac);
    $('cs-unit').textContent = set ? 'Today\'s set, ' + (set.i + 1) + ' of ' + set.items.length + '. ' + set.items[set.i].why
      : st.unit.title + ', step ' + st.sn + ' of ' + st.unit.steps.length;
    $('cs-title').textContent = st.title;
    $('cs-tip').textContent = st.tip;
    $('cs-status').textContent = courseStatus();
    $('cs-prove').hidden = !!r || CR.phase === 'test' || prac;
    const nx = nextStep(st);
    $('cs-next').hidden = !!set || !nx || !(prac || r) || CR.phase === 'ask';
    $('cs-next').textContent = prac ? 'Move on' : 'Next step';
    $('cs-next').classList.toggle('ghost', !prac);
    $('cs-slower').hidden = !prac;
    $('cs-check').hidden = !prac;
    $('cs-mark').hidden = !prac;
    const marked = !!(r && r.more);
    $('cs-mark').setAttribute('aria-pressed', String(marked));
    const narrow = window.innerWidth < 600;
    $('cs-mark-t').textContent = narrow ? 'More practice' : marked ? 'Marked for more practice' : 'Mark for more practice';
    $('cs-mark').title = marked ? 'Marked for more practice: today\'s set will bring it back. Press to clear.' : 'Mark for more practice: today\'s set will bring it back';
    $('cs-setstop').hidden = !set;
    const D = CR.demo;
    $('course-strip').classList.toggle('demoing', !!D);
    $('cs-demoskip').hidden = !D || CR.phase === 'demo-end';
    if (D) { // the app is playing the module's end result: nothing to press but the way out
      $('cs-unit').textContent = 'Module ' + D.ch.n + ', ' + D.ch.title;
      $('cs-title').textContent = 'Demo: where this module ends';
      $('cs-tip').textContent = 'Listen and watch. ' + st.unit.title + ': ' + st.title.replace(/^Play the /, '').replace(/^./, (c) => c.toLowerCase()) + '. Your turn comes after.';
      ['cs-prove', 'cs-next', 'cs-slower', 'cs-check', 'cs-mark', 'cs-setstop'].forEach((id) => { $(id).hidden = true; });
    }
    paintTrack();
  }
  // The tempo track: the three star targets on a line from the base tempo, the best tempo held, and the tempo now.
  function paintTrack() {
    const st = curStep();
    if (!st) return;
    const t = targets(st), lo = Math.min(baseOf(st), S.tempo, t[0]) - 4, hi = Math.max(t[2], S.tempo) + 6;
    const x = (b) => clamp(((b - lo) / (hi - lo)) * 100, 0, 100) + '%';
    const tr = $('cs-track');
    if (tr.dataset.step !== st.id) {
      tr.dataset.step = st.id;
      delete tr.dataset.s;
      tr.textContent = '';
      tr.append(el('i', 'tr-best'), el('i', 'tr-now'));
      t.forEach((b, i) => { const m = el('span', 'tr-m'); m.append(starRow(i + 1, 'tgt'), el('b', null, String(b))); tr.append(m); });
    }
    const r = rec(st.id), s = r ? r.stars : 0, best = Math.max(r ? r.bpm : 0, CR.measuredBest || 0);
    tr.querySelector('.tr-best').style.width = best ? x(best) : '0%';
    tr.querySelector('.tr-now').style.left = x(S.tempo);
    const was = tr.dataset.s != null ? +tr.dataset.s : s;
    tr.querySelectorAll('.tr-m').forEach((m, i) => {
      m.style.left = x(t[i]); m.classList.toggle('got', i < s);
      if (i >= was && i < s && !reduceMotion) { m.classList.remove('popin'); void m.offsetWidth; m.classList.add('popin'); } // a star earned while playing
    });
    tr.dataset.s = s;
    tr.setAttribute('aria-label', 'Tempo ' + S.tempo + ' bpm. Stars at ' + t.join(', ') + ' bpm. ' + starWord(s) + ' so far.');
  }

  /* ---------- the question: on the stage when a first pass ends ---------- */
  // view: q (the three answers), easy (next step or again, faster), slower (pick a tempo, then practice).
  let askTimer = 0;
  const ASK = { view: null, pick: 0 };
  function hideAsk() {
    clearInterval(askTimer); askTimer = 0;
    ASK.view = null;
    if ($('ask').hidden) return;
    $('ask').hidden = true;
    document.body.classList.remove('ask-on');
    if ($('result').hidden && $('brief').hidden && $('demo').hidden) document.body.classList.remove('result-on');
    fbCheck();
  }
  function showAsk(view) {
    const st = curStep();
    if (!st) return;
    const set = CR.set, played = CR.played, k = nv(st);
    ASK.view = view;
    const box = $('ask');
    box.dataset.view = view;
    const show = (id, on) => { $(id).hidden = !on; };
    show('a-answers', view === 'q'); show('a-pick', view === 'slower'); show('a-btns', view !== 'q'); show('a-facts', view !== 'q');
    if (view === 'q') {
      $('a-where').textContent = (CR.again ? 'Again, faster' : 'First pass') + ' done at ' + played + ' bpm' + (CR.gained ? ', ' + starWord(starsOf(st.id)).toLowerCase() : '') + '.';
      $('a-head').textContent = st.check || 'Could you play the line in time with the changes?';
      const down = clampBase(k, pct2(played, TOO_FAST));
      const sub = set
        ? { easy: 'Schedule a recall', work: 'Review at ' + played + ' bpm', fast: 'Review at ' + down + ' bpm' }
        : { easy: 'Schedule a recall', work: 'Stay at ' + played + ' bpm', fast: 'Pick a slower tempo' };
      box.querySelectorAll('[data-ans]').forEach((b) => { b.querySelector('span').textContent = sub[b.dataset.ans]; });
    } else if (view === 'easy') {
      const nx = nextStep(st);
      $('a-where').textContent = 'Easy at ' + played + ' bpm.';
      $('a-head').textContent = nx ? 'On to the next step?' : 'That was the last step';
      const r = rec(st.id);
      $('a-facts').textContent = 'Recall this line in ' + r.interval + (r.interval === 1 ? ' day.' : ' days.') +
        (nx ? ' Next up: ' + nx.title + ' at ' + baseOf(nx) + ' bpm.' : '');
      $('a-main').textContent = nx ? 'Next step' : 'Back to the path';
      $('a-alt').textContent = 'Again, faster (' + againBpm() + ' bpm)';
      $('a-alt').hidden = false;
    } else {
      $('a-where').textContent = 'Too fast at ' + played + ' bpm.';
      $('a-head').textContent = 'Pick a slower tempo';
      $('a-facts').textContent = 'Loop at a steady tempo. This lesson will return at the speed you choose.';
      $('a-alt').textContent = 'Back'; $('a-alt').hidden = false;
      paintPick();
    }
    box.hidden = false;
    document.body.classList.add('result-on', 'ask-on');
    $('a-count').hidden = !(set && view === 'q');
    if (set && view === 'q') {
      const end = Date.now() + ASK_SECS * 1000, bar = $('a-count').querySelector('i');
      const last = set.i + 1 >= set.items.length;
      clearInterval(askTimer);
      const tick = () => {
        const left = Math.max(0, end - Date.now());
        $('a-count-t').textContent = (last ? 'Summary in ' : 'Next step in ') + Math.ceil(left / 1000) + '. Leave unanswered to skip rating.';
        bar.style.width = (100 * left) / (ASK_SECS * 1000) + '%';
        if (left <= 0) answer('unrated');
      };
      tick();
      askTimer = setInterval(tick, 200);
    } else clearInterval(askTimer);
    const first = view === 'q' ? box.querySelector('[data-ans]') : view === 'slower' ? $('a-up') : $('a-main');
    first.focus({ preventScroll: true });
    // every answer must be on screen: on a short screen bring the card into view
    const nb = box.getBoundingClientRect(), bottom = window.innerHeight - $('transport').offsetHeight, top = $('appbar').offsetHeight;
    if (nb.top < top || nb.bottom > bottom) window.scrollBy(0, nb.bottom > bottom && nb.height < bottom - top ? nb.bottom - bottom + 8 : nb.top - top - 8);
  }
  const againBpm = () => Math.min(260, Math.max(CR.played + 4, pct2(CR.played, 1 + AGAIN_UP)));
  function paintPick() {
    $('a-bpm').textContent = ASK.pick;
    $('a-down').disabled = ASK.pick <= BASE_LO;
    $('a-up').disabled = ASK.pick >= CR.played;
    $('a-main').textContent = 'Practise at ' + ASK.pick + ' bpm';
  }
  // An answer to the question, or a button after it.
  function answer(which) {
    const st = curStep();
    if (!st) return;
    const set = CR.set, played = CR.played;
    clearInterval(askTimer); askTimer = 0;
    if (which === 'easy' || which === 'work' || which === 'practise' || (which === 'fast' && set)) {
      const r = recOf(st), easy = which === 'easy';
      r.n++;
      r.at = Date.now();
      delete r.known;
      if (easy) {
        if (!T.on && CR.best > 0) award(st, Math.min(CR.best, played));
        r.retryBpm = clampBase(nv(st), pct2(played, 1 + EASY_UP));
        setBase(st, Math.max(S.course.base[nv(st)], r.retryBpm));
        delete r.more;
      } else {
        const retry = which === 'practise' ? ASK.pick : which === 'fast' ? pct2(played, TOO_FAST) : played;
        r.retryBpm = clampBase(nv(st), retry);
        r.more = true;
      }
      scheduleReview(r, easy);
      saveState();
    }
    if (set && ['easy', 'work', 'fast', 'unrated'].includes(which)) {
      set.log.push({ st, before: CR.stars0, stars: starsOf(st.id), why: set.items[set.i].why, ans: which, base: baseOf(st) });
      hideAsk(); setNext(); return;
    }
    if (which === 'easy') { renderCourse(); showAsk('easy'); return; }
    if (which === 'work') { startPractice(played); return; }
    if (which === 'fast') { ASK.pick = clamp(pct2(played, TOO_FAST), BASE_LO, played); showAsk('slower'); return; }
    if (which === 'again') { CR.stars0 = starsOf(st.id); startPass(againBpm(), true); return; }
    if (which === 'next') {
      const nx = nextStep(st);
      if (nx) startStep(nx.id, { play: true });
      else { hideAsk(); S.course.cur = null; stop(); saveState(); renderCourse(); relayout(); }
      return;
    }
    if (which === 'practise') { startPractice(ASK.pick); return; }
    if (which === 'back') showAsk('q');
  }

  // The result card: on the stage, after a unit's test out, and at the end of today's set.
  function hideResult() {
    hideBrief();
    $('result').hidden = true;
    document.body.classList.remove('set-end');
    if ($('ask').hidden) document.body.classList.remove('result-on');
    CR.setEnd = false;
  }
  function showResult(R) {
    const box = $('result');
    box.classList.toggle('fail', !R.pass);
    const rs = $('r-stars');
    rs.textContent = '';
    for (let i = 0; i < 3; i++) {
      const s = star(i < (R.pass ? 2 : 0), i < 2 && R.pass ? 'new' : '');
      s.style.setProperty('--d', i * 140 + 'ms');
      rs.append(s);
    }
    rs.hidden = !!R.pass; // a pass is about the unit, not this step's stars
    const confirm = R.kind === 'confirm';
    const how = R.self ? 'Self-checked' : 'Accuracy ' + R.acc + '%';
    const facts = [];
    let head;
    if (confirm) {
      head = 'Did you play those four bars cleanly?';
      facts.push('At ' + R.best + ' bpm, could you follow the changes and keep the pulse without stopping? Confirm to credit this unit.');
    } else if (R.pass) {
      head = UNIT[R.unit].title + ': tested out';
      facts.push('Held ' + R.best + ' bpm for 4 bars.'); if (how) facts.push(how + '.');
      facts.push((R.marked || 0) + (R.marked === 1 ? ' step' : ' steps') + ' marked done with a star.');
    } else {
      head = 'Not yet';
      if (!R.self && R.held >= R.need) facts.push((CR.lastAcc != null ? CR.lastAcc : R.acc) + '% of the notes were right over the 4 bars; a pass needs ' + ACC_NEED + '%.');
      else facts.push('Held ' + (R.held || S.tempo) + ' bpm; a pass needs ' + R.need + ' bpm for 4 bars.');
    }
    $('r-head').textContent = head;
    $('r-facts').textContent = facts.join(' ');
    $('r-pts').textContent = R.pts > 0 ? '+' + R.pts + ' points' : '';
    $('r-level').hidden = !R.lvUp;
    $('r-level').textContent = R.lvUp ? 'New level: ' + R.lvUp + '.' : '';
    $('r-list').hidden = true;
    const btn = (id, text, on) => { $(id).textContent = text; $(id).hidden = !on; };
    const go = nextUnit(UNIT[R.unit]);
    if (confirm) { btn('r-next', 'I played it cleanly', true); btn('r-again', 'Practise this unit', true); }
    else if (R.pass) { btn('r-next', go ? 'Next unit' : 'Back to the path', true); btn('r-again', '', false); }
    else { btn('r-next', 'Try again', true); btn('r-again', 'Start the unit', true); }
    box.dataset.kind = R.kind; box.dataset.pass = confirm ? 'pending' : R.pass ? 'yes' : 'no';
    showResult.R = R;
    box.hidden = false;
    document.body.classList.add('result-on');
    if (R.pass && !confirm) burst(true);
    $('r-next').focus({ preventScroll: true });
    const nb = $('r-next').getBoundingClientRect(), bottom = window.innerHeight - $('transport').offsetHeight;
    if (nb.top < $('appbar').offsetHeight || nb.bottom > bottom) window.scrollBy(0, nb.bottom > bottom ? nb.bottom - bottom + 12 : nb.top - $('appbar').offsetHeight - 12);
  }
  function resultAct(which) {
    const R = showResult.R;
    if (!R) return;
    const u = UNIT[R.unit], go = nextUnit(u);
    if (R.kind === 'confirm') {
      if (which === 'next') { R.kind = 'test'; scoreCheckpoint(R); }
      else startStep(u.steps[0].id, { play: true });
      return;
    }
    if (R.kind === 'set') { hideResult(); renderCourse(); relayout(); return; }
    if (which === 'next' && R.pass) {
      if (go) startStep(go.steps[0].id, { play: true });
      else { hideResult(); S.course.cur = null; saveState(); UI.open = u.id; renderCourse(); relayout(); }
    } else if (which === 'next') startStep(R.st.id, { phase: 'test', unit: R.unit, play: true });
    else if (which === 'again') startStep(u.steps[0].id, { play: true });
  }

  /* ---------- today's set: a short session that plays through without menus ---------- */

  function buildSet() {
    const rounds = S.course.goal / 5, used = new Set(), items = [];
    const available = STEPS.filter(eligible);
    const open = available.filter((st) => !rec(st.id));
    const played = available.filter((st) => rec(st.id)).sort(byReview);
    const due = played.filter((st) => rec(st.id).more || reviewDate(rec(st.id)) <= today());
    const whyReview = (st) => rec(st.id).more ? 'Review: marked for more practice.' :
      'Recall: ' + (reviewDate(rec(st.id)) < today() ? 'overdue' : 'due today') + ' on ' + st.unit.title + '.';
    const add = (choices, reason) => {
      const st = choices.find((x) => !used.has(x));
      if (!st) return false;
      items.push({ id: st.id, st, why: reason(st) });
      used.add(st);
      return true;
    };
    const tunes = open.filter((st) => st.unit.ch.tunes);
    const tuneDue = due.filter((st) => st.unit.ch.tunes);
    for (let i = 0; i < rounds; i++) {
      add(due, whyReview);
      add(open, (st) => 'New: next on your path, ' + st.unit.title + '.');
      add(due, whyReview);
      if (!add(tuneDue, whyReview)) add(tunes, (st) => 'Apply it to ' + st.unit.title + '.');
    }
    if (!items.length) add(played, (st) => 'Optional early recall on ' + st.unit.title + '.');
    return items;
  }
  // for tests: every step of the course, and what opening one sets the page to (no playback)
  window.__ctSteps = () => STEPS.map((x) => x.id);
  window.__ctProbe = (id) => {
    startStep(id, {});
    const notes = getLine(P.base || 0).notes;
    return { id, unit: curStep().unit.title, title: curStep().title, tip: curStep().tip, listen: curStep().listen, check: curStep().check, passage: curStep().passage, song: S.songId, pos: S.pos, transpose: S.transpose, key: E.keyNameFor(M.song, S.transpose),
      bars: M.an.bars.length, notes: notes.length, first: notes.length ? ['root', '3rd', '5th', '7th'][M.an.bars[0].chords[0].arp.indexOf(E.mod(notes[0].pitch - M.an.bars[0].chords[0].rootPc, 12))] || 'other' : null, frets: [Math.min.apply(null, notes.map((n) => n.f)), Math.max.apply(null, notes.map((n) => n.f))],
      chords: Array.from(new Set(M.an.bars.flatMap((b) => b.chords.map(chordText)))).join(' ') };
  };
  window.__ctSetPlan = () => buildSet().map((it) => it.id + ' at ' + baseOf(it.st) + ' bpm: ' + it.why); // for tests: what a set would pick now
  function startSet() {
    const items = buildSet();
    if (!items.length) { toast('Bring a module back or play a new lesson to build a set.'); return; }
    CR.set = { items, i: 0, log: [], pts0: S.course.pts, secs0: S.course.days[today()] || 0 };
    if (S.view !== 'course') { location.hash = '#/course'; setView('course'); }
    runSet();
  }
  function runSet() {
    const it = CR.set.items[CR.set.i];
    startStep(it.id, { play: true });
  }
  function setNext() {
    const s = CR.set;
    if (!s) return;
    if (s.i + 1 >= s.items.length) { setSummary(); return; }
    s.i++;
    runSet();
  }
  function endSet(quiet) {
    CR.set = null;
    if (!quiet) { hideResult(); hideAsk(); renderCourse(); }
    paintGame();
  }
  // The end of the set: what was played, why it was picked, how it went, and what it earned.
  const ANS_WORD = { easy: 'Easy', work: 'Needs work', fast: 'Too fast', unrated: 'Unrated' };
  function setSummary() {
    const s = CR.set;
    CR.set = null;
    hideAsk();
    S.course.cur = null; S.course.prac = null; stop(); saveState();
    const gained = s.log.reduce((a, x) => a + Math.max(0, x.stars - x.before), 0);
    const secs = Math.max(0, Math.round((S.course.days[today()] || 0) - s.secs0));
    const duration = secs < 60 ? secs + ' sec' : Math.floor(secs / 60) + ' min ' + (secs % 60) + ' sec';
    CR.setEnd = true;
    document.body.classList.add('set-end');
    const box = $('result');
    box.dataset.kind = 'set'; box.dataset.pass = 'yes'; box.classList.remove('fail');
    $('r-stars').hidden = true;
    $('r-head').textContent = 'Today\'s set is done';
    $('r-facts').textContent = s.log.length + (s.log.length === 1 ? ' step, ' : ' steps, ') + duration + ', ' + (gained ? gained + (gained === 1 ? ' new star.' : ' new stars.') : 'no new stars this time.');
    $('r-pts').textContent = S.course.pts > s.pts0 ? '+' + (S.course.pts - s.pts0) + ' points' : '';
    const m = minsToday();
    $('r-level').hidden = false;
    $('r-level').textContent = m >= S.course.goal ? 'Daily goal met. ' + streakNow() + (streakNow() === 1 ? ' day' : ' days') + ' in a row.' : Math.ceil(S.course.goal - m) + ' min to today\'s goal.';
    const ul = $('r-list');
    ul.textContent = ''; ul.hidden = false;
    s.log.forEach((x) => {
      const li = el('li');
      li.append(starRow(x.stars, 'pip'), el('span', 'rl-t', x.st.title + ', ' + x.st.unit.title),
        el('span', 'rl-w', ANS_WORD[x.ans] + (x.ans === 'easy' || x.ans === 'fast' ? ', now ' + x.base + ' bpm' : '') + (x.ans === 'fast' ? ' and marked' : '') + '. ' + x.why));
      ul.append(li);
    });
    $('r-next').textContent = 'Back to the path'; $('r-next').hidden = false;
    $('r-again').hidden = true;
    showResult.R = { kind: 'set' };
    box.hidden = false;
    document.body.classList.add('result-on');
    renderCourse();
    document.body.classList.add('in-step');
    if (gained) burst(true);
    $('r-next').focus({ preventScroll: true });
  }

  /* ---------- placement ---------- */

  // A door skips earlier chapters and seeds the base tempos: a player who knows the arpeggios starts brisker.
  function place(kind) {
    const C = S.course;
    C.place = kind;
    DOOR_SKIP[kind].forEach((id) => { C.skip[id] = true; });
    C.base = Object.assign({}, DOOR_BPM[kind]);
    UI.open = nextUp()?.unit.id || null; UI.sel = null; UI.chaps = {};
    saveState();
    renderCourse();
    const n = document.querySelector('#path .stn.next .station');
    if (n) n.focus({ preventScroll: true });
  }

  // Back to the path: the step closes, and a position or key it set goes back to the player's own.
  function leaveStep() {
    const moved = S.course.home != null || S.course.keyed;
    S.course.cur = null; S.course.prac = null; CR.set = null;
    if (CR.demo) { const to = STEPS.find((x) => x.id === CR.demo.then); if (to) { UI.open = to.unit.id; UI.sel = to.id; } }
    endDemo(); S.fromTone = false;
    hideResult(); hideAsk(); hideBrief(); stop();
    courseHome(null);
    saveState();
    if (moved) refresh(true);
    renderCourse(); relayout();
  }

  function wireCourse() {
    const roomy = matchMedia('(min-height: 741px), (min-width: 1000px)');
    const fitCue = () => { $('playing-cue').open = roomy.matches; };
    fitCue();
    roomy.addEventListener('change', fitCue);
    $('path').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'warm') { questOpen(); return; }
      if (act === 'chap') { const n = +b.dataset.n; UI.chaps[n] = b.getAttribute('aria-expanded') !== 'true'; renderCourse(); return; }
      if (act === 'unit') { UI.open = UI.open === b.dataset.unit ? '' : b.dataset.unit; UI.sel = null; renderCourse(); refocus('[data-unit="' + b.dataset.unit + '"].station'); return; }
      if (act === 'step') { UI.sel = b.dataset.step; renderCourse(); refocus('.node[data-step="' + b.dataset.step + '"]'); return; }
      if (CR.set) endSet(true);
      if (act === 'demo' || act === 'skipmod') {
        const ch = CHAPTERS.find((c) => c.id === b.dataset.ch);
        if (act === 'skipmod') { skipModule(ch, !chapterSkipped(ch)); UI.open = null; renderCourse(); return; }
        const steps = ch.list.flatMap((u) => u.steps);
        startDemo(ch, (steps.find((x) => !rec(x.id)) || steps[0]).id); // after it, Start goes to the module's first step not yet played
        return;
      }
      if (act === 'start') startStep(b.dataset.step, { play: true, scroll: true });
      if (act === 'prove') knowStep(b.dataset.step);
      if (act === 'test') { const u = UNIT[b.dataset.unit]; startStep(hardest(u).id, { phase: 'test', unit: u.id, play: true, scroll: true }); }
    });
    const refocus = (sel) => { const n = document.querySelector('#path ' + sel); if (n) n.focus({ preventScroll: true }); };
    $('doors').addEventListener('click', (e) => {
      const b = e.target.closest('[data-place]');
      if (b) place(b.dataset.place);
      if (e.target.closest('#door-warm')) questOpen();
    });
    $('course-next').addEventListener('click', () => {
      const st = nextUp();
      if (st) startStep(st.id, { play: true, scroll: true });
    });
    $('set-go').addEventListener('click', () => { if (!CR.set) startSet(); });
    $('cs-prove').addEventListener('click', () => { if (S.course.cur) knowStep(S.course.cur); });
    $('b-skip').addEventListener('click', () => { if (S.course.cur) knowStep(S.course.cur); });
    $('b-start').addEventListener('click', () => { hideBrief(); play(); });
    $('b-back').addEventListener('click', leaveStep);
    $('dm-back').addEventListener('click', leaveStep);
    $('dm-start').addEventListener('click', () => demoAct('start'));
    $('dm-skip').addEventListener('click', () => demoAct('skip'));
    $('dm-again').addEventListener('click', () => demoAct('again'));
    $('cs-demoskip').addEventListener('click', showDemo);
    // Course in the top bar is the path: pressed while a lesson is open on the course page, it goes back to it
    document.querySelector('.views a[data-view="course"]').addEventListener('click', () => { if (S.view === 'course' && S.course.cur) leaveStep(); });
    $('b-down').addEventListener('click', () => nudgeBase(-1));
    $('b-up').addEventListener('click', () => nudgeBase(1));
    $('ask').addEventListener('click', (e) => { const b = e.target.closest('[data-ans]'); if (b) answer(b.dataset.ans); });
    $('a-main').addEventListener('click', () => answer(ASK.view === 'slower' ? 'practise' : 'next'));
    $('a-alt').addEventListener('click', () => answer(ASK.view === 'slower' ? 'back' : 'again'));
    $('a-down').addEventListener('click', () => { ASK.pick = Math.max(BASE_LO, ASK.pick - BASE_STEP); paintPick(); });
    $('a-up').addEventListener('click', () => { ASK.pick = Math.min(CR.played, ASK.pick + BASE_STEP); paintPick(); });
    $('cs-next').addEventListener('click', () => { const n = curStep() && nextStep(curStep()); if (n) startStep(n.id, { play: true }); });
    $('cs-slower').addEventListener('click', practiceSlower);
    $('cs-check').addEventListener('click', () => startPass(S.tempo, false));
    $('cs-mark').addEventListener('click', toggleMark);
    $('cs-setstop').addEventListener('click', leaveStep); // stopping a set goes back to the path
    $('cs-leave').addEventListener('click', leaveStep);
    $('r-next').addEventListener('click', () => { if (CR.setEnd) { hideResult(); renderCourse(); relayout(); return; } resultAct('next'); });
    $('r-again').addEventListener('click', () => resultAct('again'));
    document.querySelectorAll('[data-goal] button').forEach((b) => b.addEventListener('click', () => {
      S.course.goal = +b.dataset.val;
      const d = today();
      if ((S.course.days[d] || 0) >= S.course.goal * 60) goalMet(d);
      saveState(); paintGame();
    }));
    let armed = 0;
    $('course-reset').addEventListener('click', (e) => {
      if (Date.now() - armed > 4000) { armed = Date.now(); e.target.textContent = 'Tap again to erase progress'; setTimeout(() => { e.target.textContent = 'Reset progress'; }, 4000); return; }
      armed = 0; e.target.textContent = 'Reset progress';
      Object.assign(S.course, { done: {}, skip: {}, place: null, pts: 0, acc: 0, warm: {}, seen: {}, base: Object.assign({}, DOOR_BPM.new), prac: null, cur: null, days: {}, streak: { n: 0, last: null }, home: null, keyed: false });
      UI.open = null; UI.sel = null; UI.chaps = {};
      saveState(); renderCourse();
    });
    // a step open when the page was closed: practice picks up at the tempo it had reached; anything else starts its first pass
    const st = curStep();
    if (st) { UI.open = st.unit.id; UI.sel = st.id; }
    if (st && S.course.prac) { newRun('practice'); S.tempo = CR.bpm = S.course.prac.bpm; }
    else if (st) { newRun('pass'); S.tempo = CR.bpm = baseOf(st); }
    renderCourse();
  }

  /* ---------- the warm-up: six small quests on the Practice page, the tutorial as the course's first station ---------- */

  // snap() records what a quest starts from; done(t) says whether it has been done since.
  const QUESTS = [
    { id: 'pos', sel: '#stage', title: 'Move the position', text: 'The dots are the chord\'s notes in the frets you practise in. Press + or − beside the fretboard.',
      snap: () => S.pos, done: (t) => S.pos !== t.snap },
    { id: 'play', sel: '#transport', title: 'Play and pause', text: 'Press Play, listen for a bar, then pause. Space does the same.',
      done: (t) => { if (P.playing && !P.countIn) t.heard = true; return !!t.heard && !P.playing; } },
    { id: 'tune', sel: '#tune-line', title: 'Change the tune', text: 'Tap the tune\'s name to pick another standard or a drill, or change the key.',
      snap: () => S.songId + '|' + S.transpose, done: (t) => S.songId + '|' + S.transpose !== t.snap },
    { id: 'pattern', sel: '#pattern-row', title: 'Change the pattern', text: 'Each chip is one choice. Tap one, for example Arpeggios, and pick Scales.',
      snap: () => TPL_FIELDS.map((k) => S[k]).join('|'), done: (t) => TPL_FIELDS.map((k) => S[k]).join('|') !== t.snap },
    { id: 'loop', sel: '#chart-pane', pane: 'chart', title: 'Loop a bar', text: 'Click a bar on the chart to loop it; a second bar stretches the loop.',
      snap: () => JSON.stringify(S.loop), done: (t) => JSON.stringify(S.loop) !== t.snap },
    { id: 'view', sel: '#line-pane', pane: 'line', title: 'Switch tab and notation', text: 'The line is shown as tab or on the staff. Switch between them.',
      snap: () => S.lineView, done: (t) => S.lineView !== t.snap },
  ];
  const QS = { on: false, i: 0, snaps: {}, timer: 0, flash: 0 };
  // Put the card in the corner furthest from what it talks about.
  function placeCoach(target) {
    const c = $('coach');
    c.classList.remove('at-left', 'at-top');
    if (!target) return;
    const r = target.getBoundingClientRect(), k = c.getBoundingClientRect();
    const hits = () => { const q = c.getBoundingClientRect(); return !(r.right < q.left || r.left > q.right || r.bottom < q.top || r.top > q.bottom); };
    if (!hits()) return;
    for (const cls of [['at-left'], ['at-top'], ['at-left', 'at-top']]) {
      c.classList.remove('at-left', 'at-top'); c.classList.add(...cls);
      if (!hits()) return;
    }
    c.classList.remove('at-left', 'at-top');
    if (k.height && r.top > window.innerHeight / 2) c.classList.add('at-top');
  }
  function questOpen() {
    Layer.close(false);
    if (S.view !== 'practice') { location.hash = '#/practice'; setView('practice'); }
    QS.on = true;
    QUESTS.forEach((q) => { QS.snaps[q.id] = { snap: q.snap ? q.snap() : null }; });
    const first = QUESTS.findIndex((q) => !S.course.warm[q.id]);
    QS.i = first < 0 ? 0 : first;
    $('coach').hidden = false;
    questShow(true);
    clearInterval(QS.timer);
    QS.timer = setInterval(questTick, 300);
  }
  function questClose() {
    QS.on = false; clearInterval(QS.timer);
    document.querySelectorAll('.tour-target').forEach((e) => e.classList.remove('tour-target'));
    $('coach').hidden = true;
  }
  function questTick() {
    if (!QS.on) return;
    let got = 0;
    QUESTS.forEach((q) => {
      if (S.course.warm[q.id] || !q.done(QS.snaps[q.id])) return;
      S.course.warm[q.id] = true; got++;
      addPoints(POINTS.quest);
    });
    if (!got) return;
    saveState();
    const all = warmDone() === QUESTS.length;
    QS.flash = Date.now();
    if (S.course.warm[QUESTS[QS.i].id]) { const n = QUESTS.findIndex((q) => !S.course.warm[q.id]); if (n >= 0) QS.i = n; }
    questShow(false);
    chime(all);
    if (S.view === 'course') renderCourse();
  }
  function questShow(scroll) {
    document.querySelectorAll('.tour-target').forEach((e) => e.classList.remove('tour-target'));
    const n = warmDone(), all = n === QUESTS.length, q = QUESTS[QS.i];
    $('coach-n').textContent = all ? 'Warm-up done' : 'Warm-up, ' + n + ' of ' + QUESTS.length + ' done';
    const pips = $('coach-pips');
    pips.textContent = '';
    QUESTS.forEach((x, i) => {
      const p = el('button', 'pip-q' + (S.course.warm[x.id] ? ' ok' : '') + (i === QS.i && !all ? ' cur' : ''));
      p.type = 'button'; p.dataset.q = String(i);
      p.setAttribute('aria-label', x.title + (S.course.warm[x.id] ? ', done' : ''));
      p.title = x.title;
      p.append(star(!!S.course.warm[x.id]));
      pips.append(p);
    });
    $('coach-pts').textContent = '+' + POINTS.quest + ' points each';
    $('coach-title').textContent = all ? 'You know your way around' : q.title;
    $('coach-text').textContent = all ? 'All six quests done, ' + QUESTS.length * POINTS.quest + ' points. The course starts with one note on one chord, or play today\'s set.' : q.text;
    const ok = !all && S.course.warm[q.id];
    $('coach-task').hidden = !ok;
    $('coach-task').textContent = ok ? 'Done' : '';
    $('coach-next').hidden = all;
    $('coach-next').textContent = 'Another quest';
    $('coach-course').hidden = !all;
    $('coach').classList.toggle('flash', Date.now() - QS.flash < 900 && !reduceMotion);
    if (all) { placeCoach(null); return; }
    if (q.pane === 'chart' && paneNow() !== 'chart') setPaper('chart');
    if (q.pane === 'line' && paneNow() === 'chart' && !wide()) setPaper(S.lineView);
    const target = document.querySelector(q.sel);
    if (target) {
      target.classList.add('tour-target');
      const r = target.getBoundingClientRect();
      if (scroll !== false && (r.top < 0 || r.bottom > window.innerHeight)) target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
    }
    placeCoach(target);
  }
  function wireTour() {
    $('tour-open').addEventListener('click', () => { Layer.close(false); questOpen(); });
    $('coach-x').addEventListener('click', questClose);
    $('coach-next').addEventListener('click', () => {
      const open = QUESTS.map((q, i) => i).filter((i) => !S.course.warm[QUESTS[i].id]);
      if (!open.length) return;
      QS.i = open[(open.indexOf(QS.i) + 1) % open.length];
      questShow(true);
    });
    $('coach-pips').addEventListener('click', (e) => { const p = e.target.closest('[data-q]'); if (p) { QS.i = +p.dataset.q; questShow(true); } });
    $('coach-course').addEventListener('click', () => { questClose(); location.hash = '#/course'; });
  }

  /* ---------- pattern templates: the pattern settings, for any tune ---------- */

  const TPL_FIELDS = ['material', 'mode', 'startTone', 'dir', 'subdiv', 'swing', 'approach', 'domRule', 'fromTone'];
  const STARTERS = [
    { id: 'tp_s1', name: 'Arpeggios up from the root, 8ths', material: 'arp', mode: 'restart', startTone: 0, dir: 1, subdiv: 'eighth' },
    { id: 'tp_s2', name: 'Arpeggios up from the 3rd, 8ths', material: 'arp', mode: 'restart', startTone: 1, dir: 1, subdiv: 'eighth' },
    { id: 'tp_s3', name: 'Arpeggios down from the 7th, 8ths', material: 'arp', mode: 'restart', startTone: 3, dir: -1, subdiv: 'eighth' },
    { id: 'tp_s8', name: 'Arpeggios from the root, up then down, 8ths', material: 'arp', mode: 'restart', startTone: 0, dir: 2, subdiv: 'eighth' },
    { id: 'tp_s4', name: 'Connected arpeggios, 8ths', material: 'arp', mode: 'connect', startTone: 0, dir: 1, subdiv: 'eighth' },
    { id: 'tp_s9', name: 'Connected arpeggios, turning on every chord, 8ths', material: 'arp', mode: 'connect', startTone: 0, dir: 2, subdiv: 'eighth' },
    { id: 'tp_s5', name: 'Connected scales, 8ths', material: 'scale', mode: 'connect', startTone: 0, dir: 1, subdiv: 'eighth' },
    { id: 'tp_s6', name: 'Guide tones: the 3rd of each chord, whole notes', material: 'arp', mode: 'restart', startTone: 1, dir: 1, subdiv: 'whole' },
    { id: 'tp_s7', name: 'Triads up from the root, quarter notes', material: 'triad', mode: 'restart', startTone: 0, dir: 1, subdiv: 'quarter' },
    { id: 'tp_s10', name: 'Arpeggios with a half step below each note, 8ths', material: 'arp', mode: 'restart', startTone: 0, dir: 1, subdiv: 'eighth', approach: 'below' },
    { id: 'tp_s11', name: 'Arpeggios with enclosures, triplets', material: 'arp', mode: 'restart', startTone: 0, dir: 1, subdiv: 'triplet', approach: 'enclosure' },
    { id: 'tp_s12', name: 'Connected scales, altered and Lydian dominant on 7ths, 8ths', material: 'scale', mode: 'connect', startTone: 0, dir: 1, subdiv: 'eighth', domRule: 'melodic' },
    { id: 'tp_s13', name: 'Connected arpeggios, swing 8ths', material: 'arp', mode: 'connect', startTone: 0, dir: 1, subdiv: 'eighth', swing: true },
  ].map((t) => Object.assign({ approach: 'none', domRule: 'chart', swing: false }, t));

  function normalizeTpl(r) {
    if (!r || typeof r !== 'object') return null;
    return {
      kind: 'template', v: 1,
      id: typeof r.id === 'string' && /^[A-Za-z0-9_]{3,40}$/.test(r.id) ? r.id : 'tp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: String(r.name || 'Untitled pattern').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Untitled pattern',
      updatedAt: Number.isFinite(+r.updatedAt) ? +r.updatedAt : Date.now(),
      material: oneOf(r.material, ['tone', 'arp', 'triad', 'scale'], 'arp'),
      mode: oneOf(r.mode, ['restart', 'connect'], 'restart'),
      startTone: num(r.startTone, 0, 3, 0),
      dir: [1, -1, 2, -2].includes(+r.dir) ? +r.dir : 1,
      subdiv: oneOf(r.subdiv, ['whole', 'half', 'quarter', 'eighth', 'triplet', 'sixteenth'], 'eighth'),
      approach: oneOf(r.approach, ['none', 'below', 'enclosure'], 'none'),
      domRule: oneOf(r.domRule, ['chart', 'melodic', 'harmonic'], 'chart'),
      swing: !!r.swing && r.subdiv === 'eighth',
    };
  }

  // A setting that has no effect on the line as it stands does not count: the starting note when the line
  // connects, lead-in notes when it plays scales, the dominant rule when no scale is in play.
  const tplMatches = (t) => TPL_FIELDS.every((k) => (k === 'startTone' && S.mode === 'connect' && S.material !== 'tone')
    || (k === 'approach' && S.material === 'scale') || (k === 'domRule' && !usesScales()) || t[k] === S[k]);
  const currentTemplate = () => S.templates.find(tplMatches) || STARTERS.find(tplMatches) || null;

  function fillTemplates() {
    const sel = $('tpl-select');
    sel.textContent = '';
    const cur = currentTemplate();
    if (!cur) { const o = el('option', null, 'Your own pattern (not saved)'); o.value = ''; sel.append(o); }
    const group = (label, list) => {
      if (!list.length) return;
      const g = el('optgroup'); g.label = label;
      list.forEach((t) => { const o = el('option', null, t.name); o.value = t.id; g.append(o); });
      sel.append(g);
    };
    group('My templates', S.templates.slice().sort((x, y) => x.name.localeCompare(y.name)));
    group('Starter templates', STARTERS);
    sel.value = cur ? cur.id : '';
    $('tpl-delete').hidden = !(cur && S.templates.includes(cur));
  }

  function tplMsg(text) { $('tpl-msg').textContent = text || ''; }

  function wireTemplates() {
    const box = $('tpl-new');
    const close = () => { box.hidden = true; $('tpl-name').value = ''; };
    $('tpl-select').addEventListener('change', (e) => {
      const t = S.templates.concat(STARTERS).find((x) => x.id === e.target.value);
      if (!t) return;
      TPL_FIELDS.forEach((k) => { S[k] = t[k]; });
      tplMsg('');
      refresh(false);
    });
    $('tpl-save-open').addEventListener('click', () => { box.hidden = false; tplMsg(''); $('tpl-name').focus(); });
    $('tpl-cancel').addEventListener('click', close);
    const save = () => {
      const name = $('tpl-name').value.replace(/\s+/g, ' ').trim();
      if (!name) { tplMsg('Give the template a name first.'); $('tpl-name').focus(); return; }
      const old = S.templates.find((x) => x.name.toLowerCase() === name.toLowerCase());
      const raw = { id: old ? old.id : undefined, name, updatedAt: Date.now() };
      TPL_FIELDS.forEach((k) => { raw[k] = S[k]; });
      const t = normalizeTpl(raw);
      if (old) S.templates[S.templates.indexOf(old)] = t; else S.templates.push(t);
      close();
      tplMsg(old ? 'Updated "' + t.name + '".' : 'Saved "' + t.name + '". It is in the list for every tune.');
      fillTemplates(); saveState();
      cloudPut(t);
    };
    $('tpl-save').addEventListener('click', save);
    $('tpl-name').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); save(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    $('tpl-delete').addEventListener('click', () => {
      const t = currentTemplate();
      if (!t || !S.templates.includes(t)) return;
      S.templates = S.templates.filter((x) => x.id !== t.id);
      tplMsg('Deleted "' + t.name + '".');
      fillTemplates(); saveState();
      cloudDelete(t.id);
    });
  }

  /* ---------- editor ---------- */

  let editingId = null;
  function edMsg(text, bad) { const m = $('ed-msg'); m.textContent = text || ''; m.classList.toggle('bad', !!bad); }

  function fillEditor() {
    const s = currentSong();
    $('ed-title').value = s.title; $('ed-key').value = s.key;
    $('ed-time').value = String(s.beatsPerBar || 4); $('ed-chart').value = s.chart;
    editingId = s.custom ? s.id : null;
    $('ed-delete').hidden = !s.custom;
    $('ed-save').textContent = s.custom ? 'Save changes' : 'Save as my chart';
    edMsg(s.custom ? '' : 'Built-in tune. Saving keeps your version under My charts.');
  }

  function saveChart() {
    let title = $('ed-title').value.trim() || 'Untitled';
    const key = $('ed-key').value.trim() || 'C';
    if (!E.parseNoteName(key)) return edMsg('Key should look like C, F#, Bb or Gm.', true);
    const chart = $('ed-chart').value;
    const parsed = E.parseChart(chart);
    if (parsed.errors.length) return edMsg(parsed.errors.slice(0, 3).join(' '), true);
    if (!parsed.bars.length) return edMsg('Add at least one bar of chords.', true);
    let song = editingId ? S.custom.find((c) => c.id === editingId) : null;
    if (!song) { song = { id: 'my-' + Date.now().toString(36), custom: true }; S.custom.push(song); }
    if (E.SONGS.some((b) => b.title === title)) title += ' (mine)';
    if (song.chart !== chart) delete S.scalePicks[song.id]; // the picks belonged to the old chords
    Object.assign(song, { title, key, beatsPerBar: Number($('ed-time').value) || 4, chart });
    S.songId = song.id; S.transpose = 0; S.loop = null; S.course.cur = null;
    fillSongSelect();
    refresh(true);
    fillEditor();
    edMsg('Saved, ' + parsed.bars.length + ' bars.');
  }

  /* ---------- wiring ---------- */

  function wire() {
    $('play').addEventListener('click', () => (P.playing ? pause() : play()));
    $('stop').addEventListener('click', stop);
    $('prev-bar').addEventListener('click', () => stepBar(-1));
    $('next-bar').addEventListener('click', () => stepBar(1));

    $('song').addEventListener('change', (e) => {
      S.songId = e.target.value; S.transpose = 0; S.loop = null; S.course.cur = null;
      refresh(true);
      if (!$('editor').hidden) fillEditor();
    });
    $('key').addEventListener('change', (e) => { S.transpose = Number(e.target.value) || 0; refresh(true); });

    $('edit-toggle').addEventListener('click', () => {
      const ed = $('editor');
      ed.hidden = !ed.hidden;
      $('edit-toggle').setAttribute('aria-expanded', String(!ed.hidden));
      $('edit-toggle').textContent = ed.hidden ? 'Edit this chart' : 'Close the editor';
      if (!ed.hidden) fillEditor();
    });
    $('ed-save').addEventListener('click', saveChart);
    $('ed-new').addEventListener('click', () => {
      editingId = null;
      $('ed-title').value = ''; $('ed-key').value = 'C'; $('ed-time').value = '4'; $('ed-chart').value = '';
      $('ed-delete').hidden = true; $('ed-save').textContent = 'Save as my chart';
      edMsg('Type the changes, then save.');
      $('ed-title').focus();
    });
    $('ed-delete').addEventListener('click', () => {
      if (!editingId) return;
      S.custom = S.custom.filter((c) => c.id !== editingId);
      delete S.scalePicks[editingId];
      S.songId = DEFAULTS.songId; S.transpose = 0; S.loop = null; S.course.cur = null;
      fillSongSelect(); refresh(true); fillEditor();
      edMsg('Chart deleted.');
    });

    const setTempo = (v) => {
      S.tempo = clamp(Math.round(+v) || S.tempo, 40, 260);
      const st = curStep();
      if (st && CR.phase === 'practice') {
        S.course.prac = { id: st.id, bpm: S.tempo };
        recOf(st).retryBpm = clampBase(nv(st), S.tempo);
      }
      showTempo(); trainerStatus(); saveState();
    };
    $('tempo').addEventListener('input', (e) => setTempo(e.target.value));
    $('tempo-num').addEventListener('change', (e) => setTempo(e.target.value));
    $('tempo-down').addEventListener('click', () => setTempo(S.tempo - 4));
    $('tempo-up').addEventListener('click', () => setTempo(S.tempo + 4));
    $('trainer-on').addEventListener('change', (e) => {
      S.trainer.on = e.target.checked;
      if (S.trainer.on && !P.playing) { S.tempo = S.trainer.from; showTempo(); }
      $('trainer').classList.toggle('off', !S.trainer.on);
      trainerStatus(); saveState();
    });
    [['trainer-from', 'from', 40, 260], ['trainer-to', 'to', 40, 260], ['trainer-step', 'step', 1, 40]].forEach(([id, key, lo, hi]) => {
      $(id).addEventListener('change', (e) => {
        S.trainer[key] = clamp(Math.round(+e.target.value) || S.trainer[key], lo, hi);
        e.target.value = S.trainer[key];
        if (key === 'from' && S.trainer.on && !P.playing) { S.tempo = S.trainer.from; showTempo(); }
        trainerStatus(); saveState();
      });
    });
    $('style').addEventListener('change', (e) => { S.style = e.target.value; buildBacking(); syncControls(); saveState(); });
    $('guide-mode').addEventListener('change', (e) => { S.guide = e.target.value; V.stale = true; saveState(); });
    [['countin', 'countIn'], ['click24', 'click24']].forEach(([id, key]) => {
      $(id).addEventListener('change', (e) => { S[key] = e.target.checked; soundSummary(); saveState(); });
    });
    ['click', 'chords', 'bass', 'line'].forEach((k) => {
      $('vol-' + k).addEventListener('input', (e) => { S.vol[k] = Number(e.target.value) / 100; A.setVol(k, S.vol[k]); saveState(); });
    });

    document.querySelectorAll('.seg').forEach((seg) => {
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        const key = seg.dataset.key;
        if (!b || b.disabled || !key) return;
        S[key] = seg.dataset.num ? Number(b.dataset.val) : b.dataset.val;
        if (key === 'subdiv') { S.swing = S.subdiv === 'swing'; if (S.swing) S.subdiv = 'eighth'; }
        if (key === 'repeat') { dropFutureLines(); syncControls(); describeLine(V.line || getLine(V.chorus)); saveState(); return; }
        if (key === 'domRule') { rescale(); return; }
        if (key === 'theme') { applyTheme(); syncControls(); saveState(); return; }
        if (key === 'mode') S.fromTone = false;
        if (key === 'labels') { syncControls(); if (V.bar >= 0 && M.total) drawDots(M.an.bars[V.bar].chords[Math.max(0, V.ci)]); saveState(); return; }
        refresh(false);
      });
    });
    const setPos = (p) => {
      if (S.view === 'course' && curStep()?.unit.id === 'first-notes') return;
      const v = clamp(p, 0, MAX_POS);
      if (v !== S.pos) { S.pos = v; refresh(false); }
    };
    $('pos-down').addEventListener('click', () => setPos(S.pos - 1));
    $('pos-up').addEventListener('click', () => setPos(S.pos + 1));

    $('loop-clear').addEventListener('click', () => { S.loop = null; applyLoop(); });
    $('loop-all').addEventListener('click', () => { S.loop = null; applyLoop(); }); // the same, in the chart's head on a phone
    $('tab-full').addEventListener('change', (e) => { S.tabFull = e.target.checked; $('tab').classList.toggle('full', S.tabFull); $('staff').classList.toggle('full', S.tabFull); saveState(); });

    document.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.body.dataset.view === 'home' || (S.view === 'course' && !S.course.cur)) return;
      const t = e.target, tag = t && t.tagName;
      // typing and adjusting belong to the field; everywhere else the keys drive the transport
      const box = tag === 'INPUT' && t.type === 'checkbox';
      if ((tag === 'INPUT' && !box) || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        if (t.closest('button, a, summary') && t.closest('#brief, #ask, #demo, #result')) return;
        if (box) return; // Space ticks the box it is on
        e.preventDefault();
        if (t && t.blur && t.closest && t.closest('button, summary, a')) t.blur(); // or the key-up would press it again
        if (P.playing) pause(); else play();
      }
      else if (e.key === 'Escape') { if (!e.defaultPrevented) stop(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); stepBar(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); stepBar(1); }
      else if (e.key === '[') { setPos(S.pos - 1); }
      else if (e.key === ']') { setPos(S.pos + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setTempo(S.tempo + 4); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setTempo(S.tempo - 4); }
    });

    let rz = 0, lastW = lineWidth();
    window.addEventListener('resize', () => {
      clearTimeout(rz);
      rz = setTimeout(() => {
        showPaper();
        const w = lineWidth();
        if (w === lastW) return;
        lastW = w;
        renderTab();
        drawFretboard();
        if (P.playing) { V.bar = -1; V.ci = -1; } else showIdle();
      }, 150);
    });
  }

  /* ---------- paper: chart beside the line, or three tabs under 1000 px ---------- */

  const wide = () => window.matchMedia('(min-width: 1000px)').matches;
  const noChart = () => document.body.classList.contains('no-chart') && S.view === 'course';
  // what the paper shows under 1000 px: the chart, the tab or the notation
  const paneNow = () => (S.paper === 'chart' && noChart() ? S.lineView : S.paper);
  // The width the tab and the staff are drawn for: the line pane, or the paper when the pane is a hidden tab.
  function lineWidth() {
    const w = $('line-body').clientWidth;
    if (w) return w;
    const p = $('paper'), cs = getComputedStyle(p);
    return p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  }
  function showPaper() {
    const p = $('paper'), now = paneNow();
    p.dataset.show = now; p.dataset.line = S.lineView;
    p.querySelectorAll('.paper-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.pane === now)));
    p.querySelectorAll('.switch button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.line === S.lineView)));
  }
  function setPaper(pane) {
    const before = lineWidth();
    S.paper = pane;
    if (pane !== 'chart') S.lineView = pane;
    showPaper();
    if (lineWidth() !== before) renderTab();
    if (V.note >= 0) followNote(V.note, false);
    if (V.bar >= 0) revealBar(V.bar);
    saveState();
  }
  // Keep the lit bar in view inside the chart, without moving the page.
  function revealBar(bar) {
    const box = $('chart-body'), cell = V.cells[bar];
    if (!cell || box.scrollHeight <= box.clientHeight + 1) return;
    const top = cell.offsetTop - box.offsetTop, h = cell.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = Math.max(0, top - 4);
    else if (top + h > box.scrollTop + box.clientHeight) box.scrollTop = top + h - box.clientHeight + 4;
  }
  function wirePaper() {
    $('paper').addEventListener('click', (e) => {
      const b = e.target.closest('.paper-tabs button, .switch button');
      if (b) setPaper(b.dataset.pane || b.dataset.line);
    });
    showPaper();
  }

  /* ---------- popovers and sheets: one open at a time; Esc, an outside click or a choice closes it ---------- */

  const Layer = {
    cur: null, opener: null,
    open(id, opener) {
      const panel = $(id);
      if (this.cur === panel) { this.close(true); return; }
      this.close(false);
      this.cur = panel; this.opener = opener || null;
      panel.hidden = false;
      document.querySelectorAll('[aria-controls="' + id + '"]').forEach((o) => o.setAttribute('aria-expanded', String(o === opener)));
      if (panel.classList.contains('pop')) this.place();
      // a popover puts focus on the current choice; a sheet on itself, so Tab walks into it from the top
      const want = opener && opener.dataset.focus ? $(opener.dataset.focus) : null;
      const first = want || (panel.classList.contains('pop')
        ? panel.querySelector('button[aria-checked="true"]:not(:disabled), select, button:not(:disabled)') : panel);
      if (first) first.focus({ preventScroll: true });
    },
    close(restore) {
      const panel = this.cur;
      if (!panel) return;
      panel.hidden = true;
      document.querySelectorAll('[aria-controls="' + panel.id + '"]').forEach((o) => o.setAttribute('aria-expanded', 'false'));
      const back = this.opener;
      this.cur = null; this.opener = null;
      if (restore && back && back.isConnected && back.offsetParent !== null) back.focus({ preventScroll: true });
    },
    // A popover opens under its chip, or above it when there is no room; on a phone the CSS makes it a bottom sheet.
    place() {
      const panel = this.cur, o = this.opener;
      if (!panel || !o || !panel.classList.contains('pop')) return;
      panel.style.left = ''; panel.style.top = ''; panel.style.maxHeight = '';
      if (window.innerWidth < 600) return;
      const r = o.getBoundingClientRect(), tp = $('transport').offsetHeight;
      const room = window.innerHeight - tp - 8;
      const pw = panel.offsetWidth;
      let left = clamp(r.left, 8, window.innerWidth - pw - 8);
      let top = r.bottom + 6;
      const ph = panel.scrollHeight;
      if (top + ph > room && r.top - 6 - ph > 8) top = r.top - 6 - ph;
      panel.style.left = left + 'px'; panel.style.top = top + 'px';
      panel.style.maxHeight = Math.max(160, (top > r.top ? room - top : r.top - 14)) + 'px';
    },
  };
  function wireLayers() {
    document.addEventListener('click', (e) => {
      const o = e.target.closest('[data-open]');
      if (o) { Layer.open(o.dataset.open, o); return; }
      if (e.target.closest('[data-close]')) Layer.close(true);
    });
    // a choice in a one-question popover closes it (the .seg handler has already run)
    document.querySelectorAll('.pop[data-pick="close"]').forEach((pop) => pop.addEventListener('click', (e) => {
      if (e.target.closest('.seg button:not(:disabled)')) Layer.close(true);
    }));
    // outside: close. The transport and the tour card stay usable while a sheet is open.
    document.addEventListener('pointerdown', (e) => {
      const c = Layer.cur;
      if (!c || c.contains(e.target) || (Layer.opener && Layer.opener.contains(e.target))) return;
      if (e.target.closest('[data-open], #coach')) return;
      if (c.classList.contains('sheet') && e.target.closest('#transport')) return;
      Layer.close(false);
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !Layer.cur) return;
      e.preventDefault(); // the transport's Esc (stop) waits for the next press
      Layer.close(true);
    }, true);
    window.addEventListener('resize', () => Layer.place());
  }
  // The Sound button carries a dot while the speed trainer or test mode is on.
  function toolsFlag() { $('open-sound').classList.toggle('flag', !!(S.trainer.on || T.on)); }

  // The fixed bars' heights, for the layout and for sheets that sit between them.
  function measureBars() {
    const set = () => {
      const root = document.documentElement.style;
      root.setProperty('--bar-h', $('appbar').offsetHeight + 'px');
      root.setProperty('--tp-h', $('transport').offsetHeight + 'px');
    };
    set();
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => {
        const before = lineWidth();
        set();
        if (M.an && lineWidth() !== before) { renderTab(); drawFretboard(); if (P.playing) { V.bar = -1; V.ci = -1; } else showIdle(); }
      });
      ro.observe($('appbar')); ro.observe($('transport'));
    }
  }

  function boot(restored) {
    loadState(restored);
    applyTheme();
    measureBars();
    wireLayers();
    wirePaper();
    fillSongSelect();
    wire();
    wireExercises();
    wireTemplates();
    wireTest();
    wireCourse();
    refresh(true);
    wireViews();
    wireTour();
    if (S.exCurrent) { const cur = S.exercises.find((x) => x.id === S.exCurrent); if (cur) $('ex-name').value = cur.name; }
    renderExercises();
    cloudInit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!P.playing) renderTab(); });
  }

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => JSON.parse(JSON.stringify(S)));
  if (hot && hot.ready) hot.ready(boot);
  else boot(hot && hot.data ? hot.data : {});
})();
