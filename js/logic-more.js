/* Abhyas ERP - controlling, assets, quality, maintenance, projects, HR and payroll, warehouse, system */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  const { r2, r3, T, sel, one, ins, upd, del, nr, fail, emit, addDays, addMonths, monthEnd, diffDays, fdate, fnum, fqty, pad, cfg } = ERP;
  const today = () => ERP.today();

  /* ================= Controlling ================= */
  const co = (ERP.co = {});
  co.createCC = function (s) {
    if (!s.kostl || !s.ktext) fail('Enter a cost centre number and a name');
    if (one('CSKS', { KOSTL: s.kostl })) fail(`Cost centre ${s.kostl} already exists`);
    if (!one('CEPC', { PRCTR: s.prctr })) fail('Enter a valid profit centre');
    ins('CSKS', { KOKRS: '1000', KOSTL: s.kostl, KTEXT: s.ktext, KOSAR: s.kosar || 'V', VERAK: s.verak || '', KHINR: s.khinr || 'JV', PRCTR: s.prctr, DATAB: s.datab || today(), DATBI: '9999-12-31' });
    emit('COSTCENTRE', { kostl: s.kostl });
    return s.kostl;
  };
  co.savePlan = function (s) {
    if (!one('CSKS', { KOSTL: s.kostl })) fail(`Cost centre ${s.kostl || '(blank)'} does not exist`);
    const rows = (s.rows || []).filter((r) => r.kstar && r.amt !== '');
    if (!rows.length) fail('Enter at least one cost element with an annual amount');
    rows.forEach((r) => {
      const a = one('SKA1', { SAKNR: r.kstar });
      if (!a || !a.KATYP) fail(`${r.kstar} is not a cost element`, 'Only P&L accounts with a cost element category can be planned here.', 'KA03');
      sel('COSP', { OBJNR: 'KS' + s.kostl, KSTAR: r.kstar, GJAHR: +s.gjahr }).forEach((x) => del('COSP', x));
      const m = r2(+r.amt / 12);
      for (let p = 1; p <= 12; p++) ins('COSP', { KOKRS: '1000', OBJNR: 'KS' + s.kostl, GJAHR: +s.gjahr, PERIO: p, KSTAR: r.kstar, WRTTP: '01', VERSN: '000', WKG: p === 12 ? r2(+r.amt - m * 11) : m });
    });
    emit('CC_PLAN', { kostl: s.kostl, gjahr: +s.gjahr });
  };
  co.repost = function (s) {
    if (!(+s.amt > 0)) fail('Enter an amount');
    if (!one('CSKS', { KOSTL: s.from })) fail('Enter a valid sending cost centre');
    if (!one('CSKS', { KOSTL: s.to })) fail('Enter a valid receiving cost centre');
    if (s.from === s.to) fail('Sender and receiver are the same');
    const a = one('SKA1', { SAKNR: s.kstar });
    if (!a || a.KATYP !== '1') fail('Enter a primary cost element', 'Repostings keep the original primary cost element, so the P&L account does not change.');
    const n = ERP.postCO({ vrgng: 'RKU1', budat: s.budat, txt: s.txt, lines: [{ objnr: 'KS' + s.from, kstar: s.kstar, amt: -s.amt, parob: 'KS' + s.to }, { objnr: 'KS' + s.to, kstar: s.kstar, amt: +s.amt, parob: 'KS' + s.from }] });
    emit('REPOST', { ...s, belnr: n });
    return n;
  };
  co.allocate = function (s) {
    const q = r3(s.qty);
    if (!(q > 0)) fail('Enter the quantity in hours');
    const obj = s.aufnr ? 'OR' + s.aufnr : s.posid ? 'PR' + s.posid : s.to ? 'KS' + s.to : '';
    if (!obj) fail('Enter a receiver: cost centre, order or WBS element');
    const rate = ERP.pp.rate(s.from, s.lstar);
    const ks = ERP.pp.ACT[s.lstar].ks;
    const amt = r2(q * rate);
    const n = ERP.postCO({ vrgng: 'RKL', budat: s.budat, txt: s.txt || 'Activity allocation', lines: [{ objnr: 'KS' + s.from, kstar: ks, amt: -amt, qty: -q, meinh: 'H', parob: obj }, { objnr: obj, kstar: ks, amt, qty: q, meinh: 'H', parob: 'KS' + s.from }] });
    emit('ALLOCATE', { ...s, belnr: n, amt });
    return { belnr: n, amt };
  };
  co.savePrice = function (s) {
    if (!one('CSKS', { KOSTL: s.kostl })) fail('Enter a valid cost centre');
    if (!ERP.pp.ACT[s.lstar]) fail('Enter a valid activity type');
    if (!(+s.tkg > 0)) fail('Enter a price per hour');
    const o = one('COST', { KOSTL: s.kostl, LSTAR: s.lstar });
    if (o) upd('COST', o, { TKG: r2(s.tkg) });
    else ins('COST', { KOKRS: '1000', KOSTL: s.kostl, LSTAR: s.lstar, GJAHR: ERP.period(today()).gjahr, TKG: r2(s.tkg), WAERS: 'INR' });
    emit('ACT_PRICE', s);
  };
  /** KSU5: empty a sender over receivers by fixed percentages */
  co.assess = function (s) {
    const c = one('T811C', { CYCLE: s.cycle });
    if (!c) fail(`Cycle ${s.cycle || '(blank)'} does not exist`);
    const p = ERP.period(s.budat || today());
    const base = r2(sel('COEP', (x) => x.OBJNR === 'KS' + c.SENDER && x.GJAHR === p.gjahr && x.PERIO === p.monat).reduce((a, x) => a + x.WKGBTR, 0));
    if (!(base > 0)) fail(`Cost centre ${c.SENDER} has no costs to assess in period ${pad(p.monat, 3)} ${p.gjahr}`, 'Post costs to the sender first, or pick another period.');
    let left = base;
    const lines = [];
    c.RECV.forEach((r, i) => { const a = i === c.RECV.length - 1 ? left : r2((base * r.pct) / 100); left = r2(left - a); lines.push({ objnr: 'KS' + r.kostl, kstar: '910000', amt: a, parob: 'KS' + c.SENDER }); });
    lines.unshift({ objnr: 'KS' + c.SENDER, kstar: '910000', amt: -base });
    if (s.test) return { base, lines };
    const n = ERP.postCO({ vrgng: 'RKIU', budat: s.budat, txt: `Assessment ${s.cycle}`, lines });
    ERP.job(`KSU5 ${s.cycle}`, `${fnum(base)} INR assessed`);
    emit('ASSESSMENT', { cycle: s.cycle, base, belnr: n });
    return { base, lines, belnr: n };
  };
  co.createIO = function (s) {
    if (!s.ktext) fail('Enter a description');
    if (!one('CSKS', { KOSTL: s.kostv })) fail('Enter a valid receiver cost centre', 'The settlement rule needs a receiver, so the order can be emptied at period end.');
    const n = nr('AUFK_IO');
    ins('AUFK', { AUFNR: n, AUART: s.auart || 'IO01', AUTYP: '1', KTEXT: s.ktext, WERKS: '1100', KOKRS: '1000', KOSTV: s.kostv, ABSCC: s.kostv, PRCTR: one('CSKS', { KOSTL: s.kostv }).PRCTR, STAT: s.release ? 'REL' : 'CRTD', ERDAT: today(), ERNAM: ERP.db.user, BUDGET: +s.budget || 0, SETTL: '' });
    emit('INTORD', { aufnr: n, released: !!s.release });
    return n;
  };
  co.releaseIO = function (aufnr) {
    const a = ERP.pp.needOrder(aufnr);
    if (a.STAT !== 'CRTD') fail(`Order ${aufnr} is already released`);
    upd('AUFK', a, { STAT: 'REL' });
    emit('ORDER_RELEASED', { aufnr, autyp: a.AUTYP });
  };
  /** Plan / actual by cost element for one or all cost centres */
  co.report = function (s) {
    const m = {};
    const ok = (o) => o.startsWith('KS') && (!s.kostl || o === 'KS' + s.kostl);
    const f = +s.from || 1;
    const t = +s.to || 12;
    sel('COEP', (c) => ok(c.OBJNR) && c.GJAHR === +s.gjahr && c.PERIO >= f && c.PERIO <= t).forEach((c) => { const x = m[c.KSTAR] || (m[c.KSTAR] = { kstar: c.KSTAR, act: 0, plan: 0 }); x.act = r2(x.act + c.WKGBTR); });
    sel('COSP', (c) => ok(c.OBJNR) && c.GJAHR === +s.gjahr && c.PERIO >= f && c.PERIO <= t).forEach((c) => { const x = m[c.KSTAR] || (m[c.KSTAR] = { kstar: c.KSTAR, act: 0, plan: 0 }); x.plan = r2(x.plan + c.WKG); });
    return Object.values(m).sort((a, b) => (a.kstar < b.kstar ? -1 : 1)).map((x) => ({ ...x, txt: ERP.glText(x.kstar), var: r2(x.act - x.plan), pct: x.plan ? r2(((x.act - x.plan) / x.plan) * 100) : null }));
  };

  /* ================= Asset accounting ================= */
  const aa = (ERP.aa = {});
  aa.need = function (anln1) {
    const a = one('ANLA', { ANLN1: anln1 });
    if (!a) fail(`Asset ${anln1 || '(blank)'} does not exist`, 'Create the asset master first.', 'AS01');
    return { a, cls: one('ANKA', { ANLKL: a.ANLKL }), b: one('ANLB', { ANLN1: anln1 }) };
  };
  aa.create = function (s) {
    const c = one('ANKA', { ANLKL: s.anlkl });
    if (!c) fail('Pick an asset class', 'The class decides the G/L accounts, the number range and the useful life.');
    if (!s.txt50) fail('Enter a description');
    if (!one('CSKS', { KOSTL: s.kostl })) fail('Enter a valid cost centre', 'Depreciation is charged to this cost centre.');
    const n = nr('ANLN_' + s.anlkl);
    ins('ANLA', { BUKRS: '1000', ANLN1: n, ANLN2: '0', ANLKL: s.anlkl, TXT50: s.txt50, SERNR: s.sernr || '', AKTIV: '', DEAKT: '', KOSTL: s.kostl, ERDAT: today() });
    ins('ANLB', { BUKRS: '1000', ANLN1: n, AFABE: '01', AFASL: c.LIFE ? 'LINR' : '0000', NDJAR: +s.ndjar || c.LIFE });
    emit('ASSET', { anln1: n, anlkl: s.anlkl });
    return n;
  };
  aa.vals = function (anln1) {
    const t = sel('ANEP', { ANLN1: anln1 });
    const apc = r2(t.filter((x) => x.TYP === 'A').reduce((a, x) => a + x.ANBTR, 0));
    const dep = r2(t.filter((x) => x.TYP === 'D').reduce((a, x) => a + x.ANBTR, 0));
    return { apc, dep, nbv: r2(apc - dep) };
  };
  /** Called by every posting that adds cost to an asset */
  aa.acquire = function (anln1, amt, budat, kind) {
    const { a } = aa.need(anln1);
    if (a.DEAKT) fail(`Asset ${anln1} is already retired`);
    ins('ANEP', { BUKRS: '1000', ANLN1: anln1, GJAHR: ERP.period(budat).gjahr, BZDAT: budat, BWASL: kind || '100', ANBTR: r2(amt), TYP: 'A' });
    if (!a.AKTIV) upd('ANLA', a, { AKTIV: budat });
    emit('ASSET_ACQ', { anln1, amt: r2(amt) });
  };
  /** F-90 */
  aa.invoice = function (s) {
    const { a, cls } = aa.need(s.anln1);
    const v = one('LFA1', { LIFNR: s.lifnr });
    if (!v) fail(`Vendor ${s.lifnr || '(blank)'} does not exist`);
    if (!(+s.net > 0)) fail('Enter the net amount');
    if (!s.xblnr) fail('Enter the invoice reference');
    const budat = s.budat || today();
    const tx = s.mwskz ? ERP.taxLines(+s.net, s.mwskz, v.REGIO, 'V') : [];
    const gross = r2(+s.net + tx.reduce((x, t) => x + t.amt, 0));
    const lb = one('LFB1', { LIFNR: s.lifnr });
    const r = ERP.postFI({ blart: 'KR', budat, bldat: budat, xblnr: s.xblnr, bktxt: a.TXT50, tcode: 'F-90', lines: [{ koart: 'A', shkzg: 'S', hkont: cls.KTANSW, dmbtr: +s.net, anln1: s.anln1, sgtxt: 'Asset acquisition' }, ...tx.map((t) => ({ koart: 'S', shkzg: 'S', hkont: t.hkont, dmbtr: t.amt, sgtxt: t.kschl, mwskz: s.mwskz })), { koart: 'K', shkzg: 'H', hkont: lb.AKONT, dmbtr: gross, lifnr: s.lifnr, zterm: lb.ZTERM, zfbdt: budat }] });
    aa.acquire(s.anln1, +s.net, budat);
    emit('ASSET_BOUGHT', { anln1: s.anln1, net: +s.net, belnr: r.belnr });
    return r;
  };
  /** Straight-line depreciation that should have accumulated by the end of a period */
  aa.planned = function (anln1, end) {
    const { b } = aa.need(anln1);
    if (!b.NDJAR || b.AFASL === '0000') return 0;
    const life = b.NDJAR * 12;
    const [ey, em] = end.split('-').map(Number);
    return r2(sel('ANEP', (x) => x.ANLN1 === anln1 && x.TYP === 'A').reduce((s, x) => { const [y, m] = x.BZDAT.split('-').map(Number); const n = Math.max(0, Math.min(life, (ey - y) * 12 + em - m + 1)); return s + (x.ANBTR * n) / life; }, 0));
  };
  aa.depRun = function (s) {
    const start = ERP.periodStart(+s.gjahr, +s.monat);
    const end = monthEnd(start);
    const rows = sel('ANLA', (a) => a.AKTIV && !a.DEAKT && a.AKTIV <= end).map((a) => { const v = aa.vals(a.ANLN1); const amt = r2(aa.planned(a.ANLN1, end) - v.dep); return { a, amt, before: v.nbv, after: r2(v.nbv - amt) }; }).filter((x) => x.amt > 0);
    if (s.test) return { rows, end };
    if (!rows.length) fail(`Nothing to depreciate in period ${pad(s.monat, 3)} ${s.gjahr}`, 'The run for this period has already been posted.');
    const lines = [];
    rows.forEach((x) => { const c = one('ANKA', { ANLKL: x.a.ANLKL }); lines.push({ koart: 'S', shkzg: 'S', hkont: '460000', dmbtr: x.amt, kostl: x.a.KOSTL, anln1: x.a.ANLN1, sgtxt: x.a.TXT50 }, { koart: 'A', shkzg: 'H', hkont: c.KTNAFB, dmbtr: x.amt, anln1: x.a.ANLN1, sgtxt: x.a.TXT50 }); });
    const r = ERP.postFI({ blart: 'AF', budat: end, awtyp: 'AMDP', tcode: 'AFAB', bktxt: `Depreciation ${pad(s.monat, 3)}/${s.gjahr}`, lines });
    rows.forEach((x) => { ins('ANEP', { BUKRS: '1000', ANLN1: x.a.ANLN1, GJAHR: +s.gjahr, BZDAT: end, BWASL: '500', ANBTR: x.amt, TYP: 'D' }); ins('ANLP', { BUKRS: '1000', ANLN1: x.a.ANLN1, GJAHR: +s.gjahr, PERAF: +s.monat, AFBLNR: r.belnr, NAFAZ: x.amt }); });
    ERP.job(`AFAB ${pad(s.monat, 3)}/${s.gjahr}`, `${rows.length} assets, ${fnum(rows.reduce((q, x) => q + x.amt, 0))} INR`);
    emit('DEPRECIATION', { gjahr: +s.gjahr, monat: +s.monat, belnr: r.belnr, n: rows.length });
    return { rows, end, belnr: r.belnr, gjahr: r.gjahr };
  };
  /** Year by year plan for the asset explorer */
  aa.schedule = function (anln1) {
    const { a, b } = aa.need(anln1);
    if (!a.AKTIV) return [];
    const v = aa.vals(anln1);
    const g0 = ERP.period(a.AKTIV).gjahr;
    const out = [];
    let acc = 0;
    for (let i = 0; i < (b.NDJAR || 0) + 1 && i < 25; i++) {
      const y = g0 + i;
      const c = aa.planned(anln1, `${y + 1}-03-31`);
      const posted = r2(sel('ANLP', { ANLN1: anln1, GJAHR: y }).reduce((s, x) => s + x.NAFAZ, 0));
      out.push({ y, apc: v.apc, dep: r2(c - acc), acc: c, nbv: r2(v.apc - c), posted });
      acc = c;
      if (c >= v.apc) break;
    }
    return out;
  };
  aa.retire = function (s) {
    const { a, cls } = aa.need(s.anln1);
    if (a.DEAKT) fail(`Asset ${s.anln1} is already retired`);
    const v = aa.vals(s.anln1);
    if (!v.apc) fail(`Asset ${s.anln1} has no value`);
    const budat = s.budat || today();
    const r = ERP.postFI({ blart: 'AA', budat, awtyp: 'AMBU', tcode: 'ABAVN', bktxt: 'Retirement by scrapping', lines: [{ koart: 'A', shkzg: 'S', hkont: cls.KTNAFB || cls.KTANSW, dmbtr: v.dep, anln1: s.anln1 }, { koart: 'S', shkzg: 'S', hkont: '480000', dmbtr: v.nbv, kostl: a.KOSTL, sgtxt: `Loss on ${a.TXT50}` }, { koart: 'A', shkzg: 'H', hkont: cls.KTANSW, dmbtr: v.apc, anln1: s.anln1 }] });
    ins('ANEP', { BUKRS: '1000', ANLN1: s.anln1, GJAHR: r.gjahr, BZDAT: budat, BWASL: '200', ANBTR: -v.apc, TYP: 'A' });
    ins('ANEP', { BUKRS: '1000', ANLN1: s.anln1, GJAHR: r.gjahr, BZDAT: budat, BWASL: '200', ANBTR: -v.dep, TYP: 'D' });
    upd('ANLA', a, { DEAKT: budat });
    emit('ASSET_RETIRED', { anln1: s.anln1, loss: v.nbv });
    return { ...r, loss: v.nbv };
  };

  /* ================= Quality management ================= */
  const qm = (ERP.qm = {});
  qm.plan = (matnr) => { const l = one('MAPL', { MATNR: matnr, PLNTY: 'Q' }); return l ? { nr: l.PLNNR, chars: sel('PLMK', { PLNNR: l.PLNNR }) } : null; };
  qm.createPlan = function (s) {
    ERP.mm.need(s.matnr, s.werks || '1100');
    if (qm.plan(s.matnr)) fail(`An inspection plan already exists for ${s.matnr}`);
    const cs = (s.chars || []).filter((c) => c.kurztext);
    if (!cs.length) fail('Enter at least one characteristic');
    const n = nr('PLNNR');
    ins('MAPL', { MATNR: s.matnr, WERKS: s.werks || '1100', PLNTY: 'Q', PLNNR: n, PLNAL: '1' });
    ins('PLKO', { PLNTY: 'Q', PLNNR: n, PLNAL: '1', WERKS: s.werks || '1100', KTEXT: s.ktext || ERP.matText(s.matnr), STATU: '4', ANDAT: today() });
    cs.forEach((c, i) => {
      const quant = c.typ !== 'Q';
      if (quant && (c.lo === '' || c.hi === '' || +c.lo > +c.hi)) fail(`Characteristic ${(i + 1) * 10}: enter a lower and an upper limit`);
      ins('PLMK', { PLNNR: n, MERKNR: pad((i + 1) * 10, 4), KURZTEXT: c.kurztext, KZQUANT: quant ? 'X' : '', TOLERANZUN: quant ? +c.lo : null, TOLERANZOB: quant ? +c.hi : null, SOLLWERT: quant ? r3((+c.lo + +c.hi) / 2) : null, MASSEINHSW: c.unit || '' });
    });
    emit('INSPLAN', { matnr: s.matnr, plnnr: n });
    return n;
  };
  qm.createLot = function (s) {
    const n = nr('QALS_' + s.art);
    const p = qm.plan(s.matnr);
    ins('QALS', { PRUEFLOS: n, WERK: s.werks, ART: s.art, MATNR: s.matnr, KTEXTLOS: { '01': 'Goods receipt from vendor', '04': 'Goods receipt from production', 89: 'Manual lot' }[s.art], LAGORTCHRG: s.lgort || '', LOSMENGE: r3(s.menge), MENGENEINH: s.meins, GESSTICHPR: Math.min(r3(s.menge), Math.ceil(Math.sqrt(s.menge)) + 1), PLNNR: p ? p.nr : '', EBELN: s.ebeln || '', EBELP: s.ebelp || '', MBLNR: s.mblnr || '', AUFNR: s.aufnr || '', LIFNR: s.lifnr || '', ENSTEHDAT: today(), STAT: 'REL', VCODE: '' });
    emit('LOT', { prueflos: n, matnr: s.matnr, menge: s.menge, art: s.art });
    return n;
  };
  qm.needLot = function (l) { const q = one('QALS', { PRUEFLOS: l }); if (!q) fail(`Inspection lot ${l || '(blank)'} does not exist`); if (q.STAT === 'LTCA') fail(`Inspection lot ${l} was cancelled with its goods receipt`); return q; };
  qm.record = function (lot, res) {
    const q = qm.needLot(lot);
    if (q.VCODE) fail(`Inspection lot ${lot} already has a usage decision`);
    const cs = q.PLNNR ? sel('PLMK', { PLNNR: q.PLNNR }) : [];
    if (!cs.length) fail(`Inspection lot ${lot} has no inspection plan, so there is nothing to record`, 'You can make the usage decision directly.', 'QA11');
    let n = 0;
    cs.forEach((c) => {
      const v = res[c.MERKNR];
      if (v === undefined || v === '') return;
      const ok = c.KZQUANT ? +v >= c.TOLERANZUN && +v <= c.TOLERANZOB : v === 'A';
      const o = one('QAMR', { PRUEFLOS: lot, MERKNR: c.MERKNR });
      const row = { MITTELWERT: c.KZQUANT ? +v : null, CODE1: c.KZQUANT ? '' : v, MBEWERTG: ok ? 'A' : 'R', PRUEFER: ERP.db.user, PRUEFDATUB: today() };
      if (o) upd('QAMR', o, row); else ins('QAMR', { PRUEFLOS: lot, VORGLFNR: '1', MERKNR: c.MERKNR, ...row });
      n++;
    });
    if (!n) fail('Enter at least one result');
    const rs = sel('QAMR', { PRUEFLOS: lot });
    emit('RESULTS', { lot, all: rs.length >= cs.length, bad: rs.filter((r) => r.MBEWERTG === 'R').length });
    return { bad: rs.filter((r) => r.MBEWERTG === 'R').length, open: cs.length - rs.length };
  };
  qm.UD = { A: ['Accepted', 100], AD: ['Accepted with deviation', 80], R: ['Rejected, move to blocked stock', 1] };
  qm.decide = function (lot, code) {
    const q = qm.needLot(lot);
    if (q.VCODE) fail(`Inspection lot ${lot} already has a usage decision`);
    if (!qm.UD[code]) fail('Pick a usage decision code');
    const cs = q.PLNNR ? sel('PLMK', { PLNNR: q.PLNNR }) : [];
    const rs = sel('QAMR', { PRUEFLOS: lot });
    if (rs.length < cs.length) fail(`${cs.length - rs.length} characteristics have no result yet`, 'Record the results first.', 'QE51N');
    if (code === 'A' && rs.some((r) => r.MBEWERTG === 'R')) fail('At least one characteristic was rejected', 'Choose accepted with deviation if you can live with it, or reject the lot.');
    upd('QALS', q, { VCODE: code, STAT: 'UD' });
    ins('QAVE', { PRUEFLOS: lot, VCODE: code, VBEWERTUNG: code === 'R' ? 'R' : 'A', QKENNZAHL: qm.UD[code][1], VDATUM: today(), VNAME: ERP.db.user });
    let r = null;
    if (q.ART !== '89') r = ERP.mm.goodsMvt({ bwart: code === 'R' ? '350' : '321', tcode: 'QA11', bktxt: `Usage decision ${lot}` }, [{ matnr: q.MATNR, werks: q.WERK, lgort: q.LAGORTCHRG, menge: q.LOSMENGE }]);
    emit('UD', { lot, code, matnr: q.MATNR });
    return { mblnr: r && r.mblnr };
  };
  qm.notify = function (s) {
    if (!s.qmtxt) fail('Enter a short description of the problem');
    if (s.qmart === 'Q2' && !s.lifnr) fail('A complaint to a vendor needs a vendor');
    const n = nr('QMEL_Q');
    ins('QMEL', { QMNUM: n, QMART: s.qmart || 'Q3', QMTXT: s.qmtxt, MATNR: s.matnr || '', LIFNUM: s.lifnr || '', RKMNG: r3(s.menge), PRIOK: s.priok || '2', QMDAT: today(), QMNAM: ERP.db.user, STAT: 'OSNO', URSACHE: s.cause || '', TASK: s.task || '', EBELN: s.ebeln || '', PRUEFLOS: s.lot || '' });
    emit('QNOTIF', { qmnum: n, qmart: s.qmart });
    return n;
  };
  qm.vendorScore = () => { const m = {}; sel('QAVE').forEach((v) => { const q = one('QALS', { PRUEFLOS: v.PRUEFLOS }); if (!q || !q.LIFNR) return; const x = m[q.LIFNR] || (m[q.LIFNR] = { lifnr: q.LIFNR, n: 0, s: 0, rej: 0 }); x.n++; x.s += v.QKENNZAHL; if (v.VCODE === 'R') x.rej++; }); return Object.values(m).map((x) => ({ ...x, score: r2(x.s / x.n), name: ERP.vendText(x.lifnr) })); };

  /* ================= Plant maintenance ================= */
  const pm = (ERP.pm = {});
  pm.QMART = { M1: 'Maintenance request', M2: 'Malfunction report', M3: 'Activity report' };
  pm.createFloc = function (s) {
    if (!s.tplnr || !s.pltxt) fail('Enter a functional location and a description');
    const t = s.tplnr.toUpperCase();
    if (one('IFLOT', { TPLNR: t })) fail(`Functional location ${t} already exists`);
    const up = t.includes('-') ? t.slice(0, t.lastIndexOf('-')) : '';
    if (up && !one('IFLOT', { TPLNR: up })) fail(`Superior functional location ${up} does not exist`, 'The label builds the hierarchy: create the level above first.');
    ins('IFLOT', { TPLNR: t, PLTXT: s.pltxt, TPLMA: up, IWERK: '1100', KOSTL: s.kostl || '3000' });
    emit('FLOC', { tplnr: t });
    return t;
  };
  pm.createEqui = function (s) {
    if (!s.eqktx) fail('Enter a description');
    if (s.tplnr && !one('IFLOT', { TPLNR: s.tplnr })) fail(`Functional location ${s.tplnr} does not exist`);
    if (!one('CSKS', { KOSTL: s.kostl })) fail('Enter a valid cost centre', 'Maintenance orders for this equipment settle to it.');
    const n = nr('EQUI');
    ins('EQUI', { EQUNR: n, EQKTX: s.eqktx, EQTYP: s.eqtyp || 'M', HERST: s.herst || '', TYPBZ: s.typbz || '', SERGE: s.serge || '', INBDT: s.inbdt || today(), ANLNR: s.anln1 || '', TPLNR: s.tplnr || '', KOSTL: s.kostl, ARBPL: 'MNT01' });
    emit('EQUI', { equnr: n });
    return n;
  };
  pm.notify = function (s) {
    if (!s.qmtxt) fail('Describe what is wrong or what needs doing');
    const e = s.equnr ? one('EQUI', { EQUNR: s.equnr }) : null;
    if (s.equnr && !e) fail(`Equipment ${s.equnr} does not exist`);
    if (!e && !s.tplnr) fail('Enter an equipment or a functional location', 'Without a technical object the history cannot be evaluated later.');
    const n = nr('QMEL_M');
    ins('QMEL', { QMNUM: n, QMART: s.qmart || 'M2', QMTXT: s.qmtxt, EQUNR: s.equnr || '', TPLNR: s.tplnr || (e ? e.TPLNR : ''), PRIOK: s.priok || '2', QMDAT: s.ausvn || today(), QMNAM: ERP.db.user, MSAUS: s.msaus ? 'X' : '', AUSVN: s.ausvn || today(), AUZTV: s.auztv || '08:00', AUSBS: '', AUZTB: '', AUFNR: '', STAT: 'OSNO', URSACHE: '' });
    emit('PMNOTIF', { qmnum: n, equnr: s.equnr, msaus: !!s.msaus });
    return n;
  };
  pm.createOrder = function (s) {
    const q = s.qmnum ? one('QMEL', { QMNUM: s.qmnum }) : null;
    if (s.qmnum && !q) fail(`Notification ${s.qmnum} does not exist`);
    if (q && q.AUFNR) fail(`Notification ${s.qmnum} already has order ${q.AUFNR}`);
    const eq = s.equnr || (q ? q.EQUNR : '');
    const e = eq ? one('EQUI', { EQUNR: eq }) : null;
    if (!e) fail('Enter a valid equipment');
    if (!s.ktext && !q) fail('Enter a description');
    const ops = (s.ops || []).filter((o) => o.ltxa1);
    if (!ops.length) fail('Enter at least one operation');
    const n = nr('AUFK_PM');
    const rs = nr('RESB');
    ins('AUFK', { AUFNR: n, AUART: s.auart || 'PM01', AUTYP: '30', KTEXT: s.ktext || q.QMTXT, WERKS: '1100', KOKRS: '1000', KOSTV: e.KOSTL, ABSCC: e.KOSTL, PRCTR: (one('CSKS', { KOSTL: e.KOSTL }) || {}).PRCTR || 'P100', STAT: 'CRTD', ERDAT: today(), ERNAM: ERP.db.user, SETTL: '' });
    ins('AFIH', { AUFNR: n, EQUNR: eq, ILOAN: e.TPLNR, QMNUM: s.qmnum || '', PRIOK: s.priok || (q ? q.PRIOK : '2'), WARPL: s.warpl || '', RSNUM: rs });
    ops.forEach((o, i) => ins('AFVC', { AUFNR: n, VORNR: pad((i + 1) * 10, 4), LTXA1: o.ltxa1, ARBPL: o.arbpl || 'MNT01', STEUS: 'PM01', ARBEI: +o.arbei || 1, ISMNW: 0, MGVRG: 0, LMNGA: 0, XMNGA: 0, STAT: '' }));
    (s.comps || []).filter((c) => c.matnr).forEach((c, i) => { const { m, c: mc } = ERP.mm.need(c.matnr, '1100'); ins('RESB', { RSNUM: rs, RSPOS: String(i + 1), AUFNR: n, VORNR: '0010', MATNR: c.matnr, WERKS: '1100', LGORT: mc.LGFSB || 'SP01', BDMNG: r3(c.menge || 1), ENMNG: 0, MEINS: m.MEINS, BDTER: today(), BWART: '261', RGEKZ: '', KZEAR: '' }); });
    if (q) upd('QMEL', q, { AUFNR: n, STAT: 'NOPR ORAS' });
    emit('PMORD', { aufnr: n, qmnum: s.qmnum, equnr: eq });
    if (s.release) pm.release(n);
    return n;
  };
  pm.release = function (aufnr) {
    const a = ERP.pp.needOrder(aufnr, '30');
    if (a.STAT !== 'CRTD') fail(`Order ${aufnr} is already released`);
    upd('AUFK', a, { STAT: 'REL', IDAT1: today() });
    emit('ORDER_RELEASED', { aufnr, autyp: '30' });
    return { missing: ERP.pp.missing(aufnr) };
  };
  pm.confirm = function (s) {
    const a = ERP.pp.needOrder(s.aufnr, '30');
    if (a.STAT !== 'REL') fail(`Order ${s.aufnr} is not released`, 'Release it before confirming time.', 'IW32');
    const o = one('AFVC', { AUFNR: s.aufnr, VORNR: s.vornr });
    if (!o) fail(`Operation ${s.vornr || '(blank)'} does not exist`);
    if (o.STAT === 'CNF') fail(`Operation ${s.vornr} is already finally confirmed`);
    const h = r3(s.hours);
    if (!(h > 0)) fail('Enter the actual hours');
    const wc = one('CRHD', { ARBPL: o.ARBPL });
    const rate = ERP.pp.rate(wc.KOSTL, 'MAIN');
    const amt = r2(h * rate);
    const n = nr('RUECK');
    ins('AFRU', { RUECK: n, RMZHL: '1', AUFNR: s.aufnr, VORNR: s.vornr, BUDAT: s.budat || today(), LMNGA: 0, XMNGA: 0, ISMNW: h, PERNR: s.pernr || '', ARBPL: o.ARBPL, LTXA1: s.txt || '', ERNAM: ERP.db.user });
    upd('AFVC', o, { ISMNW: r3(o.ISMNW + h), STAT: s.final === false ? 'PCNF' : 'CNF' });
    ERP.postCO({ vrgng: 'RKL', budat: s.budat, lines: [{ objnr: 'OR' + s.aufnr, kstar: '943200', amt, qty: h, meinh: 'H', parob: 'KS' + wc.KOSTL, txt: o.LTXA1 }, { objnr: 'KS' + wc.KOSTL, kstar: '943200', amt: -amt, qty: -h, meinh: 'H', parob: 'OR' + s.aufnr, txt: o.LTXA1 }] });
    emit('PMCONF', { aufnr: s.aufnr, hours: h });
    return { rueck: n, amt };
  };
  pm.complete = function (s) {
    const a = ERP.pp.needOrder(s.aufnr, '30');
    ERP.pp.teco(s.aufnr);
    const i = one('AFIH', { AUFNR: s.aufnr });
    const q = i && i.QMNUM ? one('QMEL', { QMNUM: i.QMNUM }) : null;
    if (q) upd('QMEL', q, { STAT: 'NOCO', AUSBS: s.ausbs || today(), AUZTB: s.auztb || '16:00', URSACHE: s.cause || '' });
    return a;
  };
  const dt = (d, t) => { const x = ERP.parse(d); const [h, m] = String(t || '00:00').split(':').map(Number); x.setHours(h || 0, m || 0); return +x; };
  pm.kpi = function (equnr) {
    const e = one('EQUI', { EQUNR: equnr });
    const br = sel('QMEL', { EQUNR: equnr, MSAUS: 'X' });
    const done = br.filter((b) => b.AUSBS);
    const down = done.reduce((a, b) => a + Math.max(0, dt(b.AUSBS, b.AUZTB) - dt(b.AUSVN, b.AUZTV)) / 36e5, 0);
    const span = Math.max(24, diffDays(today(), e.INBDT < addDays(today(), -365) ? addDays(today(), -365) : e.INBDT) * 24);
    const cost = r2(sel('AFIH', { EQUNR: equnr }).reduce((a, i) => a + sel('COEP', (c) => c.OBJNR === 'OR' + i.AUFNR && c.KSTAR !== '920000').reduce((x, c) => x + c.WKGBTR, 0), 0));
    return { n: br.length, down: r2(down), mttr: done.length ? r2(down / done.length) : 0, mtbr: br.length ? r2((span - down) / br.length) : null, avail: r2(((span - down) / span) * 100), cost };
  };
  pm.createPlan = function (s) {
    if (!one('EQUI', { EQUNR: s.equnr })) fail('Enter a valid equipment');
    if (!s.wptxt) fail('Enter a description');
    if (!(+s.zykl > 0)) fail('Enter the cycle in days');
    const n = nr('MPLA');
    ins('MPLA', { WARPL: n, WPTXT: s.wptxt, MPTYP: 'PM', EQUNR: s.equnr, ZYKL1: +s.zykl, ZEIEH: 'TAG', STADT: s.start || today(), ARBEI: +s.arbei || 2, MATNR: s.matnr || '', MENGE: +s.menge || 0, STAT: '' });
    emit('MPLAN', { warpl: n });
    return n;
  };
  pm.schedule = function (warpl) {
    const p = one('MPLA', { WARPL: warpl });
    if (!p) fail(`Maintenance plan ${warpl || '(blank)'} does not exist`);
    if (p.STAT === 'SCHED') fail(`Maintenance plan ${warpl} is already scheduled`);
    let d = p.STADT;
    let i = 0;
    while (diffDays(d, p.STADT) <= 365 && i < 24) { d = addDays(p.STADT, ++i * p.ZYKL1); ins('MHIS', { WARPL: warpl, ABNUM: i, NPLDA: d, HORDA: addDays(d, -7), STATUS: 'Hold', AUFNR: '' }); }
    upd('MPLA', p, { STAT: 'SCHED' });
    emit('MPLAN_SCHED', { warpl, n: i });
    return i;
  };
  /** IP30: turn calls that are due into orders */
  pm.deadline = function (days) {
    const lim = addDays(today(), +days || 0);
    const due = sel('MHIS', (m) => m.STATUS === 'Hold' && m.HORDA <= lim);
    const made = due.map((m) => { const p = one('MPLA', { WARPL: m.WARPL }); const n = pm.createOrder({ auart: 'PM02', equnr: p.EQUNR, ktext: p.WPTXT, warpl: p.WARPL, ops: [{ ltxa1: p.WPTXT, arbei: p.ARBEI }], comps: p.MATNR ? [{ matnr: p.MATNR, menge: p.MENGE }] : [] }); upd('MHIS', m, { STATUS: 'Called', AUFNR: n }); return { warpl: m.WARPL, aufnr: n, date: m.NPLDA, txt: p.WPTXT }; });
    ERP.job('IP30', `${made.length} orders created from maintenance plans`);
    emit('DEADLINE', { made });
    return made;
  };
  pm.measure = function (s) {
    if (!one('EQUI', { EQUNR: s.equnr })) fail('Enter a valid equipment');
    if (s.value === '' || s.value === undefined) fail('Enter the reading');
    const n = nr('IMRG');
    ins('IMRG', { MDOCM: pad(n, 6), EQUNR: s.equnr, PTTXT: s.point || 'Running hours', RECDV: +s.value, RECDU: s.unit || 'H', IDATE: s.date || today(), READR: ERP.db.user });
    emit('MEASURE', { equnr: s.equnr });
    return pad(n, 6);
  };

  /* ================= Project system ================= */
  const ps = (ERP.ps = {});
  ps.create = function (s) {
    if (!s.pspid || !s.post1) fail('Enter a project number and a description');
    const id = s.pspid.toUpperCase().trim();
    if (one('PROJ', { PSPID: id })) fail(`Project ${id} already exists`);
    const ws = (s.wbs || []).filter((w) => w.posid);
    if (!ws.length) fail('Enter at least one WBS element');
    ins('PROJ', { PSPID: id, POST1: s.post1, VERNR: s.vernr || '', PLFAZ: s.start || today(), PLSEZ: s.end || addDays(today(), 90), VBUKR: '1000', STAT: 'CRTD', ERDAT: today() });
    ws.forEach((w) => {
      const p = w.posid.toUpperCase().trim();
      if (one('PRPS', { POSID: p })) fail(`WBS element ${p} already exists`);
      const up = p.includes('.') ? p.slice(0, p.lastIndexOf('.')) : '';
      if (up && !one('PRPS', { POSID: up })) fail(`WBS element ${p}: level above (${up}) is missing`, 'The dots build the hierarchy. Enter the upper element first.');
      ins('PRPS', { POSID: p, PSPHI: id, POST1: w.post1 || '', STUFE: p.split('.').length, UP: up, BELKZ: w.belkz === false ? '' : 'X', PRCTR: 'P100', STAT: 'CRTD', PLAN: r2(w.plan || 0), BUDGET: 0, PROZS: 0, ABSCC: '' });
    });
    emit('PROJECT', { pspid: id, wbs: ws.map((w) => w.posid.toUpperCase()) });
    return id;
  };
  ps.release = function (pspid) {
    const p = one('PROJ', { PSPID: pspid });
    if (!p) fail(`Project ${pspid || '(blank)'} does not exist`);
    if (p.STAT === 'REL') fail(`Project ${pspid} is already released`);
    upd('PROJ', p, { STAT: 'REL' });
    sel('PRPS', { PSPHI: pspid }).forEach((w) => w.STAT === 'CRTD' && upd('PRPS', w, { STAT: 'REL' }));
    emit('PROJECT_RELEASED', { pspid });
  };
  ps.budget = function (pspid, m) {
    Object.entries(m).forEach(([posid, v]) => {
      const w = one('PRPS', { POSID: posid });
      if (!w || w.PSPHI !== pspid) fail(`WBS element ${posid} does not belong to project ${pspid}`);
      if (+v < 0) fail('A budget cannot be negative');
      const used = ps.assigned(posid);
      if (+v && +v < used) fail(`WBS element ${posid} already has ${fnum(used)} assigned, the budget cannot go below that`);
      upd('PRPS', w, { BUDGET: r2(v) });
    });
    emit('BUDGET', { pspid });
  };
  ps.actual = (posid) => r2(sel('COEP', (c) => c.OBJNR === 'PR' + posid && c.KSTAR !== '490000').reduce((a, c) => a + c.WKGBTR, 0));
  ps.commitment = (posid) => r2(sel('EKPO', (p) => p.PS_PSP_PNR === posid && !p.LOEKZ && !p.ELIKZ).reduce((a, p) => a + Math.max(0, p.NETWR - (ERP.mm.poItem(p.EBELN, p.EBELP).gr * p.NETPR) / p.PEINH), 0));
  ps.assigned = (posid) => r2(ps.actual(posid) + ps.commitment(posid));
  ps.checkBudget = function (posid, amt) {
    const w = one('PRPS', { POSID: posid });
    if (!w) fail(`WBS element ${posid} does not exist`);
    if (!w.BUDGET) return;
    const used = ps.assigned(posid);
    if (r2(used + amt) > w.BUDGET) fail(`Budget of WBS element ${posid} exceeded by ${fnum(used + amt - w.BUDGET)}`, `Budget ${fnum(w.BUDGET)}, already assigned ${fnum(used)}, this posting ${fnum(amt)}. Raise the budget or reduce the amount.`, 'CJ30');
  };
  ps.progress = function (posid, pct) { const w = one('PRPS', { POSID: posid }); if (!w) fail(`WBS element ${posid} does not exist`); if (+pct < 0 || +pct > 100) fail('Progress is a percentage between 0 and 100'); upd('PRPS', w, { PROZS: +pct }); emit('PROGRESS', { posid, pct: +pct }); };
  ps.settle = function (s) {
    const w = one('PRPS', { POSID: s.posid });
    if (!w) fail(`WBS element ${s.posid || '(blank)'} does not exist`);
    const bal = ERP.pp.balance('PR' + s.posid);
    if (!(bal > 0)) fail(`WBS element ${s.posid} has nothing to settle`);
    let r;
    if (s.anln1) {
      const { cls } = aa.need(s.anln1);
      r = ERP.postFI({ blart: 'AA', budat: s.budat, awtyp: 'AUAK', tcode: 'CJ88', bktxt: `Settlement ${s.posid}`, lines: [{ koart: 'A', shkzg: 'S', hkont: cls.KTANSW, dmbtr: bal, anln1: s.anln1, sgtxt: `Capitalised from ${s.posid}` }, { koart: 'S', shkzg: 'H', hkont: '490000', dmbtr: bal, posid: s.posid, sgtxt: 'Own work capitalised' }] });
      aa.acquire(s.anln1, bal, s.budat || today(), '110');
    } else {
      if (!one('CSKS', { KOSTL: s.kostl })) fail('Enter a receiver: an asset or a cost centre');
      r = { belnr: ERP.postCO({ vrgng: 'KOAO', budat: s.budat, txt: `Settlement ${s.posid}`, lines: [{ objnr: 'PR' + s.posid, kstar: '920000', amt: -bal, parob: 'KS' + s.kostl }, { objnr: 'KS' + s.kostl, kstar: '920000', amt: bal, parob: 'PR' + s.posid }] }) };
    }
    emit('PS_SETTLED', { posid: s.posid, amt: bal, anln1: s.anln1 });
    return { ...r, amt: bal };
  };

  /* ================= HR and payroll ================= */
  const hr = (ERP.hr = {});
  hr.IT = { '0000': 'Actions', '0001': 'Organisational assignment', '0002': 'Personal data', '0006': 'Address', '0007': 'Planned working time', '0008': 'Basic pay', '0009': 'Bank details', 2001: 'Absences', 2006: 'Absence quotas' };
  hr.now = (infty, pernr, on) => { const d = on || today(); return sel('PA' + infty, (r) => r.PERNR === pernr && r.BEGDA <= d && r.ENDDA >= d).pop() || sel('PA' + infty, { PERNR: pernr }).pop() || null; };
  hr.name = (p) => { const r = hr.now('0002', p); return r ? `${r.VORNA} ${r.NACHN}` : ''; };
  hr.active = (p, on) => { const r = hr.now('0000', p, on); return !!r && r.STAT2 === '3' && sel('PA0000', { PERNR: p })[0].BEGDA <= (on || today()); };
  hr.locked = () => { const c = one('T569V', { ABKRS: 'IN' }); return !!c && c.STATE === 'R'; };
  const it = (infty, pernr, begda, x) => ins('PA' + infty, { PERNR: pernr, BEGDA: begda, ENDDA: '9999-12-31', AEDTM: today(), UNAME: ERP.db.user, ...x });
  /** Create a new time slice: the old record ends the day before */
  hr.maintain = function (infty, pernr, begda, x) {
    if (hr.locked()) fail('Payroll area IN is locked for the payroll run', 'Master data cannot change while payroll is released. Set the control record to exit first.', 'PA03');
    const old = hr.now(infty, pernr, begda);
    if (old && old.ENDDA === '9999-12-31') {
      if (old.BEGDA >= begda) { upd('PA' + infty, old, x); emit('INFOTYPE', { infty, pernr }); return; }
      upd('PA' + infty, old, { ENDDA: addDays(begda, -1) });
    }
    const { PERNR, BEGDA, ENDDA, ...rest } = old || {};
    it(infty, pernr, begda, { ...rest, ...x });
    emit('INFOTYPE', { infty, pernr });
  };
  hr.hire = function (s) {
    if (hr.locked()) fail('Payroll area IN is locked for the payroll run', '', 'PA03');
    if (!s.vorna || !s.nachn) fail('Enter first and last name');
    if (!s.begda) fail('Enter the start date');
    const pos = one('HRP1000', { OTYPE: 'S', OBJID: s.plans });
    if (!pos) fail('Pick a position', 'In organisational management people fill positions. Create a vacant position first if there is none.', 'PPOME');
    if (pos.HOLDER) fail(`Position ${pos.STEXT} is already filled by ${hr.name(pos.HOLDER)}`);
    if (!(+s.basic > 0)) fail('Enter a basic salary');
    const org = one('HRP1000', { OTYPE: 'O', OBJID: pos.PARENT });
    const p = nr('PERNR');
    it('0000', p, s.begda, { MASSN: '01', MNTXT: 'Hiring', STAT2: '3' });
    it('0001', p, s.begda, { ENAME: `${s.vorna} ${s.nachn}`, BUKRS: '1000', WERKS: '1100', PERSG: s.persg || '1', PERSK: s.persk || 'E1', ORGEH: org.OBJID, PLANS: pos.OBJID, KOSTL: org.KOSTL, ABKRS: 'IN' });
    it('0002', p, s.begda, { VORNA: s.vorna, NACHN: s.nachn, GBDAT: s.gbdat || '', GESCH: s.gesch || '' });
    it('0006', p, s.begda, { ORT01: s.city || '', LAND1: 'IN' });
    it('0007', p, s.begda, { SCHKZ: 'GENERAL', WOSTD: 40 });
    it('0008', p, s.begda, { TRFGR: s.trfgr || 'G4', LGA01: '1000', BET01: r2(s.basic), LGA02: '1010', BET02: r2(s.hra !== undefined && s.hra !== '' ? s.hra : +s.basic * 0.4), LGA03: '1020', BET03: r2(s.spl || 0) });
    it('0009', p, s.begda, { BANKN: s.bank || 'Paid by bank transfer', ZLSCH: 'T' });
    [['01', 'Earned leave', 18], ['02', 'Casual leave', 8], ['03', 'Sick leave', 7]].forEach(([k, t, n]) => it('2006', p, s.begda, { KTART: k, KTEXT: t, ANZHL: n, KVERB: 0 }));
    upd('HRP1000', pos, { HOLDER: p });
    emit('HIRE', { pernr: p, plans: s.plans });
    return p;
  };
  hr.transfer = function (s) {
    const pos = one('HRP1000', { OTYPE: 'S', OBJID: s.plans });
    if (!pos) fail('Pick the new position');
    if (pos.HOLDER) fail(`Position ${pos.STEXT} is already filled`);
    if (!hr.active(s.pernr)) fail(`Employee ${s.pernr || '(blank)'} is not active`);
    const org = one('HRP1000', { OTYPE: 'O', OBJID: pos.PARENT });
    const old = one('HRP1000', { OTYPE: 'S', HOLDER: s.pernr });
    if (old) upd('HRP1000', old, { HOLDER: '' });
    hr.maintain('0000', s.pernr, s.begda, { MASSN: '02', MNTXT: 'Organisational change', STAT2: '3' });
    hr.maintain('0001', s.pernr, s.begda, { ORGEH: org.OBJID, PLANS: pos.OBJID, KOSTL: org.KOSTL });
    upd('HRP1000', pos, { HOLDER: s.pernr });
    emit('TRANSFER', { pernr: s.pernr });
  };
  hr.leave = function (s) {
    if (!hr.active(s.pernr)) fail(`Employee ${s.pernr || '(blank)'} is not active`);
    hr.maintain('0000', s.pernr, s.begda, { MASSN: '10', MNTXT: 'Leaving', STAT2: '0' });
    const old = one('HRP1000', { OTYPE: 'S', HOLDER: s.pernr });
    if (old) upd('HRP1000', old, { HOLDER: '' });
    emit('TERMINATE', { pernr: s.pernr });
  };
  hr.workdays = (a, b) => { let n = 0; for (let d = a; d <= b; d = addDays(d, 1)) { const w = ERP.parse(d).getDay(); if (w !== 0 && w !== 6) n++; } return n; };
  hr.AW = { '0100': ['Earned leave', '01'], '0110': ['Casual leave', '02'], '0200': ['Sick leave', '03'], '0900': ['Leave without pay', ''] };
  hr.absence = function (s) {
    if (hr.locked()) fail('Payroll area IN is locked for the payroll run', '', 'PA03');
    if (!hr.active(s.pernr)) fail(`Employee ${s.pernr || '(blank)'} does not exist or is not active`);
    const t = hr.AW[s.awart];
    if (!t) fail('Pick an absence type');
    if (!s.begda || !s.endda || s.endda < s.begda) fail('Enter a valid from and to date');
    if (sel('PA2001', (r) => r.PERNR === s.pernr && r.BEGDA <= s.endda && r.ENDDA >= s.begda).length) fail('Another absence is already recorded in this period', 'Time constraint: absences of one person cannot overlap.');
    const days = hr.workdays(s.begda, s.endda);
    if (!days) fail('The period contains no working days');
    if (t[1]) {
      const q = one('PA2006', { PERNR: s.pernr, KTART: t[1] });
      if (!q || q.ANZHL - q.KVERB < days) fail(`Not enough ${t[0].toLowerCase()}: ${days} days requested, ${q ? q.ANZHL - q.KVERB : 0} left`, 'Pick another absence type, or record leave without pay.');
      upd('PA2006', q, { KVERB: q.KVERB + days });
    }
    ins('PA2001', { PERNR: s.pernr, BEGDA: s.begda, ENDDA: s.endda, AWART: s.awart, ATEXT: t[0], ABWTG: days, AEDTM: today(), UNAME: ERP.db.user });
    emit('ABSENCE', { pernr: s.pernr, days, awart: s.awart });
    return days;
  };
  hr.control = function (state) {
    const c = one('T569V', { ABKRS: 'IN' });
    if (state === 'R' && c.STATE === 'R') fail('The payroll area is already released');
    if (state === 'X' && c.STATE !== 'R') fail('The payroll area is not released');
    upd('T569V', c, { STATE: state });
    emit('PAYCTRL', { state });
  };
  /** One employee's payroll for a month 'YYYY-MM'. Statutory rates are simplified for training. */
  hr.calcOne = function (p, month) {
    const from = month + '-01';
    const to = monthEnd(from);
    const pay = hr.now('0008', p, to);
    const org = hr.now('0001', p, to);
    if (!pay || !org || !hr.active(p, to)) return null;
    const wd = hr.workdays(from, to);
    const start = sel('PA0000', { PERNR: p })[0].BEGDA;
    const lwp = sel('PA2001', (r) => r.PERNR === p && r.AWART === '0900' && r.BEGDA <= to && r.ENDDA >= from).reduce((a, r) => a + hr.workdays(r.BEGDA < from ? from : r.BEGDA, r.ENDDA > to ? to : r.ENDDA), 0);
    const late = start > from ? hr.workdays(from, addDays(start, -1)) : 0;
    const f = Math.max(0, wd - lwp - late) / wd;
    const basic = r2(pay.BET01 * f);
    const hra = r2(pay.BET02 * f);
    const spl = r2(pay.BET03 * f);
    const gross = r2(basic + hra + spl);
    const pf = r2(Math.min(basic, 15000) * 0.12);
    const pt = gross > 10000 ? 200 : 0;
    const tds = gross > 100000 ? r2((gross - 100000) * 0.1) : 0;
    return { p, name: org.ENAME, kostl: org.KOSTL, wd, paid: r2(wd - lwp - late), lwp, basic, hra, spl, gross, pf, pt, tds, epf: pf, net: r2(gross - pf - pt - tds) };
  };
  hr.payroll = function (s) {
    const c = one('T569V', { ABKRS: 'IN' });
    const emps = [...new Set(T('PA0000').map((r) => r.PERNR))].map((p) => hr.calcOne(p, s.month)).filter((x) => x && x.gross > 0);
    if (!emps.length) fail('No active employees in this period');
    if (s.test) return emps;
    if (c.STATE !== 'R') fail('The payroll area is not released', 'Release the control record first. That locks master data, so nothing changes under the run.', 'PA03');
    if (T('HRPY_RGDIR').some((r) => r.FPPER === s.month.replace('-', '') && r.POSTED)) fail(`Payroll for ${s.month} is already posted to accounting`);
    sel('HRPY_RGDIR', { FPPER: s.month.replace('-', '') }).forEach((r) => { sel('RT', { PERNR: r.PERNR, SEQNR: r.SEQNR }).forEach((x) => del('RT', x)); del('HRPY_RGDIR', r); });
    emps.forEach((e) => {
      const seq = nr('SEQ');
      ins('HRPY_RGDIR', { PERNR: e.p, SEQNR: seq, FPPER: s.month.replace('-', ''), PAYDT: monthEnd(s.month + '-01'), SRTZA: 'A', POSTED: '' });
      [['1000', 'Basic salary', e.basic], ['1010', 'House rent allowance', e.hra], ['1020', 'Special allowance', e.spl], ['/101', 'Total gross', e.gross], ['/3F1', 'Employee PF', -e.pf], ['/3P1', 'Professional tax', -e.pt], ['/460', 'Income tax', -e.tds], ['/3F3', 'Employer PF', e.epf], ['/560', 'Amount paid', e.net]].forEach(([l, t, a]) => { if (a) ins('RT', { PERNR: e.p, SEQNR: seq, LGART: l, LGTXT: t, BETRG: a }); });
    });
    ERP.job(`Payroll IN ${s.month}`, `${emps.length} employees, net ${fnum(emps.reduce((a, e) => a + e.net, 0))} INR`);
    emit('PAYROLL', { month: s.month, n: emps.length });
    return emps;
  };
  hr.postFI = function (month) {
    const per = month.replace('-', '');
    const rs = sel('HRPY_RGDIR', { FPPER: per });
    if (!rs.length) fail(`No payroll results for ${month}`, 'Run payroll first.', 'PC00_M40_CALC');
    if (rs.some((r) => r.POSTED)) fail(`Payroll for ${month} is already posted`);
    if (hr.locked()) fail('Payroll is still released', 'Finish the run: set the control record to exit, then post.', 'PA03');
    const by = {};
    const t = { net: 0, pf: 0, pt: 0, tds: 0 };
    rs.forEach((r) => {
      const v = {};
      sel('RT', { PERNR: r.PERNR, SEQNR: r.SEQNR }).forEach((x) => (v[x.LGART] = x.BETRG));
      const k = hr.now('0001', r.PERNR, r.PAYDT).KOSTL;
      const o = by[k] || (by[k] = { g: 0, e: 0 });
      o.g = r2(o.g + (v['/101'] || 0));
      o.e = r2(o.e + (v['/3F3'] || 0));
      t.net = r2(t.net + (v['/560'] || 0));
      t.pf = r2(t.pf - (v['/3F1'] || 0) + (v['/3F3'] || 0));
      t.pt = r2(t.pt - (v['/3P1'] || 0));
      t.tds = r2(t.tds - (v['/460'] || 0));
    });
    const L = [];
    Object.entries(by).forEach(([k, o]) => { L.push({ koart: 'S', shkzg: 'S', hkont: '440000', dmbtr: o.g, kostl: k, sgtxt: 'Gross salaries' }); if (o.e) L.push({ koart: 'S', shkzg: 'S', hkont: '440100', dmbtr: o.e, kostl: k, sgtxt: 'Employer PF' }); });
    [['240000', t.net, 'Net salaries payable'], ['240100', t.pf, 'PF payable'], ['240200', t.pt, 'Professional tax payable'], ['240300', t.tds, 'Income tax withheld']].forEach(([a, v, x]) => v && L.push({ koart: 'S', shkzg: 'H', hkont: a, dmbtr: v, sgtxt: x }));
    const r = ERP.postFI({ blart: 'PY', budat: rs[0].PAYDT, awtyp: 'HRPAY', tcode: 'PC00_M99_CIPE', bktxt: `Payroll ${month}`, lines: L });
    rs.forEach((x) => upd('HRPY_RGDIR', x, { POSTED: r.belnr }));
    emit('PAYROLL_POSTED', { month, belnr: r.belnr });
    return r;
  };
  hr.createPosition = function (s) {
    const o = one('HRP1000', { OTYPE: 'O', OBJID: s.orgeh });
    if (!o) fail('Pick an organisational unit');
    if (!s.stext) fail('Enter a position title');
    const n = nr('HRP');
    ins('HRP1000', { OTYPE: 'S', OBJID: n, SHORT: s.stext.slice(0, 12), STEXT: s.stext, PARENT: s.orgeh, KOSTL: '', HOLDER: '' });
    emit('POSITION', { objid: n });
    return n;
  };
  hr.createOrg = function (s) {
    if (!s.stext) fail('Enter a name for the organisational unit');
    if (!one('HRP1000', { OTYPE: 'O', OBJID: s.parent })) fail('Pick the unit above it');
    if (!one('CSKS', { KOSTL: s.kostl })) fail('Enter a valid cost centre');
    const n = nr('HRP');
    ins('HRP1000', { OTYPE: 'O', OBJID: n, SHORT: s.stext.slice(0, 12), STEXT: s.stext, PARENT: s.parent, KOSTL: s.kostl, HOLDER: '' });
    emit('ORGUNIT', { objid: n });
    return n;
  };
  /** CAT2: working time to a cost centre, order or project */
  hr.timesheet = function (s) {
    const o = hr.now('0001', s.pernr);
    if (!o || !hr.active(s.pernr)) fail(`Employee ${s.pernr || '(blank)'} does not exist or is not active`);
    const rows = (s.rows || []).filter((r) => +r.hours);
    if (!rows.length) fail('Enter hours on at least one line');
    const from = one('COST', { KOSTL: o.KOSTL, LSTAR: 'LABR' }) ? o.KOSTL : '3200';
    return rows.map((r) => {
      if (+r.hours > 24) fail('A day has 24 hours');
      const x = co.allocate({ from, lstar: 'LABR', qty: r.hours, aufnr: r.aufnr, posid: r.posid, to: r.kostl, budat: r.date, txt: `${o.ENAME}: ${r.txt || 'time'}` });
      ins('CATSDB', { PERNR: s.pernr, WORKDATE: r.date || today(), CATSHOURS: +r.hours, RAUFNR: r.aufnr || '', POSID: r.posid || '', RKOSTL: r.kostl || '', LTXA1: r.txt || '', STATUS: '30', BELNR: x.belnr });
      emit('TIMESHEET', { pernr: s.pernr, hours: +r.hours, posid: r.posid });
      return x;
    });
  };

  /* ================= Warehouse management ================= */
  const wm = (ERP.wm = {});
  wm.managed = (werks, lgort) => { const r = one('T320', { WERKS: werks, LGORT: lgort }); return r ? r.LGNUM : ''; };
  const quant = (ln, matnr, lt, bin) => one('LQUA', { LGNUM: ln, MATNR: matnr, LGTYP: lt, LGPLA: bin });
  const putQ = (ln, matnr, lt, bin, q, date) => { const o = quant(ln, matnr, lt, bin); if (o) upd('LQUA', o, { GESME: r3(o.GESME + q) }); else ins('LQUA', { LGNUM: ln, LQNUM: nr('LQUA'), MATNR: matnr, LGTYP: lt, LGPLA: bin, GESME: r3(q), AUSME: 0, WDATU: date || today() }); };
  const takeQ = (ln, matnr, lt, bin, q) => { const o = quant(ln, matnr, lt, bin); if (!o || o.GESME < q) fail(`Bin ${lt} ${bin} holds only ${fqty(o ? o.GESME : 0)} of ${matnr}`); const n = r3(o.GESME - q); if (n === 0) del('LQUA', o); else upd('LQUA', o, { GESME: n }); return o.WDATU; };
  wm.onReceipt = function (matnr, werks, lgort, q, ref) {
    const ln = wm.managed(werks, lgort);
    if (!ln) return;
    putQ(ln, matnr, '902', ref, q);
    const n = pad(nr('LTBK'), 6);
    ins('LTBK', { LGNUM: ln, TBNUM: n, BWLVS: '101', MATNR: matnr, MENGA: r3(q), TAMEN: 0, BENUM: ref, STATU: '', BDATU: today() });
    emit('TR', { tbnum: n, matnr });
  };
  wm.onIssue = function (matnr, werks, lgort, q) {
    const ln = wm.managed(werks, lgort);
    if (!ln) return;
    let left = q;
    sel('LQUA', (x) => x.LGNUM === ln && x.MATNR === matnr && x.LGTYP !== '916').sort((a, b) => (a.WDATU < b.WDATU ? -1 : 1)).forEach((x) => { const t = Math.min(left, r3(x.GESME - x.AUSME)); if (t > 0) { takeQ(ln, matnr, x.LGTYP, x.LGPLA, t); left = r3(left - t); } });
    if (left > 0) fail(`Warehouse ${ln} has no free bin stock for ${fqty(left)} of ${matnr}`, 'Stock may be reserved for picking, or still waiting in the goods receipt area.', 'LS24');
  };
  wm.onDelivery = function (matnr, werks, lgort, q, vbeln) { const ln = wm.managed(werks, lgort); if (ln) takeQ(ln, matnr, '916', vbeln, q); };
  wm.emptyBin = (ln, skip) => sel('LAGP', { LGNUM: ln, LGTYP: '001' }).find((b) => !skip.includes(b.LGPLA) && !T('LQUA').some((q) => q.LGNUM === ln && q.LGTYP === '001' && q.LGPLA === b.LGPLA) && !T('LTAP').some((t) => t.LGNUM === ln && !t.PQUIT && t.NLTYP === '001' && t.NLPLA === b.LGPLA));
  const newTO = (ln, h, lines) => {
    const n = pad(nr('LTAK'), 6);
    ins('LTAK', { LGNUM: ln, TANUM: n, BWLVS: h.bwlvs, BDATU: today(), VBELN: h.vbeln || '', TBNUM: h.tbnum || '', KQUIT: '', BNAME: ERP.db.user });
    lines.forEach((l, i) => ins('LTAP', { LGNUM: ln, TANUM: n, TAPOS: i + 1, MATNR: l.matnr, VLTYP: l.vt, VLPLA: l.vp, NLTYP: l.nt, NLPLA: l.np, VSOLM: r3(l.q), VISTM: 0, PQUIT: '', POSNR: l.posnr || '' }));
    return n;
  };
  /** LT06 / LT04: put away what a receipt left in the goods receipt area */
  wm.putaway = function (tbnum) {
    const t = one('LTBK', { TBNUM: tbnum });
    if (!t) fail(`Transfer requirement ${tbnum || '(blank)'} does not exist`);
    if (t.STATU === 'E') fail(`Transfer requirement ${tbnum} is already completed`);
    const PAL = 50; // pieces per pallet place
    const used = [];
    const lines = [];
    let left = r3(t.MENGA - t.TAMEN);
    while (left > 0) {
      const b = wm.emptyBin(t.LGNUM, used);
      if (!b) fail('The high rack has no empty bin left', 'Create more bins, or free one with a bin to bin transfer.', 'LS01N');
      used.push(b.LGPLA);
      const q = Math.min(PAL, left);
      lines.push({ matnr: t.MATNR, vt: '902', vp: t.BENUM, nt: '001', np: b.LGPLA, q });
      left = r3(left - q);
    }
    const n = newTO(t.LGNUM, { bwlvs: '101', tbnum }, lines);
    upd('LTBK', t, { TAMEN: t.MENGA, STATU: 'E' });
    emit('TO', { tanum: n, kind: 'putaway' });
    return n;
  };
  /** LT03: pick a delivery, oldest stock first */
  wm.pickTO = function (vbeln) {
    const h = one('LIKP', { VBELN: vbeln });
    if (!h) fail(`Delivery ${vbeln || '(blank)'} does not exist`);
    if (!h.LVSTK) fail(`Delivery ${vbeln} does not ship from a warehouse-managed location`, 'Enter the picked quantities directly in the delivery.', 'VL02N');
    if (h.LVSTK !== 'A') fail(`A transfer order for delivery ${vbeln} already exists`, 'Confirm it.', 'LT12');
    const lines = [];
    const plan = {};
    let ln = '';
    sel('LIPS', { VBELN: vbeln }).forEach((l) => {
      ln = wm.managed(l.WERKS, l.LGORT);
      let left = l.LFIMG;
      sel('LQUA', (x) => x.LGNUM === ln && x.MATNR === l.MATNR && ['001', '002'].includes(x.LGTYP)).sort((a, b) => (a.WDATU + a.LGPLA < b.WDATU + b.LGPLA ? -1 : 1)).forEach((x) => {
        const free = r3(x.GESME - x.AUSME - (plan[x.LQNUM] || 0));
        const t = Math.min(free, left);
        if (t > 0) { plan[x.LQNUM] = (plan[x.LQNUM] || 0) + t; lines.push({ matnr: l.MATNR, vt: x.LGTYP, vp: x.LGPLA, nt: '916', np: vbeln, q: t, posnr: l.POSNR, lq: x }); left = r3(left - t); }
      });
      if (left > 0) fail(`Only ${fqty(l.LFIMG - left)} of ${l.MATNR} is available in storage bins`, 'Received stock must be put away before it can be picked.', 'LT06');
    });
    lines.forEach((l) => upd('LQUA', l.lq, { AUSME: r3(l.lq.AUSME + l.q) }));
    const n = newTO(ln, { bwlvs: '601', vbeln }, lines);
    upd('LIKP', h, { LVSTK: 'B' });
    emit('TO', { tanum: n, kind: 'pick', vbeln });
    return n;
  };
  wm.manualTO = function (s) {
    const ln = 'W01';
    if (!(+s.menge > 0)) fail('Enter a quantity');
    if (!one('LAGP', { LGNUM: ln, LGTYP: s.nltyp || '001', LGPLA: s.nlpla })) fail(`Destination bin ${s.nltyp || '001'} ${s.nlpla || '(blank)'} does not exist`, 'Create it, or pick one with the value help.', 'LS01N');
    const o = quant(ln, s.matnr, s.vltyp || '001', s.vlpla);
    if (!o || o.GESME - o.AUSME < +s.menge) fail(`Source bin holds only ${fqty(o ? o.GESME - o.AUSME : 0)} free pieces of ${s.matnr}`);
    upd('LQUA', o, { AUSME: r3(o.AUSME + +s.menge) });
    const n = newTO(ln, { bwlvs: '999' }, [{ matnr: s.matnr, vt: s.vltyp || '001', vp: s.vlpla, nt: s.nltyp || '001', np: s.nlpla, q: +s.menge }]);
    emit('TO', { tanum: n, kind: 'manual' });
    return n;
  };
  wm.confirm = function (tanum) {
    const h = one('LTAK', { TANUM: tanum });
    if (!h) fail(`Transfer order ${tanum || '(blank)'} does not exist`);
    if (h.KQUIT) fail(`Transfer order ${tanum} is already confirmed`);
    sel('LTAP', { TANUM: tanum }).forEach((l) => {
      const src = quant(h.LGNUM, l.MATNR, l.VLTYP, l.VLPLA);
      if (src && h.BWLVS !== '101') upd('LQUA', src, { AUSME: r3(Math.max(0, src.AUSME - l.VSOLM)) });
      const d = takeQ(h.LGNUM, l.MATNR, l.VLTYP, l.VLPLA, l.VSOLM);
      putQ(h.LGNUM, l.MATNR, l.NLTYP, l.NLPLA, l.VSOLM, d);
      upd('LTAP', l, { PQUIT: 'X', VISTM: l.VSOLM });
      if (h.VBELN) { const p = one('LIPS', { VBELN: h.VBELN, POSNR: l.POSNR }); upd('LIPS', p, { PIKMG: r3(p.PIKMG + l.VSOLM) }); }
    });
    upd('LTAK', h, { KQUIT: 'X', QDATU: today() });
    if (h.VBELN) upd('LIKP', one('LIKP', { VBELN: h.VBELN }), { LVSTK: 'C', KOSTK: 'C' });
    emit('TO_CONFIRMED', { tanum, vbeln: h.VBELN });
    return h;
  };
  wm.createBin = function (s) {
    if (!/^[A-Z0-9-]{3,10}$/.test((s.lgpla || '').toUpperCase())) fail('Enter a bin name such as 02-01-01');
    const b = s.lgpla.toUpperCase();
    if (one('LAGP', { LGNUM: 'W01', LGTYP: s.lgtyp || '001', LGPLA: b })) fail(`Bin ${b} already exists`);
    ins('LAGP', { LGNUM: 'W01', LGTYP: s.lgtyp || '001', LGPLA: b, LGBER: '001' });
    emit('BIN', { lgpla: b });
    return b;
  };
  wm.compare = function () {
    return sel('T320').flatMap((t) => sel('MARD', { WERKS: t.WERKS, LGORT: t.LGORT }).map((m) => { const w = r3(sel('LQUA', { LGNUM: t.LGNUM, MATNR: m.MATNR }).reduce((a, q) => a + q.GESME, 0)); const im = r3(m.LABST + m.INSME + m.SPEME); return { matnr: m.MATNR, werks: t.WERKS, lgort: t.LGORT, im, wm: w, diff: r3(im - w) }; }));
  };

  /* ================= System administration ================= */
  const sy = (ERP.sy = {});
  sy.roles = () => { const u = one('USR02', { BNAME: ERP.db.user }); return u ? sel('AGR_USERS', { UNAME: u.BNAME }).map((a) => one('AGR_DEFINE', { AGR_NAME: a.AGR_NAME })).filter(Boolean) : []; };
  sy.allowed = function (tc, mod) {
    const rs = sy.roles();
    return rs.some((r) => r.MODS === '*' || r.MODS.split(',').includes(mod) || (r.TCODES || '').split(',').includes(tc));
  };
  sy.createUser = function (s) {
    const b = (s.bname || '').toUpperCase().trim();
    if (!/^[A-Z][A-Z0-9_]{2,11}$/.test(b)) fail('Enter a user name of 3 to 12 letters and digits');
    if (one('USR02', { BNAME: b })) fail(`User ${b} already exists`);
    if (!s.roles || !s.roles.length) fail('Assign at least one role', 'A user without a role can log on but is not allowed to do anything.');
    ins('USR02', { BNAME: b, NAME: s.name || b, USTYP: 'A', UFLAG: '0', ERDAT: today() });
    s.roles.forEach((r) => ins('AGR_USERS', { AGR_NAME: r, UNAME: b, FROM_DAT: today(), TO_DAT: '9999-12-31' }));
    emit('USER', { bname: b, roles: s.roles });
    return b;
  };
})(typeof window !== 'undefined' ? window : globalThis);
