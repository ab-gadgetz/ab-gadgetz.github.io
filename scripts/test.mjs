import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// 1. Syntax check all core JS files
for (const rel of [
  'scripts/build-catalog.mjs',
  'public/math-core.js',
  'public/app.js',
  'public/catalog.js',
]) {
  execFileSync(process.execPath, ['--check', path.join(rootDir, rel)], { stdio: 'inherit' });
}
console.log('1. Syntax checks passed for build-catalog.mjs, math-core.js, app.js, catalog.js.');

// 2. Pure math module unit tests (public/math-core.js)
const mathSrc = fs.readFileSync(path.join(rootDir, 'public/math-core.js'), 'utf8');
const mathSandbox = { Math, Number, String, Date, RegExp, globalThis: {} };
mathSandbox.globalThis = mathSandbox;
vm.runInNewContext(mathSrc, mathSandbox);
const mathCore = mathSandbox.ABMathCore;
assert(mathCore && typeof mathCore.roundToNearest50 === 'function', 'math-core.js exports ABMathCore');
assert.equal(mathCore.roundToNearest50(6530), 6550);
assert.equal(mathCore.suggestedDownPayment(5999), 600);
assert.equal(mathCore.suggestedDownPayment(8190), 900);
assert.equal(mathCore.suggestedDownPayment(25000), 12500);
assert.equal(mathCore.calc4MoAmortization(8190, [{ months: 4, monthly_rate: 0.09 }]), 2480);

const plan4 = mathCore.computeInstallmentPlan(8190, 900, 4, 0.09);
assert.equal(plan4.balance, 7290);
assert.equal(plan4.monthlyAmortization, 2480);
assert(plan4.onTimePayment < plan4.monthlyAmortization);

const cashNormal = mathCore.sanitizeCashTxCost(100, 18, true);
assert.equal(cashNormal.adjusted, false);
assert.equal(cashNormal.gp, 82);
const cashOutlier = mathCore.sanitizeCashTxCost(8000, 0, true);
assert.equal(cashOutlier.adjusted, true);
assert.equal(cashOutlier.cost, 7360);

assert.equal(mathCore.cleanRepoDisplayModel('SPARK 50 4G ( 4/128)'), 'SPARK 50 4G (4/128)');
assert.equal(
  mathCore.normalizeRepoCatalogGroupKey('Infinix', 'SMART 20 ( 4/128)'),
  mathCore.normalizeRepoCatalogGroupKey('Infinix', 'SMART 20 4/128GB')
);
assert.notEqual(
  mathCore.normalizeRepoCatalogGroupKey('Itel', 'A100C (3/128)'),
  mathCore.normalizeRepoCatalogGroupKey('Itel', 'A100C S (3/128)')
);
assert.equal(mathCore.fastManilaDateFromIso('2026-12-12T15:59:59Z'), '2026-12-12');
assert.equal(mathCore.fastManilaDateFromIso('2026-12-12T16:00:00Z'), '2026-12-13');
console.log('2. Pure math-core.js unit tests passed.');

// 3. Critical portal & catalog integrity checks
const indexHtml = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
const catalogHtml = fs.readFileSync(path.join(rootDir, 'public/catalog.html'), 'utf8');
const stylesCss = fs.readFileSync(path.join(rootDir, 'public/styles.css'), 'utf8');
const appJs = fs.readFileSync(path.join(rootDir, 'public/app.js'), 'utf8');
const catalogJs = fs.readFileSync(path.join(rootDir, 'public/catalog.js'), 'utf8');
const buildMjs = fs.readFileSync(path.join(rootDir, 'scripts/build-catalog.mjs'), 'utf8');

// Studio category photos present
for (const img of [
  'cat-charger.png', 'cat-cable.png', 'cat-speaker.png', 'cat-headset.png', 'cat-powerbank.png',
  'cat-case.png', 'cat-tempered.png', 'cat-memory.png', 'cat-flashdrive.png', 'cat-keypad.png',
  'cat-mic.png', 'cat-sim.png', 'cat-battery.png', 'cat-accessory.png', 'cat-phone.png',
]) {
  const fp = path.join(rootDir, 'public/img', img);
  assert(fs.existsSync(fp) && fs.statSync(fp).size > 10000, `Missing studio image: ${img}`);
}

// PWA manifest & math-core wiring
assert(catalogHtml.includes('manifest.webmanifest'), 'catalog.html links PWA manifest');
assert(indexHtml.includes('/math-core.js') && catalogHtml.includes('../math-core.js'), 'HTML pages load math-core.js');
assert(buildMjs.includes("'math-core.js'") && buildMjs.includes('buildAccessoryCatalogEntries'), 'build-catalog.mjs bundles math-core.js & public Accessories');

// 1-Tap Inquiry Bar in Public Catalog
assert(catalogHtml.includes('id="calcInquiryBar"') && catalogJs.includes('buildCatalogInquiryText') && catalogJs.includes('renderCalcInquiryBar'), 'Public catalog modal includes 1-tap inquiry bar');

// Performance SWR, pagination & non-blocking catalog render
assert(appJs.includes('workerKvPromises') && appJs.includes('rec-load-more-btn') && appJs.includes('state._salesRenderedKey'), 'app.js retains SWR, Receivables pagination, and render guards');
const initIdx = catalogJs.indexOf('async function initPublicCatalog()');
assert(catalogJs.indexOf('renderPublicCatalog();', initIdx) < catalogJs.indexOf('api/state/repo_lifecycle', initIdx), 'catalog.js renders immediately before background D1 reconciliation');

// Final Monthly Quota Report, CI Promises Due Today, Manager Alerts & Missing-Cost Queue
for (const id of ['quotaFinalReportBtn', 'quotaFinalReportModal', 'adminActionAlertsBar']) {
  assert(indexHtml.includes(`id="${id}"`), `index.html missing #${id}`);
}
assert(indexHtml.includes('value="missing_cost"'), 'index.html includes Missing Cost stock view');
assert(appJs.includes('computeBranchMonthlyQuotaReport') && appJs.includes('PROMISES_TODAY') && appJs.includes('renderAdminActionAlerts') && appJs.includes('invAutoFillCostsBtn'), 'app.js wires Final Report, CI Promises Due Today, Manager Alerts, and Missing-Cost auto-fill');
assert(stylesCss.includes('.qfr-modal.qfr-clean'), 'styles.css includes full-screen screenshot styles');

console.log('3. Portal, catalog, PWA, inquiry, alerts & test-gate integrity checks passed.');
console.log('ALL_CI_CHECKS_PASSED');
