/* Abhyas ERP - sales and distribution: pricing, orders, availability, credit, delivery, billing */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  const { r2, r3, T, sel, one, ins, upd, nr, fail, emit, addDays, fdate, fnum, fqty, cfg } = ERP;
  const today = () => ERP.today();
  const sd = (ERP.sd = {});

  sd.AUART = {
    OR: { t: 'Standard order', cat: 'C', lf: 'LF', fk: 'F2', by: 'L' },
    QT: { t: 'Quotation', cat: 'B' },
    RE: { t: 'Returns', cat: 'H', lf: 'LR', fk: 'RE', by: 'O', credit: true },
    CR: { t: 'Credit memo request', cat: 'K', fk: 'G2', by: 'O', credit: true },
  };
  sd.CAT = { B: 'Quotation', C: 'Order', H: 'Returns', K: 'Credit memo request', J: 'Delivery', T: 'Returns delivery', R: 'Goods movement', M: 'Invoice', N: 'Invoice cancellation', O: 'Credit memo', Q: 'Warehouse transfer order' };

  /* ---------- pricing ---------- */
  sd.record = function (kschl, matnr, kunnr, on) {
    const ok = (r) => r.KSCHL === kschl && r.DATAB <= on && r.DATBI >= on;
    return T('KONP').find((r) => ok(r) && r.MATNR === matnr && r.KUNNR && r.KUNNR === kunnr) || T('KONP').find((r) => ok(r) && r.MATNR === matnr && !r.KUNNR) || T('KONP').find((r) => ok(r) && !r.MATNR && r.KUNNR === kunnr) || null;
  };
  /** Pricing procedure JVIN01. Returns the condition lines and totals of one item. */
  sd.pricing = function (o) {
    const on = o.date || today();
    const q = +o.kwmeng || 0;
    const L = [];
    const add = (stunr, kschl, text, kbetr, krech, kawrt, kwert, x) => L.push({ STUNR: stunr, KSCHL: kschl, TEXT: text, KBETR: r2(kbetr), KRECH: krech, KAWRT: r2(kawrt), KWERT: r2(kwert), KSTAT: '', ...x });
    const pr = sd.record('PR00', o.matnr, o.kunnr, on);
    const rate = o.price ? +o.price : pr ? pr.KBETR : 0;
    const gross = r2(rate * q);
    add(10, 'PR00', o.price ? 'Price (entered by hand)' : 'Price', rate, 'C', q, gross, { SAKN: 'ERL' });
    let base = gross;
    const k4 = sd.record('K004', o.matnr, '', on);
    if (k4) { const v = r2((-gross * k4.KBETR) / 100); add(20, 'K004', 'Material discount', -k4.KBETR, 'A', gross, v, { SAKN: 'ERS' }); base = r2(base + v); }
    const k7 = T('KONP').find((r) => r.KSCHL === 'K007' && r.KUNNR === o.kunnr && !r.MATNR && r.DATAB <= on && r.DATBI >= on);
    if (k7) { const v = r2((-base * k7.KBETR) / 100); add(30, 'K007', 'Customer discount', -k7.KBETR, 'A', base, v, { SAKN: 'ERS' }); base = r2(base + v); }
    if (+o.disc) { const v = r2((-base * o.disc) / 100); add(40, 'HA00', 'Discount entered in the order', -o.disc, 'A', base, v, { SAKN: 'ERS' }); base = r2(base + v); }
    const kf = sd.record('KF00', o.matnr, o.kunnr, on);
    if (kf) { const v = r2(kf.KBETR * q); add(50, 'KF00', 'Freight per unit', kf.KBETR, 'C', q, v, { SAKN: 'ERF' }); base = r2(base + v); }
    const cu = one('KNA1', { KUNNR: o.kunnr });
    let tax = 0;
    const mv = one('MVKE', { MATNR: o.matnr });
    ERP.taxLines(base, (mv && mv.TAXM1) || 'O8', cu ? cu.REGIO : 'MH', 'A').forEach((t, i) => { tax = r2(tax + t.amt); add(100 + i, t.kschl, { JOCG: 'Central GST', JOSG: 'State GST', JOIG: 'Integrated GST' }[t.kschl], t.rate, 'A', base, t.amt, { SAKN: 'MWS', HKONT: t.hkont }); });
    const cost = r2(ERP.mm.price(o.matnr, o.werks || '1100') * q);
    add(200, 'VPRS', 'Cost', q ? cost / q : 0, 'C', q, cost, { KSTAT: 'X' });
    return { lines: L, gross, net: base, tax, total: r2(base + tax), cost, margin: r2(base - cost), rate };
  };
  sd.setCondition = function (s) {
    if (!(+s.kbetr > 0)) fail('Enter an amount or percentage');
    if (s.kschl === 'K007' ? !s.kunnr : !s.matnr) fail(s.kschl === 'K007' ? 'Enter a customer' : 'Enter a material');
    if (s.matnr) ERP.mm.need(s.matnr);
    if (s.kunnr && !one('KNA1', { KUNNR: s.kunnr })) fail(`Customer ${s.kunnr} does not exist`);
    const from = s.datab || today();
    const m = s.kschl === 'K007' ? '' : s.matnr;
    const k = s.kschl === 'K004' ? '' : s.kunnr || '';
    // an overlapping record ends the day before the new one starts
    sel('KONP', (r) => r.KSCHL === s.kschl && r.MATNR === m && r.KUNNR === k && r.DATBI >= from).forEach((r) => (r.DATAB >= from ? ERP.del('KONP', r) : upd('KONP', r, { DATBI: addDays(from, -1) })));
    const n = nr('KNUMH');
    ins('KONP', { KNUMH: ERP.pad(n, 10), KSCHL: s.kschl, KOTABNR: k && m ? '305' : m ? '304' : '007', MATNR: m, KUNNR: k, KBETR: r2(s.kbetr), KONWA: ['K004', 'K007'].includes(s.kschl) ? '%' : 'INR', DATAB: from, DATBI: s.datbi || '9999-12-31' });
    emit('CONDITION', { kschl: s.kschl, matnr: m, kunnr: k, kbetr: +s.kbetr });
    return n;
  };

  /* ---------- availability ---------- */
  sd.openOrderQty = function (vbeln, posnr) {
    const p = one('VBAP', { VBELN: vbeln, POSNR: posnr });
    const d = sel('LIPS', (l) => l.VGBEL === vbeln && l.VGPOS === posnr).reduce((a, l) => a + l.LFIMG, 0);
    return p.ABGRU ? 0 : Math.max(0, r3(p.KWMENG - d));
  };
  sd.openDelQty = (matnr, werks) => sel('LIPS', (l) => l.MATNR === matnr && l.WERKS === werks).filter((l) => { const h = one('LIKP', { VBELN: l.VBELN }); return h.WBSTK !== 'C' && h.LFART === 'LF'; }).reduce((a, l) => a + l.LFIMG, 0);
  /** Can we promise q on date? Looks at stock, other commitments and firm receipts, then replenishment lead time. */
  sd.atp = function (matnr, werks, q, date, except) {
    const st = ERP.mm.stockTotal(matnr, werks);
    const committed = sel('VBAP', (p) => p.MATNR === matnr && p.WERKS === werks && p.VBELN !== except).filter((p) => { const h = one('VBAK', { VBELN: p.VBELN }); return h && h.VBTYP === 'C'; }).reduce((a, p) => a + sd.openOrderQty(p.VBELN, p.POSNR), 0);
    let free = r3(st.u - sd.openDelQty(matnr, werks) - committed);
    const c = one('MARC', { MATNR: matnr, WERKS: werks }) || {};
    if (free >= q) return { ok: true, date, free, why: 'from stock' };
    const rec = [];
    ERP.mm.openPOs().filter((x) => x.p.MATNR === matnr && x.p.WERKS === werks && !x.p.KNTTP).forEach((x) => rec.push({ d: x.p.EINDT, q: r3(x.p.MENGE - x.s.gr), t: `purchase order ${x.p.EBELN}` }));
    sel('AFPO', (p) => p.MATNR === matnr && p.DWERK === werks && !p.ELIKZ).forEach((p) => { const a = one('AUFK', { AUFNR: p.AUFNR }); const k = one('AFKO', { AUFNR: p.AUFNR }); if (a && !['TECO', 'CLSD'].includes(a.STAT)) rec.push({ d: k.GLTRP, q: r3(p.PSMNG - p.WEMNG), t: `production order ${p.AUFNR}` }); });
    rec.sort((a, b) => (a.d < b.d ? -1 : 1));
    for (const r of rec) {
      free = r3(free + r.q);
      if (free >= q) return { ok: r.d <= date, date: r.d > date ? r.d : date, free, why: `from ${r.t}` };
    }
    const lead = (c.BESKZ === 'E' ? c.DZEIT : c.PLIFZ) || 7;
    const d = addDays(today(), lead + (c.WEBAZ || 0));
    return { ok: d <= date, date: d > date ? d : date, free: r3(st.u - committed), why: `after ${lead} days replenishment lead time` };
  };

  /* ---------- credit management ---------- */
  sd.credit = function (kunnr, except) {
    const k = one('KNKK', { KUNNR: kunnr });
    const ar = r2(ERP.openItems('D', kunnr).reduce((a, x) => a + x.amt, 0));
    let orders = 0;
    sel('VBAP', (p) => p.VBELN !== except).forEach((p) => {
      const h = one('VBAK', { VBELN: p.VBELN });
      if (!h || h.KUNNR !== kunnr || h.VBTYP !== 'C') return;
      orders += (sd.openOrderQty(p.VBELN, p.POSNR) * (p.NETWR + p.MWSBP)) / (p.KWMENG || 1);
    });
    let dels = 0;
    sel('LIPS').forEach((l) => {
      const h = one('LIKP', { VBELN: l.VBELN });
      if (h.KUNNR !== kunnr || h.LFART !== 'LF' || h.FKSTK === 'C') return;
      const p = one('VBAP', { VBELN: l.VGBEL, POSNR: l.VGPOS });
      dels += (l.LFIMG * (p.NETWR + p.MWSBP)) / (p.KWMENG || 1);
    });
    const total = r2(ar + orders + dels);
    return { limit: k ? k.KLIMK : 0, ar, orders: r2(orders), dels: r2(dels), total, free: r2((k ? k.KLIMK : 0) - total) };
  };

  /* ---------- order ---------- */
  const flow = (v, pv, n, pn, cv, cn, q) => ins('VBFA', { VBELV: v, POSNV: pv, VBTYP_V: cv, VBELN: n, POSNN: pn, VBTYP_N: cn, RFMNG: q || 0, ERDAT: today() });

  sd.createOrder = function (s) {
    const ty = sd.AUART[s.auart || 'OR'];
    if (!ty) fail('Pick an order type');
    const cu = one('KNA1', { KUNNR: s.kunnr });
    if (!cu) fail(`Customer ${s.kunnr || '(blank)'} does not exist`, 'Pick one with the value help, or create a business partner.', 'BP');
    const kv = one('KNVV', { KUNNR: s.kunnr });
    const items = (s.items || []).filter((i) => i.matnr);
    if (!items.length) fail('Enter at least one item');
    if (ty.credit && !s.vgbel) fail('Returns and credit memo requests need a reference', 'Enter the billing document the customer is complaining about.');
    const key = s.auart === 'QT' ? 'VBAK_QT' : ty.credit ? 'VBAK_RE' : 'VBAK_OR';
    const vbeln = nr(key);
    const vdatu = s.vdatu || addDays(today(), 3);
    let net = 0;
    let tax = 0;
    const knumv = ERP.pad(nr('KONV'), 10);
    const msgs = [];
    items.forEach((i, n) => {
      const pos = String((n + 1) * 10);
      const werks = i.werks || (kv ? kv.VWERK : '1100');
      const { m } = ERP.mm.need(i.matnr, werks);
      const mv = one('MVKE', { MATNR: i.matnr });
      if (!mv) fail(`Material ${i.matnr} is not maintained for sales organisation 1000`, 'It has no sales view, so it can be bought or made but not sold.', 'MM01');
      if (!(+i.kwmeng > 0)) fail(`Item ${pos}: enter a quantity`);
      const p = sd.pricing({ ...i, werks, kunnr: s.kunnr });
      if (!p.rate) fail(`Item ${pos}: no price found for ${i.matnr}`, 'Condition type PR00 is mandatory. Create a price record.', 'VK11');
      let conf = { date: vdatu, ok: true };
      if (ty.cat === 'C') { conf = sd.atp(i.matnr, werks, +i.kwmeng, vdatu); if (!conf.ok) msgs.push(`item ${pos} confirmed for ${fdate(conf.date)} (${conf.why})`); }
      ins('VBAP', {
        VBELN: vbeln, POSNR: pos, MATNR: i.matnr, ARKTX: ERP.matText(i.matnr), PSTYV: ty.credit ? (s.auart === 'RE' ? 'REN' : 'G2N') : s.auart === 'QT' ? 'AGN' : 'TAN', KWMENG: r3(i.kwmeng), VRKME: m.MEINS, NETPR: r2(p.net / +i.kwmeng), NETWR: p.net, MWSBP: p.tax, WAVWR: p.cost,
        WERKS: werks, LGORT: i.lgort || sd.shipLoc(i.matnr, werks), VSTEL: werks, EDATU: conf.date, BMENG: r3(i.kwmeng), ABGRU: '', VGBEL: i.vgbel || s.vgbel || '', VGPOS: i.vgpos || '', DISC: +i.disc || 0, FKREL: ty.by || '', FKSTA: '',
      });
      p.lines.forEach((l) => ins('KONV', { KNUMV: knumv, KPOSN: pos, STUNR: l.STUNR, KSCHL: l.KSCHL, KBETR: l.KBETR, KRECH: l.KRECH, KAWRT: l.KAWRT, KWERT: l.KWERT, KSTAT: l.KSTAT }));
      if (s.vgbel) { const src = one('VBAK', { VBELN: s.vgbel }); flow(s.vgbel, i.vgpos || pos, vbeln, pos, src ? src.VBTYP : 'M', ty.cat, +i.kwmeng); }
      net += p.net;
      tax += p.tax;
    });
    let cm = '';
    const cr = sd.credit(s.kunnr, vbeln);
    if (ty.cat === 'C' && cfg().credit) cm = cr.total + net + tax > cr.limit ? 'B' : 'A';
    ins('VBAK', { VBELN: vbeln, AUART: s.auart || 'OR', VBTYP: ty.cat, VKORG: '1000', VTWEG: s.vtweg || '10', SPART: '10', KUNNR: s.kunnr, BSTNK: s.bstnk || '', ERDAT: today(), AUDAT: today(), VDATU: vdatu, NETWR: r2(net), WAERK: 'INR', KNUMV: knumv, CMGST: cm, VGBEL: s.vgbel || '', AUGRU: s.augru || '', ZTERM: kv ? kv.ZTERM : 'N030', ERNAM: ERP.db.user });
    if (s.auart === 'OR' || !s.auart) { const q = s.vgbel && one('VBAK', { VBELN: s.vgbel }); if (q && q.VBTYP === 'B') upd('VBAK', q, { GBSTK: 'C' }); }
    emit('SO', { vbeln, auart: s.auart || 'OR', kunnr: s.kunnr, net: r2(net), items, blocked: cm === 'B' });
    return { vbeln, blocked: cm === 'B', note: msgs.join('; '), credit: cr, net: r2(net), total: r2(net + tax) };
  };
  /** Where do we ship from: the location holding most free stock, else the plant default */
  sd.shipLoc = function (matnr, werks) {
    const r = sel('MARD', { MATNR: matnr, WERKS: werks }).sort((a, b) => b.LABST - a.LABST)[0];
    const c = one('MARC', { MATNR: matnr, WERKS: werks });
    return r && r.LABST > 0 ? r.LGORT : (c && c.LGFSB) || (werks === '1200' ? 'WH01' : 'FG01');
  };
  sd.changeOrder = function (vbeln, s) {
    const h = one('VBAK', { VBELN: vbeln });
    if (!h) fail(`Sales document ${vbeln} does not exist`);
    let net = 0;
    let tot = 0;
    s.items.forEach((c) => {
      const p = one('VBAP', { VBELN: vbeln, POSNR: c.posnr });
      const del = sel('LIPS', (l) => l.VGBEL === vbeln && l.VGPOS === c.posnr).reduce((a, l) => a + l.LFIMG, 0);
      if (+c.kwmeng < del) fail(`Item ${c.posnr}: ${fqty(del)} already delivered, the order quantity cannot go below that`);
      if (!(+c.kwmeng > 0)) fail(`Item ${c.posnr}: enter a quantity`);
      const pr = sd.pricing({ matnr: p.MATNR, kunnr: h.KUNNR, werks: p.WERKS, kwmeng: +c.kwmeng, disc: c.disc });
      const conf = h.VBTYP === 'C' ? sd.atp(p.MATNR, p.WERKS, r3(+c.kwmeng - del), s.vdatu || h.VDATU, vbeln) : { date: h.VDATU };
      upd('VBAP', p, { KWMENG: r3(c.kwmeng), BMENG: r3(c.kwmeng), DISC: +c.disc || 0, NETPR: r2(pr.net / +c.kwmeng), NETWR: pr.net, MWSBP: pr.tax, WAVWR: pr.cost, ABGRU: c.abgru || '', EDATU: conf.date });
      sel('KONV', { KNUMV: h.KNUMV, KPOSN: c.posnr }).forEach((k) => ERP.del('KONV', k));
      pr.lines.forEach((l) => ins('KONV', { KNUMV: h.KNUMV, KPOSN: c.posnr, STUNR: l.STUNR, KSCHL: l.KSCHL, KBETR: l.KBETR, KRECH: l.KRECH, KAWRT: l.KAWRT, KWERT: l.KWERT, KSTAT: l.KSTAT }));
      if (!c.abgru) { net += pr.net; tot += pr.total; }
    });
    const ch = { NETWR: r2(net), VDATU: s.vdatu || h.VDATU, BSTNK: s.bstnk };
    if (h.VBTYP === 'C' && cfg().credit && h.CMGST !== 'D') { const cr = sd.credit(h.KUNNR, vbeln); ch.CMGST = cr.total + tot > cr.limit ? 'B' : 'A'; }
    upd('VBAK', h, ch);
    emit('SO_CHANGED', { vbeln });
    return { vbeln, blocked: h.CMGST === 'B' };
  };
  /** VKM3 */
  sd.releaseCredit = function (vbeln) {
    const h = one('VBAK', { VBELN: vbeln });
    if (!h || h.CMGST !== 'B') fail(`Sales document ${vbeln || '(blank)'} is not blocked by the credit check`);
    upd('VBAK', h, { CMGST: 'D' });
    emit('CREDIT_RELEASED', { vbeln });
  };

  /* ---------- delivery ---------- */
  sd.createDelivery = function (s) {
    const h = one('VBAK', { VBELN: s.vbeln });
    if (!h) fail(`Sales order ${s.vbeln || '(blank)'} does not exist`);
    const ty = sd.AUART[h.AUART];
    if (!ty.lf) fail(`${ty.t} ${s.vbeln} is not relevant for delivery`, h.AUART === 'QT' ? 'Create a sales order with reference to the quotation first.' : 'A credit memo request goes straight to billing.', h.AUART === 'QT' ? 'VA01' : 'VF01');
    if (h.CMGST === 'B') fail(`Sales order ${s.vbeln} is blocked by the credit check`, 'The customer would go over the credit limit. Release the order, raise the limit, or collect open invoices.', 'VKM3');
    const upto = s.date || today();
    const open = sel('VBAP', { VBELN: s.vbeln }).map((p) => ({ p, q: sd.openOrderQty(s.vbeln, p.POSNR) })).filter((x) => x.q > 0);
    if (!open.length) fail(`Sales order ${s.vbeln} is already completely delivered`);
    const due = open.filter((x) => x.p.EDATU <= upto || ty.credit);
    if (!due.length) fail(`No schedule line of order ${s.vbeln} is due for delivery up to ${fdate(upto)}`, `The earliest confirmed date is ${fdate(open.map((x) => x.p.EDATU).sort()[0])}. Move the selection date to that day or later.`);
    const vbeln = nr('LIKP');
    let wm = '';
    const lines = [];
    due.forEach(({ p, q }) => {
      let qty = q;
      if (!ty.credit) {
        const r = one('MARD', { MATNR: p.MATNR, WERKS: p.WERKS, LGORT: p.LGORT });
        const other = sel('LIPS', (l) => l.MATNR === p.MATNR && l.WERKS === p.WERKS && l.LGORT === p.LGORT).filter((l) => { const d = one('LIKP', { VBELN: l.VBELN }); return d.WBSTK !== 'C' && d.LFART === 'LF'; }).reduce((a, l) => a + l.LFIMG, 0);
        const free = r3((r ? r.LABST : 0) - other);
        qty = Math.min(q, Math.max(0, free));
      }
      if (qty > 0) lines.push({ p, qty });
    });
    if (!lines.length) fail(`No stock available to deliver order ${s.vbeln}`, 'The items are due, but there is nothing free to ship. Produce, buy or transfer stock, then try again.', 'MD04');
    lines.forEach(({ p, qty }, i) => {
      const pos = String((i + 1) * 10);
      const lg = ERP.wm && ERP.wm.managed(p.WERKS, p.LGORT) && !ty.credit;
      if (lg) wm = 'A';
      ins('LIPS', { VBELN: vbeln, POSNR: pos, MATNR: p.MATNR, ARKTX: p.ARKTX, PSTYV: p.PSTYV, LFIMG: r3(qty), PIKMG: ty.credit ? r3(qty) : 0, VRKME: p.VRKME, WERKS: p.WERKS, LGORT: p.LGORT, VGBEL: s.vbeln, VGPOS: p.POSNR, BWART: ty.credit ? '653' : '601' });
      flow(s.vbeln, p.POSNR, vbeln, pos, h.VBTYP, ty.credit ? 'T' : 'J', qty);
    });
    ins('LIKP', { VBELN: vbeln, LFART: ty.lf, VSTEL: lines[0].p.WERKS, KUNNR: h.KUNNR, ERDAT: today(), WADAT: upto, WADAT_IST: '', KOSTK: ty.credit ? 'C' : 'A', WBSTK: 'A', FKSTK: ty.credit ? '' : 'A', LVSTK: wm, ERNAM: ERP.db.user });
    const short = r3(due.reduce((a, x) => a + x.q, 0) - lines.reduce((a, x) => a + x.qty, 0));
    emit('DELIVERY', { vbeln, order: s.vbeln, wm: !!wm, items: lines.map((l) => ({ matnr: l.p.MATNR, menge: l.qty })) });
    return { vbeln, short, wm: !!wm };
  };
  sd.pick = function (vbeln, q) {
    const h = one('LIKP', { VBELN: vbeln });
    if (!h) fail(`Delivery ${vbeln || '(blank)'} does not exist`);
    if (h.WBSTK === 'C') fail(`Goods issue for delivery ${vbeln} is already posted`);
    if (h.LVSTK) fail(`Delivery ${vbeln} is picked by warehouse management`, 'Create and confirm a transfer order. The picked quantity then flows into the delivery.', 'LT03');
    sel('LIPS', { VBELN: vbeln }).forEach((l) => {
      const v = r3(q[l.POSNR]);
      if (v > l.LFIMG) fail(`Item ${l.POSNR}: picked quantity ${fqty(v)} is more than the delivery quantity ${fqty(l.LFIMG)}`);
      upd('LIPS', l, { PIKMG: v });
    });
    const st = sel('LIPS', { VBELN: vbeln });
    upd('LIKP', h, { KOSTK: st.every((l) => l.PIKMG === l.LFIMG) ? 'C' : st.some((l) => l.PIKMG > 0) ? 'B' : 'A' });
    emit('PICK', { vbeln, status: h.KOSTK });
    return h.KOSTK;
  };
  sd.goodsIssue = function (vbeln, budat) {
    const h = one('LIKP', { VBELN: vbeln });
    if (!h) fail(`Delivery ${vbeln || '(blank)'} does not exist`);
    if (h.WBSTK === 'C') fail(`Goods issue for delivery ${vbeln} is already posted`);
    const ls = sel('LIPS', { VBELN: vbeln });
    if (h.KOSTK !== 'C') fail(`Delivery ${vbeln} is not fully picked`, h.LVSTK ? 'Create and confirm the transfer order first.' : 'Enter the picked quantities first.', h.LVSTK ? 'LT03' : 'VL02N');
    const ret = h.LFART === 'LR';
    const r = ERP.mm.goodsMvt({ bwart: ret ? '653' : '601', budat, tcode: 'VL02N', bktxt: `Delivery ${vbeln}` }, ls.map((l) => ({ matnr: l.MATNR, werks: l.WERKS, lgort: l.LGORT, menge: l.LFIMG, vbeln, posnr: l.POSNR, kunnr: h.KUNNR })));
    upd('LIKP', h, { WBSTK: 'C', WADAT_IST: budat || today() });
    ls.forEach((l) => flow(vbeln, l.POSNR, r.mblnr, l.POSNR, ret ? 'T' : 'J', 'R', l.LFIMG));
    emit('PGI', { vbeln, mblnr: r.mblnr, belnr: r.belnr, ret });
    return r;
  };
  /** VL09 */
  sd.reverseGI = function (vbeln) {
    const h = one('LIKP', { VBELN: vbeln });
    if (!h || h.WBSTK !== 'C') fail(`Delivery ${vbeln || '(blank)'} has no posted goods issue`);
    if (h.FKSTK === 'C') fail(`Delivery ${vbeln} is already billed`, 'Cancel the invoice first, then reverse the goods issue.', 'VF11');
    const f = sel('VBFA', { VBELV: vbeln, VBTYP_N: 'R' }).filter((x) => !(one('MKPF', { MBLNR: x.VBELN }) || {}).STBLG).pop();
    const md = one('MKPF', { MBLNR: f.VBELN });
    const r = ERP.mm.cancelDoc(md.MBLNR, md.MJAHR);
    upd('LIKP', h, { WBSTK: 'A', WADAT_IST: '' });
    if (h.LVSTK) { sel('LIPS', { VBELN: vbeln }).forEach((l) => upd('LIPS', l, { PIKMG: 0 })); upd('LIKP', h, { KOSTK: 'A', LVSTK: 'A' }); }
    emit('PGI_REVERSED', { vbeln });
    return r;
  };

  /* ---------- billing ---------- */
  sd.revenueAcct = (kvsl, ktgrm) => {
    const r = one('C001', (x) => x.KVSL1 === kvsl && (!x.KTGRM || x.KTGRM === ktgrm));
    if (!r || !r.SAKN1) fail(`Revenue account determination for account key ${kvsl} is not maintained`, 'Billing finds its G/L accounts in this table.', 'VKOA');
    return r.SAKN1;
  };
  sd.bill = function (s) {
    const dl = one('LIKP', { VBELN: s.vbeln });
    const so = dl ? null : one('VBAK', { VBELN: s.vbeln });
    if (!dl && !so) fail(`Document ${s.vbeln || '(blank)'} does not exist`);
    let src;
    let ord;
    if (dl) {
      if (dl.LFART !== 'LF') fail(`Returns delivery ${s.vbeln} is credited from the returns order`, 'Bill the returns order instead.');
      if (dl.WBSTK !== 'C') fail(`Goods issue for delivery ${s.vbeln} is not posted`, 'Billing starts only after the goods have left. Post the goods issue first.', 'VL02N');
      if (dl.FKSTK === 'C') fail(`Delivery ${s.vbeln} is already billed`);
      src = sel('LIPS', { VBELN: s.vbeln }).map((l) => ({ pos: l.POSNR, q: l.LFIMG, so: l.VGBEL, sp: l.VGPOS }));
      ord = one('VBAK', { VBELN: src[0].so });
    } else {
      const ty = sd.AUART[so.AUART];
      if (ty.by !== 'O') fail(`${ty.t} ${s.vbeln} is billed from its delivery`, 'Enter the delivery number.', 'VL01N');
      if (so.FKSTK === 'C') fail(`${ty.t} ${s.vbeln} is already billed`);
      src = sel('VBAP', { VBELN: s.vbeln }).filter((p) => !p.ABGRU).map((p) => ({ pos: p.POSNR, q: p.KWMENG, so: s.vbeln, sp: p.POSNR }));
      ord = so;
    }
    const ty = sd.AUART[ord.AUART];
    const cr = !!ty.credit;
    const budat = s.fkdat || today();
    const vbeln = nr('VBRK');
    const kb = one('KNB1', { KUNNR: ord.KUNNR });
    const lines = [];
    let net = 0;
    let tax = 0;
    let cost = 0;
    const RV = cr ? 'S' : 'H';
    src.forEach((x, n) => {
      const pos = String((n + 1) * 10);
      const p = one('VBAP', { VBELN: x.so, POSNR: x.sp });
      const h = one('VBAK', { VBELN: x.so });
      const f = x.q / p.KWMENG;
      const mv = one('MVKE', { MATNR: p.MATNR }) || {};
      let inet = 0;
      let itax = 0;
      const pa = { ERL: 0, ERS: 0, ERF: 0 };
      sel('KONV', { KNUMV: h.KNUMV, KPOSN: x.sp }).forEach((k) => {
        const amt = r2(k.KWERT * f);
        const key = { PR00: 'ERL', K004: 'ERS', K007: 'ERS', HA00: 'ERS', KF00: 'ERF' }[k.KSCHL];
        if (key) { inet = r2(inet + amt); pa[key] = r2(pa[key] + amt); lines.push({ koart: 'S', shkzg: RV, hkont: sd.revenueAcct(key, mv.KTGRM), dmbtr: amt, matnr: p.MATNR, menge: key === 'ERL' ? x.q : 0, meins: p.VRKME, paobj: h.KUNNR, sgtxt: `${k.KSCHL} ${p.ARKTX}`, prctr: (one('MARC', { MATNR: p.MATNR, WERKS: p.WERKS }) || {}).PRCTR }); }
        if (/^JO/.test(k.KSCHL)) { itax = r2(itax + amt); lines.push({ koart: 'S', shkzg: RV, hkont: { JOCG: '230000', JOSG: '230100', JOIG: '230200' }[k.KSCHL], dmbtr: amt, sgtxt: k.KSCHL }); }
      });
      const c = r2(p.WAVWR * f);
      net = r2(net + inet);
      tax = r2(tax + itax);
      cost = r2(cost + c);
      ins('VBRP', { VBELN: vbeln, POSNR: pos, MATNR: p.MATNR, ARKTX: p.ARKTX, FKIMG: x.q, VRKME: p.VRKME, NETWR: inet, MWSBP: itax, WAVWR: c, VGBEL: s.vbeln, VGPOS: x.pos, AUBEL: x.so, AUPOS: x.sp, WERKS: p.WERKS, PRCTR: (one('MARC', { MATNR: p.MATNR, WERKS: p.WERKS }) || {}).PRCTR || '' });
      const sg = cr ? -1 : 1;
      const pp = ERP.period(budat);
      ins('CE11000', { PALEDGER: '10', VRGAR: 'F', GJAHR: pp.gjahr, PERDE: pp.monat, BUDAT: budat, KNDNR: h.KUNNR, ARTNR: p.MATNR, VKORG: '1000', VTWEG: h.VTWEG, RBELN: vbeln, ABSMG: sg * x.q, ERLOS: sg * pa.ERL, RABAT: sg * pa.ERS, KWFRT: sg * pa.ERF, VRPRS: ord.AUART === 'CR' ? 0 : sg * c, STORN: '' });
      flow(s.vbeln, x.pos, vbeln, pos, dl ? 'J' : ord.VBTYP, cr ? 'O' : 'M', x.q);
      upd('VBAP', p, { FKSTA: 'C' });
    });
    lines.unshift({ koart: 'D', shkzg: cr ? 'H' : 'S', bschl: cr ? '11' : '01', hkont: kb.AKONT, dmbtr: r2(net + tax), kunnr: ord.KUNNR, zterm: cr ? 'N000' : ord.ZTERM, zfbdt: budat, sgtxt: `Billing ${vbeln}` });
    // tax and discount lines with the same account are summed, the way an accountant wants to read them
    const m = new Map();
    lines.forEach((l) => { const k = [l.koart, l.hkont, l.shkzg, l.prctr || '', l.koart === 'S' && l.hkont.startsWith('30') ? l.matnr : ''].join('|'); const o = m.get(k); if (o) { o.dmbtr = r2(o.dmbtr + l.dmbtr); o.menge = (o.menge || 0) + (l.menge || 0); } else m.set(k, { ...l }); });
    const f = ERP.postFI({ blart: 'RV', budat, bldat: budat, xblnr: vbeln, bktxt: ord.BSTNK, awtyp: 'VBRK', awkey: vbeln, tcode: 'VF01', lines: [...m.values()] });
    ins('VBRK', { VBELN: vbeln, FKART: ty.fk, VBTYP: cr ? 'O' : 'M', FKDAT: budat, KUNRG: ord.KUNNR, NETWR: net, MWSBK: tax, WAERK: 'INR', ZTERM: ord.ZTERM, RFBSK: 'C', BELNR: f.belnr, GJAHR: f.gjahr, FKSTO: '', SFAKN: '', ERNAM: ERP.db.user, ERDAT: today() });
    if (dl) upd('LIKP', dl, { FKSTK: 'C' });
    else upd('VBAK', so, { FKSTK: 'C' });
    emit('BILLING', { vbeln, src: s.vbeln, kunnr: ord.KUNNR, net, gross: r2(net + tax), fi: f.belnr, credit: cr, cost });
    return { vbeln, belnr: f.belnr, gjahr: f.gjahr, gross: r2(net + tax) };
  };
  /** VF11 */
  sd.cancelBill = function (vbeln) {
    const h = one('VBRK', { VBELN: vbeln });
    if (!h) fail(`Billing document ${vbeln || '(blank)'} does not exist`);
    if (h.FKSTO || h.SFAKN) fail(`Billing document ${vbeln} is already cancelled`);
    const nb = nr('VBRK');
    const r = ERP.mirrorFI(h.BELNR, h.GJAHR, { budat: today(), awtyp: 'VBRK', awkey: nb, tcode: 'VF11' });
    ins('VBRK', { ...h, VBELN: nb, FKART: 'S1', VBTYP: 'N', FKDAT: today(), SFAKN: vbeln, BELNR: r.belnr, GJAHR: r.gjahr, ERDAT: today() });
    sel('VBRP', { VBELN: vbeln }).forEach((p) => {
      ins('VBRP', { ...p, VBELN: nb });
      flow(vbeln, p.POSNR, nb, p.POSNR, h.VBTYP, 'N', p.FKIMG);
      const vp = one('VBAP', { VBELN: p.AUBEL, POSNR: p.AUPOS });
      if (vp) upd('VBAP', vp, { FKSTA: '' });
    });
    sel('CE11000', { RBELN: vbeln }).forEach((c) => ins('CE11000', { ...c, RBELN: nb, BUDAT: today(), ABSMG: -c.ABSMG, ERLOS: -c.ERLOS, RABAT: -c.RABAT, KWFRT: -c.KWFRT, VRPRS: -c.VRPRS, STORN: 'X' }));
    upd('VBRK', h, { FKSTO: 'X' });
    const src = sel('VBRP', { VBELN: vbeln })[0].VGBEL;
    const d = one('LIKP', { VBELN: src });
    const o = one('VBAK', { VBELN: src });
    if (d) upd('LIKP', d, { FKSTK: 'A' });
    else if (o) upd('VBAK', o, { FKSTK: '' });
    emit('BILLING_CANCELLED', { vbeln, by: nb });
    return { vbeln: nb };
  };

  /* ---------- work lists and document flow ---------- */
  sd.dueForDelivery = (upto) => sel('VBAP').filter((p) => { const h = one('VBAK', { VBELN: p.VBELN }); return h && ['C', 'H'].includes(h.VBTYP) && h.CMGST !== 'B' && (!upto || p.EDATU <= upto || h.VBTYP === 'H') && sd.openOrderQty(p.VBELN, p.POSNR) > 0; });
  sd.toShip = () => sel('LIKP', (h) => h.WBSTK !== 'C');
  sd.dueForBilling = () => [
    ...sel('LIKP', (h) => h.LFART === 'LF' && h.WBSTK === 'C' && h.FKSTK !== 'C').map((h) => ({ vbeln: h.VBELN, kunnr: h.KUNNR, type: 'Delivery', date: h.WADAT_IST })),
    ...sel('VBAK', (h) => (sd.AUART[h.AUART] || {}).by === 'O' && h.FKSTK !== 'C').map((h) => ({ vbeln: h.VBELN, kunnr: h.KUNNR, type: sd.AUART[h.AUART].t, date: h.ERDAT })),
  ];
  sd.orderStatus = function (vbeln) {
    const h = one('VBAK', { VBELN: vbeln });
    const ps = sel('VBAP', { VBELN: vbeln });
    if (h.VBTYP === 'B') return h.GBSTK === 'C' ? 'Ordered' : 'Open';
    if (h.CMGST === 'B') return 'Credit block';
    if (ps.every((p) => p.ABGRU)) return 'Rejected';
    const ty = sd.AUART[h.AUART];
    if (ty.by === 'O') return h.FKSTK === 'C' ? 'Completed' : 'Open';
    const ds = [...new Set(sel('LIPS', { VGBEL: vbeln }).map((l) => l.VBELN))].map((d) => one('LIKP', { VBELN: d }));
    const open = ps.some((p) => sd.openOrderQty(vbeln, p.POSNR) > 0);
    if (!ds.length) return 'Open';
    if (open) return 'Partly delivered';
    if (ds.some((d) => d.WBSTK !== 'C')) return 'Being delivered';
    if (ds.some((d) => d.FKSTK !== 'C')) return 'To be billed';
    return 'Completed';
  };
  /** Whole document flow as a tree, starting from the first document of the chain */
  sd.flow = function (vbeln) {
    let root = vbeln;
    let guard = 0;
    for (;;) {
      const p = one('VBFA', { VBELN: root });
      if (!p || guard++ > 10) break;
      root = p.VBELV;
    }
    const catOf = (v) => { const a = one('VBFA', { VBELN: v }); if (a) return a.VBTYP_N; const h = one('VBAK', { VBELN: v }); return h ? h.VBTYP : 'M'; };
    const seen = new Set();
    const node = (v) => {
      if (seen.has(v)) return null;
      seen.add(v);
      const cat = catOf(v);
      const kids = [...new Set(sel('VBFA', { VBELV: v }).map((x) => x.VBELN))].map(node).filter(Boolean);
      const b = one('VBRK', { VBELN: v });
      if (b) {
        const it = one('BSEG', { BELNR: b.BELNR, GJAHR: b.GJAHR, KOART: 'D' });
        kids.unshift({ v: b.BELNR, gjahr: b.GJAHR, cat: 'FI', t: 'Accounting document', st: it && it.AUGBL ? (it.AUGBL === b.BELNR ? 'Cleared' : `Cleared by ${it.AUGBL}`) : 'Open', kids: it && it.AUGBL && it.AUGBL !== b.BELNR && !b.FKSTO ? [{ v: it.AUGBL, gjahr: b.GJAHR, cat: 'FI', t: 'Payment', st: 'Posted', kids: [] }] : [] });
      }
      const d = one('LIKP', { VBELN: v });
      const tos = d ? sel('LTAK', { VBELN: v }).map((t) => ({ v: t.TANUM, cat: 'Q', t: 'Warehouse transfer order', st: t.KQUIT ? 'Confirmed' : 'Open', kids: [] })) : [];
      const st = cat === 'R' ? ((one('MKPF', { MBLNR: v }) || {}).STBLG ? 'Cancelled' : 'Posted') : d ? (d.WBSTK === 'C' ? 'Goods issued' : d.KOSTK === 'C' ? 'Picked' : 'Open') : b ? (b.FKSTO ? 'Cancelled' : 'Posted') : one('VBAK', { VBELN: v }) ? sd.orderStatus(v) : '';
      return { v, cat, t: sd.CAT[cat] || cat, st, kids: [...tos, ...kids] };
    };
    return node(root);
  };
})(typeof window !== 'undefined' ? window : globalThis);
