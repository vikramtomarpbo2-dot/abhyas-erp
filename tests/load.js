// Loads the posting engine without a browser, so the books can be tested from the command line.
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const js = path.join(__dirname, '..', 'js');
module.exports = function load() {
  const ctx = vm.createContext({ console, Date, Math, JSON, Intl, setTimeout, clearTimeout });
  ctx.globalThis = ctx;
  ['core.js', 'logic-mm.js', 'logic-sd.js', 'logic-pp.js', 'logic-more.js', 'seed.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(js, f), 'utf8'), ctx, { filename: f }));
  ctx.ERP.boot();
  return ctx.ERP;
};
