// Правила игры. Работает и в браузере, и в node (для тестов).
(function (root) {
  const N = 8;
  const RAW = [
    ['1',2],['11',4],['1/1',4],['111',5],['1/1/1',5],['1111',4],['1/1/1/1',4],['11111',3],['1/1/1/1/1',3],
    ['11/11',6],['111/111',4],['11/11/11',4],['111/111/111',4],
    ['10/11',3],['01/11',3],['11/10',3],['11/01',3],
    ['100/100/111',2],['001/001/111',2],['111/100/100',2],['111/001/001',2],
    ['10/10/11',2],['01/01/11',2],['11/10/10',2],['11/01/01',2],['100/111',2],['001/111',2],['111/100',2],['111/001',2],
    ['010/111',2],['111/010',2],['10/11/10',2],['01/11/01',2],
    ['110/011',2],['011/110',2],['10/11/01',2],['01/11/10',2],
    ['10/01',1],['01/10',1]
  ];
  const SHAPES = RAW.map(([s, weight]) => {
    const rows = s.split('/'), cells = [];
    rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '1') cells.push([r, c]); }));
    return { cells, h: rows.length, w: rows[0].length, weight };
  });

  const emptyBoard = () => Array(N * N).fill(0);
  function fits(b, s, r, c) {
    if (r < 0 || c < 0 || r + s.h > N || c + s.w > N) return false;
    for (const [y, x] of s.cells) if (b[(r + y) * N + c + x]) return false;
    return true;
  }
  function anyFit(b, s) {
    for (let r = 0; r <= N - s.h; r++) for (let c = 0; c <= N - s.w; c++) if (fits(b, s, r, c)) return true;
    return false;
  }
  // Ставит фигуру на копию поля и убирает заполненные линии.
  function put(b, s, r, c, tone) {
    const board = b.slice(), rows = [], cols = [];
    for (const [y, x] of s.cells) board[(r + y) * N + c + x] = tone;
    for (let i = 0; i < N; i++) {
      let row = true, col = true;
      for (let j = 0; j < N; j++) { if (!board[i * N + j]) row = false; if (!board[j * N + i]) col = false; }
      if (row) rows.push(i);
      if (col) cols.push(i);
    }
    const cleared = new Map();
    for (const i of rows) for (let j = 0; j < N; j++) cleared.set(i * N + j, board[i * N + j]);
    for (const i of cols) for (let j = 0; j < N; j++) cleared.set(j * N + i, board[j * N + i]);
    for (const k of cleared.keys()) board[k] = 0;
    return { board, cleared, lines: rows.length + cols.length };
  }
  // Чем меньше рваных краёв и занятых клеток, тем лучше.
  function rate(b, lines) {
    let edges = 0, filled = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const v = !!b[r * N + c];
      if (v) filled++;
      if (v !== (c + 1 < N ? !!b[r * N + c + 1] : true)) edges++;
      if (v !== (r + 1 < N ? !!b[(r + 1) * N + c] : true)) edges++;
      if (c === 0 && !v) edges++;
      if (r === 0 && !v) edges++;
    }
    return lines * 8 - edges - filled * 0.5;
  }
  function placements(b, s) {
    const out = [];
    for (let r = 0; r <= N - s.h; r++) for (let c = 0; c <= N - s.w; c++) {
      if (!fits(b, s, r, c)) continue;
      const res = put(b, s, r, c, 1);
      out.push({ r, c, res, value: rate(res.board, res.lines) });
    }
    return out.sort((a, z) => z.value - a.value);
  }

  // 0 при рекорде до 1 000, 1 при рекорде от 1 000 000.
  const easeFor = best => Math.max(0, Math.min(1, (Math.log10(Math.max(best, 1)) - 3) / 3));
  const multFor = ease => 1 + Math.round(ease * 9);

  function pick(list, weight, rnd) {
    let x = rnd() * list.reduce((a, i) => a + weight(i), 0);
    for (const i of list) { x -= weight(i); if (x <= 0) return i; }
    return list[list.length - 1];
  }
  // Три фигуры. Чем выше лёгкость, тем чаще среди них подходящие к полю.
  function deal(board, ease, rnd = Math.random) {
    let sim = board;
    const out = [], helpful = 0.12 + 0.68 * ease;
    for (let n = 0; n < 3; n++) {
      let id;
      const fitting = SHAPES.map((_, i) => i).filter(i => anyFit(sim, SHAPES[i]));
      if (fitting.length && rnd() < helpful) {
        const top = fitting.map(i => ({ i, v: placements(sim, SHAPES[i])[0].value + SHAPES[i].cells.length * 0.8 }))
          .sort((a, z) => z.v - a.v).slice(0, 6);
        id = top[Math.floor(rnd() * top.length)].i;
      } else {
        const pool = fitting.length && (n === 0 || rnd() < 0.5 + 0.5 * ease) ? fitting : SHAPES.map((_, i) => i);
        id = pick(pool, i => SHAPES[i].weight, rnd);
      }
      const p = placements(sim, SHAPES[id])[0];
      if (p) sim = p.res.board;
      out.push({ id, tone: 1 + Math.floor(rnd() * 5) });
    }
    return out;
  }

  // Идеальный набор: ищет три фигуры, которые вместе убирают несколько линий.
  function perfect(board, rnd = Math.random) {
    let beam = [{ board, ids: [], lines: 0, value: 0 }];
    for (let n = 0; n < 3; n++) {
      const next = [];
      for (const b of beam) SHAPES.forEach((s, id) => {
        let top = null;
        for (const p of placements(b.board, s)) {
          const lines = b.lines + p.res.lines, left = p.res.board.filter(Boolean).length;
          const value = p.value + b.lines * 8 + (left ? 0 : 60) + rnd();
          if (!top || value > top.value) top = { board: p.res.board, ids: [...b.ids, id], lines, value };
        }
        if (top) next.push(top);
      });
      beam = next.sort((a, z) => z.value - a.value).slice(0, 6);
    }
    const win = beam.find(b => b.lines >= 3 || (b.lines && b.board.every(v => !v)));
    if (!win) return null;
    const ids = win.ids.slice();
    for (let i = 2; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return { tray: ids.map(id => ({ id, tone: 1 + Math.floor(rnd() * 5) })), target: Math.min(win.lines, 3) };
  }
  // Новая тройка. Идеальная бывает время от времени, не чаще чем раз в три раздачи.
  function refill(g, rnd = Math.random) {
    g.gift = null; g.since = (g.since || 0) + 1;
    if (g.since > 2 && g.board.filter(Boolean).length >= 12 && rnd() < 0.2 + 0.15 * g.ease) {
      const p = perfect(g.board, rnd);
      if (p) { g.tray = p.tray; g.gift = { target: p.target, lines: 0 }; g.since = 0; return; }
    }
    g.tray = deal(g.board, g.ease, rnd);
  }

  function newGame(best, rnd) {
    const ease = easeFor(best), board = emptyBoard();
    return { board, tray: deal(board, ease, rnd), score: 0, streak: 0, idle: 0, ease, over: false };
  }
  // Ход: меняет g, возвращает что сгорело и сколько очков дали (или null).
  function move(g, slot, r, c, rnd) {
    const p = g.tray[slot];
    if (g.over || !p || !fits(g.board, SHAPES[p.id], r, c)) return null;
    const s = SHAPES[p.id], res = put(g.board, s, r, c, p.tone);
    let pts = s.cells.length;
    if (res.lines) {
      g.streak++; g.idle = 0;
      pts += 10 * res.lines * res.lines * Math.min(g.streak, 10);
      if (res.board.every(v => !v)) pts += 200;
    } else if (++g.idle >= 3) g.streak = 0;
    if (g.gift) g.gift.lines += res.lines;
    const last = g.tray.every((t, i) => !t || i === slot);
    const perfectDone = !!(last && g.gift && g.gift.lines >= g.gift.target);
    if (perfectDone) pts += 150;
    pts *= multFor(g.ease);
    g.board = res.board; g.score += pts; g.tray[slot] = null;
    if (last) refill(g, rnd);
    g.over = !g.tray.some(t => t && anyFit(g.board, SHAPES[t.id]));
    return { pts, lines: res.lines, cleared: res.cleared, streak: g.streak, perfect: perfectDone };
  }
  const api = { N, SHAPES, fits, anyFit, put, placements, easeFor, multFor, deal, perfect, refill, newGame, move };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
