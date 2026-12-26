/* Abhyas ERP - reference list of further T-codes, and the interview quiz */
(function (g) {
  'use strict';
  const ERP = g.ERP;
  /* Codes you will meet at work that are not built here as screens. CODE|module|what it is for */
  ERP.ref = `ME31K|MM|Create a contract with a vendor
ME31L|MM|Create a scheduling agreement
ME38|MM|Maintain delivery schedule of a scheduling agreement
ME54N|MM|Release a purchase requisition
ME55|MM|Release many requisitions at once
ME59N|MM|Turn requisitions into purchase orders automatically
ME01|MM|Maintain the source list: allowed vendors per material
ME56|MM|Assign a source of supply to requisitions
ME61|MM|Maintain vendor evaluation scores
ME65|MM|Compare evaluated vendors
ME9F|MM|Print or send purchase orders
ME80FN|MM|General analysis of purchasing documents
ML81N|MM|Enter and accept services performed
MIR7|MM|Park an incoming invoice
MRRL|MM|Settle goods receipts without an invoice
MR11|MM|Clear small leftovers on the GR/IR account
MMPV|MM|Open the next period for material postings
MM17|MM|Change many material masters at once
MMAM|MM|Change the material type
MSC1N|MM|Create a batch
MB21|MM|Create a reservation
MB1A|MM|Older screen for goods issue, replaced by MIGO
MB1B|MM|Older screen for transfer posting, replaced by MIGO
MB1C|MM|Older screen for other goods receipts, replaced by MIGO
MB5B|MM|Stock of a material on a past date
MB5T|MM|Stock in transit between plants
MIBC|MM|ABC analysis for cycle counting
MC.9|MM|Stock analysis with key figures
XK02|MM|Change a vendor, older screen
MK01|MM|Create a vendor in purchasing, older screen
VA11|SD|Create an inquiry
VA31|SD|Create a customer scheduling agreement
VA41|SD|Create a customer contract
VL10B|SD|Purchase orders due for delivery, for stock transfer orders
VL31N|SD|Create an inbound delivery
VT01N|SD|Create a shipment
VF31|SD|Print or send billing documents
VKM4|SD|All sales documents with credit status
V.15|SD|Display backorders
V_RA|SD|Reschedule backorders by hand
VB01|SD|Create a listing or exclusion
XD02|SD|Change a customer, older screen
VD03|SD|Display a customer in sales, older screen
VOV8|SD|Configure sales document types
VOV4|SD|Configure item category determination
VTAA|SD|Copy control from order to order
VTLA|SD|Copy control from order to delivery
VTFL|SD|Copy control from delivery to billing
V/06|SD|Configure condition types
V/07|SD|Configure access sequences
V/08|SD|Configure pricing procedures
OVKK|SD|Assign pricing procedures
VOFA|SD|Configure billing types
NACE|SD|Configure output such as order confirmations
F-03|FI|Clear a G/L account
F-32|FI|Clear a customer account
F-44|FI|Clear a vendor account
F-47|FI|Request a down payment to a vendor
F-48|FI|Post a vendor down payment
F-29|FI|Post a customer down payment
F-54|FI|Clear a vendor down payment
F.13|FI|Clear open items automatically
FAGL_FC_VAL|FI|Valuate open items in foreign currency
FBRA|FI|Reset a clearing
FB02|FI|Change a document (text, payment terms, block)
FV50|FI|Park a G/L journal
FV60|FI|Park a vendor invoice
FBD1|FI|Create a recurring entry
F.14|FI|Run recurring entries
FBCJ|FI|Cash journal
FF67|FI|Enter a bank statement by hand
FF_5|FI|Import an electronic bank statement
FEBAN|FI|Process bank statement items
FCH5|FI|Create cheque information
FI12|FI|House banks
FBZP|FI|Configure the payment programme
F.27|FI|Print account statements for customers and vendors
FAGLGVTR|FI|Carry G/L balances into the new year
OBY6|FI|Global data of a company code
OB13|FI|Chart of accounts
OB29|FI|Fiscal year variants
OBA7|FI|Document types
OBB8|FI|Payment terms
AS02|AA|Change an asset
AS91|AA|Take over an old asset with its values
ABZON|AA|Post an asset acquisition against a clearing account
ABUMN|AA|Transfer an asset inside the company code
F-92|AA|Sell an asset to a customer
ABZU|AA|Write up the value of an asset
AIAB|AA|Distribute capital work in progress to assets
AIBU|AA|Settle capital work in progress
AJRW|AA|Open the new fiscal year for assets
AJAB|AA|Close the fiscal year for assets
OAOA|AA|Define asset classes
OADB|AA|Define depreciation areas
AO90|AA|Account determination for assets
KSV5|CO|Distribution: shares costs under their original cost element
KSU1|CO|Create an assessment cycle
KSPI|CO|Calculate activity prices
KSBT|CO|Report of activity prices
KB31N|CO|Enter statistical key figures
KOB1|CO|Actual line items of orders
KO8G|CO|Settle many orders at once
KGI2|CO|Overhead calculation for one order
KKAX|CO|Work in process for one order
KKS1|CO|Variances for many orders
CK40N|CO|Costing run for a whole plant
CKMLCP|CO|Actual costing with the material ledger
KE24|CO|Line items of profitability analysis
KE21N|CO|Enter a line item in profitability analysis
KE5Z|CO|Line items of profit centre accounting
OKP1|CO|Lock periods in Controlling
OKKP|CO|Maintain the controlling area
MD03|PP|MRP for a single level
MD06|PP|Collective display of MRP lists
MD07|PP|Collective display of stock/requirements lists
MD11|PP|Create a planned order by hand
MD12|PP|Change or firm a planned order
MD20|PP|Create a planning file entry
MD4C|PP|Order report over several levels
CO05N|PP|Release many production orders
CO13|PP|Cancel a confirmation
CO24|PP|List of missing parts
COGI|PP|Repair failed automatic goods movements
COHV|PP|Mass processing of production orders
MF50|PP|Planning table for repetitive manufacturing
MFBF|PP|Backflush in repetitive manufacturing
C223|PP|Production versions
COR1|PP|Create a process order
C201|PP|Create a master recipe
CM21|PP|Capacity levelling on a planning board
CM25|PP|Capacity levelling with variable profile
MC87|PP|Flexible planning
PK13N|PP|Kanban board
QS21|QM|Create a master inspection characteristic
QDV1|QM|Create a sampling procedure
QI01|QM|Quality info record for a vendor and material
QA12|QM|Change a usage decision
QE71|QM|Record results in a table
QC21|QM|Quality certificate for an inspection lot
QM02|QM|Change a quality notification
CWBQM|QM|Engineering workbench for inspection plans
IH06|PM|List of functional locations
IH08|PM|List of equipment
IA05|PM|General maintenance task list
IA01|PM|Task list for one equipment
IB01|PM|Bill of material for equipment
IK01|PM|Create a measuring point
IW34|PM|Create an order for a notification
IW37N|PM|List of orders and operations
IW42|PM|Overall completion confirmation
IW45|PM|Cancel a maintenance confirmation
IP11|PM|Maintenance strategies
IP24|PM|Overview of scheduled maintenance
MCI7|PM|Breakdown analysis with key figures
CN21|PS|Create a network
CN22|PS|Change a network
CN25|PS|Confirm a network activity
CJ40|PS|Overall planning of project cost
CJR2|PS|Plan project cost per cost element
CJ32|PS|Release budget
CNE5|PS|Calculate project progress
CJIC|PS|Maintain settlement rules from line items
PROMAN|PS|Follow procurement for a project
LT10|WM|Move stock from a list
LT0G|WM|Return picked goods to stock
LI01N|WM|Create a bin inventory document
LI11N|WM|Enter a bin count
LI20|WM|Clear bin inventory differences
LM00|WM|Mobile menu for handheld scanners
VL32N|WM|Change an inbound delivery
HU02|WM|Create a handling unit
/SCWM/MON|WM|Monitor of Extended Warehouse Management
/SCWM/PRDO|WM|Outbound deliveries in Extended Warehouse Management
PA10|HR|Personnel file with all infotypes
PA70|HR|Enter the same infotype for many employees
PO10|HR|Maintain an organisational unit
PO13|HR|Maintain a position
PT01|HR|Create a work schedule
PT60|HR|Time evaluation
PTMW|HR|Workplace of the time administrator
PC00_M40_F16|HR|Form 16 for India
PC_PAYRESULT|HR|Look into stored payroll results
PU03|HR|Change the payroll status of an employee
PE01|HR|Payroll schemas
PE02|HR|Payroll rules
PE03|HR|Features that control defaults
PR05|HR|Travel expenses
SE37|SYS|Function modules
SE24|SYS|Classes
SE51|SYS|Screen painter
SE91|SYS|Message classes
SE09|SYS|Transport requests
STMS|SYS|Transport management
SE18|SYS|Business add-in definitions
SE19|SYS|Business add-in implementations
CMOD|SYS|Enhancement projects
SMARTFORMS|SYS|Print forms
SM30|SYS|Maintain a configuration table
SQVI|SYS|Quick list without programming
SQ01|SYS|Queries
LSMW|SYS|Data migration tool in older releases
LTMC|SYS|Migration cockpit in S/4HANA
SHDB|SYS|Record a transaction for batch input
SM35|SYS|Batch input sessions
SM36|SYS|Schedule a background job
ST22|SYS|Analyse short dumps
ST05|SYS|Trace database access
SAT|SYS|Measure the run time of a program
SM12|SYS|Display and release locks
SM13|SYS|Failed updates
SM21|SYS|System log
SM50|SYS|Work processes
SM59|SYS|Connections to other systems
SP01|SYS|Print spool
AL11|SYS|Files on the application server
SCC4|SYS|Client settings
SUIM|SYS|Reports on users and authorisations
SU24|SYS|Default authorisations of a transaction
WE02|SYS|Display IDocs
WE19|SYS|Test tool for IDocs
WE20|SYS|Partner profiles
BD87|SYS|Reprocess IDocs`.split('\n').map((l) => { const [c, m, ...t] = l.split('|'); return { c, m, t: t.join('|') }; }).filter((r) => !ERP.find(r.c));

  /* module, question, right answer, three wrong ones, explanation */
  ERP.quiz = [
    ['MM', 'What does the three-way match compare?', 'Purchase order, goods receipt and invoice', 'Requisition, quotation and purchase order', 'Contract, delivery note and payment', 'Vendor, material and price list', 'If quantity or price differ beyond tolerance, the invoice is posted but blocked for payment.'],
    ['MM', 'Goods for a purchase order arrive. Which movement type do you post?', '101', '201', '261', '561', '201 is an issue to a cost centre, 261 an issue to an order and 561 the initial stock entry.'],
    ['MM', 'What sits on the GR/IR clearing account?', 'Goods received but not yet invoiced', 'Invoices already paid but not cleared', 'Stock reserved for production orders', 'Discounts granted by vendors', 'It fills at goods receipt and empties at invoice receipt.'],
    ['MM', 'A material has price control V. You receive goods at a higher price. What happens?', 'The average price in the material master goes up', 'The difference is posted to price differences', 'The goods receipt is refused', 'Only the last receipt gets the new price', 'With standard price S the difference would go to the price difference account instead.'],
    ['MM', 'Which transaction key in automatic account determination stands for the stock account?', 'BSX', 'WRX', 'PRD', 'GBB', 'WRX is GR/IR clearing, PRD price differences, GBB the offsetting entry.'],
    ['MM', 'What is the difference between movement types 102 and 122?', '102 cancels a receipt, 122 returns goods to the vendor', '102 returns goods to the vendor, 122 cancels a receipt', '102 is for stock, 122 for services', '102 blocks stock, 122 releases it', 'After 122 the vendor owes a replacement, and a reason must be entered.'],
    ['MM', 'Which table holds the purchase order history?', 'EKBE', 'EKKO', 'EKPO', 'EBAN', 'EKKO is the header, EKPO the items, EBAN the requisitions.'],
    ['MM', 'You order a service for a cost centre. What is needed in the item?', 'Account assignment category K and a cost centre', 'A storage location and a batch', 'Movement type 201', 'A sales organisation', 'Without account assignment the item would be meant for stock.'],
    ['SD', 'At which step is cost of goods sold posted?', 'Post goods issue', 'Saving the sales order', 'Creating the delivery', 'Creating the invoice', 'The invoice posts revenue, the goods issue posts the cost.'],
    ['SD', 'Which table lets you follow a sales order to its delivery and invoice?', 'VBFA', 'VBAK', 'LIKP', 'KONV', 'VBFA stores each pair of preceding and following document.'],
    ['SD', 'Pricing finds two records for a condition type: one for the customer and material, one for the material only. Which one wins?', 'The one for customer and material', 'The one for the material only', 'The one created last', 'The cheaper one', 'The access sequence goes from specific to general and stops at the first hit.'],
    ['SD', 'A sales order is blocked by the credit check. What can you not do?', 'Create the delivery', 'Display the order', 'Change the customer reference', 'Print the order confirmation', 'It can be released in VKM3 or VKM1.'],
    ['SD', 'What does available to promise look at?', 'Stock, firm receipts and quantities already promised', 'Only the stock in the warehouse today', 'The forecast of the next month', 'The credit limit of the customer', 'If the date cannot be met, a later one is proposed.'],
    ['SD', 'A credit memo request is billed. What is the billing based on?', 'The sales document', 'The outbound delivery', 'The goods receipt', 'The incoming payment', 'Nothing is shipped, so billing is order-related and not delivery-related.'],
    ['SD', 'Which three elements make up a sales area?', 'Sales organisation, distribution channel, division', 'Company code, plant, storage location', 'Sales office, sales group, customer', 'Shipping point, route, plant', 'Customer sales data and prices can differ per sales area.'],
    ['SD', 'Which movement type does a goods issue for a customer delivery use?', '601', '261', '301', '122', '261 is for orders, 301 between plants, 122 back to a vendor.'],
    ['FI', 'Which three pieces identify an accounting document?', 'Company code, document number, fiscal year', 'Plant, document number, user', 'Client, posting date, amount', 'Ledger, period, document type', 'Document numbers can repeat in the next year.'],
    ['FI', 'Why can you not post directly to the trade payables account?', 'It is a reconciliation account fed by the vendor accounts', 'It belongs to Controlling', 'It is a P&L account', 'It has no currency', 'You post to the vendor, and the G/L account follows automatically.'],
    ['FI', 'What is the right order in an automatic payment run?', 'Parameters, proposal, payment run', 'Payment run, proposal, parameters', 'Proposal, clearing, parameters', 'Invoice, payment run, proposal', 'The proposal is where you check exceptions and blocks.'],
    ['FI', 'The company uses fiscal year variant V3. Which month is period 9?', 'December', 'September', 'January', 'June', 'V3 starts in April, so April is 1 and December is 9.'],
    ['FI', 'An electricity bill arrives without a purchase order. Which transaction fits?', 'FB60', 'MIRO', 'MIGO', 'VF01', 'MIRO is for invoices that refer to a purchase order.'],
    ['FI', 'What are periods 13 to 16 for?', 'Year-end adjustments', 'The next fiscal year', 'Tax returns of each quarter', 'Blocked documents', 'They belong to the last month of the year but can be shown separately.'],
    ['FI', 'How do you correct a posted journal with a wrong amount?', 'Reverse it and post the right one', 'Delete it and post again', 'Change the amount in FB02', 'Change the table entry', 'FB02 changes only texts and a few payment fields.'],
    ['FI', 'What is new about table ACDOCA in S/4HANA?', 'It holds finance and controlling lines in one table', 'It stores only customer items', 'It replaces the material master', 'It keeps deleted documents', 'It is called the universal journal.'],
    ['CO', 'What is the difference between assessment and distribution?', 'Assessment uses a secondary cost element, distribution keeps the original ones', 'Assessment is for plan data only', 'Distribution posts to FI, assessment does not', 'There is no difference', 'With assessment the receiver sees one line and not the original costs.'],
    ['CO', 'When do you use an internal order and not a cost centre?', 'For a job with a beginning and an end', 'For a department', 'For a product line', 'For a legal entity', 'Trade fairs, campaigns and small projects are typical.'],
    ['CO', 'You post an expense without a cost object. What usually happens?', 'The system asks for one with an error message', 'The posting goes to the head office', 'Controlling ignores the amount', 'The document is parked', 'A default can be maintained per cost element.'],
    ['CO', 'What does KB11N change?', 'The cost centre that carries a cost, inside Controlling only', 'The G/L account of a document', 'The vendor of an invoice', 'The posting date', 'FI balances stay as they are.'],
    ['CO', 'What happens when a new standard price is released?', 'Stock on hand is revalued', 'Open purchase orders change their price', 'Old invoices are recalculated', 'Nothing until the next year', 'The difference is posted to a revaluation account.'],
    ['CO', 'Where does a production order send its variance at settlement?', 'To the price difference account and profitability analysis', 'To the vendor', 'To the next production order', 'To the asset account', 'The order must be empty afterwards.'],
    ['CO', 'What is an activity type?', 'A unit of work a cost centre sells, such as machine hours', 'A kind of sales order', 'A group of cost centres', 'A level in the project structure', 'It has a price per hour, planned in KP26.'],
    ['AA', 'What does the asset class decide?', 'G/L accounts, number range and default useful life', 'The vendor and the price', 'The cost centre and the plant', 'The tax code', 'That is why choosing the wrong class is hard to repair later.'],
    ['AA', 'A machine is still being assembled at month-end. How is it treated?', 'As capital work in progress, without depreciation', 'As an expense of the month', 'As raw material', 'It is depreciated from the order date', 'It moves to the final asset when it is ready for use.'],
    ['AA', 'Cost 3,60,000, useful life 15 years, straight line. What is the monthly depreciation?', '2,000', '24,000', '3,600', '2,400', '3,60,000 divided by 180 months.'],
    ['AA', 'What does AFAB do?', 'Posts depreciation for a period', 'Creates an asset', 'Retires an asset', 'Changes the useful life', 'It is part of every month-end closing.'],
    ['AA', 'An asset is scrapped before it is fully depreciated. Where does the rest go?', 'To a loss account', 'To the vendor', 'To capital work in progress', 'It stays on the asset', 'The remaining book value becomes an expense.'],
    ['AA', 'Why have several depreciation areas?', 'To value the same asset by different rules', 'To split an asset over plants', 'To group assets by colour', 'To speed up the depreciation run', 'For example company law, tax law and group reporting.'],
    ['PP', 'What does MRP calculate first?', 'The net requirement: demand minus stock and receipts', 'The capacity of each work centre', 'The standard price', 'The sales margin', 'Only the shortage is planned.'],
    ['PP', 'What is the difference between a BOM and a routing?', 'The BOM lists parts, the routing lists operations', 'The BOM lists operations, the routing lists parts', 'The BOM is for purchasing, the routing for sales', 'Both are the same', 'A production order needs both.'],
    ['PP', 'What does backflushing mean?', 'Components are issued automatically at confirmation', 'Finished goods return to the warehouse', 'Orders are cancelled in reverse order', 'Scrap is melted and reused', 'It saves work for cheap parts such as screws.'],
    ['PP', 'MRP creates a planned order for a part with procurement type F. What will it become?', 'A purchase requisition', 'A production order', 'A sales order', 'An inspection lot', 'F means external procurement, E in-house production.'],
    ['PP', 'Which status must a production order have before you can issue material?', 'REL released', 'CRTD created', 'TECO technically complete', 'CLSD closed', 'After TECO no more material is planned for it.'],
    ['PP', 'What is reorder point planning (VB)?', 'Buy again when stock falls below a fixed level', 'Buy exactly what customers ordered', 'Buy once a month', 'Buy only after approval', 'It suits consumables with steady use.'],
    ['PP', 'In MD04 the available quantity turns negative on the 15th. What does it mean?', 'Without a new receipt there is a shortage from that day', 'The stock was counted wrongly', 'The order is late by 15 days', 'The material is blocked', 'MRP will propose a receipt for that date.'],
    ['PP', 'Why does MRP use the low-level code?', 'To plan a part only after all its demand is known', 'To sort materials by price', 'To find the cheapest vendor', 'To number the planned orders', 'A bearing used on several levels must be planned last.'],
    ['QM', 'What triggers an inspection lot of origin 01?', 'A goods receipt for a purchase order', 'A sales order', 'A stock count', 'A customer payment', 'The inspection type must be active in the material master.'],
    ['QM', 'What does a usage decision do?', 'Closes the inspection and moves the stock', 'Creates a purchase order', 'Changes the inspection plan', 'Pays the vendor', 'Accepted stock becomes unrestricted, rejected stock blocked.'],
    ['QM', 'Can production use stock in quality inspection?', 'No, it must be released first', 'Yes, with movement 261', 'Yes, but only half', 'Only on weekends', 'It is in the building, but not free to use.'],
    ['QM', 'Which notification type is a complaint to a vendor?', 'Q2', 'Q1', 'Q3', 'M2', 'Q1 is a customer complaint, Q3 an internal problem.'],
    ['QM', 'Where are the characteristics and their limits defined?', 'In the inspection plan', 'In the bill of material', 'In the purchase order', 'In the routing of the vendor', 'Master characteristics can be reused in many plans.'],
    ['QM', 'What is the quality score used for?', 'Vendor evaluation', 'Salary of inspectors', 'Pricing in sales', 'Capacity planning', 'Each usage decision code brings a score.'],
    ['PM', 'What is the difference between a functional location and an equipment?', 'A location is a place, an equipment is one machine that can move', 'A location is a machine, an equipment is a tool', 'A location costs money, an equipment does not', 'Both are cost centres', 'The history of the machine moves with it.'],
    ['PM', 'Notification or order: which one collects cost?', 'The order', 'The notification', 'Both', 'Neither', 'The notification keeps the technical facts.'],
    ['PM', 'Three breakdowns took 2, 4 and 6 hours to repair. What is the mean time to repair?', '4 hours', '12 hours', '6 hours', '2 hours', 'Total repair time divided by the number of repairs.'],
    ['PM', 'What does technical completion of a maintenance order mean?', 'The work is finished, cost can still arrive', 'The order is deleted', 'The machine is scrapped', 'The invoice is paid', 'Late invoices for spare parts can still be posted.'],
    ['PM', 'What does deadline monitoring (IP30) do?', 'Creates orders from due maintenance plans', 'Checks the working hours of staff', 'Closes old notifications', 'Orders spare parts', 'It normally runs as a nightly job.'],
    ['PM', 'Where does a maintenance order usually settle?', 'To the cost centre of the equipment', 'To the vendor', 'To the customer', 'To the bank', 'The user of the machine carries its repair.'],
    ['WM', 'What is a quant?', 'A quantity of one material in one bin', 'A type of forklift', 'A warehouse document', 'A bin without stock', 'Quants are created and deleted by the system.'],
    ['WM', 'Transfer requirement or transfer order: which one moves the stock?', 'The transfer order, once confirmed', 'The transfer requirement', 'Both together', 'Neither, only inventory management does', 'The requirement only says that something should move.'],
    ['WM', 'What are interim storage types for?', 'They link warehouse and inventory management', 'They store dangerous goods', 'They hold empty pallets', 'They are used only for counting', 'Receipt area 902 and shipping area 916 are examples.'],
    ['WM', 'Inventory management shows 100, the bins add up to 90. What do you do first?', 'Look for open transfer orders and requirements', 'Scrap 10 pieces', 'Order 10 pieces', 'Change the material master', 'Most differences are unfinished movements.'],
    ['WM', 'What is the successor of warehouse management in S/4HANA?', 'Extended Warehouse Management', 'Transportation Management', 'Material Ledger', 'Global Trade Services', 'It can run inside S/4HANA or as a separate system.'],
    ['PS', 'What is a WBS element?', 'A branch of the project structure that carries cost and budget', 'A person in the project team', 'A purchase order of the project', 'A milestone date', 'The levels build the work breakdown structure.'],
    ['PS', 'You order equipment for a project. When does it show up as a commitment?', 'When the purchase order is saved', 'When the invoice is paid', 'At goods receipt', 'At project closing', 'At goods receipt the commitment turns into actual cost.'],
    ['PS', 'What does availability control do?', 'Stops postings that exceed the budget', 'Checks if people are on holiday', 'Checks if stock is available', 'Releases the project', 'It can warn first and stop later, depending on settings.'],
    ['PS', 'A project builds a machine for own use. Where is it settled?', 'To a fixed asset', 'To a sales order', 'To a vendor', 'To petty cash', 'Often through capital work in progress.'],
    ['PS', 'What is the difference between plan and budget?', 'A plan is an estimate, a budget is an approved limit', 'A plan is in hours, a budget in money', 'A plan is yearly, a budget monthly', 'They are the same', 'Only the budget is checked when you post.'],
    ['HR', 'What is an infotype?', 'A group of related employee fields with a validity period', 'A report on employees', 'A type of contract', 'A payroll area', 'For example 0002 personal data and 0008 basic pay.'],
    ['HR', 'What is the difference between a job and a position?', 'A job is general, a position is one concrete seat in the organisation', 'A job is paid, a position is not', 'A position is general, a job is concrete', 'Both mean the employee', 'Ten positions can be based on one job.'],
    ['HR', 'Payroll is released. Why can you not change basic pay now?', 'The control record locks master data during the run', 'Basic pay never changes', 'Only managers can change it', 'The employee must agree first', 'Set it to correction or exit to change data.'],
    ['HR', 'You raise a salary from 1 July. What happens to the old record?', 'It ends on 30 June and stays in the history', 'It is overwritten', 'It is deleted', 'It moves to another infotype', 'That is what validity dates are for.'],
    ['HR', 'Which infotype holds basic pay?', '0008', '0001', '0002', '2001', '0001 is organisational assignment, 0002 personal data, 2001 absences.'],
    ['HR', 'Which cost object do salaries normally go to?', 'The cost centre in infotype 0001', 'The profit centre of the company', 'The internal order of HR', 'The asset of the office', 'It is usually inherited from the position.'],
    ['SYS', 'What is customizing?', 'Changing settings without programming', 'Writing ABAP code', 'Changing the colours of the screen', 'Training the users', 'It is done in SPRO and moved with transport requests.'],
    ['SYS', 'A user says "I am not authorised". What do you ask for first?', 'The result of SU53', 'Their password', 'A new computer', 'The table MARA', 'It shows the check that failed last.'],
    ['SYS', 'What carries a change from development to production?', 'A transport request', 'An email', 'A background job', 'A user role', 'Customizing and workbench changes use separate kinds of request.'],
    ['SYS', 'In ABAP, what does sy-subrc equal after a SELECT that found something?', '0', '4', '1', '8', 'Zero means success. After SELECT, 4 means nothing was found.'],
    ['SYS', 'What is an internal table?', 'A table that lives only while the program runs', 'A hidden database table', 'A table for internal users', 'A customizing table', 'Programs read data into it and loop over it.'],
    ['SYS', 'Where do you look up the meaning of a table field?', 'SE11', 'SM37', 'SU01', 'SP01', 'The data dictionary describes tables, fields and types.'],
    ['SYS', 'What is a client in the system?', 'A closed unit with its own business data', 'A customer', 'A computer at the desk', 'A company code', 'One system can hold several clients, for example for testing and training.'],
  ];
})(window);
