'use strict';
// Logikgåtan – the content and the screens. core.js (stations, stars, sound, result) is Skolappar's engine and
// stays as it is; logic.js makes and checks the puzzles. Every station: explore a model or a worked example first,
// then a round that climbs from level 1 (åk 7–8) to level 2 (åk 9) and Kluring, with hints in three steps.

const { rnd, pick, range, fact, C, sv } = L;
const LV = { 1: ['Nivå 1', 'åk 7–8'], 2: ['Nivå 2', 'åk 9'], 3: ['Kluring', 'gymnasiesmak'] };
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const parseNum = (s) => { const t = String(s).replace(/\s/g, ''); return /^\d+$/.test(t) ? Number(t) : NaN; };
const fresh = (S, pool, key = (x) => x) => { const left = pool.filter((x) => !S.seen.has(key(x))); const c = pick(left.length ? left : pool); S.seen.add(key(c)); return c; };
const svgEl = (vb, body, cls, label) => `<svg class="${cls}" viewBox="${vb}" role="img" aria-label="${label}">${body}</svg>`;

/* ---------- The number pad (no phone keyboard over the task) ---------- */
let KEYS = null;
document.addEventListener('keydown', (e) => { if (KEYS && !e.ctrlKey && !e.metaKey && !e.altKey) KEYS(e); });
function pad(host, { label, onEnter }) {
  const box = el('div', 'answer');
  const keys = ['1', '2', '3', '4', '5', '6', '⌫', '7', '8', '9', '0', 'C'];
  box.innerHTML = `<div class="readout"><span class="lbl">${label}</span><output class="display" aria-live="polite"></output></div><div class="keys"></div>`;
  const out = box.querySelector('output'); let v = ''; let locked = false;
  const show = () => { out.textContent = v ? sv(v) : '?'; out.classList.toggle('empty', !v); };
  const press = (k) => { if (locked) return; if (k === '⌫') v = v.slice(0, -1); else if (k === 'C') v = ''; else if (v.length < 9) v = (v === '0' ? '' : v) + k; show(); };
  for (const k of keys) {
    const b = el('button', k === 'C' || k === '⌫' ? 'k-fn' : '', k); b.type = 'button';
    b.setAttribute('aria-label', { '⌫': 'Sudda', C: 'Rensa' }[k] || k); b.onclick = () => press(k); box.querySelector('.keys').append(b);
  }
  show(); host.append(box);
  KEYS = (e) => {
    if (e.key === 'Enter') { if (!(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); onEnter?.(); } return; }
    if (e.key === 'Backspace') { e.preventDefault(); press('⌫'); return; }
    if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); }
  };
  return { get value() { return v; }, set value(s) { v = s; show(); }, lock() { locked = true; box.classList.add('locked'); } };
}

/* ---------- The round: levels, hints in steps, retries, mastery, scoring ---------- */
const SIDS = ['rutnat', 'sanning', 'satt', 'omojligt', 'spel', 'quiz'];
const AGAIN = {};
const G = game({ id: 'logikgatan', stations: [
  { id: 'rutnat', max: 8, start: () => open('rutnat', RUTNAT) },
  { id: 'sanning', max: 12, start: () => open('sanning', SANNING) },
  { id: 'satt', max: 12, start: () => open('satt', SATT) },
  { id: 'omojligt', max: 12, start: () => open('omojligt', OMOJLIGT) },
  { id: 'spel', max: 10, start: () => open('spel', SPEL) },
  { id: 'quiz', max: 16, start: () => open('quiz', QUIZ) },
] });
const { feedback, finish, store } = G;
const levels = store.get('levels', {}); const mastered = store.get('mastered', {});
function showLevels() { for (const sid of SIDS) { const e = $('lvl-' + sid); if (e) e.textContent = [levels[sid] ? `Nådde: ${LV[levels[sid]][0]}` : '', mastered[sid] ? 'Klar ✓' : ''].filter(Boolean).join(' · '); } }
showLevels();

for (const sid of SIDS) {
  $(sid + '-play').innerHTML = `<div class="ladder" id="${sid}-ladder"></div><div class="task-host" id="${sid}-task"></div>
    <div class="hints" id="${sid}-hints" aria-live="polite"></div><p class="feedback" id="${sid}-fb" aria-live="assertive"></p>
    <div class="row actions"><button class="secondary" id="${sid}-hint" type="button">Ledtråd</button><button class="primary" id="${sid}-check" type="button">Svara</button><button class="primary" id="${sid}-next" type="button" hidden>Nästa</button></div>`;
}

function open(sid, cfg) {
  KEYS = null;
  const intro = $(sid + '-intro'); const play = $(sid + '-play'); $(sid + '-result').innerHTML = '';
  const begin = () => { intro.hidden = true; play.hidden = false; round(sid, cfg); };
  if (AGAIN[sid] || cfg.noIntro) { AGAIN[sid] = false; begin(); return; }
  intro.hidden = false; play.hidden = true; $(sid + '-count').textContent = '';
  cfg.explore?.(); $(sid + '-go').onclick = () => { G.audio(); begin(); };
}

function round(sid, cfg) {
  const S = { level: levels[sid] === 3 ? 2 : 1, i: 0, got: 0, streak: 0, run: 0, best: 0, reached: 0, retries: [], marks: [], seen: new Set() };
  const host = $(sid + '-task'); const fb = $(sid + '-fb'); const hintBtn = $(sid + '-hint'); const checkBtn = $(sid + '-check'); const nextBtn = $(sid + '-next'); const hintsBox = $(sid + '-hints');
  let task; let misses; let hints; let closed;
  const ladder = () => {
    const rung = (l) => `<span class="rung${l === S.level ? ' on' : ''}${l === 3 ? ' k' : ''}" aria-hidden="true">${l === 3 ? 'K' : l}</span>`;
    const dots = Array.from({ length: cfg.n }, (_, k) => (S.marks[k] === 'ok' ? '✓' : S.marks[k] === 'late' ? '↻' : S.marks[k] === 'miss' ? '✗' : k === S.i ? '●' : '○')).join(' ');
    $(sid + '-ladder').innerHTML = `${rung(1)}${rung(2)}${rung(3)}<b>${LV[S.level][0]} · ${LV[S.level][1]}</b>${S.run >= 2 ? `<span class="run">🔥 ${S.run} i rad</span>` : ''}<span class="dots" aria-label="Uppgift ${S.i + 1} av ${cfg.n}">${dots}</span>`;
  };
  const setHintBtn = () => { const k = task.hints.length; hintBtn.textContent = hints < k ? `Ledtråd ${hints + 1}/${k}` : 'Inga fler ledtrådar'; hintBtn.disabled = hints >= k; };
  const api = { submit, check: () => checkBtn.click(), showCheck(on, label) { checkBtn.hidden = !on || closed; if (label) checkBtn.textContent = label; } };
  function show() {
    KEYS = null;
    const due = S.retries.findIndex((r) => r.at <= S.i);
    if (due >= 0) { task = S.retries.splice(due, 1)[0].task.again(); task.isAgain = true; } else task = cfg.make(S.level, S);
    window.__task = task; // read by the automated play-through test
    misses = 0; hints = 0; closed = false;
    host.innerHTML = task.isAgain ? '<p class="tag">Igen – en uppgift du missade tidigare i omgången</p>' : task.utmaning ? '<p class="tag utm">Utmaning – mer än en väg till svaret</p>' : '';
    fb.className = 'feedback'; fb.innerHTML = ''; hintsBox.innerHTML = '';
    checkBtn.hidden = !task.check; checkBtn.textContent = task.checkLabel || 'Svara';
    task.render(host, api);
    nextBtn.hidden = true; hintBtn.hidden = false; setHintBtn(); ladder();
    $(sid + '-count').textContent = `${S.i + 1}/${cfg.n}`;
  }
  function submit(res) {
    if (closed || !res) return;
    if (res.ok === undefined) { fb.className = 'feedback'; fb.innerHTML = res.msg; return; }
    if (res.ok) {
      closed = true; const first = misses === 0; const pts = (first ? 1 : 0) + (hints === 0 ? 1 : 0);
      S.got += pts; S.reached = Math.max(S.reached, task.level); S.marks[S.i] = first ? 'ok' : 'late';
      let up = '';
      if (first) { S.streak++; S.run++; S.best = Math.max(S.best, S.run); if (S.streak >= 2 && S.level < 3) { S.level++; S.streak = 0; up = `<br><b class="up">▲ Nivå upp: ${LV[S.level][0]} (${LV[S.level][1]})</b>`; } } else { S.streak = 0; S.run = 0; }
      const stars = pts ? ` <span class="pts">${'⭐'.repeat(pts)}</span>` : '';
      feedback(fb, true, `<b>✓ Rätt!</b>${stars} ${res.msg || ''} <span class="why"><b>Varför:</b> ${task.why}</span>${up}`);
      task.done?.(true); end();
    } else {
      misses++; sk('hint'); S.streak = 0; S.run = 0;
      if (misses < 2) feedback(fb, false, `<b>✗ Inte riktigt.</b> ${res.msg || ''} Prova igen – eller ta en ledtråd.`);
      else {
        closed = true; S.marks[S.i] = 'miss'; let down = '';
        if (S.level > 1) { S.level--; down = `<br><b>▼ Vi tar ett steg ner: ${LV[S.level][0]}.</b>`; }
        const back = !task.isAgain && task.again && S.i < cfg.n - 1; if (back) S.retries.push({ task, at: Math.min(S.i + 2, cfg.n - 1) });
        feedback(fb, false, `<b>✗ ${res.msg || 'Inte riktigt.'}</b><br><span class="why"><b>Så här:</b> ${task.why}</span>${down}${back ? '<br><i>En liknande uppgift kommer tillbaka senare i omgången.</i>' : ''}`);
        task.done?.(false); end();
      }
    }
    (closed ? nextBtn : fb).scrollIntoView?.({ block: 'nearest' });
  }
  function end() { KEYS = null; checkBtn.hidden = true; hintBtn.hidden = true; nextBtn.hidden = false; nextBtn.textContent = S.i < cfg.n - 1 ? 'Nästa' : 'Se resultatet'; ladder(); }
  checkBtn.onclick = () => { if (!closed && task.check) submit(task.check()); };
  hintBtn.onclick = () => {
    if (closed || hints >= task.hints.length) return; hints++; sk('hint');
    hintsBox.insertAdjacentHTML('beforeend', `<p class="hint"><b>${['Knuff', 'Metod', 'Ett steg på vägen'][hints - 1]}:</b> ${task.hints[hints - 1]}</p>`);
    setHintBtn(); task.onHint?.(hints);
  };
  nextBtn.onclick = () => {
    S.i++; if (S.i < cfg.n) { show(); window.scrollTo(0, 0); return; }
    KEYS = null; $(sid + '-play').hidden = true; $(sid + '-count').textContent = '';
    if (S.reached && S.reached > (levels[sid] || 0)) { levels[sid] = S.reached; store.set('levels', levels); }
    const klar = S.best >= Math.min(4, cfg.n - 1);
    if (klar && !mastered[sid]) { mastered[sid] = true; store.set('mastered', mastered); }
    showLevels(); AGAIN[sid] = true;
    const lv = S.reached ? `Högsta nivå du klarade: <b>${LV[S.reached][0]}</b> (${LV[S.reached][1]}).` : 'Kör igen – ledtrådarna hjälper dig in.';
    const mast = klar ? ` <b>Stationen är klar ✓</b> – ${S.best} rätt i rad på första försöket.` : ` Bästa svit: ${S.best} i rad (${Math.min(4, cfg.n - 1)} i rad gör stationen klar).`;
    finish(sid, S.got, cfg.n * 2, $(sid + '-result'), `stjärnor. ${lv}${mast}<p class="learned"><b>Det här kan du nu:</b> ${cfg.learned}</p>`);
    window.scrollTo(0, 0);
  };
  show();
}

// choice buttons: answers[0] is right; the others are [text, why it is wrong]
function choiceTask(host, answers, submit) {
  const box = el('div', 'choices');
  const all = shuffle(answers.map((a, k) => (k === 0 ? { t: a, ok: true } : { t: a[0], why: a[1] })));
  for (const a of all) {
    const b = el('button', '', a.t); b.type = 'button'; a.b = b;
    b.onclick = () => { if (b.classList.contains('wrong') || box.classList.contains('locked')) return;
      if (a.ok) { b.classList.add('right'); b.innerHTML = '✓ ' + a.t; submit({ ok: true }); } else { b.classList.add('wrong'); b.innerHTML = '✗ ' + a.t; submit({ ok: false, msg: a.why }); } };
    box.append(b);
  }
  host.append(box);
  return { right: answers[0], lock(showRight) { box.classList.add('locked'); const r = all.find((a) => a.ok); if (showRight && !r.b.classList.contains('right')) { r.b.classList.add('right'); r.b.innerHTML = '✓ ' + r.t; } } };
}

/* ====================================================================================================== */
/* ---------- Station 1: logic grids ---------- */
// gridView: one table per category, rows = people. user[c][p][v]: 0 empty, 1 ✗, 2 ✓. A ✓ crosses the rest of its
// row and column lightly (shown, not stored), so the pupil can still change their mind.
function gridView(host, P, { readonly = false } = {}) {
  const K = P.cats.map((c) => L.CATS[c]); const n = P.n; const VALS = P.vals || K.map((k) => k.vals.slice(0, n));
  const user = K.map(() => range(n).map(() => Array(n).fill(0))); const given = new Set(); let locked = readonly;
  const wrap = el('div', 'grids');
  K.forEach((k, c) => {
    const t = el('table', 'grid');
    t.innerHTML = `<caption>${k.title}</caption><thead><tr><th></th>${VALS[c].map((v) => `<th scope="col">${v}</th>`).join('')}</tr></thead><tbody>${P.people.map((nm, p) => `<tr><th scope="row">${nm}</th>${range(n).map((v) => `<td><button type="button" class="cell" data-c="${c}" data-p="${p}" data-v="${v}"></button></td>`).join('')}</tr>`).join('')}</tbody>`;
    wrap.append(t);
  });
  host.append(wrap);
  const checked = (c, p, v) => user[c][p].includes(2) || user[c].some((row) => row[v] === 2);
  const draw = () => {
    wrap.querySelectorAll('.cell').forEach((b) => {
      const c = +b.dataset.c; const p = +b.dataset.p; const v = +b.dataset.v; const u = user[c][p][v];
      const auto = u === 0 && checked(c, p, v);
      b.textContent = u === 2 ? '✓' : u === 1 || auto ? '✗' : '';
      b.className = 'cell' + (u === 2 ? ' yes' : u === 1 ? ' no' : auto ? ' auto' : '') + (given.has(`${c},${p},${v}`) ? ' given' : '');
      b.setAttribute('aria-label', `${P.people[p]} – ${VALS[c][v]}: ${u === 2 ? 'bock' : u === 1 ? 'kryss' : auto ? 'kryss (följer av en bock)' : 'tom'}`);
    });
  };
  wrap.addEventListener('click', (e) => { const b = e.target.closest('.cell'); if (!b || locked) return;
    const c = +b.dataset.c; const p = +b.dataset.p; const v = +b.dataset.v; user[c][p][v] = (user[c][p][v] + 1) % 3; given.delete(`${c},${p},${v}`); draw(); });
  draw();
  return { user, draw, wrap, lock() { locked = true; wrap.classList.add('locked'); },
    put(c, p, v) { for (let w = 0; w < n; w++) if (user[c][p][w] === 2) user[c][p][w] = 0; for (let q = 0; q < n; q++) if (user[c][q][v] === 2) user[c][q][v] = 0; user[c][p][v] = 2; given.add(`${c},${p},${v}`); draw(); },
    set(states) { states.forEach((m, c) => m.forEach((row, p) => row.forEach((s, v) => { user[c][p][v] = s; }))); draw(); } };
}
// the worked example: three friends, three animals, three clues
const EX = { n: 3, cats: ['djur'], vals: [['katt', 'hund', 'orm']], people: ['Alva', 'Elias', 'Nora'],
  clues: ['Alva har inte katt.', 'Elias har inte hund.', 'Nora har varken hund eller orm.'],
  steps: [
    [[], -1, 'Tre ledtrådar, nio rutor. Tryck på Nästa steg.'],
    [[[0, 0, 1]], 0, 'Ledtråd 1: kryss i Alva–katt.'],
    [[[1, 1, 1]], 1, 'Ledtråd 2: kryss i Elias–hund.'],
    [[[2, 1, 1], [2, 2, 1]], 2, 'Ledtråd 3: två kryss i Noras rad.'],
    [[[2, 0, 2]], -1, 'Noras rad har bara katt kvar: ✓. En bock betyder att ingen annan har katt – resten av kolumnen får ljusa kryss.'],
    [[[1, 2, 2]], -1, 'Elias: katt ✗ och hund ✗ – bara orm är kvar: ✓.'],
    [[[0, 1, 2]], -1, 'Alva får det som är kvar: hund. Pröva mot alla ledtrådar – allt stämmer. Och eftersom varje steg var tvunget finns ingen annan lösning.'],
  ] };
let exStep = 0; let exView = null;
function exDraw() {
  const m = [range(3).map(() => [0, 0, 0])];
  for (let s = 1; s <= exStep; s++) for (const [p, v, st] of EX.steps[s][0]) m[0][p][v] = st;
  exView.set(m);
  const [, clue, say] = EX.steps[exStep];
  $('ex-clues').querySelectorAll('li').forEach((li, k) => li.classList.toggle('on', k === clue));
  $('ex-say').textContent = say; $('ex-next').disabled = exStep >= EX.steps.length - 1;
}
const RUTNAT = { n: 4, learned: 'lösa logiska problem i flera steg med en systematisk strategi – kryss, bockar och slutsatser – och förklara varför lösningen är den enda (MA.7-9.6.1).',
  explore() {
    $('ex-clues').innerHTML = EX.clues.map((c) => `<li>${c}</li>`).join('');
    $('ex-grid').innerHTML = ''; exView = gridView($('ex-grid'), EX, { readonly: true }); exStep = 0; exDraw();
    $('ex-next').onclick = () => { if (exStep < EX.steps.length - 1) { exStep++; exDraw(); } };
    $('ex-reset').onclick = () => { exStep = 0; exDraw(); };
  },
  make(level) {
    const P = L.makeGrid(level); const K = P.cats.map((c) => L.CATS[c]); const n = P.n;
    const num = L.cap(['', '', '', 'tre', 'fyra'][n]);
    const story = level === 3 ? `${num} vänner står i kö (plats 1 är först). Var och en ${K[0] === L.CATS.djur ? 'har ett eget djur' : K[0] === L.CATS.farg ? 'har en egen favoritfärg' : 'väljer en egen rätt'} – alla olika.`
      : `${num} vänner. Var och en har ett eget svar i varje rutnät – alla olika.`;
    const t = { level, check: true, again: () => RUTNAT.make(level) };
    let view;
    t.hints = ['Börja med ledtrådarna som säger vad någon <i>inte</i> har – kryssa dem först.',
      level === 3 ? '”Direkt före” och ”först eller sist” begränsar platserna. Pröva var en person kan stå och se vad som följer – leder det till en motsägelse är det fel.' : 'När en rad har bara en tom ruta kvar är den rätt (✓). En bock betyder kryss i resten av raden och kolumnen. ”Den som har katt …” kopplar ihop två rutnät.',
      'Ett steg på vägen – en bock fylls i åt dig.'];
    t.onHint = (k) => { if (k !== 3) return;
      for (let c = 0; c < 2; c++) for (let p = 0; p < n; p++) if (view.user[c][p][P.sol[c][p]] !== 2) {
        view.put(c, p, P.sol[c][p]); const last = $(`${'rutnat'}-hints`).lastElementChild;
        if (last) last.innerHTML = `<b>Ett steg på vägen:</b> ${P.people[p]} ${K[c].has(K[c].vals[P.sol[c][p]])}. Bocken är ifylld.`; return; }
    };
    t.why = `Utan ledtrådar finns ${n}! · ${n}! = ${P.total} möjliga lösningar. Ledtrådarna tar bort möjligheter en efter en: ${P.narrow.map((x) => sv(x)).join(' → ')}. Precis en blir kvar – och varje ledtråd behövs: tar man bort en enda blir det fler än en lösning.`;
    t.render = (h) => {
      h.insertAdjacentHTML('beforeend', `<p class="task">${story}</p><ol class="clues">${P.clues.map((c) => `<li>${c.t}</li>`).join('')}</ol>`);
      view = gridView(h, P); t.view = view;
    };
    t.check = () => {
      const s = [[], []];
      for (let c = 0; c < 2; c++) {
        for (let p = 0; p < n; p++) { const row = view.user[c][p]; const v = row.indexOf(2); if (v < 0 || row.lastIndexOf(2) !== v) return { msg: 'Sätt exakt en bock (✓) i varje rad i båda rutnäten först.' }; s[c][p] = v; }
        if (new Set(s[c]).size !== n) return { msg: `I rutnätet ${K[c].title.toLowerCase()} har två personer samma – varje kolumn ska ha en bock.` };
      }
      const bad = P.clues.findIndex((c) => !c.f(s));
      if (bad < 0) return { ok: true, msg: 'Alla ledtrådar stämmer.' };
      return { ok: false, msg: `Ledtråd ${bad + 1} stämmer inte med ditt rutnät: ”${P.clues[bad].t}”` };
    };
    t.done = (ok) => { if (!ok) view.set(P.sol.map((perm) => range(n).map((p) => range(n).map((v) => (perm[p] === v ? 2 : 0))))); view.lock(); };
    t.P = P; return t;
  } };

/* ---------- Station 2: truth-tellers and liars ---------- */
const ROLE = { true: 'sanningssägare', false: 'lögnare' };
function peopleView(host, Q, { live = false, onChange } = {}) {
  const pick2 = Array(Q.n).fill(null); let locked = false;
  const box = el('div', 'people');
  Q.names.forEach((nm, i) => {
    const s = Q.says[i];
    const card = el('div', 'person');
    card.innerHTML = `<b>${nm}</b>${s ? `<q>${s.q}</q>` : '<span class="silent">säger ingenting</span>'}<div class="row two"><button type="button" class="toggle t" data-i="${i}" data-v="1" aria-pressed="false">Sanningssägare</button><button type="button" class="toggle l" data-i="${i}" data-v="0" aria-pressed="false">Lögnare</button></div><p class="verdict" aria-live="polite"></p>`;
    box.append(card);
  });
  host.append(box);
  const draw = () => {
    box.querySelectorAll('.toggle').forEach((b) => { const i = +b.dataset.i; b.setAttribute('aria-pressed', String(pick2[i] === (b.dataset.v === '1'))); });
    const full = pick2.every((x) => x !== null);
    box.querySelectorAll('.person').forEach((card, i) => {
      const v = card.querySelector('.verdict'); const s = Q.says[i];
      if (!live || !full || !s) { v.textContent = ''; v.className = 'verdict'; return; }
      const val = s.f(pick2); const fits = val === pick2[i];
      v.textContent = `Påståendet är ${val ? 'sant' : 'falskt'} → ${fits ? '✓ stämmer' : `✗ motsägelse: en ${ROLE[pick2[i]]} säger inte något ${val ? 'sant' : 'falskt'}`}`;
      v.className = 'verdict ' + (fits ? 'ok' : 'no');
    });
  };
  box.addEventListener('click', (e) => { const b = e.target.closest('.toggle'); if (!b || locked) return; pick2[+b.dataset.i] = b.dataset.v === '1'; draw(); onChange?.(pick2); });
  draw();
  return { pick: pick2, box, draw, lock() { locked = true; box.classList.add('locked'); }, set(a) { a.forEach((x, i) => { pick2[i] = x; }); draw(); } };
}
const TT = { n: 3, names: ['Saga', 'Omar', 'Liam'], says: [
  { q: 'Omar och jag är av samma sort.', f: (a) => a[1] === a[0] },
  { q: 'Liam är lögnare.', f: (a) => !a[2] },
  { q: 'Saga är sanningssägare.', f: (a) => a[0] },
] };
const SANNING = { n: 6, learned: 'resonera i flera steg: anta något, följ konsekvenserna och förkasta det som leder till en motsägelse – och visa att lösningen är den enda (MA.7-9.6.1).',
  explore() {
    $('tt-people').innerHTML = ''; const tried = new Set();
    const say = $('tt-say'); say.textContent = 'Välj sanningssägare eller lögnare för alla tre.';
    peopleView($('tt-people'), TT, { live: true, onChange(a) {
      if (a.some((x) => x === null)) return; tried.add(a.join());
      const ok = TT.says.every((s, i) => s.f(a) === a[i]);
      say.innerHTML = ok ? `<b>Allt stämmer!</b> Du har prövat ${tried.size} av 2 · 2 · 2 = 8 kombinationer. Ingen annan går – pröva gärna. Lägg märke till Sagas påstående: vad det än är för sort hon är, blir Omar sanningssägare.`
        : `${TT.says.filter((s, i) => s.f(a) !== a[i]).length} motsägelse(r). Prövade kombinationer: ${tried.size} av 8.`;
    } });
  },
  make(level) {
    const Q = L.makeLiars(level); const t = { level, check: true, again: () => SANNING.make(level) }; let view;
    const idea = Q.says.find((s) => s && s.idea);
    const keyIdx = idea ? Q.says.indexOf(idea) : Q.says.findIndex(Boolean);
    t.hints = [idea ? `Titta särskilt på ${Q.names[keyIdx]}s påstående. Pröva båda fallen för ${Q.names[keyIdx]}.` : `Anta att ${Q.names[keyIdx]} är sanningssägare. Vad följer då för de andra?`,
      'Två fall: anta att en person är sanningssägare och följ kedjan. Blir det en motsägelse är det andra fallet rätt. En lögnares påstående är alltid falskt.',
      'Ett steg på vägen – en person är ifylld åt dig.'];
    t.onHint = (k) => { if (k !== 3) return; const i = keyIdx; const a = [...view.pick]; a[i] = Q.sol[i]; view.set(a);
      const last = $('sanning-hints').lastElementChild; if (last) last.innerHTML = `<b>Ett steg på vägen:</b> ${Q.names[i]} är ${ROLE[Q.sol[i]]}.${idea ? ' ' + idea.idea : ''}`; };
    const lines = Q.names.map((nm, i) => { const s = Q.says[i]; if (!s) return `${nm} säger inget – men blir ${ROLE[Q.sol[i]]} av de andras påståenden.`;
      return `${nm} är ${ROLE[Q.sol[i]]}: ”${s.q}” är ${s.f(Q.sol) ? 'sant' : 'falskt'} ✓`; });
    t.why = `${lines.join('<br>')}<br>Alla andra ${Q.total - 1} kombinationer ger minst en motsägelse – därför är lösningen den enda.${idea ? ' ' + idea.idea : ''}`;
    t.render = (h) => {
      h.insertAdjacentHTML('beforeend', `<p class="task">Var och en är <b>sanningssägare</b> (talar alltid sant) eller <b>lögnare</b> (ljuger alltid). Vem är vad?</p>`);
      view = peopleView(h, Q); t.view = view;
    };
    t.check = () => {
      if (view.pick.some((x) => x === null)) return { msg: 'Välj sanningssägare eller lögnare för alla först.' };
      const bad = Q.says.findIndex((s, i) => s && s.f(view.pick) !== view.pick[i]);
      if (bad < 0) return { ok: true };
      const s = Q.says[bad]; const val = s.f(view.pick);
      return { ok: false, msg: `Med dina val stämmer inte ${Q.names[bad]}: hen är ${ROLE[view.pick[bad]]}, men ”${s.q}” blir ${val ? 'sant' : 'falskt'} – och en ${ROLE[view.pick[bad]]} säger aldrig något ${val ? 'sant' : 'falskt'}.` };
    };
    t.done = (ok) => { if (!ok) view.set(Q.sol); view.lock(); };
    t.Q = Q; return t;
  } };

/* ---------- Station 3: how many ways? ---------- */
const LS = { n: 4, k: 2, order: true, rep: false };
function lsDraw(showAll) {
  const items = 'ABCDE'.slice(0, LS.n).split('');
  $('ls-n').textContent = LS.n; $('ls-k').textContent = LS.k;
  $('ls-order').setAttribute('aria-pressed', String(LS.order)); $('ls-rep').setAttribute('aria-pressed', String(LS.rep));
  $('ls-ex').innerHTML = `${LS.n} saker (${items.join(', ')}) på ${LS.k} ${LS.k === 1 ? 'plats' : 'platser'}. ${LS.order ? 'AB och BA räknas som <b>olika</b>.' : 'AB och BA räknas som <b>samma</b>.'} ${LS.rep ? 'AA är tillåtet.' : 'Samma sak får inte väljas två gånger.'}`;
  if (!showAll) { $('ls-list').innerHTML = ''; $('ls-say').textContent = 'Hur många blir det? Gissa först.'; return; }
  const all = L.list(items, LS.k, LS.order, LS.rep); const cnt = all.length; const n = LS.n; const k = LS.k;
  $('ls-list').innerHTML = all.slice(0, 150).map((c) => `<span class="combo">${c.map((x) => `<i class="c${'ABCDE'.indexOf(x)}">${x}</i>`).join('')}</span>`).join('') + (cnt > 150 ? '<span class="combo more">…</span>' : '');
  const f = LS.order ? (LS.rep ? `${Array(k).fill(n).join(' · ')} = ${cnt}` : `${range(k).map((i) => n - i).join(' · ')} = ${cnt}`)
    : (LS.rep ? `${cnt} (räknat i listan)` : `${L.P(n, k)} / ${k}! = ${L.P(n, k)} / ${fact(k)} = ${cnt}`);
  const why = LS.order ? (LS.rep ? 'Varje plats har alla valen: multiplicera.' : 'En sak färre att välja för varje ny plats: multiplicera.')
    : (LS.rep ? 'Utan ordning och med upprepning är formeln svårare – listan räknar åt dig.' : `Med ordning blir det ${L.P(n, k)}, men varje grupp finns där ${fact(k)} gånger (${k}! ordningar): dela.`);
  $('ls-say').innerHTML = `<b>${cnt} sätt.</b> ${f}. ${why}`;
}
const SATT = { n: 6, learned: 'använda multiplikationsprincipen, ordning eller inte, dela bort dubbelräkning och räkna komplementet – kombinatoriska principer (MA.7-9.4.2).',
  explore() {
    const set = (key, d, lo, hi) => () => { LS[key] = Math.max(lo(), Math.min(hi(), LS[key] + d)); if (LS.k > LS.n) LS.k = LS.n; if (LS.rep && LS.k > 3) LS.k = 3; lsDraw(false); };
    $('ls-n-minus').onclick = set('n', -1, () => 2, () => 5); $('ls-n-plus').onclick = set('n', 1, () => 2, () => 5);
    $('ls-k-minus').onclick = set('k', -1, () => 1, () => LS.n); $('ls-k-plus').onclick = set('k', 1, () => 1, () => (LS.rep ? 3 : LS.n));
    $('ls-order').onclick = () => { LS.order = !LS.order; lsDraw(false); };
    $('ls-rep').onclick = () => { LS.rep = !LS.rep; if (LS.rep && LS.k > 3) LS.k = 3; lsDraw(false); };
    $('ls-show').onclick = () => lsDraw(true); lsDraw(false);
  },
  make(level, S) {
    const W = L.makeWays(level, S.seen, S.only); const t = { level, check: true, again: () => SATT.make(level, { seen: new Set(), only: W.key }), utmaning: W.utmaning, hints: W.hints, why: W.why };
    let p; let gridBox;
    const gridSVG = (nums) => { const [a, b] = W.grid; const u = 10; const pad2 = 7; let body = '';
      for (let i = 0; i <= a; i++) body += `<line x1="${pad2 + i * u}" y1="${pad2}" x2="${pad2 + i * u}" y2="${pad2 + b * u}" class="gl"/>`;
      for (let j = 0; j <= b; j++) body += `<line x1="${pad2}" y1="${pad2 + j * u}" x2="${pad2 + a * u}" y2="${pad2 + j * u}" class="gl"/>`;
      body += `<circle cx="${pad2}" cy="${pad2 + b * u}" r="2.2" class="gs"/><text x="${pad2 + a * u}" y="${pad2 + 2.4}" class="gstar" text-anchor="middle">★</text>`;
      if (nums) for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) if ((i === 0 || j === 0 || (i === 1 && j === 1)) && !(i === 0 && j === 0) && !(i === a && j === b)) body += `<text x="${pad2 + i * u + 1.3}" y="${pad2 + (b - j) * u - 1.3}" class="gn">${C(i + j, i)}</text>`;
      return svgEl(`0 0 ${a * u + 2 * pad2} ${b * u + 2 * pad2}`, body, 'paths', `Rutnät ${a} steg brett och ${b} steg högt`); };
    t.render = (h, api) => {
      h.insertAdjacentHTML('beforeend', `<p class="question">${W.text.replace(/^Utmaning – mer än en väg\. /, '')}</p>`);
      if (W.grid) { gridBox = el('div', 'model'); gridBox.innerHTML = gridSVG(false); h.append(gridBox); }
      p = pad(h, { label: 'Antal:', onEnter: api.check });
    };
    t.onHint = (k) => { if (k === 3 && gridBox) gridBox.innerHTML = gridSVG(true); };
    t.check = () => { const v = parseNum(p.value); if (Number.isNaN(v)) return { msg: 'Skriv ett tal med knapparna.' };
      if (v === W.ans) return { ok: true, msg: `${sv(W.ans)} sätt.` };
      return { ok: false, msg: W.wrong[v] || (v > W.ans ? 'För många – räknas något flera gånger?' : 'För få – har du glömt några fall?') }; };
    t.done = (ok) => { p.lock(); if (!ok) p.value = String(W.ans); };
    t.W = W; return t;
  } };

/* ---------- Station 4: invariants and colourings ---------- */
// The domino board: dark cells where x + y is even. Drag from a cell to its neighbour, or tap two cells.
function boardView(host, B, { onChange, readonly = false } = {}) {
  const { w, h } = B; const removed = B.removed; const dom = new Map(); let sel = null; let downCell = null; let locked = readonly;
  const box = el('div', 'board' + (readonly ? '' : ' live')); host.append(box);
  const free = (i) => i >= 0 && i < w * h && !removed.has(i);
  const adj = (a, b) => (Math.abs(a - b) === 1 && Math.floor(a / w) === Math.floor(b / w)) || Math.abs(a - b) === w;
  const stats = () => { let d = 0; let l = 0; for (let i = 0; i < w * h; i++) if (free(i) && !dom.has(i)) ((i % w + Math.floor(i / w)) % 2 === 0 ? d++ : l++); return { d, l, placed: dom.size / 2, full: d + l === 0 }; };
  const draw = () => {
    let body = '';
    for (let i = 0; i < w * h; i++) { const x = i % w; const y = Math.floor(i / w);
      body += removed.has(i) ? `<rect x="${x + 0.08}" y="${y + 0.08}" width=".84" height=".84" rx=".1" class="hole"/>` : `<rect x="${x}" y="${y}" width="1" height="1" class="${(x + y) % 2 === 0 ? 'dk' : 'lt'}"/>`; }
    const seen = new Set();
    for (const [a, b] of dom) { if (seen.has(a)) continue; seen.add(a); seen.add(b);
      const x0 = Math.min(a % w, b % w); const y0 = Math.min(Math.floor(a / w), Math.floor(b / w)); const horiz = Math.floor(a / w) === Math.floor(b / w);
      body += `<rect x="${x0 + 0.1}" y="${y0 + 0.1}" width="${horiz ? 1.8 : 0.8}" height="${horiz ? 0.8 : 1.8}" rx=".22" class="dom c${(x0 * 3 + y0 * 2 + (horiz ? 1 : 0)) % 4}"/>`; }
    if (sel !== null) body += `<rect x="${sel % w + 0.06}" y="${Math.floor(sel / w) + 0.06}" width=".88" height=".88" rx=".12" class="sel"/>`;
    const s = stats();
    box.innerHTML = svgEl(`-0.05 -0.05 ${w + 0.1} ${h + 0.1}`, body, 'dboard', `Bräde ${w} gånger ${h}: ${s.d} mörka och ${s.l} ljusa lediga rutor, ${s.placed} brickor`);
    onChange?.(s);
  };
  const cellAt = (e) => { const svg = box.querySelector('svg'); const r = svg.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / r.width * (w + 0.1) - 0.05); const y = Math.floor((e.clientY - r.top) / r.height * (h + 0.1) - 0.05); return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1; };
  const place = (a, b) => { if (free(a) && free(b) && !dom.has(a) && !dom.has(b) && adj(a, b)) { dom.set(a, b); dom.set(b, a); G.tone(520, 0.06, 0.08); return true; } return false; };
  box.addEventListener('pointerdown', (e) => { if (locked) return; const c = cellAt(e); downCell = c; if (c >= 0 && dom.has(c)) { const o = dom.get(c); dom.delete(c); dom.delete(o); sel = null; downCell = null; draw(); } });
  box.addEventListener('pointerup', (e) => { if (locked || downCell === null || downCell < 0) return; const c = cellAt(e); const a = downCell; downCell = null;
    if (c >= 0 && c !== a && adj(a, c)) { place(a, c); sel = null; draw(); return; }
    if (c === a && free(a)) { if (sel !== null && sel !== a && adj(sel, a)) { place(sel, a); sel = null; } else sel = sel === a ? null : a; draw(); } });
  draw();
  return { dom, stats, draw, box, lock() { locked = true; sel = null; box.classList.remove('live'); draw(); }, unlock() { locked = false; box.classList.add('live'); }, clear() { dom.clear(); sel = null; draw(); }, fill(pairs) { dom.clear(); for (const [a, b] of pairs) { dom.set(a, b); dom.set(b, a); } draw(); }, place: (a, b) => { const r = place(a, b); draw(); return r; } };
}
const BOARDS = { full: [6, 6, []], corners: [6, 6, [0, 35]], side: [6, 6, [0, 5]] };
function dbShow(kind) {
  document.querySelectorAll('[data-board]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.board === kind)));
  const [w, h, rm] = BOARDS[kind]; $('db-host').innerHTML = '';
  const v = boardView($('db-host'), { w, h, removed: new Set(rm) }, { onChange(s) {
    $('db-say').innerHTML = s.full ? '<b>Hela brädet är täckt!</b>' : `Lediga rutor: <b>${s.d} mörka</b> och <b>${s.l} ljusa</b>. Brickor: ${s.placed}.${s.placed >= 3 ? ' Lägg märke till: varje bricka täcker <i>en mörk och en ljus</i> ruta.' : ''}${kind === 'corners' && s.placed >= 6 ? ' Hur många mörka och ljusa fanns från början?' : ''}`; } });
  $('db-clear').onclick = () => v.clear();
}
const cupSVG = (up) => `<svg viewBox="0 0 20 24" aria-hidden="true" class="cup${up ? '' : ' down'}"><path d="M4 4h12l-1.6 16H5.6z"/><path d="M16 8h1.5a2.5 2.5 0 0 1 0 6H15.4" fill="none"/></svg>`;
function invMake(level, S) {
  const kinds = { 1: ['board', 'cups', 'numbers', 'board'], 2: ['board', 'cups', 'numbers', 'knight'], 3: ['cham', 'numbers', 'knight', 'cups', 'board'] }[level];
  const kind = fresh(S, kinds, (x) => level + x);
  return INV[kind](level);
}
const yesNo = (host, yes, onPick) => { const row = el('div', 'row big yn'); row.innerHTML = '<button type="button" class="secondary" data-yn="1">Ja, det går</button><button type="button" class="secondary" data-yn="0">Nej, omöjligt</button>'; host.append(row);
  row.addEventListener('click', (e) => { const b = e.target.closest('[data-yn]'); if (b && !row.classList.contains('locked')) onPick(b.dataset.yn === '1', b); }); return row; };
const INV = {
  board(level) {
    const B = L.makeBoard(level); const t = { level, again: () => INV.board(level) }; let view; let yn; let reasonBox;
    const nd = B.dark; const nl = B.light; const removedTxt = B.removed.size === 1 ? 'en ruta är borta' : `${B.removed.size} rutor är borta`;
    t.hints = ['Varje dominobricka täcker två grannrutor. Vad vet du då om rutorna den täcker – antal och färg?', 'Räkna de lediga rutorna. Räkna sedan de mörka och de ljusa var för sig.', `Här finns ${B.cells} lediga rutor: ${nd} mörka och ${nl} ljusa.`];
    t.why = B.kind === 'odd' ? `Varje bricka täcker 2 rutor, så brickorna täcker alltid ett jämnt antal. ${B.cells} är udda – det går inte.`
      : B.kind === 'colour' ? `Varje bricka täcker en mörk och en ljus ruta, så brickorna täcker lika många av varje. Här är det ${nd} mörka och ${nl} ljusa – det går inte, hur man än lägger.`
        : `Mörka och ljusa är lika många (${nd} och ${nl}), och det går att lägga brickorna – ett sätt syns på brädet. (Lika många av varje räcker inte alltid, men här finns ett sätt.)`;
    t.render = (h, api) => {
      h.insertAdjacentHTML('beforeend', `<p class="question">Ett bräde med ${B.w} · ${B.h} rutor där ${removedTxt}. Går det att täcka alla andra rutor med dominobrickor?</p>`);
      view = boardView(h, B, { readonly: true, onChange(s) { if (t.tiling) api.submit({ msg: s.full ? 'Hela brädet är täckt – tryck Svara.' : `Kvar: ${s.d} mörka och ${s.l} ljusa rutor.` }); } });
      yn = yesNo(h, true, (yes, b) => {
        if (yes && B.kind === 'yes') {
          yn.classList.add('locked'); b.classList.add('chosen');
          if (level === 1) { t.tiling = true; t.check = () => (view.stats().full ? { ok: true, msg: 'Hela brädet är täckt.' } : { msg: 'Täck alla lediga rutor först.' }); view.unlock(); api.showCheck(true, 'Svara'); api.submit({ msg: 'Visa att det går: lägg brickorna. Dra från en ruta till grannen, eller tryck på två rutor.' }); }
          else { view.fill(B.pairs); api.submit({ ok: true, msg: 'Det går – här är ett sätt.' }); }
        } else if (yes) api.submit({ ok: false, msg: 'Det går inte. Pröva i tankarna att lägga några brickor – vad täcker varje bricka?' });
        else if (B.kind === 'yes') api.submit({ ok: false, msg: `Det går faktiskt: mörka och ljusa är lika många (${nd} och ${nl}).` });
        else { yn.classList.add('locked'); b.classList.add('chosen'); reason(h, api); }
      });
    };
    const reason = (h, api) => {
      reasonBox = el('div', 'why-box'); reasonBox.innerHTML = '<p class="lbl-top">Rätt – men varför? Välj förklaringen som är ett bevis.</p>'; h.append(reasonBox);
      const right = B.kind === 'odd' ? `Det finns ${B.cells} lediga rutor – ett udda antal, och varje bricka täcker två.` : `Det finns ${nd} mörka men ${nl} ljusa rutor – och varje bricka täcker en av varje.`;
      const wrongs = [['Hålen gör att hörnen inte går att nå.', 'Hörn går bra att täcka – en bricka kan ligga längs kanten. Det är inte där problemet sitter.'],
        ['Brädet är för litet för så många brickor.', 'Storleken är inte problemet – det handlar om vilka rutor som finns kvar.'],
        B.kind === 'odd' ? ['Det finns fler ljusa än mörka rutor.', 'Räkna efter – men det enklaste beviset här handlar om antalet rutor.'] : [`Antalet lediga rutor (${B.cells}) är udda.`, `${B.cells} är jämnt. Räkna färgerna i stället.`]];
      t.ch = choiceTask(reasonBox, [right, ...wrongs], api.submit);
    };
    t.done = (ok) => { yn?.classList.add('locked'); t.ch?.lock(!ok); if (B.kind === 'yes') view.fill(B.pairs); view.lock(); };
    t.B = B; return t;
  },
  cups(level) {
    const Cu = L.makeCups(level); const askMin = level === 3 && Cu.possible; const t = { level, again: () => INV.cups(level) };
    let state; let selected; let moves = 0; let p; let yn;
    t.hints = [`Pröva några drag. Räkna efter varje drag hur många muggar som står upp och ner.`, `Om j av de ${Cu.k} muggarna du vänder stod upp och ner, ändras antalet upp-och-ner-muggar med ${Cu.k} − 2j. Är det jämnt eller udda?`,
      Cu.k % 2 === 0 ? `${Cu.k} − 2j är alltid jämnt, så antalet upp-och-ner-muggar byter aldrig mellan jämnt och udda. Det börjar på ${Cu.u}.` : `Ett drag kan ändra antalet med ${[...new Set(range(Cu.k + 1).map((j) => Cu.k - 2 * j))].map((x) => (x > 0 ? '+' : '') + x).join(', ').replace(/-/g, '−')}. Från ${Cu.u}: vilka antal kan du nå efter ett drag?`];
    const seq = Cu.path ? Cu.path.join(' → ') : '';
    t.why = Cu.possible ? `Det går: antalet upp-och-ner-muggar kan gå ${seq} – ${Cu.path.length - 1} drag, och färre går inte (appen har prövat alla vägar).` + (Cu.k % 2 ? ` Med ${Cu.k} (udda) per drag byter antalet mellan jämnt och udda varje drag.` : '')
      : `Varje drag ändrar antalet upp-och-ner-muggar med ${Cu.k} − 2j, ett jämnt tal. Antalet börjar udda (${Cu.u}) och förblir udda – det kan aldrig bli 0. Paritet (jämnt/udda) är en <b>invariant</b> här.`;
    t.render = (h, api) => {
      h.insertAdjacentHTML('beforeend', `<p class="question">${Cu.n} muggar står på ett bord, ${Cu.u === Cu.n ? 'alla' : Cu.u} upp och ner. Ett drag: vänd <b>exakt ${Cu.k}</b> muggar (vilka du vill). ${askMin ? 'Hur få drag behövs, minst, för att alla ska stå rätt?' : 'Kan alla stå rätt till slut?'}</p>`);
      const box = el('div', 'cups'); h.append(box);
      const info = el('p', 'say'); const row = el('div', 'row'); row.innerHTML = `<button type="button" class="secondary" data-flip>Vänd de markerade</button><button type="button" class="back" data-reset>Börja om</button>`;
      h.append(info, row);
      const reset = () => { state = range(Cu.n).map((i) => i < Cu.u); selected = new Set(); moves = 0; draw(); };
      const draw = () => {
        box.innerHTML = state.map((down, i) => `<button type="button" class="cupb${selected.has(i) ? ' on' : ''}" data-i="${i}" aria-pressed="${selected.has(i)}" aria-label="Mugg ${i + 1}: ${down ? 'upp och ner' : 'rätt'}">${cupSVG(!down)}</button>`).join('');
        const u = state.filter(Boolean).length;
        info.innerHTML = `Upp och ner: <b>${u}</b> · drag: ${moves} · markerade: ${selected.size} av ${Cu.k}${u === 0 ? ' – <b>alla står rätt!</b>' : ''}`;
        row.querySelector('[data-flip]').disabled = selected.size !== Cu.k;
      };
      box.addEventListener('click', (e) => { const b = e.target.closest('.cupb'); if (!b) return; const i = +b.dataset.i; selected.has(i) ? selected.delete(i) : selected.add(i); draw(); });
      row.querySelector('[data-flip]').onclick = () => { if (selected.size !== Cu.k) return; for (const i of selected) state[i] = !state[i]; selected.clear(); moves++; G.tone(440, 0.06, 0.08); draw(); };
      row.querySelector('[data-reset]').onclick = reset; reset();
      if (askMin) { p = pad(h, { label: 'Minst antal drag:', onEnter: api.check }); api.showCheck(true); }
      else yn = yesNo(h, true, (yes) => { if (yes === Cu.possible) api.submit({ ok: true }); else api.submit({ ok: false, msg: Cu.possible ? 'Det går faktiskt – pröva med muggarna ovanför.' : 'Pröva några drag och räkna upp-och-ner-muggarna efter varje drag. Vad händer med jämnt och udda?' }); });
    };
    if (askMin) t.check = () => { const v = parseNum(p.value); if (Number.isNaN(v)) return { msg: 'Skriv ett tal med knapparna.' }; const m = Cu.path.length - 1;
      return v === m ? { ok: true } : { ok: false, msg: v < m ? `Med ${v} drag går det inte – pröva!` : `Det går med färre än ${v} drag.` }; };
    t.done = (ok) => { yn?.classList.add('locked'); p?.lock(); if (p && !ok) p.value = String(Cu.path.length - 1); };
    t.Cu = Cu; return t;
  },
  numbers(level) {
    const Nm = L.makeNumbers(level); const R = L.RULES[Nm.rule]; const t = { level, again: () => INV.numbers(level) }; let p; let ch;
    const numeric = Nm.rule !== 'diff';
    t.hints = Nm.rule === 'diff' ? ['Pröva på tavlan några gånger. Blir det samma sorts tal varje gång?', 'Vad händer med summan av alla tal på tavlan vid ett drag? a och b försvinner, a − b kommer till.', `Summan minskar med (a + b) − (a − b) = 2b – ett jämnt tal. Summan från början: 1 + 2 + … + ${Nm.n} = ${Nm.sum}.`]
      : Nm.rule === 'sum' ? ['Pröva på tavlan. Vad händer med summan av talen vid ett drag?', 'a och b byts mot a + b – summan av alla tal ändras inte.', `Summan från början: 1 + 2 + … + ${Nm.n}. Para ihop: (1 + ${Nm.n}) + (2 + ${Nm.n - 1}) + …`]
        : ['Pröva på tavlan med små tal. Leta efter något som inte ändras.', 'a · b + a + b + 1 = (a + 1)(b + 1). Titta på talen plus 1.', `Produkten av (tal + 1) ändras aldrig: (1 + 1)(2 + 1) … (${Nm.n} + 1).`];
    t.why = Nm.rule === 'diff' ? `Summan av talen på tavlan ändras med 2b vid varje drag – alltid jämnt. Paritet är invariant: summan börjar på ${Nm.sum} (${Nm.parity ? 'udda' : 'jämnt'}), så det sista talet är ${Nm.parity ? 'udda' : 'jämnt'}.`
      : Nm.rule === 'sum' ? `Summan är invariant – den ändras aldrig. Från början: 1 + 2 + … + ${Nm.n} = ${Nm.n} · ${Nm.n + 1} / 2 = ${Nm.sum}. Det sista talet är summan.`
        : `(a + 1)(b + 1) = ab + a + b + 1, så produkten av alla (tal + 1) ändras aldrig. Från början: ${range(Nm.n).map((i) => i + 2).join(' · ')} = ${sv(Nm.final + 1)}. Det sista talet + 1 = ${sv(Nm.final + 1)}, alltså ${sv(Nm.final)}.`;
    t.render = (h, api) => {
      h.insertAdjacentHTML('beforeend', `<p class="question">På tavlan står talen 1, 2, …, ${Nm.n}. Ett drag: sudda två tal a och b och skriv ${R.say}. Till slut står ett tal kvar. ${numeric ? 'Vilket?' : 'Är det jämnt eller udda?'}</p><p class="say">Pröva: tryck på två tal.</p>`);
      const box = el('div', 'chips'); h.append(box); const rr = el('div', 'row'); rr.innerHTML = '<button type="button" class="back" data-reset>Börja om</button>'; h.append(rr);
      let nums; let sel;
      const draw = () => { box.innerHTML = nums.map((x, i) => `<button type="button" class="chip${sel === i ? ' on' : ''}" data-i="${i}" aria-pressed="${sel === i}">${sv(x)}</button>`).join(''); };
      const reset = () => { nums = range(Nm.n).map((i) => i + 1); sel = null; draw(); };
      box.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; const i = +b.dataset.i;
        if (sel === null) sel = i; else if (sel === i) sel = null; else { const a = nums[sel]; const c = nums[i]; const v = R.f(a, c); nums = nums.filter((_, j) => j !== sel && j !== i); nums.push(v); sel = null; G.tone(500, 0.05, 0.07); } draw(); });
      rr.querySelector('[data-reset]').onclick = reset; reset();
      if (numeric) { p = pad(h, { label: 'Sista talet:', onEnter: api.check }); api.showCheck(true); }
      else t.ch = ch = choiceTask(h, [Nm.parity ? 'Udda' : 'Jämnt', [Nm.parity ? 'Jämnt' : 'Udda', 'Pröva igen på tavlan – och titta på summan av alla tal.'], ['Det beror på hur man drar', 'Pröva olika ordningar på tavlan – blir det någonsin olika?']], api.submit);
    };
    if (numeric) t.check = () => { const v = parseNum(p.value); if (Number.isNaN(v)) return { msg: 'Skriv ett tal med knapparna.' }; return v === Nm.final ? { ok: true } : { ok: false, msg: 'Pröva på tavlan – och leta efter något som aldrig ändras.' }; };
    t.done = (ok) => { ch?.lock(!ok); p?.lock(); if (p && !ok) p.value = String(Nm.final); };
    t.Nm = Nm; return t;
  },
  knight(level) {
    const Kn = L.makeKnight(level); const t = { level, again: () => INV.knight(level) }; let yn;
    const col = (s) => ((s[0] + s[1]) % 2 === 0 ? 'mörk' : 'ljus');
    t.hints = ['Vilken färg har rutan springaren står på – och rutan den hoppar till?', 'En springare hoppar två steg åt ett håll och ett åt ett annat: 3 steg, ett udda antal. Färgen byts vid varje drag.', `${Kn.a} är ${col(Kn.from)} och ${Kn.b} är ${col(Kn.to)}. Efter ett jämnt antal drag står springaren på samma färg som från början.`];
    const path = Kn.path ? Kn.path.map((s) => L.sq(...s)).join(' → ') : '';
    t.why = `Springaren byter färg vid varje drag. ${Kn.a} och ${Kn.b} har ${Kn.same ? 'samma' : 'olika'} färg, så antalet drag måste vara ${Kn.same ? 'jämnt' : 'udda'}. ${Kn.N} är ${Kn.N % 2 ? 'udda' : 'jämnt'}${Kn.possible ? ` och minst ${Kn.d} drag behövs – det går, till exempel: ${path}.` : ' – omöjligt.'}`;
    const boardSVG = () => { let b = ''; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) b += `<rect x="${x}" y="${7 - y}" width="1" height="1" class="${(x + y) % 2 === 0 ? 'dk' : 'lt'}"/>`;
      b += `<text x="${Kn.from[0] + 0.5}" y="${7 - Kn.from[1] + 0.78}" class="kn" text-anchor="middle">♞</text><text x="${Kn.to[0] + 0.5}" y="${7 - Kn.to[1] + 0.74}" class="kt" text-anchor="middle">★</text>`;
      for (let i = 0; i < 8; i++) b += `<text x="${i + 0.5}" y="8.62" class="lab" text-anchor="middle">${'abcdefgh'[i]}</text><text x="-0.32" y="${7 - i + 0.62}" class="lab" text-anchor="middle">${i + 1}</text>`;
      return svgEl('-0.7 -0.05 8.8 8.85', b, 'chess', `Schackbräde: springaren på ${Kn.a}, stjärnan på ${Kn.b}`); };
    t.render = (h, api) => {
      h.insertAdjacentHTML('beforeend', `<p class="question">Springaren ♞ står på ${Kn.a}. Kan den hamna på ★ ${Kn.b} efter <b>exakt ${Kn.N}</b> drag? (Den får gå fram och tillbaka.)</p>`);
      const m = el('div', 'model'); m.innerHTML = boardSVG(); h.append(m);
      yn = yesNo(h, true, (yes) => { if (yes === Kn.possible) api.submit({ ok: true }); else api.submit({ ok: false, msg: Kn.possible ? 'Det går faktiskt – räkna färgerna på rutorna.' : `Det går inte. Vilken färg har ${Kn.a} och ${Kn.b}?` }); });
    };
    t.done = () => yn?.classList.add('locked');
    t.Kn = Kn; return t;
  },
  cham(level) {
    const Ch = L.makeCham(level); const t = { level, again: () => INV.cham(level) }; let yn;
    const name = L.COLOURS; const tgt = name[Ch.target];
    t.hints = ['Pröva några möten. Titta på skillnaden mellan två färgers antal.', 'Vid ett möte minskar två färger med 1 och den tredje ökar med 2. Hur ändras skillnaden mellan två färger? (0 eller 3.)', `För att alla ska bli ${tgt} måste de ${name[Ch.o[0]]} och de ${name[Ch.o[1]]} båda bli 0 – skillnad 0. Nu är skillnaden ${Ch.d}.`];
    const fmtS = (s) => `(${s.join(', ')})`;
    t.why = Ch.possible ? `Skillnaden mellan de ${name[Ch.o[0]]} och de ${name[Ch.o[1]]} är ${Ch.d}, delbar med 3, och det går: ${Ch.path.length <= 9 ? Ch.path.map(fmtS).join(' → ') : `${Ch.path.slice(0, 4).map(fmtS).join(' → ')} → … → ${fmtS(Ch.path[Ch.path.length - 1])}`} (röda, gröna, blå).`
      : `Vid varje möte ändras skillnaden mellan två färgers antal med 0 eller 3 – resten vid division med 3 är <b>invariant</b>. För att alla ska bli ${tgt} måste de ${name[Ch.o[0]]} och de ${name[Ch.o[1]]} båda bli 0 (skillnad 0). Men skillnaden är ${Ch.d}, inte delbar med 3 – det går aldrig.`;
    t.render = (h, api) => {
      h.insertAdjacentHTML('beforeend', `<p class="question">På en ö bor kameleonter: ${Ch.s[0]} röda, ${Ch.s[1]} gröna och ${Ch.s[2]} blå. När två av <i>olika</i> färg möts byter båda till den tredje färgen. Kan alla till slut bli <b>${tgt}</b>?</p>`);
      const box = el('div', 'cham'); h.append(box); let s;
      const btns = el('div', 'row'); btns.innerHTML = [[0, 1], [0, 2], [1, 2]].map(([i, j]) => `<button type="button" class="back" data-m="${i}${j}">${['röd', 'grön', 'blå'][i]} + ${['röd', 'grön', 'blå'][j]} möts</button>`).join('') + '<button type="button" class="back" data-reset>Börja om</button>';
      h.append(btns);
      const draw = () => { box.innerHTML = s.map((v, i) => `<span class="ch c${i}"><b>${v}</b> ${name[i]}</span>`).join('');
        btns.querySelectorAll('[data-m]').forEach((b) => { b.disabled = !s[+b.dataset.m[0]] || !s[+b.dataset.m[1]]; }); };
      btns.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.reset !== undefined) { s = [...Ch.s]; draw(); return; }
        const i = +b.dataset.m[0]; const j = +b.dataset.m[1]; if (!s[i] || !s[j]) return; s[i]--; s[j]--; s[3 - i - j] += 2; G.tone(560, 0.05, 0.07); draw(); });
      s = [...Ch.s]; draw();
      yn = yesNo(h, true, (yes) => { if (yes === Ch.possible) api.submit({ ok: true }); else api.submit({ ok: false, msg: Ch.possible ? 'Det går faktiskt – leta efter en väg med knapparna.' : `Titta på skillnaden mellan de ${name[Ch.o[0]]} och de ${name[Ch.o[1]]} efter varje möte.` }); });
    };
    t.done = () => yn?.classList.add('locked');
    t.Ch = Ch; return t;
  },
};
const OMOJLIGT = { n: 6, learned: 'hitta något som aldrig ändras – en invariant som paritet, summa eller färg – och använda det för att bevisa att något är omöjligt (MA.7-9.6.1, MA.7-9.1.1).',
  explore() { document.querySelectorAll('[data-board]').forEach((b) => { b.onclick = () => dbShow(b.dataset.board); }); dbShow('corners'); },
  make: (level, S) => invMake(level, S) };

/* ---------- Station 5: strategy games ---------- */
const desc = (st) => (st.length === 1 ? `${st[0]} ${st[0] === 1 ? 'sticka' : 'stickor'}` : `${st[0]} och ${st[1]}`);
const mv = (st, m) => (st.length === 1 ? `tar ${m[1]}` : `tar ${m[1]} ur hög ${'AB'[m[0]]}`);
function gameBox(host, st, { pile, onPile, amounts, onTake, busy }) {
  const piles = st.map((x, i) => `<button type="button" class="pile${pile === i ? ' on' : ''}" data-p="${i}" ${st.length === 1 || busy || x === 0 ? 'disabled' : ''} aria-pressed="${pile === i}" aria-label="${st.length > 1 ? `Hög ${'AB'[i]}: ` : ''}${x} stickor"><span class="pn">${st.length > 1 ? `Hög ${'AB'[i]} · ` : ''}${x}</span><span class="sticks">${'<i></i>'.repeat(x)}</span></button>`).join('');
  host.innerHTML = `<div class="piles">${piles}</div><div class="row takes">${pile === null ? '<span class="say">Välj en hög.</span>' : amounts.map((a) => `<button type="button" class="primary" data-a="${a}" ${busy ? 'disabled' : ''}>Ta ${a}</button>`).join('')}</div>`;
  host.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => onPile(+b.dataset.p); });
  host.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => onTake(+b.dataset.a); });
}
function spelMake(level) {
  const Gm = L.makeGame(level); const g = Gm.g; const rule = Gm.rule; const t = { level, again: () => spelMake(level) };
  const two = Gm.start.length === 2; let st; let pile; let busy = false; let closed = false; let log = []; let box; let logBox;
  const lose = L.losing(rule, 21);
  const ruleTxt = rule.kind === 'two' ? 'Två högar. Ta hur många du vill ur <i>en</i> hög. Den som tar den sista stickan vinner.'
    : `En hög. Ta ${rule.kind === 'set' ? '1, 3 eller 4' : `1–${rule.k}`} stickor per drag. Den som tar den sista stickan <b>${rule.misere ? 'förlorar' : 'vinner'}</b>.`;
  const best = () => g.good(st)[0];
  const stepHint = () => { const m = best(); return m ? `Från ${desc(st)}: ${mv(st, m).replace('tar', 'ta')} – då lämnar du ${desc(g.apply(st, m))} åt datorn.` : ''; };
  t.hints = ['Tänk baklänges: vilken ställning vill du att datorn ska stå inför när det är dess tur?',
    rule.kind === 'upto' ? `Lämnar du ${rule.k + 1} stickor kan datorn inte vinna – vad den än tar kan du ta resten. Vilka fler antal fungerar likadant?`
      : rule.kind === 'misere' ? 'Du vill att datorn ska ta den sista. Lämnar du 1 sticka måste den. Vilka fler antal fungerar likadant?'
        : rule.kind === 'set' ? '0 är förlust för den som ska dra. Ett antal är förlust om <i>alla</i> drag (−1, −3, −4) leder till vinst för motståndaren. Gå uppåt: 1 V, 2 F, 3 V …'
          : 'Vad händer om högarna är lika höga när datorn ska dra – vad den än gör, vad gör du då?', ''];
  const updHint = () => { t.hints[2] = stepHint(); };
  t.why = rule.kind === 'upto' ? `Förlustställningarna (för den som ska dra) är 0, ${rule.k + 1}, ${2 * (rule.k + 1)}, ${3 * (rule.k + 1)} … – multiplar av ${rule.k + 1}. Lämna alltid en sådan: tar datorn x tar du ${rule.k + 1} − x.`
    : rule.kind === 'misere' ? `Den som tar sista stickan förlorar, så 1 sticka kvar är förlust för den som ska dra. Förlustställningarna är ${lose.filter((x) => x <= 21).join(', ')} … – ett mer än multiplar av ${rule.k + 1}. Lämna alltid en sådan.`
      : rule.kind === 'set' ? `Räkna baklänges: förlustställningarna är ${lose.join(', ')} … Mönstret upprepas med period 7 – tal som ger resten 0 eller 2 vid division med 7. Lämna alltid en sådan.`
        : 'Lika höga högar är förlust för den som ska dra: vad datorn än tar ur en hög tar du lika mycket ur den andra (spegelstrategi), så du tar den sista. Gör högarna lika.';
  const draw = () => {
    const amounts = pile === null ? [] : (rule.take === 'any' ? range(st[pile]).map((x) => x + 1) : rule.take.filter((a) => a <= st[pile]));
    gameBox(box, st, { pile, amounts, busy: busy || closed, onPile(i) { pile = i; draw(); }, onTake: take });
    logBox.innerHTML = log.slice(-6).map((x) => `<li>${x}</li>`).join(''); logBox.start = Math.max(1, log.length - 5);
  };
  const reset = () => { st = [...Gm.start]; pile = two ? null : 0; log = []; busy = false; updHint(); draw(); };
  const terminal = (s) => s.every((x) => x === 0);
  function take(a) {
    if (busy || closed) return; const m = [pile, a]; if (st[pile] < a) return;
    st = g.apply(st, m); log.push(`Du ${mv(st, m)} → ${desc(st)} kvar.`); G.tone(480, 0.06, 0.08);
    if (g.win(st)) { // the computer can now force a win: a blunder
      const r = best(); const after = r ? g.apply(st, r) : st;
      const msg = terminal(st) ? 'Du tog den sista stickan – och här förlorar den som gör det.' : `Du lämnade ${desc(st)} – en vinstställning för datorn: den ${mv(st, r)} och lämnar ${desc(after)} åt dig.`;
      t.api.submit({ ok: false, msg });
      if (!closed) { log = [`Vi börjar om från ${desc(Gm.start)}.`]; st = [...Gm.start]; pile = two ? null : 0; updHint(); draw(); }
      return;
    }
    if (terminal(st)) { t.api.submit({ ok: true, msg: 'Du tog den sista stickan!' }); return; }
    busy = true; if (two) pile = null; draw();
    setTimeout(() => {
      if (closed) return; const ms = g.moves(st); const c = pick(ms); st = g.apply(st, c); log.push(`Datorn ${mv(st, c)} → ${desc(st)} kvar.`);
      busy = false; if (two) pile = null; else pile = 0;
      if (terminal(st)) { draw(); t.api.submit({ ok: true, msg: 'Datorn fick ta den sista stickan!' }); return; }
      updHint(); draw();
    }, window.__fast ? 30 : 650);
  }
  t.render = (h, api) => { t.api = api;
    h.insertAdjacentHTML('beforeend', `<p class="question">Vinn mot datorn – den spelar perfekt om du ger den chansen. Det är din tur.</p><p class="say rule">${ruleTxt}</p>`);
    box = el('div', 'game'); logBox = el('ol', 'log'); h.append(box, logBox); reset(); };
  t.done = () => { closed = true; busy = false; draw(); };
  t.best = () => best(); t.state = () => st; t.pileSel = (i) => { pile = i; draw(); }; t.busy = () => busy; t.Gm = Gm;
  t.utmaning = rule.kind === 'set';
  return t;
}
// the sandbox: play freely, and work out the losing positions backwards
const FP = { n: 12, first: true, rule: { take: [1, 2, 3], piles: 1, misere: false, kind: 'upto', k: 3 } };
let fpState = null; let fpLine = 0;
function fpDraw() {
  const g = L.game(FP.rule); $('fp-n').textContent = FP.n; $('fp-first').setAttribute('aria-pressed', String(FP.first)); $('fp-first').textContent = FP.first ? 'Jag börjar' : 'Datorn börjar';
  const host = $('fp-game');
  if (!fpState) { host.innerHTML = '<p class="say">Tryck på Ny match.</p>'; } else {
    const over = fpState.st[0] === 0;
    gameBox(host, fpState.st, { pile: 0, amounts: over ? [] : [1, 2, 3].filter((a) => a <= fpState.st[0]), busy: fpState.busy, onPile() {}, onTake(a) {
      if (fpState.busy || fpState.st[0] < a) return; fpState.st = [fpState.st[0] - a]; fpState.log.push(`Du tar ${a} → ${fpState.st[0]} kvar.`);
      if (fpState.st[0] === 0) { fpState.log.push('<b>Du tog den sista – du vann!</b>'); G.right(); fpDraw(); return; }
      fpState.busy = true; fpDraw(); setTimeout(fpComputer, window.__fast ? 30 : 600); } });
    host.insertAdjacentHTML('beforeend', `<ol class="log" start="${Math.max(1, fpState.log.length - 5)}">${fpState.log.slice(-6).map((x) => `<li>${x}</li>`).join('')}</ol>`);
  }
  const W = range(FP.n + 1).map((x) => g.win([x]));
  $('fp-line').innerHTML = range(FP.n + 1).map((x) => `<span class="pos${x < fpLine ? (W[x] ? ' w' : ' l') : ''}" aria-label="${x}: ${x < fpLine ? (W[x] ? 'vinst' : 'förlust') : 'okänt'}"><b>${x}</b><i>${x < fpLine ? (W[x] ? 'V' : 'F') : '?'}</i></span>`).join('');
  $('fp-step').disabled = fpLine > FP.n;
  if (fpLine === 0) $('fp-say').textContent = '';
  else { const x = fpLine - 1; const ms = [1, 2, 3].filter((a) => a <= x); const goodM = ms.filter((a) => !W[x - a]);
    $('fp-say').innerHTML = x === 0 ? '0: <b>F</b> – inga stickor kvar, den andra tog sista.'
      : W[x] ? `${x}: <b>V</b> – ta ${goodM[0]}, så står motståndaren på ${x - goodM[0]} (F).` : `${x}: <b>F</b> – alla drag (till ${ms.map((a) => x - a).join(', ')}) ger motståndaren V.${x >= 8 ? ' Ser du mönstret?' : ''}`; }
}
function fpComputer() {
  if (!fpState) return; const g = L.game(FP.rule); const st = fpState.st; const good = g.good(st); const m = good.length ? good[0] : pick(g.moves(st));
  fpState.st = g.apply(st, m); fpState.log.push(`Datorn tar ${m[1]} → ${fpState.st[0]} kvar.`); fpState.busy = false;
  if (fpState.st[0] === 0) fpState.log.push('<b>Datorn tog den sista.</b> Pröva igen – eller räkna baklänges nedan.');
  fpDraw();
}
const SPEL = { n: 5, learned: 'hitta en vinnande strategi genom att räkna baklänges, se mönstret i förlustställningarna och beskriva det generellt (MA.7-9.6.1, MA.7-9.2.4).',
  explore() {
    fpState = null; fpLine = 0;
    $('fp-minus').onclick = () => { FP.n = Math.max(5, FP.n - 1); fpLine = Math.min(fpLine, FP.n + 1); fpDraw(); };
    $('fp-plus').onclick = () => { FP.n = Math.min(24, FP.n + 1); fpDraw(); };
    $('fp-first').onclick = () => { FP.first = !FP.first; fpDraw(); };
    $('fp-new').onclick = () => { fpState = { st: [FP.n], log: [], busy: false }; if (!FP.first) { fpState.busy = true; fpDraw(); setTimeout(fpComputer, window.__fast ? 30 : 600); } else fpDraw(); };
    $('fp-step').onclick = () => { if (fpLine <= FP.n) fpLine++; fpDraw(); };
    $('fp-reset').onclick = () => { fpLine = 0; fpDraw(); };
    G.cleanups.push(() => { fpState = null; });
    fpDraw();
  },
  make: (level) => spelMake(level) };

/* ---------- The mixed test ---------- */
// [level, question, right answer, [wrong, why]×3, why, hint]
const BANK = [
  [1, 'Du har 4 tröjor och 3 par byxor. Hur många olika kombinationer av en tröja och ett par byxor finns det?', '12', ['7', 'Du lade ihop. Till varje tröja passar alla 3 byxor: multiplicera.'], ['16', '4 · 4 – men det finns bara 3 par byxor.'], ['9', '3 · 3 – men det finns 4 tröjor.'], 'Till var och en av de 4 tröjorna passar 3 byxor: 4 · 3 = 12.', 'Rita ett träddiagram.'],
  [1, 'Kan ett bräde med 5 · 5 rutor täckas helt med dominobrickor?', 'Nej – 25 rutor är ett udda antal', ['Ja, om man börjar i ett hörn', 'Var man börjar spelar ingen roll – varje bricka täcker två rutor.'], ['Ja, på flera sätt', 'Räkna rutorna: 25.'], ['Det beror på hur man lägger', 'Varje bricka täcker 2 rutor. Kan 25 delas upp i tvåor?'], 'Brickorna täcker alltid ett jämnt antal rutor, och 25 är udda.', 'Hur många rutor täcker brickorna tillsammans?'],
  [1, 'På ön ljuger lögnare alltid och sanningssägare talar alltid sant. Vem kan säga ”Jag är lögnare”?', 'Ingen', ['En lögnare', 'Då vore påståendet sant – men en lögnare säger aldrig något sant.'], ['En sanningssägare', 'Då vore påståendet falskt – men en sanningssägare säger aldrig något falskt.'], ['Båda', 'Pröva båda fallen – båda leder till en motsägelse.'], 'En sanningssägare skulle ljuga och en lögnare skulle tala sant – båda är omöjliga.', 'Pröva båda fallen.'],
  [1, 'Fyra vänner ska ställa sig i kö. På hur många sätt kan kön se ut?', '24', ['16', '4 · 4 – men den som står först kan inte stå på plats 2 också.'], ['10', '4 + 3 + 2 + 1 – antalen ska multipliceras.'], ['4', 'Det är bara antalet som kan stå först.'], '4 · 3 · 2 · 1 = 24.', 'Hur många kan stå först? Hur många är kvar för plats 2?'],
  [1, 'Stickspelet: ta 1–3 stickor per drag, den som tar den sista vinner. Det ligger 8 stickor och det är din tur. Vad gäller?', 'Motståndaren kan alltid vinna om hen spelar rätt', ['Ta 3 så vinner du säkert', 'Då blir 5 kvar: motståndaren tar 1 och lämnar 4 åt dig.'], ['Ta 1 så vinner du säkert', 'Då blir 7 kvar: motståndaren tar 3 och lämnar 4 åt dig.'], ['Den som börjar vinner alltid', 'Inte från 8: vad du än tar kan motståndaren lämna 4.'], '8 är en multipel av 4 – en förlustställning för den som ska dra.', 'Vilka ställningar vill du lämna åt motståndaren?'],
  [1, 'Fem personer skakar hand med varandra, alla med alla en gång. Hur många handslag blir det?', '10', ['20', 'Varje handslag räknades två gånger – en gång för var och en.'], ['25', 'Ingen skakar hand med sig själv.'], ['5', 'Var och en skakar hand med 4 andra.'], '5 · 4 / 2 = 10. Eller 4 + 3 + 2 + 1 = 10.', 'Hur många handslag gör en person?'],
  [1, 'En springare på ett schackbräde …', 'byter färg på rutan vid varje drag', ['står alltid på samma färg', 'Den hoppar 2 + 1 = 3 steg – ett udda antal.'], ['byter färg bara när den hoppar framåt', 'Det gäller åt alla håll.'], ['kan aldrig nå hörnen', 'Hörnen går att nå.'], 'Ett hopp är 2 steg åt ett håll och 1 åt ett annat: 3 steg, ett udda antal, så färgen byts.', 'Räkna stegen i ett hopp.'],
  [1, 'Alva, Elias och Nora har var sitt djur: katt, hund och orm. Alva har inte katt. Elias har orm. Vem har katt?', 'Nora', ['Alva', 'Ledtråden säger att Alva inte har katt.'], ['Elias', 'Elias har orm, och var och en har bara ett djur.'], ['Det går inte att veta', 'Elias har orm, Alva har inte katt – vem är kvar?'], 'Elias har orm, så katten är Alvas eller Noras. Alva har inte katt – alltså Nora.', 'Kryssa det du vet.'],
  [1, 'Ett lås har tre hjul med siffrorna 0–9. Hur många koder finns det?', '1 000', ['30', '10 + 10 + 10 – men hjulen ska multipliceras.'], ['720', '10 · 9 · 8 – men samma siffra får förekomma igen.'], ['999', '000 är också en kod.'], '10 · 10 · 10 = 1 000 (000 till 999).', 'Hur många lägen har ett hjul?'],
  [2, 'Hur många fyrsiffriga koder med fyra olika siffror (0–9) finns det?', '5 040', ['10 000', 'Det räknar koder där siffror får upprepas.'], ['210', 'Det räknar bara vilka siffror som används – men ordningen spelar roll.'], ['40', 'Antalen ska multipliceras.'], '10 · 9 · 8 · 7 = 5 040.', 'Hur många val har varje plats?'],
  [2, 'Saga säger: ”Omar och jag är av samma sort.” Omar säger: ”Saga är lögnare.” Vad är de?', 'Saga är lögnare och Omar sanningssägare', ['Båda är sanningssägare', 'Då vore Omars påstående ”Saga är lögnare” falskt.'], ['Båda är lögnare', 'Då vore Sagas påstående ”vi är av samma sort” sant – men lögnare ljuger.'], ['Saga är sanningssägare och Omar lögnare', 'Då vore Sagas påstående falskt (olika sort).'], 'Sagas påstående gör alltid Omar till sanningssägare. Då är det sant att Saga är lögnare – och det stämmer: hon ljög.', 'Pröva båda fallen för Saga.'],
  [2, 'Talen 1, 2, …, 10 står på tavlan. Ett drag: sudda två tal och skriv deras skillnad. Till slut står ett tal kvar. Det är …', 'udda', ['jämnt', 'Summan av talen ändras alltid med ett jämnt tal – och den börjar på 55.'], ['alltid 1', 'Det kan bli 1, men också 3, 5 …'], ['det beror på hur man drar', 'Sista talets paritet beror inte på dragen – summans paritet ändras aldrig.'], '1 + … + 10 = 55 är udda. Ett drag ändrar summan med 2b – jämnt. Sista talet är udda.', 'Vad händer med summan av alla tal?'],
  [2, 'I en serie med 6 lag möter alla lag varandra två gånger, hemma och borta. Hur många matcher blir det?', '30', ['15', 'Det är antalet par av lag – varje par spelar två gånger.'], ['36', 'Ett lag möter inte sig självt.'], ['12', 'Varje lag spelar 10 matcher.'], 'Varje lag har 5 hemmamatcher: 6 · 5 = 30.', 'Hur många hemmamatcher har ett lag?'],
  [2, 'På hur många sätt kan bokstäverna i BANAN ordnas?', '30', ['120', 'Byter två lika bokstäver plats blir ordet detsamma.'], ['60', 'Du tog hänsyn till ett av paren lika bokstäver – men det finns två (A och N).'], ['24', 'Det är 4! – men ordet har 5 bokstäver.'], '5! / (2! · 2!) = 120 / 4 = 30: två A och två N kan byta plats utan att ordet ändras.', 'Om alla bokstäver vore olika: 5!.'],
  [2, 'Ett 8 · 8-schackbräde där två motsatta hörn tagits bort. Kan resten täckas med 31 dominobrickor?', 'Nej – hörnen har samma färg', ['Ja – 62 rutor är jämnt', 'Jämnt räcker inte: varje bricka täcker en mörk och en ljus ruta, och nu är det 30 av den ena och 32 av den andra.'], ['Ja, men bara på ett sätt', 'Färgerna avgör: 30 mot 32.'], ['Nej – brädet är för litet', 'Storleken är inte problemet.'], 'Motsatta hörn har samma färg. Kvar blir 30 av ena färgen och 32 av den andra, men varje bricka täcker en av varje.', 'Vilken färg har hörnen?'],
  [2, 'Stickspelet: ta 1–4 per drag, den som tar den sista vinner. Det ligger 13 stickor och det är din tur. Hur många tar du?', '3', ['4', 'Då blir 9 kvar – motståndaren tar 4 och lämnar 5 åt dig.'], ['1', 'Då blir 12 kvar – motståndaren tar 2 och lämnar 10 åt dig.'], ['2', 'Då blir 11 kvar – motståndaren tar 1 och lämnar 10 åt dig.'], 'Förlustställningar: multiplar av 5. Ta 3 så att 10 blir kvar.', 'Med 1–4 per drag: vilka antal vill du lämna?'],
  [2, 'Hur många diagonaler har en sexhörning?', '9', ['18', 'Varje diagonal räknades från båda ändar.'], ['15', 'Det är alla sträckor mellan två hörn – också de 6 sidorna.'], ['6', 'Från varje hörn går 3 diagonaler.'], 'Från varje hörn går 3 diagonaler: 6 · 3 / 2 = 9.', 'Hur många diagonaler går från ett hörn?'],
  [2, 'Hur många tresiffriga tal finns det (100–999)?', '900', ['999', 'Tal under 100 är inte tresiffriga.'], ['1 000', 'Det räknar också 000–099.'], ['899', '999 − 100 = 899 – men både 100 och 999 ska räknas.'], 'Första siffran 1–9, de andra 0–9: 9 · 10 · 10 = 900.', 'Hur många val har första siffran?'],
  [3, 'Kameleonter: 13 röda, 15 gröna och 17 blå. När två av olika färg möts blir båda den tredje färgen. Kan alla bli samma färg?', 'Nej', ['Ja, alla kan bli blå', 'Röda och gröna skiljer sig med 2 – och skillnaden ändras bara med 0 eller 3.'], ['Ja, alla kan bli röda', 'Gröna och blå skiljer sig med 2 – inte delbart med 3.'], ['Ja, alla kan bli gröna', 'Röda och blå skiljer sig med 4 – inte delbart med 3.'], 'Skillnaden mellan två färgers antal ändras med 0 eller 3. Alla samma färg kräver att två färger blir 0 – skillnad 0. Men skillnaderna är 2, 2 och 4, och ingen är delbar med 3.', 'Hur ändras skillnaden mellan två färger vid ett möte?'],
  [3, 'Du går bara höger eller uppåt i ett rutnät, 4 steg höger och 3 steg upp. Hur många kortaste vägar finns det?', '35', ['12', '4 · 3 är antalet rutor.'], ['128', '2⁷ – men exakt 4 av de 7 stegen ska vara höger.'], ['7', 'Det är antalet steg i en väg.'], 'Välj vilka 4 av de 7 stegen som är höger: 7 · 6 · 5 / (3 · 2 · 1) = 35.', 'Varje väg är 7 steg. Hur många är höger?'],
  [3, 'Stickspelet med drag 1, 3 eller 4 (den som tar den sista vinner). Vilka antal är förlust för den som ska dra, upp till 14?', '0, 2, 7, 9, 14', ['0, 5, 10', 'Det gäller med 1–4 per drag. Här finns inte draget 2.'], ['0, 2, 4, 6, 8, 10, 12, 14', 'Från 4 tar man 4 och vinner – 4 är vinst.'], ['0, 4, 8, 12', 'Från 4 tar man alla fyra – vinst.'], 'Räkna baklänges: 0 F, 1 V, 2 F (bara −1 går, till 1 = V), 3 V, 4 V, 5 V, 6 V, 7 F (till 6, 4, 3 – alla V) …', 'Gå uppåt från 0 och avgör ett tal i taget.'],
  [3, 'Två högar med 7 och 4 stickor. Ta hur många du vill ur en hög; den som tar den sista vinner. Vilket är ditt bästa drag?', 'Ta 3 ur högen med 7', ['Ta alla 4', 'Då tar motståndaren alla 7 och vinner.'], ['Ta 1 ur högen med 4', 'Då blir det 7 och 3 – motståndaren tar 4 och gör högarna lika.'], ['Ta 7', 'Då tar motståndaren de 4 och vinner.'], 'Gör högarna lika (4 och 4). Sedan gör du som motståndaren i den andra högen – du tar den sista.', 'Vad händer om högarna är lika höga när motståndaren ska dra?'],
  [3, 'Ebba säger: ”Exakt en av oss tre är sanningssägare.” Hugo säger: ”Exakt två av oss tre är sanningssägare.” Maja säger: ”Vi är alla tre lögnare.” Vem är vad?', 'Ebba är sanningssägare, Hugo och Maja lögnare', ['Hugo är sanningssägare, de andra lögnare', 'Då skulle exakt två vara sanningssägare – men bara Hugo är det.'], ['Alla är lögnare', 'Då vore Majas påstående sant – men lögnare ljuger.'], ['Ebba och Hugo är sanningssägare', 'De säger olika antal – båda kan inte ha rätt.'], 'Maja kan inte tala sant (då vore hon lögnare). Alltså finns minst en sanningssägare. Ebba och Hugo motsäger varandra, så högst en av dem talar sant. Hugo går inte (då vore det bara en). Ebba stämmer: exakt en, hon själv.', 'Börja med Maja.'],
  [3, 'Sju kompisar ska stå på rad. Alva och Omar vill stå bredvid varandra. Hur många ordningar finns det?', '1 440', ['720', 'Bra med ett block – men Alva och Omar kan stå i två ordningar i blocket.'], ['5 040', 'Det är alla ordningar, också de där de står isär.'], ['3 600', 'Det är antalet där de inte står bredvid varandra.'], 'Se paret som ett block: 6 saker att ordna, 6! = 720. Gånger 2 för ordningen i blocket: 1 440.', 'Tejpa ihop paret.'],
  [3, 'Nio muggar står upp och ner. Ett drag: vänd exakt fyra. Kan alla stå rätt till slut?', 'Nej – antalet upp-och-ner-muggar förblir udda', ['Ja, efter några drag', 'Pröva: antalet upp-och-ner ändras med 4, 2, 0, −2 eller −4 – alltid jämnt.'], ['Ja, efter exakt 9 drag', 'Antalet drag spelar ingen roll – pariteten ändras aldrig.'], ['Det beror på vilka man vänder', 'Hur man än väljer ändras antalet med ett jämnt tal.'], 'Vänder du j upp-och-ner-muggar och 4 − j rätta ändras antalet med 4 − 2j, ett jämnt tal. Från 9 (udda) kan det aldrig bli 0.', 'Är förändringen jämn eller udda?'],
  [3, 'Talen 1, 2, 3, 4 står på tavlan. Ett drag: sudda a och b och skriv a · b + a + b. Vilket tal står kvar till slut?', '119', ['10', 'Det är summan – men regeln är inte a + b.'], ['24', '1 · 2 · 3 · 4 – titta på talen plus 1.'], ['120', 'Nästan: (1 + 1)(2 + 1)(3 + 1)(4 + 1) = 120 är sista talet plus 1.'], 'a · b + a + b + 1 = (a + 1)(b + 1), så produkten av (tal + 1) ändras aldrig: 2 · 3 · 4 · 5 = 120. Sista talet är 120 − 1 = 119.', 'Lägg till 1: a · b + a + b + 1 = ?'],
];
const QUIZ = { n: 8, noIntro: true, learned: 'växla mellan logik, kombinatorik, invarianter och strategi – och välja ett resonemang som håller (MA.7-9.6.1, MA.7-9.4.2).',
  make(level, S) { return QUIZ.ask(level, fresh(S, BANK.filter((x) => x[0] === level), (x) => x[1])); },
  ask(level, q) {
    const t = { level, why: q[6], hints: [q[7]], again: () => QUIZ.ask(level, q) };
    t.render = (h, api) => { h.insertAdjacentHTML('beforeend', `<p class="question">${q[1]}</p>`); t.ch = choiceTask(h, [q[2], q[3], q[4], q[5]], api.submit); };
    t.done = (ok) => t.ch.lock(!ok); t.q = q;
    return t;
  } };
