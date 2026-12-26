/* Abhyas ERP - the practice company
 * Jalvega Pumps Ltd is invented: a small maker of water pumps with one factory and one
 * distribution centre. Its history is created by running the real posting logic on past
 * dates, so every balance, stock and document ties up from the first minute.
 */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  const { addDays, addMonths, monthEnd, iso, period, r2 } = ERP;

  const GL = [
    // number, text, balance sheet?, reconciliation type, cost element category
    ['110000', 'Plant and machinery', 1, 'A'], ['110100', 'Furniture and fixtures', 1, 'A'], ['110200', 'Vehicles', 1, 'A'], ['110300', 'Computers', 1, 'A'], ['110900', 'Capital work in progress', 1, 'A'],
    ['119000', 'Accumulated depreciation: machinery', 1, 'A'], ['119100', 'Accumulated depreciation: furniture', 1, 'A'], ['119200', 'Accumulated depreciation: vehicles', 1, 'A'], ['119300', 'Accumulated depreciation: computers', 1, 'A'],
    ['120000', 'Stock: raw material', 1], ['120100', 'Stock: spares', 1], ['120200', 'Stock: semi-finished goods', 1], ['120300', 'Stock: finished goods', 1], ['120400', 'Stock: trading goods', 1],
    ['130000', 'Trade receivables', 1, 'D'], ['140000', 'Input CGST', 1], ['140100', 'Input SGST', 1], ['140200', 'Input IGST', 1],
    ['150000', 'Bank: current account', 1], ['150100', 'Bank: outgoing payments', 1], ['150900', 'Petty cash', 1],
    ['200000', 'Share capital', 1], ['200100', 'Retained earnings', 1], ['210000', 'Term loan', 1], ['220000', 'Trade payables', 1, 'K'], ['220100', 'GR/IR clearing', 1],
    ['230000', 'Output CGST', 1], ['230100', 'Output SGST', 1], ['230200', 'Output IGST', 1], ['240000', 'Salaries payable', 1], ['240100', 'Provident fund payable', 1], ['240200', 'Professional tax payable', 1], ['240300', 'Income tax withheld', 1], ['290000', 'Opening balance clearing', 1],
    ['300000', 'Sales: pumps', 0, '', '11'], ['300100', 'Sales: trading goods', 0, '', '11'], ['300900', 'Sales deductions', 0, '', '12'], ['301000', 'Freight recovered', 0, '', '11'],
    ['400000', 'Raw material consumed', 0, '', '1'], ['400100', 'Spares and consumables used', 0, '', '1'], ['400200', 'Semi-finished goods consumed', 0, '', '1'], ['400300', 'Trading goods consumed', 0, '', '1'],
    ['410000', 'Cost of goods sold', 0, '', '1'], ['420000', 'Factory output of orders', 0, '', '1'], ['430000', 'Price differences', 0, '', '1'], ['430100', 'Inventory differences', 0, '', '1'], ['430200', 'Scrap', 0, '', '1'], ['430300', 'Stock revaluation', 0, '', '1'],
    ['440000', 'Salaries and wages', 0, '', '1'], ['440100', 'Employer provident fund', 0, '', '1'], ['450000', 'Power and fuel', 0, '', '1'], ['450100', 'Rent', 0, '', '1'], ['450200', 'Repairs and outside services', 0, '', '1'], ['450300', 'Travel', 0, '', '1'], ['450400', 'Office expenses', 0, '', '1'], ['450600', 'Professional fees', 0, '', '1'], ['450700', 'Advertising', 0, '', '1'],
    ['460000', 'Depreciation', 0, '', '1'], ['470000', 'Bank charges', 0, '', '1'], ['470100', 'Interest', 0, '', '1'], ['480000', 'Loss on asset disposal', 0, '', '1'], ['490000', 'Own work capitalised', 0, '', '22'],
    ['910000', 'Assessment: shared services', 2, '', '42'], ['920000', 'Order settlement', 2, '', '21'], ['943000', 'Activity: machine time', 2, '', '43'], ['943100', 'Activity: labour time', 2, '', '43'], ['943200', 'Activity: maintenance', 2, '', '43'], ['943300', 'Activity: setup', 2, '', '43'],
  ];

  ERP.seed = function () {
    const { ins, one, upd, mm, sd, pp, pm, ps, aa, hr, wm, co, qm } = ERP;
    const db = ERP.db;
    const now = iso(new Date());
    const D = (n) => addDays(now, -n);
    const at = (n, f) => { db.today = D(n); return f(D(n)); };
    const rows = (t, keys, data) => data.forEach((d) => ins(t, Object.fromEntries(keys.map((k, i) => [k, d[i] === undefined ? '' : d[i]]))));
    db.today = D(100);
    db.cfg = { relOn: true, rel1: 100000, rel2: 500000, tolPrice: 5, grOver: 10, negStock: false, credit: true, qmProd: false };

    /* ----- organisation and customizing ----- */
    rows('T001', ['BUKRS', 'BUTXT', 'ORT01', 'LAND1', 'WAERS', 'KTOPL', 'PERIV', 'REGIO'], [['1000', 'Jalvega Pumps Ltd', 'Nashik', 'IN', 'INR', 'JVCA', 'V3', 'MH']]);
    rows('T001W', ['WERKS', 'NAME1', 'BUKRS', 'REGIO', 'EKORG', 'VSTEL'], [['1100', 'Nashik Works', '1000', 'MH', '1000', '1100'], ['1200', 'Hyderabad Distribution Centre', '1000', 'TS', '1000', '1200']]);
    rows('T001L', ['WERKS', 'LGORT', 'LGOBE'], [['1100', 'RM01', 'Raw material store'], ['1100', 'PR01', 'Production floor'], ['1100', 'FG01', 'Finished goods store'], ['1100', 'SP01', 'Spares store'], ['1200', 'WH01', 'Warehouse W01 (bin managed)']]);
    rows('T024E', ['EKORG', 'EKOTX'], [['1000', 'Central purchasing']]);
    rows('T024', ['EKGRP', 'EKNAM'], [['N01', 'Castings and metals'], ['N02', 'Electricals'], ['N03', 'Spares and services']]);
    rows('TVKO', ['VKORG', 'VTEXT', 'BUKRS'], [['1000', 'Domestic sales', '1000']]);
    rows('TVTW', ['VTWEG', 'VTEXT'], [['10', 'Dealers'], ['20', 'Projects']]);
    rows('TSPA', ['SPART', 'VTEXT'], [['10', 'Pumps'], ['20', 'Accessories']]);
    rows('TVST', ['VSTEL', 'VTEXT'], [['1100', 'Nashik dispatch'], ['1200', 'Hyderabad dispatch']]);
    rows('TKA01', ['KOKRS', 'BEZEI', 'WAERS', 'KTOPL'], [['1000', 'Jalvega controlling', 'INR', 'JVCA']]);
    rows('CEPC', ['PRCTR', 'KTEXT', 'KOKRS'], [['P100', 'Pumps', '1000'], ['P200', 'Trading goods', '1000'], ['P900', 'Corporate', '1000']]);
    rows('T134', ['MTART', 'MTBEZ', 'BKLAS', 'VPRSV', 'BESKZ'], [['ROH', 'Raw material', '3000', 'V', 'F'], ['HALB', 'Semi-finished product', '7900', 'S', 'E'], ['FERT', 'Finished product', '7920', 'S', 'E'], ['HAWA', 'Trading goods', '3100', 'V', 'F'], ['ERSA', 'Spare parts', '3040', 'V', 'F'], ['VERP', 'Packaging', '3050', 'V', 'F'], ['DIEN', 'Service', '', '', 'F']]);
    rows('T023', ['MATKL', 'WGBEZ'], [['CAST', 'Castings'], ['ELEC', 'Electrical parts'], ['MECH', 'Mechanical parts'], ['PACK', 'Packaging'], ['CONS', 'Consumables'], ['ASSY', 'Assemblies'], ['PUMP', 'Pumps'], ['SERV', 'Services']]);
    rows('T006', ['MSEHI', 'MSEHL'], [['EA', 'Each'], ['KG', 'Kilogram'], ['L', 'Litre'], ['M', 'Metre'], ['SET', 'Set'], ['H', 'Hour']]);
    rows('T052', ['ZTERM', 'TEXT1', 'ZTAG1'], [['N000', 'Payable immediately', 0], ['N015', 'Net 15 days', 15], ['N030', 'Net 30 days', 30], ['N045', 'Net 45 days', 45], ['N060', 'Net 60 days', 60]]);
    rows('T007A', ['MWSKZ', 'TEXT1', 'KBETR', 'MWART'], [['I0', 'Input tax 0%', 0, 'V'], ['I5', 'Input GST 5%', 5, 'V'], ['I8', 'Input GST 18%', 18, 'V'], ['O0', 'Output tax 0%', 0, 'A'], ['O5', 'Output GST 5%', 5, 'A'], ['O8', 'Output GST 18%', 18, 'A']]);
    rows('T156', ['BWART', 'BTEXT'], Object.entries(mm.MVT));
    rows('T157E', ['GRUND', 'GRTXT'], [['01', 'Poor quality'], ['02', 'Damaged in transit'], ['03', 'Wrong material'], ['04', 'Too much delivered']]);
    rows('T030', ['KTOPL', 'KTOSL', 'KOMOK', 'BKLAS', 'KONTS'], [
      ...[['3000', '120000'], ['3050', '120000'], ['3040', '120100'], ['3100', '120400'], ['7900', '120200'], ['7920', '120300']].map(([b, k]) => ['JVCA', 'BSX', '', b, k]),
      ['JVCA', 'WRX', '', '', '220100'], ['JVCA', 'PRD', '', '', '430000'], ['JVCA', 'UMB', '', '', '430300'],
      ...[['3000', '400000'], ['3050', '400000'], ['3040', '400100'], ['3100', '400300'], ['7900', '400200'], ['7920', '400200']].map(([b, k]) => ['JVCA', 'GBB', 'VBR', b, k]),
      ['JVCA', 'GBB', 'VAX', '', '410000'], ['JVCA', 'GBB', 'AUF', '', '420000'], ['JVCA', 'GBB', 'BSA', '', '290000'], ['JVCA', 'GBB', 'ZOB', '', '290000'], ['JVCA', 'GBB', 'INV', '', '430100'], ['JVCA', 'GBB', 'VNG', '', '430200'],
    ]);
    rows('C001', ['KAPPL', 'KTOPL', 'VKORG', 'KTGRM', 'KVSL1', 'SAKN1'], [['V', 'JVCA', '1000', '01', 'ERL', '300000'], ['V', 'JVCA', '1000', '02', 'ERL', '300100'], ['V', 'JVCA', '1000', '', 'ERS', '300900'], ['V', 'JVCA', '1000', '', 'ERF', '301000']]);
    rows('TKA3A', ['BUKRS', 'KSTAR', 'KOSTL'], [['1000', '430000', '2100'], ['1000', '430100', '2100'], ['1000', '430300', '2100'], ['1000', '470000', '1100'], ['1000', '470100', '1100']]);
    rows('ANKA', ['ANLKL', 'TXK20', 'KTANSW', 'KTNAFB', 'LIFE'], [['2000', 'Plant and machinery', '110000', '119000', 15], ['3000', 'Furniture and fixtures', '110100', '119100', 10], ['3100', 'Vehicles', '110200', '119200', 8], ['3200', 'Computers', '110300', '119300', 3], ['4000', 'Capital work in progress', '110900', '', 0]]);
    rows('SKA1', ['KTOPL', 'SAKNR', 'TXT50', 'XBILK', 'MITKZ', 'KATYP', 'XSPEB'], GL.map(([n, t, b, m, k]) => ['JVCA', n, t, b === 1 ? 'X' : b === 2 ? 'S' : '', m || '', k || '', '']));
    const old = period(D(130));
    rows('T001B', ['BUKRS', 'MKOAR', 'FRPE1', 'FRYE1', 'TOPE1', 'TOYE1'], [['1000', '+', old.monat, old.gjahr, 12, period(now).gjahr + 2]]);
    rows('CSKS', ['KOKRS', 'KOSTL', 'KTEXT', 'KOSAR', 'VERAK', 'KHINR', 'PRCTR', 'DATAB', 'DATBI'], [
      ['1000', 'Administration', 'V', 'P900'], ['1100', 'Finance and accounts', 'V', 'P900'], ['1200', 'IT', 'V', 'P900'], ['1300', 'Human resources', 'V', 'P900'], ['2100', 'Purchasing and stores', 'M', 'P100'], ['3000', 'Production common', 'F', 'P100'],
      ['3100', 'Winding', 'F', 'P100'], ['3200', 'Assembly', 'F', 'P100'], ['3300', 'Testing', 'F', 'P100'], ['3400', 'Paint and pack', 'F', 'P100'], ['4100', 'Maintenance', 'H', 'P100'], ['4200', 'Quality laboratory', 'H', 'P100'], ['5100', 'Sales and marketing', 'V', 'P100'], ['5200', 'Dispatch', 'V', 'P100'],
    ].map(([k, t, a, p]) => ['1000', k, t, a, '', 'JV', p, '2020-04-01', '9999-12-31']));
    rows('COST', ['KOKRS', 'KOSTL', 'LSTAR', 'GJAHR', 'TKG', 'WAERS'], [['3100', 'SETP', 200], ['3100', 'MACH', 240], ['3100', 'LABR', 180], ['3200', 'SETP', 200], ['3200', 'MACH', 120], ['3200', 'LABR', 160], ['3300', 'SETP', 200], ['3300', 'MACH', 200], ['3300', 'LABR', 170], ['3400', 'SETP', 150], ['3400', 'MACH', 90], ['3400', 'LABR', 150], ['4100', 'MAIN', 320]].map(([k, l, t]) => ['1000', k, l, period(now).gjahr, t, 'INR']));
    ins('T811C', { CYCLE: 'ITSERV', TXT: 'IT costs to departments', SENDER: '1200', RECV: [{ kostl: '1100', pct: 25 }, { kostl: '2100', pct: 15 }, { kostl: '3000', pct: 30 }, { kostl: '5100', pct: 30 }] });
    rows('T320', ['WERKS', 'LGORT', 'LGNUM'], [['1200', 'WH01', 'W01']]);
    rows('T300', ['LGNUM', 'LNUMT'], [['W01', 'Hyderabad warehouse']]);
    rows('T301', ['LGNUM', 'LGTYP', 'LTYPT'], [['W01', '001', 'High rack'], ['W01', '002', 'Fixed bins'], ['W01', '902', 'Goods receipt area'], ['W01', '916', 'Shipping area']]);
    ['01', '02'].forEach((a) => ['01', '02', '03', '04', '05', '06'].forEach((b) => ['01', '02'].forEach((c) => ins('LAGP', { LGNUM: 'W01', LGTYP: '001', LGPLA: `${a}-${b}-${c}`, LGBER: '001' }))));
    ['A-01', 'A-02', 'A-03'].forEach((b) => ins('LAGP', { LGNUM: 'W01', LGTYP: '002', LGPLA: b, LGBER: '001' }));
    rows('T569V', ['ABKRS', 'ATEXT', 'STATE'], [['IN', 'Monthly payroll India', 'X']]);
    rows('AGR_DEFINE', ['AGR_NAME', 'TEXT', 'MODS', 'TCODES'], [['Z_ALL', 'Everything (training)', '*', ''], ['Z_BUYER', 'Buyer', 'MM', 'BP,SU53'], ['Z_SALES', 'Sales officer', 'SD', 'BP,MMBE,SU53'], ['Z_ACCOUNTANT', 'Accountant', 'FI,AA', 'MIRO,SU53'], ['Z_CONTROLLER', 'Cost controller', 'CO', 'FB03,SU53'], ['Z_PLANNER', 'Production planner', 'PP,QM', 'MMBE,MIGO,SU53'], ['Z_TECHNICIAN', 'Maintenance technician', 'PM', 'MIGO,SU53'], ['Z_HR', 'HR officer', 'HR', 'SU53']]);
    rows('USR02', ['BNAME', 'NAME', 'USTYP', 'UFLAG', 'ERDAT'], [['LEARNER', 'You', 'A', '0', D(100)], ['BUYER01', 'Purchasing clerk', 'A', '0', D(100)], ['CLERK01', 'Accounts clerk', 'A', '0', D(100)]]);
    rows('AGR_USERS', ['AGR_NAME', 'UNAME', 'FROM_DAT', 'TO_DAT'], [['Z_ALL', 'LEARNER', D(100), '9999-12-31'], ['Z_BUYER', 'BUYER01', D(100), '9999-12-31'], ['Z_ACCOUNTANT', 'CLERK01', D(100), '9999-12-31']]);

    /* ----- business partners ----- */
    [['Sahyog Castings', 'Pune', 'MH', 'N030'], ['Tamra Wires', 'Nashik', 'MH', 'N030'], ['Chakra Bearings', 'Hyderabad', 'TS', 'N045'], ['Petika Packaging', 'Thane', 'MH', 'N015'], ['Niyantra Controls', 'Indore', 'MP', 'N030'], ['Yantrika Machine Tools', 'Coimbatore', 'TN', 'N045'], ['Vidyut Services', 'Nashik', 'MH', 'N015'], ['Urja Power Supply', 'Nashik', 'MH', 'N015']]
      .forEach(([name, city, regio, zterm]) => ERP.createBP({ name, city, regio, zterm, ven: true }));
    [['Krishi Kendra Traders', 'Nagpur', 'MH', 'N030', 1500000], ['Jaldhara Agencies', 'Ahmedabad', 'GJ', 'N030', 1000000], ['Neer Infra Projects', 'Hyderabad', 'TS', 'N045', 2500000], ['Harit Farms Cooperative', 'Pune', 'MH', 'N015', 600000], ['Sagar Water Works', 'Chennai', 'TN', 'N030', 1000000]]
      .forEach(([name, city, regio, zterm, klimk]) => ERP.createBP({ name, city, regio, zterm, klimk, cus: true }));

    /* ----- materials ----- */
    const M = (matnr, maktx, mtart, meins, price, x) => mm.createMaterial({ matnr, maktx, mtart, meins, price, werks: '1100', ...x });
    const rm = { lgort: 'RM01', lgpro: 'RM01' };
    M('RM-101', 'Cast iron volute casing', 'ROH', 'EA', 620, { ...rm, matkl: 'CAST', ekgrp: 'N01', plifz: 10, ntgew: 4.2 });
    M('RM-102', 'Cast iron impeller', 'ROH', 'EA', 185, { ...rm, matkl: 'CAST', ekgrp: 'N01', plifz: 10, ntgew: 0.9 });
    M('RM-103', 'Copper winding wire', 'ROH', 'KG', 790, { ...rm, matkl: 'ELEC', ekgrp: 'N02', plifz: 5, disls: 'FX', bstfe: 25, eisbe: 50 });
    M('RM-104', 'Rotor shaft EN8', 'ROH', 'EA', 240, { ...rm, matkl: 'MECH', ekgrp: 'N01', plifz: 8, ntgew: 1.6 });
    M('RM-105', 'Ball bearing 6204', 'ROH', 'EA', 96, { ...rm, matkl: 'MECH', ekgrp: 'N01', plifz: 7, disls: 'FX', bstfe: 100, eisbe: 200 });
    M('RM-106', 'Mechanical seal 16 mm', 'ROH', 'EA', 140, { ...rm, matkl: 'MECH', ekgrp: 'N01', plifz: 7, qmatv: true });
    M('RM-107', 'Stator lamination stack', 'ROH', 'EA', 480, { ...rm, matkl: 'ELEC', ekgrp: 'N02', plifz: 9, ntgew: 3.1 });
    M('RM-108', 'Fastener kit M8', 'ROH', 'SET', 22, { ...rm, matkl: 'MECH', ekgrp: 'N01', dismm: 'VB', minbe: 500, disls: 'HB', bstfe: 1500, plifz: 4, rgekz: true });
    M('RM-109', 'Enamel paint, blue', 'ROH', 'L', 260, { ...rm, matkl: 'CONS', ekgrp: 'N03', dismm: 'VB', minbe: 60, disls: 'HB', bstfe: 150, plifz: 4 });
    M('PK-110', 'Printed carton', 'VERP', 'EA', 38, { ...rm, matkl: 'PACK', ekgrp: 'N03', dismm: 'VB', minbe: 400, disls: 'HB', bstfe: 1200, plifz: 6 });
    M('TG-401', 'Starter control panel', 'HAWA', 'EA', 1150, { lgort: 'FG01', matkl: 'ELEC', ekgrp: 'N02', plifz: 12, prctr: 'P200', spart: '20' });
    M('SP-501', 'V-belt B-62', 'ERSA', 'EA', 310, { lgort: 'SP01', matkl: 'MECH', ekgrp: 'N03', dismm: 'VB', minbe: 4, disls: 'HB', bstfe: 10 });
    M('SP-502', 'Spindle oil, 1 litre', 'ERSA', 'L', 185, { lgort: 'SP01', matkl: 'CONS', ekgrp: 'N03', dismm: 'VB', minbe: 10, disls: 'HB', bstfe: 20 });
    M('SP-503', 'Lathe spindle bearing', 'ERSA', 'EA', 2450, { lgort: 'SP01', matkl: 'MECH', ekgrp: 'N03', dismm: 'VB', minbe: 1, disls: 'HB', bstfe: 2 });
    M('SV-601', 'Machine service visit', 'DIEN', 'EA', 0, { matkl: 'SERV', ekgrp: 'N03', dismm: 'ND' });
    const mk = { lgort: 'PR01', lgpro: 'PR01', matkl: 'ASSY' };
    M('SF-201', 'Motor assembly 1 HP', 'HALB', 'EA', 1500, { ...mk, dzeit: 2, ntgew: 6 });
    M('SF-202', 'Pump end assembly', 'HALB', 'EA', 980, { ...mk, dzeit: 1, ntgew: 5.2 });
    M('FG-301', 'Monoblock pump 1 HP', 'FERT', 'EA', 2600, { lgort: 'FG01', matkl: 'PUMP', dzeit: 3, ntgew: 12 });
    M('FG-302', 'Monoblock pump 2 HP', 'FERT', 'EA', 3500, { lgort: 'FG01', matkl: 'PUMP', dzeit: 3, ntgew: 17 });

    /* ----- engineering ----- */
    [['WC-WIND', 'Coil winding', '3100', 16], ['WC-ASSY', 'Assembly line', '3200', 16], ['WC-TEST', 'Test bench', '3300', 8], ['WC-PACK', 'Paint and pack', '3400', 8], ['MNT01', 'Maintenance crew', '4100', 16]].forEach(([arbpl, ktext, kostl, kapaz]) => pp.createWorkCentre({ arbpl, ktext, kostl, kapaz }));
    const B = (matnr, items) => pp.createBOM({ matnr, werks: '1100', items: items.map(([idnrk, menge, ausch]) => ({ idnrk, menge, ausch })) });
    B('SF-201', [['RM-107', 1], ['RM-103', 0.6, 2], ['RM-104', 1], ['RM-105', 2]]);
    B('SF-202', [['RM-101', 1], ['RM-102', 1], ['RM-106', 1]]);
    B('FG-301', [['SF-201', 1], ['SF-202', 1], ['RM-108', 1], ['RM-109', 0.1], ['PK-110', 1]]);
    B('FG-302', [['RM-107', 2], ['RM-103', 1.1, 2], ['RM-104', 1], ['RM-105', 2], ['SF-202', 1], ['RM-108', 1], ['RM-109', 0.15], ['PK-110', 1]]);
    const R = (matnr, ops) => pp.createRouting({ matnr, werks: '1100', ops: ops.map(([ltxa1, arbpl, vgw01, vgw02, vgw03]) => ({ ltxa1, arbpl, vgw01, vgw02, vgw03 })) });
    R('SF-201', [['Wind stator', 'WC-WIND', 30, 15, 15], ['Fit rotor', 'WC-ASSY', 10, 4, 8]]);
    R('SF-202', [['Assemble pump end', 'WC-ASSY', 15, 4, 10]]);
    R('FG-301', [['Assemble pump', 'WC-ASSY', 20, 6, 12], ['Performance test', 'WC-TEST', 10, 5, 5], ['Paint and pack', 'WC-PACK', 10, 3, 6]]);
    R('FG-302', [['Wind and assemble', 'WC-ASSY', 30, 12, 26], ['Performance test', 'WC-TEST', 10, 6, 6], ['Paint and pack', 'WC-PACK', 10, 3, 7]]);
    ['SF-201', 'SF-202', 'FG-301', 'FG-302'].forEach((m) => { pp.saveEstimate(m, '1100', 50); pp.releaseEstimate(m, '1100'); });
    ['FG-301', 'FG-302'].forEach((m) => { mm.extendMaterial(m, { werks: '1200', lgort: 'WH01', price: mm.price(m, '1100'), beskz: 'F', dismm: 'ND', plifz: 4 }); });
    mm.extendMaterial('TG-401', { werks: '1200', lgort: 'WH01', price: 1150, dismm: 'ND', prctr: 'P200' });
    qm.createPlan({ matnr: 'RM-106', chars: [{ kurztext: 'Face diameter', lo: 15.95, hi: 16.05, unit: 'mm' }, { kurztext: 'Spring height', lo: 21.5, hi: 22.5, unit: 'mm' }, { kurztext: 'Surface free of cracks', typ: 'Q' }] });

    /* ----- prices ----- */
    [['PR00', 'FG-301', 4450], ['PR00', 'FG-302', 6200], ['PR00', 'TG-401', 1650], ['KF00', 'FG-302', 25]].forEach(([kschl, matnr, kbetr]) => sd.setCondition({ kschl, matnr, kbetr, datab: D(200) }));
    [['200001', 5], ['200002', 3], ['200005', 4]].forEach(([kunnr, kbetr]) => sd.setCondition({ kschl: 'K007', kunnr, kbetr, datab: D(200) }));
    [['RM-101', '100001', 620, 10], ['RM-102', '100001', 185, 10], ['RM-104', '100001', 240, 8], ['RM-103', '100002', 790, 5], ['RM-107', '100002', 480, 9], ['RM-105', '100003', 96, 7], ['RM-106', '100003', 140, 7], ['RM-108', '100003', 22, 4], ['PK-110', '100004', 38, 6], ['TG-401', '100005', 1150, 12], ['SP-503', '100006', 2450, 10], ['RM-109', '100004', 260, 4]].forEach(([matnr, lifnr, netpr, aplfz]) => mm.infoRecord({ matnr, lifnr, netpr, aplfz }));

    /* ----- technical objects, people, project ----- */
    [['NSK', 'Nashik works', '3000'], ['NSK-MC', 'Machine shop', '3000'], ['NSK-AS', 'Assembly hall', '3200'], ['NSK-UT', 'Utilities', '3000']].forEach(([tplnr, pltxt, kostl]) => pm.createFloc({ tplnr, pltxt, kostl }));
    [['CNC lathe', 'NSK-MC', '3000', 'Yantrika', 'YL-200', 900], ['Coil winding machine', 'NSK-AS', '3100', 'Yantrika', 'CW-12', 700], ['Pump test bench', 'NSK-AS', '3300', 'In-house', 'TB-1', 1200], ['Air compressor', 'NSK-UT', '3000', 'Vayu', 'AC-75', 1500]].forEach(([eqktx, tplnr, kostl, herst, typbz, age]) => pm.createEqui({ eqktx, tplnr, kostl, herst, typbz, inbdt: D(age) }));
    const O = (stext, parent, kostl) => { const n = ERP.nr('HRP'); ins('HRP1000', { OTYPE: 'O', OBJID: n, SHORT: stext.slice(0, 12), STEXT: stext, PARENT: parent, KOSTL: kostl, HOLDER: '' }); return n; };
    const top = O('Jalvega Pumps', '', '1000');
    const ops = O('Operations', top, '3000');
    const ou = { buy: O('Purchasing and stores', ops, '2100'), prod: O('Production', ops, '3200'), qa: O('Quality', ops, '4200'), mnt: O('Maintenance', ops, '4100'), fin: O('Finance', top, '1100'), sal: O('Sales', top, '5100'), hrd: O('Human resources', top, '1300'), it: O('Information technology', top, '1200') };
    const P = (stext, o) => hr.createPosition({ stext, orgeh: o });
    const pos = { a: P('Purchase manager', ou.buy), b: P('Production supervisor', ou.prod), c: P('Quality engineer', ou.qa), d: P('Maintenance technician', ou.mnt), e: P('Finance executive', ou.fin), f: P('Sales officer', ou.sal), g: P('Systems administrator', ou.it) };
    P('Assembly technician', ou.prod);
    P('Stores assistant', ou.buy);
    [['Meera', 'Kulkarni', 'a', 34000, 'F'], ['Arjun', 'Rao', 'b', 26000, 'M'], ['Farida', 'Sheikh', 'c', 23000, 'F'], ['Joseph', 'Pinto', 'd', 17000, 'M'], ['Kavita', 'Nair', 'e', 25000, 'F'], ['Imran', 'Qureshi', 'f', 21000, 'M'], ['Devika', 'Menon', 'g', 28000, 'F']].forEach(([vorna, nachn, p, basic, gesch], i) => hr.hire({ vorna, nachn, plans: pos[p], basic, spl: Math.round(basic * 0.15), gesch, gbdat: `${1982 + i * 2}-0${(i % 9) + 1}-14`, begda: '2023-04-03', city: 'Nashik' }));
    ps.create({ pspid: 'TL-01', post1: 'Test lab extension', start: D(30), end: addDays(now, 120), wbs: [{ posid: 'TL-01', post1: 'Test lab extension', belkz: false }, { posid: 'TL-01.1', post1: 'Civil works', plan: 400000 }, { posid: 'TL-01.2', post1: 'Test rig', plan: 900000 }, { posid: 'TL-01.3', post1: 'Commissioning', plan: 150000 }] });

    /* ----- opening balances, 95 days ago ----- */
    at(95, (d) => {
      const lines = [];
      [['2000', 'CNC lathe YL-200', '3000', 2800000, 900], ['2000', 'Coil winding machine CW-12', '3100', 1200000, 700], ['3100', 'Delivery truck', '5200', 950000, 600], ['3200', 'Office laptops', '1200', 360000, 400], ['3000', 'Office furniture', '1000', 240000, 1100]].forEach(([k, t, kostl, apc, age]) => {
        const n = aa.create({ anlkl: k, txt50: t, kostl });
        const c = one('ANKA', { ANLKL: k });
        const start = D(95 + age);
        ins('ANEP', { BUKRS: '1000', ANLN1: n, GJAHR: period(start).gjahr, BZDAT: start, BWASL: '100', ANBTR: apc, TYP: 'A' });
        upd('ANLA', one('ANLA', { ANLN1: n }), { AKTIV: start });
        const acc = aa.planned(n, monthEnd(addMonths(d, -1)));
        ins('ANEP', { BUKRS: '1000', ANLN1: n, GJAHR: period(d).gjahr, BZDAT: monthEnd(addMonths(d, -1)), BWASL: '500', ANBTR: acc, TYP: 'D' });
        lines.push({ koart: 'A', shkzg: 'S', hkont: c.KTANSW, dmbtr: apc, anln1: n, sgtxt: t }, { koart: 'A', shkzg: 'H', hkont: c.KTNAFB, dmbtr: acc, anln1: n, sgtxt: t });
      });
      const init = [['RM-101', 'RM01', 400], ['RM-102', 'RM01', 450], ['RM-103', 'RM01', 500], ['RM-104', 'RM01', 600], ['RM-105', 'RM01', 1600], ['RM-106', 'RM01', 450], ['RM-107', 'RM01', 800], ['RM-108', 'RM01', 1800], ['RM-109', 'RM01', 220], ['PK-110', 'RM01', 1700], ['TG-401', 'FG01', 100], ['SP-501', 'SP01', 8], ['SP-502', 'SP01', 24], ['SP-503', 'SP01', 3], ['SF-201', 'PR01', 150], ['SF-202', 'PR01', 250], ['FG-301', 'FG01', 320], ['FG-302', 'FG01', 220]];
      mm.goodsMvt({ bwart: '561', budat: d, bktxt: 'Opening stock' }, init.map(([matnr, lgort, menge]) => ({ matnr, lgort, menge, werks: '1100' })));
      mm.goodsMvt({ bwart: '561', budat: d, bktxt: 'Opening stock Hyderabad' }, [{ matnr: 'FG-301', werks: '1200', lgort: 'WH01', menge: 300 }, { matnr: 'TG-401', werks: '1200', lgort: 'WH01', menge: 120 }]);
      ERP.sel('LTBK', { STATU: '' }).forEach((t) => wm.confirm(wm.putaway(t.TBNUM)));
      const stock = -ERP.glBalance('290000');
      lines.push({ koart: 'S', shkzg: 'S', hkont: '290000', dmbtr: stock, sgtxt: 'Opening stock' }, { koart: 'S', shkzg: 'S', hkont: '150000', dmbtr: 4200000, sgtxt: 'Opening balance' }, { koart: 'S', shkzg: 'S', hkont: '150900', dmbtr: 25000, sgtxt: 'Opening balance' }, { koart: 'S', shkzg: 'H', hkont: '210000', dmbtr: 2000000, sgtxt: 'Opening balance' }, { koart: 'S', shkzg: 'H', hkont: '200000', dmbtr: 5000000, sgtxt: 'Opening balance' });
      const bal = r2(lines.reduce((a, l) => a + (l.shkzg === 'S' ? l.dmbtr : -l.dmbtr), 0));
      lines.push({ koart: 'S', shkzg: 'H', hkont: '200100', dmbtr: bal, sgtxt: 'Opening balance' });
      ERP.postFI({ blart: 'SA', budat: d, bktxt: 'Opening balances', lines });
    });

    /* ----- plan costs for the year ----- */
    const gj = period(now).gjahr;
    const plan = { 1000: { 450400: 240000, 460000: 24000 }, 1100: { 440000: 1100000, 440100: 22000, 450600: 180000 }, 1200: { 440000: 1200000, 440100: 22000, 460000: 120000 }, 2100: { 440000: 1450000, 440100: 22000 }, 3000: { 450000: 960000, 460000: 187000, 450100: 720000, 450200: 180000 }, 3200: { 440000: 1100000, 440100: 22000 }, 4100: { 440000: 620000, 440100: 22000, 400100: 60000 }, 4200: { 440000: 950000, 440100: 22000 }, 5100: { 440000: 880000, 440100: 22000, 450700: 300000, 450300: 240000 }, 5200: { 460000: 119000 } };
    Object.entries(plan).forEach(([kostl, m]) => co.savePlan({ kostl, gjahr: gj, rows: Object.entries(m).map(([kstar, amt]) => ({ kstar, amt })) }));

    /* ----- three months of business ----- */
    const buy = (lifnr, items, t) => {
      const po = at(t[0], () => mm.createPO({ lifnr, ekgrp: 'N01', items: items.map(([matnr, menge, netpr]) => ({ matnr, menge, netpr, eindt: D(t[1]) })) }).ebeln);
      const h = one('EKKO', { EBELN: po });
      while (h.FRGKE === 'B' && t[1] !== undefined) at(t[0], () => mm.releasePO(po, '0' + (h.FRGZU.length + 1)));
      if (t[1] === undefined) return po;
      const g1 = at(t[1], () => mm.goodsMvt({ bwart: '101', xblnr: `DN-${po.slice(-3)}` }, ERP.sel('EKPO', { EBELN: po }).map((p) => ({ ebeln: po, ebelp: p.EBELP, menge: p.MENGE }))));
      if (t[2] !== undefined) at(t[2], (d) => { const s = { ebeln: po, xblnr: `INV-${po.slice(-3)}`, bldat: d, items: mm.toInvoice(po) }; s.gross = mm.invoiceTotals(s).gross; mm.miro(s); });
      return { po, lots: g1.lots };
    };
    const payV = (n, v) => at(n, () => { const its = ERP.openItems('K', v).filter((x) => x.due <= D(n)); if (its.length) ERP.fi.pay({ koart: 'K', partner: v, tcode: 'F-53', picks: its.map((x) => ({ belnr: x.b.BELNR, gjahr: x.b.GJAHR, buzei: x.b.BUZEI, pay: x.amt })) }); });
    const make = (matnr, menge, n, len, scrap) => {
      const a = at(n, () => { const o = pp.createOrder({ matnr, werks: '1100', menge, gltrp: D(n - len) }); pp.release(o); return o; });
      at(n - 1, () => mm.goodsMvt({ bwart: '261' }, ERP.sel('RESB', { AUFNR: a }).filter((r) => !r.RGEKZ).map((r) => ({ matnr: r.MATNR, werks: '1100', lgort: r.LGORT, menge: r.MATNR === 'RM-103' ? r2(r.BDMNG * 1.03) : r.BDMNG, aufnr: a, rsnum: r.RSNUM, rspos: r.RSPOS }))));
      const os = ERP.sel('AFVC', { AUFNR: a });
      os.forEach((o, i) => at(Math.max(n - len, 0), () => { const h = pp.hours(o, menge); pp.confirm({ aufnr: a, vornr: o.VORNR, yield: menge - (scrap || 0), scrap: i ? 0 : scrap || 0, setp: h.SETP, mach: h.MACH, labr: r2(h.LABR * 1.05), pernr: '1002', final: true }); }));
      at(Math.max(n - len, 0), () => { mm.goodsMvt({ bwart: '101' }, [{ aufnr: a, menge: menge - (scrap || 0) }]); pp.teco(a); pp.settle(a); });
      return a;
    };
    const sell = (kunnr, items, n, bill, bstnk) => {
      const v = at(n, () => sd.createOrder({ auart: 'OR', kunnr, bstnk, vdatu: D(n - 2), items: items.map(([matnr, kwmeng, werks]) => ({ matnr, kwmeng, werks })) }).vbeln);
      const d = at(n - 2, () => { const x = sd.createDelivery({ vbeln: v }).vbeln; if (one('LIKP', { VBELN: x }).LVSTK) wm.confirm(wm.pickTO(x)); else sd.pick(x, Object.fromEntries(ERP.sel('LIPS', { VBELN: x }).map((l) => [l.POSNR, l.LFIMG]))); sd.goodsIssue(x); return x; });
      return bill ? at(n - 2, () => sd.bill({ vbeln: d })) : d;
    };
    const payC = (n, k) => at(n, () => { const its = ERP.openItems('D', k); if (its.length) ERP.fi.pay({ koart: 'D', partner: k, tcode: 'F-28', picks: its.map((x) => ({ belnr: x.b.BELNR, gjahr: x.b.GJAHR, buzei: x.b.BUZEI, pay: x.amt })) }); });
    const bill = (n, partner, xblnr, bktxt, hkont, kostl, net) => at(n, (d) => { const t = one('LFA1', { LIFNR: partner }); const tx = ERP.taxLines(net, 'I8', t.REGIO, 'V').reduce((a, x) => a + x.amt, 0); ERP.fi.partnerInvoice({ koart: 'K', partner, xblnr, bktxt, bldat: d, gross: r2(net + tx), mwskz: 'I8', tcode: 'FB60', items: [{ hkont, kostl, dmbtr: net }] }); });

    buy('100001', [['RM-101', 500, 620], ['RM-102', 500, 185]], [92, 84, 82]);
    buy('100002', [['RM-103', 350, 790], ['RM-107', 400, 480]], [90, 83, 81]);
    const q1 = buy('100003', [['RM-105', 1200, 96], ['RM-106', 600, 140]], [88, 80, 78]);
    at(79, () => q1.lots.forEach((l) => { qm.record(l, { '0010': 16.01, '0020': 22.1, '0030': 'A' }); qm.decide(l, 'A'); }));
    make('SF-201', 400, 78, 4);
    make('SF-202', 400, 78, 3);
    make('FG-301', 400, 73, 5, 4);
    sell('200001', [['FG-301', 220]], 66, true, 'KKT/1182');
    bill(65, '100008', 'UPS-7741', 'Electricity', '450000', '3000', 52000);
    bill(64, '100007', 'VS-201', 'Rent of hall 2', '450100', '3000', 60000);
    sell('200002', [['FG-302', 120]], 60, true, 'JA-556');
    payV(51, '100001');
    payV(50, '100002');
    payV(48, '100007');
    payV(48, '100008');
    buy('100001', [['RM-101', 600, 622], ['RM-104', 500, 242]], [46, 38, 36]);
    at(45, () => {
      const n = pm.notify({ qmart: 'M2', equnr: '10000001', qmtxt: 'Spindle bearing noisy, machine stopped', msaus: true, ausvn: D(45), auztv: '09:30', priok: '1' });
      const o = pm.createOrder({ qmnum: n, ops: [{ ltxa1: 'Replace spindle bearing', arbei: 4 }], comps: [{ matnr: 'SP-503', menge: 1 }] });
      pm.release(o);
      mm.goodsMvt({ bwart: '261' }, [{ matnr: 'SP-503', lgort: 'SP01', menge: 1, aufnr: o }]);
      pm.confirm({ aufnr: o, vornr: '0010', hours: 4.5, pernr: '1004' });
      pm.complete({ aufnr: o, ausbs: D(45), auztb: '15:45', cause: 'Lubrication failure' });
      pp.settle(o);
    });
    make('SF-201', 250, 42, 3);
    payC(38, '200001');
    bill(36, '100008', 'UPS-7802', 'Electricity', '450000', '3000', 54500);
    make('SF-202', 350, 35, 3);
    bill(34, '100007', 'VS-214', 'Rent of hall 2', '450100', '3000', 60000);
    make('FG-301', 300, 31, 4);
    buy('100005', [['TG-401', 60, 1150]], [30, 20, 18]);
    sell('200004', [['FG-301', 90], ['TG-401', 20]], 26, true, 'HFC-33');
    sell('200003', [['FG-301', 180, '1200']], 24, true, 'NIP/PO/909');
    payV(20, '100003');
    payV(18, '100007');
    payV(18, '100008');
    buy('100004', [['PK-110', 600, 38]], [16, 10, 9]);
    at(15, () => ERP.fi.journal({ bktxt: 'Bank charges', items: [{ hkont: '470000', shkzg: 'S', dmbtr: 1850, kostl: '1100' }, { hkont: '150000', shkzg: 'H', dmbtr: 1850 }] }));
    at(12, () => ERP.fi.journal({ bktxt: 'Trade fair stall', items: [{ hkont: '450700', shkzg: 'S', dmbtr: 42000, kostl: '5100' }, { hkont: '150000', shkzg: 'H', dmbtr: 42000 }] }));
    bill(7, '100008', 'UPS-7866', 'Electricity', '450000', '3000', 53200);
    bill(5, '100007', 'VS-229', 'Rent of hall 2', '450100', '3000', 60000);

    /* ----- month-end: payroll two months, depreciation up to the month before last ----- */
    const closeMonth = (k, dep) => {
      const m = addMonths(now.slice(0, 8) + '01', -k).slice(0, 7);
      db.today = monthEnd(m + '-01');
      hr.control('R');
      hr.payroll({ month: m });
      hr.control('X');
      hr.postFI(m);
      const net = -ERP.glBalance('240000');
      ERP.fi.journal({ bktxt: `Salaries ${m}`, items: [{ hkont: '240000', shkzg: 'S', dmbtr: net }, { hkont: '150000', shkzg: 'H', dmbtr: net }] });
      if (dep) { const p = period(m + '-01'); aa.depRun({ gjahr: p.gjahr, monat: p.monat }); }
    };
    closeMonth(2, true);
    closeMonth(1, false);

    /* ----- open work waiting for you ----- */
    at(4, () => {
      buy('100001', [['RM-101', 300, 625]], [4]);
      mm.createPR({ items: [{ matnr: 'TG-401', menge: 40, lfdat: addDays(now, 12), ekgrp: 'N02' }] });
    });
    buy('100003', [['RM-105', 1000, 97]], [3]);
    buy('100003', [['RM-106', 400, 141]], [6, 1]);
    at(2, () => {
      pm.notify({ qmart: 'M2', equnr: '10000004', qmtxt: 'Compressor losing pressure', priok: '2', ausvn: D(2), auztv: '11:00' });
      const p = pm.createPlan({ equnr: '10000001', wptxt: 'Monthly lathe service', zykl: 30, start: D(20), arbei: 2, matnr: 'SP-502', menge: 2 });
      pm.schedule(p);
      sd.createOrder({ auart: 'OR', kunnr: '200003', bstnk: 'NIP/PO/931', vdatu: addDays(now, 14), items: [{ matnr: 'FG-302', kwmeng: 150 }] });
      sd.createOrder({ auart: 'OR', kunnr: '200001', bstnk: 'KKT/1240', vdatu: now, items: [{ matnr: 'FG-301', kwmeng: 40 }] });
      pp.savePIR({ matnr: 'FG-301', werks: '1100', rows: [1, 2, 3].map((k) => ({ pdatu: addMonths(now.slice(0, 8) + '01', k), plnmg: 250 })) });
      pp.mrp({ werks: '1100' });
    });
    db.today = '';
    db.user = 'LEARNER';
  };
})(typeof window !== 'undefined' ? window : globalThis);
