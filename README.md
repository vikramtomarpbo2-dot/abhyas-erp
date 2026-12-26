# Abhyas ERP

**Practise SAP-style business processes and T-codes in your browser. No server, no account, no cost.**

Open it: **https://vikramtomarpbo2-dot.github.io/abhyas-erp/**

*Abhyas* (अभ्यास) is Hindi for practice. You run Jalvega Pumps Ltd, an invented pump factory. You buy castings, build pumps, sell them, pay people, repair machines and close the month. Every posting is real inside the simulator: stock is valued, journals balance, orders settle.

![The floor plan: every room is a module](docs/home.png)

## What you can do

| Module | Processes | T-codes to try, for example |
|---|---|---|
| MM | Request, order, release, receive, invoice check, stock count | ME51N, ME21N, ME29N, MIGO, MIRO, MRBR, MB52, MI01 |
| SD | Quote, order, pricing, credit check, delivery, billing, returns | VA01, VK11, VKM3, VL01N, VL02N, VF01 |
| FI | Journals, payables, receivables, payment run, dunning, closing | FB50, FB60, F110, F-28, FBL1N, OB52, F.01 |
| CO | Cost centres, internal orders, settlement, product costing | KS01, KP06, KB11N, KSU5, KO88, CK11N, KE30 |
| AA | Buy, depreciate and retire assets | AS01, F-90, AW01N, AFAB, ABAVN |
| PP | BOM, routing, forecast, MRP, production orders, variances | CS01, MD61, MD01N, MD04, CO01, CO11N, KKS2 |
| QM | Inspection plans, results, usage decision, complaints | QP01, QA32, QE51N, QA11, QM01 |
| PM | Notifications, orders, preventive plans, reliability | IW21, IW31, IW41, IP10, IP30, MCJB |
| WM | Bins, putaway, picking, transfer orders | LT03, LT06, LT12, LX03, LS24 |
| PS | WBS, budget control, commitments, settlement to an asset | CJ20N, CJ30, CN41N, CJ88 |
| HR | Organisation, hiring, absences, payroll and its posting | PPOME, PA40, PA61, PA03, PC00_M40_CALC |
| System | Data browser, dictionary, customizing, roles, ABAP pad | SE16N, SE11, SPRO, OBYC, SU01, SE38 |

* **184 working transactions** and more than 200 further T-codes explained
* **25 guided missions.** A coach tells you what to do and why, and notices when the posting is done
* **What the system did.** After each posting you see the documents, the T-accounts, the stock change and the tables written
* **80 interview questions** with explanations
* **ABAP practice pad** that runs a teaching subset of the language on the live tables
* Works on a phone, offline after the first visit, in light and dark

![After a goods receipt: documents, T-accounts, stock and tables](docs/posting.png)

![On a phone](docs/phone.png)

## Run it yourself

Download the repository and open `index.html`. There is nothing to build or install.

Your practice data is stored in your browser only. The menu lets you save a copy, load it on another device, or start the company again.

## Publish a change

The site is served from the `gh-pages` branch, which is a copy of `main`. After committing to `main`:

```
git push origin main main:gh-pages
```

## Tests

```
node tests/engine.test.js
```

The tests play complete business processes and check after each one that the trial balance is zero, stock value equals the stock accounts, open items equal the reconciliation accounts, bin stock equals inventory and the asset register equals the balance sheet.

## How the code is organised

| File | Content |
|---|---|
| `js/core.js` | Tables, all-or-nothing postings with rollback, number ranges, FI and CO documents |
| `js/logic-*.js` | Business logic per area, no screens |
| `js/seed.js` | The practice company. Its history is created by running the real logic on past dates |
| `js/ui.js`, `js/tx-*.js` | Interface kit and transactions |
| `js/learn.js`, `js/library.js` | Module guides, missions, T-code list, quiz |
| `js/abap.js`, `js/dict.js` | ABAP pad and data dictionary |
| `js/app.js` | Navigation, floor plan, coach |

## Limits

One company code, two plants, one currency. No batches, foreign currency, parallel ledgers or stock transfer orders. Tax and payroll rates are simplified for training and must not be used for real calculations. Screens are designed for learning and look different from the real system. T-codes, table and field names, movement types and posting logic follow it.

## Legal

Independent learning project, not affiliated with or endorsed by SAP SE. SAP, S/4HANA and ABAP are trademarks of SAP SE. The project contains no SAP software, screens or documentation. Company, people and figures are invented.

Code: MIT licence. Third-party parts: see [THIRD_PARTY.md](THIRD_PARTY.md).
