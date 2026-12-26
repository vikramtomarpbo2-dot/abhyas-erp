// End-to-end checks of the posting engine. Run with: node tests/engine.test.js
const load = require('./load.js');
const E = load();
let n = 0; let bad = 0;
const ok = (c, t) => { n++; if (!c) { bad++; console.log('  FAIL', t); } };
const eq = (a, b, t) => ok(a === b, `${t}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
const run = (t, f) => { const r = E.run(t, f); if (!r.ok) { bad++; n++; console.log('  FAIL', t, '->', r.msg, '|', r.fix); return {}; } return r.res; };
const no = (t, f, re) => { const before = JSON.stringify(E.db.T); const r = E.run(t, f); ok(!r.ok && (!re || re.test(r.msg)), `${t} should be refused${r.ok ? '' : ': ' + r.msg}`); ok(JSON.stringify(E.db.T) === before, `${t}: rollback leaves no trace`); return r; };
const { one, sel, addDays, r2, r3 } = E;
const today = E.today();

function books(where) {
  ok(r2(E.fi.trial().reduce((a, x) => a + x.bal, 0)) === 0, `${where}: trial balance is zero`);
  const by = {};
  E.T('MBEW').forEach((v) => { const a = E.accDet('BSX', '', v.BKLAS); by[a] = r2((by[a] || 0) + v.SALK3); });
  Object.entries(by).forEach(([a, v]) => eq(E.glBalance(a), v, `${where}: stock account ${a} equals stock value`));
  E.T('MBEW').forEach((v) => { const s = E.mm.stockTotal(v.MATNR, v.BWKEY); eq(r3(s.u + s.q + s.b), v.LBKUM, `${where}: quantity of ${v.MATNR} in ${v.BWKEY}`); ok(v.SALK3 >= 0, `${where}: ${v.MATNR} value not negative`); });
  E.wm.compare().forEach((x) => eq(x.diff, 0, `${where}: warehouse equals inventory for ${x.matnr}`));
  const open = (k) => r2(sel('BSEG', (b) => b.KOART === k && !b.AUGBL).reduce((a, b) => a + (b.SHKZG === 'S' ? b.DMBTR : -b.DMBTR), 0));
  eq(open('K'), E.glBalance('220000'), `${where}: vendor open items equal payables`);
  eq(open('D'), E.glBalance('130000'), `${where}: customer open items equal receivables`);
  E.T('BKPF').forEach((h) => { const s = r2(sel('BSEG', { BELNR: h.BELNR, GJAHR: h.GJAHR }).reduce((a, b) => a + (b.SHKZG === 'S' ? b.DMBTR : -b.DMBTR), 0)); if (s) ok(false, `${where}: document ${h.BELNR} balances (${s})`); });
  const apc = {};
  E.T('ANEP').forEach((x) => { const a = one('ANLA', { ANLN1: x.ANLN1 }); const c = one('ANKA', { ANLKL: a.ANLKL }); const k = x.TYP === 'A' ? c.KTANSW : c.KTNAFB; if (k) apc[k] = r2((apc[k] || 0) + (x.TYP === 'A' ? x.ANBTR : -x.ANBTR)); });
  Object.entries(apc).forEach(([a, v]) => eq(E.glBalance(a), v, `${where}: asset account ${a} equals asset register`));
}
books('opening');
{ const pl = r2(E.fi.trial().filter((x) => /^[34]/.test(x.acct)).reduce((a, x) => a - x.bal, 0)); console.log('profit since start', pl); ok(pl > 0, 'demo company makes a profit'); }

/* purchase to pay */
{
  const open0 = E.openItems('K', '100001').length;
  const pr = run('PR', () => E.mm.createPR({ items: [{ matnr: 'RM-101', menge: 100, werks: '1100' }] }));
  const po = run('PO', () => E.mm.createPO({ lifnr: '100001', items: [{ matnr: 'RM-101', menge: 100, netpr: 620, banfn: pr, bnfpo: '10' }] }));
  eq(po.strategy, '', 'small order needs no release');
  no('invoice before receipt', () => E.mm.miro({ ebeln: po.ebeln, xblnr: 'X1', gross: 73160, items: E.mm.toInvoice(po.ebeln) }), /No items/);
  no('receive too much', () => E.mm.goodsMvt({ bwart: '101' }, [{ ebeln: po.ebeln, ebelp: '10', menge: 120 }]), /exceeded/);
  const s0 = E.mm.stockTotal('RM-101', '1100').u;
  const gr = run('GR 60', () => E.mm.goodsMvt({ bwart: '101' }, [{ ebeln: po.ebeln, ebelp: '10', menge: 60 }]));
  eq(E.mm.stockTotal('RM-101', '1100').u, s0 + 60, 'stock after receipt');
  books('after GR');
  run('cancel GR', () => E.mm.cancelDoc(gr.mblnr, gr.mjahr));
  eq(E.mm.stockTotal('RM-101', '1100').u, s0, 'stock after cancellation');
  books('after cancel GR');
  run('GR 100', () => E.mm.goodsMvt({ bwart: '101' }, [{ ebeln: po.ebeln, ebelp: '10', menge: 100 }]));
  run('return 10', () => E.mm.goodsMvt({ bwart: '122' }, [{ ebeln: po.ebeln, ebelp: '10', menge: 10, grund: '01' }]));
  books('after return');
  const it = E.mm.toInvoice(po.ebeln);
  eq(it[0].menge, 90, 'invoice proposal after return');
  it[0].amount = r2(90 * 680);
  const s = { ebeln: po.ebeln, xblnr: 'V-9001', items: it };
  s.gross = E.mm.invoiceTotals(s).gross;
  no('wrong gross', () => E.mm.miro({ ...s, gross: s.gross + 50 }), /Balance/);
  const iv = run('MIRO with price variance', () => E.mm.miro(s));
  ok(iv.blocked, 'price 9.7% high blocks payment');
  books('after MIRO');
  no('duplicate invoice', () => E.mm.miro(s), /already posted/);
  const oi = E.openItems('K', '100001').find((x) => x.b.BELNR === iv.fi);
  const pick = [{ belnr: oi.b.BELNR, gjahr: oi.b.GJAHR, buzei: oi.b.BUZEI, pay: oi.amt }];
  no('pay blocked invoice', () => E.fi.pay({ koart: 'K', partner: '100001', picks: pick }), /blocked/);
  run('MRBR', () => E.mm.releaseInvoice(iv.belnr));
  const p = run('part payment', () => E.fi.pay({ koart: 'K', partner: '100001', picks: [{ ...pick[0], pay: 20000 }] }));
  books('after part payment');
  run('rest payment', () => E.fi.pay({ koart: 'K', partner: '100001', picks: [{ ...pick[0], pay: r2(oi.amt - 20000) }] }));
  eq(E.openItems('K', '100001').length, open0, 'two part payments clear the invoice');
  books('after full payment');
  const po2 = run('PO 2', () => E.mm.createPO({ lifnr: '100001', items: [{ matnr: 'RM-102', menge: 10, netpr: 190 }] })).ebeln;
  run('GR', () => E.mm.goodsMvt({ bwart: '101' }, [{ ebeln: po2, ebelp: '10', menge: 10 }]));
  const s2 = { ebeln: po2, xblnr: 'V-9002', items: E.mm.toInvoice(po2) }; s2.gross = E.mm.invoiceTotals(s2).gross;
  const i2 = run('MIRO 2', () => E.mm.miro(s2));
  no('cancel GR while invoiced', () => { const m = one('EKBE', { EBELN: po2, VGABE: '1' }); E.mm.cancelDoc(m.BELNR, m.GJAHR); }, /invoiced/);
  no('FB08 on logistics document', () => E.reverseFI(i2.fi, one('BKPF', { BELNR: i2.fi }).GJAHR), /Invoice Verification/);
  run('MR8M', () => E.mm.cancelInvoice(i2.belnr, i2.gjahr));
  books('after MR8M');
}
/* release strategy, account assignment, services */
{
  const po = run('big PO', () => E.mm.createPO({ lifnr: '100002', items: [{ matnr: 'RM-103', menge: 700, netpr: 790 }] }));
  eq(po.strategy, 'S2', 'large order needs two releases');
  no('GR before release', () => E.mm.goodsMvt({ bwart: '101' }, [{ ebeln: po.ebeln, ebelp: '10', menge: 1 }]), /not released/);
  no('director first', () => E.mm.releasePO(po.ebeln, '02'), /01 must/);
  run('code 01', () => E.mm.releasePO(po.ebeln, '01')); run('code 02', () => E.mm.releasePO(po.ebeln, '02'));
  run('GR after release', () => E.mm.goodsMvt({ bwart: '101' }, [{ ebeln: po.ebeln, ebelp: '10', menge: 700 }]));
  no('stock item without price', () => E.mm.createPO({ lifnr: '100002', items: [{ matnr: 'RM-103', menge: 1 }] }), /price/);
  const sv = run('service PO', () => E.mm.createPO({ lifnr: '100007', items: [{ txz01: 'Lathe service', menge: 1, netpr: 9000, knttp: 'K', kostl: '3000', sakto: '450200' }] })).ebeln;
  run('service GR', () => E.mm.goodsMvt({ bwart: '101' }, [{ ebeln: sv, ebelp: '10', menge: 1 }]));
  const s = { ebeln: sv, xblnr: 'S-1', items: E.mm.toInvoice(sv) }; s.gross = E.mm.invoiceTotals(s).gross; run('service MIRO', () => E.mm.miro(s));
  books('after services');
}
/* quality */
{
  const lot = sel('QALS', { STAT: 'REL' })[0];
  const q0 = E.mm.stockTotal('RM-106', '1100');
  no('decide without results', () => E.qm.decide(lot.PRUEFLOS, 'A'), /no result/);
  run('record', () => E.qm.record(lot.PRUEFLOS, { '0010': 16.2, '0020': 22, '0030': 'A' }));
  no('accept a rejected characteristic', () => E.qm.decide(lot.PRUEFLOS, 'A'), /rejected/);
  run('reject', () => E.qm.decide(lot.PRUEFLOS, 'R'));
  eq(E.mm.stockTotal('RM-106', '1100').b, q0.b + 400, 'rejected lot sits in blocked stock');
  run('return from blocked', () => E.mm.goodsMvt({ bwart: '122' }, [{ ebeln: lot.EBELN, ebelp: lot.EBELP, menge: 400, insmk: 'S', grund: '01' }]));
  books('after quality');
}
/* order to cash */
{
  no('no sales view', () => E.sd.createOrder({ kunnr: '200001', items: [{ matnr: 'RM-101', kwmeng: 1 }] }), /not maintained for sales/);
  const o = run('SO', () => E.sd.createOrder({ kunnr: '200001', vdatu: today, items: [{ matnr: 'FG-301', kwmeng: 20 }, { matnr: 'TG-401', kwmeng: 5 }] }));
  const pr = E.sd.pricing({ matnr: 'FG-301', kunnr: '200001', kwmeng: 20 });
  eq(pr.net, r2(20 * 4450 * 0.95), 'customer discount'); eq(pr.tax, r2(pr.net * 0.18), 'GST');
  const d = run('delivery', () => E.sd.createDelivery({ vbeln: o.vbeln }));
  no('GI before picking', () => E.sd.goodsIssue(d.vbeln), /not fully picked/);
  no('bill before GI', () => E.sd.bill({ vbeln: d.vbeln }), /not posted/);
  run('pick', () => E.sd.pick(d.vbeln, { 10: 20, 20: 5 }));
  run('PGI', () => E.sd.goodsIssue(d.vbeln)); books('after PGI');
  run('reverse GI', () => E.sd.reverseGI(d.vbeln)); books('after VL09');
  run('PGI again', () => E.sd.goodsIssue(d.vbeln));
  const b = run('bill', () => E.sd.bill({ vbeln: d.vbeln })); books('after billing');
  eq(b.gross, o.total, 'invoice equals order total');
  eq(E.sd.orderStatus(o.vbeln), 'Completed', 'order status');
  no('reverse GI after billing', () => E.sd.reverseGI(d.vbeln), /already billed/);
  const c = run('cancel bill', () => E.sd.cancelBill(b.vbeln)); books('after VF11');
  const b2 = run('bill again', () => E.sd.bill({ vbeln: d.vbeln }));
  const oi = E.openItems('D', '200001'); eq(oi.length, 1, 'one open item after cancel and rebill');
  const pay = run('receive', () => E.fi.pay({ koart: 'D', partner: '200001', amount: b2.gross, picks: [{ belnr: oi[0].b.BELNR, gjahr: oi[0].b.GJAHR, buzei: oi[0].b.BUZEI, pay: oi[0].amt }] }));
  eq(E.openItems('D', '200001').length, 0, 'customer is paid up'); books('after payment');
  run('reverse payment', () => E.reverseFI(pay.belnr, pay.gjahr)); eq(E.openItems('D', '200001').length, 1, 'reversing the payment reopens the invoice'); books('after payment reversal');
  const re = run('return order', () => E.sd.createOrder({ auart: 'RE', kunnr: '200001', vgbel: b2.vbeln, augru: '101', items: [{ matnr: 'FG-301', kwmeng: 2, vgpos: '10' }] }));
  const rd = run('return delivery', () => E.sd.createDelivery({ vbeln: re.vbeln }));
  run('return receipt', () => E.sd.goodsIssue(rd.vbeln));
  const rb = run('credit for return', () => E.sd.bill({ vbeln: re.vbeln })); books('after returns');
  ok(E.sd.flow(o.vbeln).kids.length === 1, 'document flow starts at the order');
  const cb = run('SO over limit', () => E.sd.createOrder({ kunnr: '200004', vdatu: today, items: [{ matnr: 'FG-301', kwmeng: 30 }] }));
  ok(cb.blocked, 'credit check blocks'); no('deliver blocked order', () => E.sd.createDelivery({ vbeln: cb.vbeln }), /credit check/);
  run('VKM3', () => E.sd.releaseCredit(cb.vbeln)); run('deliver released order', () => E.sd.createDelivery({ vbeln: cb.vbeln }));
  const far = run('SO later', () => E.sd.createOrder({ kunnr: '200005', vdatu: addDays(today, 5), items: [{ matnr: 'FG-301', kwmeng: 5 }] }));
  no('not due', () => E.sd.createDelivery({ vbeln: far.vbeln }), /due for delivery/);
  const big = run('SO beyond stock', () => E.sd.createOrder({ kunnr: '200005', vdatu: today, items: [{ matnr: 'FG-302', kwmeng: 130 }] }));
  ok(big.note, 'ATP moves the date: ' + big.note);
}
/* warehouse */
{
  const o = run('SO from DC', () => E.sd.createOrder({ kunnr: '200003', vdatu: today, items: [{ matnr: 'FG-301', kwmeng: 60, werks: '1200' }] }));
  const d = run('delivery DC', () => E.sd.createDelivery({ vbeln: o.vbeln })); ok(d.wm, 'warehouse managed');
  no('manual pick', () => E.sd.pick(d.vbeln, { 10: 60 }), /warehouse management/);
  const t = run('LT03', () => E.wm.pickTO(d.vbeln)); ok(sel('LTAP', { TANUM: t }).length >= 2, 'pick from two bins');
  no('GI before confirm', () => E.sd.goodsIssue(d.vbeln), /not fully picked/);
  run('LT12', () => E.wm.confirm(t)); books('after pick'); run('PGI DC', () => E.sd.goodsIssue(d.vbeln)); books('after PGI DC');
  run('transfer to DC', () => E.mm.goodsMvt({ bwart: '301' }, [{ matnr: 'FG-301', werks: '1100', lgort: 'FG01', menge: 70, umwrk: '1200', umlgo: 'WH01' }])); books('after 301');
  const tr = sel('LTBK', { STATU: '' })[0]; const to = run('LT06', () => E.wm.putaway(tr.TBNUM)); run('confirm putaway', () => E.wm.confirm(to)); books('after putaway');
  const q = sel('LQUA', { LGTYP: '001' })[0]; const m = run('LT01', () => E.wm.manualTO({ matnr: q.MATNR, menge: 1, vlpla: q.LGPLA, nltyp: '002', nlpla: 'A-01' })); run('confirm LT01', () => E.wm.confirm(m)); books('after bin transfer');
}
/* plan to produce */
{
  run('PIR', () => E.pp.savePIR({ matnr: 'FG-301', werks: '1100', rows: [{ pdatu: addDays(today, 20), plnmg: 900 }] }));
  const m = run('MRP', () => E.pp.mrp({ werks: '1100' })); ok(m.made.length > 3, 'MRP makes proposals: ' + m.made.length);
  const els = E.pp.elements('FG-301', '1100'); ok(els[els.length - 1].avail >= 0, 'MRP covers demand');
  ['SF-201', 'SF-202', 'RM-101', 'RM-103', 'RM-105', 'RM-106', 'RM-107'].forEach((x) => { const e = E.pp.elements(x, '1100'); ok(e[e.length - 1].avail >= 0, `${x} covered: ${e[e.length - 1].avail}`); });
  const m2 = run('MRP again', () => E.pp.mrp({ werks: '1100' })); eq(m2.made.length, m.made.length, 'MRP is repeatable');
  const pl = sel('PLAF', { MATNR: 'SF-201' })[0];
  const a = run('convert', () => E.pp.convert(pl.PLNUM));
  no('issue before release', () => E.mm.goodsMvt({ bwart: '261' }, [{ matnr: 'RM-107', lgort: 'RM01', menge: 1, aufnr: a }]), /not released/);
  const b = run('order', () => E.pp.createOrder({ matnr: 'SF-202', werks: '1100', menge: 50 })); run('release', () => E.pp.release(b));
  no('confirm op 2 first', () => E.pp.confirm({ aufnr: a, vornr: '0020', yield: 5 }), /status CRTD/);
  run('issue', () => E.mm.goodsMvt({ bwart: '261' }, sel('RESB', { AUFNR: b }).map((r) => ({ matnr: r.MATNR, werks: '1100', lgort: r.LGORT, menge: r.BDMNG, aufnr: b, rsnum: r.RSNUM, rspos: r.RSPOS }))));
  run('confirm', () => E.pp.confirm({ aufnr: b, vornr: '0010', yield: 50, setp: 0.5, mach: 4, labr: 9 }));
  no('settle early', () => E.pp.settle(b), /neither fully/);
  run('receive', () => E.mm.goodsMvt({ bwart: '101' }, [{ aufnr: b, menge: 50 }])); books('after production');
  const v = E.pp.variance(b); eq(v.total, E.pp.balance('OR' + b), 'variance equals order balance');
  run('teco', () => E.pp.teco(b)); run('settle', () => E.pp.settle(b)); eq(E.pp.balance('OR' + b), 0, 'order is empty after settlement'); books('after settlement');
  const f = run('FG order', () => E.pp.createOrder({ matnr: 'FG-301', werks: '1100', menge: 40, release: true }));
  run('issue FG comps', () => E.mm.goodsMvt({ bwart: '261' }, sel('RESB', { AUFNR: f }).filter((r) => !r.RGEKZ).map((r) => ({ matnr: r.MATNR, werks: '1100', lgort: r.LGORT, menge: r.BDMNG, aufnr: f, rsnum: r.RSNUM, rspos: r.RSPOS }))));
  const cf = run('confirm with backflush', () => E.pp.confirm({ aufnr: f, vornr: '0010', yield: 40, labr: 8 })); ok(cf.mblnr, 'backflush posts a goods issue');
  no('more than previous operation', () => E.pp.confirm({ aufnr: f, vornr: '0030', yield: 40 }), /0020/);
  books('after backflush');
  no('recursive BOM', () => E.pp.changeBOM('SF-201', '1100', [{ idnrk: 'FG-301', menge: 1 }]), /recursive|itself/);
  const e = run('estimate', () => E.pp.saveEstimate('FG-301', '1100', 100)); run('release estimate', () => E.pp.releaseEstimate('FG-301', '1100')); eq(E.mm.price('FG-301'), e.per, 'released price'); books('after price change');
}
/* maintenance */
{
  const q = sel('QMEL', (x) => x.QMART === 'M2' && !x.AUFNR)[0];
  const a = run('PM order', () => E.pm.createOrder({ qmnum: q.QMNUM, ops: [{ ltxa1: 'Replace belt', arbei: 2 }], comps: [{ matnr: 'SP-501', menge: 1 }] }));
  run('release', () => E.pm.release(a)); run('spare', () => E.mm.goodsMvt({ bwart: '261' }, [{ matnr: 'SP-501', lgort: 'SP01', menge: 1, aufnr: a }]));
  run('time', () => E.pm.confirm({ aufnr: a, vornr: '0010', hours: 2.5 })); run('complete', () => E.pm.complete({ aufnr: a })); run('settle', () => E.pp.settle(a));
  eq(E.pp.balance('OR' + a), 0, 'maintenance order settled'); ok(run('IP30', () => E.pm.deadline(30)).length > 0, 'preventive order created'); books('after maintenance');
  ok(E.pm.kpi('10000001').n === 1, 'breakdown counted');
}
/* project */
{
  no('post before release', () => E.fi.partnerInvoice({ koart: 'K', partner: '100007', gross: 118000, mwskz: 'I8', items: [{ hkont: '450200', posid: 'TL-01.1', dmbtr: 100000 }] }), /not released/);
  run('release project', () => E.ps.release('TL-01')); run('budget', () => E.ps.budget('TL-01', { 'TL-01.1': 150000, 'TL-01.2': 900000 }));
  run('cost', () => E.fi.partnerInvoice({ koart: 'K', partner: '100007', gross: 118000, mwskz: 'I8', items: [{ hkont: '450200', posid: 'TL-01.1', dmbtr: 100000 }] }));
  no('over budget', () => E.fi.partnerInvoice({ koart: 'K', partner: '100007', xblnr: 'Q', gross: 70800, mwskz: 'I8', items: [{ hkont: '450200', posid: 'TL-01.1', dmbtr: 60000 }] }), /exceeded/);
  const po = run('project PO', () => E.mm.createPO({ lifnr: '100006', items: [{ txz01: 'Test rig', menge: 1, netpr: 400000, knttp: 'P', posid: 'TL-01.2', sakto: '450200' }] })).ebeln;
  eq(E.ps.commitment('TL-01.2'), 400000, 'commitment'); run('rel', () => E.mm.releasePO(po, '01'));
  run('GR project', () => E.mm.goodsMvt({ bwart: '101' }, [{ ebeln: po, ebelp: '10', menge: 1 }])); eq(E.ps.actual('TL-01.2'), 400000, 'actual'); eq(E.ps.commitment('TL-01.2'), 0, 'commitment reduced');
  const as = run('asset', () => E.aa.create({ anlkl: '2000', txt50: 'Test rig', kostl: '3300' })); run('CJ88', () => E.ps.settle({ posid: 'TL-01.2', anln1: as })); eq(E.pp.balance('PR' + 'TL-01.2'), 0, 'WBS empty'); eq(E.aa.vals(as).apc, 400000, 'asset value'); books('after project');
}
/* assets */
{
  const a = run('AS01', () => E.aa.create({ anlkl: '3200', txt50: 'Server', kostl: '1200' })); run('F-90', () => E.aa.invoice({ anln1: a, lifnr: '100005', net: 180000, mwskz: 'I8', xblnr: 'SRV-1' }));
  const p = E.period(addDays(today.slice(0, 8) + '01', -1)); run('AFAB last month', () => E.aa.depRun(p)); no('AFAB twice', () => E.aa.depRun(p), /Nothing to depreciate/);
  run('AFAB now', () => E.aa.depRun(E.period(today))); eq(E.aa.vals(a).dep, 5000, 'one month of 36'); const s = E.aa.schedule(a); eq(s[s.length - 1].nbv, 0, 'fully depreciated at the end');
  run('retire', () => E.aa.retire({ anln1: a })); eq(E.aa.vals(a).nbv, 0, 'retired'); books('after assets');
}
/* controlling */
{
  run('KB11N', () => E.co.repost({ from: '3000', to: '5100', kstar: '450000', amt: 5000 })); const a = run('KSU5', () => E.co.assess({ cycle: 'ITSERV', budat: E.monthEnd(E.addMonths(today, -1)) })); ok(a.base > 0, 'assessment base');
  const io = run('KO01', () => E.co.createIO({ ktext: 'Trade fair', kostv: '5100', release: true })); run('FB50 to order', () => E.fi.journal({ items: [{ hkont: '450700', shkzg: 'S', dmbtr: 12000, aufnr: io }, { hkont: '150000', shkzg: 'H', dmbtr: 12000 }] })); run('KO88', () => E.pp.settle(io)); eq(E.pp.balance('OR' + io), 0, 'internal order settled');
  no('expense without cost object', () => E.fi.journal({ items: [{ hkont: '450300', shkzg: 'S', dmbtr: 10 }, { hkont: '150000', shkzg: 'H', dmbtr: 10 }] }), /cost object/);
  no('unbalanced', () => E.fi.journal({ items: [{ hkont: '450300', shkzg: 'S', dmbtr: 10, kostl: '5100' }, { hkont: '150000', shkzg: 'H', dmbtr: 11 }] }), /balance/);
  no('recon account', () => E.fi.journal({ items: [{ hkont: '220000', shkzg: 'S', dmbtr: 10 }, { hkont: '150000', shkzg: 'H', dmbtr: 10 }] }), /reconciliation/);
  books('after controlling');
}
/* people */
{
  const v = sel('HRP1000', (x) => x.OTYPE === 'S' && !x.HOLDER)[0]; const p = run('hire', () => E.hr.hire({ vorna: 'Ravi', nachn: 'Patil', plans: v.OBJID, basic: 14000, begda: today.slice(0, 8) + '01' })); no('fill twice', () => E.hr.hire({ vorna: 'A', nachn: 'B', plans: v.OBJID, basic: 1, begda: today }), /already filled/);
  const d0 = today.slice(0, 8) + '01'; run('leave without pay', () => E.hr.absence({ pernr: p, awart: '0900', begda: d0, endda: addDays(d0, 2) })); no('overlap', () => E.hr.absence({ pernr: p, awart: '0100', begda: d0, endda: d0 }), /already recorded|no working days/);
  const mth = today.slice(0, 7); no('payroll without release', () => E.hr.payroll({ month: mth }), /not released/); run('release', () => E.hr.control('R')); no('locked', () => E.hr.maintain('0008', p, today, { BET01: 1 }), /locked/); const r = run('payroll', () => E.hr.payroll({ month: mth })); ok(r.length === 8, 'eight payslips'); run('exit', () => E.hr.control('X')); run('post', () => E.hr.postFI(mth)); books('after payroll'); no('post twice', () => E.hr.postFI(mth), /already posted/);
}
/* physical inventory, period lock */
{
  const n0 = E.mm.stockTotal('RM-104', '1100').u; const d = run('MI01', () => E.mm.piCreate({ werks: '1100', lgort: 'RM01', mats: ['RM-104', 'RM-107'] })); no('post before count', () => E.mm.piPost(d), /not been counted/); run('MI04', () => E.mm.piCount(d, { 1: n0 - 3, 2: E.mm.stockTotal('RM-107', '1100').u })); run('MI07', () => E.mm.piPost(d)); eq(E.mm.stockTotal('RM-104', '1100').u, n0 - 3, 'count posted'); books('after inventory');
  const v = one('T001B', { BUKRS: '1000' }); const keep = { ...v }; const p = E.period(today); E.upd('T001B', v, { TOPE1: 1, TOYE1: p.gjahr - 1 }); no('closed period', () => E.fi.journal({ items: [{ hkont: '450400', shkzg: 'S', dmbtr: 10, kostl: '1000' }, { hkont: '150000', shkzg: 'H', dmbtr: 10 }] }), /not open/); E.upd('T001B', v, keep);
  run('F110', () => E.fi.payRun({ run: today, next: addDays(today, 60) })); eq(E.openItems('K').filter((x) => !x.b.ZLSPR && x.amt > 0 && x.due < addDays(today, 60)).length, 0, 'payment run pays all due'); books('after F110');
}
console.log(`${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
