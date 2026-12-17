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
  'public/sw.js',
  'public/qr-inventory.js',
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

// Final Monthly Quota Report, CI Promises Due Today, Manager Alerts, Missing-Cost Queue, EOD Closing Card, Sync Health & SW
for (const id of [
  'quotaFinalReportBtn', 'quotaFinalReportModal', 'adminActionAlertsBar',
  'cfClosingCardBtn', 'cashierClosingCardBtn', 'eodClosingModal', 'eodClosingCard',
  'syncHealthPillBtn', 'syncHealthModal', 'forceLiveSyncNowBtn',
  'openQrStickersBtn', 'openQrScanCountBtn', 'repoQrStickersBtn', 'repoQrScanBtn',
  'qrStickerModal', 'qrScanModal',
]) {
  assert(indexHtml.includes(`id="${id}"`), `index.html missing #${id}`);
}
assert(indexHtml.includes('qrcode.min.js') && indexHtml.includes('/qr-inventory.js'), 'index.html loads qrcode generator and qr-inventory.js');
assert(buildMjs.includes("'qr-inventory.js'"), 'build-catalog.mjs bundles qr-inventory.js');

// Unit test QR inventory payload encode/parse (unique per unit)
const qrSrc = fs.readFileSync(path.join(rootDir, 'public/qr-inventory.js'), 'utf8');
const qrSandbox = { Map, Set, Array, Object, Math, String, Number, Date, globalThis: {} };
qrSandbox.globalThis = qrSandbox;
vm.runInNewContext(qrSrc, qrSandbox);
const qrApi = qrSandbox.ABQrInventory;
assert(qrApi && typeof qrApi.encodeQrPayload === 'function' && typeof qrApi.parseQrPayload === 'function', 'qr-inventory.js exports ABQrInventory');
const repoCode = qrApi.encodeQrPayload('repo', { branchId: 'br-molave', accountNo: 'MO-629-10-26', repoDate: '2026-11-30' });
assert.equal(repoCode, 'ABG|R|br-molave|MO-629-10-26|2026-11-30');
const parsedRepo = qrApi.parseQrPayload(repoCode);
assert.equal(parsedRepo.kind, 'repo');
assert.equal(parsedRepo.repoKey, 'br-molave::MO-629-10-26::2026-11-30');
const unit1 = qrApi.encodeQrPayload('unit', { productId: 'p-123', serial: '1216-01' });
const unit2 = qrApi.encodeQrPayload('unit', { productId: 'p-123', serial: '1216-02' });
assert.notEqual(unit1, unit2, 'Unique per-unit Brand New stickers have distinct payloads');
const parsedU1 = qrApi.parseQrPayload(unit1);
assert.equal(parsedU1.kind, 'unit');
assert.equal(parsedU1.productId, 'p-123');
assert.equal(parsedU1.serial, '1216-01');
const parsedDep = qrApi.parseQrPayload(qrApi.encodeQrPayload('deposited', { branchId: 'br-molave', accountNo: 'MO-492-08-26' }));
assert.equal(parsedDep.kind, 'deposited');
assert.equal(parsedDep.depKey, 'br-molave::MO-492-08-26');

// Side-by-side per-brand & per-model focus & grouping tests
assert(appJs.includes('inv-item-qr-btn') && appJs.includes('brand-qr-btn') && appJs.includes('repo-row-qr-btn'), 'app.js renders side-by-side QR buttons per model, brand, deposited unit, and repo row');
const sampleCands = [
  { id: 'ABG|R|br-molave|MO-1|2026-11-30', altId: 'br-molave::MO-1::2026-11-30', brand: 'Infinix', label: 'SMART 20 (4/128)', sub: 'REPO', tag: 'MO-1', qty: 1 },
  { id: 'p-1', altId: 'p-1', brand: 'Tecno', label: 'Spark Go 3 4/64', sub: 'NEW', tag: 'SG3', qty: 3 },
  { id: 'p-2', altId: 'p-2', brand: 'Infinix', label: 'Smart 20 4/64', sub: 'NEW', tag: 'SM20', qty: 2 },
];
const focusedSingle = qrApi.filterStickerCandidates(sampleCands, { focusId: 'br-molave::MO-1::2026-11-30' });
assert.equal(focusedSingle.length, 1);
assert.equal(focusedSingle[0].label, 'SMART 20 (4/128)');
const focusedBrand = qrApi.filterStickerCandidates(sampleCands, { focusBrand: 'Infinix' });
assert.equal(focusedBrand.length, 2);
const groupedBrands = qrApi.groupStickersByBrand(sampleCands);
assert.equal(groupedBrands[0][0], 'Infinix');
assert.equal(groupedBrands[1][0], 'Tecno');
assert(indexHtml.includes('value="missing_cost"'), 'index.html includes Missing Cost stock view');
assert(appJs.includes('computeBranchMonthlyQuotaReport') && appJs.includes('PROMISES_TODAY') && appJs.includes('renderAdminActionAlerts') && appJs.includes('invAutoFillCostsBtn'), 'app.js wires Final Report, CI Promises Due Today, Manager Alerts, and Missing-Cost auto-fill');
assert(appJs.includes('computeEodClosingSummary') && appJs.includes('openSyncHealthModal') && appJs.includes('serviceWorker.register'), 'app.js wires EOD Closing Card, Sync Health popup, and Service Worker registration');
assert(buildMjs.includes("'sw.js'"), 'build-catalog.mjs bundles sw.js');
assert(stylesCss.includes('.qfr-modal.qfr-clean') && stylesCss.includes('env(safe-area-inset-top'), 'styles.css includes full-screen screenshot styles with iPhone safe-area padding');

// Unit test computeEodClosingSummary
const eodMatch = appJs.match(/function computeEodClosingSummary[\s\S]*?\r?\n\}/);
assert(eodMatch, 'computeEodClosingSummary found in app.js');
const eodCtx = vm.createContext({ Number, String, Date, todayStr: '2026-12-16' });
vm.runInContext(eodMatch[0], eodCtx);
const sampleEntries = [
  { date: '2026-12-16', branchId: 'br-molave', kind: 'cash_sale', amount: 5000 },
  { date: '2026-12-16', branchId: 'br-molave', kind: 'downpayment', amount: 1500 },
  { date: '2026-12-16', branchId: 'br-molave', kind: 'collection', amount: 8500 },
  { date: '2026-12-16', branchId: 'br-molave', kind: 'online_out', amount: 2000 },
  { date: '2026-12-16', branchId: 'br-molave', kind: 'expense', amount: 500 },
  { date: '2026-12-16', branchId: 'br-tambulig', kind: 'cash_sale', amount: 9999 },
];
eodCtx.__args = [sampleEntries, '2026-12-16', 'br-molave', { '2026-12-16::br-molave': { amount: 12500 } }];
const eodRes = vm.runInContext('computeEodClosingSummary(...__args)', eodCtx);
assert.equal(eodRes.cashIn, 15000);
assert.equal(eodRes.online, 2000);
assert.equal(eodRes.expense, 500);
assert.equal(eodRes.netToRemit, 12500);
assert.equal(eodRes.remittedAmt, 12500);
assert.equal(eodRes.remDiff, 0);

console.log('3. Portal, catalog, PWA, inquiry, alerts & test-gate integrity checks passed.');
console.log('ALL_CI_CHECKS_PASSED');
