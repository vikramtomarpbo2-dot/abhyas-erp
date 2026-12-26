/* Abhyas ERP - core
 * The in-browser client database, units of work with rollback, number ranges,
 * fiscal calendar, and the FI / CO document engine every module posts through.
 */
(function (g) {
  'use strict';
  const ERP = (g.ERP = g.ERP || {});
  ERP.VERSION = '1.0.0';
  ERP.STORE = 'abhyas-erp-client-1';

  /* ---------- numbers and dates ---------- */
  const r2 = (x) => {
    const n = +x || 0;
    const v = Math.round((n + (n < 0 ? -1e-9 : 1e-9)) * 100) / 100;
    return v === 0 ? 0 : v;
  };
  const r3 = (x) => {
    const v = Math.round((+x || 0) * 1000) / 1000;
    return v === 0 ? 0 : v;
  };
  const pad = (n, l) => String(n).padStart(l, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;
  const parse = (s) => {
    const [y, m, d] = String(s).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const addDays = (s, n) => {
    const d = parse(s);
    d.setDate(d.getDate() + n);
    return iso(d);
  };
  const addMonths = (s, n) => {
    const d = parse(s);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return iso(d);
  };
  const monthEnd = (s) => {
    const d = parse(s);
    return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  };
  const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
  const fdate = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('.') : '');
  const fnum = (x, d = 2) =>
    Number(x || 0).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fqty = (x) => Number(x || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

  /* Fiscal year variant V3: April is period 1 */
  const period = (s) => {
    const [y, m] = s.split('-').map(Number);
    return m >= 4 ? { gjahr: y, monat: m - 3 } : { gjahr: y - 1, monat: m + 9 };
  };
  const periodStart = (gjahr, monat) => {
    const m = monat <= 9 ? monat + 3 : monat - 9;
    return `${monat <= 9 ? gjahr : gjahr + 1}-${pad(m, 2)}-01`;
  };

  Object.assign(ERP, { r2, r3, pad, iso, parse, addDays, addMonths, monthEnd, diffDays, fdate, fnum, fqty, period, periodStart });

  /* ---------- business errors: the message plus how to fix it ---------- */
  class BizError extends Error {
    constructor(msg, fix, tcode) {
      super(msg);
      this.fix = fix || '';
      this.tcode = tcode || '';
    }
  }
  const fail = (msg, fix, tcode) => {
    throw new BizError(msg, fix, tcode);
  };
  ERP.BizError = BizError;
  ERP.fail = fail;

  /* ---------- tables ---------- */
  ERP.db = null;
  const T = (n) => ERP.db.T[n] || (ERP.db.T[n] = []);
  const matcher = (q) => {
    if (typeof q === 'function') return q;
    const ks = Object.keys(q);
    return (r) => ks.every((k) => r[k] === q[k]);
  };
  const sel = (n, q) => (q ? T(n).filter(matcher(q)) : T(n).slice());
  const one = (n, q) => T(n).find(matcher(q)) || null;

  let luw = null; // the open unit of work
  const ins = (n, row) => {
    T(n).push(row);
    if (luw) {
      luw.undo.push(() => {
        const a = T(n);
        a.splice(a.indexOf(row), 1);
      });
      luw.trace.push({ op: 'I', t: n, row });
    }
    return row;
  };
  const upd = (n, row, ch) => {
    const old = {};
    let any = false;
    for (const k in ch) {
      if (row[k] !== ch[k]) {
        old[k] = row[k];
        any = true;
      }
    }
    if (!any) return row;
    Object.assign(row, ch);
    if (luw) {
      luw.undo.push(() => {
        for (const k in old) {
          if (old[k] === undefined) delete row[k];
          else row[k] = old[k];
        }
      });
      const nw = {};
      for (const k in old) nw[k] = ch[k];
      luw.trace.push({ op: 'U', t: n, row, old, nw });
    }
    return row;
  };
  const del = (n, row) => {
    const a = T(n);
    const i = a.indexOf(row);
    if (i < 0) return;
    a.splice(i, 1);
    if (luw) {
      luw.undo.push(() => a.splice(i, 0, row));
      luw.trace.push({ op: 'D', t: n, row });
    }
  };
  const cfg = () => ERP.db.cfg;
  const setCfg = (ch) => {
    const c = ERP.db.cfg;
    const old = {};
    for (const k in ch) old[k] = c[k];
    Object.assign(c, ch);
    if (luw) luw.undo.push(() => Object.assign(c, old));
  };
  Object.assign(ERP, { T, sel, one, ins, upd, del, cfg, setCfg });

  /* ---------- number ranges ---------- */
  ERP.NR = {
    EBAN: 10000000, RFQ: 6000000000, EKKO: 4500000000, MM_GR: 5000000000, MM_GI: 4900000000, INVDOC: 100000000, RBKP: 5105600000,
    INFREC: 5300000000, RESB: 1000, VBAK_QT: 20000000, VBAK_OR: 1000, VBAK_RE: 60000000, LIKP: 80000000, VBRK: 90000000,
    FI_SA: 100000000, FI_KR: 1900000000, FI_KZ: 1500000000, FI_DR: 1800000000, FI_DZ: 1400000000, FI_WE: 5000000000,
    FI_WA: 4900000000, FI_RE: 5100000000, FI_RV: 9000000000, FI_AF: 300000000, FI_AA: 310000000, FI_PY: 200000000,
    CO: 700000000, COS: 800000000, AUFK_PP: 1000000, AUFK_IO: 500000, AUFK_PM: 4000000, PLAF: 20000, KONV: 1, KNUMH: 1,
    QALS_01: 1000000000, QALS_04: 4000000000, QALS_89: 8900000000, QMEL_Q: 200000000, QMEL_M: 10000000, MPLA: 300, RUECK: 100,
    STLNR: 100, PLNNR: 50000000, ANLN_2000: 200000, ANLN_3000: 300000, ANLN_3100: 310000, ANLN_3200: 320000, ANLN_4000: 400000,
    EQUI: 10000000, LTAK: 0, LTBK: 0, LQUA: 0, PERNR: 1000, KEKO: 100000, JOB: 0, HRP: 50000000, LIFNR: 100000, KUNNR: 200000, IMRG: 0, SEQ: 0,
  };
  const nr = (k) => {
    const n = ERP.db.nr;
    if (n[k] === undefined) n[k] = ERP.NR[k] !== undefined ? ERP.NR[k] : 0;
    n[k]++;
    if (luw) luw.undo.push(() => n[k]--);
    return String(n[k]);
  };
  ERP.nr = nr;

  /* ---------- unit of work ---------- */
  const emit = (type, data) => {
    if (luw) luw.events.push({ type, ...data });
    else if (!ERP.quiet) fire({ type, ...data });
  };
  const listeners = [];
  const fire = (e) => listeners.forEach((f) => f(e));
  ERP.on = (f) => listeners.push(f);
  ERP.emit = emit;
  ERP.traces = []; // newest first, this browser session only

  /** Run fn as one all-or-nothing posting. */
  ERP.run = function (label, fn, meta) {
    if (luw) return { ok: true, res: fn() };
    luw = { label, undo: [], trace: [], events: [], at: Date.now(), tcode: (meta && meta.tcode) || '' };
    let res;
    try {
      res = fn();
    } catch (e) {
      const u = luw.undo;
      luw = null;
      for (let i = u.length - 1; i >= 0; i--) u[i]();
      if (e instanceof BizError) return { ok: false, msg: e.message, fix: e.fix, tcode: e.tcode };
      throw e;
    }
    const l = luw;
    luw = null;
    delete l.undo;
    l.res = res;
    if (l.trace.length) {
      ERP.traces.unshift(l);
      if (ERP.traces.length > 40) ERP.traces.pop();
    }
    if (!ERP.quiet) {
      ERP.save();
      l.events.forEach(fire);
    }
    return { ok: true, res, luw: l };
  };

  /** Post, look, and undo everything: what the Simulate buttons use. */
  ERP.simulate = function (fn) {
    luw = { label: '', undo: [], trace: [], events: [] };
    let out;
    try { fn(); out = { ok: true, trace: luw.trace.slice() }; } catch (e) { if (!(e instanceof BizError)) { luw = null; throw e; } out = { ok: false, msg: e.message, fix: e.fix, tcode: e.tcode }; }
    const u = luw.undo;
    luw = null;
    for (let i = u.length - 1; i >= 0; i--) u[i]();
    return out;
  };

  /* ---------- persistence ---------- */
  ERP.save = function () {
    if (ERP.quiet) return;
    try {
      g.localStorage.setItem(ERP.STORE, JSON.stringify(ERP.db));
      ERP.saveFailed = false;
    } catch (e) {
      ERP.saveFailed = true;
    }
  };
  ERP.load = function () {
    try {
      const s = g.localStorage.getItem(ERP.STORE);
      if (s) {
        const d = JSON.parse(s);
        if (d && d.T && d.v === 1) {
          ERP.db = d;
          return true;
        }
      }
    } catch (e) { /* storage blocked: run in memory */ }
    return false;
  };
  ERP.boot = function () {
    if (!ERP.load()) ERP.reset();
  };
  ERP.reset = function (keepLearning) {
    const learn = keepLearning && ERP.db ? ERP.db.learn : null;
    ERP.db = { v: 1, T: {}, nr: {}, cfg: {}, today: '', learn: { m: {}, q: {}, runs: {} }, user: 'LEARNER', recent: [], ui: (ERP.db && ERP.db.ui) || {} };
    ERP.quiet = true;
    ERP.traces = [];
    try {
      ERP.seed();
    } finally {
      ERP.quiet = false;
    }
    if (learn) ERP.db.learn = learn;
    ERP.traces = [];
    ERP.save();
  };

  /* The business date follows the calendar, and can be moved ahead to practise month-end. */
  const today = () => {
    const real = iso(new Date());
    const d = ERP.db && ERP.db.today;
    return ERP.quiet && d ? d : d && d > real ? d : real;
  };
  ERP.today = today;

  /* ---------- master data readers ---------- */
  const matText = (m) => { const r = one('MAKT', { MATNR: m }); return r ? r.MAKTX : ''; };
  const glText = (a) => { const r = one('SKA1', { SAKNR: a }); return r ? r.TXT50 : ''; };
  const vendText = (v) => { const r = one('LFA1', { LIFNR: v }); return r ? r.NAME1 : ''; };
  const custText = (v) => { const r = one('KNA1', { KUNNR: v }); return r ? r.NAME1 : ''; };
  const ccText = (v) => { const r = one('CSKS', { KOSTL: v }); return r ? r.KTEXT : ''; };
  const termDays = (z) => { const r = one('T052', { ZTERM: z }); return r ? r.ZTAG1 : 0; };
  Object.assign(ERP, { matText, glText, vendText, custText, ccText, termDays });

  /* ---------- FI ---------- */
  ERP.checkPeriod = function (budat) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(budat || '')) fail('Enter a valid posting date');
    const p = period(budat);
    const v = one('T001B', { BUKRS: '1000' });
    if (v) {
      const x = p.gjahr * 100 + p.monat;
      if (x < v.FRYE1 * 100 + v.FRPE1 || x > v.TOYE1 * 100 + v.TOPE1)
        fail(`Posting period ${pad(p.monat, 3)} ${p.gjahr} is not open`, `The posting date ${fdate(budat)} falls in a closed period. Open the period, or use a date inside the open range.`, 'OB52');
    }
    return p;
  };

  const BSCHL = { S: ['40', '50'], D: ['01', '11'], K: ['21', '31'], A: ['70', '75'], M: ['89', '99'] };

  /** Tell which controlling object a line belongs to. */
  const objOf = (l) =>
    l.posid ? 'PR' + l.posid : l.aufnr ? 'OR' + l.aufnr : l.kostl ? 'KS' + l.kostl : l.paobj ? 'EO' + l.paobj : '';
  ERP.objText = (o) => {
    if (!o) return '';
    const k = o.slice(2);
    if (o.startsWith('KS')) return `Cost centre ${k} ${ccText(k)}`;
    if (o.startsWith('OR')) { const a = one('AUFK', { AUFNR: k }); return `Order ${k} ${a ? a.KTEXT : ''}`; }
    if (o.startsWith('PR')) { const a = one('PRPS', { POSID: k }); return `WBS ${k} ${a ? a.POST1 : ''}`; }
    return `Profitability segment ${k}`;
  };
  const prctrOf = (l) => {
    if (l.prctr) return l.prctr;
    if (l.kostl) { const c = one('CSKS', { KOSTL: l.kostl }); if (c) return c.PRCTR; }
    if (l.aufnr) { const a = one('AUFK', { AUFNR: l.aufnr }); if (a && a.PRCTR) return a.PRCTR; }
    if (l.posid) { const a = one('PRPS', { POSID: l.posid }); if (a && a.PRCTR) return a.PRCTR; }
    if (l.matnr) { const m = one('MARC', { MATNR: l.matnr }); if (m && m.PRCTR) return m.PRCTR; }
    return 'P900';
  };

  /**
   * Post one FI document. Every module ends up here.
   * d = {blart, budat, bldat, xblnr, bktxt, awtyp, awkey, tcode, lines:[{koart, shkzg, hkont, dmbtr, ...}]}
   */
  ERP.postFI = function (d) {
    const budat = d.budat || today();
    const p = ERP.checkPeriod(budat);
    const lines = [];
    d.lines.forEach((l) => {
      let amt = r2(l.dmbtr);
      if (!amt) return;
      let sh = l.shkzg;
      if (amt < 0) { amt = -amt; sh = sh === 'S' ? 'H' : 'S'; }
      lines.push({ ...l, dmbtr: amt, shkzg: sh });
    });
    if (lines.length < 2) fail('A document needs at least one debit and one credit line', 'Enter both sides of the entry before posting.');
    const dr = r2(lines.filter((l) => l.shkzg === 'S').reduce((a, l) => a + l.dmbtr, 0));
    const cr = r2(lines.filter((l) => l.shkzg === 'H').reduce((a, l) => a + l.dmbtr, 0));
    if (dr !== cr) fail(`Debits ${fnum(dr)} and credits ${fnum(cr)} do not balance. Difference ${fnum(dr - cr)}`, 'Every journal entry must balance to zero. Correct an amount or add the missing line.');
    const blart = d.blart || 'SA';
    const belnr = d.belnr || nr('FI_' + ({ KR: 'KR', KG: 'KR', KZ: 'KZ', DR: 'DR', DG: 'DR', DZ: 'DZ', WE: 'WE', WA: 'WA', WL: 'WA', RE: 'RE', RV: 'RV', AF: 'AF', AA: 'AA', PY: 'PY' }[blart] || 'SA'));
    ins('BKPF', {
      BUKRS: '1000', BELNR: belnr, GJAHR: p.gjahr, BLART: blart, BLDAT: d.bldat || budat, BUDAT: budat, MONAT: p.monat, CPUDT: today(),
      USNAM: ERP.db.user, TCODE: d.tcode || '', XBLNR: d.xblnr || '', BKTXT: d.bktxt || '', WAERS: 'INR', AWTYP: d.awtyp || 'BKPF', AWKEY: d.awkey || belnr, STBLG: '',
    });
    const coLines = [];
    lines.forEach((l, i) => {
      const a = one('SKA1', { SAKNR: l.hkont });
      if (!a) fail(`G/L account ${l.hkont || '(blank)'} does not exist in the chart of accounts`, 'Pick an account with the value help, or create it.', 'FS00');
      const ko = l.koart || 'S';
      if (a.MITKZ && ko === 'S') fail(`Account ${a.SAKNR} is a reconciliation account and cannot be posted directly`, `It is fed by the ${a.MITKZ === 'K' ? 'vendor' : a.MITKZ === 'D' ? 'customer' : 'asset'} subledger. Post to the ${a.MITKZ === 'K' ? 'vendor' : a.MITKZ === 'D' ? 'customer' : 'asset'} instead.`, a.MITKZ === 'K' ? 'FB60' : a.MITKZ === 'D' ? 'FB70' : 'F-90');
      if (a.XSPEB) fail(`Account ${a.SAKNR} is blocked for posting`, 'Unblock it in the account master.', 'FS00');
      if (['1', '11', '12', '22'].includes(a.KATYP)) {
        if (!objOf(l)) {
          const def = one('TKA3A', { KSTAR: a.SAKNR });
          if (def) l.kostl = def.KOSTL;
          else fail(`Account ${a.SAKNR} ${a.TXT50} needs a cost object`, 'It is a cost element, so Controlling must know who bears the cost. Enter a cost centre, order or WBS element on this line.');
        }
        if (l.kostl) {
          const cc = one('CSKS', { KOSTL: l.kostl });
          if (!cc) fail(`Cost centre ${l.kostl} does not exist`, 'Pick one with the value help, or create it.', 'KS01');
        }
        if (l.aufnr) {
          const o = one('AUFK', { AUFNR: l.aufnr });
          if (!o) fail(`Order ${l.aufnr} does not exist`);
          if (o.STAT === 'CRTD') fail(`Order ${l.aufnr} is not released`, 'Costs can be posted only after the order is released.', o.AUTYP === '10' ? 'CO02' : o.AUTYP === '30' ? 'IW32' : 'KO02');
          if (o.STAT === 'CLSD') fail(`Order ${l.aufnr} is closed`, 'A closed order takes no more costs.');
        }
        if (l.posid) {
          const w = one('PRPS', { POSID: l.posid });
          if (!w) fail(`WBS element ${l.posid} does not exist`);
          if (w.STAT === 'CRTD') fail(`WBS element ${l.posid} is not released`, 'Release it in the project builder first.', 'CJ20N');
          if (!d.noBudget && l.shkzg === 'S' && !l.ebeln && ERP.ps) ERP.ps.checkBudget(l.posid, l.dmbtr);
        }
        coLines.push({ kstar: a.SAKNR, objnr: objOf(l), amt: l.shkzg === 'S' ? l.dmbtr : -l.dmbtr, qty: l.menge ? (l.shkzg === 'S' ? l.menge : -l.menge) : 0, meinh: l.meins || '', txt: l.sgtxt || '' , matnr: l.matnr || '' });
      }
      ins('BSEG', {
        BUKRS: '1000', BELNR: belnr, GJAHR: p.gjahr, BUZEI: i + 1, BSCHL: l.bschl || BSCHL[ko][l.shkzg === 'S' ? 0 : 1], KOART: ko, SHKZG: l.shkzg, HKONT: l.hkont,
        DMBTR: l.dmbtr, KUNNR: l.kunnr || '', LIFNR: l.lifnr || '', ANLN1: l.anln1 || '', MATNR: l.matnr || '', WERKS: l.werks || '', MENGE: l.menge || 0, MEINS: l.meins || '',
        KOSTL: l.kostl || '', AUFNR: l.aufnr || '', PS_PSP_PNR: l.posid || '', PRCTR: prctrOf(l), SGTXT: l.sgtxt || '', ZUONR: l.zuonr || '', MWSKZ: l.mwskz || '',
        ZTERM: l.zterm || '', ZFBDT: l.zfbdt || (ko === 'D' || ko === 'K' ? d.bldat || budat : ''), ZLSPR: l.zlspr || '', EBELN: l.ebeln || '', EBELP: l.ebelp || '', REBZG: l.rebzg || '', AUGBL: '', AUGDT: '',
      });
    });
    if (coLines.length) {
      const cb = nr('CO');
      coLines.forEach((c, i) => ins('COEP', {
        KOKRS: '1000', BELNR: cb, BUZEI: i + 1, GJAHR: p.gjahr, PERIO: p.monat, BUDAT: budat, KSTAR: c.kstar, OBJNR: c.objnr, WRTTP: '04', VRGNG: 'COIN',
        WKGBTR: r2(c.amt), MBGBTR: r3(c.qty), MEINH: c.meinh, MATNR: c.matnr, PAROB: '', SGTXT: c.txt, REFBN: belnr,
      }));
    }
    emit('FI', { belnr, gjahr: p.gjahr, blart, dr, lines });
    return { belnr, gjahr: p.gjahr };
  };

  /** CO-only document (activity allocation, reposting, assessment, settlement). Lines must net to zero. */
  ERP.postCO = function (d) {
    const budat = d.budat || today();
    const p = ERP.checkPeriod(budat);
    const sum = r2(d.lines.reduce((a, l) => a + r2(l.amt), 0));
    if (sum !== 0) fail(`Controlling document does not balance (${fnum(sum)})`);
    const belnr = nr('COS');
    d.lines.filter((l) => r2(l.amt) || l.qty).forEach((l, i) => ins('COEP', {
      KOKRS: '1000', BELNR: belnr, BUZEI: i + 1, GJAHR: p.gjahr, PERIO: p.monat, BUDAT: budat, KSTAR: l.kstar, OBJNR: l.objnr, WRTTP: '04', VRGNG: d.vrgng,
      WKGBTR: r2(l.amt), MBGBTR: r3(l.qty || 0), MEINH: l.meinh || '', MATNR: '', PAROB: l.parob || '', SGTXT: l.txt || d.txt || '', REFBN: '',
    }));
    emit('CO', { belnr, vrgng: d.vrgng });
    return belnr;
  };

  /** Mirror an FI document with sides swapped. */
  ERP.mirrorFI = function (belnr, gjahr, o) {
    const h = one('BKPF', { BELNR: belnr, GJAHR: gjahr });
    if (!h) fail(`Document ${belnr} does not exist in fiscal year ${gjahr}`);
    if (h.STBLG) fail(`Document ${belnr} has already been reversed with ${h.STBLG}`);
    const ls = sel('BSEG', { BELNR: belnr, GJAHR: gjahr });
    if (ls.some((l) => l.AUGBL)) fail(`Document ${belnr} contains cleared items`, 'Reset the clearing first: reverse the payment that cleared it, then try again.', 'FB08');
    const res = ERP.postFI({
      blart: o.blart || h.BLART, budat: o.budat, bldat: h.BLDAT, xblnr: h.XBLNR, bktxt: o.bktxt || `Reversal of ${belnr}`, awtyp: o.awtyp || h.AWTYP, awkey: o.awkey, tcode: o.tcode, noBudget: true,
      lines: ls.map((l) => ({
        koart: l.KOART, shkzg: l.SHKZG === 'S' ? 'H' : 'S', bschl: o.keepKeys ? l.BSCHL : undefined, hkont: l.HKONT, dmbtr: l.DMBTR, kunnr: l.KUNNR, lifnr: l.LIFNR, anln1: l.ANLN1, matnr: l.MATNR, werks: l.WERKS,
        menge: l.MENGE, meins: l.MEINS, kostl: l.AUFNR || l.PS_PSP_PNR ? '' : l.KOSTL, aufnr: l.AUFNR, posid: l.PS_PSP_PNR, prctr: l.PRCTR, sgtxt: `Reversal ${belnr}`, zuonr: l.ZUONR, mwskz: l.MWSKZ, ebeln: l.EBELN, ebelp: l.EBELP,
        paobj: ERP.one('COEP', { REFBN: belnr, KSTAR: l.HKONT }) && (ERP.one('COEP', { REFBN: belnr, KSTAR: l.HKONT }).OBJNR || '').startsWith('EO') ? ERP.one('COEP', { REFBN: belnr, KSTAR: l.HKONT }).OBJNR.slice(2) : '',
      })),
    });
    upd('BKPF', h, { STBLG: res.belnr });
    upd('BKPF', one('BKPF', { BELNR: res.belnr, GJAHR: res.gjahr }), { STBLG: belnr });
    // the pair clears itself in the subledger
    const pair = sel('BSEG', (b) => (b.BELNR === belnr && b.GJAHR === gjahr) || (b.BELNR === res.belnr && b.GJAHR === res.gjahr)).filter((b) => b.KOART === 'D' || b.KOART === 'K');
    pair.forEach((b) => upd('BSEG', b, { AUGBL: res.belnr, AUGDT: o.budat || today() }));
    return res;
  };

  /** FB08 */
  ERP.reverseFI = function (belnr, gjahr, budat, reason) {
    const h = one('BKPF', { BELNR: belnr, GJAHR: +gjahr });
    if (!h) fail(`Document ${belnr} does not exist in fiscal year ${gjahr}`, 'Check the number and the fiscal year. India uses April to March.', 'FB03');
    const src = { MKPF: ['Inventory Management', 'MBST'], RMRP: ['Invoice Verification', 'MR8M'], VBRK: ['Billing', 'VF11'], AMDP: ['the depreciation run', 'AFAB'], HRPAY: ['Payroll', 'PC00_M40_CALC'], AUAK: ['order settlement', 'KO88'] }[h.AWTYP];
    if (src) fail(`Document ${belnr} was created by ${src[0]} and cannot be reversed in FI`, `Reverse the source document in ${src[1]}. FI follows automatically, so both sides stay in step.`, src[1]);
    // a payment: release what it cleared
    const cleared = sel('BSEG', (b) => b.AUGBL === belnr);
    cleared.forEach((b) => upd('BSEG', b, { AUGBL: '', AUGDT: '' }));
    const r = ERP.mirrorFI(belnr, +gjahr, { budat: budat || today(), tcode: 'FB08', bktxt: reason ? `Reversal: ${reason}` : undefined });
    emit('FI_REVERSED', { belnr, by: r.belnr });
    return r;
  };

  /* ---------- open items ---------- */
  ERP.dueDate = (b) => addDays(b.ZFBDT || b.BUDAT, termDays(b.ZTERM));
  /** Open items of a subledger. koart K or D. */
  ERP.openItems = function (koart, partner, keyDate) {
    const k = koart === 'K' ? 'LIFNR' : 'KUNNR';
    return sel('BSEG', (b) => b.KOART === koart && (!partner || b[k] === partner) && !b.AUGBL).map((b) => {
      const h = one('BKPF', { BELNR: b.BELNR, GJAHR: b.GJAHR });
      const s = b.SHKZG === 'S' ? 1 : -1;
      return { b, h, partner: b[k], amt: r2(koart === 'K' ? -s * b.DMBTR : s * b.DMBTR), due: addDays(b.ZFBDT || h.BLDAT, termDays(b.ZTERM)) };
    }).filter((x) => !keyDate || x.h.BUDAT <= keyDate);
  };
  ERP.glBalance = (acct, upto, from) => {
    let v = 0;
    const hs = {};
    T('BSEG').forEach((b) => {
      if (b.HKONT !== acct) return;
      if (upto || from) {
        const k = b.BELNR + b.GJAHR;
        const h = hs[k] || (hs[k] = one('BKPF', { BELNR: b.BELNR, GJAHR: b.GJAHR }));
        if ((upto && h.BUDAT > upto) || (from && h.BUDAT < from)) return;
      }
      v += b.SHKZG === 'S' ? b.DMBTR : -b.DMBTR;
    });
    return r2(v);
  };

  /* ---------- tax (India GST: split by whether both parties sit in the same state) ---------- */
  ERP.taxLines = function (base, code, regio, dir) {
    const c = one('T007A', { MWSKZ: code });
    if (!c) fail(`Tax code ${code || '(blank)'} is not defined`, 'Pick a tax code with the value help.');
    if (!c.KBETR) return [];
    const local = regio === 'MH';
    const acc = dir === 'V' ? { c: '140000', s: '140100', i: '140200' } : { c: '230000', s: '230100', i: '230200' };
    const tot = r2((base * c.KBETR) / 100);
    if (!local) return [{ hkont: acc.i, amt: tot, kschl: 'JOIG', rate: c.KBETR }];
    const half = r2(tot / 2);
    return [{ hkont: acc.c, amt: half, kschl: 'JOCG', rate: c.KBETR / 2 }, { hkont: acc.s, amt: r2(tot - half), kschl: 'JOSG', rate: c.KBETR / 2 }];
  };

  /* ---------- automatic account determination (what OBYC maintains) ---------- */
  ERP.accDet = function (ktosl, komok, bklas) {
    const r = one('T030', (x) => x.KTOSL === ktosl && (x.KOMOK || '') === (komok || '') && (!x.BKLAS || x.BKLAS === bklas));
    if (!r || !r.KONTS) fail(`Account determination for ${ktosl} ${komok || ''} ${bklas || ''} is not maintained`, 'Stock postings pick their G/L accounts from this table. Add the missing entry.', 'OBYC');
    return r.KONTS;
  };

  /* ---------- FI entry transactions ---------- */
  const fi = (ERP.fi = {});

  /** FB50 */
  fi.journal = function (s) {
    const lines = (s.items || []).filter((l) => l.hkont || l.dmbtr);
    lines.forEach((l, i) => { if (!l.hkont) fail(`Line ${i + 1}: enter a G/L account`); if (!(+l.dmbtr > 0)) fail(`Line ${i + 1}: enter an amount`); });
    const r = ERP.postFI({ blart: s.blart || 'SA', budat: s.budat, bldat: s.bldat, xblnr: s.xblnr, bktxt: s.bktxt, tcode: s.tcode || 'FB50', lines: lines.map((l) => ({ ...l, koart: 'S', dmbtr: +l.dmbtr })) });
    emit('JOURNAL', { belnr: r.belnr, items: lines });
    return r;
  };

  /** FB60 vendor invoice / FB70 customer invoice (amounts per line are net, tax added on top) */
  fi.partnerInvoice = function (s) {
    const V = s.koart === 'K';
    const partner = V ? one('LFA1', { LIFNR: s.partner }) : one('KNA1', { KUNNR: s.partner });
    if (!partner) fail(`${V ? 'Vendor' : 'Customer'} ${s.partner || '(blank)'} does not exist`, 'Pick one with the value help, or create a business partner.', 'BP');
    const cc = V ? one('LFB1', { LIFNR: s.partner }) : one('KNB1', { KUNNR: s.partner });
    if (!(+s.gross > 0)) fail('Enter the gross amount', 'The gross amount includes tax. The system compares it with the lines you enter.');
    if (V && s.xblnr && !s.credit) {
      const dup = T('BKPF').find((h) => h.XBLNR === s.xblnr && !h.STBLG && (h.BLART === 'KR' || h.BLART === 'RE') && sel('BSEG', { BELNR: h.BELNR, GJAHR: h.GJAHR }).some((b) => b.LIFNR === s.partner));
      if (dup) fail(`Invoice ${s.xblnr} from this vendor is already posted as ${dup.BELNR}`, 'The duplicate invoice check compares vendor and reference. Check the reference number.');
    }
    const items = (s.items || []).filter((l) => l.hkont || +l.dmbtr);
    if (!items.length) fail('Enter at least one G/L line');
    const D = V !== !!s.credit ? 'S' : 'H'; // side of the G/L lines
    const O = D === 'S' ? 'H' : 'S';
    const lines = [];
    const tax = {};
    let net = 0;
    items.forEach((l, i) => {
      if (!l.hkont) fail(`Line ${i + 1}: enter a G/L account`);
      const amt = r2(l.dmbtr);
      if (!(amt > 0)) fail(`Line ${i + 1}: enter an amount`);
      net += amt;
      const mw = l.mwskz || s.mwskz;
      lines.push({ koart: 'S', shkzg: D, hkont: l.hkont, dmbtr: amt, kostl: l.kostl, aufnr: l.aufnr, posid: l.posid, sgtxt: l.sgtxt || s.bktxt, mwskz: mw, paobj: !V && !l.kostl ? s.partner : '' });
      if (mw) tax[mw] = (tax[mw] || 0) + amt;
    });
    let t = 0;
    Object.entries(tax).forEach(([code, base]) => ERP.taxLines(base, code, partner.REGIO, V ? 'V' : 'A').forEach((x) => { t += x.amt; lines.push({ koart: 'S', shkzg: D, hkont: x.hkont, dmbtr: x.amt, sgtxt: x.kschl, mwskz: code }); }));
    const diff = r2(+s.gross - net - t);
    if (diff !== 0) fail(`Balance is ${fnum(diff)}: gross ${fnum(s.gross)}, lines ${fnum(net)}, tax ${fnum(t)}`, `For these lines the gross amount should be ${fnum(net + t)}.`);
    const blart = V ? (s.credit ? 'KG' : 'KR') : s.credit ? 'DG' : 'DR';
    lines.unshift({ koart: s.koart, shkzg: O, hkont: cc.AKONT, dmbtr: +s.gross, lifnr: V ? s.partner : '', kunnr: V ? '' : s.partner, zterm: s.zterm || cc.ZTERM, zfbdt: s.bldat, sgtxt: s.bktxt });
    const r = ERP.postFI({ blart, budat: s.budat, bldat: s.bldat, xblnr: s.xblnr, bktxt: s.bktxt, tcode: s.tcode, lines });
    emit(V ? 'VENDOR_INVOICE' : 'CUSTOMER_INVOICE', { belnr: r.belnr, partner: s.partner, gross: +s.gross, items });
    return r;
  };

  /** Clear open items with a payment. koart K pays vendors, D receives from customers. picks = [{belnr,gjahr,buzei,pay}] */
  fi.pay = function (s) {
    const V = s.koart === 'K';
    const all = ERP.openItems(s.koart, s.partner);
    const picks = (s.picks || []).filter((p) => +p.pay);
    if (!picks.length) fail('Select at least one open item to pay');
    let total = 0;
    const full = [];
    const part = [];
    picks.forEach((p) => {
      const it = all.find((x) => x.b.BELNR === p.belnr && x.b.GJAHR === p.gjahr && x.b.BUZEI === p.buzei);
      if (!it) fail(`Item ${p.belnr} is no longer open`);
      if (V && it.b.ZLSPR && !s.ignoreBlock) fail(`Invoice ${p.belnr} is blocked for payment`, 'Release the block first.', 'MRBR');
      const amt = r2(p.pay);
      if (Math.abs(amt) > Math.abs(it.amt) + 0.001) fail(`Payment ${fnum(amt)} is more than the open amount ${fnum(it.amt)} on ${p.belnr}`);
      total += amt;
      (amt === it.amt ? full : part).push({ it, amt });
    });
    total = r2(total);
    if (!(total > 0)) fail('The payment total must be greater than zero');
    if (s.amount !== undefined && s.amount !== '' && r2(s.amount) !== total) fail(`Amount ${fnum(s.amount)} differs from the assigned items ${fnum(total)}`, 'Match the bank amount to the items you selected, or enter a partial amount on an item.');
    const cc = V ? one('LFB1', { LIFNR: s.partner }) : one('KNB1', { KUNNR: s.partner });
    const lines = [{ koart: 'S', shkzg: V ? 'H' : 'S', hkont: s.bank || '150000', dmbtr: total, sgtxt: s.text || (V ? 'Outgoing payment' : 'Incoming payment'), zuonr: s.partner }];
    const base = { koart: s.koart, shkzg: V ? 'S' : 'H', bschl: V ? '25' : '15', hkont: cc.AKONT, lifnr: V ? s.partner : '', kunnr: V ? '' : s.partner };
    const fullSum = r2(full.reduce((a, f) => a + f.amt, 0));
    if (fullSum) lines.push({ ...base, dmbtr: fullSum, sgtxt: 'Clears ' + full.map((f) => f.it.b.BELNR).join(', ').slice(0, 60) });
    part.forEach((f) => lines.push({ ...base, dmbtr: f.amt, rebzg: f.it.b.BELNR, sgtxt: `Part payment of ${f.it.b.BELNR}` }));
    const r = ERP.postFI({ blart: V ? 'KZ' : 'DZ', budat: s.budat, bldat: s.bldat, xblnr: s.xblnr, bktxt: s.text, tcode: s.tcode, lines });
    const dt = s.budat || today();
    full.forEach((f) => upd('BSEG', f.it.b, { AUGBL: r.belnr, AUGDT: dt }));
    if (fullSum) { const pl = one('BSEG', (b) => b.BELNR === r.belnr && b.GJAHR === r.gjahr && b.KOART === s.koart && !b.REBZG); upd('BSEG', pl, { AUGBL: r.belnr, AUGDT: dt }); }
    // a part payment that finishes the invoice clears the whole group
    part.forEach((f) => {
      const inv = f.it.b;
      const parts = sel('BSEG', (b) => b.KOART === s.koart && b.REBZG === inv.BELNR && !b.AUGBL && (V ? b.LIFNR : b.KUNNR) === s.partner);
      if (r2(parts.reduce((a, b) => a + b.DMBTR, 0)) === inv.DMBTR) [inv, ...parts].forEach((b) => upd('BSEG', b, { AUGBL: r.belnr, AUGDT: dt }));
    });
    emit(V ? 'VENDOR_PAID' : 'CUSTOMER_PAID', { belnr: r.belnr, partner: s.partner, amount: total });
    return r;
  };

  /** F110 step 1: proposal */
  fi.proposal = function (s) {
    const upto = s.next || addDays(s.run || today(), 7);
    const out = [];
    ERP.openItems('K').forEach((x) => {
      if (s.from && x.partner < s.from) return;
      if (s.to && x.partner > s.to) return;
      const reason = x.b.ZLSPR ? `Blocked for payment (${x.b.ZLSPR})` : x.due >= upto ? `Due ${fdate(x.due)}, after the next run` : '';
      out.push({ ...x, ok: !reason, reason });
    });
    // vendors whose payable items net to a debit are skipped
    const by = {};
    out.filter((x) => x.ok).forEach((x) => (by[x.partner] = r2((by[x.partner] || 0) + x.amt)));
    out.forEach((x) => { if (x.ok && by[x.partner] <= 0) { x.ok = false; x.reason = 'Vendor balance is in debit'; } });
    return out;
  };
  /** F110 step 2: payment run */
  fi.payRun = function (s) {
    const prop = fi.proposal(s).filter((x) => x.ok);
    if (!prop.length) fail('The proposal contains no payable items', 'Nothing is due before the next payment run. Move the next run date further out, or check for payment blocks.');
    const vendors = [...new Set(prop.map((x) => x.partner))];
    const docs = vendors.map((v) => {
      const its = prop.filter((x) => x.partner === v);
      const r = fi.pay({ koart: 'K', partner: v, bank: '150100', budat: s.run, bldat: s.run, text: `Payment run ${s.id || ''}`, tcode: 'F110', picks: its.map((x) => ({ belnr: x.b.BELNR, gjahr: x.b.GJAHR, buzei: x.b.BUZEI, pay: x.amt })) });
      return { partner: v, belnr: r.belnr, gjahr: r.gjahr, amount: r2(its.reduce((a, x) => a + x.amt, 0)), n: its.length };
    });
    const id = s.id || 'RUN' + nr('SEQ');
    docs.forEach((d) => ins('REGUH', { LAUFD: s.run || today(), LAUFI: id, LIFNR: d.partner, VBLNR: d.belnr, RWBTR: d.amount, WAERS: 'INR' }));
    ERP.job(`F110 ${id}`, `${docs.length} payments, ${fnum(docs.reduce((a, d) => a + d.amount, 0))} INR`);
    emit('PAYMENT_RUN', { docs });
    return docs;
  };

  /** Balances for the financial statements */
  fi.trial = function (upto, from) {
    const hs = {};
    T('BKPF').forEach((h) => (hs[h.BELNR + '/' + h.GJAHR] = h));
    const m = {};
    T('BSEG').forEach((b) => {
      const h = hs[b.BELNR + '/' + b.GJAHR];
      if ((upto && h.BUDAT > upto) || (from && h.BUDAT < from)) return;
      const x = m[b.HKONT] || (m[b.HKONT] = { acct: b.HKONT, dr: 0, cr: 0 });
      if (b.SHKZG === 'S') x.dr = r2(x.dr + b.DMBTR); else x.cr = r2(x.cr + b.DMBTR);
    });
    return Object.values(m).sort((a, b) => (a.acct < b.acct ? -1 : 1)).map((x) => ({ ...x, bal: r2(x.dr - x.cr), text: glText(x.acct) }));
  };

  /* ---------- background job log ---------- */
  ERP.job = (name, text) => ins('TBTCO', { JOBNAME: name, JOBCOUNT: nr('JOB'), SDLUNAME: ERP.db.user, STRTDATE: today(), STATUS: 'F', TEXT: text || '' });
})(typeof window !== 'undefined' ? window : globalThis);
