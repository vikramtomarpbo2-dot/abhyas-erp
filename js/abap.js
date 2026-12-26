/* Abhyas ERP - ABAP practice pad
 * A small interpreter for a teaching subset of the language. Programs read the live tables
 * of this practice system. It runs entirely in the browser and cannot change data.
 */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  class AbapError extends Error { constructor(m, line) { super(m); this.line = line; } }

  /* ---------- statements: split at full stops outside strings ---------- */
  function split(src) {
    const out = [];
    let cur = '';
    let line = 1;
    let start = 1;
    let q = '';
    const L = src.split('\n').map((l) => (/^\s*\*/.test(l) ? '' : l));
    L.forEach((l, i) => {
      for (let k = 0; k < l.length; k++) {
        const c = l[k];
        if (q) { cur += c; if (c === q) q = ''; continue; }
        if (c === '"') break;
        if (c === "'" || c === '|' || c === '`') { q = c; if (!cur.trim()) start = i + 1; cur += c; continue; }
        if (c === '.' && !(/\d/.test(l[k + 1] || '') && /\d/.test(l[k - 1] || ''))) { if (cur.trim()) out.push({ t: cur.trim().replace(/\s+/g, ' '), raw: cur.trim(), line: start }); cur = ''; continue; }
        if (!cur.trim() && c.trim()) start = i + 1;
        cur += c;
      }
      if (q === '"') q = '';
      cur += ' ';
      line = i + 1;
    });
    if (cur.trim()) throw new AbapError('The last statement does not end with a full stop', start || line);
    // chain statements: WRITE: a, b.
    return out.flatMap((s) => {
      const m = /^([A-Za-z][\w -]*?)\s*:\s*([\s\S]*)$/.exec(s.t);
      if (!m || /['|`]/.test(m[1])) return [s];
      return commas(m[2]).map((p) => ({ ...s, t: `${m[1]} ${p.trim()}` }));
    });
  }
  function commas(s) { const r = []; let d = 0; let q = ''; let c = ''; for (const x of s) { if (q) { c += x; if (x === q) q = ''; continue; } if (x === "'" || x === '|' || x === '`') q = x; if (x === '(') d++; if (x === ')') d--; if (x === ',' && !d) { r.push(c); c = ''; } else c += x; } if (c.trim()) r.push(c); return r; }

  /* ---------- expressions ---------- */
  function lex(s, line) {
    const t = [];
    const re = /\s*(?:('(?:[^']|'')*')|(`[^`]*`)|(\|(?:[^|{]|\{[^}]*\})*\|)|(\d+(?:\.\d+)?)|(<>|<=|>=|&&|[-+*/=<>()&,])|(@?[A-Za-z_/][\w/]*(?:(?:-|~)[A-Za-z_][\w]*)*(?:\[[^\]]*\](?:-[A-Za-z_]\w*)?)?\(?))/gy;
    let p = 0;
    while (p < s.length) {
      if (/^\s*$/.test(s.slice(p))) break;
      re.lastIndex = p;
      const m = re.exec(s);
      if (!m) throw new AbapError(`Cannot read this part: ${s.slice(p, p + 24)}`, line);
      p = re.lastIndex;
      if (m[1]) t.push({ k: 's', v: m[1].slice(1, -1).replace(/''/g, "'") });
      else if (m[2]) t.push({ k: 's', v: m[2].slice(1, -1) });
      else if (m[3]) t.push({ k: 't', v: m[3].slice(1, -1) });
      else if (m[4]) t.push({ k: 'n', v: +m[4] });
      else if (m[5]) t.push({ k: 'o', v: m[5] });
      else { const w = m[6]; if (w.endsWith('(')) t.push({ k: 'f', v: w.slice(0, -1).toUpperCase() }); else t.push({ k: 'w', v: w.toUpperCase() }); }
    }
    return t;
  }
  const num = (v) => (typeof v === 'number' ? v : v === undefined || v === '' ? 0 : isNaN(+v) ? 0 : +v);
  const txt = (v) => (v === undefined || v === null ? '' : typeof v === 'number' ? String(Math.round(v * 1e6) / 1e6) : String(v));

  function Machine() {
    const m = { vars: {}, out: [], sy: {}, steps: 0, forms: {} };
    const today = ERP.today().replace(/-/g, '');
    Object.assign(m.sy, { SUBRC: 0, TABIX: 0, INDEX: 0, DATUM: today, UNAME: ERP.db.user, UZEIT: new Date().toTimeString().slice(0, 8).replace(/:/g, ''), DBCNT: 0 });
    let col = '';
    m.write = (s, nl) => { if (nl && col) { m.out.push(col); col = ''; } col += (col && !nl ? ' ' : '') + s; };
    m.flush = () => { if (col) m.out.push(col); col = ''; };
    m.skip = () => { m.flush(); m.out.push(''); };
    m.line = () => { m.flush(); m.out.push('-'.repeat(60)); };
    m.tick = (line) => { if (++m.steps > 200000) throw new AbapError('Stopped after 200,000 steps. Is there an endless loop?', line); if (m.out.length > 3000) throw new AbapError('Stopped after 3,000 output lines', line); };
    const get = (name, line) => {
      let n = name.replace(/^@/, '');
      if (n.startsWith('SY-')) { const k = n.slice(3); if (m.sy[k] === undefined) throw new AbapError(`Field ${n} is not known here`, line); return m.sy[k]; }
      const ix = /^([^[]+)\[(.*)\](?:-(\w+))?$/.exec(n);
      if (ix) { const t = get(ix[1], line); const i = m.eval(ix[2], line); const r = t[num(i) - 1]; if (!r) throw new AbapError(`Table ${ix[1]} has no line ${txt(i)}`, line); return ix[3] ? r[ix[3]] : r; }
      const p = n.split('-');
      if (!(p[0] in m.vars)) { if (['SPACE', 'ABAP_FALSE'].includes(n)) return ''; if (n === 'ABAP_TRUE') return 'X'; throw new AbapError(`${p[0]} is not declared. Declare it with DATA first`, line); }
      let v = m.vars[p[0]];
      for (const f of p.slice(1)) { if (v === null || typeof v !== 'object') throw new AbapError(`${p[0]} is not a structure`, line); if (!(f in v) && Object.keys(v).length) throw new AbapError(`${p[0]} has no component ${f}`, line); v = v[f] === undefined ? '' : v[f]; }
      return v;
    };
    m.get = get;
    m.set = (name, val, line) => {
      const n = name.toUpperCase().replace(/^@/, '');
      const d = /^DATA\((\w+)\)$/.exec(n);
      if (d) { m.vars[d[1]] = val; return; }
      const p = n.split('-');
      if (!(p[0] in m.vars)) throw new AbapError(`${p[0]} is not declared. Declare it with DATA first`, line);
      if (p.length === 1) { const o = m.vars[p[0]]; m.vars[p[0]] = typeof o === 'number' && !Array.isArray(val) && typeof val !== 'object' ? num(val) : val; } else { if (typeof m.vars[p[0]] !== 'object') throw new AbapError(`${p[0]} is not a structure`, line); m.vars[p[0]] = { ...m.vars[p[0]], [p[1]]: val }; }
    };
    const FN = { LINES: (a) => a[0].length, STRLEN: (a) => txt(a[0]).length, ABS: (a) => Math.abs(num(a[0])), CEIL: (a) => Math.ceil(num(a[0])), FLOOR: (a) => Math.floor(num(a[0])), ROUND: (a) => { const f = 10 ** num(a[1]); return Math.round(num(a[0]) * f) / f; }, TO_UPPER: (a) => txt(a[0]).toUpperCase(), TO_LOWER: (a) => txt(a[0]).toLowerCase(), CONDENSE: (a) => txt(a[0]).trim().replace(/\s+/g, ' ') };
    m.evalTokens = (t, line) => {
      let i = 0;
      const peek = () => t[i];
      const prim = () => {
        const x = t[i++];
        if (!x) throw new AbapError('The expression ends too early', line);
        if (x.k === 'n' || x.k === 's') return x.v;
        if (x.k === 't') return x.v.replace(/\{([^}]*)\}/g, (_, e) => { const [ex, ...opt] = e.trim().split(/\s+(?=(?:WIDTH|DECIMALS|ALIGN|DATE)\s*=)/i); let v = m.eval(ex, line); opt.forEach((o) => { const [k, w] = o.split('=').map((q) => q.trim().toUpperCase()); if (k === 'DECIMALS') v = num(v).toFixed(+w); if (k === 'WIDTH') v = txt(v).padEnd(+w); if (k === 'DATE') { const s = txt(v).replace(/-/g, ''); v = `${s.slice(6, 8)}.${s.slice(4, 6)}.${s.slice(0, 4)}`; } }); return txt(v); });
        if (x.k === 'f') { const a = []; while (t[i] && t[i].v !== ')') { a.push(add()); if (t[i] && t[i].v === ',') i++; else if (t[i] && t[i].v !== ')' && t[i].k !== 'o') { /* blank separated */ } } i++; if (!FN[x.v]) throw new AbapError(`Function ${x.v.toLowerCase()}( ) is not available in this practice pad`, line); return FN[x.v](a); }
        if (x.v === '(') { const v = add(); if (!t[i] || t[i].v !== ')') throw new AbapError('A closing bracket is missing', line); i++; return v; }
        if (x.v === '-') return -num(prim());
        if (x.k === 'w') return get(x.v, line);
        throw new AbapError(`Unexpected ${x.v}`, line);
      };
      const mul = () => { let v = prim(); while (peek() && (['*', '/'].includes(peek().v) || (peek().k === 'w' && ['MOD', 'DIV'].includes(peek().v)))) { const o = t[i++].v; const r = num(prim()); if (o !== '*' && r === 0) throw new AbapError('Division by zero', line); v = o === '*' ? num(v) * r : o === '/' ? num(v) / r : o === 'MOD' ? ((num(v) % r) + r) % r : Math.floor(num(v) / r); } return v; };
      const add = () => { let v = mul(); while (peek() && ['+', '-', '&&', '&'].includes(peek().v)) { const o = t[i++].v; const r = mul(); v = o === '+' ? num(v) + num(r) : o === '-' ? num(v) - num(r) : txt(v) + txt(r); } return v; };
      const v = add();
      if (i < t.length) throw new AbapError(`Did not expect ${t[i].v} here`, line);
      return v;
    };
    m.eval = (s, line) => m.evalTokens(lex(s, line), line);
    /* conditions; row = database record for WHERE */
    m.cond = (s, line, row) => {
      const parts = splitWord(s, 'OR');
      if (parts.length > 1) return parts.some((p) => m.cond(p, line, row));
      const and = splitAnd(s);
      if (and.length > 1) return and.every((p) => m.cond(p, line, row));
      let x = s.trim();
      if (/^NOT\s/i.test(x)) return !m.cond(x.slice(4), line, row);
      if (/^\(.*\)$/.test(x) && balanced(x.slice(1, -1))) return m.cond(x.slice(1, -1), line, row);
      const val = (e) => { const q = e.trim(); if (row) { const n = q.toUpperCase().replace(/^\w+~/, ''); if (/^[A-Z_]\w*$/.test(n) && n in row) return row[n]; } return m.eval(q, line); };
      let k = /^(.+?)\s+IS\s+(NOT\s+)?INITIAL$/i.exec(x);
      if (k) { const v = val(k[1]); const e = v === '' || v === 0 || v === undefined || v === null || (Array.isArray(v) && !v.length) || (typeof v === 'object' && v && !Array.isArray(v) && !Object.keys(v).length); return k[2] ? !e : e; }
      k = /^(.+?)\s+(NOT\s+)?BETWEEN\s+(.+?)\s+AND\s+(.+)$/i.exec(x);
      if (k) { const v = val(k[1]); const r = cmp(v, val(k[3])) >= 0 && cmp(v, val(k[4])) <= 0; return k[2] ? !r : r; }
      k = /^(.+?)\s+(NOT\s+)?LIKE\s+(.+)$/i.exec(x);
      if (k) { const p = txt(val(k[3])).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.'); const r = new RegExp(`^${p}$`, 'i').test(txt(val(k[1]))); return k[2] ? !r : r; }
      k = /^(.+?)\s+(NOT\s+)?IN\s+\((.+)\)$/i.exec(x);
      if (k) { const v = val(k[1]); const r = commas(k[3]).some((e) => cmp(v, val(e)) === 0); return k[2] ? !r : r; }
      k = /^(.+?)\s*(<>|<=|>=|=|<|>)\s*(.+)$/.exec(x) || /^(.+?)\s+(EQ|NE|LT|GT|LE|GE|CS|CP)\s+(.+)$/i.exec(x);
      if (!k) throw new AbapError(`Cannot read the condition: ${x}`, line);
      const a = val(k[1]);
      const b = val(k[3]);
      const o = k[2].toUpperCase();
      if (o === 'CS') return txt(a).toUpperCase().includes(txt(b).toUpperCase());
      const c = cmp(a, b);
      return { '=': c === 0, EQ: c === 0, '<>': c !== 0, NE: c !== 0, '<': c < 0, LT: c < 0, '>': c > 0, GT: c > 0, '<=': c <= 0, LE: c <= 0, '>=': c >= 0, GE: c >= 0 }[o];
    };
    return m;
  }
  const isDate = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
  function cmp(a, b) { if (isDate(a) && /^\d{8}$/.test(txt(b))) a = a.replace(/-/g, ''); if (isDate(b) && /^\d{8}$/.test(txt(a))) b = b.replace(/-/g, ''); if (typeof a === 'number' || typeof b === 'number') { const x = num(a); const y = num(b); return x === y ? 0 : x < y ? -1 : 1; } const x = txt(a).trimEnd(); const y = txt(b).trimEnd(); return x === y ? 0 : x < y ? -1 : 1; }
  function balanced(s) { let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')') { d--; if (d < 0) return false; } } return d === 0; }
  function splitWord(s, w) { const r = []; let d = 0; let q = ''; let c = ''; const up = s.toUpperCase(); for (let i = 0; i < s.length; i++) { const x = s[i]; if (q) { c += x; if (x === q) q = ''; continue; } if (x === "'" || x === '|' || x === '`') q = x; if (x === '(') d++; if (x === ')') d--; if (!d && up.startsWith(` ${w} `, i)) { r.push(c); c = ''; i += w.length + 1; continue; } c += x; } r.push(c); return r; }
  function splitAnd(s) { const p = splitWord(s, 'AND'); const r = []; for (let i = 0; i < p.length; i++) { if (/\sBETWEEN\s/i.test(p[i]) && !/\sAND\s/i.test(p[i]) && i + 1 < p.length) { r.push(`${p[i]} AND ${p[i + 1]}`); i++; } else r.push(p[i]); } return r; }

  /* ---------- blocks ---------- */
  function parse(sts) {
    let i = 0;
    const block = (ends) => {
      const b = [];
      while (i < sts.length) {
        const s = sts[i];
        const w = s.t.split(' ')[0].toUpperCase();
        if (ends.includes(w)) return b;
        i++;
        if (w === 'IF') { const n = { op: 'IF', line: s.line, arms: [{ c: s.t.slice(3), b: block(['ELSEIF', 'ELSE', 'ENDIF']) }], els: null }; for (;;) { const x = sts[i++]; if (!x) throw new AbapError('ENDIF is missing', s.line); const k = x.t.split(' ')[0].toUpperCase(); if (k === 'ELSEIF') n.arms.push({ c: x.t.slice(7), b: block(['ELSEIF', 'ELSE', 'ENDIF']) }); else if (k === 'ELSE') n.els = block(['ENDIF']); else break; } b.push(n); } else if (['LOOP', 'DO', 'WHILE', 'FORM', 'CASE'].includes(w)) {
          const end = 'END' + w;
          if (w === 'CASE') { const n = { op: 'CASE', e: s.t.slice(5), line: s.line, arms: [] }; while (sts[i] && /^WHEN\b/i.test(sts[i].t)) { const c = sts[i++].t.slice(5); n.arms.push({ c, b: block(['WHEN', 'ENDCASE']) }); } if (!sts[i]) throw new AbapError('ENDCASE is missing', s.line); i++; b.push(n); continue; }
          const body = block([end]);
          if (!sts[i]) throw new AbapError(`${end} is missing`, s.line);
          i++;
          b.push({ op: w, t: s.t, line: s.line, b: body });
        } else if (/^(ENDIF|ENDLOOP|ENDDO|ENDWHILE|ENDFORM|ENDCASE|ELSE|ELSEIF)$/.test(w)) throw new AbapError(`${w} without its opening statement`, s.line);
        else b.push({ op: w, t: s.t, line: s.line });
      }
      if (ends.length) throw new AbapError(`${ends[ends.length - 1]} is missing`, sts.length ? sts[sts.length - 1].line : 1);
      return b;
    };
    return block([]);
  }

  /* ---------- statements ---------- */
  const init = (type, line) => {
    const t = (type || 'C').toUpperCase().trim();
    if (/^(I|P|F|DECFLOAT34|DECFLOAT16|INT8)\b/.test(t)) return 0;
    if (/TABLE OF/.test(t)) return [];
    const m = /^([A-Z_]\w*)(?:-(\w+))?/.exec(t);
    if (m && ERP.tabInfo(m[1])) { const r = ERP.tabRows(m[1])[0] || {}; if (m[2]) return typeof r[m[2]] === 'number' ? 0 : ''; return Object.fromEntries(Object.keys(r).map((k) => [k, typeof r[k] === 'number' ? 0 : ''])); }
    if (/^(C|N|D|T|STRING|X|XSTRING|ABAP_BOOL)\b/.test(t)) return t.startsWith('D') && !t.startsWith('DE') ? '00000000' : '';
    if (/^LINE OF/.test(t)) return {};
    throw new AbapError(`Type ${type} is not known. Use i, p, string, c, d or a table such as mara or mara-matnr`, line);
  };
  const BRK = Symbol('exit');
  const CNT = Symbol('continue');
  const RET = Symbol('return');

  function exec(b, m) {
    for (const s of b) {
      m.tick(s.line);
      const t = s.t || '';
      const L = s.line;
      let k;
      switch (s.op) {
        case 'REPORT': case 'PROGRAM': case 'START-OF-SELECTION': case 'TABLES': case 'INCLUDE': case 'TYPE-POOLS': break;
        case 'DATA': case 'CONSTANTS': case 'PARAMETERS': {
          const d = t.slice(s.op.length).trim();
          if ((k = /^\((\w+)\)\s*=\s*(.+)$/.exec(d))) { m.vars[k[1].toUpperCase()] = m.eval(k[2], L); break; }
          k = /^(\w+)(?:\((\d+)\))?\s*(?:TYPE\s+(.+?)|LIKE\s+(.+?))?(?:\s+LENGTH\s+\d+)?(?:\s+DECIMALS\s+\d+)?(?:\s+(?:VALUE|DEFAULT)\s+(.+))?$/i.exec(d);
          if (!k) throw new AbapError(`Cannot read this declaration: ${d}`, L);
          const n = k[1].toUpperCase();
          m.vars[n] = k[4] ? JSON.parse(JSON.stringify(typeof m.get(k[4].toUpperCase(), L) === 'number' ? 0 : '')) : init(k[3], L);
          if (k[5]) m.set(n, m.eval(k[5], L), L);
          break;
        }
        case 'DATA(': break;
        case 'WRITE': {
          let x = t.slice(5).trim();
          let nl = false;
          if (x.startsWith('/')) { nl = true; x = x.slice(1).trim(); }
          x = x.replace(/^(?:\d+)?\((\d+)\)\s*/, '');
          if (nl) m.flush();
          if (!x) break;
          const u = /\s+(?:CURRENCY|UNIT|LEFT-JUSTIFIED|RIGHT-JUSTIFIED|NO-ZERO|COLOR)\b.*$/i;
          const v = m.eval(x.replace(u, ''), L);
          if (Array.isArray(v)) throw new AbapError('WRITE cannot print a whole table. Loop over it and write each line', L);
          m.write(isDate(v) ? v.split('-').reverse().join('.') : typeof v === 'object' ? Object.values(v).map(txt).join(' ') : txt(v), nl);
          break;
        }
        case 'ULINE': m.line(); break;
        case 'SKIP': m.skip(); break;
        case 'CLEAR': case 'REFRESH': case 'FREE': { const n = t.split(' ')[1].toUpperCase(); const p = n.split('-'); const o = m.get(n, L); const z = Array.isArray(o) ? [] : typeof o === 'number' ? 0 : typeof o === 'object' ? Object.fromEntries(Object.keys(o).map((q) => [q, typeof o[q] === 'number' ? 0 : ''])) : ''; if (p.length > 1) m.set(n, z, L); else m.vars[n] = z; break; }
        case 'SELECT': select(t, m, L); break;
        case 'LOOP': {
          k = /^LOOP AT (\S+)(?:\s+(?:INTO|ASSIGNING)\s+(\S+))?(?:\s+WHERE\s+(.+))?$/i.exec(t);
          if (!k) throw new AbapError('Write it like this: LOOP AT itab INTO DATA(wa).', L);
          const a = m.get(k[1].toUpperCase(), L);
          if (!Array.isArray(a)) throw new AbapError(`${k[1]} is not an internal table`, L);
          const tgt = (k[2] || k[1]).replace(/^FIELD-SYMBOL\((.+)\)$/i, 'DATA($1)').replace(/[<>]/g, '');
          let n = 0;
          m.sy.SUBRC = 4;
          for (const r of a.slice()) { n++; if (k[3] && !m.cond(k[3], L, r)) continue; m.sy.TABIX = n; m.set(tgt, typeof r === 'object' ? { ...r } : r, L); const e = exec(s.b, m); if (e === BRK) break; if (e === RET) return e; m.sy.SUBRC = 0; }
          break;
        }
        case 'DO': { k = /^DO(?:\s+(.+?)\s+TIMES)?$/i.exec(t); if (!k) throw new AbapError('Write it like this: DO 5 TIMES.', L); const n = k[1] ? num(m.eval(k[1], L)) : Infinity; for (let i = 1; i <= n; i++) { m.tick(L); m.sy.INDEX = i; const e = exec(s.b, m); if (e === BRK) break; if (e === RET) return e; } break; }
        case 'WHILE': { let i = 0; while (m.cond(t.slice(6), L)) { m.tick(L); m.sy.INDEX = ++i; const e = exec(s.b, m); if (e === BRK) break; if (e === RET) return e; } break; }
        case 'IF': { const arm = s.arms.find((x) => m.cond(x.c, L)); const e = exec(arm ? arm.b : s.els || [], m); if (e) return e; break; }
        case 'CASE': { const v = m.eval(s.e, L); const arm = s.arms.find((x) => /^OTHERS$/i.test(x.c.trim()) || splitWord(x.c, 'OR').some((q) => cmp(v, m.eval(q, L)) === 0)); if (arm) { const e = exec(arm.b, m); if (e) return e; } break; }
        case 'EXIT': return BRK;
        case 'CONTINUE': return CNT;
        case 'RETURN': case 'STOP': return RET;
        case 'CHECK': if (!m.cond(t.slice(5), L)) return CNT; break;
        case 'APPEND': { k = /^APPEND\s+(.+?)\s+TO\s+(\S+)$/i.exec(t); if (!k) throw new AbapError('Write it like this: APPEND wa TO itab.', L); const a = m.get(k[2].toUpperCase(), L); const v = m.eval(k[1], L); a.push(typeof v === 'object' ? { ...v } : v); m.sy.TABIX = a.length; break; }
        case 'SORT': { k = /^SORT\s+(\S+)(?:\s+(DESCENDING|ASCENDING))?(?:\s+BY\s+(.+))?$/i.exec(t); if (!k) throw new AbapError('Write it like this: SORT itab BY matnr.', L); const a = m.get(k[1].toUpperCase(), L); const by = (k[3] || '').split(/\s+/).filter(Boolean); const keys = []; by.forEach((w) => { if (/^(DESCENDING|ASCENDING)$/i.test(w)) keys[keys.length - 1].d = /^D/i.test(w) ? -1 : 1; else keys.push({ f: w.toUpperCase(), d: /^D/i.test(k[2] || '') ? -1 : 1 }); }); a.sort((x, y) => { if (!keys.length) return cmp(typeof x === 'object' ? Object.values(x)[0] : x, typeof y === 'object' ? Object.values(y)[0] : y) * (/^D/i.test(k[2] || '') ? -1 : 1); for (const q of keys) { const c = cmp(x[q.f], y[q.f]); if (c) return c * q.d; } return 0; }); break; }
        case 'READ': { k = /^READ TABLE (\S+)\s+INTO\s+(\S+)\s+(?:INDEX\s+(.+)|WITH KEY\s+(.+))$/i.exec(t); if (!k) throw new AbapError('Write it like this: READ TABLE itab INTO wa WITH KEY matnr = \'RM-101\'.', L); const a = m.get(k[1].toUpperCase(), L); let i = -1; if (k[3]) i = num(m.eval(k[3], L)) - 1; else { const cs = [...k[4].matchAll(/(\w+)\s*=\s*('[^']*'|\S+)/g)].map((q) => [q[1].toUpperCase(), m.eval(q[2], L)]); i = a.findIndex((r) => cs.every(([f, v]) => cmp(r[f], v) === 0)); } if (a[i]) { m.set(k[2], typeof a[i] === 'object' ? { ...a[i] } : a[i], L); m.sy.SUBRC = 0; m.sy.TABIX = i + 1; } else { m.sy.SUBRC = 4; if (/^DATA\(/i.test(k[2])) m.set(k[2], {}, L); } break; }
        case 'DESCRIBE': { k = /^DESCRIBE TABLE (\S+) LINES (\S+)$/i.exec(t); if (!k) throw new AbapError('Write it like this: DESCRIBE TABLE itab LINES n.', L); m.set(k[2], m.get(k[1].toUpperCase(), L).length, L); break; }
        case 'DELETE': { k = /^DELETE\s+(\S+)\s+WHERE\s+(.+)$/i.exec(t); if (!k || !(k[1].toUpperCase() in m.vars)) throw new AbapError('Only internal tables can be changed here. Database tables are read only in the practice pad', L); const n = k[1].toUpperCase(); const a = m.get(n, L); const keep = a.filter((r) => !m.cond(k[2], L, r)); m.sy.SUBRC = keep.length === a.length ? 4 : 0; m.vars[n] = keep; break; }
        case 'CONCATENATE': { k = /^CONCATENATE\s+(.+?)\s+INTO\s+(\S+)(?:\s+SEPARATED BY\s+(.+))?$/i.exec(t); if (!k) throw new AbapError('Write it like this: CONCATENATE a b INTO c SEPARATED BY space.', L); const sep = k[3] ? (/^space$/i.test(k[3]) ? ' ' : txt(m.eval(k[3], L))) : ''; m.set(k[2], lex(k[1], L).map((q) => txt(m.evalTokens([q], L))).join(sep), L); break; }
        case 'ADD': k = /^ADD\s+(.+?)\s+TO\s+(\S+)$/i.exec(t); m.set(k[2], num(m.get(k[2].toUpperCase(), L)) + num(m.eval(k[1], L)), L); break;
        case 'SUBTRACT': k = /^SUBTRACT\s+(.+?)\s+FROM\s+(\S+)$/i.exec(t); m.set(k[2], num(m.get(k[2].toUpperCase(), L)) - num(m.eval(k[1], L)), L); break;
        case 'MOVE': k = /^MOVE\s+(.+?)\s+TO\s+(\S+)$/i.exec(t); m.set(k[2], m.eval(k[1], L), L); break;
        case 'FORM': m.forms[t.split(' ')[1].toUpperCase()] = s.b; break;
        case 'PERFORM': { const n = t.split(' ')[1].toUpperCase(); if (!m.forms[n]) throw new AbapError(`Form ${n} does not exist`, L); exec(m.forms[n], m); break; }
        case 'MESSAGE': { k = /^MESSAGE\s+(.+?)\s+TYPE\s+'(\w)'/i.exec(t); m.flush(); m.out.push(`Message ${k ? k[2] : 'I'}: ${k ? txt(m.eval(k[1], L)) : t.slice(8)}`); if (k && /[EA]/i.test(k[2])) return RET; break; }
        case 'INSERT': case 'UPDATE': case 'MODIFY': case 'COMMIT': case 'ROLLBACK': throw new AbapError('Database tables are read only in the practice pad', L);
        default: {
          k = /^(COMPUTE\s+)?(@?DATA\(\w+\)|[\w]+(?:-\w+)?)\s*(\+|-|\*|\/|&&)?=\s*(.+)$/i.exec(t);
          if (!k) throw new AbapError(`Statement ${s.op} is not known in this practice pad`, L);
          let v = m.eval(k[4], L);
          if (k[3]) { const o = m.get(k[2].toUpperCase(), L); v = k[3] === '+' ? num(o) + num(v) : k[3] === '-' ? num(o) - num(v) : k[3] === '*' ? num(o) * num(v) : k[3] === '/' ? num(o) / num(v) : txt(o) + txt(v); }
          m.set(k[2], v, L);
        }
      }
    }
    return null;
  }

  function select(t, m, L) {
    const u = t.replace(/@/g, '');
    const part = (re) => { const x = re.exec(u); return x ? x[1].trim() : ''; };
    const single = /^SELECT\s+SINGLE\b/i.test(u);
    const from = part(/\bFROM\s+(\w+)/i).toUpperCase();
    const info = ERP.tabInfo(from);
    if (!info) throw new AbapError(`Table ${from || '(missing)'} is not in the dictionary`, L);
    if (/\bJOIN\b/i.test(u)) throw new AbapError('JOIN is not available here. Select both tables and use READ TABLE in a loop', L);
    let list = part(/^SELECT\s+(?:SINGLE\s+)?(.+?)\s+FROM\b/i).replace(/^DISTINCT\s+/i, '');
    if (!list) list = part(/\bFIELDS\s+(.+?)\s+(?:WHERE|INTO|ORDER|GROUP|UP)\b/i) || '*';
    const where = part(/\bWHERE\s+(.+?)(?:\s+(?:INTO|ORDER BY|GROUP BY|UP TO)\b.*)?$/i);
    const order = part(/\bORDER BY\s+(.+?)(?:\s+(?:INTO|UP TO|WHERE)\b.*)?$/i);
    const group = part(/\bGROUP BY\s+(.+?)(?:\s+(?:INTO|ORDER BY|UP TO)\b.*)?$/i);
    const upto = part(/\bUP TO\s+(.+?)\s+ROWS\b/i);
    const into = part(/\bINTO\s+(?:CORRESPONDING FIELDS OF\s+)?(?:TABLE\s+)?(DATA\(\w+\)|\w+)/i);
    const toTab = /\bINTO\s+(?:CORRESPONDING FIELDS OF\s+)?TABLE\b/i.test(u);
    if (!into) throw new AbapError('SELECT needs a target: INTO TABLE @DATA(itab)', L);
    let rows = ERP.tabRows(from);
    const cols = rows[0] ? Object.keys(rows[0]) : [];
    if (where) rows = rows.filter((r) => { m.tick(L); return m.cond(where, L, r); });
    const agg = /^(COUNT|SUM|AVG|MIN|MAX)\(\s*(\*|\w+)\s*\)(?:\s+AS\s+(\w+))?$/i;
    const fs = list.trim() === '*' ? null : (list.includes(',') ? commas(list) : list.split(/\s+(?![^(]*\))/)).map((x) => x.trim()).filter(Boolean);
    const calc = (rs) => Object.fromEntries(fs.map((f) => { const a = agg.exec(f.replace(/\s+/g, ' ')); if (!a) { const [n, al] = f.split(/\s+AS\s+/i); const N = n.toUpperCase(); if (cols.length && !cols.includes(N)) throw new AbapError(`Table ${from} has no field ${N}`, L); return [(al || N).toUpperCase(), rs[0] ? rs[0][N] : '']; } const F = a[2].toUpperCase(); const v = rs.map((r) => num(r[F])); const o = a[1].toUpperCase(); return [(a[3] || `${o}_${F === '*' ? 'ROWS' : F}`).toUpperCase(), o === 'COUNT' ? rs.length : o === 'SUM' ? ERP.r2(v.reduce((p, q) => p + q, 0)) : o === 'AVG' ? (v.length ? v.reduce((p, q) => p + q, 0) / v.length : 0) : v.length ? (o === 'MIN' ? Math.min(...v) : Math.max(...v)) : 0]; }));
    if (fs && (group || fs.some((f) => agg.test(f.replace(/\s+/g, ' '))))) {
      if (group) { const gk = group.split(/[\s,]+/).filter(Boolean).map((x) => x.toUpperCase()); const mm = new Map(); rows.forEach((r) => { const k = gk.map((q) => r[q]).join('|'); if (!mm.has(k)) mm.set(k, []); mm.get(k).push(r); }); rows = [...mm.values()].map(calc); } else { rows = [calc(rows)]; }
    } else if (fs) {
      const F = fs.map((x) => { const [n, al] = x.split(/\s+AS\s+/i); const N = n.toUpperCase(); if (cols.length && !cols.includes(N)) throw new AbapError(`Table ${from} has no field ${N}`, L); return [N, (al || N).toUpperCase()]; });
      if (order) rows = sorter(rows, order);
      rows = rows.map((r) => Object.fromEntries(F.map(([n, a]) => [a, r[n]])));
    } else rows = rows.map((r) => ({ ...r }));
    if (order && !(fs && !group)) rows = sorter(rows, order);
    if (upto) rows = rows.slice(0, num(m.eval(upto, L)));
    m.sy.DBCNT = rows.length;
    m.sy.SUBRC = rows.length ? 0 : 4;
    const oneV = fs && fs.length === 1;
    if (toTab) m.set(into, rows, L);
    else if (rows.length) m.set(into, oneV && (typeof m.vars[into.toUpperCase()] !== 'object' || /^DATA\(/i.test(into)) ? Object.values(rows[0])[0] : rows[0], L);
    else if (/^DATA\(/i.test(into)) m.set(into, oneV ? '' : {}, L);
    if (!toTab && !single && !group && !fs) m.sy.SUBRC = rows.length ? 0 : 4;
  }
  function sorter(rows, order) { const ks = []; order.split(/[\s,]+/).filter(Boolean).forEach((w) => { if (/^(ASCENDING|DESCENDING)$/i.test(w)) ks[ks.length - 1].d = /^D/i.test(w) ? -1 : 1; else ks.push({ f: w.toUpperCase(), d: 1 }); }); return rows.slice().sort((a, b) => { for (const k of ks) { const c = cmp(a[k.f], b[k.f]); if (c) return c * k.d; } return 0; }); }

  ERP.abap = function (src) {
    const m = Machine();
    try {
      const tree = parse(split(src));
      tree.filter((s) => s.op === 'FORM').forEach((s) => { m.forms[s.t.split(' ')[1].toUpperCase()] = s.b; });
      exec(tree, m);
      m.flush();
      return { ok: true, out: m.out, steps: m.steps };
    } catch (e) {
      m.flush();
      if (!(e instanceof AbapError)) { if (e instanceof RangeError || e instanceof TypeError || e instanceof SyntaxError) return { ok: false, out: m.out, msg: 'This statement could not be run. Check its spelling against the examples.', line: 0 }; throw e; }
      return { ok: false, out: m.out, msg: e.message, line: e.line };
    }
  };

  ERP.abapSamples = [
    ['Hello, table', `REPORT z_hello.

* Read the material master and list it
SELECT matnr, mtart, meins FROM mara
  WHERE mtart = 'ROH'
  ORDER BY matnr
  INTO TABLE @DATA(lt_mara).

WRITE: / |Materials found: { lines( lt_mara ) }|.
ULINE.

LOOP AT lt_mara INTO DATA(ls_mara).
  WRITE: / ls_mara-matnr, ls_mara-meins.
ENDLOOP.`],
    ['Open purchase orders', `REPORT z_open_po.

* Order items that are not fully delivered, with vendor name
DATA lv_total TYPE p.

SELECT * FROM ekpo
  WHERE elikz = '' AND loekz = ''
  INTO TABLE @DATA(lt_ekpo).

LOOP AT lt_ekpo INTO DATA(ls_ekpo).
  SELECT SINGLE * FROM ekko
    WHERE ebeln = @ls_ekpo-ebeln
    INTO @DATA(ls_ekko).
  CHECK ls_ekko-bstyp = 'F'.
  SELECT SINGLE name1 FROM lfa1
    WHERE lifnr = @ls_ekko-lifnr
    INTO @DATA(lv_name).
  WRITE: / |{ ls_ekpo-ebeln } { ls_ekpo-matnr WIDTH = 10 } { ls_ekpo-menge WIDTH = 8 } { lv_name }|.
  lv_total = lv_total + ls_ekpo-netwr.
ENDLOOP.

ULINE.
WRITE: / 'Open value:', lv_total.`],
    ['Totals with GROUP BY', `REPORT z_sales_by_customer.

SELECT kunrg, COUNT(*) AS bills, SUM( netwr ) AS net
  FROM vbrk
  GROUP BY kunrg
  ORDER BY net DESCENDING
  INTO TABLE @DATA(lt_sum).

LOOP AT lt_sum INTO DATA(ls_sum).
  SELECT SINGLE name1 FROM kna1
    WHERE kunnr = @ls_sum-kunrg
    INTO @DATA(lv_name).
  WRITE: / |{ lv_name WIDTH = 28 } { ls_sum-bills } bills, { ls_sum-net DECIMALS = 2 } INR|.
ENDLOOP.`],
    ['Conditions and loops', `REPORT z_stock_check.

* Compare stock with the reorder point
DATA: lv_low TYPE i,
      lv_txt TYPE string.

SELECT * FROM marc
  WHERE werks = '1100' AND dismm = 'VB'
  INTO TABLE @DATA(lt_marc).

LOOP AT lt_marc INTO DATA(ls_marc).
  SELECT SINGLE lbkum FROM mbew
    WHERE matnr = @ls_marc-matnr AND bwkey = '1100'
    INTO @DATA(lv_stock).
  IF lv_stock < ls_marc-minbe.
    lv_txt = 'ORDER NOW'.
    lv_low = lv_low + 1.
  ELSEIF lv_stock < ls_marc-minbe * 2.
    lv_txt = 'getting low'.
  ELSE.
    lv_txt = 'fine'.
  ENDIF.
  WRITE: / ls_marc-matnr, lv_stock, 'of', ls_marc-minbe, lv_txt.
ENDLOOP.

SKIP.
WRITE: / 'Below reorder point:', lv_low.`],
  ];
})(window);
