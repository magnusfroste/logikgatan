'use strict';
// Logikgåtan – the puzzles. Pure functions, no DOM: every puzzle is generated and then checked by code
// (brute force over all possibilities) so that it has exactly one solution. tests/logic.test.cjs runs them.

const L = (() => {
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const mix = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const range = (n) => [...Array(n).keys()];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
  const C = (n, k) => (k < 0 || k > n ? 0 : Math.round(fact(n) / (fact(k) * fact(n - k))));
  const P = (n, k) => (k > n ? 0 : fact(n) / fact(n - k));
  const sv = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); // 5040 -> "5 040"
  const perms = (n) => { const out = []; const a = range(n);
    const rec = (k) => { if (k === n) { out.push([...a]); return; } for (let i = k; i < n; i++) { [a[k], a[i]] = [a[i], a[k]]; rec(k + 1); [a[k], a[i]] = [a[i], a[k]]; } };
    rec(0); return out; };
  const NUM = ['ingen', 'en', 'två', 'tre', 'fyra'];

  /* ---------------- 1. Logic grids ---------------- */
  const NAMES = ['Alva', 'Elias', 'Nora', 'Omar', 'Saga', 'Liam', 'Maja', 'Hugo', 'Ebba', 'Noah', 'Selma', 'Adam'];
  const CATS = {
    djur: { title: 'Djur', vals: ['katt', 'hund', 'kanin', 'orm'], has: (v) => `har ${v}`, not: (v) => `har inte ${v}`, who: (v) => `den som har ${v}`, either: (a, b) => `har antingen ${a} eller ${b}` },
    farg: { title: 'Favoritfärg', vals: ['rött', 'blått', 'grönt', 'gult'], has: (v) => `gillar ${v} bäst`, not: (v) => `gillar inte ${v} bäst`, who: (v) => `den som gillar ${v} bäst`, either: (a, b) => `gillar antingen ${a} eller ${b} bäst` },
    mat: { title: 'Väljer', vals: ['pizza', 'sushi', 'tacos', 'pasta'], has: (v) => `väljer ${v}`, not: (v) => `väljer inte ${v}`, who: (v) => `den som väljer ${v}`, either: (a, b) => `väljer antingen ${a} eller ${b}` },
    plats: { title: 'Plats i kön', vals: ['1', '2', '3', '4'], has: (v) => `står på plats ${v}`, not: (v) => `står inte på plats ${v}`, who: (v) => `den som står på plats ${v}`, either: (a, b) => `står på plats ${a} eller ${b}`, ord: true },
  };
  const ALL_SOLS = { 3: null, 4: null };
  const sols = (n) => { if (!ALL_SOLS[n]) { const p = perms(n); ALL_SOLS[n] = []; for (const a of p) for (const b of p) ALL_SOLS[n].push([a, b]); } return ALL_SOLS[n]; };
  const countSols = (n, clues) => sols(n).filter((s) => clues.every((c) => c.f(s))).length;

  // A grid: n people, two categories; sol[c][person] = value index. Level 1: 3 people; 2: 4 people;
  // 3 (Kluring): 4 people and a queue, with relations ("står direkt före") and either-or pairs.
  function makeGrid(level) {
    for (let tries = 0; tries < 400; tries++) {
      const n = level === 1 ? 3 : 4;
      const cats = level === 3 ? [pick(['djur', 'farg', 'mat']), 'plats'] : mix(['djur', 'farg', 'mat']).slice(0, 2);
      const people = mix(NAMES).slice(0, n);
      const S = [mix(range(n)), mix(range(n))];
      const K = cats.map((c) => CATS[c]); const V = (c, v) => K[c].vals[v];
      const who = (c, v) => K[c].who(V(c, v));
      const cand = [];
      const add = (kind, t, f) => { if (f(S)) cand.push({ kind, t, f }); };
      for (let p = 0; p < n; p++) for (let c = 0; c < 2; c++) {
        if (level < 3) add('direct', `${people[p]} ${K[c].has(V(c, S[c][p]))}.`, (s) => s[c][p] === S[c][p]);
        for (let v = 0; v < n; v++) if (v !== S[c][p]) {
          add('neg', `${people[p]} ${K[c].not(V(c, v))}.`, (s) => s[c][p] !== v);
          if (level > 1) { const [a, b] = mix([S[c][p], v]); add('either', `${people[p]} ${K[c].either(V(c, a), V(c, b))}.`, (s) => s[c][p] === a || s[c][p] === b); }
        }
      }
      for (let c = 0; c < 2; c++) { const d = 1 - c; if (K[c].ord && level < 3) continue;
        for (let v = 0; v < n; v++) { const q = S[c].indexOf(v);
          add('link', `${cap(who(c, v))} ${K[d].has(V(d, S[d][q]))}.`, (s) => s[d][s[c].indexOf(v)] === S[d][q]);
          for (let w = 0; w < n; w++) if (w !== S[d][q]) add('neglink', `${cap(who(c, v))} ${K[d].not(V(d, w))}.`, (s) => s[d][s[c].indexOf(v)] !== w);
        } }
      if (level === 3) {
        // either-or pairs: "Nora och den som har katt: den ena …, den andra …"
        for (let p = 0; p < n; p++) for (let v = 0; v < n; v++) { const q = S[0].indexOf(v); if (q === p) continue;
          const [a, b] = mix([S[1][p], S[1][q]]);
          add('pair', `${people[p]} och ${who(0, v)}: den ena ${K[1].has(V(1, a))}, den andra ${K[1].has(V(1, b))}.`,
            (s) => { const r = s[0].indexOf(v); return r !== p && ((s[1][p] === a && s[1][r] === b) || (s[1][p] === b && s[1][r] === a)); });
        }
        // the queue: entities are people or "den som har katt"
        const ents = [...range(n).map((p) => ({ t: people[p], r: () => p })), ...range(n).map((v) => ({ t: who(0, v), r: (s) => s[0].indexOf(v) }))];
        const pos = (e, s) => s[1][e.r(s)];
        for (const A of ents) {
          add('end', `${cap(A.t)} står först eller sist.`, (s) => pos(A, s) === 0 || pos(A, s) === n - 1);
          add('mid', `${cap(A.t)} står varken först eller sist.`, (s) => pos(A, s) > 0 && pos(A, s) < n - 1);
          for (const B of ents) { if (A === B || A.r(S) === B.r(S)) continue;
            const diff = (s) => A.r(s) !== B.r(s);
            add('next', `${cap(A.t)} står direkt före ${B.t}.`, (s) => diff(s) && pos(A, s) + 1 === pos(B, s));
            add('before', `${cap(A.t)} står någonstans före ${B.t}.`, (s) => diff(s) && pos(A, s) < pos(B, s));
            if (A.t < B.t) {
              add('near', `${cap(A.t)} och ${B.t} står bredvid varandra.`, (s) => diff(s) && Math.abs(pos(A, s) - pos(B, s)) === 1);
              add('far', `${cap(A.t)} och ${B.t} står inte bredvid varandra.`, (s) => diff(s) && Math.abs(pos(A, s) - pos(B, s)) > 1);
            }
          }
        }
      }
      // greedy: take clues that cut the possibilities, rarest kinds of direct clues last; then drop what is not needed
      const order = [...mix(cand.filter((c) => c.kind !== 'direct')), ...mix(cand.filter((c) => c.kind === 'direct'))];
      let alive = sols(n); const clues = [];
      for (const c of order) { const next = alive.filter(c.f); if (next.length < alive.length) { clues.push(c); alive = next; } if (alive.length === 1) break; }
      if (alive.length !== 1) continue;
      for (const c of mix(clues)) { const rest = clues.filter((x) => x !== c); if (countSols(n, rest) === 1) clues.splice(clues.indexOf(c), 1); }
      const direct = clues.filter((c) => c.kind === 'direct').length;
      const rel = clues.filter((c) => ['pair', 'next', 'before', 'near', 'far', 'end', 'mid', 'either'].includes(c.kind)).length;
      const maxClues = level === 1 ? 5 : level === 2 ? 7 : 7;
      if (clues.length > maxClues || direct > (level === 1 ? 1 : 0) || (level === 3 && rel < 3) || (level === 2 && clues.length < 4)) continue;
      // put the clues in a readable order: the ones about one person first, relations after
      const rank = { direct: 0, neg: 1, either: 2, link: 3, neglink: 4, end: 5, mid: 5, pair: 6, near: 7, far: 7, before: 8, next: 9 };
      clues.sort((a, b) => rank[a.kind] - rank[b.kind]);
      // how the clues narrow it down: possibilities left after each one
      let left = sols(n); const narrow = [left.length]; for (const c of clues) { left = left.filter(c.f); narrow.push(left.length); }
      return { level, n, cats, people, sol: S, clues, narrow, total: sols(n).length };
    }
    throw new Error('no grid');
  }

  /* ---------------- 2. Truth-tellers and liars ---------------- */
  // a[j] === true: person j always tells the truth ("sanningssägare"); false: always lies ("lögnare").
  const SAYERS = ['Saga', 'Omar', 'Liam', 'Ebba', 'Hugo', 'Maja', 'Noah', 'Selma'];
  function statements(i, n, names, level) {
    const others = range(n).filter((j) => j !== i); const out = [];
    const nm = (j) => (j === i ? 'jag' : names[j]);
    const add = (kind, q, f, idea) => out.push({ kind, q, f, idea });
    const cnt = (a) => a.filter(Boolean).length;
    const us = n === 2 ? 'oss två' : `oss ${NUM[n]}`;
    for (const j of others) {
      add('isL', `${names[j]} är lögnare.`, (a) => !a[j]);
      add('isT', `${names[j]} är sanningssägare.`, (a) => a[j]);
      add('same', `${names[j]} och jag är av samma sort.`, (a) => a[j] === a[i], `Säger någon ”X och jag är av samma sort” är X alltid sanningssägare: en sanningssägare talar sant (samma sort), en lögnare ljuger (olika sort – och lögnarens motsats är sanningssägare).`);
      add('diff', `${names[j]} och jag är av olika sort.`, (a) => a[j] !== a[i], `Säger någon ”X och jag är av olika sort” är X alltid lögnare – pröva båda fallen för den som säger det.`);
    }
    add('allL', n === 2 ? 'Vi är båda lögnare.' : `Vi är alla ${NUM[n]} lögnare.`, (a) => cnt(a) === 0, 'Ingen sanningssägare kan säga att alla är lögnare – då vore hen själv lögnare. Den som säger det ljuger alltså, och då är minst en sanningssägare.');
    add('oneL', `Minst en av ${us} är lögnare.`, (a) => cnt(a) < n, 'En lögnare kan inte säga ”minst en av oss är lögnare” – det vore ju sant. Den som säger det är sanningssägare.');
    if (level >= 2) {
      for (let k = 1; k < n; k++) add('exactT', `Exakt ${NUM[k]} av ${us} är sanningssägare.`, (a) => cnt(a) === k);
      for (const j of others) for (const k of others) if (j < k) {
        add('or', `${names[j]} eller ${names[k]} är sanningssägare – minst en av dem.`, (a) => a[j] || a[k]);
        add('same2', `${names[j]} och ${names[k]} är av samma sort.`, (a) => a[j] === a[k]);
        add('bothL', `${names[j]} och ${names[k]} är båda lögnare.`, (a) => !a[j] && !a[k]);
      }
    }
    if (level >= 3) {
      for (let k = 1; k < n; k++) add('exactL', `Exakt ${NUM[k]} av ${us} är lögnare.`, (a) => n - cnt(a) === k);
      for (const j of range(n)) for (const k of range(n)) if (j !== k) {
        add('if', `Om ${nm(j)} är sanningssägare, så är ${nm(k)} lögnare.`, (a) => !a[j] || !a[k], 'Ett ”om … så”-påstående är bara falskt när första delen är sann och andra delen falsk.');
      }
    }
    return out;
  }
  function makeLiars(level) {
    for (let tries = 0; tries < 2000; tries++) {
      const n = level === 1 ? 2 : level === 2 ? 3 : pick([3, 4]);
      const names = mix(SAYERS).slice(0, n);
      const silent = level === 3 && n === 4 ? rnd(0, n - 1) : -1;
      const says = range(n).map((i) => (i === silent ? null : pick(statements(i, n, names, level))));
      if (level === 3 && !says.some((s) => s && ['if', 'exactL', 'exactT', 'or'].includes(s.kind))) continue;
      const kinds = new Set(says.filter(Boolean).map((s) => s.kind)); if (kinds.size < Math.min(2, n - (silent >= 0 ? 1 : 0))) continue;
      const fits = (a) => says.every((s, i) => !s || a[i] === s.f(a));
      const all = range(1 << n).map((m) => range(n).map((j) => Boolean(m & (1 << j))));
      const ok = all.filter(fits);
      if (ok.length !== 1) continue;
      // not too easy at level 2+: at least two people's statements must matter
      return { level, n, names, says, silent, sol: ok[0], fits, total: all.length };
    }
    throw new Error('no liars');
  }

  /* ---------------- 3. How many ways? ---------------- */
  // Each generator: text, answer, wrong answers that come from a typical mistake (value -> what went wrong),
  // hints, why. brute() counts by listing every case (used by the tests to check the formula).
  const list = (items, k, ordered, rep) => { const out = []; const rec = (cur, start) => {
    if (cur.length === k) { out.push([...cur]); return; }
    for (let i = ordered ? 0 : start; i < items.length; i++) { if (!rep && cur.includes(items[i])) continue; cur.push(items[i]); rec(cur, rep ? i : i + 1); cur.pop(); } };
    rec([], 0); return out; };
  const distinctPerms = (word) => { const seen = new Set(); const rec = (cur, rest) => { if (!rest.length) { seen.add(cur); return; } for (let i = 0; i < rest.length; i++) rec(cur + rest[i], rest.slice(0, i) + rest.slice(i + 1)); }; rec('', word); return seen.size; };
  const WAYS = {
    outfit: { lvl: 1, make() { const a = rnd(3, 6); const b = rnd(2, 5); const c = rnd(2, 4); const ans = a * b * c;
      return { text: `Du har ${a} tröjor, ${b} par byxor och ${c} par skor. Hur många olika klädval (en tröja, ett par byxor, ett par skor) kan du göra?`, ans,
        wrong: { [a + b + c]: 'Du lade ihop. Men till <i>varje</i> tröja passar <i>alla</i> byxor – det ska multipliceras.', [a * b]: 'Du glömde skorna – varje kombination av tröja och byxor kan tas med vilka skor som helst.' },
        hints: ['Börja med bara tröjor och byxor. Hur många par blir det?', 'Multiplikationsprincipen: väljer du i flera steg multipliceras antalen.', `Tröja och byxor: ${a} · ${b} = ${a * b}. Varje sådant par kan tas med ${c} olika skor.`],
        why: `Ett träddiagram: ${a} grenar för tröjan, ${b} från var och en för byxorna och ${c} för skorna: ${a} · ${b} · ${c} = ${ans}.`,
        brute: () => a * b * c }; } },
    queue: { lvl: 1, make() { const n = rnd(4, 6); const ans = fact(n);
      return { text: `${n} kompisar ska ställa sig i kö till bussen. På hur många olika sätt kan kön se ut?`, ans,
        wrong: { [n * n]: `${n} · ${n} – men den som står först kan inte stå på plats 2 också.`, [n * (n + 1) / 2]: 'Du lade ihop. Antalet val för varje plats ska multipliceras.', [n ** n]: 'Det räknar som om samma person kunde stå på flera platser.' },
        hints: ['Hur många kan stå först? Hur många är kvar till plats 2?', `Plats 1: ${n} val, plats 2: ${n - 1} val … Multiplicera.`, `${range(n).map((i) => n - i).join(' · ')} = ?`],
        why: `${n} val för plats 1, ${n - 1} för plats 2 och så vidare: ${range(n).map((i) => n - i).join(' · ')} = ${n}! = ${ans}. (${n}! läses ”${n} fakultet”.)`,
        brute: () => list(range(n), n, true, false).length }; } },
    podium: { lvl: 1, make() { const n = rnd(5, 9); const ans = n * (n - 1) * (n - 2);
      return { text: `${n} löpare springer final. Guld, silver och brons delas ut. På hur många sätt kan prispallen se ut?`, ans,
        wrong: { [n ** 3]: 'Samma löpare kan inte ta två medaljer – det blir färre val för silver och brons.', [C(n, 3)]: 'Här spelar ordningen roll: guld till Alva och silver till Omar är inte samma prispall som tvärtom.', [3 * n]: 'Antalen för de tre medaljerna ska multipliceras, inte läggas ihop.' },
        hints: ['Hur många kan ta guld? Hur många är kvar för silver?', 'Multiplicera antalet val för guld, silver och brons.', `Guld: ${n}, silver: ${n - 1}, brons: ${n - 2}.`],
        why: `${n} kan ta guld, sedan ${n - 1} kvar för silver och ${n - 2} för brons: ${n} · ${n - 1} · ${n - 2} = ${ans}.`,
        brute: () => list(range(n), 3, true, false).length }; } },
    lock: { lvl: 1, make() { const w = rnd(3, 4); const s = pick([4, 5, 6, 10]); const ans = s ** w;
      return { text: `Ett cykellås har ${w} hjul med ${s === 10 ? 'siffrorna 0–9' : `${s} symboler var`}. Hur många olika koder finns det? (Samma ${s === 10 ? 'siffra' : 'symbol'} får förekomma flera gånger.)`, ans,
        wrong: { [s * w]: `${s} · ${w} – men hjulen väljs oberoende: ${s} val på första, ${s} på andra … ska multipliceras.`, [P(s, w)]: 'Det räknar som om samma symbol inte fick upprepas – men det får den.', [s + w]: 'Antalen ska multipliceras.' },
        hints: ['Hur många lägen har ett hjul? Och två hjul tillsammans?', `Två hjul: ${s} · ${s}. Tre hjul: ${s} · ${s} · ${s}.`, `${w} hjul: ${s}${w === 3 ? '³' : '⁴'}.`],
        why: `Varje hjul har ${s} lägen, oberoende av de andra: ${Array(w).fill(s).join(' · ')} = ${s}${w === 3 ? '³' : '⁴'} = ${sv(ans)}.`,
        brute: () => list(range(s), w, true, true).length }; } },
    hands: { lvl: 2, make() { const n = rnd(5, 12); const ans = C(n, 2);
      return { text: `${n} personer träffas och alla skakar hand med alla andra exakt en gång. Hur många handslag blir det?`, ans,
        wrong: { [n * (n - 1)]: `Varje handslag räknades två gånger – en gång för var och en av de två. Dela med 2.`, [n * n]: `Ingen skakar hand med sig själv, och varje handslag ska räknas en gång.`, [n * (n - 1) * 2]: 'Det blev för många – varje handslag är en gång.' },
        hints: ['Hur många handslag gör en person?', `Var och en skakar hand med ${n - 1}. Men då räknas varje handslag från båda hållen.`, `${n} · ${n - 1} räknar varje handslag två gånger.`],
        why: `Två vägar: (1) ${n} personer gör ${n - 1} handslag var, men varje handslag räknas av två personer: ${n} · ${n - 1} / 2 = ${ans}. (2) Den första skakar hand med ${n - 1} nya, nästa med ${n - 2} nya …: ${n - 1} + ${n - 2} + … + 1 = ${ans}.`,
        brute: () => list(range(n), 2, false, false).length }; } },
    group: { lvl: 2, make() { const n = rnd(5, 9); const k = pick([2, 3]); const ans = C(n, k);
      return { text: `Av ${n} elever i en grupp ska ${k} väljas att representera klassen. Alla ${k} har samma uppdrag. På hur många sätt kan de väljas?`, ans,
        wrong: { [P(n, k)]: `Det räknar ordningen – men här har ingen en egen roll. Varje grupp räknades ${fact(k)} gånger: dela med ${k === 2 ? '2' : '3 · 2 · 1 = 6'}.`, [n * k]: 'Antal elever gånger antal platser räknar inget särskilt här.', [n ** k]: 'Samma elev kan inte väljas två gånger, och ordningen spelar ingen roll.' },
        hints: ['Börja som om ordningen spelade roll. Hur många blir det?', `Med ordning: ${range(k).map((i) => n - i).join(' · ')}. Men hur många gånger finns samma grupp med i den listan?`, `Varje grupp med ${k} personer kan ordnas på ${k}! = ${fact(k)} sätt.`],
        why: `Med ordning finns ${range(k).map((i) => n - i).join(' · ')} = ${P(n, k)} sätt. Varje grupp finns där ${fact(k)} gånger (${k} personer kan ordnas på ${k}! sätt): ${P(n, k)} / ${fact(k)} = ${ans}.`,
        brute: () => list(range(n), k, false, false).length }; } },
    pin: { lvl: 2, make() { const L2 = pick([3, 4]); const ans = P(10, L2);
      return { text: `En kod har ${L2} siffror (0–9) och alla siffrorna ska vara olika. Hur många sådana koder finns det?`, ans,
        wrong: { [10 ** L2]: 'Det räknar koder där samma siffra får upprepas. Här ska de vara olika.', [C(10, L2)]: 'Det räknar bara vilka siffror som används – men ordningen spelar roll i en kod.', [10 * L2]: 'Antalet val för varje plats ska multipliceras.' },
        hints: ['Hur många val har första siffran? Och den andra, om den ska vara en annan?', 'Antalet val minskar med 1 för varje plats.', `${range(L2).map((i) => 10 - i).join(' · ')}.`],
        why: `10 val för första siffran, 9 för andra, 8 för tredje${L2 === 4 ? ' och 7 för fjärde' : ''}: ${range(L2).map((i) => 10 - i).join(' · ')} = ${sv(ans)}.`,
        brute: () => list(range(10), L2, true, false).length }; } },
    digits0: { lvl: 2, make() { const m = rnd(4, 7); const ans = (m - 1) * (m - 1) * (m - 2);
      return { text: `Hur många tresiffriga tal kan du bilda av siffrorna 0–${m - 1}, om ingen siffra får användas två gånger?`, ans,
        wrong: { [m * (m - 1) * (m - 2)]: `Ett tresiffrigt tal kan inte börja med 0 – ”0${m - 1}2” är ett tvåsiffrigt tal.`, [m ** 3]: 'Siffrorna får inte upprepas, och första siffran kan inte vara 0.', [(m - 1) * m * m]: 'Siffrorna får inte upprepas.' },
        hints: ['Vilken siffra får inte stå först?', `Första siffran: ${m - 1} val (inte 0). Hur många val är kvar för den andra – nu får 0 vara med?`, `Första: ${m - 1}, andra: ${m - 1}, tredje: ${m - 2}.`],
        why: `Första siffran kan inte vara 0: ${m - 1} val. Andra siffran: alla ${m} siffror utom den första, ${m - 1} val. Tredje: ${m - 2}. ${m - 1} · ${m - 1} · ${m - 2} = ${ans}.`,
        brute: () => list(range(m), 3, true, false).filter((d) => d[0] !== 0).length }; } },
    league: { lvl: 2, make() { const n = rnd(5, 10); const twice = Math.random() < 0.5; const ans = twice ? n * (n - 1) : C(n, 2);
      return { text: `I en serie med ${n} lag möter alla lag varandra ${twice ? 'två gånger – en gång hemma och en gång borta' : 'exakt en gång'}. Hur många matcher spelas?`, ans,
        wrong: twice ? { [C(n, 2)]: 'Det är antalet par av lag. Varje par spelar två matcher.', [n * n]: 'Ett lag möter inte sig självt.', [2 * n]: 'Varje lag spelar mot alla andra – fler matcher än så.' }
          : { [n * (n - 1)]: 'Varje match räknades två gånger: en gång för hemmalaget och en gång för bortalaget. Dela med 2.', [n * n]: 'Ett lag möter inte sig självt, och varje match ska räknas en gång.', [n]: 'Varje lag spelar mot alla andra – fler matcher än så.' },
        hints: ['Hur många matcher spelar ett lag?', `Varje lag möter ${n - 1} andra. Räknar du ${n} · ${n - 1} – hur många gånger räknas samma match?`, twice ? `${n} · ${n - 1}: varje lag har ${n - 1} hemmamatcher.` : `${n} · ${n - 1} räknar varje match två gånger.`],
        why: twice ? `Varje lag spelar en hemmamatch mot vart och ett av de ${n - 1} andra: ${n} · ${n - 1} = ${ans}.` : `${n} lag möter ${n - 1} var, men varje match har två lag: ${n} · ${n - 1} / 2 = ${ans}.`,
        brute: () => list(range(n), 2, twice, false).length }; } },
    diag: { lvl: 2, make() { const n = rnd(5, 10); const ans = n * (n - 3) / 2;
      return { text: `Hur många diagonaler har en ${n}-hörning? (En diagonal går mellan två hörn som inte är grannar.)`, ans,
        wrong: { [n * (n - 3)]: 'Varje diagonal räknades från båda sina ändar. Dela med 2.', [C(n, 2)]: `Det räknar alla sträckor mellan två hörn – också de ${n} sidorna.`, [n * (n - 1) / 2 - n + 1]: 'Nästan – kontrollera hur många sidor figuren har.' },
        hints: ['Hur många diagonaler går från ett hörn?', `Från ett hörn: alla hörn utom sig självt och sina två grannar, ${n - 3} st.`, `${n} · ${n - 3} räknar varje diagonal två gånger.`],
        why: `Två vägar: (1) Från varje hörn går ${n - 3} diagonaler, och varje diagonal har två ändar: ${n} · ${n - 3} / 2 = ${ans}. (2) Alla sträckor mellan två hörn är ${C(n, 2)}; ta bort de ${n} sidorna: ${ans}.`,
        brute: () => list(range(n), 2, false, false).filter(([a, b]) => b - a !== 1 && !(a === 0 && b === n - 1)).length }; } },
    adjacent: { lvl: 3, make() { const n = rnd(4, 6); const ans = 2 * fact(n - 1);
      return { text: `${n} kompisar ska stå på rad på ett foto. Alva och Omar vill stå bredvid varandra. Hur många ordningar finns det?`, ans,
        wrong: { [fact(n - 1)]: 'Bra idé att se paret som ett block – men Alva och Omar kan stå i två ordningar i blocket.', [fact(n)]: 'Det är alla ordningar – också de där Alva och Omar står isär.', [fact(n) - 2 * fact(n - 1)]: 'Det är antalet där de <i>inte</i> står bredvid varandra.' },
        hints: ['Tejpa ihop Alva och Omar – de blir ett block.', `Blocket och de ${n - 2} andra: ${n - 1} saker att ordna.`, `${n - 1} saker kan ordnas på ${n - 1}! = ${fact(n - 1)} sätt. Och i blocket?`],
        why: `Se Alva och Omar som ett block. Då finns ${n - 1} saker att ordna: ${n - 1}! = ${fact(n - 1)}. Inne i blocket kan de stå på 2 sätt: 2 · ${fact(n - 1)} = ${ans}.`,
        brute: () => list(range(n), n, true, false).filter((o) => Math.abs(o.indexOf(0) - o.indexOf(1)) === 1).length }; } },
    apart: { lvl: 3, make() { const n = rnd(4, 6); const ans = fact(n) - 2 * fact(n - 1);
      return { text: `${n} kompisar ska stå på rad på ett foto. Saga och Liam vill <b>inte</b> stå bredvid varandra. Hur många ordningar finns det?`, ans,
        wrong: { [2 * fact(n - 1)]: 'Det är antalet där de står bredvid varandra – du ville ha resten.', [fact(n)]: 'Det är alla ordningar, också de där de står bredvid varandra.', [fact(n) - fact(n - 1)]: 'Du drog bort för lite: paret bredvid varandra kan stå i två ordningar.' },
        hints: ['Det är lättare att räkna motsatsen.', `Alla ordningar: ${n}! = ${fact(n)}. Hur många av dem har Saga och Liam bredvid varandra?`, `Bredvid varandra: 2 · ${n - 1}! = ${2 * fact(n - 1)}.`],
        why: `Räkna komplementet: alla ${fact(n)} ordningar minus de ${2 * fact(n - 1)} där de står bredvid varandra (blocket: 2 · ${n - 1}!) = ${ans}.`,
        brute: () => list(range(n), n, true, false).filter((o) => Math.abs(o.indexOf(0) - o.indexOf(1)) > 1).length }; } },
    anagram: { lvl: 3, make() { const w = pick(['ANNA', 'KAKA', 'BANAN', 'MAMMA', 'TOMTE', 'KANAL', 'PAPPA', 'LOTTA']); const ans = distinctPerms(w);
      const counts = {}; for (const ch of w) counts[ch] = (counts[ch] || 0) + 1; const reps = Object.entries(counts).filter(([, c]) => c > 1);
      const den = reps.map(([, c]) => `${c}!`).join(' · ');
      return { text: `Hur många olika ”ord” (meningsfulla eller inte) kan du skriva med alla bokstäverna i <b>${w}</b>?`, ans,
        wrong: { [fact(w.length)]: 'Byter två lika bokstäver plats blir ordet detsamma – de ordningarna är räknade flera gånger.', ...(reps.length > 1 ? { [fact(w.length) / fact(reps[0][1])]: 'Du tog hänsyn till en av de upprepade bokstäverna – men inte alla.' } : {}) },
        hints: [`Om alla ${w.length} bokstäver vore olika: ${w.length}!. Men vissa är lika.`, `Byter du plats på lika bokstäver ändras inget. Hur många gånger räknas varje ord i ${w.length}!?`, `Dela ${w.length}! med ${den}.`],
        why: `Med olika bokstäver vore det ${w.length}! = ${fact(w.length)}. ${reps.map(([ch, c]) => `${c} ${ch}`).join(' och ')} kan byta plats sinsemellan utan att ordet ändras: ${fact(w.length)} / (${den}) = ${ans}.`,
        brute: () => distinctPerms(w) }; } },
    paths: { lvl: 3, utmaning: true, make() { const a = rnd(2, 5); const b = rnd(2, 4); const ans = C(a + b, a);
      return { text: `Utmaning – mer än en väg. Från ● nere till vänster till ★ uppe till höger går du bara <b>höger</b> eller <b>uppåt</b> längs linjerna. Hur många olika vägar finns det?`, ans, grid: [a, b],
        wrong: { [a * b]: 'Det är antalet rutor, inte antalet vägar.', [2 ** (a + b)]: `Varje väg har ${a + b} steg, men exakt ${a} av dem ska vara höger – inte vilka som helst.`, [a + b]: 'Det är antalet steg i en väg.' },
        hints: ['Hur många vägar leder till en korsning längst ner, eller längst till vänster?', 'Till varje korsning kommer man från vänster eller nerifrån: antalet vägar dit är summan av de två.', `Siffrorna är ifyllda vid några korsningar. Fortsätt summera – eller välj vilka ${a} av de ${a + b} stegen som är höger.`],
        why: `Två vägar till svaret: (1) Skriv antalet vägar vid varje korsning – varje tal är summan av talet till vänster och talet under (som i Pascals triangel). (2) Varje väg är ${a + b} steg, varav ${a} höger: välj vilka ${a} av de ${a + b} stegen som är höger, C(${a + b}, ${a}) = ${ans}.`,
        brute: () => list([0, 1], a + b, true, true).filter((s) => s.filter((x) => x === 0).length === a).length }; } },
    atleast: { lvl: 3, make() { const Lw = pick([2, 3]); const s = pick([4, 5, 6]); const ans = s ** Lw - (s - 1) ** Lw; const letters = 'ABCDEF'.slice(0, s);
      return { text: `Koder med ${Lw} bokstäver av ${letters.split('').join(', ')} (samma får upprepas). Hur många av koderna innehåller <b>minst ett</b> A?`, ans,
        wrong: { [Lw * s ** (Lw - 1)]: 'Koder med två A räknades flera gånger. Räkna motsatsen i stället.', [s ** Lw]: 'Det är alla koder – också de utan A.', [(s - 1) ** Lw]: 'Det är koderna utan något A.' },
        hints: ['”Minst ett” är krångligt. Vad är motsatsen?', `Motsatsen är ”inget A”. Hur många koder har inget A?`, `Alla koder: ${s}${Lw === 2 ? '²' : '³'}. Utan A: ${s - 1}${Lw === 2 ? '²' : '³'}.`],
        why: `Komplementet: alla koder ${s}${Lw === 2 ? '²' : '³'} = ${s ** Lw} minus koderna utan A ${s - 1}${Lw === 2 ? '²' : '³'} = ${(s - 1) ** Lw}: ${ans}.`,
        brute: () => list(letters.split(''), Lw, true, true).filter((c) => c.includes('A')).length }; } },
    round: { lvl: 3, make() { const n = rnd(4, 7); const ans = fact(n - 1);
      return { text: `${n} vänner sätter sig runt ett runt bord. Två placeringar räknas som samma om alla har samma granne till vänster och till höger (bordet har bara vridits). Hur många olika placeringar finns det?`, ans,
        wrong: { [fact(n)]: `Vrider du bordet ett steg i taget ger ${n} av dessa samma placering. Dela med ${n}.`, [fact(n - 1) / 2]: 'Här räknas spegelvända placeringar som olika – vänster och höger är inte samma.', [n]: 'Fler placeringar än så.' },
        hints: ['Hur många placeringar om stolarna var numrerade?', `${n}! – men varje placering kan vridas till ${n} lägen som räknas som samma.`, `Eller: låt en person sitta still. Ordna de andra ${n - 1}.`],
        why: `Låt en person sitta still – då är vridningarna borta. De andra ${n - 1} kan sitta på ${n - 1}! = ${ans} sätt. (Samma som ${n}! / ${n}.)`,
        brute: () => { const seen = new Set(); for (const o of list(range(n), n, true, false)) { const k = o.indexOf(0); seen.add([...o.slice(k), ...o.slice(0, k)].join()); } return seen.size; } }; } },
  };
  const WAY_KEYS = Object.keys(WAYS);
  function makeWays(level, avoid, only) {
    const keys = WAY_KEYS.filter((k) => WAYS[k].lvl === level); const left = keys.filter((k) => !avoid?.has(k));
    const key = only || pick(left.length ? left : keys); avoid?.add(key);
    const t = WAYS[key].make(); t.key = key; t.level = level; t.utmaning = Boolean(WAYS[key].utmaning);
    for (const k of Object.keys(t.wrong)) if (Number(k) === t.ans || Number(k) < 0) delete t.wrong[k];
    return t;
  }

  /* ---------------- 4. Invariants and colourings ---------------- */
  // Domino boards: cells (x, y), dark when x + y is even. A board can be tiled iff a perfect matching exists.
  function tiling(w, h, removed) {
    const free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !removed.has(y * w + x);
    const dark = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (free(x, y) && (x + y) % 2 === 0) dark.push(y * w + x);
    const lightCount = (() => { let c = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (free(x, y) && (x + y) % 2 === 1) c++; return c; })();
    const match = new Map(); // light -> dark
    const nb = (i) => { const x = i % w; const y = (i - x) / w; return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => free(a, b)).map(([a, b]) => b * w + a); };
    const tryA = (d, seen) => { for (const l of nb(d)) { if (seen.has(l)) continue; seen.add(l); if (!match.has(l) || tryA(match.get(l), seen)) { match.set(l, d); return true; } } return false; };
    let m = 0; for (const d of dark) if (tryA(d, new Set())) m++;
    const ok = m === dark.length && m === lightCount;
    return { ok, dark: dark.length, light: lightCount, pairs: ok ? [...match].map(([l, d]) => [d, l]) : null };
  }
  function makeBoard(level) {
    for (let t = 0; t < 500; t++) {
      const [w, h] = level === 1 ? pick([[4, 4], [5, 4], [4, 5], [3, 4]]) : level === 2 ? pick([[6, 6], [6, 5], [5, 6]]) : pick([[6, 6], [7, 6], [6, 7]]);
      const kind = pick(level === 1 ? ['yes', 'yes', 'colour', 'odd'] : ['yes', 'colour', 'colour', 'odd']);
      const nRemove = kind === 'odd' ? (w * h % 2 === 0 ? pick([1, 3]) : 2) : (w * h % 2 === 0 ? (level === 3 ? pick([2, 4]) : 2) : pick([1, 3]));
      const removed = new Set(); while (removed.size < nRemove) removed.add(rnd(0, w * h - 1));
      const r = tiling(w, h, removed); const cells = w * h - removed.size;
      const got = cells % 2 ? 'odd' : r.dark !== r.light ? 'colour' : r.ok ? 'yes' : 'other';
      if (got !== kind) continue;
      return { level, w, h, removed, cells, ...r, kind };
    }
    throw new Error('no board');
  }
  // Cups: n cups, u upside down; a move turns exactly k of them. BFS over the number upside down.
  function cupsBFS(n, k, u) {
    const prev = new Map([[u, null]]); const q = [u];
    while (q.length) { const x = q.shift(); if (x === 0) break;
      for (let j = Math.max(0, k - (n - x)); j <= Math.min(x, k); j++) { const y = x - j + (k - j); if (!prev.has(y)) { prev.set(y, x); q.push(y); } } }
    if (!prev.has(0)) return null; const path = []; for (let x = 0; x !== null; x = prev.get(x)) path.unshift(x); return path;
  }
  function makeCups(level) {
    for (let t = 0; t < 300; t++) {
      const n = rnd(level === 1 ? 5 : 6, level === 1 ? 7 : 9); const k = rnd(2, Math.min(4, n - 2)); const u = rnd(1, n);
      const path = cupsBFS(n, k, u); const parity = k % 2 === 0 && u % 2 === 1;
      if ((path === null) !== parity) continue; // only cases the parity argument explains
      if (level === 3 && (!path || path.length < 3)) continue;
      return { level, n, k, u, path, possible: Boolean(path) };
    }
    throw new Error('no cups');
  }
  // Numbers on a board 1..n; a move replaces a and b by rule(a, b). What is left at the end?
  const RULES = {
    diff: { say: 'deras skillnad (det större minus det mindre)', f: (a, b) => Math.abs(a - b) },
    sum: { say: 'deras summa', f: (a, b) => a + b },
    prod: { say: 'a · b + a + b', f: (a, b) => a * b + a + b },
  };
  function makeNumbers(level) {
    const rule = level === 1 ? 'sum' : level === 2 ? pick(['diff', 'diff', 'sum']) : pick(['prod', 'diff']);
    const n = rule === 'prod' ? rnd(3, 5) : rnd(6, level === 3 ? 20 : 12);
    const S = n * (n + 1) / 2; let Pr = 1; for (let i = 1; i <= n; i++) Pr *= i + 1;
    return { level, rule, n, sum: S, final: rule === 'sum' ? S : rule === 'prod' ? Pr - 1 : null, parity: S % 2 };
  }
  // Knights: colour flips every move. "Can it reach B in exactly N moves?" BFS over (square, moves).
  const sq = (x, y) => 'abcdefgh'[x] + (y + 1);
  const KM = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  function knightPath(from, to, N) {
    let layer = new Map([[from[0] + ',' + from[1], [from]]]);
    for (let s = 0; s < N; s++) { const next = new Map();
      for (const path of layer.values()) { const [x, y] = path[path.length - 1];
        for (const [dx, dy] of KM) { const a = x + dx; const b = y + dy; if (a < 0 || b < 0 || a > 7 || b > 7) continue; const key = a + ',' + b; if (!next.has(key)) next.set(key, [...path, [a, b]]); } }
      layer = next; }
    return layer.get(to[0] + ',' + to[1]) || null;
  }
  function knightDist(from, to) { for (let n = 0; n < 8; n++) if (knightPath(from, to, n)) return n; return 99; }
  function makeKnight(level) {
    for (let t = 0; t < 200; t++) {
      const from = [rnd(0, 7), rnd(0, 7)]; const to = [rnd(0, 7), rnd(0, 7)]; if (from[0] === to[0] && from[1] === to[1]) continue;
      const d = knightDist(from, to); const N = d + rnd(0, level === 3 ? 5 : 3);
      const path = knightPath(from, to, N); const same = (from[0] + from[1]) % 2 === (to[0] + to[1]) % 2; const parityOk = same === (N % 2 === 0);
      if (Boolean(path) !== parityOk || d < 2) continue;
      return { level, from, to, N, d, path, possible: Boolean(path), same, a: sq(...from), b: sq(...to) };
    }
    throw new Error('no knight');
  }
  // Chameleons: r, g, b; two of different colours meet -> both become the third. Can all become one colour?
  function chamBFS(start, target) {
    const key = (s) => s.join(','); const prev = new Map([[key(start), null]]); const q = [start];
    while (q.length) { const s = q.shift(); if (s.every((v, i) => i === target || v === 0)) { const path = []; for (let k = key(s); k; k = prev.get(k)) path.unshift(k.split(',').map(Number)); return path; }
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) { if (!s[i] || !s[j]) continue; const t = [...s]; t[i]--; t[j]--; t[3 - i - j] += 2; const k = key(t); if (!prev.has(k)) { prev.set(k, key(s)); q.push(t); } } }
    return null;
  }
  const COLOURS = ['röda', 'gröna', 'blå'];
  function makeCham(level) {
    for (let t = 0; t < 300; t++) {
      const s = [rnd(1, 9), rnd(1, 9), rnd(1, 9)]; const target = rnd(0, 2);
      const o = [0, 1, 2].filter((i) => i !== target); const inv = (s[o[0]] - s[o[1]]) % 3 === 0;
      const path = chamBFS(s, target); if (Boolean(path) !== inv) continue;
      return { level, s, target, possible: Boolean(path), path, o, d: Math.abs(s[o[0]] - s[o[1]]) };
    }
    throw new Error('no chameleons');
  }

  /* ---------------- 5. Strategy games ---------------- */
  // rule: { take: [allowed amounts] | 'any', piles: number of piles, misere }. win(state): the player to move can force a win.
  function game(rule) {
    const memo = new Map();
    const moves = (st) => { const out = []; st.forEach((h, i) => { const amounts = rule.take === 'any' ? range(h).map((x) => x + 1) : rule.take.filter((a) => a <= h); for (const a of amounts) out.push([i, a]); }); return out; };
    const apply = (st, [i, a]) => st.map((h, j) => (j === i ? h - a : h));
    const win = (st) => { const k = st.join(','); if (memo.has(k)) return memo.get(k);
      const ms = moves(st); const r = ms.length === 0 ? Boolean(rule.misere) : ms.some((m) => !win(apply(st, m))); memo.set(k, r); return r; };
    const good = (st) => moves(st).filter((m) => !win(apply(st, m)));
    return { moves, apply, win, good, rule };
  }
  const upto = (k) => range(k).map((x) => x + 1);
  function makeGame(level) {
    for (let t = 0; t < 200; t++) {
      let rule; let start;
      if (level === 1) { const k = pick([2, 3]); rule = { take: upto(k), piles: 1, misere: false, kind: 'upto', k }; start = [rnd(6, 14)]; }
      else if (level === 2) { const k = pick([3, 4]); const mis = Math.random() < 0.5; rule = { take: upto(mis ? k - 1 : k), piles: 1, misere: mis, kind: mis ? 'misere' : 'upto', k: mis ? k - 1 : k }; start = [rnd(9, 20)]; }
      else { const kind = pick(['set', 'two', 'two']); if (kind === 'set') { rule = { take: [1, 3, 4], piles: 1, misere: false, kind: 'set' }; start = [rnd(8, 20)]; } else { rule = { take: 'any', piles: 2, misere: false, kind: 'two' }; start = [rnd(3, 8), rnd(3, 8)]; } }
      const g = game(rule); if (!g.win(start)) continue;
      if (start.length === 1 && g.good(start).length !== 1) continue; // one clear right move
      return { level, rule, start, g };
    }
    throw new Error('no game');
  }
  // losing positions (for the player to move) of a one-pile game, up to max
  function losing(rule, max) { const g = game(rule); return range(max + 1).filter((n) => !g.win([n])); }

  return { rnd, pick, mix, range, cap, fact, C, P, sv, perms, NAMES, CATS, sols, countSols, makeGrid, SAYERS, statements, makeLiars,
    WAYS, WAY_KEYS, makeWays, list, distinctPerms, tiling, makeBoard, cupsBFS, makeCups, RULES, makeNumbers, sq, KM, knightPath, knightDist, makeKnight,
    chamBFS, COLOURS, makeCham, game, upto, makeGame, losing };
})();
if (typeof module !== 'undefined') module.exports = L;
