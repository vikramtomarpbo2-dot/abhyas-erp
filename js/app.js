/* Abhyas ERP - shell: routing, command field, floor plan, coach, dialogs */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  const { html, render } = g.htmPreact;
  const UI = ERP.ui;
  const { one, sel, T, fnum, fqty, fdate, addDays, addMonths, r2, pad } = ERP;
  const td = () => ERP.today();
  const app = { page: null, dlg: null, menu: false, q: '', sug: false, on: 0, peek: false };
  ERP.app = app;

  /* ---------- pages ---------- */
  const pages = {};
  let seq = 0;
  const allowed = (d) => d.mod === 'APP' || ERP.sy.allowed(d.tc, d.mod);
  function build(tc, p) {
    p = p || {};
    const d = ERP.find(tc);
    if (!d) return { tc: String(tc).toUpperCase(), d: ERP.tx.REFCARD, s: { c: String(tc).toUpperCase() } };
    if (!allowed(d)) {
      ERP.lastDenied = { user: ERP.db.user, tc: d.tc, mod: d.mod, roles: ERP.sy.roles().map((r) => r.AGR_NAME).join(', ') || 'none' };
      ERP.emit('DENIED', { tc: d.tc });
      return { tc: d.tc, d: ERP.tx.NOAUTH, s: { tc: d.tc, title: d.title } };
    }
    const pg = { tc: d.tc, asked: String(tc).toUpperCase(), d, s: null, msg: null, trace: null };
    pg.s = d.init ? d.init(p) : { ...p };
    pg.u = mkU(pg);
    if (d.auto && d.auto(p) && d.exec) d.exec(pg.s, pg.u);
    if (d.mod !== 'APP') { const r = ERP.db.recent; const i = r.indexOf(d.tc); if (i >= 0) r.splice(i, 1); r.unshift(d.tc); if (r.length > 8) r.pop(); }
    ERP.emit('OPEN', { tc: d.tc });
    return pg;
  }
  function mkU(pg) {
    const u = {
      open: ERP.open,
      msg: (type, t, fix, tcode) => { pg.msg = type ? { type, t, fix, tcode } : null; if (type === 'E') ERP.emit('ERR', { tc: pg.tc, msg: t }); ERP.up(); },
      exec: () => { if (pg.d.exec) pg.d.exec(pg.s, u); ERP.up(); },
      post: (label, fn, text, o) => {
        o = o || {};
        let r;
        try { r = ERP.run(label, fn, { tcode: pg.tc }); } catch (e) { console.error(e); u.msg('E', 'Something went wrong inside the simulator. Nothing was posted.', String((e && e.message) || e)); return false; }
        if (!r.ok) { u.msg('E', r.msg, r.fix, r.tcode); return false; }
        const m = typeof text === 'function' ? text(r.res) : text;
        pg.msg = typeof m === 'string' ? { type: 'S', t: m } : { ...m };
        const of = o.offer && o.offer(r.res);
        if (of) pg.msg.offer = of;
        pg.trace = r.luw && r.luw.trace.length ? r.luw : null;
        app.peek = false;
        if (ERP.saveFailed && !app.warned) { app.warned = true; ERP.dialog({ title: 'Your work is not being stored', body: 'This browser does not allow storage, or it is full. Everything keeps working until you close the page. To keep your work, use Save a copy in the menu.', yes: 'OK', go: () => {} }); }
        if (o.after) o.after(r.res);
        if (o.reset) { const n = pg.d.init({}); Object.keys(pg.s).forEach((k) => delete pg.s[k]); Object.assign(pg.s, n); }
        ERP.up();
        return true;
      },
    };
    return u;
  }
  ERP.open = function (tc, p) {
    app.sug = false; app.q = ''; app.menu = false; app.dlg = null; app.peek = false;
    const k = ++seq;
    const pg = build(tc, p);
    pages[k] = pg;
    if (p && p._after && pg.s) p._after(pg.s);
    const h = `#/${encodeURIComponent(pg.tc)}/${k}`;
    if (location.hash === h) route(); else location.hash = h;
    ERP.save();
  };
  function route() {
    const m = /^#\/([^/]+)(?:\/(\d+))?/.exec(location.hash);
    if (!m) { if (!app.home) app.home = build('HOME'); app.page = app.home; } else {
      const tc = decodeURIComponent(m[1]);
      if (m[2] && pages[m[2]] && pages[m[2]].tc === tc) app.page = pages[m[2]];
      else { const k = ++seq; pages[k] = build(tc); app.page = pages[k]; try { history.replaceState(null, '', `#/${encodeURIComponent(pages[k].tc)}/${k}`); } catch (e) { /* sandboxed */ } }
    }
    app.menu = false; app.dlg = null; app.sug = false;
    draw();
    g.scrollTo(0, 0);
    document.title = app.page.d.mod === 'APP' ? (app.page.d.tc === 'HOME' ? 'Abhyas ERP' : `${app.page.d.title} | Abhyas ERP`) : `${app.page.tc} ${app.page.d.title} | Abhyas ERP`;
  }
  let queued = false;
  ERP.up = () => { if (queued) return; queued = true; Promise.resolve().then(() => { queued = false; draw(); }); };
  ERP.dialog = (d) => { app.dlg = { ...d, q: '', back: document.activeElement }; ERP.up(); setTimeout(() => { const i = document.querySelector('.dlg input'); if (i && matchMedia('(hover: hover)').matches) i.focus(); }, 30); };
  const closeDlg = () => { const b = app.dlg && app.dlg.back; app.dlg = null; ERP.up(); if (b && b.focus) setTimeout(() => b.focus(), 0); };
  ERP.logon = (user) => { ERP.db.user = user; ERP.save(); ERP.emit('LOGON', { user }); app.home = null; app.menu = false; ERP.open('HOME'); setTimeout(() => { app.page.msg = { type: 'I', t: `Logged on as ${user}` }; ERP.up(); }, 0); };

  /* ---------- command field ---------- */
  function command(raw) {
    let c = String(raw || '').trim();
    if (!c) return;
    if (/^\/n?(end|ex)$/i.test(c) || /^\/n$/i.test(c)) return ERP.open('HOME');
    c = c.replace(/^\/[no]\s*/i, '');
    const d = ERP.find(c);
    if (d || ERP.ref.some((r) => r.c === c.toUpperCase())) return ERP.open(c);
    const s = suggest(c);
    if (s.length && !/^[A-Z]{1,4}[\d_/.-]/i.test(c)) return ERP.open(s[0].c);
    ERP.open(c);
  }
  function suggest(q) {
    q = q.trim().replace(/^\/[no]\s*/i, '').toLowerCase();
    if (!q) return ERP.db.recent.slice(0, 6).map((c) => ({ c, t: ERP.tx[c] ? ERP.tx[c].title : '', live: 1 }));
    const ws = q.split(/\s+/);
    const all = [...Object.values(ERP.tx).filter((t) => !t.hide).map((t) => ({ c: t.tc, t: t.title, live: 1 })), ...Object.entries(ERP.alias).map(([a, c]) => ({ c: a, t: ERP.tx[c].title, live: 1, al: 1 })), ...ERP.ref.map((r) => ({ c: r.c, t: r.t }))];
    const sc = (x) => { const c = x.c.toLowerCase(); const t = x.t.toLowerCase(); if (c === q) return 0; if (c.startsWith(q)) return x.live ? 1 : 3; if (!x.al && ws.every((w) => t.split(/[\s,:/]+/).some((y) => y.startsWith(w)))) return x.live ? 2 : 4; if (!x.al && ws.every((w) => t.includes(w))) return x.live ? 5 : 6; return 9; };
    return all.map((x) => ({ ...x, s: sc(x) })).filter((x) => x.s < 9).sort((a, b) => a.s - b.s || a.c.length - b.c.length || (a.c < b.c ? -1 : 1)).slice(0, 9);
  }
  function Bar() {
    const list = app.sug ? suggest(app.q) : [];
    const real = ERP.iso(new Date());
    return html`<header class="bar">
      <button class="brand" onClick=${() => ERP.open('HOME')} aria-label="Abhyas ERP, home">${UI.mark}<span>Abhyas <small lang="hi">अभ्यास</small></span></button>
      <div class="cmd"><form onSubmit=${(e) => { e.preventDefault(); const p = app.sug && app.on > 0 ? list[app.on - 1] : null; if (p) ERP.open(p.c); else command(app.q); document.activeElement.blur(); }} role="search">
        <input id="cmd" aria-label="T-code or search" placeholder="T-code or search" value=${app.q} autocomplete="off" autocapitalize="characters" spellcheck=${false} aria-expanded=${app.sug && list.length > 0}
          onFocus=${() => { app.sug = true; app.on = 0; ERP.up(); }} onBlur=${() => setTimeout(() => { app.sug = false; ERP.up(); }, 160)} onInput=${(e) => { app.q = e.target.value; app.sug = true; app.on = 0; ERP.up(); }}
          onKeyDown=${(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); app.on = Math.min(list.length, app.on + 1); ERP.up(); } if (e.key === 'ArrowUp') { e.preventDefault(); app.on = Math.max(0, app.on - 1); ERP.up(); } if (e.key === 'Escape') { app.sug = false; e.target.blur(); } }} />
        <button type="submit">Go</button></form>
        ${app.sug && list.length ? html`<div class="sugg">${!app.q.trim() ? html`<button disabled class="dim"><span>Used lately</span></button>` : ''}${list.map((x, i) => html`<button class=${i + 1 === app.on ? 'on' : ''} onMouseDown=${(e) => { e.preventDefault(); }} onClick=${() => { ERP.open(x.c); document.activeElement.blur(); }}><b class=${'plate' + (x.live ? '' : ' ref')}>${x.c}</b><span>${x.t}</span></button>`)}</div>` : ''}</div>
      <div class="barend"><button class="barbtn wide" onClick=${() => { app.menu = true; ERP.up(); }} title="Business date">${fdate(td())}${ERP.db.today && ERP.db.today > real ? ' (moved)' : ''}</button><button class="barbtn wide" onClick=${() => ERP.open('MISSIONS')}>Missions</button><button class="barbtn" aria-label="Menu" onClick=${() => { app.menu = !app.menu; ERP.up(); }}>${UI.icon.menu && html`<span style="width:22px;display:block;line-height:0">${UI.icon.menu}</span>`}</button></div>
    </header>`;
  }

  /* ---------- coach ---------- */
  const call = (x, c) => (typeof x === 'function' ? x(c) : x);
  function Coach() {
    const a = ERP.mission();
    if (!a) return '';
    const n = a.m.steps.length;
    if (!a.st) return html`<div class="coach"><h2>${a.m.t}</h2><div class="steps">${a.m.steps.map(() => html`<i class="d"></i>`)}</div><p class="do">Mission complete. All ${n} steps are done.</p><div class="row"><button class="btn sm go" onClick=${() => { const i = ERP.missions.findIndex((m) => m.id === a.m.id); const nx = ERP.missions.slice(i + 1).concat(ERP.missions).find((m) => !(ERP.db.learn.m[m.id] || {}).done); if (nx) { ERP.startMission(nx.id); ERP.up(); } else { ERP.stopMission(); ERP.open('MISSIONS'); } }}>Next mission</button><button class="btn sm" onClick=${() => { ERP.stopMission(); ERP.up(); }}>Close</button></div></div>`;
    const st = a.st;
    const here = app.page && app.page.tc === ERP.find(st.tc).tc;
    const skip = st.skip && st.skip(a.p.c);
    const go = (fill) => { let p = {}; if (fill && st.fill) { try { p = st.fill(a.p.c) || {}; } catch (e) { p = {}; } if (st.after) p._after = st.after; } ERP.open(st.tc, p); };
    return html`<div class="coach"><h2>${a.m.t}</h2><div class="steps" role="img" aria-label=${`Step ${a.p.i + 1} of ${n}`}>${a.m.steps.map((_, i) => html`<i class=${i < a.p.i ? 'd' : i === a.p.i ? 'n' : ''}></i>`)}</div>
      <p class="do"><b>Step ${a.p.i + 1} of ${n}, ${st.tc}.</b> ${skip ? st.skipT : call(st.do, a.p.c)}</p>
      <details class="why"><summary>Why this step</summary>${st.why}</details>
      <div class="row">${skip ? html`<button class="btn sm go" onClick=${() => { ERP.skipStep(); ERP.up(); }}>Next step</button>` : html`${here ? '' : html`<button class="btn sm go" onClick=${() => go(false)}>Open ${st.tc}</button>`}<button class="btn sm" onClick=${() => go(true)}>Fill it in for me</button>`}<button class="btn sm txt" onClick=${() => { ERP.stopMission(); ERP.up(); }}>Stop</button></div></div>`;
  }

  /* ---------- side panel ---------- */
  const About = ({ d }) => (d.mod === 'APP' ? '' : html`<div class="panel"><h2>About ${d.tc}</h2><p>${d.why}</p>${d.tables && d.tables.length ? html`<h3>Tables it touches</h3><div class="chips">${d.tables.map((t) => html`<button class="chip" title=${(ERP.tabInfo(t) || {}).d} onClick=${() => ERP.open('SE16N', { tab: t, go: 1 })}>${t}</button>`)}</div>` : ''}${d.next && d.next.length ? html`<h3>Often used next</h3><ul class="docs">${d.next.filter((c) => ERP.find(c)).map((c) => html`<li><span>${ERP.find(c).title}</span>${UI.plate(c)}</li>`)}</ul>` : ''}</div>`);
  function Side() {
    const pg = app.page;
    return html`<div class="rin">${ERP.mission() ? html`<div class="panel">${html`<${Coach} />`}</div>` : ''}${pg.trace ? html`<div class="panel"><h2>What the system did</h2>${UI.trace(pg.trace)}</div>` : ''}<${About} d=${pg.d} /></div>`;
  }

  /* ---------- transaction frame ---------- */
  function Msg({ m }) {
    return html`<div class=${'msg ' + m.type} role=${m.type === 'E' ? 'alert' : 'status'}>${m.type === 'S' ? UI.icon.ok : m.type === 'I' ? UI.icon.info : UI.icon.bad}<div><p><b>${m.t}</b></p>${m.fix ? html`<p>${m.fix}</p>` : ''}</div>${!m.offer && m.tcode && ERP.find(m.tcode) && m.tcode !== app.page.tc ? html`<button class="btn sm" onClick=${() => ERP.open(m.tcode)}>${m.tcode}</button>` : ''}${m.offer ? html`<button class="btn sm go" onClick=${m.offer.go}>${m.offer.t}</button>` : ''}</div>`;
  }
  const run = (b) => { b.go(); ERP.up(); };
  function Tx() {
    const { d, s, u, msg, tc, asked, trace } = app.page;
    const main = d.main && d.main(s, u);
    const acts = (d.acts && d.acts(s, u)) || [];
    return html`<div class="stage t"><main class="left">
      <div class="coachtop"><${Coach} /></div>
      <article class="card"><header class="cardhead"><span class="plate big">${asked && ERP.alias[asked] ? asked : tc}</span><h1>${d.title}</h1></header>
        <div class="cardbody">${d.view(s, u)}</div>
        <div class=${'acts' + (trace ? ' peeky' : '')}>${msg ? html`<div style="flex:1 1 100%"><${Msg} m=${msg} /></div>` : ''}<button class="btn" onClick=${() => { if (seq > 1) history.back(); else ERP.open('HOME'); }}>Back</button>${acts.map((b) => html`<button class=${'btn' + (b.stop ? ' stop' : '')} onClick=${() => run(b)}>${b.t}</button>`)}${main ? html`<button class=${'btn ' + (main.stop ? 'stop' : 'go')} onClick=${() => run(main)}>${main.t}</button>` : ''}</div></article>
      <div class="coachtop" style="margin-top:24px"><${About} d=${d} /></div>
    </main><aside class="right" aria-label="What the system does"><${Side} /></aside></div>
    ${trace ? html`<div class="peek">${app.peek ? html`<div class="psheet panel"><h2>What the system did</h2>${UI.trace(trace)}</div>` : ''}<button onClick=${() => { app.peek = !app.peek; ERP.up(); }} aria-expanded=${app.peek}><span>${app.peek ? 'Close' : 'See what the system did'}</span>${app.peek ? '' : html`<b>${trace.trace.length} table entries</b>`}</button></div>` : ''}`;
  }

  /* ---------- menu and dialogs ---------- */
  const moveDate = (d) => { ERP.db.today = d; ERP.save(); app.home = null; ERP.up(); };
  function Menu() {
    const real = ERP.iso(new Date());
    const th = ERP.db.ui.theme || '';
    return html`<div class="veil" style="background:rgba(14,22,18,.35)" onClick=${() => { app.menu = false; ERP.up(); }}></div><nav class="menu" aria-label="Menu"><div class="row" style="justify-content:space-between"><b style="font-size:20px">Menu</b><button class="icon" aria-label="Close menu" onClick=${() => { app.menu = false; ERP.up(); }}>${UI.icon.close}</button></div>
      <ul>${[['HOME', 'Floor plan'], ['MISSIONS', 'Missions'], ['TCODES', 'All T-codes'], ['GUIDES', 'Module guides'], ['QUIZ', 'Interview quiz'], ['ABOUT', 'About and help']].map(([c, t]) => html`<li><button onClick=${() => ERP.open(c)}>${t}</button></li>`)}</ul>
      <h2>Business date: ${fdate(td())}</h2><p class="dim">Move the calendar ahead to practise due dates, dunning and month-end.</p><div class="row" style="margin-top:8px"><button class="btn sm" onClick=${() => moveDate(addDays(td(), 1))}>Next day</button><button class="btn sm" onClick=${() => moveDate(addDays(td(), 7))}>Next week</button><button class="btn sm" onClick=${() => moveDate(addMonths(td().slice(0, 8) + '01', 1))}>Next month</button>${ERP.db.today > real ? html`<button class="btn sm" onClick=${() => moveDate('')}>Back to today</button>` : ''}</div>
      <h2>Display</h2><label class="chk"><input type="checkbox" checked=${!!ERP.db.ui.tech} onChange=${(e) => { ERP.db.ui.tech = e.target.checked; ERP.save(); ERP.up(); }} />Show technical field names, such as EKKO-LIFNR</label><div class="row">${[['', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([k, t]) => html`<button class=${'btn sm' + (th === k ? ' go' : '')} onClick=${() => { ERP.db.ui.theme = k; theme(); ERP.save(); ERP.up(); }}>${t}</button>`)}</div>
      <h2>User: ${ERP.db.user}</h2>${ERP.db.user !== 'LEARNER' ? html`<button class="btn sm" onClick=${() => ERP.logon('LEARNER')}>Log on as LEARNER again</button>` : html`<p class="dim">Change users in ${UI.plate('SU01')}</p>`}
      <h2>Your practice data</h2><p class="dim">Everything is stored in this browser only.${ERP.saveFailed ? ' This browser does not allow storage, so your work is lost when you close the page. Save a copy.' : ''}</p><div class="row" style="margin-top:8px"><button class="btn sm" onClick=${() => ERP.download(`abhyas-erp-${td()}.json`, JSON.stringify(ERP.db))}>Save a copy</button><label class="btn sm">Load a copy<input type="file" accept="application/json,.json" class="sr" onChange=${(e) => load(e.target.files[0])} /></label><button class="btn sm stop" onClick=${() => ERP.dialog({ title: 'Start the company again?', body: 'All documents you posted are removed and the company starts fresh. Your mission and quiz progress stays.', yes: 'Start again', go: () => { ERP.reset(true); app.home = null; Object.keys(pages).forEach((k) => delete pages[k]); ERP.open('HOME'); } })}>Start again</button></div>
    </nav>`;
  }
  function load(file) { if (!file) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (!d || !d.T || d.v !== 1 || !d.T.BKPF) throw 0; ERP.db = d; ERP.save(); app.home = null; Object.keys(pages).forEach((k) => delete pages[k]); theme(); ERP.open('HOME'); } catch (e) { ERP.dialog({ title: 'This file cannot be loaded', body: 'It is not a copy saved by this practice system.', yes: 'OK', go: () => {} }); } }; r.readAsText(file); }
  function Dialog() {
    const d = app.dlg;
    if (d.f4) {
      const src = UI.F4[d.f4];
      const q = d.q.toLowerCase();
      const rows = src.rows().filter((r) => (!d.filter || d.filter(r)) && (!q || [r.k, r.t, r.x].some((x) => String(x || '').toLowerCase().includes(q))));
      return html`<div class="veil" onClick=${(e) => { if (e.target === e.currentTarget) closeDlg(); }}><div class="dlg" role="dialog" aria-modal="true" aria-label=${d.title}><header><h2>${d.title}</h2><button class="icon" aria-label="Close" onClick=${closeDlg}>${UI.icon.close}</button></header><div class="srch"><div class="inp"><input aria-label="Search the list" placeholder="Search" value=${d.q} onInput=${(e) => { d.q = e.target.value; ERP.up(); }} onKeyDown=${(e) => { if (e.key === 'Enter' && rows[0]) { e.preventDefault(); d.pick(rows[0].k); closeDlg(); } }} /></div></div><div class="body f4list">${rows.slice(0, 200).map((r) => html`<button onClick=${() => { d.pick(r.k); closeDlg(); }}><b>${r.k}</b><span>${r.t}</span><span class="dim">${r.x}</span></button>`)}${rows.length ? '' : html`<p class="dim">Nothing found.</p>`}</div></div></div>`;
    }
    return html`<div class="veil" onClick=${(e) => { if (e.target === e.currentTarget) closeDlg(); }}><div class="dlg" role="alertdialog" aria-modal="true" aria-label=${d.title}><header><h2>${d.title}</h2></header><div class="body"><p>${d.body}</p><div class="row" style="margin-top:18px;justify-content:flex-end">${d.yes !== 'OK' ? html`<button class="btn" onClick=${closeDlg}>Cancel</button>` : ''}<button class=${'btn ' + (d.yes === 'OK' ? 'go' : 'stop')} onClick=${() => { app.dlg = null; d.go(); ERP.up(); }}>${d.yes}</button></div></div></div></div>`;
  }

  /* ================= pages of the learning side ================= */
  const appPage = (tc, title, d) => ERP.def(tc, title, 'APP', d);
  const cnt = (n, a, b) => (n === 1 ? a : b);
  function rooms() {
    const { mm, sd, pp, pm, hr, aa } = ERP;
    const w = (n, t, tc, p) => ({ n, t, tc, p });
    const td7 = addDays(td(), 7);
    const ap = ERP.openItems('K');
    const ar = ERP.openItems('D');
    const rel = sel('EKKO', { FRGKE: 'B' }).length;
    const pr = mm.openPRs().length;
    const inb = new Set(mm.openPOs().filter((x) => x.h.FRGKE !== 'B').map((x) => x.p.EBELN)).size;
    const inv = new Set(sel('EKPO', (p) => !p.LOEKZ).filter((p) => { const s = mm.poItem(p.EBELN, p.EBELP); return s.gr > s.ir; }).map((p) => p.EBELN)).size;
    const blk = sel('RBKP', (r) => r.ZLSPR && !r.STBLG).length;
    const due = new Set(sd.dueForDelivery(td()).map((p) => p.VBELN)).size;
    const ship = sd.toShip().length;
    const bill = sd.dueForBilling().length;
    const cr = sel('VBAK', { CMGST: 'B' }).length;
    const pl = T('PLAF').length;
    const po = sel('AUFK', (a) => a.AUTYP === '10' && ['CRTD', 'REL'].includes(a.STAT)).length;
    const lots = sel('QALS', (q) => q.STAT !== 'LTCA' && !q.VCODE).length;
    const nt = sel('QMEL', (q) => q.QMART[0] === 'M' && q.STAT !== 'NOCO').length;
    const mo = sel('AUFK', (a) => a.AUTYP === '30' && ['CRTD', 'REL'].includes(a.STAT)).length;
    const tr = sel('LTBK', { STATU: '' }).length;
    const to = sel('LTAK', { KQUIT: '' }).length;
    const late = ar.filter((x) => x.due < td() && x.amt > 0).length;
    const pay = ap.filter((x) => x.due < td7 && !x.b.ZLSPR && x.amt > 0).length;
    const lm = ERP.period(addDays(td().slice(0, 8) + '01', -1));
    const dep = sel('ANLA', (a) => a.AKTIV && !a.DEAKT && a.AKTIV <= addDays(td().slice(0, 8) + '01', -1)).some((a) => ERP.aa.planned(a.ANLN1, addDays(td().slice(0, 8) + '01', -1)) - aa.vals(a.ANLN1).dep > 1);
    const st = sel('AUFK', (a) => a.STAT === 'TECO' && Math.abs(pp.balance('OR' + a.AUFNR)) > 0.009).length;
    const vac = sel('HRP1000', (p) => p.OTYPE === 'S' && !p.HOLDER).length;
    const pd = !sel('HRPY_RGDIR', { FPPER: td().slice(0, 7).replace('-', '') }).some((r) => r.POSTED);
    const nrp = sel('PROJ', { STAT: 'CRTD' }).length;
    return [
      { m: 'MM', c: 'g4', n: 'Purchasing', l: [w(rel, cnt(rel, 'order needs release', 'orders need release'), 'ME28', { go: 1 }), w(pr, cnt(pr, 'requisition to order', 'requisitions to order'), 'ME5A', { go: 1, open: true }), w(inv, cnt(inv, 'order to invoice', 'orders to invoice'), 'ME2M', { go: 1, scope: 'RECHNUNG' })], q: 'No open requests' },
      { m: 'MM', c: 'g4', n: 'Stores', l: [w(inb, cnt(inb, 'order on its way', 'orders on their way'), 'ME2M', { go: 1, scope: 'WE101' })], q: 'Nothing on its way', x: ['Stock list', 'MB52', { go: 1, zero: true }] },
      { m: 'QM', c: 'g4', n: 'Quality', l: [w(lots, cnt(lots, 'lot to inspect', 'lots to inspect'), 'QA32', { go: 1, open: true })], q: 'Nothing to inspect' },
      { m: 'PP', c: 'g5', n: 'Production', l: [w(pl, cnt(pl, 'planned order to convert', 'planned orders to convert'), 'CO41', { go: 1 }), w(po, cnt(po, 'order on the floor', 'orders on the floor'), 'COOIS', { go: 1, open: true })], q: 'No open orders', x: ['Run planning', 'MD01N'] },
      { m: 'PM', c: 'g3', n: 'Maintenance', l: [w(nt, cnt(nt, 'problem reported', 'problems reported'), 'IW28', { go: 1, open: true }), w(mo, cnt(mo, 'order open', 'orders open'), 'IW38', { go: 1, open: true })], q: 'All machines run' },
      { m: 'WM', c: 'g4', n: 'Warehouse', l: [w(tr, cnt(tr, 'receipt to put away', 'receipts to put away'), 'LB10', { go: 1 }), w(to, cnt(to, 'transfer order open', 'transfer orders open'), 'LT22', { go: 1 })], q: 'All stock is in its bin', x: ['Bin status', 'LX03', { go: 1 }] },
      { m: 'SD', c: 'g4', n: 'Sales and dispatch', l: [w(cr, cnt(cr, 'order in credit block', 'orders in credit block'), 'VKM1', { go: 1 }), w(due, cnt(due, 'order due for delivery', 'orders due for delivery'), 'VL10A', { go: 1 }), w(ship, cnt(ship, 'delivery to ship', 'deliveries to ship'), 'VL06O', { go: 1 }), w(bill, cnt(bill, 'delivery to bill', 'deliveries to bill'), 'VF04', { go: 1 })], q: 'All orders are served', x: ['New order', 'VA01'] },
      { m: 'FI', c: 'g4', n: 'Finance', l: [w(blk, cnt(blk, 'invoice blocked', 'invoices blocked'), 'MRBR', { go: 1 }), w(pay, cnt(pay, 'invoice to pay this week', 'invoices to pay this week'), 'F110'), w(late, cnt(late, 'customer invoice overdue', 'customer invoices overdue'), 'S_ALR_87012178', { go: 1 })], q: 'Nothing due', x: ['Statements', 'F.01', { go: 1 }] },
      { m: 'CO', c: 'g4', n: 'Costing', l: [w(st, cnt(st, 'order to settle', 'orders to settle'), 'KO88')], q: 'All orders are settled', x: ['Plan and actual', 'S_ALR_87013611', { go: 1 }] },
      { m: 'AA', c: 'g3', n: 'Assets', l: dep ? [w(1, `depreciation run missing, period ${lm.monat}`, 'AFAB', lm)] : [], q: 'Depreciation is up to date' },
      { m: 'HR', c: 'g3', n: 'People', l: [w(vac, cnt(vac, 'vacant position', 'vacant positions'), 'PPOME', { go: 1 }), ...(pd ? [w(1, 'payroll to run', 'PA03')] : [])], q: 'Everyone is paid' },
      { m: 'PS', c: 'g3', n: 'Projects', l: [w(nrp, cnt(nrp, 'project to release', 'projects to release'), 'CJ20N', nrp ? { pspid: sel('PROJ', { STAT: 'CRTD' })[0].PSPID } : {})], q: 'All projects are released' },
      { m: 'SYS', c: 'g3', n: 'IT room', l: [], q: 'Tables, settings, ABAP', x: ['Data browser', 'SE16N'] },
    ];
  }
  appPage('HOME', 'Floor plan', {
    hide: 1, bare: 1, view: () => {
      const a = ERP.mission();
      const done = ERP.missions.filter((m) => (ERP.db.learn.m[m.id] || {}).done).length;
      const cash = r2(ERP.glBalance('150000') + ERP.glBalance('150100') + ERP.glBalance('150900'));
      const stock = r2(T('MBEW').reduce((x, v) => x + v.SALK3, 0));
      const ar = r2(ERP.openItems('D').reduce((x, i) => x + i.amt, 0));
      const ap = r2(ERP.openItems('K').reduce((x, i) => x + i.amt, 0));
      return html`<main class="home">
        ${a && a.st ? html`<div class="start"><div><h2>${a.m.t}</h2><p>Step ${a.p.i + 1} of ${a.m.steps.length}: ${call(a.st.do, a.p.c)}</p></div><button class="btn" onClick=${() => ERP.open(a.st.tc)}>Continue in ${a.st.tc}</button></div>` : !done ? html`<div class="start"><div><h2>New here? Start with one purchase.</h2><p>Eight guided steps, from the request for castings to the payment. The coach checks each posting.</p></div><button class="btn" onClick=${() => { ERP.startMission('p2p'); ERP.open('ME51N'); }}>Start the first mission</button></div>` : ''}
        <section class="hall"><div class="hallhead"><div><h1>Jalvega Pumps Ltd</h1><p>A pump factory in Nashik that you run. Every room is a module of the ERP system. Tap a job that is waiting, or a room to see what happens there.</p></div>
          <dl class="gauge">${[['Cash', cash], ['Stock value', stock], ['Customers owe', ar], ['We owe', ap]].map(([t, v]) => html`<div><dt>${t}</dt><dd>${fnum(v, 0)}</dd></div>`)}</dl></div>
          <div class="plan">${rooms().map((r) => { const l = r.l.filter((x) => x.n); return html`<div class=${`room ${r.c}${r.m === 'SYS' ? ' w' : ''}`}><h2><button onClick=${() => ERP.open('MOD', { m: r.m })}>${r.n}</button></h2><span class="mod">${r.m}</span><ul>${l.map((x) => html`<li><button onClick=${() => ERP.open(x.tc, x.p)}><b>${x.n}</b><span>${x.t}</span></button></li>`)}${l.length ? '' : html`<li class="quiet">${r.q}</li>`}${r.x && l.length < 3 ? html`<li><button onClick=${() => ERP.open(r.x[1], r.x[2])}><span style="text-decoration:underline;text-underline-offset:4px">${r.x[0]}</span></button></li>` : ''}</ul></div>`; })}</div></section>
        <div class="under"><section><h2 class="h2">Missions</h2><${MissionList} list=${ERP.missions.slice(0, 6)} /><button class="btn" style="margin-top:16px" onClick=${() => ERP.open('MISSIONS')}>All ${ERP.missions.length} missions</button></section>
          <div class="two"><section><h2 class="h2">Prepare for an interview</h2><p>${ERP.quiz.length} questions on all modules, each with a short explanation.</p><button class="btn" style="margin-top:12px" onClick=${() => ERP.open('QUIZ')}>Start the quiz</button></section><section><h2 class="h2">Look up a T-code</h2><p>${Object.values(ERP.tx).filter((t) => t.mod !== 'APP').length} to try here and ${ERP.ref.length} more explained.</p><button class="btn" style="margin-top:12px" onClick=${() => ERP.open('TCODES')}>Open the list</button></section></div>
          <p class="dim">Practice company and people are invented. This is an independent learning tool and is not connected with SAP SE.</p></div>
      </main>`;
    },
  });
  function MissionList({ list }) {
    return html`<ul class="mis">${list.map((m) => { const p = ERP.db.learn.m[m.id]; const run1 = p && p.i > 0 && p.i < m.steps.length; return html`<li><button onClick=${() => { ERP.startMission(m.id); const a = ERP.mission(); ERP.open(a.st.tc); }}><h3>${m.t}</h3>${p && p.done && !run1 ? UI.pill('Done', 'ok') : run1 ? UI.pill(`Step ${p.i + 1} of ${m.steps.length}`, 'warn') : html`<span class="dim">${m.steps.length} steps</span>`}<p>${m.sum}</p></button></li>`; })}</ul>`;
  }
  const Page = ({ t, children }) => html`<div class="stage"><main class="left" style="max-width:1080px;margin:0 auto;width:100%"><article class="card"><header class="cardhead"><h1>${t}</h1></header><div class="cardbody">${children}</div></article></main></div>`;
  appPage('MISSIONS LEARN', 'Missions', { hide: 1, bare: 1, view: () => { const done = ERP.missions.filter((m) => (ERP.db.learn.m[m.id] || {}).done).length; return html`<${Page} t="Missions"><p class="lead">Each mission is a real business process. The coach tells you what to do and why, and notices when the posting is done. You can always let it fill in the form, but typing it yourself is how the T-codes stick.</p><p><b>${done} of ${ERP.missions.length} done</b></p>${[[1, 'Start here'], [2, 'One process at a time'], [3, 'Several modules together']].map(([l, t]) => html`<section><h2 class="h2">${t}</h2><${MissionList} list=${ERP.missions.filter((m) => m.lv === l)} /></section>`)}</${Page}>`; } });
  appPage('GUIDES', 'Module guides', { hide: 1, bare: 1, view: () => html`<${Page} t="Module guides"><ul class="mis">${Object.entries(ERP.MODS).map(([k, m]) => html`<li><button onClick=${() => ERP.open('MOD', { m: k })}><h3>${m.n}</h3><span class="plate">${k}</span><p>${m.d}</p></button></li>`)}</ul></${Page}>` });
  appPage('MOD', 'Module guide', {
    hide: 1, bare: 1, init: (p) => ({ m: 'MM', ...p }), view: (s) => { const m = ERP.MODS[s.m]; const tx = Object.values(ERP.tx).filter((t) => t.mod === s.m); const ms = ERP.missions.filter((x) => x.mods.includes(s.m)); return html`<${Page} t=${m.n}>
      <p class="lead">${m.d}</p>
      <section><h2 class="sect">The process</h2><ol class="flowline">${m.flow.map(([t, cs]) => html`<li><span>${t}</span><div class="row" style="gap:5px">${cs.map((c) => UI.plate(c))}</div></li>`)}</ol></section>
      <div class="two"><section><h2 class="sect">Organisation</h2><ul class="bul">${m.org.map((x) => html`<li>${x}</li>`)}</ul></section><section><h2 class="sect">Master data</h2><ul class="bul">${m.master.map((x) => html`<li>${x}</li>`)}</ul></section></div>
      <section><h2 class="sect">Words to know</h2><dl class="two">${m.terms.map(([a, b]) => html`<div><dt><b>${a}</b></dt><dd class="dim">${b}</dd></div>`)}</dl></section>
      <section><h2 class="sect">How it connects</h2><ul class="bul">${m.links.map((x) => html`<li>${x}</li>`)}</ul></section>
      ${ms.length ? html`<section><h2 class="sect">Missions</h2><${MissionList} list=${ms} /></section>` : ''}
      <section><h2 class="sect">Transactions to practise<small>${tx.length}</small></h2><ul class="codes">${tx.map((t) => html`<li>${UI.plate(t.tc)}<span>${t.title}</span></li>`)}</ul></section>
      <button class="btn go" onClick=${() => ERP.open('QUIZ', { m: s.m, on: 1 })}>Test yourself on ${s.m}</button></${Page}>`; },
  });
  appPage('TCODES', 'All T-codes', { hide: 1, bare: 1, init: () => ({ q: '', m: '' }), view: (s) => { const q = s.q.toLowerCase(); const hit = (c, t) => !q || c.toLowerCase().includes(q) || t.toLowerCase().includes(q); const live = Object.values(ERP.tx).filter((t) => t.mod !== 'APP' && (!s.m || t.mod === s.m) && (hit(t.tc, t.title) || Object.entries(ERP.alias).some(([a, c]) => c === t.tc && q && a.toLowerCase().includes(q)))).sort((a, b) => (a.tc < b.tc ? -1 : 1)); const ref = ERP.ref.filter((r) => (!s.m || r.m === s.m) && hit(r.c, r.t)).sort((a, b) => (a.c < b.c ? -1 : 1)); return html`<${Page} t="All T-codes"><p class="lead">Dark plates open a working screen. Outlined codes exist in the real system and are only explained here.</p>${UI.fields(UI.f(s, 'q', 'Search', { live: 1, w: 2 }), UI.f(s, 'm', 'Module', { sel: [['', 'All modules'], ...Object.entries(ERP.MODS).map(([k, m]) => [k, `${k} ${m.n}`])] }))}<section><h2 class="sect">To practise here<small>${live.length}</small></h2><ul class="codes">${live.map((t) => html`<li>${UI.plate(t.tc)}<span>${t.title} <span class="dim">${t.mod}${Object.entries(ERP.alias).filter(([, c]) => c === t.tc).length ? `, also ${Object.entries(ERP.alias).filter(([, c]) => c === t.tc).map(([a]) => a).join(', ')}` : ''}</span></span></li>`)}</ul></section><section><h2 class="sect">Explained only<small>${ref.length}</small></h2><ul class="codes">${ref.map((r) => html`<li><span class="plate ref">${r.c}</span><span>${r.t} <span class="dim">${r.m}</span></span></li>`)}</ul></section></${Page}>`; } });
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const deal = (s) => { const pool = ERP.quiz.map((q, i) => ({ q, i })).filter((x) => !s.m || x.q[0] === s.m); const L = ERP.db.learn.q; shuffle(pool).sort((a, b) => (L[a.i] === 1 ? 1 : 0) - (L[b.i] === 1 ? 1 : 0)); s.set = pool.slice(0, 10).map((x) => ({ ...x, o: shuffle([[x.q[2], 1], [x.q[3], 0], [x.q[4], 0], [x.q[5], 0]]) })); s.n = 0; s.pick = null; s.right = 0; s.wrong = []; s.on = 1; };
  appPage('QUIZ', 'Interview quiz', { hide: 1, bare: 1, init: (p) => { const s = { m: '', on: 0, ...p }; if (s.on) deal(s); return s; }, view: (s) => {
    const L = ERP.db.learn.q;
    if (!s.on) return html`<${Page} t="Interview quiz"><p class="lead">Ten questions per round. Questions you got wrong come back first.</p><ul class="mis">${[['', 'All modules'], ...Object.entries(ERP.MODS).map(([k, m]) => [k, m.n])].map(([k, t]) => { const all = ERP.quiz.map((q, i) => [q, i]).filter(([q]) => !k || q[0] === k); return html`<li><button onClick=${() => { s.m = k; deal(s); ERP.up(); }}><h3>${t}</h3><span class="dim">${all.filter(([, i]) => L[i] === 1).length} of ${all.length} known</span></button></li>`; })}</ul></${Page}>`;
    const c = s.set[s.n];
    if (!c) return html`<${Page} t="Interview quiz"><p class="h2">${s.right} of ${s.set.length} right</p>${s.wrong.length ? html`<section><h2 class="sect">Look at these again</h2><ul class="bul">${s.wrong.map((w) => html`<li><b>${w[1]}</b><br />${w[2]}. ${w[6]}</li>`)}</ul></section>` : html`<p>No mistakes. Try another module.</p>`}<div class="row"><button class="btn go" onClick=${() => { deal(s); ERP.up(); }}>Next round</button><button class="btn" onClick=${() => { s.on = 0; ERP.up(); }}>Choose a module</button></div></${Page}>`;
    return html`<${Page} t="Interview quiz"><p class="dim">Question ${s.n + 1} of ${s.set.length}, ${ERP.MODS[c.q[0]].n}</p><h2 class="h2" style="max-width:34em">${c.q[1]}</h2><div class="opts">${c.o.map(([t, r], i) => html`<button class=${'opt' + (s.pick !== null ? (r ? ' right' : s.pick === i ? ' wrong' : '') : '')} disabled=${s.pick !== null} onClick=${() => { s.pick = i; L[c.i] = r ? 1 : -1; if (r) s.right++; else s.wrong.push(c.q); ERP.save(); ERP.up(); }}><b>${'ABCD'[i]}</b><span>${t}</span></button>`)}</div>${s.pick !== null ? html`<div class=${'msg ' + (c.o[s.pick][1] ? 'S' : 'W')} role="status"><div><p><b>${c.o[s.pick][1] ? 'Right.' : `The answer is: ${c.q[2]}.`}</b> ${c.q[6]}</p></div></div><button class="btn go" onClick=${() => { s.n++; s.pick = null; ERP.up(); g.scrollTo(0, 0); }}>${s.n + 1 < s.set.length ? 'Next question' : 'See the result'}</button>` : ''}</${Page}>`;
  } });
  appPage('ABOUT', 'About and help', { hide: 1, bare: 1, view: () => html`<${Page} t="About and help">
    <section><h2 class="sect">What this is</h2><p class="lead">Abhyas is Hindi for practice. This is a small ERP system for learning the business processes and T-codes used in SAP systems. It runs entirely in your browser: no server, no account, no cost. The logic is real. Documents post, stock is valued, orders settle, and the balance sheet always balances.</p></section>
    <section><h2 class="sect">How to get around</h2><ul class="bul"><li>Type a T-code in the field at the top, or words such as "goods receipt". The prefixes /n and /o are accepted.</li><li>The list button in a field opens the value help. F4 does the same on a keyboard.</li><li>F8 or Ctrl and S presses the green button, F3 goes back.</li><li>After posting, the panel on the right shows documents, T-accounts, stock and tables. On a phone, tap the yellow bar at the bottom.</li><li>Switch on technical field names in the menu to learn table fields while you work.</li></ul></section>
    <section><h2 class="sect">What is different from the real system</h2><ul class="bul"><li>The screens are designed for learning and look different. T-codes, field names, tables, movement types and posting logic follow the real system, so what you practise here carries over.</li><li>There is one company code, two plants and one currency. Batches, serial numbers, foreign currency, parallel ledgers and stock transfer orders are left out.</li><li>Tax and payroll rates are simplified for training. Do not use them for real calculations.</li><li>The ABAP pad knows a small part of the language and can only read.</li></ul></section>
    <section><h2 class="sect">Legal</h2><p class="lead">Independent learning project, not affiliated with or endorsed by SAP SE. SAP, S/4HANA and ABAP are trademarks of SAP SE. No SAP software, screens or documentation is included. Company, people and figures are invented.</p></section></${Page}>` });
  appPage('REFCARD', 'T-code', { hide: 1, bare: 1, view: (s) => { s.c = s.c || '?'; const r = ERP.ref.find((x) => x.c === s.c); const near = suggest(s.c.slice(0, 3)).filter((x) => x.live).slice(0, 6); return html`<${Page} t=${r ? r.t : `${s.c} is not available here`}><p><span class="plate ref big">${s.c}</span></p><p class="lead">${r ? `This transaction belongs to ${ERP.MODS[r.m].n}. It exists in the real system, but this practice system has no screen for it.` : 'Check the spelling, or search with words such as "purchase order".'}</p>${near.length ? html`<section><h2 class="sect">Similar codes you can try</h2><ul class="codes">${near.map((x) => html`<li>${UI.plate(x.c)}<span>${x.t}</span></li>`)}</ul></section>` : ''}${r ? html`<button class="btn" onClick=${() => ERP.open('MOD', { m: r.m })}>Guide to ${ERP.MODS[r.m].n}</button>` : ''}</${Page}>`; } });
  appPage('NOAUTH', 'Not authorised', { hide: 1, bare: 1, view: (s) => html`<${Page} t=${`You are not authorised to use ${s.tc}`}><p class="lead">User ${ERP.db.user} has no role that contains ${s.tc} ${s.title}. That is how a real system behaves. ${UI.plate('SU53')} shows the failed check.</p><div class="row"><button class="btn" onClick=${() => ERP.open('SU53')}>Show the check</button><button class="btn go" onClick=${() => ERP.logon('LEARNER')}>Log on as LEARNER</button></div></${Page}>` });

  /* ---------- root ---------- */
  function Root() {
    const pg = app.page;
    return html`<${Bar} />${pg.d.bare ? html`${pg.msg ? html`<div style="padding:12px 18px 0"><${Msg} m=${pg.msg} /></div>` : ''}${ERP.mission() && !['HOME', 'NOAUTH'].includes(pg.d.tc) ? '' : ''}${pg.d.tc === 'NOAUTH' && ERP.mission() ? html`<div style="max-width:1080px;margin:0 auto;padding:16px 16px 0"><${Coach} /></div>` : ''}${pg.d.view(pg.s, pg.u)}` : html`<${Tx} />`}${app.menu ? html`<${Menu} />` : ''}${app.dlg ? html`<${Dialog} />` : ''}`;
  }
  const root = document.getElementById('app');
  function draw() { if (app.page) render(html`<${Root} />`, root); }
  function theme() { const t = ERP.db.ui.theme; if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }

  /* ---------- keyboard ---------- */
  g.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (app.dlg) closeDlg(); else if (app.menu) { app.menu = false; ERP.up(); } return; }
    if (app.dlg || app.menu || !app.page || app.page.d.bare) { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !app.dlg) { e.preventDefault(); document.getElementById('cmd').focus(); } return; }
    const main = () => { const m = app.page.d.main && app.page.d.main(app.page.s, app.page.u); if (m) { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); setTimeout(() => run(m), 0); } };
    if (e.key === 'F8' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) { e.preventDefault(); main(); } else if (e.key === 'F3' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); history.back(); } else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.id !== 'cmd' && ['report', 'display'].includes(app.page.d.kind)) { e.preventDefault(); main(); } else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); document.getElementById('cmd').focus(); }
  });
  g.addEventListener('hashchange', route);
  g.addEventListener('storage', (e) => { if (e.key === ERP.STORE && e.newValue) { ERP.load(); app.home = null; ERP.up(); } });
  ERP.on((e) => { if (e.type !== 'OPEN') app.home = null; });

  ERP.boot();
  theme();
  route();
  // offline use after the first visit, only on the hosted site
  if ('serviceWorker' in navigator && /\.github\.io$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
})(window);
