/* Abhyas ERP - data dictionary: what each table and field holds, in plain words */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  const D = `T001|Company codes|FI
T001W|Plants|MM
T001L|Storage locations|MM
T001B|Open posting periods|FI
T024|Purchasing groups|MM
T024E|Purchasing organisations|MM
TVKO|Sales organisations|SD
TVTW|Distribution channels|SD
TSPA|Divisions|SD
TVST|Shipping points|SD
TKA01|Controlling areas|CO
TKA3A|Default cost centre per cost element|CO
T134|Material types|MM
T023|Material groups|MM
T006|Units of measure|MM
T052|Payment terms|FI
T007A|Tax codes|FI
T156|Movement types|MM
T157E|Reasons for movements|MM
T030|Automatic account determination for stock postings|MM
C001|Revenue account determination|SD
T320|Which storage locations are bin managed|WM
T300|Warehouse numbers|WM
T301|Storage types|WM
T569V|Payroll control record|HR
T811C|Allocation cycles|CO
SKA1|G/L account master|FI
BUT000|Business partner, general data|MM
BUT100|Business partner roles|MM
LFA1|Vendor, general data|MM
LFB1|Vendor, company code data|FI
KNA1|Customer, general data|SD
KNB1|Customer, company code data|FI
KNVV|Customer, sales data|SD
KNKK|Customer credit limits|SD
KNB5|Customer dunning data|FI
MARA|Material, general data|MM
MAKT|Material descriptions|MM
MARC|Material, plant data|MM
MARD|Stock per storage location|MM
MBEW|Material valuation: price, quantity, value|MM
MVKE|Material, sales data|SD
EINE|Purchasing info records|MM
EBAN|Purchase requisitions|MM
EKKO|Purchase order headers|MM
EKPO|Purchase order items|MM
EKBE|Purchase order history|MM
MKPF|Material document headers|MM
MSEG|Material document items|MM
RBKP|Invoice receipt headers|MM
RSEG|Invoice receipt items|MM
RESB|Reservations and order components|PP
IKPF|Physical inventory headers|MM
ISEG|Physical inventory items|MM
BKPF|Accounting document headers|FI
BSEG|Accounting document lines|FI
REGUH|Payments made by the payment run|FI
ANKA|Asset classes|AA
ANLA|Asset master|AA
ANLB|Depreciation terms|AA
ANEP|Asset line items|AA
ANLP|Depreciation per period|AA
CSKS|Cost centres|CO
CEPC|Profit centres|CO
COST|Activity prices|CO
COSP|Planned costs per period|CO
COEP|Controlling line items|CO
CE11000|Profitability line items|CO
KEKO|Cost estimate headers|CO
CKIS|Cost estimate items|CO
AUFK|Orders of every kind|PP
AFKO|Production order headers|PP
AFPO|Production order items|PP
AFVC|Order operations|PP
AFRU|Confirmations|PP
AFIH|Maintenance order headers|PM
MAST|Material to BOM link|PP
STKO|BOM headers|PP
STPO|BOM items|PP
MAPL|Material to routing or inspection plan link|PP
PLKO|Routing and inspection plan headers|PP
PLPO|Routing operations|PP
PLMK|Inspection plan characteristics|QM
CRHD|Work centres|PP
PBED|Forecast quantities|PP
PLAF|Planned orders|PP
MDTB|MRP exception messages|PP
QALS|Inspection lots|QM
QAMR|Inspection results|QM
QAVE|Usage decisions|QM
QMEL|Notifications, quality and maintenance|PM
IFLOT|Functional locations|PM
EQUI|Equipment|PM
IMRG|Measurement documents|PM
MPLA|Maintenance plans|PM
MHIS|Maintenance plan calls|PM
KONP|Condition records|SD
KONV|Conditions in sales documents|SD
VBAK|Sales document headers|SD
VBAP|Sales document items|SD
VBFA|Sales document flow|SD
LIKP|Delivery headers|SD
LIPS|Delivery items|SD
VBRK|Billing headers|SD
VBRP|Billing items|SD
LAGP|Storage bins|WM
LQUA|Quants: what lies in which bin|WM
LTBK|Transfer requirements|WM
LTAK|Transfer order headers|WM
LTAP|Transfer order items|WM
PROJ|Projects|PS
PRPS|WBS elements|PS
HRP1000|Organisational units and positions|HR
PA0000|Infotype: actions|HR
PA0001|Infotype: organisational assignment|HR
PA0002|Infotype: personal data|HR
PA0006|Infotype: address|HR
PA0007|Infotype: planned working time|HR
PA0008|Infotype: basic pay|HR
PA0009|Infotype: bank details|HR
PA2001|Infotype: absences|HR
PA2006|Infotype: absence quotas|HR
HRPY_RGDIR|Payroll results directory|HR
RT|Payroll results table (wage types)|HR
CATSDB|Time sheet entries|HR
USR02|Users|SYS
AGR_DEFINE|Roles|SYS
AGR_USERS|Roles assigned to users|SYS
TBTCO|Background jobs|SYS`.split('\n').map((l) => l.split('|'));
  const V = {
    ACDOCA: ['Universal journal (view over BKPF, BSEG)', 'FI', () => ERP.T('BSEG').map((b) => { const h = ERP.one('BKPF', { BELNR: b.BELNR, GJAHR: b.GJAHR }); const s = b.SHKZG === 'S' ? 1 : -1; return { RLDNR: '0L', RBUKRS: b.BUKRS, GJAHR: b.GJAHR, BELNR: b.BELNR, DOCLN: ERP.pad(b.BUZEI, 6), BUDAT: h.BUDAT, POPER: h.MONAT, BLART: h.BLART, RACCT: b.HKONT, HSL: s * b.DMBTR, MSL: s * b.MENGE, RCNTR: b.KOSTL, PRCTR: b.PRCTR, AUFNR: b.AUFNR, MATNR: b.MATNR, WERKS: b.WERKS, KUNNR: b.KUNNR, LIFNR: b.LIFNR, ANLN1: b.ANLN1, AUGBL: b.AUGBL, SGTXT: b.SGTXT }; })],
    MATDOC: ['Material documents in one table (view over MKPF, MSEG)', 'MM', () => ERP.T('MSEG').map((m) => ({ ...m, BUDAT: ERP.one('MKPF', { MBLNR: m.MBLNR, MJAHR: m.MJAHR }).BUDAT }))],
    BSIK: ['Open vendor items (view)', 'FI', () => ERP.sel('BSEG', (b) => b.KOART === 'K' && !b.AUGBL)], BSAK: ['Cleared vendor items (view)', 'FI', () => ERP.sel('BSEG', (b) => b.KOART === 'K' && b.AUGBL)],
    BSID: ['Open customer items (view)', 'FI', () => ERP.sel('BSEG', (b) => b.KOART === 'D' && !b.AUGBL)], BSAD: ['Cleared customer items (view)', 'FI', () => ERP.sel('BSEG', (b) => b.KOART === 'D' && b.AUGBL)],
    EKET: ['Purchase order schedule lines (view)', 'MM', () => ERP.T('EKPO').map((p) => ({ EBELN: p.EBELN, EBELP: p.EBELP, ETENR: '1', EINDT: p.EINDT, MENGE: p.MENGE, WEMNG: ERP.mm.poItem(p.EBELN, p.EBELP).gr }))],
    EKKN: ['Purchase order account assignment (view)', 'MM', () => ERP.sel('EKPO', (p) => p.KNTTP).map((p) => ({ EBELN: p.EBELN, EBELP: p.EBELP, ZEKKN: '1', SAKTO: p.SAKTO, KOSTL: p.KOSTL, AUFNR: p.AUFNR, PS_PSP_PNR: p.PS_PSP_PNR, ANLN1: p.ANLN1 }))],
    VBEP: ['Sales order schedule lines (view)', 'SD', () => ERP.T('VBAP').map((p) => ({ VBELN: p.VBELN, POSNR: p.POSNR, ETENR: '1', EDATU: p.EDATU, WMENG: p.KWMENG, BMENG: p.BMENG }))],
    PRCD_ELEMENTS: ['Conditions, the S/4 successor of KONV (view)', 'SD', () => ERP.T('KONV')], CSKB: ['Cost elements (view)', 'CO', () => ERP.sel('SKA1', (a) => a.KATYP).map((a) => ({ KOKRS: '1000', KSTAR: a.SAKNR, KATYP: a.KATYP, KTEXT: a.TXT50 }))],
    TSTC: ['Transaction codes (view)', 'SYS', () => Object.values(ERP.tx).map((t) => ({ TCODE: t.tc, TTEXT: t.title, APPL: t.mod }))],
  };
  ERP.tabInfo = (n) => { const x = D.find((d) => d[0] === n); return x ? { n, d: x[1], m: x[2] } : V[n] ? { n, d: V[n][0], m: V[n][1], view: true } : null; };
  ERP.tabRows = (n) => (V[n] ? V[n][2]() : ERP.T(n));
  ERP.tables = () => [...D.map((d) => ({ n: d[0], d: d[1], m: d[2], c: (ERP.db.T[d[0]] || []).length })), ...Object.entries(V).map(([n, v]) => ({ n, d: v[0], m: v[1], c: v[2]().length }))].sort((a, b) => (a.n < b.n ? -1 : 1));

  const FD = `BUKRS|Company code;WERKS|Plant;LGORT|Storage location;MATNR|Material;MAKTX|Description;MEINS|Base unit;MENGE|Quantity;DMBTR|Amount in local currency;WRBTR|Amount in document currency;SHKZG|Debit (S) or credit (H);BELNR|Document number;GJAHR|Fiscal year;BUZEI|Line item;BUDAT|Posting date;BLDAT|Document date;BLART|Document type;BSCHL|Posting key;KOART|Account type: S G/L, K vendor, D customer, A asset, M material;HKONT|G/L account;LIFNR|Vendor;KUNNR|Customer;KOSTL|Cost centre;AUFNR|Order;PRCTR|Profit centre;PS_PSP_PNR|WBS element;AUGBL|Clearing document;AUGDT|Clearing date;ZTERM|Payment terms;ZFBDT|Baseline date for payment;ZLSPR|Payment block;MWSKZ|Tax code;SGTXT|Line text;XBLNR|Reference;BKTXT|Header text;USNAM|User;TCODE|Transaction code;STBLG|Reversal document;AWTYP|Source of the document;AWKEY|Key of the source document;WAERS|Currency;MONAT|Period;
EBELN|Purchase order;EBELP|Item;BSTYP|Category: F order, A request for quotation;BSART|Document type;EKORG|Purchasing organisation;EKGRP|Purchasing group;BEDAT|Order date;FRGKE|Release status: B blocked, R released;FRGZU|Release codes set;FRGSX|Release strategy;RLWRT|Value checked for release;TXZ01|Short text;NETPR|Net price;NETWR|Net value;PEINH|Price unit;EINDT|Delivery date;KNTTP|Account assignment: K cost centre, F order, P project, A asset;SAKTO|G/L account;ELIKZ|Delivery completed;EREKZ|Final invoice;LOEKZ|Deletion flag;BANFN|Requisition;BNFPO|Requisition item;BSMNG|Quantity ordered;ESTKZ|Created by: B MRP, R person;VGABE|History category: 1 receipt, 2 invoice;
MBLNR|Material document;MJAHR|Year;ZEILE|Line;BWART|Movement type;INSMK|Stock type: X inspection, S blocked;LABST|Unrestricted stock;INSME|Stock in inspection;SPEME|Blocked stock;BWKEY|Valuation area;BKLAS|Valuation class;VPRSV|Price control: S standard, V moving average;VERPR|Moving average price;STPRS|Standard price;LBKUM|Total valuated stock;SALK3|Total stock value;MTART|Material type;MATKL|Material group;DISMM|MRP type;DISLS|Lot size procedure;BSTFE|Fixed lot size;MINBE|Reorder point;EISBE|Safety stock;PLIFZ|Planned delivery days;DZEIT|In-house production days;BESKZ|Procurement: E made, F bought;STRGR|Planning strategy;QMATV|Inspect at goods receipt;RGEKZ|Backflush;
VBELN|Sales document;POSNR|Item;AUART|Order type;VBTYP|Document category;VKORG|Sales organisation;VTWEG|Distribution channel;SPART|Division;BSTNK|Customer reference;VDATU|Requested delivery date;CMGST|Credit status: A passed, B blocked, D released;KWMENG|Order quantity;EDATU|Confirmed date;BMENG|Confirmed quantity;WAVWR|Cost;PSTYV|Item category;VGBEL|Reference document;VGPOS|Reference item;LFIMG|Delivery quantity;PIKMG|Picked quantity;WADAT|Planned goods issue;WADAT_IST|Actual goods issue;KOSTK|Picking status;WBSTK|Goods issue status;FKSTK|Billing status;LVSTK|Warehouse status;FKART|Billing type;FKDAT|Billing date;KUNRG|Payer;MWSBK|Tax amount;KSCHL|Condition type;KBETR|Rate;KWERT|Condition value;KAWRT|Condition base;KNUMV|Condition document;KLIMK|Credit limit;ABGRU|Rejection reason;
OBJNR|Object: KS cost centre, OR order, PR project, EO profitability;KSTAR|Cost element;WKGBTR|Value in controlling area currency;MBGBTR|Quantity;PERIO|Period;VRGNG|Business transaction;PAROB|Partner object;REFBN|FI document;AUTYP|Order category: 1 internal, 10 production, 30 maintenance;STAT|Status;GAMNG|Order quantity;GSTRP|Start date;GLTRP|Finish date;PSMNG|Planned quantity;WEMNG|Delivered quantity;BDMNG|Required quantity;ENMNG|Withdrawn quantity;RSNUM|Reservation;VORNR|Operation;ARBPL|Work centre;LMNGA|Yield;XMNGA|Scrap;IDNRK|Component;STLNR|BOM number;AUSCH|Scrap percent;PLNUM|Planned order;GSMNG|Planned order quantity;PSTTR|Planned start;PEDTR|Planned finish;PRUEFLOS|Inspection lot;LOSMENGE|Lot quantity;VCODE|Usage decision;QMNUM|Notification;QMART|Notification type;QMTXT|Description;EQUNR|Equipment;TPLNR|Functional location;MSAUS|Breakdown;POSID|WBS element;PSPID|Project;BUDGET|Budget;ANLN1|Asset;ANLKL|Asset class;AKTIV|Capitalised on;NDJAR|Useful life in years;ANBTR|Amount;NAFAZ|Depreciation posted;PERNR|Personnel number;BEGDA|Valid from;ENDDA|Valid to;LGART|Wage type;BETRG|Amount;LGNUM|Warehouse number;LGTYP|Storage type;LGPLA|Storage bin;LQNUM|Quant;GESME|Total quantity;AUSME|Reserved for picking;TANUM|Transfer order;TBNUM|Transfer requirement;SAKNR|G/L account;TXT50|Account name;XBILK|Balance sheet account;MITKZ|Reconciliation account for;KATYP|Cost element category;NAME1|Name;ORT01|City;REGIO|State;AKONT|Reconciliation account;KTOSL|Transaction key;KOMOK|Account modifier;KONTS|G/L account`.replace(/\n/g, '').split(';').map((x) => x.split('|'));
  const M = Object.fromEntries(FD);
  ERP.fieldText = (f) => M[f] || '';
})(window);
