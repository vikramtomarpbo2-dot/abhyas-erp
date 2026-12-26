/* Abhyas ERP - materials management: purchasing, inventory management, invoice verification */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  const { r2, r3, T, sel, one, ins, upd, nr, fail, emit, addDays, fdate, fnum, fqty, cfg } = ERP;
  const today = () => ERP.today();
  const mm = (ERP.mm = {});

  /* ---------- movement types ---------- */
  mm.MVT = {
    101: 'Goods receipt (purchase or production order)', 102: 'Reversal of goods receipt', 122: 'Return delivery to vendor', 123: 'Reversal of return delivery',
    201: 'Goods issue to cost centre', 202: 'Reversal of 201', 221: 'Goods issue to project', 222: 'Reversal of 221', 261: 'Goods issue to order', 262: 'Reversal of 261',
    301: 'Transfer plant to plant', 302: 'Reversal of 301', 311: 'Transfer between storage locations', 312: 'Reversal of 311', 321: 'Quality inspection to unrestricted', 322: 'Unrestricted to quality inspection',
    343: 'Blocked to unrestricted', 344: 'Unrestricted to blocked', 349: 'Blocked to quality inspection', 350: 'Quality inspection to blocked', 501: 'Receipt without purchase order', 502: 'Reversal of 501',
    551: 'Scrapping', 552: 'Reversal of 551', 561: 'Initial stock entry', 562: 'Reversal of 561', 601: 'Goods issue for delivery', 602: 'Reversal of 601', 653: 'Customer return to unrestricted', 654: 'Reversal of 653',
    701: 'Inventory gain', 702: 'Inventory loss',
  };
  const REV = { 101: '102', 122: '123', 201: '202', 221: '222', 261: '262', 301: '302', 311: '312', 321: '322', 343: '344', 344: '343', 350: '349', 501: '502', 551: '552', 561: '562', 601: '602', 653: '654' };
  const FLD = { '': 'LABST', X: 'INSME', S: 'SPEME' };
  const FTXT = { LABST: 'unrestricted', INSME: 'quality inspection', SPEME: 'blocked' };

  /* ---------- material master ---------- */
  mm.createMaterial = function (s) {
    if (!s.matnr) fail('Enter a material number');
    const matnr = s.matnr.trim().toUpperCase();
    if (one('MARA', { MATNR: matnr })) fail(`Material ${matnr} already exists`, 'Use MM02 to change it, or choose another number.', 'MM02');
    const t = one('T134', { MTART: s.mtart });
    if (!t) fail('Pick a material type', 'The material type decides numbering, valuation class and whether the material is bought or made.');
    if (!s.maktx) fail('Enter a description');
    if (!s.meins) fail('Enter a base unit of measure');
    const werks = s.werks || '1100';
    ins('MARA', { MATNR: matnr, MTART: s.mtart, MATKL: s.matkl || '', MEINS: s.meins, NTGEW: +s.ntgew || 0, GEWEI: 'KG', SPART: s.spart || '10', ERSDA: today(), ERNAM: ERP.db.user, LVORM: '' });
    ins('MAKT', { MATNR: matnr, SPRAS: 'EN', MAKTX: s.maktx });
    mm.extendMaterial(matnr, { ...s, werks });
    if (s.sales || ['FERT', 'HAWA'].includes(s.mtart)) ins('MVKE', { MATNR: matnr, VKORG: '1000', VTWEG: '10', DWERK: werks, MTPOS: 'NORM', KTGRM: s.mtart === 'HAWA' ? '02' : '01', TAXM1: 'O8' });
    emit('MATERIAL', { matnr, mtart: s.mtart, werks });
    return matnr;
  };
  mm.extendMaterial = function (matnr, s) {
    const m = one('MARA', { MATNR: matnr });
    const t = one('T134', { MTART: m.MTART });
    if (one('MARC', { MATNR: matnr, WERKS: s.werks })) fail(`Material ${matnr} already exists in plant ${s.werks}`);
    const make = (s.beskz || t.BESKZ) === 'E';
    ins('MARC', {
      MATNR: matnr, WERKS: s.werks, EKGRP: s.ekgrp || (make ? '' : 'N01'), DISMM: s.dismm || (t.BKLAS ? 'PD' : 'ND'), DISPO: s.dispo || '001', DISLS: s.disls || 'EX', BSTFE: +s.bstfe || 0, MINBE: +s.minbe || 0, EISBE: +s.eisbe || 0,
      PLIFZ: +s.plifz || (make ? 0 : 7), WEBAZ: +s.webaz || 0, BESKZ: s.beskz || t.BESKZ, DZEIT: +s.dzeit || (make ? 3 : 0), STRGR: s.strgr || (m.MTART === 'FERT' ? '40' : ''), LGPRO: s.lgpro || '', LGFSB: s.lgort || '', QMATV: s.qmatv ? 'X' : '', PRCTR: s.prctr || 'P100', RGEKZ: s.rgekz ? '1' : '',
    });
    if (t.BKLAS) {
      const price = r2(s.price);
      if (!(price > 0)) fail('Enter a price', 'Stock cannot be valued without one. Bought materials usually use a moving average (V), made materials a standard price (S).');
      ins('MBEW', { MATNR: matnr, BWKEY: s.werks, BKLAS: s.bklas || t.BKLAS, VPRSV: s.vprsv || t.VPRSV, VERPR: price, STPRS: (s.vprsv || t.VPRSV) === 'S' ? price : 0, PEINH: 1, LBKUM: 0, SALK3: 0, ZPLP1: 0 });
      if (s.lgort) ins('MARD', { MATNR: matnr, WERKS: s.werks, LGORT: s.lgort, LABST: 0, INSME: 0, SPEME: 0 });
    }
  };
  mm.changeMaterial = function (matnr, werks, ch) {
    const m = one('MARA', { MATNR: matnr });
    if (!m) fail(`Material ${matnr} does not exist`);
    if (ch.MAKTX) upd('MAKT', one('MAKT', { MATNR: matnr }), { MAKTX: ch.MAKTX });
    const c = one('MARC', { MATNR: matnr, WERKS: werks });
    if (c && ch.marc) upd('MARC', c, ch.marc);
    emit('MATERIAL_CHANGED', { matnr, werks, marc: ch.marc || {} });
    return matnr;
  };
  mm.need = (matnr, werks) => {
    const m = one('MARA', { MATNR: matnr });
    if (!m) fail(`Material ${matnr || '(blank)'} does not exist`, 'Pick one with the value help, or create it.', 'MM01');
    if (m.LVORM) fail(`Material ${matnr} is flagged for deletion`);
    if (werks) {
      const c = one('MARC', { MATNR: matnr, WERKS: werks });
      if (!c) fail(`Material ${matnr} is not maintained in plant ${werks}`, 'Extend the material to this plant.', 'MM01');
      return { m, c, v: one('MBEW', { MATNR: matnr, BWKEY: werks }) };
    }
    return { m };
  };
  mm.price = (matnr, werks) => {
    const v = one('MBEW', { MATNR: matnr, BWKEY: werks || '1100' });
    return v ? (v.VPRSV === 'S' ? v.STPRS : v.VERPR) / (v.PEINH || 1) : 0;
  };

  /* ---------- requisition, RFQ, purchase order ---------- */
  mm.createPR = function (s) {
    const items = (s.items || []).filter((i) => i.matnr || i.txz01 || +i.menge);
    if (!items.length) fail('Enter at least one item');
    const banfn = nr('EBAN');
    items.forEach((i, n) => {
      const pos = String((n + 1) * 10);
      if (!(+i.menge > 0)) fail(`Item ${pos}: enter a quantity`);
      let mi = null;
      if (i.matnr) mi = mm.need(i.matnr, i.werks || '1100');
      else { if (!i.txz01) fail(`Item ${pos}: enter a material or a short text`); if (!i.knttp) fail(`Item ${pos}: enter an account assignment category`, 'An item without a material number is consumed directly, so it needs a cost object. Use K for a cost centre, F for an order, P for a project.'); }
      ins('EBAN', {
        BANFN: banfn, BNFPO: pos, BSART: 'NB', MATNR: i.matnr || '', TXZ01: i.txz01 || (i.matnr ? ERP.matText(i.matnr) : ''), MENGE: r3(i.menge), MEINS: i.meins || (mi ? mi.m.MEINS : 'EA'), WERKS: i.werks || '1100', LGORT: i.lgort || (mi ? mi.c.LGFSB : ''),
        LFDAT: i.lfdat || addDays(today(), 7), EKGRP: i.ekgrp || (mi && mi.c.EKGRP) || 'N03', PREIS: r2(i.preis || (i.matnr ? mm.price(i.matnr, i.werks || '1100') : 0)), KNTTP: i.knttp || '', KOSTL: i.kostl || '', AUFNR: i.aufnr || '', PS_PSP_PNR: i.posid || '', SAKTO: i.sakto || '',
        ESTKZ: s.estkz || 'R', BADAT: today(), ERNAM: ERP.db.user, BSMNG: 0, EBELN: '', EBELP: '', LOEKZ: '', LIFNR: i.lifnr || '',
      });
    });
    if (!s.silent) emit('PR', { banfn, items });
    return banfn;
  };

  mm.infoPrice = (matnr, lifnr) => {
    const r = one('EINE', { MATNR: matnr, LIFNR: lifnr });
    if (r) return r.NETPR;
    const p = sel('EKPO', (x) => x.MATNR === matnr && !x.LOEKZ).filter((x) => { const h = one('EKKO', { EBELN: x.EBELN }); return h && h.LIFNR === lifnr && h.BSTYP === 'F'; }).pop();
    return p ? p.NETPR : 0;
  };
  mm.infoRecord = function (s) {
    mm.need(s.matnr);
    if (!one('LFA1', { LIFNR: s.lifnr })) fail(`Vendor ${s.lifnr || '(blank)'} does not exist`);
    if (!(+s.netpr > 0)) fail('Enter a net price');
    const o = one('EINE', { MATNR: s.matnr, LIFNR: s.lifnr });
    if (o) { upd('EINE', o, { NETPR: r2(s.netpr), APLFZ: +s.aplfz || 0 }); emit('INFOREC', { infnr: o.INFNR, ...s }); return o.INFNR; }
    const n = nr('INFREC');
    ins('EINE', { INFNR: n, MATNR: s.matnr, LIFNR: s.lifnr, EKORG: '1000', NETPR: r2(s.netpr), PEINH: 1, WAERS: 'INR', APLFZ: +s.aplfz || 0, MWSKZ: s.mwskz || 'I8' });
    emit('INFOREC', { infnr: n, ...s });
    return n;
  };

  mm.createRFQ = function (s) {
    const vendors = (s.vendors || []).filter(Boolean);
    if (vendors.length < 2) fail('Enter at least two vendors', 'A comparison needs more than one quotation.');
    const items = (s.items || []).filter((i) => i.matnr);
    if (!items.length) fail('Enter at least one material');
    const submi = 'C' + nr('SEQ');
    const docs = vendors.map((lifnr) => {
      if (!one('LFA1', { LIFNR: lifnr })) fail(`Vendor ${lifnr} does not exist`);
      const n = nr('RFQ');
      ins('EKKO', { EBELN: n, BSTYP: 'A', BSART: 'AN', LIFNR: lifnr, EKORG: '1000', EKGRP: 'N01', BUKRS: '1000', BEDAT: today(), WAERS: 'INR', ZTERM: '', FRGKE: '', FRGZU: '', RLWRT: 0, SUBMI: submi, ANGDT: s.angdt || addDays(today(), 7), ERNAM: ERP.db.user });
      items.forEach((i, k) => {
        mm.need(i.matnr, i.werks || '1100');
        ins('EKPO', { EBELN: n, EBELP: String((k + 1) * 10), MATNR: i.matnr, TXZ01: ERP.matText(i.matnr), MENGE: r3(i.menge), MEINS: one('MARA', { MATNR: i.matnr }).MEINS, NETPR: 0, PEINH: 1, NETWR: 0, WERKS: i.werks || '1100', LGORT: '', EINDT: i.eindt || addDays(today(), 14), KNTTP: '', MWSKZ: 'I8', LOEKZ: '', ELIKZ: '', EREKZ: '', STATU: 'A' });
      });
      return n;
    });
    emit('RFQ', { submi, docs });
    return { submi, docs };
  };
  mm.quote = function (ebeln, prices) {
    sel('EKPO', { EBELN: ebeln }).forEach((p) => {
      const v = r2(prices[p.EBELP]);
      if (!(v > 0)) fail(`Item ${p.EBELP}: enter the quoted price`);
      upd('EKPO', p, { NETPR: v, NETWR: r2(v * p.MENGE) });
    });
    emit('QUOTE', { ebeln, submi: one('EKKO', { EBELN: ebeln }).SUBMI });
    return ebeln;
  };

  const strategy = (v) => (!cfg().relOn ? '' : v >= cfg().rel2 ? 'S2' : v >= cfg().rel1 ? 'S1' : '');
  mm.poValue = (ebeln) => r2(sel('EKPO', (p) => p.EBELN === ebeln && !p.LOEKZ).reduce((a, p) => a + p.NETWR, 0));

  mm.createPO = function (s) {
    const v = one('LFA1', { LIFNR: s.lifnr });
    if (!v) fail(`Vendor ${s.lifnr || '(blank)'} does not exist`, 'Pick one with the value help, or create a business partner.', 'BP');
    if (v.SPERM) fail(`Vendor ${s.lifnr} is blocked for purchasing`);
    const items = (s.items || []).filter((i) => i.matnr || i.txz01 || +i.menge);
    if (!items.length) fail('Enter at least one item');
    const ebeln = nr('EKKO');
    let total = 0;
    items.forEach((i, n) => {
      const pos = String((n + 1) * 10);
      const werks = i.werks || '1100';
      if (!(+i.menge > 0)) fail(`Item ${pos}: enter a quantity`);
      if (!(+i.netpr > 0)) fail(`Item ${pos}: enter a net price`, 'The price normally comes from an info record. Maintain one in ME11 and it will be proposed.');
      let mi = null;
      if (i.matnr) mi = mm.need(i.matnr, werks);
      const kn = i.knttp || '';
      if (!i.matnr && !kn) fail(`Item ${pos}: enter an account assignment category`, 'Without a material number the item is consumed on receipt. Use K for a cost centre, F for an order, P for a project, A for an asset.');
      if (mi && !mi.v && !kn) fail(`Material ${i.matnr} is not valuated, so it cannot be bought for stock`, 'Services are consumed directly. Add account assignment K, F or P.');
      if (kn === 'K' && !i.kostl) fail(`Item ${pos}: enter a cost centre`);
      if (kn === 'F' && !i.aufnr) fail(`Item ${pos}: enter an order`);
      if (kn === 'P' && !i.posid) fail(`Item ${pos}: enter a WBS element`);
      if (kn === 'A' && !i.anln1) fail(`Item ${pos}: enter an asset`, 'Create the asset master first.', 'AS01');
      if (kn && kn !== 'A' && !i.sakto) i.sakto = '450200';
      const netwr = r2(+i.menge * +i.netpr);
      total += netwr;
      if (kn === 'P' && ERP.ps) ERP.ps.checkBudget(i.posid, netwr); // before the item exists, or it would count twice
      ins('EKPO', {
        EBELN: ebeln, EBELP: pos, MATNR: i.matnr || '', TXZ01: i.txz01 || ERP.matText(i.matnr), MENGE: r3(i.menge), MEINS: i.meins || (mi ? mi.m.MEINS : 'EA'), NETPR: r2(i.netpr), PEINH: 1, NETWR: netwr, WERKS: werks, LGORT: i.lgort || (mi ? mi.c.LGFSB : ''),
        EINDT: i.eindt || addDays(today(), mi ? mi.c.PLIFZ || 7 : 7), KNTTP: kn, KOSTL: i.kostl || '', AUFNR: i.aufnr || '', PS_PSP_PNR: i.posid || '', ANLN1: i.anln1 || '', SAKTO: kn === 'A' ? '' : i.sakto || '', MWSKZ: i.mwskz || 'I8', WEBRE: 'X', BANFN: i.banfn || '', BNFPO: i.bnfpo || '', LOEKZ: '', ELIKZ: '', EREKZ: '',
      });
      if (i.banfn) {
        const pr = one('EBAN', { BANFN: i.banfn, BNFPO: i.bnfpo });
        if (!pr) fail(`Requisition ${i.banfn} item ${i.bnfpo} does not exist`);
        if (pr.BSMNG >= pr.MENGE) fail(`Requisition ${i.banfn} item ${i.bnfpo} is already fully ordered`);
        upd('EBAN', pr, { BSMNG: r3(pr.BSMNG + +i.menge), EBELN: ebeln, EBELP: pos });
      }
    });
    const st = strategy(total);
    ins('EKKO', { EBELN: ebeln, BSTYP: 'F', BSART: s.bsart || 'NB', LIFNR: s.lifnr, EKORG: s.ekorg || '1000', EKGRP: s.ekgrp || 'N01', BUKRS: '1000', BEDAT: s.bedat || today(), WAERS: 'INR', ZTERM: s.zterm || (one('LFB1', { LIFNR: s.lifnr }) || {}).ZTERM || 'N030', FRGSX: st, FRGKE: st ? 'B' : '', FRGZU: '', RLWRT: r2(total), SUBMI: '', ERNAM: ERP.db.user });
    emit('PO', { ebeln, lifnr: s.lifnr, value: r2(total), items, blocked: !!st, strategy: st });
    return { ebeln, strategy: st };
  };
  mm.changePO = function (ebeln, ch) {
    const h = one('EKKO', { EBELN: ebeln });
    if (!h || h.BSTYP !== 'F') fail(`Purchase order ${ebeln} does not exist`);
    const before = mm.poValue(ebeln);
    ch.items.forEach((c) => {
      const p = one('EKPO', { EBELN: ebeln, EBELP: c.ebelp });
      const st = mm.poItem(ebeln, c.ebelp);
      if (+c.menge < st.gr) fail(`Item ${c.ebelp}: ${fqty(st.gr)} already received, the order quantity cannot go below that`);
      if (r2(c.netpr) !== p.NETPR && st.ir > 0) fail(`Item ${c.ebelp}: the price cannot change after an invoice is posted`);
      if (c.loekz && (st.gr || st.ir)) fail(`Item ${c.ebelp} has history and cannot be deleted`, 'Set the delivery completed indicator instead.');
      upd('EKPO', p, { MENGE: r3(c.menge), NETPR: r2(c.netpr), NETWR: r2(c.menge * c.netpr), EINDT: c.eindt, LOEKZ: c.loekz ? 'L' : '', ELIKZ: c.elikz ? 'X' : '' });
    });
    const val = mm.poValue(ebeln);
    const st = strategy(val);
    if (val > before && st) upd('EKKO', h, { FRGSX: st, FRGKE: 'B', FRGZU: '', RLWRT: val });
    else upd('EKKO', h, { RLWRT: val });
    emit('PO_CHANGED', { ebeln, value: val });
    return { ebeln, blocked: h.FRGKE === 'B' };
  };
  /** ME29N: strategy S1 needs code 01, S2 needs 01 then 02 */
  mm.releasePO = function (ebeln, code) {
    const h = one('EKKO', { EBELN: ebeln });
    if (!h) fail(`Purchase order ${ebeln} does not exist`);
    if (!h.FRGSX) fail(`Purchase order ${ebeln} is not subject to release`, `Only orders of ${fnum(cfg().rel1, 0)} INR or more need approval.`);
    if (h.FRGKE !== 'B') fail(`Purchase order ${ebeln} is already released`);
    const need = h.FRGSX === 'S2' ? 2 : 1;
    const next = '0' + (h.FRGZU.length + 1);
    if (code !== next) fail(`Release code ${next} must be set first`, code === '02' ? 'The purchase manager (01) releases before the director (02).' : '');
    const z = h.FRGZU + 'X';
    const done = z.length >= need;
    upd('EKKO', h, { FRGZU: z, FRGKE: done ? 'R' : 'B' });
    emit('PO_RELEASED', { ebeln, code, done });
    return { done };
  };

  /** Net received and invoiced figures of a PO item, from the purchase order history */
  mm.poItem = function (ebeln, ebelp) {
    const o = { gr: 0, grv: 0, ir: 0, irv: 0 };
    sel('EKBE', { EBELN: ebeln, EBELP: ebelp }).forEach((e) => {
      const s = e.SHKZG === 'S' ? 1 : -1;
      if (e.VGABE === '1') { o.gr = r3(o.gr + s * e.MENGE); o.grv = r2(o.grv + s * e.DMBTR); } else { o.ir = r3(o.ir + s * e.MENGE); o.irv = r2(o.irv + s * e.DMBTR); }
    });
    return o;
  };

  /* ---------- stock and valuation ---------- */
  mm.stk = function (matnr, werks, lgort, fld, q) {
    if (!lgort) fail(`Enter a storage location for ${matnr}`);
    let r = one('MARD', { MATNR: matnr, WERKS: werks, LGORT: lgort });
    if (!r) {
      if (!one('T001L', { WERKS: werks, LGORT: lgort })) fail(`Storage location ${lgort} does not exist in plant ${werks}`);
      if (q >= 0) r = ins('MARD', { MATNR: matnr, WERKS: werks, LGORT: lgort, LABST: 0, INSME: 0, SPEME: 0 });
    }
    const nv = r3((r ? r[fld] : 0) + q);
    if (nv < 0 && !cfg().negStock) fail(`Not enough ${FTXT[fld]} stock of ${matnr} in ${werks} ${lgort}: short by ${fqty(-nv)} ${(one('MARA', { MATNR: matnr }) || {}).MEINS || ''}`, 'Check what is on hand and in which stock type, then receive, transfer or release stock first.', 'MMBE');
    if (!r) r = ins('MARD', { MATNR: matnr, WERKS: werks, LGORT: lgort, LABST: 0, INSME: 0, SPEME: 0 });
    upd('MARD', r, { [fld]: nv });
  };
  /** Move valuated stock. ext = value from outside (PO, reversal). Returns {sv: stock value change, diff: price difference}. */
  mm.valuate = function (matnr, werks, q, ext) {
    const v = one('MBEW', { MATNR: matnr, BWKEY: werks });
    if (!v) fail(`Material ${matnr} has no accounting data in plant ${werks}`, 'Extend the accounting view.', 'MM01');
    const nq = r3(v.LBKUM + q);
    if (v.VPRSV === 'S') {
      const sv = nq === 0 ? r2(-v.SALK3) : r2((q * v.STPRS) / v.PEINH);
      upd('MBEW', v, { LBKUM: nq, SALK3: r2(v.SALK3 + sv) });
      return { sv, diff: ext === undefined || ext === null ? 0 : r2(ext - sv), bklas: v.BKLAS };
    }
    if (ext === undefined || ext === null) {
      let sv = v.LBKUM > 0 && q < 0 ? r2((q * v.SALK3) / v.LBKUM) : r2((q * v.VERPR) / v.PEINH);
      if (nq === 0) sv = r2(-v.SALK3);
      const nv = r2(v.SALK3 + sv);
      upd('MBEW', v, { LBKUM: nq, SALK3: nv, VERPR: nq > 0 && nv > 0 ? r2((nv / nq) * v.PEINH) : v.VERPR });
      return { sv, diff: 0, bklas: v.BKLAS };
    }
    let sv = r2(ext);
    if (nq <= 0) sv = nq === 0 ? r2(-v.SALK3) : r2((q * v.VERPR) / v.PEINH);
    else if (r2(v.SALK3 + sv) < 0) sv = r2((q * v.VERPR) / v.PEINH);
    const nv = r2(v.SALK3 + sv);
    upd('MBEW', v, { LBKUM: nq, SALK3: nv, VERPR: nq > 0 && nv > 0 ? r2((nv / nq) * v.PEINH) : v.VERPR });
    return { sv, diff: r2(ext - sv), bklas: v.BKLAS };
  };

  /* ---------- goods movements ---------- */
  mm.goodsMvt = function (h, items) {
    const budat = h.budat || today();
    ERP.checkPeriod(budat);
    items = (items || []).filter((i) => i.sel !== false && (i.matnr || i.ebeln || i.aufnr) && +i.menge !== 0);
    if (!items.length) fail('Nothing to post: no item with a quantity is selected');
    const bw0 = String(h.bwart || items[0].bwart);
    const recv = ['101', '122', '501'].includes(bw0);
    const blart = recv ? 'WE' : ['601', '653'].includes(bw0) ? 'WL' : 'WA';
    const mblnr = nr(recv ? 'MM_GR' : 'MM_GI');
    const mjahr = +budat.slice(0, 4);
    ins('MKPF', { MBLNR: mblnr, MJAHR: mjahr, BLART: blart, BLDAT: h.bldat || budat, BUDAT: budat, USNAM: ERP.db.user, TCODE: h.tcode || 'MIGO', XBLNR: h.xblnr || '', BKTXT: h.bktxt || '', STBLG: '' });
    const fi = [];
    const lots = [];
    let z = 0;
    const seg = (x) => ins('MSEG', {
      MBLNR: mblnr, MJAHR: mjahr, ZEILE: ++z, BWART: '', MATNR: '', WERKS: '', LGORT: '', INSMK: '', KZVBR: '', SHKZG: 'S', MENGE: 0, MEINS: '', DMBTR: 0, LIFNR: '', KUNNR: '', EBELN: '', EBELP: '', KOSTL: '', AUFNR: '', PS_PSP_PNR: '', RSNUM: '', RSPOS: '',
      UMWRK: '', UMLGO: '', VBELN_IM: '', VBELP_IM: '', GRUND: '', SGTXT: '', ...x,
    });

    items.forEach((it, idx) => {
      const bw = String(it.bwart || bw0);
      const q = r3(it.menge);
      if (!(q > 0)) fail(`Item ${idx + 1}: enter a positive quantity`);
      const werks = it.werks || '1100';
      const txt = it.sgtxt || h.bktxt || '';

      if (bw === '101' && it.ebeln) return grPO(it, q, bw);
      if (bw === '122') return grReturn(it, q);
      if (bw === '101' && it.aufnr) return grOrder(it, q);

      const { m, v } = mm.need(it.matnr, werks);
      if (!v) fail(`Material ${it.matnr} is not stock managed`);
      const base = { BWART: bw, MATNR: it.matnr, WERKS: werks, LGORT: it.lgort || '', MENGE: q, MEINS: m.MEINS, SGTXT: txt, GRUND: it.grund || '' };
      const L = (koart, shkzg, hkont, amt, x) => fi.push({ koart, shkzg, hkont, dmbtr: amt, matnr: it.matnr, werks, menge: q, meins: m.MEINS, sgtxt: txt, ...x });

      switch (bw) {
        case '201': case '221': case '261': case '551': {
          const o = {};
          if (bw === '201' || bw === '551') { if (!it.kostl) fail(`Item ${idx + 1}: enter a cost centre`, 'The consumption is an expense, so Controlling needs to know which department used the material.'); o.kostl = it.kostl; }
          if (bw === '221') { if (!it.posid) fail(`Item ${idx + 1}: enter a WBS element`); o.posid = it.posid; }
          if (bw === '261') {
            if (!it.aufnr) fail(`Item ${idx + 1}: enter an order`);
            const a = one('AUFK', { AUFNR: it.aufnr });
            if (!a) fail(`Order ${it.aufnr} does not exist`);
            if (a.STAT === 'CRTD') fail(`Order ${it.aufnr} is not released`, 'Release the order, then issue material to it.', a.AUTYP === '30' ? 'IW32' : 'CO02');
            if (a.STAT === 'TECO' || a.STAT === 'CLSD') fail(`Order ${it.aufnr} is technically complete, no more goods issues are allowed`);
            o.aufnr = it.aufnr;
            const rs = (it.rsnum && one('RESB', { RSNUM: it.rsnum, RSPOS: it.rspos })) || sel('RESB', (r) => r.AUFNR === it.aufnr && r.MATNR === it.matnr && !r.KZEAR)[0];
            if (rs) { it.rsnum = rs.RSNUM; it.rspos = rs.RSPOS; const en = r3(rs.ENMNG + q); upd('RESB', rs, { ENMNG: en, KZEAR: en >= rs.BDMNG ? 'X' : '' }); }
          }
          const fld = FLD[it.insmk || ''];
          mm.stk(it.matnr, werks, it.lgort, fld, -q);
          if (ERP.wm) ERP.wm.onIssue(it.matnr, werks, it.lgort, q);
          const x = mm.valuate(it.matnr, werks, -q);
          seg({ ...base, INSMK: it.insmk || '', SHKZG: 'H', DMBTR: -x.sv, KOSTL: o.kostl || '', AUFNR: o.aufnr || '', PS_PSP_PNR: o.posid || '', RSNUM: it.rsnum || '', RSPOS: it.rspos || '' });
          L('S', 'S', ERP.accDet('GBB', bw === '551' ? 'VNG' : 'VBR', x.bklas), -x.sv, { bschl: '81', ...o });
          L('M', 'H', ERP.accDet('BSX', '', x.bklas), -x.sv);
          break;
        }
        case '501': case '561': case '701': case '653': {
          const fld = FLD[it.insmk || ''];
          mm.stk(it.matnr, werks, it.lgort, fld, q);
          if (ERP.wm) ERP.wm.onReceipt(it.matnr, werks, it.lgort, q, mblnr);
          const x = mm.valuate(it.matnr, werks, q, it.amount ? r2(it.amount) : null);
          seg({ ...base, INSMK: it.insmk || '', SHKZG: 'S', DMBTR: x.sv, KUNNR: it.kunnr || '', VBELN_IM: it.vbeln || '', VBELP_IM: it.posnr || '' });
          L('M', 'S', ERP.accDet('BSX', '', x.bklas), x.sv);
          L('S', 'H', ERP.accDet('GBB', { 501: 'ZOB', 561: 'BSA', 701: 'INV', 653: 'VAX' }[bw], x.bklas), x.sv + x.diff, { bschl: '91', kostl: bw === '701' ? it.kostl || '2100' : '', paobj: bw === '653' ? it.kunnr : '' });
          if (x.diff) L('S', 'S', ERP.accDet('PRD', '', x.bklas), x.diff, { kostl: '2100' });
          break;
        }
        case '702': {
          mm.stk(it.matnr, werks, it.lgort, 'LABST', -q);
          if (ERP.wm) ERP.wm.onIssue(it.matnr, werks, it.lgort, q);
          const x = mm.valuate(it.matnr, werks, -q);
          seg({ ...base, SHKZG: 'H', DMBTR: -x.sv });
          L('S', 'S', ERP.accDet('GBB', 'INV', x.bklas), -x.sv, { kostl: it.kostl || '2100' });
          L('M', 'H', ERP.accDet('BSX', '', x.bklas), -x.sv);
          break;
        }
        case '601': {
          mm.stk(it.matnr, werks, it.lgort, 'LABST', -q);
          if (ERP.wm) ERP.wm.onDelivery(it.matnr, werks, it.lgort, q, it.vbeln);
          const x = mm.valuate(it.matnr, werks, -q);
          seg({ ...base, SHKZG: 'H', DMBTR: -x.sv, KUNNR: it.kunnr || '', VBELN_IM: it.vbeln || '', VBELP_IM: it.posnr || '' });
          L('S', 'S', ERP.accDet('GBB', 'VAX', x.bklas), -x.sv, { bschl: '81', paobj: it.kunnr });
          L('M', 'H', ERP.accDet('BSX', '', x.bklas), -x.sv);
          break;
        }
        case '311': {
          if (!it.umlgo) fail(`Item ${idx + 1}: enter the receiving storage location`);
          if (it.umlgo === it.lgort) fail('Issuing and receiving storage location are the same');
          mm.stk(it.matnr, werks, it.lgort, 'LABST', -q);
          if (ERP.wm) ERP.wm.onIssue(it.matnr, werks, it.lgort, q);
          mm.stk(it.matnr, werks, it.umlgo, 'LABST', q);
          if (ERP.wm) ERP.wm.onReceipt(it.matnr, werks, it.umlgo, q, mblnr);
          seg({ ...base, SHKZG: 'H', UMWRK: werks, UMLGO: it.umlgo });
          seg({ ...base, LGORT: it.umlgo, SHKZG: 'S', UMWRK: werks, UMLGO: it.lgort });
          break;
        }
        case '301': {
          const uw = it.umwrk;
          if (!uw || uw === werks) fail(`Item ${idx + 1}: enter a different receiving plant`);
          mm.need(it.matnr, uw);
          mm.stk(it.matnr, werks, it.lgort, 'LABST', -q);
          if (ERP.wm) ERP.wm.onIssue(it.matnr, werks, it.lgort, q);
          const a = mm.valuate(it.matnr, werks, -q);
          mm.stk(it.matnr, uw, it.umlgo, 'LABST', q);
          if (ERP.wm) ERP.wm.onReceipt(it.matnr, uw, it.umlgo, q, mblnr);
          const b = mm.valuate(it.matnr, uw, q, -a.sv);
          seg({ ...base, SHKZG: 'H', DMBTR: -a.sv, UMWRK: uw, UMLGO: it.umlgo });
          seg({ ...base, WERKS: uw, LGORT: it.umlgo, SHKZG: 'S', DMBTR: b.sv, UMWRK: werks, UMLGO: it.lgort });
          L('M', 'H', ERP.accDet('BSX', '', a.bklas), -a.sv);
          L('M', 'S', ERP.accDet('BSX', '', b.bklas), b.sv, { werks: uw });
          if (b.diff) L('S', 'S', ERP.accDet('PRD', '', b.bklas), b.diff, { kostl: '2100' });
          break;
        }
        case '321': case '322': case '343': case '344': case '349': case '350': {
          const [f, t] = { 321: ['X', ''], 322: ['', 'X'], 343: ['S', ''], 344: ['', 'S'], 349: ['S', 'X'], 350: ['X', 'S'] }[bw];
          mm.stk(it.matnr, werks, it.lgort, FLD[f], -q);
          mm.stk(it.matnr, werks, it.lgort, FLD[t], q);
          seg({ ...base, INSMK: f, SHKZG: 'H', UMLGO: it.lgort, UMWRK: werks });
          seg({ ...base, INSMK: t, SHKZG: 'S', UMLGO: it.lgort, UMWRK: werks });
          break;
        }
        default:
          fail(`Movement type ${bw} is not available here`, 'Use the value help to see the movement types you can post.');
      }
    });

    function grPO(it, q, bw) {
      const po = one('EKKO', { EBELN: it.ebeln });
      const pi = one('EKPO', { EBELN: it.ebeln, EBELP: it.ebelp });
      if (!po || po.BSTYP !== 'F' || !pi) fail(`Purchase order ${it.ebeln} item ${it.ebelp || ''} does not exist`);
      if (po.FRGKE === 'B') fail(`Purchase order ${it.ebeln} is not released`, 'It is waiting for approval under the release strategy. Release it first.', 'ME29N');
      if (pi.LOEKZ) fail(`Purchase order ${it.ebeln} item ${it.ebelp} is deleted`);
      const st = mm.poItem(it.ebeln, it.ebelp);
      const lim = r3(pi.MENGE * (1 + cfg().grOver / 100));
      if (r3(st.gr + q) > lim) fail(`Purchase order ${it.ebeln} item ${it.ebelp}: quantity exceeded by ${fqty(st.gr + q - pi.MENGE)} ${pi.MEINS}`, `Ordered ${fqty(pi.MENGE)}, already received ${fqty(st.gr)}. The over-delivery tolerance is ${cfg().grOver}%. Receive less, or raise the order quantity.`, 'ME22N');
      const val = r2((q * pi.NETPR) / pi.PEINH);
      const lgort = it.lgort || pi.LGORT;
      const s = { BWART: bw, MATNR: pi.MATNR, WERKS: pi.WERKS, LGORT: pi.KNTTP ? '' : lgort, SHKZG: 'S', MENGE: q, MEINS: pi.MEINS, LIFNR: po.LIFNR, EBELN: it.ebeln, EBELP: it.ebelp, SGTXT: it.sgtxt || '' };
      const common = { matnr: pi.MATNR, werks: pi.WERKS, menge: q, meins: pi.MEINS, ebeln: it.ebeln, ebelp: it.ebelp, sgtxt: pi.TXZ01 };
      let wrx;
      if (pi.KNTTP) {
        wrx = ERP.accDet('WRX', '', '');
        seg({ ...s, KZVBR: 'V', DMBTR: val, KOSTL: pi.KOSTL, AUFNR: pi.AUFNR, PS_PSP_PNR: pi.PS_PSP_PNR });
        if (pi.KNTTP === 'A') {
          const as = ERP.aa.need(pi.ANLN1);
          fi.push({ koart: 'A', shkzg: 'S', hkont: as.cls.KTANSW, dmbtr: val, anln1: pi.ANLN1, ...common });
          ERP.aa.acquire(pi.ANLN1, val, budat);
        } else fi.push({ koart: 'S', shkzg: 'S', bschl: '81', hkont: pi.SAKTO, dmbtr: val, kostl: pi.KOSTL, aufnr: pi.AUFNR, posid: pi.PS_PSP_PNR, ...common });
      } else {
        const { c } = mm.need(pi.MATNR, pi.WERKS);
        const qi = c.QMATV === 'X' || it.insmk === 'X';
        const ins2 = qi ? 'X' : it.insmk || '';
        mm.stk(pi.MATNR, pi.WERKS, lgort, FLD[ins2], q);
        if (ERP.wm) ERP.wm.onReceipt(pi.MATNR, pi.WERKS, lgort, q, mblnr);
        const x = mm.valuate(pi.MATNR, pi.WERKS, q, val);
        wrx = ERP.accDet('WRX', '', '');
        seg({ ...s, INSMK: ins2, DMBTR: x.sv });
        fi.push({ koart: 'M', shkzg: 'S', hkont: ERP.accDet('BSX', '', x.bklas), dmbtr: x.sv, ...common });
        if (x.diff) fi.push({ koart: 'S', shkzg: 'S', bschl: '83', hkont: ERP.accDet('PRD', '', x.bklas), dmbtr: x.diff, kostl: '2100', ...common });
        if (qi && ERP.qm) lots.push({ art: '01', matnr: pi.MATNR, werks: pi.WERKS, lgort, menge: q, meins: pi.MEINS, ebeln: it.ebeln, ebelp: it.ebelp, lifnr: po.LIFNR, mblnr });
      }
      fi.push({ koart: 'S', shkzg: 'H', bschl: '96', hkont: wrx, dmbtr: val, zuonr: it.ebeln + pi.EBELP, ...common });
      ins('EKBE', { EBELN: it.ebeln, EBELP: it.ebelp, VGABE: '1', BEWTP: 'E', GJAHR: mjahr, BELNR: mblnr, BUZEI: z, BWART: bw, BUDAT: budat, MENGE: q, DMBTR: val, SHKZG: 'S', XBLNR: h.xblnr || '' });
      if (r3(st.gr + q) >= pi.MENGE) upd('EKPO', pi, { ELIKZ: 'X' });
    }

    function grReturn(it, q) {
      const po = one('EKKO', { EBELN: it.ebeln });
      const pi = one('EKPO', { EBELN: it.ebeln, EBELP: it.ebelp });
      if (!po || !pi) fail('Enter the purchase order the goods came from');
      const st = mm.poItem(it.ebeln, it.ebelp);
      if (q > st.gr) fail(`Only ${fqty(st.gr)} ${pi.MEINS} were received, so ${fqty(q)} cannot be returned`);
      if (!it.grund) fail('Enter a reason for the return', 'Return deliveries need a reason code, so purchasing can evaluate the vendor.');
      const val = r2((q * pi.NETPR) / pi.PEINH);
      const lgort = it.lgort || pi.LGORT;
      mm.stk(pi.MATNR, pi.WERKS, lgort, FLD[it.insmk || ''], -q);
      const x = mm.valuate(pi.MATNR, pi.WERKS, -q, -val);
      seg({ BWART: '122', MATNR: pi.MATNR, WERKS: pi.WERKS, LGORT: lgort, INSMK: it.insmk || '', SHKZG: 'H', MENGE: q, MEINS: pi.MEINS, DMBTR: -x.sv, LIFNR: po.LIFNR, EBELN: it.ebeln, EBELP: it.ebelp, GRUND: it.grund });
      const common = { matnr: pi.MATNR, werks: pi.WERKS, menge: q, meins: pi.MEINS, ebeln: it.ebeln, ebelp: it.ebelp, sgtxt: 'Return to vendor' };
      fi.push({ koart: 'S', shkzg: 'S', bschl: '86', hkont: ERP.accDet('WRX', '', ''), dmbtr: val, ...common });
      fi.push({ koart: 'M', shkzg: 'H', hkont: ERP.accDet('BSX', '', x.bklas), dmbtr: -x.sv, ...common });
      if (x.diff) fi.push({ koart: 'S', shkzg: 'S', hkont: ERP.accDet('PRD', '', x.bklas), dmbtr: x.diff, kostl: '2100', ...common });
      ins('EKBE', { EBELN: it.ebeln, EBELP: it.ebelp, VGABE: '1', BEWTP: 'E', GJAHR: mjahr, BELNR: mblnr, BUZEI: z, BWART: '122', BUDAT: budat, MENGE: q, DMBTR: val, SHKZG: 'H', XBLNR: h.xblnr || '' });
      upd('EKPO', pi, { ELIKZ: '' });
    }

    function grOrder(it, q) {
      const a = one('AUFK', { AUFNR: it.aufnr });
      const p = one('AFPO', { AUFNR: it.aufnr });
      if (!a || !p) fail(`Production order ${it.aufnr} does not exist`);
      if (a.STAT === 'CRTD') fail(`Order ${it.aufnr} is not released`, 'Release it before receiving goods from it.', 'CO02');
      if (a.STAT === 'TECO' || a.STAT === 'CLSD') fail(`Order ${it.aufnr} is technically complete`);
      if (r3(p.WEMNG + q) > r3(p.PSMNG * (1 + cfg().grOver / 100))) fail(`Order ${it.aufnr}: receipt exceeds the order quantity of ${fqty(p.PSMNG)}`, `Already received ${fqty(p.WEMNG)}.`);
      const { m, c } = mm.need(p.MATNR, p.DWERK);
      const lgort = it.lgort || p.LGORT;
      const qi = cfg().qmProd && c.QMATV === 'X';
      mm.stk(p.MATNR, p.DWERK, lgort, qi ? 'INSME' : 'LABST', q);
      if (ERP.wm) ERP.wm.onReceipt(p.MATNR, p.DWERK, lgort, q, mblnr);
      const x = mm.valuate(p.MATNR, p.DWERK, q);
      seg({ BWART: '101', MATNR: p.MATNR, WERKS: p.DWERK, LGORT: lgort, INSMK: qi ? 'X' : '', SHKZG: 'S', MENGE: q, MEINS: m.MEINS, DMBTR: x.sv, AUFNR: it.aufnr });
      const common = { matnr: p.MATNR, werks: p.DWERK, menge: q, meins: m.MEINS, sgtxt: `Receipt from order ${it.aufnr}` };
      fi.push({ koart: 'M', shkzg: 'S', hkont: ERP.accDet('BSX', '', x.bklas), dmbtr: x.sv, ...common });
      fi.push({ koart: 'S', shkzg: 'H', bschl: '91', hkont: ERP.accDet('GBB', 'AUF', x.bklas), dmbtr: x.sv, aufnr: it.aufnr, ...common });
      const we = r3(p.WEMNG + q);
      upd('AFPO', p, { WEMNG: we, ELIKZ: we >= p.PSMNG ? 'X' : '' });
      if (qi && ERP.qm) lots.push({ art: '04', matnr: p.MATNR, werks: p.DWERK, lgort, menge: q, meins: m.MEINS, aufnr: it.aufnr, mblnr });
    }

    let doc = null;
    if (fi.length) doc = ERP.postFI({ blart, budat, bldat: h.bldat, xblnr: h.xblnr, bktxt: h.bktxt, awtyp: 'MKPF', awkey: mblnr + mjahr, tcode: h.tcode || 'MIGO', lines: fi });
    const lotNos = lots.map((l) => ERP.qm.createLot(l));
    emit('GOODS', { bwart: bw0, mblnr, mjahr, items, lots: lotNos, ebeln: items[0].ebeln, aufnr: items[0].aufnr, vbeln: items[0].vbeln });
    return { mblnr, mjahr, belnr: doc && doc.belnr, gjahr: doc && doc.gjahr, lots: lotNos };
  };

  /** Cancel a material document: same quantities and values, opposite direction. */
  mm.cancelDoc = function (mblnr, mjahr, budat) {
    const h = one('MKPF', { MBLNR: mblnr, MJAHR: +mjahr });
    if (!h) fail(`Material document ${mblnr} ${mjahr} does not exist`);
    if (h.STBLG) fail(`Material document ${mblnr} is already cancelled`);
    const segs = sel('MSEG', { MBLNR: mblnr, MJAHR: +mjahr });
    if (segs.some((s) => ['102', '202', '262', '602', '312', '222', '302'].includes(s.BWART))) fail('A cancellation document cannot be cancelled again', 'Post the original movement once more instead.');
    budat = budat || today();
    const recv = h.BLART === 'WE';
    const nb = nr(recv ? 'MM_GR' : 'MM_GI');
    const nj = +budat.slice(0, 4);
    ins('MKPF', { ...h, MBLNR: nb, MJAHR: nj, BUDAT: budat, USNAM: ERP.db.user, TCODE: 'MBST', BKTXT: `Cancels ${mblnr}`, STBLG: mblnr });
    segs.forEach((s) => {
      const rb = REV[s.BWART];
      if (!rb) fail(`Movement type ${s.BWART} cannot be cancelled`);
      const back = s.SHKZG === 'S' ? -1 : 1;
      if (s.BWART === '101' && s.EBELN) {
        const st = mm.poItem(s.EBELN, s.EBELP);
        if (r3(st.gr - s.MENGE) < st.ir) fail(`Purchase order ${s.EBELN} is already invoiced for ${fqty(st.ir)}`, 'Cancel the invoice first, then the goods receipt.', 'MR8M');
        const e = one('EKBE', { EBELN: s.EBELN, EBELP: s.EBELP, BELNR: mblnr, VGABE: '1' });
        ins('EKBE', { ...e, BELNR: nb, GJAHR: nj, BWART: rb, BUDAT: budat, SHKZG: 'H' });
        upd('EKPO', one('EKPO', { EBELN: s.EBELN, EBELP: s.EBELP }), { ELIKZ: '' });
        const lot = one('QALS', { MBLNR: mblnr, EBELN: s.EBELN, EBELP: s.EBELP });
        if (lot) { if (lot.VCODE) fail(`Inspection lot ${lot.PRUEFLOS} already has a usage decision`, 'The stock has left quality inspection, so this receipt can no longer be cancelled. Use a return delivery.', 'MIGO'); upd('QALS', lot, { STAT: 'LTCA' }); }
      }
      if (s.BWART === '122') { const e = one('EKBE', { EBELN: s.EBELN, EBELP: s.EBELP, BELNR: mblnr, VGABE: '1' }); if (e) ins('EKBE', { ...e, BELNR: nb, GJAHR: nj, BWART: rb, BUDAT: budat, SHKZG: 'S' }); }
      if (s.MATNR && s.KZVBR !== 'V') {
        mm.stk(s.MATNR, s.WERKS, s.LGORT, FLD[s.INSMK], back * s.MENGE);
        if (ERP.wm) { if (back < 0) ERP.wm.onIssue(s.MATNR, s.WERKS, s.LGORT, s.MENGE); else ERP.wm.onReceipt(s.MATNR, s.WERKS, s.LGORT, s.MENGE, nb); }
        if (s.DMBTR) {
          const v = one('MBEW', { MATNR: s.MATNR, BWKEY: s.WERKS });
          const nq = r3(v.LBKUM + back * s.MENGE);
          const nv = r2(v.SALK3 + back * s.DMBTR);
          upd('MBEW', v, { LBKUM: nq, SALK3: nv, ...(v.VPRSV === 'V' && nq > 0 && nv > 0 ? { VERPR: r2((nv / nq) * v.PEINH) } : {}) });
        }
      }
      if (s.RSNUM) { const r = one('RESB', { RSNUM: s.RSNUM, RSPOS: s.RSPOS }); if (r) upd('RESB', r, { ENMNG: r3(r.ENMNG - s.MENGE), KZEAR: '' }); }
      if (s.BWART === '101' && s.AUFNR && !s.EBELN) { const p = one('AFPO', { AUFNR: s.AUFNR }); if (p) upd('AFPO', p, { WEMNG: r3(p.WEMNG - s.MENGE), ELIKZ: '' }); }
      ins('MSEG', { ...s, MBLNR: nb, MJAHR: nj, BWART: rb, SHKZG: s.SHKZG === 'S' ? 'H' : 'S', SGTXT: `Cancels ${mblnr}` });
    });
    const f = one('BKPF', { AWTYP: 'MKPF', AWKEY: mblnr + mjahr });
    let r = null;
    if (f) r = ERP.mirrorFI(f.BELNR, f.GJAHR, { budat, awtyp: 'MKPF', awkey: nb + nj, tcode: 'MBST' });
    upd('MKPF', h, { STBLG: nb });
    emit('GOODS_CANCELLED', { mblnr, by: nb, bwart: segs[0].BWART });
    return { mblnr: nb, mjahr: nj, belnr: r && r.belnr };
  };

  /* ---------- invoice verification ---------- */
  /** Proposal for MIRO: what is received but not yet invoiced */
  mm.toInvoice = function (ebeln) {
    const h = one('EKKO', { EBELN: ebeln });
    if (!h || h.BSTYP !== 'F') fail(`Purchase order ${ebeln || '(blank)'} does not exist`);
    return sel('EKPO', (p) => p.EBELN === ebeln && !p.LOEKZ).map((p) => {
      const s = mm.poItem(ebeln, p.EBELP);
      const q = r3(s.gr - s.ir);
      return { ebeln, ebelp: p.EBELP, matnr: p.MATNR, txt: p.TXZ01, menge: q > 0 ? q : 0, amount: q > 0 ? r2((q * p.NETPR) / p.PEINH) : 0, meins: p.MEINS, mwskz: p.MWSKZ, gr: s.gr, ir: s.ir, sel: q > 0, netpr: p.NETPR };
    });
  };
  mm.invoiceTotals = function (s) {
    const h = one('EKKO', { EBELN: s.ebeln });
    const v = h && one('LFA1', { LIFNR: h.LIFNR });
    const its = (s.items || []).filter((i) => i.sel);
    const net = r2(its.reduce((a, i) => a + r2(i.amount), 0));
    const by = {};
    its.forEach((i) => (by[i.mwskz] = r2((by[i.mwskz] || 0) + r2(i.amount))));
    let tax = 0;
    if (v) Object.entries(by).forEach(([c, b]) => one('T007A', { MWSKZ: c }) && ERP.taxLines(b, c, v.REGIO, 'V').forEach((t) => (tax += t.amt)));
    return { net, tax: r2(tax), gross: r2(net + tax) };
  };
  mm.miro = function (s) {
    const h = one('EKKO', { EBELN: s.ebeln });
    if (!h || h.BSTYP !== 'F') fail(`Purchase order ${s.ebeln || '(blank)'} does not exist`);
    const v = one('LFA1', { LIFNR: h.LIFNR });
    const lb = one('LFB1', { LIFNR: h.LIFNR });
    if (!s.xblnr) fail('Enter the vendor invoice number in Reference', 'The reference is what the duplicate invoice check looks at.');
    const dup = T('RBKP').find((r) => r.XBLNR === s.xblnr && r.LIFNR === h.LIFNR && !r.STBLG);
    if (dup) fail(`Invoice ${s.xblnr} from ${v.NAME1} is already posted as ${dup.BELNR}`, 'Duplicate invoice check: same vendor, same reference. Check the invoice number.');
    const its = (s.items || []).filter((i) => i.sel && (+i.menge || +i.amount));
    if (!its.length) fail('No items to invoice', 'Goods-receipt-based invoice verification is active: you can only invoice what has been received.', 'MIGO');
    if (!(+s.gross > 0)) fail('Enter the gross invoice amount');
    const tot = mm.invoiceTotals({ ...s, items: its });
    const bal = r2(+s.gross - tot.gross);
    if (Math.abs(bal) > 1) fail(`Balance is ${fnum(bal)}, the invoice cannot be posted`, `Items plus tax come to ${fnum(tot.gross)}. Check the gross amount, the tax code and the item amounts.`);
    const budat = s.budat || today();
    const p = ERP.checkPeriod(budat);
    const belnr = nr('RBKP');
    const mj = +budat.slice(0, 4);
    const lines = [];
    let block = '';
    const why = [];
    its.forEach((i, n) => {
      const pi = one('EKPO', { EBELN: i.ebeln, EBELP: i.ebelp });
      const st = mm.poItem(i.ebeln, i.ebelp);
      const open = r3(st.gr - st.ir);
      const q = r3(i.menge);
      const amt = r2(i.amount);
      if (!(q > 0)) fail(`Item ${i.ebelp}: enter a quantity`);
      if (q > open) fail(`Item ${i.ebelp}: ${fqty(q)} invoiced but only ${fqty(open)} received and not yet invoiced`, 'Three-way match: the invoice quantity cannot exceed the open goods receipt quantity. Post the missing receipt first.', 'MIGO');
      const grv = q === open ? r2(st.grv - st.irv) : r2(((st.grv - st.irv) * q) / open);
      const diff = r2(amt - grv);
      const poAmt = r2((q * pi.NETPR) / pi.PEINH);
      const pct = poAmt ? ((amt - poAmt) / poAmt) * 100 : 0;
      let sp = '';
      if (pct > cfg().tolPrice) { sp = 'X'; block = 'R'; why.push(`item ${i.ebelp} price is ${pct.toFixed(1)}% above the order`); }
      const common = { matnr: pi.MATNR, werks: pi.WERKS, menge: q, meins: pi.MEINS, ebeln: i.ebeln, ebelp: i.ebelp, sgtxt: pi.TXZ01, mwskz: i.mwskz };
      lines.push({ koart: 'S', shkzg: 'S', bschl: '86', hkont: ERP.accDet('WRX', '', ''), dmbtr: grv, zuonr: i.ebeln + pi.EBELP, ...common });
      let toStock = 0;
      if (diff) {
        if (pi.KNTTP === 'A') { const as = ERP.aa.need(pi.ANLN1); lines.push({ koart: 'A', shkzg: 'S', hkont: as.cls.KTANSW, dmbtr: diff, anln1: pi.ANLN1, ...common }); ERP.aa.acquire(pi.ANLN1, diff, budat); }
        else if (pi.KNTTP) lines.push({ koart: 'S', shkzg: 'S', bschl: '81', hkont: pi.SAKTO, dmbtr: diff, kostl: pi.KOSTL, aufnr: pi.AUFNR, posid: pi.PS_PSP_PNR, ...common });
        else {
          const mv = one('MBEW', { MATNR: pi.MATNR, BWKEY: pi.WERKS });
          if (mv.VPRSV === 'V' && mv.LBKUM > 0) {
            toStock = mv.LBKUM >= q ? diff : r2((diff * mv.LBKUM) / q);
            const nv = r2(mv.SALK3 + toStock);
            if (nv > 0) upd('MBEW', mv, { SALK3: nv, VERPR: r2((nv / mv.LBKUM) * mv.PEINH) }); else toStock = 0;
          }
          if (toStock) lines.push({ koart: 'M', shkzg: 'S', hkont: ERP.accDet('BSX', '', mv.BKLAS), dmbtr: toStock, ...common });
          const rest = r2(diff - toStock);
          if (rest) lines.push({ koart: 'S', shkzg: 'S', bschl: '83', hkont: ERP.accDet('PRD', '', mv.BKLAS), dmbtr: rest, kostl: '2100', ...common });
        }
      }
      ins('RSEG', { BELNR: belnr, GJAHR: mj, BUZEI: n + 1, EBELN: i.ebeln, EBELP: i.ebelp, MATNR: pi.MATNR, WERKS: pi.WERKS, MENGE: q, BSTME: pi.MEINS, WRBTR: amt, SHKZG: 'S', MWSKZ: i.mwskz, SPGRP: sp, DIFST: toStock, GRVAL: grv });
      ins('EKBE', { EBELN: i.ebeln, EBELP: i.ebelp, VGABE: '2', BEWTP: 'Q', GJAHR: mj, BELNR: belnr, BUZEI: n + 1, BWART: '', BUDAT: budat, MENGE: q, DMBTR: grv, SHKZG: 'S', XBLNR: s.xblnr });
      if (r3(st.ir + q) >= pi.MENGE) upd('EKPO', pi, { EREKZ: 'X' });
    });
    const by = {};
    its.forEach((i) => (by[i.mwskz] = r2((by[i.mwskz] || 0) + r2(i.amount))));
    Object.entries(by).forEach(([c, b]) => ERP.taxLines(b, c, v.REGIO, 'V').forEach((t) => lines.push({ koart: 'S', shkzg: 'S', hkont: t.hkont, dmbtr: t.amt, sgtxt: t.kschl, mwskz: c })));
    if (bal) lines.push({ koart: 'S', shkzg: 'S', hkont: '450400', dmbtr: bal, kostl: '1100', sgtxt: 'Rounding difference' });
    lines.unshift({ koart: 'K', shkzg: 'H', hkont: lb.AKONT, dmbtr: +s.gross, lifnr: h.LIFNR, zterm: s.zterm || h.ZTERM, zfbdt: s.bldat || budat, zlspr: block, sgtxt: s.bktxt || '' });
    const f = ERP.postFI({ blart: 'RE', budat, bldat: s.bldat, xblnr: s.xblnr, bktxt: s.bktxt, awtyp: 'RMRP', awkey: belnr + mj, tcode: 'MIRO', lines, noBudget: true });
    ins('RBKP', { BELNR: belnr, GJAHR: mj, BLART: 'RE', BLDAT: s.bldat || budat, BUDAT: budat, USNAM: ERP.db.user, XBLNR: s.xblnr, LIFNR: h.LIFNR, RMWWR: r2(s.gross), WMWST1: tot.tax, ZLSPR: block, RBSTAT: '5', STBLG: '', FIBEL: f.belnr });
    emit('INVOICE', { belnr, ebeln: s.ebeln, lifnr: h.LIFNR, gross: +s.gross, blocked: !!block, fi: f.belnr });
    return { belnr, gjahr: mj, fi: f.belnr, blocked: !!block, why: why.join('; ') };
  };
  mm.cancelInvoice = function (belnr, gjahr, budat) {
    const h = one('RBKP', { BELNR: belnr, GJAHR: +gjahr });
    if (!h) fail(`Invoice document ${belnr} ${gjahr} does not exist`);
    if (h.STBLG) fail(`Invoice ${belnr} is already cancelled`);
    budat = budat || today();
    const f = one('BKPF', { AWTYP: 'RMRP', AWKEY: belnr + gjahr });
    const nb = nr('RBKP');
    const nj = +budat.slice(0, 4);
    const r = ERP.mirrorFI(f.BELNR, f.GJAHR, { budat, awtyp: 'RMRP', awkey: nb + nj, tcode: 'MR8M', keepKeys: false });
    sel('RSEG', { BELNR: belnr, GJAHR: +gjahr }).forEach((s, i) => {
      ins('EKBE', { EBELN: s.EBELN, EBELP: s.EBELP, VGABE: '2', BEWTP: 'Q', GJAHR: nj, BELNR: nb, BUZEI: i + 1, BWART: '', BUDAT: budat, MENGE: s.MENGE, DMBTR: s.GRVAL, SHKZG: 'H', XBLNR: h.XBLNR });
      if (s.DIFST) { const mv = one('MBEW', { MATNR: s.MATNR, BWKEY: s.WERKS }); const nv = r2(mv.SALK3 - s.DIFST); upd('MBEW', mv, { SALK3: nv, ...(mv.LBKUM > 0 && nv > 0 ? { VERPR: r2(nv / mv.LBKUM) } : {}) }); }
      upd('EKPO', one('EKPO', { EBELN: s.EBELN, EBELP: s.EBELP }), { EREKZ: '' });
      ins('RSEG', { ...s, BELNR: nb, GJAHR: nj, SHKZG: 'H' });
    });
    ins('RBKP', { ...h, BELNR: nb, GJAHR: nj, BUDAT: budat, STBLG: belnr, FIBEL: r.belnr, ZLSPR: '' });
    upd('RBKP', h, { STBLG: nb });
    emit('INVOICE_CANCELLED', { belnr, by: nb });
    return { belnr: nb };
  };
  /** MRBR */
  mm.releaseInvoice = function (belnr) {
    const h = one('RBKP', { BELNR: belnr });
    if (!h || !h.ZLSPR) fail(`Invoice ${belnr} is not blocked`);
    upd('RBKP', h, { ZLSPR: '' });
    sel('BSEG', { BELNR: h.FIBEL, KOART: 'K' }).forEach((b) => upd('BSEG', b, { ZLSPR: '' }));
    emit('INVOICE_RELEASED', { belnr });
  };

  /* ---------- physical inventory ---------- */
  mm.piCreate = function (s) {
    const mats = (s.mats || []).filter(Boolean);
    if (!mats.length) fail('Select at least one material to count');
    const n = nr('INVDOC');
    ins('IKPF', { IBLNR: n, GJAHR: +today().slice(0, 4), WERKS: s.werks, LGORT: s.lgort, USNAM: ERP.db.user, BLDAT: today(), ZSTAT: '', DSTAT: '' });
    mats.forEach((m, i) => {
      const r = one('MARD', { MATNR: m, WERKS: s.werks, LGORT: s.lgort });
      if (!r) fail(`Material ${m} has no stock record in ${s.werks} ${s.lgort}`);
      if (T('ISEG').some((x) => x.MATNR === m && x.WERKS === s.werks && x.LGORT === s.lgort && !x.XDIFF)) fail(`Material ${m} is already in an open count`, 'Finish or post the earlier physical inventory document first.', 'MI07');
      ins('ISEG', { IBLNR: n, ZEILI: i + 1, MATNR: m, WERKS: s.werks, LGORT: s.lgort, BUCHM: r.LABST, MENGE: 0, MEINS: one('MARA', { MATNR: m }).MEINS, XZAEL: '', XDIFF: '', MBLNR: '' });
    });
    emit('PI_DOC', { iblnr: n });
    return n;
  };
  mm.piCount = function (iblnr, counts) {
    const h = one('IKPF', { IBLNR: iblnr });
    if (!h) fail(`Physical inventory document ${iblnr || '(blank)'} does not exist`);
    if (h.DSTAT === 'X') fail(`Document ${iblnr} is already posted`);
    sel('ISEG', { IBLNR: iblnr }).forEach((i) => {
      const c = counts[i.ZEILI];
      if (c === undefined || c === '') fail(`Item ${i.ZEILI}: enter the counted quantity (zero is allowed)`);
      const book = one('MARD', { MATNR: i.MATNR, WERKS: i.WERKS, LGORT: i.LGORT }).LABST;
      upd('ISEG', i, { MENGE: r3(c), XZAEL: 'X', BUCHM: book });
    });
    upd('IKPF', h, { ZSTAT: 'X' });
    emit('PI_COUNT', { iblnr });
    return iblnr;
  };
  mm.piPost = function (iblnr) {
    const h = one('IKPF', { IBLNR: iblnr });
    if (!h) fail(`Physical inventory document ${iblnr || '(blank)'} does not exist`);
    if (h.ZSTAT !== 'X') fail(`Document ${iblnr} has not been counted`, 'Enter the count first.', 'MI04');
    if (h.DSTAT === 'X') fail(`Differences for ${iblnr} are already posted`);
    let val = 0;
    let doc = '';
    sel('ISEG', { IBLNR: iblnr }).forEach((i) => {
      const book = one('MARD', { MATNR: i.MATNR, WERKS: i.WERKS, LGORT: i.LGORT }).LABST;
      const d = r3(i.MENGE - book);
      if (d) {
        const r = mm.goodsMvt({ bwart: d > 0 ? '701' : '702', tcode: 'MI07', bktxt: `Count ${iblnr}` }, [{ matnr: i.MATNR, werks: i.WERKS, lgort: i.LGORT, menge: Math.abs(d) }]);
        doc = r.mblnr;
        val += d * mm.price(i.MATNR, i.WERKS);
      }
      upd('ISEG', i, { XDIFF: 'X', MBLNR: doc });
    });
    upd('IKPF', h, { DSTAT: 'X' });
    emit('PI_POSTED', { iblnr, val: r2(val) });
    return { iblnr, val: r2(val), mblnr: doc };
  };

  /** MR21, also used when a standard cost estimate is released */
  mm.priceChange = function (matnr, werks, price, src) {
    const v = one('MBEW', { MATNR: matnr, BWKEY: werks });
    if (!v) fail(`Material ${matnr} has no accounting data in plant ${werks}`);
    if (!(+price > 0)) fail('Enter a new price');
    const nv = r2((v.LBKUM * +price) / v.PEINH);
    const d = r2(nv - v.SALK3);
    upd('MBEW', v, { ...(v.VPRSV === 'S' ? { STPRS: r2(price) } : { VERPR: r2(price) }), SALK3: v.LBKUM ? nv : v.SALK3 });
    let doc = null;
    if (v.LBKUM && d) {
      const c = { matnr, werks, sgtxt: `Price change ${matnr}` };
      doc = ERP.postFI({ blart: 'SA', awtyp: 'MLHD', tcode: src || 'MR21', bktxt: 'Revaluation', lines: [{ koart: 'M', shkzg: 'S', hkont: ERP.accDet('BSX', '', v.BKLAS), dmbtr: d, ...c }, { koart: 'S', shkzg: 'H', hkont: ERP.accDet('UMB', '', v.BKLAS), dmbtr: d, kostl: '2100', ...c }] });
    }
    emit('PRICE_CHANGED', { matnr, werks, price: +price, diff: d });
    return { diff: d, belnr: doc && doc.belnr };
  };

  /* ---------- readers used by lists and dashboards ---------- */
  mm.openPOs = () => sel('EKPO', (p) => !p.LOEKZ && !p.ELIKZ).map((p) => ({ p, h: one('EKKO', { EBELN: p.EBELN }) })).filter((x) => x.h && x.h.BSTYP === 'F').map((x) => ({ ...x, s: mm.poItem(x.p.EBELN, x.p.EBELP) })).filter((x) => x.s.gr < x.p.MENGE);
  mm.openPRs = () => sel('EBAN', (p) => !p.LOEKZ && p.BSMNG < p.MENGE);
  mm.stockTotal = (matnr, werks) => sel('MARD', (r) => r.MATNR === matnr && (!werks || r.WERKS === werks)).reduce((a, r) => ({ u: r3(a.u + r.LABST), q: r3(a.q + r.INSME), b: r3(a.b + r.SPEME) }), { u: 0, q: 0, b: 0 });

  /* ---------- business partner ---------- */
  ERP.createBP = function (s) {
    if (!s.name) fail('Enter a name');
    if (!s.ven && !s.cus) fail('Choose at least one role', 'A business partner becomes a vendor or customer through its roles.');
    const id = nr(s.ven ? 'LIFNR' : 'KUNNR');
    ins('BUT000', { PARTNER: id, TYPE: '2', NAME_ORG1: s.name, CRUSR: ERP.db.user, CRDAT: today() });
    if (s.ven) {
      ins('LFA1', { LIFNR: id, NAME1: s.name, ORT01: s.city || '', REGIO: s.regio || 'MH', LAND1: 'IN', KTOKK: 'KRED', STCD3: s.gstin || '', SPERM: '' });
      ins('LFB1', { LIFNR: id, BUKRS: '1000', AKONT: '220000', ZTERM: s.zterm || 'N030' });
      ins('BUT100', { PARTNER: id, RLTYP: 'FLVN00' });
      ins('BUT100', { PARTNER: id, RLTYP: 'FLVN01' });
    }
    if (s.cus) {
      ins('KNA1', { KUNNR: id, NAME1: s.name, ORT01: s.city || '', REGIO: s.regio || 'MH', LAND1: 'IN', KTOKD: 'DEBI', STCD3: s.gstin || '' });
      ins('KNB1', { KUNNR: id, BUKRS: '1000', AKONT: '130000', ZTERM: s.zterm || 'N030' });
      ins('KNVV', { KUNNR: id, VKORG: '1000', VTWEG: '10', SPART: '10', ZTERM: s.zterm || 'N030', INCO1: 'FOR', VWERK: '1100', KDGRP: '01' });
      ins('KNKK', { KUNNR: id, KKBER: '1000', KLIMK: r2(s.klimk || 500000) });
      ins('BUT100', { PARTNER: id, RLTYP: 'FLCU00' });
      ins('BUT100', { PARTNER: id, RLTYP: 'FLCU01' });
    }
    emit('BP', { id, name: s.name, ven: !!s.ven, cus: !!s.cus });
    return id;
  };
})(typeof window !== 'undefined' ? window : globalThis);
