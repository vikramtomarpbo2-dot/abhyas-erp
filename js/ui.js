/* Abhyas ERP - interface kit: fields, value help, item grids, lists, T-accounts */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  const { html } = g.htmPreact;
  const { T, sel, one, fnum, fqty, fdate, r2 } = ERP;
  const UI = (ERP.ui = {});
  ERP.tx = {};
  ERP.alias = {};

  /** Register a transaction. Several codes may share one definition. */
  ERP.def = function (codes, title, mod, d) {
    const list = codes.split(' ');
    ERP.tx[list[0]] = { tc: list[0], title, mod, ...d };
    list.slice(1).forEach((c) => (ERP.alias[c] = list[0]));
  };
  ERP.find = (c) => { const k = String(c || '').toUpperCase(); return ERP.tx[k] || ERP.tx[ERP.alias[k]] || null; };

  /* ---------- icons ---------- */
  const I = (d, w) => html`<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width=${w || 1.9} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d} /></svg>`;
  UI.icon = {
    list: I('M3 5h14M3 10h14M3 15h9'), del: I('M5 5l10 10M15 5L5 15'), plus: I('M10 4v12M4 10h12'), ok: I('M3.5 10.5l4 4 9-9.5', 2.4), bad: I('M10 5.5v6M10 14.6v.1M10 1.8l8.6 15.4H1.4z'), info: I('M10 9v5M10 6v.1M10 2a8 8 0 100 16 8 8 0 000-16z'), menu: I('M3 5h14M3 10h14M3 15h14', 2.2), close: I('M5 5l10 10M15 5L5 15', 2.2),
  };
  UI.mark = html`<svg viewBox="0 0 30 30" aria-hidden="true"><path fill="currentColor" d="M2 3h26v5H2zM12.4 3h5.2v25h-5.2z" /><path fill="currentColor" d="M3 12h6.6v3.4H3zM20.4 18H27v3.4h-6.6z" /></svg>`;

  /* ---------- links ---------- */
  UI.plate = (tc, cls) => { const d = ERP.find(tc); return d ? html`<button class=${'plate ' + (cls || '')} onClick=${(e) => { e.stopPropagation(); ERP.open(tc); }}>${tc}</button>` : html`<span class=${'plate ref ' + (cls || '')}>${tc}</span>`; };
  const ordTc = (n) => { const a = one('AUFK', { AUFNR: n }); return a ? { 10: 'CO03', 30: 'IW33', 1: 'KO03' }[a.AUTYP] : null; };
  UI.DOC = {
    PO: (v) => ['ME23N', { ebeln: v }], PR: (v) => ['ME53N', { banfn: v }], RFQ: (v) => ['ME47', { ebeln: v }], SO: (v) => ['VA03', { vbeln: v }], DL: (v) => ['VL03N', { vbeln: v }], BI: (v) => ['VF03', { vbeln: v }], FI: (v, x) => ['FB03', { belnr: v, gjahr: x }],
    MD: (v, x) => ['MB03', { mblnr: v, mjahr: x }], IR: (v, x) => ['MIR4', { belnr: v, gjahr: x }], ORD: (v) => [ordTc(v), { aufnr: v }], PLO: (v) => ['CO40', { plnum: v }], LOT: (v) => ['QA03', { lot: v }], MAT: (v) => ['MM03', { matnr: v }], VEN: (v) => ['BP', { id: v }], CUS: (v) => ['BP', { id: v }], CC: (v) => ['KS03', { kostl: v }],
    GL: (v) => ['FS00', { saknr: v }], AS: (v) => ['AW01N', { anln1: v }], EQ: (v) => ['IE03', { equnr: v }], NOT: (v) => { const q = one('QMEL', { QMNUM: v }); return [q && q.QMART[0] === 'M' ? 'IW23' : 'QM03', { qmnum: v }]; }, EMP: (v) => ['PA20', { pernr: v }], TO: (v) => ['LT21', { tanum: v }], WBS: (v) => { const w = one('PRPS', { POSID: v }); return ['CJ20N', { pspid: w ? w.PSPHI : '' }]; },
  };
  UI.doc = function (type, v, x) {
    if (!v) return '';
    const f = UI.DOC[type];
    const t = f && f(v, x);
    if (!t || !ERP.find(t[0])) return html`<span>${v}</span>`;
    return html`<button class="doc" title=${`Open in ${t[0]}`} onClick=${(e) => { e.stopPropagation(); ERP.open(t[0], t[1]); }}>${v}</button>`;
  };

  /* ---------- value help: what a field accepts, and the text behind a value ---------- */
  const F = (t, rows, text) => ({ t, rows, text: text || ((v) => { const r = rows().find((x) => x.k === v); return r ? r.t : ''; }) });
  const std = (t, tab, k, x, f) => F(t, () => T(tab).filter(f || (() => true)).map((r) => ({ k: String(r[k]), t: r[x] || '' })));
  UI.F4 = {
    matnr: F('Materials', () => T('MARA').map((m) => ({ k: m.MATNR, t: ERP.matText(m.MATNR), x: m.MTART })), ERP.matText),
    fert: F('Products you can sell', () => T('MVKE').map((m) => ({ k: m.MATNR, t: ERP.matText(m.MATNR), x: (() => { const r = ERP.sd.record('PR00', m.MATNR, '', ERP.today()); return r ? fnum(r.KBETR, 0) + ' INR' : 'no price'; })() })), ERP.matText),
    make: F('Materials with a bill of material', () => T('MAST').map((m) => ({ k: m.MATNR, t: ERP.matText(m.MATNR), x: m.WERKS })), ERP.matText),
    qplan: F('Materials with an inspection plan', () => sel('MAPL', { PLNTY: 'Q' }).map((m) => ({ k: m.MATNR, t: ERP.matText(m.MATNR), x: m.PLNNR })), ERP.matText),
    lifnr: F('Vendors', () => T('LFA1').map((v) => ({ k: v.LIFNR, t: v.NAME1, x: v.ORT01 })), ERP.vendText),
    kunnr: F('Customers', () => T('KNA1').map((v) => ({ k: v.KUNNR, t: v.NAME1, x: v.ORT01 })), ERP.custText),
    bp: F('Business partners', () => T('BUT000').map((v) => ({ k: v.PARTNER, t: v.NAME_ORG1, x: one('LFA1', { LIFNR: v.PARTNER }) ? 'Vendor' : 'Customer' }))),
    werks: std('Plants', 'T001W', 'WERKS', 'NAME1'), lgort: F('Storage locations', () => T('T001L').map((l) => ({ k: l.LGORT, t: l.LGOBE, x: l.WERKS }))),
    ekgrp: std('Purchasing groups', 'T024', 'EKGRP', 'EKNAM'), zterm: std('Payment terms', 'T052', 'ZTERM', 'TEXT1'), mwi: std('Input tax codes', 'T007A', 'MWSKZ', 'TEXT1', (r) => r.MWART === 'V'), mwo: std('Output tax codes', 'T007A', 'MWSKZ', 'TEXT1', (r) => r.MWART === 'A'),
    saknr: F('G/L accounts', () => T('SKA1').filter((a) => a.XBILK !== 'S').map((a) => ({ k: a.SAKNR, t: a.TXT50, x: a.MITKZ ? 'reconciliation' : a.KATYP ? 'cost element' : '' })), ERP.glText),
    kstar: F('Cost elements', () => T('SKA1').filter((a) => a.KATYP).map((a) => ({ k: a.SAKNR, t: a.TXT50, x: a.XBILK === 'S' ? 'secondary' : 'primary' })), ERP.glText),
    kostl: F('Cost centres', () => T('CSKS').map((c) => ({ k: c.KOSTL, t: c.KTEXT, x: c.PRCTR })), ERP.ccText), prctr: std('Profit centres', 'CEPC', 'PRCTR', 'KTEXT'),
    ebeln: F('Purchase orders', () => sel('EKKO', { BSTYP: 'F' }).reverse().map((h) => ({ k: h.EBELN, t: ERP.vendText(h.LIFNR), x: h.FRGKE === 'B' ? 'not released' : fdate(h.BEDAT) })), (v) => { const h = one('EKKO', { EBELN: v }); return h ? ERP.vendText(h.LIFNR) : ''; }),
    poopen: F('Purchase orders still to receive', () => [...new Set(ERP.mm.openPOs().map((x) => x.p.EBELN))].reverse().map((e) => { const h = one('EKKO', { EBELN: e }); return { k: e, t: ERP.vendText(h.LIFNR), x: h.FRGKE === 'B' ? 'not released' : fdate(h.BEDAT) }; }), (v) => { const h = one('EKKO', { EBELN: v }); return h ? ERP.vendText(h.LIFNR) : ''; }),
    poinv: F('Purchase orders received but not invoiced', () => [...new Set(sel('EKPO', (p) => !p.LOEKZ).filter((p) => { const s = ERP.mm.poItem(p.EBELN, p.EBELP); return s.gr > s.ir; }).map((p) => p.EBELN))].reverse().map((e) => { const h = one('EKKO', { EBELN: e }); return { k: e, t: ERP.vendText(h.LIFNR), x: fdate(h.BEDAT) }; }), (v) => { const h = one('EKKO', { EBELN: v }); return h ? ERP.vendText(h.LIFNR) : ''; }),
    rfq: F('Requests for quotation', () => sel('EKKO', { BSTYP: 'A' }).reverse().map((h) => ({ k: h.EBELN, t: ERP.vendText(h.LIFNR), x: h.SUBMI }))), submi: F('Collective numbers', () => [...new Set(sel('EKKO', { BSTYP: 'A' }).map((h) => h.SUBMI))].map((k) => ({ k, t: `${sel('EKKO', { SUBMI: k }).length} vendors` }))),
    banfn: F('Purchase requisitions', () => [...new Set(T('EBAN').map((p) => p.BANFN))].reverse().map((k) => { const p = one('EBAN', { BANFN: k }); return { k, t: p.TXZ01, x: p.BSMNG >= p.MENGE ? 'ordered' : 'open' }; })),
    mblnr: F('Material documents', () => T('MKPF').slice().reverse().map((h) => ({ k: h.MBLNR, t: h.BKTXT || (one('MSEG', { MBLNR: h.MBLNR }) || {}).BWART, x: fdate(h.BUDAT) }))),
    rbkp: F('Invoice documents', () => T('RBKP').slice().reverse().map((h) => ({ k: h.BELNR, t: ERP.vendText(h.LIFNR), x: h.ZLSPR ? 'blocked' : h.XBLNR }))),
    belnr: F('Accounting documents', () => T('BKPF').slice().reverse().map((h) => ({ k: h.BELNR, t: h.BKTXT || h.XBLNR || h.BLART, x: `${h.BLART} ${fdate(h.BUDAT)}` }))),
    so: F('Sales documents', () => T('VBAK').slice().reverse().map((h) => ({ k: h.VBELN, t: ERP.custText(h.KUNNR), x: ERP.sd.orderStatus(h.VBELN) }))), soopen: F('Orders to deliver', () => [...new Set(ERP.sd.dueForDelivery().map((p) => p.VBELN))].map((v) => { const h = one('VBAK', { VBELN: v }); return { k: v, t: ERP.custText(h.KUNNR), x: fdate(h.VDATU) }; })),
    dl: F('Deliveries', () => T('LIKP').slice().reverse().map((h) => ({ k: h.VBELN, t: ERP.custText(h.KUNNR), x: h.WBSTK === 'C' ? 'goods issued' : 'open' }))), bi: F('Billing documents', () => T('VBRK').slice().reverse().map((h) => ({ k: h.VBELN, t: ERP.custText(h.KUNRG), x: h.FKSTO ? 'cancelled' : fdate(h.FKDAT) }))),
    billdue: F('Documents to bill', () => ERP.sd.dueForBilling().map((d) => ({ k: d.vbeln, t: ERP.custText(d.kunnr), x: d.type }))),
    aufnr: F('Orders', () => T('AUFK').slice().reverse().map((a) => ({ k: a.AUFNR, t: a.KTEXT, x: a.STAT })), (v) => { const a = one('AUFK', { AUFNR: v }); return a ? `${a.KTEXT} (${a.STAT})` : ''; }), ppo: F('Production orders', () => sel('AUFK', { AUTYP: '10' }).reverse().map((a) => ({ k: a.AUFNR, t: a.KTEXT, x: ERP.pp.status(a.AUFNR) }))), pmo: F('Maintenance orders', () => sel('AUFK', { AUTYP: '30' }).reverse().map((a) => ({ k: a.AUFNR, t: a.KTEXT, x: a.STAT }))), io: F('Internal orders', () => sel('AUFK', { AUTYP: '1' }).reverse().map((a) => ({ k: a.AUFNR, t: a.KTEXT, x: a.STAT }))),
    plnum: F('Planned orders', () => T('PLAF').map((p) => ({ k: p.PLNUM, t: ERP.matText(p.MATNR), x: `${fqty(p.GSMNG)} ${p.MEINS}` }))), arbpl: std('Work centres', 'CRHD', 'ARBPL', 'KTEXT'),
    lot: F('Inspection lots', () => T('QALS').filter((q) => q.STAT !== 'LTCA').reverse().map((q) => ({ k: q.PRUEFLOS, t: ERP.matText(q.MATNR), x: q.VCODE ? 'decided' : 'open' }))), equnr: F('Equipment', () => T('EQUI').map((e) => ({ k: e.EQUNR, t: e.EQKTX, x: e.TPLNR }))), tplnr: std('Functional locations', 'IFLOT', 'TPLNR', 'PLTXT'),
    qmpm: F('Maintenance notifications', () => sel('QMEL', (q) => q.QMART[0] === 'M').reverse().map((q) => ({ k: q.QMNUM, t: q.QMTXT, x: q.STAT }))), qmq: F('Quality notifications', () => sel('QMEL', (q) => q.QMART[0] === 'Q').reverse().map((q) => ({ k: q.QMNUM, t: q.QMTXT, x: q.QMART }))), warpl: F('Maintenance plans', () => T('MPLA').map((m) => ({ k: m.WARPL, t: m.WPTXT, x: m.STAT === 'SCHED' ? 'scheduled' : 'new' }))),
    pspid: std('Projects', 'PROJ', 'PSPID', 'POST1'), posid: F('WBS elements', () => T('PRPS').map((w) => ({ k: w.POSID, t: w.POST1, x: w.STAT }))), anln1: F('Assets', () => T('ANLA').map((a) => ({ k: a.ANLN1, t: a.TXT50, x: a.DEAKT ? 'retired' : fnum(ERP.aa.vals(a.ANLN1).nbv, 0) }))), anlkl: std('Asset classes', 'ANKA', 'ANLKL', 'TXK20'),
    pernr: F('Employees', () => [...new Set(T('PA0000').map((p) => p.PERNR))].map((p) => ({ k: p, t: ERP.hr.name(p), x: ERP.hr.active(p) ? '' : 'left' })), (v) => (v ? ERP.hr.name(v) : '')), plans: F('Positions', () => sel('HRP1000', { OTYPE: 'S' }).map((p) => ({ k: p.OBJID, t: p.STEXT, x: p.HOLDER ? ERP.hr.name(p.HOLDER) : 'vacant' }))), vacant: F('Vacant positions', () => sel('HRP1000', (p) => p.OTYPE === 'S' && !p.HOLDER).map((p) => ({ k: p.OBJID, t: p.STEXT, x: (one('HRP1000', { OBJID: p.PARENT }) || {}).STEXT }))), orgeh: F('Organisational units', () => sel('HRP1000', { OTYPE: 'O' }).map((p) => ({ k: p.OBJID, t: p.STEXT, x: p.KOSTL }))),
    tanum: F('Transfer orders', () => T('LTAK').slice().reverse().map((t) => ({ k: t.TANUM, t: t.VBELN ? `Delivery ${t.VBELN}` : 'Putaway', x: t.KQUIT ? 'confirmed' : 'open' }))), tbnum: F('Open transfer requirements', () => sel('LTBK', { STATU: '' }).map((t) => ({ k: t.TBNUM, t: ERP.matText(t.MATNR), x: fqty(t.MENGA) }))), bin: F('Storage bins', () => T('LAGP').map((b) => { const q = one('LQUA', { LGTYP: b.LGTYP, LGPLA: b.LGPLA }); return { k: b.LGPLA, t: q ? `${q.MATNR}: ${fqty(q.GESME)}` : 'empty', x: b.LGTYP }; })),
    iblnr: F('Physical inventory documents', () => T('IKPF').slice().reverse().map((h) => ({ k: h.IBLNR, t: `${h.WERKS} ${h.LGORT}`, x: h.DSTAT ? 'posted' : h.ZSTAT ? 'counted' : 'to count' }))), cycle: std('Allocation cycles', 'T811C', 'CYCLE', 'TXT'), table: F('Tables', () => ERP.tables().map((t) => ({ k: t.n, t: t.d, x: String(t.c) }))), bname: std('Users', 'USR02', 'BNAME', 'NAME'),
  };

  /* ---------- one field ---------- */
  /**
   * UI.f(state, key, label, {f4, type:'num|date|area|chk', sel:[[value,text]], req, ro, x:'TABLE-FIELD', w:'2|f', on, d})
   */
  UI.f = function (s, k, label, o) {
    o = o || {};
    const v = s[k] === undefined || s[k] === null ? '' : s[k];
    const set = (val) => { s[k] = val; if (o.on) o.on(val, s); ERP.up(); };
    const id = `f_${o.id || ''}${k}`;
    const al = label ? undefined : o.al; // lines in a grid carry their name in the column header, so name the box itself
    if (o.type === 'chk') return html`<label class=${'fld chkf ' + (o.w ? 'w' + o.w : '')}><span class="chk"><input type="checkbox" aria-label=${al} checked=${!!v} disabled=${o.ro} onChange=${(e) => set(e.target.checked)} />${label}</span></label>`;
    const dom = o.f4 && UI.F4[o.f4];
    const text = o.t !== undefined ? o.t : dom && v ? dom.text(String(v)) : '';
    const inp = o.ro
      ? html`<input id=${id} aria-label=${al} value=${o.type === 'date' ? fdate(v) : o.type === 'num' && v !== '' ? fqty(v) : v} readonly tabindex="-1" />`
      : o.sel ? html`<select id=${id} aria-label=${al} value=${v} onChange=${(e) => set(e.target.value)}>${o.sel.map(([a, b]) => html`<option value=${a} selected=${String(a) === String(v)}>${b}</option>`)}</select>`
        : o.type === 'area' ? html`<textarea id=${id} aria-label=${al} value=${v} onInput=${(e) => set(e.target.value)}></textarea>`
          : html`<input id=${id} aria-label=${al} type=${o.type === 'date' ? 'date' : 'text'} inputmode=${o.type === 'num' ? 'decimal' : undefined} class=${o.type === 'num' ? 'num' : ''} value=${v} autocomplete="off" autocapitalize=${dom ? 'characters' : 'sentences'} spellcheck=${false} placeholder=${o.ph || ''} data-f4=${dom ? k : undefined}
              onInput=${(e) => { s[k] = o.type === 'num' ? e.target.value.replace(/,/g, '') : e.target.value; if (o.live && o.on) o.on(s[k], s); ERP.up(); }}
              onChange=${(e) => { let x = e.target.value.trim(); if (dom) x = x.toUpperCase(); if (o.type === 'num') x = x.replace(/,/g, ''); if (o.type === 'num' && x !== '' && isNaN(+x)) x = ''; set(x); }}
              onKeyDown=${(e) => { if (e.key === 'F4' && dom) { e.preventDefault(); help(); } }} />`;
    const help = () => ERP.dialog({ f4: o.f4, title: dom.t, filter: o.filter, pick: (x) => set(x) });
    return html`<label class=${'fld ' + (o.w ? 'w' + o.w : '')} for=${id}>
      <span>${label}${o.req ? html`<b title="Required">*</b>` : ''}${o.x && ERP.db.ui.tech ? html`<span class="tech">${o.x}</span>` : ''}</span>
      <span class=${'inp' + (o.ro ? ' ro' : '')}>${inp}${dom && !o.ro ? html`<button type="button" class="f4" aria-label=${'Value help for ' + (label || o.al)} onClick=${(e) => { e.preventDefault(); help(); }}>${UI.icon.list}</button>` : ''}</span>
      ${text ? html`<span class="ftx">${text}</span>` : ''}</label>`;
  };
  UI.fields = (...f) => html`<div class="fields">${f}</div>`;
  UI.ro = (label, v, x) => html`<div><dt>${label}${x && ERP.db.ui.tech ? html`<span class="tech">${x}</span>` : ''}</dt><dd>${v === '' || v === undefined || v === null ? '-' : v}</dd></div>`;
  UI.kv = (...f) => html`<dl class="kv">${f}</dl>`;
  UI.sect = (t, small, body) => html`<section><h2 class="sect">${t}${small ? html`<small>${small}</small>` : ''}</h2>${body}</section>`;
  UI.note = (t) => html`<div class="note">${t}</div>`;
  UI.pill = (t, c) => html`<span class=${'pill ' + (c || '')}>${t}</span>`;

  /* ---------- editable item lines ---------- */
  /** cols: {k, t, f4, num, date, sel, chk, ro, get, wide, w, on, x} */
  UI.grid = function (rows, cols, o) {
    o = o || {};
    cols = cols.filter((c) => !c.show || rows.some((r) => c.show(r)));
    const cell = (r, c, i) => {
      if (c.show && !c.show(r)) return '';
      if (c.get) return c.get(r, i);
      return UI.f(r, c.k, '', { id: `r${i}_`, al: `${c.t}, line ${i + 1}`, f4: c.f4, type: c.num ? 'num' : c.date ? 'date' : c.chk ? 'chk' : undefined, sel: c.sel, ro: c.ro && (c.ro === true || c.ro(r)), on: c.on, live: c.live, filter: c.filter && ((x) => c.filter(x, r)) });
    };
    return html`<div><div class="gridwrap"><table class="grid"><thead><tr>${cols.map((c) => html`<th class=${c.num || c.r ? 'num' : ''} style=${c.w ? `min-width:${c.w}px` : ''}>${c.t}${c.x && ERP.db.ui.tech ? html`<span class="tech">${c.x}</span>` : ''}</th>`)}${o.del ? html`<th><span class="sr">Remove</span></th>` : ''}</tr></thead>
      <tbody>${rows.map((r, i) => html`<tr key=${i}>${cols.map((c) => html`<td class=${(c.get ? 'ro ' : '') + (c.wide ? 'wide ' : '') + (c.num || c.r ? 'num' : '')} data-l=${c.t}>${cell(r, c, i)}</td>`)}${o.del ? html`<td class="del"><button type="button" class="icon" aria-label=${'Remove line ' + (i + 1)} onClick=${() => { rows.splice(i, 1); if (!rows.length && o.add) rows.push(o.add()); ERP.up(); }}>${UI.icon.del}</button></td>` : ''}</tr>`)}</tbody></table></div>
      ${o.add ? html`<button type="button" class="btn sm addrow" onClick=${() => { rows.push(o.add()); ERP.up(); }}>${o.addT || 'Add line'}</button>` : ''}</div>`;
  };

  /* ---------- list output with sort, filter and download ---------- */
  const lists = {};
  /** cols: {k, t, num, qty, date, doc, x, f:(row)=>node, v:(row)=>raw, w} */
  UI.table = function (rows, cols, o) {
    o = o || {};
    const id = o.id || cols.map((c) => c.k || c.t).join('|');
    const st = lists[id] || (lists[id] = { sort: null, dir: 1, q: '' });
    const raw = (r, c) => (c.v ? c.v(r) : r[c.k]);
    let out = rows;
    if (st.q) { const q = st.q.toLowerCase(); out = out.filter((r) => cols.some((c) => String(raw(r, c) === undefined ? '' : raw(r, c)).toLowerCase().includes(q))); }
    if (st.sort !== null && cols[st.sort]) { const c = cols[st.sort]; out = out.slice().sort((a, b) => { const x = raw(a, c); const y = raw(b, c); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * st.dir; }); }
    const show = (r, c) => {
      if (c.f) return c.f(r);
      const v = raw(r, c);
      if (c.doc) return UI.doc(c.doc, v, c.dx && r[c.dx]);
      if (c.date) return fdate(v);
      if (c.num) return v === null || v === undefined || v === '' ? '' : html`<span class=${v < 0 ? 'neg' : ''}>${fnum(v)}</span>`;
      if (c.qty) return v === null || v === undefined || v === '' ? '' : html`<span class=${v < 0 ? 'neg' : ''}>${fqty(v)}</span>`;
      return v;
    };
    const csv = () => {
      const q = (x) => { const s = String(x === undefined || x === null ? '' : x); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      ERP.download(`${(o.title || 'list').replace(/[^\w]+/g, '_')}.csv`, [cols.map((c) => q(c.t)).join(','), ...out.map((r) => cols.map((c) => q(raw(r, c))).join(','))].join('\n'), 'text/csv');
    };
    const sums = cols.some((c) => c.sum);
    const big = rows.length > 7;
    return html`<div>${o.title || big ? html`<div class="lh"><h2 class="sect">${o.title || ''}<small>${rows.length} ${rows.length === 1 ? 'line' : 'lines'}</small></h2>${big ? html`<input aria-label="Filter this list" placeholder="Filter" value=${st.q} onInput=${(e) => { st.q = e.target.value; ERP.up(); }} />` : ''}${o.nocsv ? '' : html`<button type="button" class="btn sm" onClick=${csv}>Download CSV</button>`}</div>` : ''}
      ${rows.length ? html`<div class="tblwrap"><table class="tbl"><thead><tr>${cols.map((c, i) => html`<th class=${c.num || c.qty || c.r ? 'num' : c.w ? 'txt' : ''} aria-sort=${st.sort === i ? (st.dir > 0 ? 'ascending' : 'descending') : undefined}><button type="button" onClick=${() => { if (st.sort === i) st.dir = -st.dir; else { st.sort = i; st.dir = 1; } ERP.up(); }}>${c.t}${st.sort === i ? (st.dir > 0 ? ' ▴' : ' ▾') : ''}${c.x && ERP.db.ui.tech ? html`<span class="tech">${c.x}</span>` : ''}</button></th>`)}</tr></thead>
        <tbody>${out.map((r) => html`<tr class=${o.cls ? o.cls(r) : ''}>${cols.map((c) => html`<td class=${c.num || c.qty || c.r ? 'num' : c.w ? 'txt' : ''}>${show(r, c)}</td>`)}</tr>`)}
        ${sums && out.length > 1 ? html`<tr class="sum">${cols.map((c, i) => html`<td class=${c.num || c.qty || c.r ? 'num' : ''}>${c.sum ? (c.qty ? fqty : fnum)(r2(out.reduce((a, r) => a + (+raw(r, c) || 0), 0))) : i === 0 ? 'Total' : ''}</td>`)}</tr>` : ''}</tbody></table></div>` : html`<p class="note">${o.empty || 'Nothing matches this selection.'}</p>`}</div>`;
  };

  /* ---------- T-accounts ---------- */
  UI.taccs = function (lines, fresh) {
    const m = new Map();
    lines.forEach((l) => { const o = m.get(l.HKONT) || { d: 0, c: 0 }; if (l.SHKZG === 'S') o.d = r2(o.d + l.DMBTR); else o.c = r2(o.c + l.DMBTR); m.set(l.HKONT, o); });
    return html`<div class="taccs">${[...m].map(([a, v]) => html`<div class=${'tacc ' + (fresh ? 'new' : '')}><h4>${a} ${ERP.glText(a)}</h4><div><span>${v.d ? html`<b>${fnum(v.d)}</b>` : ''}</span><span>${v.c ? html`<b>${fnum(v.c)}</b>` : ''}</span></div></div>`)}</div>`;
  };

  /* ---------- what a posting did ---------- */
  const HEAD = {
    EBAN: ['PR', 'BANFN', 'Purchase requisition'], EKKO: ['PO', 'EBELN', 'Purchase order'], MKPF: ['MD', 'MBLNR', 'Material document', 'MJAHR'], RBKP: ['IR', 'BELNR', 'Invoice document', 'GJAHR'], BKPF: ['FI', 'BELNR', 'Accounting document', 'GJAHR'], VBAK: ['SO', 'VBELN', 'Sales document'], LIKP: ['DL', 'VBELN', 'Delivery'], VBRK: ['BI', 'VBELN', 'Billing document'],
    AUFK: ['ORD', 'AUFNR', 'Order'], PLAF: ['PLO', 'PLNUM', 'Planned order'], QALS: ['LOT', 'PRUEFLOS', 'Inspection lot'], QMEL: ['NOT', 'QMNUM', 'Notification'], LTAK: ['TO', 'TANUM', 'Transfer order'], MARA: ['MAT', 'MATNR', 'Material'], ANLA: ['AS', 'ANLN1', 'Asset'], EQUI: ['EQ', 'EQUNR', 'Equipment'], PA0000: ['EMP', 'PERNR', 'Employee'], CSKS: ['CC', 'KOSTL', 'Cost centre'],
  };
  UI.trace = function (l) {
    if (!l) return '';
    const insd = l.trace.filter((t) => t.op === 'I');
    const docs = [];
    insd.forEach((t) => { const h = HEAD[t.t]; if (h && !docs.some((d) => d[0] === h[0] && d[1] === t.row[h[1]])) docs.push([h[0], t.row[h[1]], t.t === 'EKKO' && t.row.BSTYP === 'A' ? 'Request for quotation' : h[2], h[3] && t.row[h[3]]]); });
    const fi = insd.filter((t) => t.t === 'BSEG').map((t) => t.row);
    const co = insd.filter((t) => t.t === 'COEP').map((t) => t.row);
    const stock = {};
    l.trace.filter((t) => t.t === 'MARD' && t.op === 'U').forEach((t) => Object.keys(t.nw).forEach((f) => { const k = [t.row.MATNR, t.row.WERKS, t.row.LGORT, f].join('|'); if (!stock[k]) stock[k] = { m: t.row.MATNR, w: t.row.WERKS, l: t.row.LGORT, f, a: t.old[f] }; stock[k].b = t.nw[f]; }));
    const tabs = {};
    l.trace.forEach((t) => { const o = tabs[t.t] || (tabs[t.t] = { I: 0, U: 0, D: 0 }); o[t.op]++; });
    const FT = { LABST: 'unrestricted', INSME: 'in inspection', SPEME: 'blocked' };
    return html`<div>
      ${docs.length ? html`<h3>Documents created</h3><ul class="docs">${docs.slice(0, 12).map((d) => html`<li><span>${d[2]}</span>${UI.doc(d[0], d[1], d[3])}</li>`)}</ul>${docs.length > 12 ? html`<p class="dim">and ${docs.length - 12} more</p>` : ''}` : ''}
      ${fi.length ? html`<h3>In the books (debit left, credit right)</h3>${UI.taccs(fi, true)}` : ''}
      ${Object.keys(stock).length ? html`<h3>Stock</h3><ul class="docs">${Object.values(stock).slice(0, 10).map((s) => html`<li><span>${s.m} in ${s.w} ${s.l}, ${FT[s.f]}</span><b class="nowrap">${fqty(s.a)} to ${fqty(s.b)}</b></li>`)}</ul>` : ''}
      ${co.length ? html`<h3>Controlling</h3><ul class="docs">${co.slice(0, 8).map((c) => html`<li><span>${ERP.objText(c.OBJNR)}<br /><span class="dim">${ERP.glText(c.KSTAR)}</span></span><b class="nowrap">${fnum(c.WKGBTR)}</b></li>`)}</ul>${co.length > 8 ? html`<p class="dim">and ${co.length - 8} more lines</p>` : ''}` : ''}
      <h3>Tables written</h3><div class="chips">${Object.entries(tabs).map(([t, o]) => html`<button class="chip" title=${`Open ${t} in the data browser`} onClick=${() => ERP.open('SE16N', { tab: t, go: 1 })}>${t} ${[o.I && `+${o.I}`, o.U && `${o.U} changed`, o.D && `${o.D} removed`].filter(Boolean).join(', ')}</button>`)}</div>
    </div>`;
  };

  UI.status = (s) => { const w = String(s); const c = /Completed|delivered|Accepted|Cleared|Posted|CNF|DLV|confirmed/i.test(w) ? 'ok' : /block|Reject|overdue|cancel/i.test(w) ? 'bad' : /Open|Partly|To be|REL|CRTD|Being/i.test(w) ? 'warn' : ''; return UI.pill(w, c); };
  UI.tree = function (nodes, render) { return html`<ul class="tree">${nodes.map((n) => html`<li><div>${render(n)}</div>${n.kids && n.kids.length ? UI.tree(n.kids, render) : ''}</li>`)}</ul>`; };

  ERP.download = function (name, text, type) {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { ERP.msg('E', 'This browser refused the download.'); }
  };

  /* ---------- ready-made screen patterns ---------- */
  /**
   * Selection screen plus output, the pattern of every list and report.
   * d = {sel:[[key,label,opts]], defaults:{}, run:(s)=>data, out:(data,s,u)=>node, why, tables, next}
   */
  ERP.report = function (codes, title, mod, d) {
    ERP.def(codes, title, mod, {
      ...d,
      kind: 'report',
      init: (p) => { const s = { ...(typeof d.defaults === 'function' ? d.defaults() : d.defaults || {}), ...p }; delete s.go; return s; },
      auto: (p) => !!p.go || !d.sel || !d.sel.length || d.sel.some(([k, , o]) => o && o.req && p[k]),
      exec: (s, u) => {
        const miss = (d.sel || []).find(([k, , o]) => o && o.req && !s[k]);
        if (miss) return u.msg('E', `Enter ${miss[1].toLowerCase()}`, 'Fields with a red mark are required.');
        try { s._r = d.run(s); s._ran = true; ERP.emit('RUN', { tc: codes.split(' ')[0], s: { ...s } }); u.msg(); } catch (e) { if (e instanceof ERP.BizError) { s._ran = false; u.msg('E', e.message, e.fix, e.tcode); } else throw e; }
      },
      view: (s, u) => {
        if (s._ran) { try { s._r = d.run(s); } catch (e) { /* data changed under the list */ } }
        return s._ran ? d.out(s._r, s, u) : html`${d.intro ? html`<p class="lead">${d.intro}</p>` : ''}${UI.fields(...(d.sel || []).map(([k, l, o]) => UI.f(s, k, l, o)))}`;
      },
      main: (s, u) => (s._ran ? null : { t: 'Execute', go: () => u.exec() }),
      acts: (s, u) => [...(s._ran && d.sel && d.sel.length ? [{ t: 'Change selection', go: () => { s._ran = false; u.msg(); } }] : []), ...(s._ran && d.more ? d.more(s, u) : [])],
    });
  };
  /**
   * Display or change one document. d = {key, label, f4, load:(id,s)=>doc|null, view:(doc,s,u)=>node, main, acts}
   * Opens with the last document used, the way the real system does.
   */
  ERP.display = function (codes, title, mod, d) {
    const tc = codes.split(' ')[0];
    ERP.def(codes, title, mod, {
      ...d,
      kind: 'display',
      init: (p) => { const s = { ...p }; if (!s[d.key]) { const m = ERP.last && ERP.last[d.f4]; if (m) s[d.key] = m; } return s; },
      auto: (p) => !!p[d.key] || !!(ERP.last && ERP.last[d.f4]),
      exec: (s, u) => { const x = s[d.key] && d.load(s[d.key], s); if (!x) { s._ok = false; return u.msg('E', s[d.key] ? (d.miss ? d.miss(s[d.key]) : `${d.label} ${s[d.key]} does not exist`) : `Enter ${d.label.toLowerCase()}`, 'Use the value help to see what is there.'); } s._ok = true; if (d.prep) d.prep(x, s); (ERP.last = ERP.last || {})[d.f4] = s[d.key]; u.msg(); ERP.emit('RUN', { tc, id: s[d.key], s: { ...s } }); },
      view: (s, u) => { const x = s._ok && d.load(s[d.key], s); return html`${UI.fields(UI.f(s, d.key, d.label, { f4: d.f4, req: 1, x: d.x, on: () => { s._ok = false; if (s[d.key]) u.exec(); } }), ...(d.extra ? d.extra(s, u) : []))}${x ? d.view(x, s, u) : html`<p class="dim">${d.hint || 'Enter a number, or pick one with the value help.'}</p>`}`; },
      main: (s, u) => { const x = s._ok && d.load(s[d.key], s); if (!x) return { t: 'Continue', go: () => u.exec() }; return d.main ? d.main(x, s, u) : null; },
      acts: (s, u) => { const x = s._ok && d.load(s[d.key], s); return x && d.acts ? d.acts(x, s, u) : []; },
    });
  };
})(window);
