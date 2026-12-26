/* Abhyas ERP - production planning: BOM, routing, product costing, MRP, production orders, variances */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  const { r2, r3, T, sel, one, ins, upd, del, nr, fail, emit, addDays, diffDays, fdate, fqty, cfg } = ERP;
  const today = () => ERP.today();
  const pp = (ERP.pp = {});

  pp.ACT = { SETP: { t: 'Setup', ks: '943300' }, MACH: { t: 'Machine time', ks: '943000' }, LABR: { t: 'Labour time', ks: '943100' }, MAIN: { t: 'Maintenance hours', ks: '943200' } };

  /* ---------- BOM ---------- */
  pp.bom = function (matnr, werks) {
    const l = one('MAST', { MATNR: matnr, WERKS: werks || '1100' });
    return l ? { nr: l.STLNR, h: one('STKO', { STLNR: l.STLNR }), items: sel('STPO', { STLNR: l.STLNR }) } : null;
  };
  pp.createBOM = function (s) {
    const { m } = ERP.mm.need(s.matnr, s.werks);
    if (pp.bom(s.matnr, s.werks)) fail(`A bill of material already exists for ${s.matnr} in plant ${s.werks}`, 'Change it in CS02.', 'CS02');
    const items = (s.items || []).filter((i) => i.idnrk);
    if (!items.length) fail('Enter at least one component');
    const n = nr('STLNR');
    ins('MAST', { MATNR: s.matnr, WERKS: s.werks, STLAN: '1', STLNR: n, STLAL: '1' });
    ins('STKO', { STLNR: n, STLAL: '1', BMENG: +s.bmeng || 1, BMEIN: m.MEINS, STLST: '1', ANDAT: today() });
    pp.saveBOMItems(n, s.matnr, s.werks, items);
    emit('BOM', { matnr: s.matnr, stlnr: n, items });
    return n;
  };
  pp.saveBOMItems = function (n, matnr, werks, items) {
    sel('STPO', { STLNR: n }).forEach((r) => del('STPO', r));
    items.forEach((i, k) => {
      const c = ERP.mm.need(i.idnrk, werks);
      if (i.idnrk === matnr || pp.explode(i.idnrk, werks, 1).some((x) => x.matnr === matnr)) fail(`Component ${i.idnrk} would make the bill of material recursive`, 'A product cannot contain itself, directly or through an assembly.');
      if (!(+i.menge > 0)) fail(`Component ${i.idnrk}: enter a quantity`);
      ins('STPO', { STLNR: n, POSNR: ERP.pad((k + 1) * 10, 4), POSTP: 'L', IDNRK: i.idnrk, MENGE: r3(i.menge), MEINS: c.m.MEINS, AUSCH: +i.ausch || 0 });
    });
  };
  pp.changeBOM = function (matnr, werks, items) {
    const b = pp.bom(matnr, werks);
    if (!b) fail(`No bill of material for ${matnr} in plant ${werks}`, 'Create it first.', 'CS01');
    pp.saveBOMItems(b.nr, matnr, werks, items.filter((i) => i.idnrk));
    emit('BOM_CHANGED', { matnr });
    return b.nr;
  };
  /** Multi-level explosion as a flat list with levels */
  pp.explode = function (matnr, werks, q, lvl, out, path) {
    out = out || [];
    lvl = lvl || 1;
    path = path || [];
    const b = pp.bom(matnr, werks);
    if (!b || path.includes(matnr)) return out;
    b.items.forEach((i) => {
      const need = r3(((q * i.MENGE) / b.h.BMENG) * (1 + i.AUSCH / 100));
      out.push({ lvl, matnr: i.IDNRK, txt: ERP.matText(i.IDNRK), menge: need, meins: i.MEINS, parent: matnr, make: !!pp.bom(i.IDNRK, werks), posnr: i.POSNR });
      pp.explode(i.IDNRK, werks, need, lvl + 1, out, [...path, matnr]);
    });
    return out;
  };
  pp.whereUsed = (matnr) => sel('STPO', { IDNRK: matnr }).map((i) => { const m = one('MAST', { STLNR: i.STLNR }); return { matnr: m.MATNR, werks: m.WERKS, menge: i.MENGE, meins: i.MEINS, stlnr: i.STLNR }; });

  /* ---------- work centres and routings ---------- */
  pp.createWorkCentre = function (s) {
    if (!s.arbpl) fail('Enter a work centre');
    const a = s.arbpl.toUpperCase();
    if (one('CRHD', { ARBPL: a })) fail(`Work centre ${a} already exists`);
    if (!one('CSKS', { KOSTL: s.kostl })) fail('Enter a valid cost centre', 'The work centre charges its hours through this cost centre.');
    if (!(+s.kapaz > 0)) fail('Enter the available hours per day');
    ins('CRHD', { ARBPL: a, WERKS: s.werks || '1100', KTEXT: s.ktext || a, VERWE: '0001', KOSTL: s.kostl, KAPAZ: +s.kapaz, LSTAR: 'SETP,MACH,LABR' });
    emit('WORKCENTRE', { arbpl: a });
    return a;
  };
  pp.routing = function (matnr, werks) {
    const l = one('MAPL', { MATNR: matnr, WERKS: werks || '1100', PLNTY: 'N' });
    return l ? { nr: l.PLNNR, ops: sel('PLPO', { PLNNR: l.PLNNR }).sort((a, b) => (a.VORNR < b.VORNR ? -1 : 1)) } : null;
  };
  pp.createRouting = function (s) {
    ERP.mm.need(s.matnr, s.werks);
    if (pp.routing(s.matnr, s.werks)) fail(`A routing already exists for ${s.matnr} in plant ${s.werks}`);
    const ops = (s.ops || []).filter((o) => o.arbpl || o.ltxa1);
    if (!ops.length) fail('Enter at least one operation');
    const n = nr('PLNNR');
    ins('MAPL', { MATNR: s.matnr, WERKS: s.werks || '1100', PLNTY: 'N', PLNNR: n, PLNAL: '1' });
    ins('PLKO', { PLNTY: 'N', PLNNR: n, PLNAL: '1', WERKS: s.werks || '1100', KTEXT: ERP.matText(s.matnr), STATU: '4', ANDAT: today() });
    ops.forEach((o, i) => {
      if (!one('CRHD', { ARBPL: o.arbpl })) fail(`Operation ${(i + 1) * 10}: work centre ${o.arbpl || '(blank)'} does not exist`, 'Create it in CR01.', 'CR01');
      ins('PLPO', { PLNNR: n, VORNR: ERP.pad((i + 1) * 10, 4), LTXA1: o.ltxa1 || '', ARBPL: o.arbpl, STEUS: 'PP01', BMSCH: 1, VGW01: +o.vgw01 || 0, VGW02: +o.vgw02 || 0, VGW03: +o.vgw03 || 0, VGE01: 'MIN' });
    });
    emit('ROUTING', { matnr: s.matnr, plnnr: n });
    return n;
  };
  pp.rate = function (kostl, lstar) {
    const r = one('COST', { KOSTL: kostl, LSTAR: lstar });
    if (!r) fail(`No activity price for ${lstar} at cost centre ${kostl}`, 'Plan a price per hour, so confirmed hours can be valued.', 'KP26');
    return r.TKG;
  };
  /** Hours for q pieces of one operation */
  pp.hours = (op, q) => ({ SETP: r3(op.VGW01 / 60), MACH: r3((op.VGW02 * q) / 60), LABR: r3((op.VGW03 * q) / 60) });

  /* ---------- product cost estimate ---------- */
  pp.estimate = function (matnr, werks, lot) {
    const { m, c } = ERP.mm.need(matnr, werks);
    const b = pp.bom(matnr, werks);
    if (!b) fail(`No bill of material for ${matnr} in plant ${werks}`, 'The cost estimate rolls up material from the BOM and activities from the routing.', 'CS01');
    lot = +lot || 100;
    const lines = [];
    b.items.forEach((i) => {
      const q = r3(((lot * i.MENGE) / b.h.BMENG) * (1 + i.AUSCH / 100));
      const pr = ERP.mm.price(i.IDNRK, werks);
      const v = one('MBEW', { MATNR: i.IDNRK, BWKEY: werks });
      lines.push({ typ: 'M', ref: i.IDNRK, txt: ERP.matText(i.IDNRK), q, me: i.MEINS, price: pr, amt: r2(q * pr), kstar: ERP.accDet('GBB', 'VBR', v.BKLAS) });
    });
    const rt = pp.routing(matnr, werks);
    if (rt) rt.ops.forEach((o) => {
      const wc = one('CRHD', { ARBPL: o.ARBPL });
      const h = pp.hours(o, lot);
      Object.keys(h).forEach((k) => { if (h[k]) { const rate = pp.rate(wc.KOSTL, k); lines.push({ typ: 'E', ref: `${o.VORNR} ${o.ARBPL}`, txt: `${o.LTXA1}: ${pp.ACT[k].t.toLowerCase()}`, q: h[k], me: 'H', price: rate, amt: r2(h[k] * rate), kstar: pp.ACT[k].ks, lstar: k, kostl: wc.KOSTL }); } });
    });
    const total = r2(lines.reduce((a, l) => a + l.amt, 0));
    return { matnr, werks, lot, meins: m.MEINS, prctr: c.PRCTR, lines, total, per: r2(total / lot), mat: r2(lines.filter((l) => l.typ === 'M').reduce((a, l) => a + l.amt, 0)), act: r2(lines.filter((l) => l.typ === 'E').reduce((a, l) => a + l.amt, 0)) };
  };
  pp.saveEstimate = function (matnr, werks, lot) {
    const e = pp.estimate(matnr, werks, lot);
    const n = nr('KEKO');
    sel('KEKO', (k) => k.MATNR === matnr && k.WERKS === werks && k.FEH_STA === 'KA').forEach((k) => upd('KEKO', k, { FEH_STA: 'LO' }));
    ins('KEKO', { KALNR: n, MATNR: matnr, WERKS: werks, LOSGR: e.lot, FEH_STA: 'KA', KADAT: today(), TOTAL: e.total, STPRS: e.per });
    e.lines.forEach((l, i) => ins('CKIS', { KALNR: n, POSNR: i + 1, TYPPS: l.typ, MATNR: l.typ === 'M' ? l.ref : '', LSTAR: l.lstar || '', KOSTL: l.kostl || '', KSTAR: l.kstar, MENGE: l.q, MEEHT: l.me, GPREIS: l.price, WERTN: l.amt }));
    const v = one('MBEW', { MATNR: matnr, BWKEY: werks });
    upd('MBEW', v, { ZPLP1: e.per });
    emit('COST_ESTIMATE', { matnr, per: e.per, kalnr: n });
    return { kalnr: n, ...e };
  };
  /** CK24: mark and release in one step per material */
  pp.releaseEstimate = function (matnr, werks) {
    const k = sel('KEKO', { MATNR: matnr, WERKS: werks, FEH_STA: 'KA' }).pop();
    if (!k) fail(`No cost estimate waiting for release for ${matnr}`, 'Save an estimate first.', 'CK11N');
    sel('KEKO', { MATNR: matnr, WERKS: werks, FEH_STA: 'FR' }).forEach((x) => upd('KEKO', x, { FEH_STA: 'LO' }));
    upd('KEKO', k, { FEH_STA: 'FR' });
    const r = ERP.mm.priceChange(matnr, werks, k.STPRS, 'CK24');
    emit('COST_RELEASED', { matnr, price: k.STPRS });
    return { ...r, price: k.STPRS };
  };

  /* ---------- demand and MRP ---------- */
  pp.savePIR = function (s) {
    ERP.mm.need(s.matnr, s.werks);
    const rows = (s.rows || []).filter((r) => r.pdatu && r.plnmg !== '' && r.plnmg !== undefined);
    if (!rows.length) fail('Enter at least one planned quantity');
    rows.forEach((r) => {
      const o = one('PBED', { MATNR: s.matnr, WERKS: s.werks, PDATU: r.pdatu });
      if (o) { if (+r.plnmg > 0) upd('PBED', o, { PLNMG: r3(r.plnmg) }); else del('PBED', o); } else if (+r.plnmg > 0) ins('PBED', { MATNR: s.matnr, WERKS: s.werks, VERSB: '00', PDATU: r.pdatu, PLNMG: r3(r.plnmg) });
    });
    emit('PIR', { matnr: s.matnr, rows });
  };

  /** Everything that adds to or takes from the stock of a material, in date order (what MD04 shows) */
  pp.elements = function (matnr, werks) {
    const c = one('MARC', { MATNR: matnr, WERKS: werks }) || {};
    const st = ERP.mm.stockTotal(matnr, werks);
    const td = today();
    const L = [];
    const exc = (k, n) => { const e = one('MDTB', { MATNR: matnr, PLWRK: werks, DELKZ: k, DELNR: n }); return e ? e.AUSSL : ''; };
    if (st.q) L.push({ d: td, el: 'QMLot', t: 'In quality inspection', doc: '', q: st.q, kind: 'R' });
    // sales orders and open deliveries
    const so = sel('VBAP', { MATNR: matnr, WERKS: werks }).map((p) => ({ p, h: one('VBAK', { VBELN: p.VBELN }) })).filter((x) => x.h && x.h.VBTYP === 'C' && !x.p.ABGRU);
    so.forEach(({ p, h }) => { const o = ERP.sd.openOrderQty(p.VBELN, p.POSNR); if (o > 0) L.push({ d: h.VDATU, el: 'CusOrd', t: `${ERP.custText(h.KUNNR)}`, doc: p.VBELN, ty: 'SO', q: -o, kind: 'D' }); });
    sel('LIPS', { MATNR: matnr, WERKS: werks }).forEach((l) => { const h = one('LIKP', { VBELN: l.VBELN }); if (h.WBSTK !== 'C' && h.LFART === 'LF') L.push({ d: h.WADAT, el: 'Delvry', t: ERP.custText(h.KUNNR), doc: l.VBELN, ty: 'DL', q: -l.LFIMG, kind: 'D' }); });
    // forecast, consumed by the sales orders of the same month
    const used = {};
    so.forEach(({ p, h }) => { const k = h.VDATU.slice(0, 7); used[k] = (used[k] || 0) + p.KWMENG; });
    sel('PBED', { MATNR: matnr, WERKS: werks }).sort((a, b) => (a.PDATU < b.PDATU ? -1 : 1)).forEach((r) => {
      const k = r.PDATU.slice(0, 7);
      const eat = Math.min(used[k] || 0, r.PLNMG);
      used[k] = (used[k] || 0) - eat;
      const left = r3(r.PLNMG - eat);
      if (left > 0 && r.PDATU >= td.slice(0, 8) + '01') L.push({ d: r.PDATU < td ? td : r.PDATU, el: 'IndReq', t: 'Forecast', doc: '', q: -left, kind: 'D' });
    });
    // components needed by planned orders and by production or maintenance orders
    sel('PLAF', { PLWRK: werks }).forEach((p) => { const b = pp.bom(p.MATNR, werks); if (b) b.items.filter((i) => i.IDNRK === matnr).forEach((i) => L.push({ d: p.PSTTR, el: 'DepReq', t: p.MATNR, doc: p.PLNUM, ty: 'PLO', q: -r3(((p.GSMNG * i.MENGE) / b.h.BMENG) * (1 + i.AUSCH / 100)), kind: 'D' })); });
    sel('RESB', { MATNR: matnr, WERKS: werks }).forEach((r) => { const o = r3(r.BDMNG - r.ENMNG); const a = one('AUFK', { AUFNR: r.AUFNR }); if (o > 0 && !r.KZEAR && a && !['TECO', 'CLSD'].includes(a.STAT)) L.push({ d: r.BDTER, el: 'OrdRes', t: a.KTEXT, doc: r.AUFNR, ty: 'ORD', q: -o, kind: 'D' }); });
    // receipts
    ERP.mm.openPOs().filter((x) => x.p.MATNR === matnr && x.p.WERKS === werks && !x.p.KNTTP).forEach((x) => L.push({ d: x.p.EINDT, el: 'POitem', t: ERP.vendText(x.h.LIFNR), doc: x.p.EBELN, ty: 'PO', q: r3(x.p.MENGE - x.s.gr), kind: 'R', firm: true, exc: exc('BE', x.p.EBELN) }));
    ERP.mm.openPRs().filter((p) => p.MATNR === matnr && p.WERKS === werks && !p.KNTTP).forEach((p) => L.push({ d: p.LFDAT, el: 'PurRqs', t: p.ESTKZ === 'B' ? 'Created by MRP' : 'Entered by hand', doc: p.BANFN, ty: 'PR', q: r3(p.MENGE - p.BSMNG), kind: 'R', firm: p.ESTKZ !== 'B', exc: exc('BA', p.BANFN) }));
    sel('AFPO', (p) => p.MATNR === matnr && p.DWERK === werks && !p.ELIKZ).forEach((p) => { const a = one('AUFK', { AUFNR: p.AUFNR }); if (a && !['TECO', 'CLSD'].includes(a.STAT)) L.push({ d: one('AFKO', { AUFNR: p.AUFNR }).GLTRP, el: 'PrdOrd', t: pp.status(p.AUFNR), doc: p.AUFNR, ty: 'ORD', q: r3(p.PSMNG - p.WEMNG), kind: 'R', firm: true, exc: exc('FE', p.AUFNR) }); });
    sel('PLAF', { MATNR: matnr, PLWRK: werks }).forEach((p) => L.push({ d: p.PEDTR, el: 'PldOrd', t: 'Planned order', doc: p.PLNUM, ty: 'PLO', q: p.GSMNG, kind: 'R', firm: p.AUFFX === 'X', exc: exc('PA', p.PLNUM) }));
    L.sort((a, b) => (a.d === b.d ? (a.kind === b.kind ? 0 : a.kind === 'R' ? -1 : 1) : a.d < b.d ? -1 : 1));
    const head = [{ d: td, el: 'Stock', t: 'Unrestricted stock', q: st.u, kind: 'S' }];
    if (c.EISBE) head.push({ d: td, el: 'SafeSt', t: 'Safety stock', q: -c.EISBE, kind: 'D' });
    let run = 0;
    return [...head, ...L].map((e) => ({ ...e, avail: (run = r3(run + e.q)) }));
  };

  const lotSize = (c, need) => {
    if (c.DISLS === 'FX' && c.BSTFE) return Math.ceil(need / c.BSTFE - 1e-9) * c.BSTFE;
    if (c.DISLS === 'HB' && c.BSTFE) return Math.max(need, c.BSTFE);
    return r3(need);
  };
  pp.descendants = function (matnr, werks) {
    const s = new Set([matnr]);
    pp.explode(matnr, werks, 1).forEach((x) => s.add(x.matnr));
    return [...s];
  };
  /** MRP run. {werks, matnr} - without a material the whole plant is planned. */
  pp.mrp = function (s) {
    const werks = s.werks || '1100';
    const planned = sel('MARC', (c) => c.WERKS === werks && ['PD', 'VB'].includes(c.DISMM));
    if (s.matnr) {
      const { c } = ERP.mm.need(s.matnr, werks);
      if (c.DISMM === 'ND') fail(`Material ${s.matnr} is excluded from MRP (type ND)`, 'Set MRP type PD in the material master.', 'MM02');
    }
    const llc = {};
    const walk = (m, d) => { if ((llc[m] === undefined ? -1 : llc[m]) >= d) return; llc[m] = d; const b = pp.bom(m, werks); if (b) b.items.forEach((i) => walk(i.IDNRK, d + 1)); };
    planned.forEach((c) => walk(c.MATNR, 0));
    let scope = planned.map((c) => c.MATNR);
    if (s.matnr) { const ds = s.single ? [s.matnr] : pp.descendants(s.matnr, werks); scope = scope.filter((m) => ds.includes(m)); }
    scope.sort((a, b) => llc[a] - llc[b] || (a < b ? -1 : 1));
    sel('PLAF', (p) => scope.includes(p.MATNR) && p.PLWRK === werks && !p.AUFFX).forEach((p) => del('PLAF', p));
    sel('EBAN', (p) => scope.includes(p.MATNR) && p.WERKS === werks && p.ESTKZ === 'B' && !p.BSMNG).forEach((p) => del('EBAN', p));
    sel('MDTB', (p) => scope.includes(p.MATNR) && p.PLWRK === werks).forEach((p) => del('MDTB', p));
    const td = today();
    const made = [];
    const note = (m, k, n, t) => ins('MDTB', { MATNR: m, PLWRK: werks, DELKZ: k, DELNR: n, AUSSL: t });

    const propose = (m, c, need, date) => {
      const q = lotSize(c, need);
      const meins = one('MARA', { MATNR: m }).MEINS;
      if (c.BESKZ === 'E') {
        let end = addDays(date, -(c.WEBAZ || 0));
        let start = addDays(end, -(c.DZEIT || 0));
        let ex = '';
        if (start < td) { ex = `Needed on ${fdate(date)}, start moved to today`; start = td; end = addDays(td, c.DZEIT || 0); }
        const n = nr('PLAF');
        ins('PLAF', { PLNUM: n, MATNR: m, PLWRK: werks, GSMNG: q, MEINS: meins, PSTTR: start, PEDTR: end, PAART: 'LA', BESKZ: 'E', AUFFX: '', DISPO: c.DISPO });
        if (ex) note(m, 'PA', n, ex);
        made.push({ m, q, meins, typ: 'Planned order', n, date: end, start, ex });
      } else {
        const lead = (c.PLIFZ || 0) + (c.WEBAZ || 0);
        const early = addDays(td, lead);
        const ex = date < early ? `Needed on ${fdate(date)}, earliest delivery ${fdate(early)}` : '';
        const d = date < early ? early : date;
        const n = ERP.mm.createPR({ estkz: 'B', silent: true, items: [{ matnr: m, menge: q, werks, lfdat: d }] });
        if (ex) note(m, 'BA', n, ex);
        made.push({ m, q, meins, typ: 'Purchase requisition', n, date: d, start: addDays(d, -lead), ex });
      }
      return q;
    };

    scope.forEach((m) => {
      const c = one('MARC', { MATNR: m, WERKS: werks });
      const els = pp.elements(m, werks);
      const st = els.filter((e) => e.kind === 'S').reduce((a, e) => a + e.q, 0);
      if (c.DISMM === 'VB') {
        const have = st + els.filter((e) => e.kind === 'R').reduce((a, e) => a + e.q, 0);
        if (have < c.MINBE) propose(m, c, Math.max(r3(c.MINBE - have), c.BSTFE || 0), addDays(td, (c.PLIFZ || 0) + (c.WEBAZ || 0)));
        return;
      }
      let run = r3(st - (c.EISBE || 0));
      const list = els.filter((e) => e.el !== 'Stock' && e.el !== 'SafeSt');
      const cover = (date) => {
        // a firm receipt later in the horizon is pulled forward before anything new is proposed
        for (const e of list) {
          if (run >= 0) return;
          if (e.kind === 'R' && e.firm && !e.used && e.d > date) { e.used = true; run = r3(run + e.q); note(m, { PO: 'BE', PR: 'BA', ORD: 'FE', PLO: 'PA' }[e.ty], e.doc, `Bring forward to ${fdate(date)}`); }
        }
        if (run < 0) run = r3(run + propose(m, c, -run, date));
      };
      if (run < 0) {
        const d0 = list.filter((e) => e.kind === 'R' && e.d <= td).reduce((a, e) => a + e.q, 0);
        if (run + d0 < 0) cover(td);
      }
      list.forEach((e) => {
        if (e.used) return;
        run = r3(run + e.q);
        if (run < 0) cover(e.d);
      });
    });
    ERP.job(`MRP ${werks}${s.matnr ? ' ' + s.matnr : ''}`, `${scope.length} materials planned, ${made.length} proposals`);
    emit('MRP', { werks, matnr: s.matnr || '', made, n: scope.length });
    return { made, scope: scope.length };
  };

  /* ---------- production orders ---------- */
  pp.status = function (aufnr) {
    const a = one('AUFK', { AUFNR: aufnr });
    if (!a) return '';
    const p = one('AFPO', { AUFNR: aufnr });
    const ops = sel('AFVC', { AUFNR: aufnr });
    const s = [a.STAT];
    if (ops.length) { if (ops.every((o) => o.STAT === 'CNF')) s.push('CNF'); else if (ops.some((o) => o.STAT)) s.push('PCNF'); }
    if (sel('RESB', { AUFNR: aufnr }).some((r) => r.ENMNG > 0)) s.push('GMPS');
    if (p) { if (p.WEMNG >= p.PSMNG) s.push('DLV'); else if (p.WEMNG > 0) s.push('PDLV'); }
    if (a.SETTL) s.push('SETC');
    return s.join(' ');
  };
  pp.STAT = { CRTD: 'created', REL: 'released', PCNF: 'partly confirmed', CNF: 'confirmed', GMPS: 'goods movement posted', PDLV: 'partly delivered', DLV: 'delivered', TECO: 'technically complete', CLSD: 'closed', SETC: 'settled' };
  pp.statusText = (s) => String(s || '').split(' ').map((x) => pp.STAT[x] || x).join(', ');

  pp.createOrder = function (s) {
    const werks = s.werks || '1100';
    const { m, c } = ERP.mm.need(s.matnr, werks);
    if (c.BESKZ === 'F') fail(`Material ${s.matnr} is bought, not made (procurement type F)`, 'Production orders need procurement type E or X in the material master.', 'MM02');
    const q = r3(s.menge);
    if (!(q > 0)) fail('Enter an order quantity');
    const b = pp.bom(s.matnr, werks);
    if (!b) fail(`No bill of material for ${s.matnr} in plant ${werks}`, 'The order copies its components from the BOM.', 'CS01');
    const rt = pp.routing(s.matnr, werks);
    if (!rt) fail(`No routing for ${s.matnr} in plant ${werks}`, 'The order copies its operations from the routing.', 'CA01');
    const start = s.gstrp || today();
    const end = s.gltrp || addDays(start, c.DZEIT || 3);
    if (end < start) fail('The finish date is before the start date');
    const aufnr = nr('AUFK_PP');
    const rs = nr('RESB');
    ins('AUFK', { AUFNR: aufnr, AUART: 'PP01', AUTYP: '10', KTEXT: ERP.matText(s.matnr), WERKS: werks, KOKRS: '1000', KOSTV: '', PRCTR: c.PRCTR, STAT: 'CRTD', ERDAT: today(), ERNAM: ERP.db.user, SETTL: '' });
    ins('AFKO', { AUFNR: aufnr, PLNBEZ: s.matnr, GAMNG: q, GMEIN: m.MEINS, GSTRP: start, GLTRP: end, STLNR: b.nr, PLNNR: rt.nr, RSNUM: rs, IGMNG: 0, IASMG: 0 });
    ins('AFPO', { AUFNR: aufnr, POSNR: '1', MATNR: s.matnr, PSMNG: q, WEMNG: 0, MEINS: m.MEINS, DWERK: werks, LGORT: s.lgort || c.LGFSB || 'FG01', ELIKZ: '', PLNUM: s.plnum || '' });
    b.items.forEach((i, k) => {
      const cc = one('MARC', { MATNR: i.IDNRK, WERKS: werks }) || {};
      ins('RESB', { RSNUM: rs, RSPOS: String(k + 1), AUFNR: aufnr, VORNR: rt.ops[0].VORNR, MATNR: i.IDNRK, WERKS: werks, LGORT: cc.LGPRO || cc.LGFSB || 'RM01', BDMNG: r3(((q * i.MENGE) / b.h.BMENG) * (1 + i.AUSCH / 100)), ENMNG: 0, MEINS: i.MEINS, BDTER: start, BWART: '261', RGEKZ: cc.RGEKZ ? 'X' : '', KZEAR: '' });
    });
    rt.ops.forEach((o) => ins('AFVC', { AUFNR: aufnr, VORNR: o.VORNR, LTXA1: o.LTXA1, ARBPL: o.ARBPL, STEUS: o.STEUS, VGW01: o.VGW01, VGW02: o.VGW02, VGW03: o.VGW03, MGVRG: q, LMNGA: 0, XMNGA: 0, STAT: '' }));
    emit('PRDORD', { aufnr, matnr: s.matnr, menge: q });
    if (s.release) pp.release(aufnr);
    return aufnr;
  };
  pp.convert = function (plnum, release) {
    const p = one('PLAF', { PLNUM: plnum });
    if (!p) fail(`Planned order ${plnum || '(blank)'} does not exist`, 'MRP replaces planned orders at each run. Look up the current number.', 'MD04');
    const a = pp.createOrder({ matnr: p.MATNR, werks: p.PLWRK, menge: p.GSMNG, gstrp: p.PSTTR, gltrp: p.PEDTR, plnum, release });
    del('PLAF', p);
    emit('CONVERTED', { plnum, aufnr: a, matnr: p.MATNR });
    return a;
  };
  pp.needOrder = function (aufnr, typ) {
    const a = one('AUFK', { AUFNR: aufnr });
    if (!a || (typ && a.AUTYP !== typ)) fail(`Order ${aufnr || '(blank)'} does not exist`, 'Pick one with the value help.');
    return a;
  };
  pp.missing = (aufnr) => sel('RESB', { AUFNR: aufnr }).filter((r) => !r.KZEAR).map((r) => { const s = one('MARD', { MATNR: r.MATNR, WERKS: r.WERKS, LGORT: r.LGORT }); return { r, need: r3(r.BDMNG - r.ENMNG), have: s ? s.LABST : 0 }; }).filter((x) => x.have < x.need);
  pp.release = function (aufnr) {
    const a = pp.needOrder(aufnr, '10');
    if (a.STAT !== 'CRTD') fail(`Order ${aufnr} is already released`);
    upd('AUFK', a, { STAT: 'REL', IDAT1: today() });
    emit('ORDER_RELEASED', { aufnr, autyp: '10' });
    return { aufnr, missing: pp.missing(aufnr) };
  };
  pp.confirm = function (s) {
    const a = pp.needOrder(s.aufnr, '10');
    if (a.STAT !== 'REL') fail(`Order ${s.aufnr} cannot be confirmed in status ${a.STAT}`, a.STAT === 'CRTD' ? 'Release the order first.' : '', 'CO02');
    const ops = sel('AFVC', { AUFNR: s.aufnr }).sort((x, y) => (x.VORNR < y.VORNR ? -1 : 1));
    const i = ops.findIndex((o) => o.VORNR === s.vornr);
    if (i < 0) fail(`Operation ${s.vornr || '(blank)'} does not exist in order ${s.aufnr}`);
    const o = ops[i];
    const y = r3(s.yield);
    const x = r3(s.scrap);
    if (!(y > 0) && !(x > 0)) fail('Enter a yield or scrap quantity');
    if (o.STAT === 'CNF') fail(`Operation ${s.vornr} is already finally confirmed`);
    if (r3(o.LMNGA + o.XMNGA + y + x) > r3(o.MGVRG * (1 + cfg().grOver / 100))) fail(`Operation ${s.vornr}: more than the operation quantity of ${fqty(o.MGVRG)}`);
    if (i > 0 && r3(o.LMNGA + y + x) > ops[i - 1].LMNGA) fail(`Operation ${ops[i - 1].VORNR} has yielded only ${fqty(ops[i - 1].LMNGA)}`, 'Confirm the operations in sequence: you cannot finish more pieces than the previous operation handed over.');
    const wc = one('CRHD', { ARBPL: o.ARBPL });
    const act = { SETP: r3(s.setp), MACH: r3(s.mach), LABR: r3(s.labr) };
    const n = nr('RUECK');
    ins('AFRU', { RUECK: n, RMZHL: '1', AUFNR: s.aufnr, VORNR: s.vornr, BUDAT: s.budat || today(), LMNGA: y, XMNGA: x, GRUND: s.grund || '', ISM01: act.SETP, ISM02: act.MACH, ISM03: act.LABR, PERNR: s.pernr || '', ARBPL: o.ARBPL, ERNAM: ERP.db.user });
    const fin = s.final || r3(o.LMNGA + o.XMNGA + y + x) >= o.MGVRG;
    upd('AFVC', o, { LMNGA: r3(o.LMNGA + y), XMNGA: r3(o.XMNGA + x), STAT: fin ? 'CNF' : 'PCNF' });
    if (i === ops.length - 1) { const k = one('AFKO', { AUFNR: s.aufnr }); upd('AFKO', k, { IGMNG: r3(k.IGMNG + y), IASMG: r3(k.IASMG + x) }); }
    const lines = [];
    let cost = 0;
    Object.keys(act).forEach((k) => {
      if (!act[k]) return;
      const amt = r2(act[k] * pp.rate(wc.KOSTL, k));
      cost += amt;
      lines.push({ objnr: 'OR' + s.aufnr, kstar: pp.ACT[k].ks, amt, qty: act[k], meinh: 'H', parob: 'KS' + wc.KOSTL, txt: `${o.LTXA1} ${pp.ACT[k].t}` }, { objnr: 'KS' + wc.KOSTL, kstar: pp.ACT[k].ks, amt: -amt, qty: -act[k], meinh: 'H', parob: 'OR' + s.aufnr, txt: `${pp.ACT[k].t} to order ${s.aufnr}` });
    });
    if (lines.length) ERP.postCO({ vrgng: 'RKL', budat: s.budat, lines });
    // components flagged for backflush are issued automatically with the operation they belong to
    const bf = sel('RESB', { AUFNR: s.aufnr, VORNR: s.vornr }).filter((r) => r.RGEKZ && !r.KZEAR);
    let mblnr = '';
    if (bf.length) {
      const its = bf.map((r) => ({ matnr: r.MATNR, werks: r.WERKS, lgort: r.LGORT, menge: Math.min(r3((r.BDMNG * (y + x)) / o.MGVRG), r3(r.BDMNG - r.ENMNG)), aufnr: s.aufnr, rsnum: r.RSNUM, rspos: r.RSPOS })).filter((r) => r.menge > 0);
      if (its.length) mblnr = ERP.mm.goodsMvt({ bwart: '261', budat: s.budat, tcode: 'CO11N', bktxt: `Backflush ${s.aufnr}` }, its).mblnr;
    }
    emit('CONFIRM', { aufnr: s.aufnr, vornr: s.vornr, yield: y, last: i === ops.length - 1, final: fin });
    return { rueck: n, cost: r2(cost), mblnr, last: i === ops.length - 1 };
  };
  pp.teco = function (aufnr) {
    const a = pp.needOrder(aufnr);
    if (a.STAT !== 'REL') fail(`Order ${aufnr} is in status ${a.STAT} and cannot be technically completed`);
    upd('AUFK', a, { STAT: 'TECO', IDAT2: today() });
    sel('RESB', { AUFNR: aufnr }).forEach((r) => upd('RESB', r, { KZEAR: 'X' }));
    emit('TECO', { aufnr, autyp: a.AUTYP });
  };

  /* ---------- order cost and settlement ---------- */
  /** Actual cost of any CO object, by cost element */
  pp.actuals = function (objnr, upto) {
    const m = {};
    sel('COEP', (c) => c.OBJNR === objnr && (!upto || c.BUDAT <= upto)).forEach((c) => { const x = m[c.KSTAR] || (m[c.KSTAR] = { kstar: c.KSTAR, txt: ERP.glText(c.KSTAR), amt: 0, qty: 0, me: c.MEINH }); x.amt = r2(x.amt + c.WKGBTR); x.qty = r3(x.qty + c.MBGBTR); });
    return Object.values(m).sort((a, b) => (a.kstar < b.kstar ? -1 : 1));
  };
  pp.balance = (objnr) => r2(sel('COEP', { OBJNR: objnr }).reduce((a, c) => a + c.WKGBTR, 0));
  pp.planCost = function (aufnr) {
    const k = one('AFKO', { AUFNR: aufnr });
    const L = {};
    const add = (ks, amt) => (L[ks] = r2((L[ks] || 0) + amt));
    sel('RESB', { AUFNR: aufnr }).forEach((r) => { const v = one('MBEW', { MATNR: r.MATNR, BWKEY: r.WERKS }); if (v) add(ERP.accDet('GBB', 'VBR', v.BKLAS), r.BDMNG * ERP.mm.price(r.MATNR, r.WERKS)); });
    sel('AFVC', { AUFNR: aufnr }).forEach((o) => { const wc = one('CRHD', { ARBPL: o.ARBPL }); if (!wc) return; if (o.ARBEI) { const c = one('COST', { KOSTL: wc.KOSTL, LSTAR: 'MAIN' }); add('943200', o.ARBEI * (c ? c.TKG : 0)); return; } const h = pp.hours(o, k ? k.GAMNG : 1); Object.keys(h).forEach((x) => { const c = one('COST', { KOSTL: wc.KOSTL, LSTAR: x }); if (h[x] && c) add(pp.ACT[x].ks, h[x] * c.TKG); }); });
    return L;
  };
  /** Variance split against the released standard cost estimate */
  pp.variance = function (aufnr) {
    const p = one('AFPO', { AUFNR: aufnr });
    const k = one('KEKO', { MATNR: p.MATNR, WERKS: p.DWERK, FEH_STA: 'FR' });
    const items = [];
    const got = p.WEMNG;
    const rows = sel('COEP', { OBJNR: 'OR' + aufnr });
    let tp = 0;
    let tq = 0;
    if (k) {
      const keys = {};
      sel('CKIS', { KALNR: k.KALNR }).forEach((c) => { const id = c.TYPPS === 'M' ? c.MATNR : c.KSTAR; const x = keys[id] || (keys[id] = { id, txt: c.TYPPS === 'M' ? ERP.matText(c.MATNR) : ERP.glText(c.KSTAR), sq: 0, sa: 0 }); x.sq += (c.MENGE / k.LOSGR) * got; x.sa += (c.WERTN / k.LOSGR) * got; });
      rows.forEach((r) => { const id = r.MATNR && keys[r.MATNR] ? r.MATNR : keys[r.KSTAR] ? r.KSTAR : null; if (id) { keys[id].aq = (keys[id].aq || 0) + r.MBGBTR; keys[id].aa = (keys[id].aa || 0) + r.WKGBTR; } });
      Object.values(keys).forEach((x) => {
        const sp = x.sq ? x.sa / x.sq : 0;
        const pv = r2((x.aa || 0) - (x.aq || 0) * sp);
        const qv = r2(((x.aq || 0) - x.sq) * sp);
        tp += pv;
        tq += qv;
        items.push({ ...x, sq: r3(x.sq), sa: r2(x.sa), aq: r3(x.aq || 0), aa: r2(x.aa || 0), pv, qv });
      });
    }
    const debit = r2(rows.filter((r) => r.KSTAR !== '420000').reduce((a, r) => a + r.WKGBTR, 0));
    const credit = r2(-rows.filter((r) => r.KSTAR === '420000' && r.WKGBTR < 0).reduce((a, r) => a + r.WKGBTR, 0));
    const total = r2(debit - got * ERP.mm.price(p.MATNR, p.DWERK));
    return { items, price: r2(tp), qty: r2(tq), rest: r2(total - tp - tq), total, debit, credit, std: r2(got * ERP.mm.price(p.MATNR, p.DWERK)) };
  };
  /** KO88: production orders to price difference, internal and maintenance orders to their receiver */
  pp.settle = function (aufnr, budat) {
    const a = pp.needOrder(aufnr);
    const bal = pp.balance('OR' + aufnr);
    if (a.AUTYP === '10') {
      const p = one('AFPO', { AUFNR: aufnr });
      if (a.STAT !== 'TECO' && p.WEMNG < p.PSMNG) fail(`Order ${aufnr} is neither fully delivered nor technically complete`, 'Until then its balance is work in process, not a variance.', 'CO02');
      if (!bal) { upd('AUFK', a, { SETTL: 'X' }); emit('SETTLED', { aufnr, amt: 0, autyp: '10' }); return { amt: 0 }; }
      const v = one('MBEW', { MATNR: p.MATNR, BWKEY: p.DWERK });
      const r = ERP.postFI({ blart: 'SA', budat, awtyp: 'AUAK', tcode: 'KO88', bktxt: `Settlement ${aufnr}`, lines: [{ koart: 'S', shkzg: 'S', hkont: ERP.accDet('PRD', '', v.BKLAS), dmbtr: bal, kostl: '3000', sgtxt: `Production variance ${aufnr}` }, { koart: 'S', shkzg: 'H', hkont: ERP.accDet('GBB', 'AUF', v.BKLAS), dmbtr: bal, aufnr, sgtxt: 'Settlement' }] });
      upd('AUFK', a, { SETTL: 'X' });
      emit('SETTLED', { aufnr, amt: bal, autyp: '10' });
      return { amt: bal, belnr: r.belnr, to: 'price differences' };
    }
    const to = a.ABSCC || a.KOSTV;
    if (!to) fail(`Order ${aufnr} has no settlement rule`, 'Enter the cost centre that should receive the costs.', a.AUTYP === '30' ? 'IW32' : 'KO02');
    if (!bal) fail(`Order ${aufnr} has nothing to settle`, 'Its balance is already zero.');
    const c = ERP.postCO({ vrgng: 'KOAO', budat, txt: `Settlement ${aufnr}`, lines: [{ objnr: 'OR' + aufnr, kstar: '920000', amt: -bal, parob: 'KS' + to }, { objnr: 'KS' + to, kstar: '920000', amt: bal, parob: 'OR' + aufnr }] });
    upd('AUFK', a, { SETTL: 'X' });
    emit('SETTLED', { aufnr, amt: bal, autyp: a.AUTYP, to });
    return { amt: bal, co: c, to: `cost centre ${to}` };
  };

  /** CM01: hours needed per week against hours available */
  pp.load = function (arbpl, weeks) {
    const wc = one('CRHD', { ARBPL: arbpl });
    if (!wc) fail(`Work centre ${arbpl || '(blank)'} does not exist`);
    const d0 = ERP.parse(today());
    const mon = addDays(today(), -((d0.getDay() + 6) % 7));
    const out = [];
    for (let w = 0; w < (weeks || 6); w++) out.push({ from: addDays(mon, w * 7), cap: r2(wc.KAPAZ * 5), load: 0, orders: [] });
    const put = (date, h, txt) => { const i = Math.max(0, Math.floor(diffDays(date, mon) / 7)); if (out[i] && h > 0) { out[i].load = r2(out[i].load + h); out[i].orders.push({ txt, h: r2(h) }); } };
    sel('AFVC', { ARBPL: arbpl }).forEach((o) => { const a = one('AUFK', { AUFNR: o.AUFNR }); if (!a || a.AUTYP !== '10' || ['TECO', 'CLSD'].includes(a.STAT) || o.STAT === 'CNF') return; const q = r3(o.MGVRG - o.LMNGA); const h = pp.hours(o, q); put(one('AFKO', { AUFNR: o.AUFNR }).GSTRP, h.SETP + Math.max(h.MACH, h.LABR), `Order ${o.AUFNR}`); });
    sel('PLAF').forEach((p) => { const rt = pp.routing(p.MATNR, p.PLWRK); if (rt) rt.ops.filter((o) => o.ARBPL === arbpl).forEach((o) => { const h = pp.hours(o, p.GSMNG); put(p.PSTTR, h.SETP + Math.max(h.MACH, h.LABR), `Planned order ${p.PLNUM}`); }); });
    return { wc, weeks: out };
  };
})(typeof window !== 'undefined' ? window : globalThis);
