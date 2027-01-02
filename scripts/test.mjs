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
  'scripts/audit-live.mjs',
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
  'quotaFinalReportModal', 'adminActionAlertsBar',
  'cfClosingCardBtn', 'cashierClosingCardBtn', 'eodClosingModal', 'eodClosingCard',
  'syncHealthPillBtn', 'syncHealthModal', 'forceLiveSyncNowBtn',
  'openQrStickersBtn', 'openQrScanCountBtn', 'repoQrStickersBtn', 'repoQrScanBtn',
  'qrStickerModal', 'qrScanModal',
]) {
  assert(indexHtml.includes(`id="${id}"`), `index.html missing #${id}`);
}
assert(indexHtml.includes('qrcode.min.js') && indexHtml.includes('/vendor/qrcode.min.js') && indexHtml.includes('/qr-inventory.js'), 'index.html loads local vendor qrcode generator and qr-inventory.js');
assert(buildMjs.includes("'qr-inventory.js'") && buildMjs.includes('vendor'), 'build-catalog.mjs bundles qr-inventory.js and offline vendor scripts');
const swJs = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8');
assert(swJs.includes('/vendor/jsQR.min.js') && swJs.includes('/vendor/qrcode.min.js') && swJs.includes('/qr-inventory.js'), 'sw.js precaches offline QR scripts');
assert(fs.existsSync(path.join(rootDir, 'public/vendor/qrcode.min.js')) && fs.existsSync(path.join(rootDir, 'public/vendor/jsQR.min.js')), 'Offline vendor scripts exist locally');

// Unit test QR inventory payload encode/parse & hardened security architecture
const qrSrc = fs.readFileSync(path.join(rootDir, 'public/qr-inventory.js'), 'utf8');
const qrSandbox = { Map, Set, Array, Object, Math, String, Number, Date, globalThis: {} };
qrSandbox.globalThis = qrSandbox;
vm.runInNewContext(qrSrc, qrSandbox);
const qrApi = qrSandbox.ABQrInventory;
assert(qrApi && typeof qrApi.encodeQrPayload === 'function' && typeof qrApi.parseQrPayload === 'function', 'qr-inventory.js exports ABQrInventory');

// Cryptographic SHA-256 test vector + v1 legacy + v2 signed payloads
assert.equal(qrApi.sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'Pure-JS SHA-256 matches FIPS standard vector');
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

// Hardened v2 security tests: signature verification, tamper blocking, strict signed mode, branch lock, batch allocation & voiding
const reg0 = qrApi.defaultQrRegistry();
const signedUnit = qrApi.encodeQrPayload('unit', { signed: true, batchId: '1217-1', branchId: 'br-molave', productId: 'p-908', serial: '1' });
const parsedSigned = qrApi.parseQrPayload(signedUnit);
assert.equal(parsedSigned.version, 2);
assert.equal(parsedSigned.sigValid, true);
assert.equal(parsedSigned.branchId, 'br-molave');
assert.equal(qrApi.verifyQrSecurity(parsedSigned, reg0, { expectedBranchId: 'br-molave', expectedScope: 'brandnew' }).ok, true);

// Tampered signature or modified SKU fails immediately
const forgedUnit = signedUnit.replace('p-908', 'p-999');
const parsedForged = qrApi.parseQrPayload(forgedUnit);
assert.equal(parsedForged.sigValid, false);
assert.equal(parsedForged.tampered, true);
assert.equal(qrApi.verifyQrSecurity(parsedForged, reg0, { expectedBranchId: 'br-molave' }).code, 'TAMPERED_SIG');

// Cross-branch lock blocks Molave unit inside Tambulig scanner
assert.equal(qrApi.verifyQrSecurity(parsedSigned, reg0, { expectedBranchId: 'br-tambulig', expectedScope: 'brandnew' }).code, 'WRONG_BRANCH');

// Strict signed-only blocks v1 unsigned QRs while allowing v2 signed QRs
const strictReg = { ...reg0, settings: { ...reg0.settings, strictSignedOnly: true } };
assert.equal(qrApi.verifyQrSecurity(parsedU1, strictReg, { expectedBranchId: 'br-molave' }).code, 'UNSIGNED_BLOCKED');
assert.equal(qrApi.verifyQrSecurity(parsedSigned, strictReg, { expectedBranchId: 'br-molave' }).ok, true);

// Same-day reprint batch allocation + printer jam partial void (#4..#6) + replacement batch (#7..#9)
const alloc1 = qrApi.allocateStickerBatch(reg0, [
  { id: 'p-908::br-molave', productId: 'p-908', kind: 'unit', branchId: 'br-molave', branchName: 'Molave', label: 'Infinix Smart 20', tag: 'INFINIX-908', badge: 'NEW', printQty: 6 },
], { todayIso: '2026-12-17', scope: 'brandnew' });
assert.equal(alloc1.stickers.length, 6);
assert.equal(alloc1.batch.batchId, '1217-1');
assert.equal(alloc1.registry.nextUnitSerials['brandnew::br-molave::p-908'], 6);
const voidRes = qrApi.applyBatchVoidToRegistry(alloc1.registry, '1217-1', { startSerial: 4, endSerial: 6, reason: 'Printer jammed at #4' });
assert.equal(voidRes.voidedCount, 3);
assert.equal(voidRes.batch.status, 'partial_void');
const activeStats = qrApi.getActivePrintedStatsByKey(voidRes.registry);
assert.equal(activeStats['brandnew::br-molave::p-908'], 3, 'Voiding #4-#6 leaves 3 active stickers');
const alloc2 = qrApi.allocateStickerBatch(voidRes.registry, [
  { id: 'p-908::br-molave', productId: 'p-908', kind: 'unit', branchId: 'br-molave', branchName: 'Molave', label: 'Infinix Smart 20', tag: 'INFINIX-908', badge: 'NEW', printQty: 3 },
], { todayIso: '2026-12-17', scope: 'brandnew' });
assert.equal(alloc2.batch.batchId, '1217-2');
assert.equal(alloc2.stickers.length, 3);
const p3 = qrApi.parseQrPayload(alloc1.stickers[2].payload);
const p4 = qrApi.parseQrPayload(alloc1.stickers[3].payload);
const p7 = qrApi.parseQrPayload(alloc2.stickers[0].payload);
assert.equal(p7.serial, '7', 'Replacement stickers start uniquely at #7 even on same day');
assert.equal(qrApi.verifyQrSecurity(p3, alloc2.registry, { expectedBranchId: 'br-molave' }).ok, true);
assert.equal(qrApi.verifyQrSecurity(p4, alloc2.registry, { expectedBranchId: 'br-molave' }).code, 'VOIDED_STICKER');
assert.equal(qrApi.verifyQrSecurity(p7, alloc2.registry, { expectedBranchId: 'br-molave' }).ok, true);

// Superseded Repo generation invalidates Gen 1 when Gen 2 is issued
const supRepo1 = qrApi.allocateStickerBatch(reg0, [
  { id: 'r1', altId: 'br-molave::MO-1::2026-11-30', baseUnitKey: 'br-molave::MO-1', kind: 'repo', branchId: 'br-molave', accountNo: 'MO-1', repoDate: '2026-11-30', label: 'Repo Phone', tag: 'MO-1', badge: 'REPO' },
], { todayIso: '2026-12-17', scope: 'repo' });
const supRepo2 = qrApi.allocateStickerBatch(supRepo1.registry, [
  { id: 'r1', altId: 'br-molave::MO-1::2026-11-30', baseUnitKey: 'br-molave::MO-1', kind: 'repo', branchId: 'br-molave', accountNo: 'MO-1', repoDate: '2026-11-30', label: 'Repo Phone', tag: 'MO-1', badge: 'REPO' },
], { todayIso: '2026-12-17', scope: 'repo', supersedeOld: true });
const parsedR1 = qrApi.parseQrPayload(supRepo1.stickers[0].payload);
const parsedR2 = qrApi.parseQrPayload(supRepo2.stickers[0].payload);
assert.equal(qrApi.verifyQrSecurity(parsedR1, supRepo2.registry, { expectedBranchId: 'br-molave' }).code, 'SUPERSEDED_STICKER');
assert.equal(qrApi.verifyQrSecurity(parsedR2, supRepo2.registry, { expectedBranchId: 'br-molave' }).ok, true);

// IMEI + Supplier Binding, Brand-New Scan-to-Sell & Warranty Lookup pure VM tests
const parsedUnitNew = qrApi.parseQrPayload(qrApi.encodeQrPayload('unit', { branchId: 'br-molave', productId: 'p-redmi-a7', batchId: 'B9', serial: 1, signed: true }));
assert.equal(qrApi.verifyQrSecurity(parsedUnitNew, reg0, { expectedBranchId: 'br-molave', expectedScope: '', actionMode: 'mark_sold' }).ok, true);
assert.equal(qrApi.verifyQrSecurity(parsedUnitNew, reg0, { expectedBranchId: 'br-molave', expectedScope: '', actionMode: 'bind_imei' }).ok, true);
assert.equal(qrApi.verifyQrSecurity(parsedUnitNew, reg0, { expectedBranchId: 'br-molave', expectedScope: '', actionMode: 'warranty' }).ok, true);
const parsedShelfTest = qrApi.parseQrPayload(qrApi.encodeQrPayload('shelf', { branchId: 'br-molave', productId: 'acc-1', batchId: 'B9', signed: true }));
assert.equal(qrApi.verifyQrSecurity(parsedShelfTest, reg0, { expectedBranchId: 'br-molave', actionMode: 'bind_imei' }).code, 'UNIT_QR_REQUIRED');

const uKey1 = qrApi.buildUnitRegistryKey(parsedUnitNew);
assert.equal(uKey1, 'unit::br-molave::p-redmi-a7::B9::1');
let imeiReg = qrApi.defaultUnitImeiRegistry();
imeiReg = qrApi.upsertUnitImeiRecord(imeiReg, {
  unitKey: uKey1,
  kind: 'unit',
  branchId: 'br-molave',
  productId: 'p-redmi-a7',
  modelLabel: 'Redmi A7 Pro 4/64gb',
  batchId: 'B9',
  serial: '1',
  imei1: '861234567890123',
  supplier: 'A&K',
  receivedDate: '2026-12-28',
});
assert.equal(imeiReg.entries[uKey1].status, 'ON_HAND');
assert.equal(imeiReg.entries[uKey1].supplier, 'A&K');
const soldRes = qrApi.markUnitRegistrySold(imeiReg, { parsed: parsedUnitNew, modelLabel: 'Redmi A7 Pro 4/64gb', orderNo: 'MO-999', customer: 'Juan Dela Cruz', byRole: 'cashier' });
assert.equal(soldRes.ok, true);
assert.equal(soldRes.alreadySold, false);
assert.equal(soldRes.record.status, 'SOLD');
assert.equal(soldRes.record.imei1, '861234567890123');
assert.equal(soldRes.record.supplier, 'A&K');
const foundByImei = qrApi.lookupUnitRegistry(soldRes.registry, '861234567890123', { supplier: 'A&K', status: 'SOLD' });
assert.equal(foundByImei.length, 1);
assert.equal(foundByImei[0].soldCustomer, 'Juan Dela Cruz');

// Multi-phone scan merge preserves scans from both devices without loss
const mergedPhones = qrApi.mergeScanPayloads(
  { sessionId: 'S1', startedAt: '2026-12-17T08:00:00Z', verifiedRepos: { 'br-molave::A1': { dev: 'P1' } }, verifiedUnits: { 'p-1': { 'br-molave#B1#1': { dev: 'P1' } } }, issues: [] },
  { sessionId: 'S1', startedAt: '2026-12-17T08:00:00Z', verifiedRepos: { 'br-molave::A2': { dev: 'P2' } }, verifiedUnits: { 'p-1': { 'br-molave#B1#2': { dev: 'P2' } } }, issues: [] }
);
assert.equal(Object.keys(mergedPhones.verifiedRepos).length, 2);
assert.equal(Object.keys(mergedPhones.verifiedUnits['p-1']).length, 2);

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
assert(
  stylesCss.includes('.pub-compare-bar') &&
  stylesCss.includes('.pub-compare-chip button') &&
  stylesCss.includes('.compare-photo img') &&
  stylesCss.includes('.compare-grid.cols-2') &&
  catalogJs.includes('compare-remove-col-btn') &&
  catalogJs.includes('has-compare-bar'),
  'Customer Catalog Compare styles and mobile responsive layout are present in styles.css & catalog.js'
);
assert(
  !buildMjs.includes("process.env.GITHUB_EVENT_NAME === 'push'") &&
  buildMjs.includes('useEmergencyPcSnapshot') &&
  catalogJs.includes('localQty <= 0 && otherQty === 0'),
  'Branch catalogs never revert to stale branch-catalogs.json on push/fallback and filter zero-stock non-preorder entries'
);
assert(
  buildMjs.includes('inventorySyncedAt: adminBundle.syncedAt') &&
  appJs.includes("PORTAL_JSON_CACHE = 'ab-portal-v2'") &&
  appJs.includes('d.syncedAt !== expectedBaseTs') &&
  appJs.includes('handleCoreRevalidated'),
  'Admin Portal invalidates stale split inventory chunks whenever core-bundle updates'
);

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

// Repo Card Grouping, Possible Income, Distinct Repo PDF & Clean Inventory Hiding checks
assert(
  indexHtml.includes('id="repoBrandGrid"') &&
  indexHtml.includes('id="repoViewMode"') &&
  indexHtml.includes('id="repoUnitDetailModal"') &&
  indexHtml.includes('id="repoReportDate"') &&
  indexHtml.includes('Repo Inv. PDF') &&
  appJs.includes('syncInventoryToolHeaderState') &&
  appJs.includes('REPO / PRE-OWNED — NOT BRAND NEW') &&
  appJs.includes('_REPO_UNITS_INVENTORY_'),
  'Repo UI supports clean Brand/Product Cards, Possible Income, distinct Repo PDF, and hides Current Inventory download logos when open'
);

const repoGroupMatch = appJs.match(/function buildRepoGroupedCards[\s\S]*?\r?\n\}/);
assert(repoGroupMatch, 'buildRepoGroupedCards found in app.js');
const repoGroupCtx = vm.createContext({
  Map,
  Number,
  String,
  Infinity,
  window: { ABMathCore: mathCore },
  state: { inventory: { items: [] } },
  resolveRepoCatalogAssets: (item) => ({ brand: 'TECNO', displayModel: item, imageUrl: '', imageUrls: [] }),
  extractRepoBrand: () => 'TECNO',
  matchNewProductForRepo: () => null,
});
vm.runInContext(repoGroupMatch[0], repoGroupCtx);
const sampleRepoRows = [
  { branch_id: 'br-tambulig', item: 'TECNO SPARK GO 3 (4/64)', cleanModel: 'TECNO SPARK GO 3 (4/64)', suggestedSrp: 5650, cashPrice: 5350, currentNewSrp: 7090, lifecycleStatus: 'in_inventory', monthsElapsed: 0, needsCashierFinal: false },
  { branch_id: 'br-tambulig', item: 'TECNO SPARK GO 3 (4/64)', cleanModel: 'TECNO SPARK GO 3 (4/64)', suggestedSrp: 5650, cashPrice: 5350, currentNewSrp: 7090, lifecycleStatus: 'in_inventory', monthsElapsed: 1, needsCashierFinal: false },
  { branch_id: 'br-molave', item: 'TECNO SPARK GO 3 (4/64)', cleanModel: 'TECNO SPARK GO 3 (4/64)', suggestedSrp: 5650, cashPrice: 5350, currentNewSrp: 7090, lifecycleStatus: 'damaged', monthsElapsed: 2, needsCashierFinal: false },
];
const groupedCards = repoGroupCtx.buildRepoGroupedCards(sampleRepoRows, {});
assert.equal(groupedCards.length, 1, 'Identical repo models collapse into 1 Product Card');
assert.equal(groupedCards[0].units.length, 3);
assert.equal(groupedCards[0].inInvCnt, 2);
assert.equal(groupedCards[0].damagedCnt, 1);
assert.equal(groupedCards[0].possibleIncomeCash, 10700, 'Damaged unit excluded from Possible Income if Sold');

assert(
  (buildMjs.includes('1460 * 86400000') || buildMjs.includes('1095 * 86400000') || buildMjs.includes('760 * 86400000')) &&
  appJs.includes("balance: li.balance ?? (Number(li.amount) || 0), status: li.status || 'active'") &&
  appJs.includes('const exactHit = _estCostIndex.find((p) => p.k1 === target || p.k2 === target)'),
  'Receivables enrichment covers >=760 days (now 1460 days), same-day Worker contracts include fallback balance, and cost lookup prefers exact matches'
);

assert(
  stylesCss.includes('position: sticky;') &&
  stylesCss.includes('.table-wrap .data-table:not(.no-sticky-col) th:first-child') &&
  stylesCss.includes('sales-drill-cell') &&
  indexHtml.includes('id="repoPricingTable"') &&
  indexHtml.includes('no-sticky-col') &&
  !appJs.includes('<div style="overflow-x:auto;">'),
  'All financial and report tables freeze the first label column on horizontal scroll and prevent negative number wrapping'
);

// POS Supplier Order Entry, Historical Pricing Suggestion & System Input Sheet Tests
const akSuggested = mathCore.suggestPosSupplierPricing(
  { base_price: 6790, cost_ak: 6050, cost_online: 6120, cost_price: 6100, cost_ab: 6200 },
  'A&K'
);
assert.equal(akSuggested.srp, 6790);
assert.equal(akSuggested.cost, 6050);
assert.equal(akSuggested.costSource, 'Hist. A&K');

const onlineFallback = mathCore.suggestPosSupplierPricing(
  { base_price: 8190, cost_ak: 7270, cost_online: 0, cost_price: 7300 },
  'Online Purchase'
);
assert.equal(onlineFallback.srp, 8190);
assert.equal(onlineFallback.cost, 7300, 'Online falls back cleanly to live Web AB Cost before A&K');
assert.equal(onlineFallback.costSource, 'Web AB Cost');

const split38 = mathCore.distributeQtyAcrossBranches(38, { 'br-molave': 2, 'br-tambulig': 1, 'br-bonifacio': 1 });
assert.equal(split38['br-molave'] + split38['br-tambulig'] + split38['br-bonifacio'], 38);
assert.equal(split38['br-molave'], 19);

const sheetItemsSample = [
  { displayName: 'Infinix Smart 20 HD 3/64gb', qty: 6, branchQtys: { 'br-molave': 4, 'br-tambulig': 2, 'br-bonifacio': 0 }, cost: 6050, srp: 6790 },
  { displayName: 'Infinix Smart 20 4/128gb', qty: 8, branchQtys: { 'br-molave': 6, 'br-tambulig': 2, 'br-bonifacio': 0 }, cost: 7270, srp: 8190 },
  { displayName: 'Bluetooth Speaker- Brodu 2348', qty: 4, branchQtys: { 'br-molave': 4, 'br-tambulig': 0, 'br-bonifacio': 0 }, cost: 2250, srp: 3390 },
];
const singleMolaveWithCost = mathCore.buildSystemInputSheets(sheetItemsSample, {
  includeCost: true,
  distributionMode: 'single',
  targetBranchId: 'br-molave',
});
assert.equal(singleMolaveWithCost.length, 1);
assert.equal(singleMolaveWithCost[0].headerTitle, 'FOR SYSTEM INPUT: MOLAVE');
assert.equal(singleMolaveWithCost[0].includeCost, true);
assert.equal(singleMolaveWithCost[0].totalPieces, 18);

const singleSrpOnly = mathCore.buildSystemInputSheets(sheetItemsSample, {
  includeCost: false,
  distributionMode: 'single',
  targetBranchId: 'br-tambulig',
});
assert.equal(singleSrpOnly[0].headerTitle, 'FOR SYSTEM INPUT: TAMBULIG');
assert.equal(singleSrpOnly[0].includeCost, false);
assert.equal(singleSrpOnly[0].totalPieces, 18, 'Single branch mode consolidates all pieces to chosen branch');

const distSheets = mathCore.buildSystemInputSheets(sheetItemsSample, {
  includeCost: true,
  distributionMode: 'distributed',
});
assert.equal(distSheets.length, 2, 'Empty Bonifacio branch omits empty sheet in distributed mode');
assert.equal(distSheets[0].headerTitle, 'FOR SYSTEM INPUT: MOLAVE');
assert.equal(distSheets[0].totalPieces, 14);
assert.equal(distSheets[1].headerTitle, 'FOR SYSTEM INPUT: TAMBULIG');
assert.equal(distSheets[1].totalPieces, 4);

for (const id of [
  'openPosOrderModalBtn', 'posOrderModal', 'systemInputPreviewModal',
  'reorderSystemInputBtn', 'sysInputDownloadPngBtn', 'sysInputMessengerBtn',
  'sysInputSingleBranchSel', 'posCustomForm', 'posCartList',
]) {
  assert(indexHtml.includes(`id="${id}"`), `index.html missing #${id}`);
}
assert(
  appJs.includes('renderSystemInputSheetsToCanvas') &&
  appJs.includes('shareSystemInputToMessenger') &&
  appJs.includes('savePosCartAsPendingOrder') &&
  stylesCss.includes('.sysinput-excel-table') &&
  stylesCss.includes('body.printing-system-input'),
  'POS Order Entry, System Input Canvas PNG, Branch Distribution & Messenger export helpers wired cleanly'
);

// Master Web AB catalog zero-stock import & compact POS search matching
assert(
  mathCore.matchesPosSearchQuery({ brand: 'BTS', model: 'BTS 2802 SPEAKER', name: 'BTS 2802 SPEAKER', sku: 'BTS-041', category: 'APPLIANCES' }, '2802') &&
  mathCore.matchesPosSearchQuery({ brand: 'BTS', model: 'BTS 2802 SPEAKER', name: 'BTS 2802 SPEAKER', sku: 'BTS-041', category: 'APPLIANCES' }, 'bts041') &&
  mathCore.matchesPosSearchQuery({ brand: 'Infinix', model: 'SMART 20 HD (3/64)', name: 'INFINIX SMART 20 HD (3/64)', sku: 'INF-1' }, 'smart 20 3/64gb') &&
  mathCore.matchesPosSearchQuery({ brand: 'Itel', model: 'A100C S (4/64)', name: 'ITEL A100C S (4/64)', sku: 'ITL-1' }, 'a100cs') &&
  !mathCore.matchesPosSearchQuery({ brand: 'Infinix', model: 'SMART 20 HD (3/64)', name: 'INFINIX SMART 20 HD (3/64)', sku: 'INF-1' }, '2802'),
  'POS catalog search matches Web AB SKUs, APPLIANCES, gb variants, and spaced model codes accurately'
);
assert(
  buildMjs.includes('/panel/cashier/inventory') &&
  buildMjs.includes('fetchMasterCatalogFromJar') &&
  buildMjs.includes('row.unitPrice > 0') &&
  buildMjs.includes('masterCatalogRows') &&
  (buildMjs.includes('let masterCatalogRows = [];\n  // Optional: if branch cashier credentials') || buildMjs.includes('let masterCatalogRows = [];\r\n  // Optional: if branch cashier credentials')),
  'build-catalog.mjs declares masterCatalogRows outside try{} and imports zero-stock active Web AB master SKUs (e.g. APPLIANCES / BTS-041)'
);

// 2-branch subset distribution (e.g. Tambulig + Bonifacio only) & A&K vs Online Purchase separate sheet grouping
const twoBranchOnly = mathCore.buildSystemInputSheets(sheetItemsSample, {
  includeCost: true,
  distributionMode: 'distributed',
  allowedBranchIds: ['br-tambulig', 'br-bonifacio'],
});
assert.equal(twoBranchOnly.length, 1, 'Subset mode excludes unchecked Molave and empty Bonifacio');
assert.equal(twoBranchOnly[0].headerTitle, 'FOR SYSTEM INPUT: TAMBULIG');

const splitTamBon = mathCore.distributeQtyAcrossBranches(10, { 'br-tambulig': 1, 'br-bonifacio': 1 }, ['br-tambulig', 'br-bonifacio']);
assert.equal(splitTamBon['br-tambulig'] + splitTamBon['br-bonifacio'], 10);
assert.equal(splitTamBon['br-molave'], undefined);

const mixedSupItems = [
  { displayName: 'Infinix Hot 70 4/128gb', supplier: 'A&K', qty: 4, branchQtys: { 'br-molave': 0, 'br-tambulig': 2, 'br-bonifacio': 2 }, cost: 8400, srp: 9450 },
  { displayName: 'Infinix Hot 70 4/128gb', supplier: 'Online Purchase', qty: 2, branchQtys: { 'br-molave': 0, 'br-tambulig': 1, 'br-bonifacio': 1 }, cost: 8250, srp: 9450 },
];
const splitSupSheets = mathCore.buildSystemInputSheets(mixedSupItems, {
  includeCost: true,
  distributionMode: 'distributed',
  allowedBranchIds: ['br-tambulig', 'br-bonifacio'],
  splitBySupplier: true,
});
assert.equal(splitSupSheets.length, 4, 'Two suppliers across two branches yields 4 separate sheets');
assert.equal(splitSupSheets[0].headerTitle, 'FOR SYSTEM INPUT: TAMBULIG (A&K)');
assert.equal(splitSupSheets[1].headerTitle, 'FOR SYSTEM INPUT: TAMBULIG (ONLINE)');
assert.equal(splitSupSheets[0].totalCostValue, 16800);
assert.equal(splitSupSheets[1].totalCostValue, 8250);

for (const id of [
  'posOpenSavedBtn', 'posNewOrderBtn', 'posSavedDrawer', 'posSaveCopyBtn',
  'sysInputGroupTabs', 'sysInputAbCostBlock', 'sysInputAbBulkTabs', 'sysInputAbPickBox',
]) {
  assert(indexHtml.includes(`id="${id}"`), `index.html missing #${id}`);
}
assert(
  appJs.includes('openOrderInPosModal') &&
  appJs.includes('saveInlineSupplierEdit') &&
  appJs.includes('pos_saved_orders') &&
  appJs.includes('buildPosCartSummaryHtml') &&
  appJs.includes('setSysInputAbSelectionMode') &&
  appJs.includes('renderSystemInputAbPickTable'),
  'POS supports editable supplier costs, mixed A&K/Online costing, 2-branch targeting, Saved POS Order reloading, and bulk/per-item AB Main preview costing'
);

// Per-item and bulk AB Main preview price substitution retains original A&K / Online costs
const abOptItems = [
  { displayName: 'Infinix Hot 70 4/128gb', supplier: 'A&K', qty: 8, cost: 8400, costAb: 8459, costWeb: 8459, srp: 9450, previewUseAbMain: false },
  { displayName: 'Infinix Hot 70 4/128gb', supplier: 'Online Purchase', qty: 1, cost: 6980.76, costAb: 8459, costWeb: 8459, srp: 9450, previewUseAbMain: true },
  { displayName: 'Vivo Y05E 4/64gb', supplier: 'Online Purchase', qty: 1, cost: 5649.21, costAb: 0, costWeb: 5799, srp: 7990, previewUseAbMain: false },
  { displayName: 'Custom No-AB Speaker', supplier: 'A&K', qty: 2, cost: 3900, costAb: 0, costWeb: 0, srp: 5990, previewUseAbMain: true },
];
const partialAbSheets = mathCore.buildSystemInputSheets(abOptItems, { includeCost: true, distributionMode: 'single', targetBranchId: 'br-molave' });
assert.equal(partialAbSheets[0].rows.length, 4, 'Per-item AB Main keeps A&K row at 8400 and switches only selected Online row to 8459');
assert.equal(partialAbSheets[0].rows[0].cost, 8400);
assert.equal(partialAbSheets[0].rows[1].cost, 8459);
assert.equal(partialAbSheets[0].rows[2].cost, 5649.21, 'Unchecked Online item retains original 5649.21 cost');
assert.equal(partialAbSheets[0].rows[3].cost, 3900, 'Item without AB/Web cost falls back safely to entered cost');
assert.equal(abOptItems[1].cost, 6980.76, 'Original Online cost on input item object is never overwritten');

const bulkAbItems = abOptItems.map((x) => ({ ...x, previewUseAbMain: true }));
const bulkAbSheets = mathCore.buildSystemInputSheets(bulkAbItems, { includeCost: true, distributionMode: 'single', targetBranchId: 'br-molave' });
assert.equal(bulkAbSheets[0].rows.length, 3, 'Bulk AB Main merges identical model+price+SRP rows when both switch to 8459 AB Main');
assert.equal(bulkAbSheets[0].rows[0].pieces, 9);
assert.equal(bulkAbSheets[0].rows[0].cost, 8459);
assert.equal(bulkAbSheets[0].rows[1].cost, 5799, 'Web AB fallback applies when costAb is 0');

// Preview SRP override retains original Web AB SRP on item while changing sent sheet SRP
const srpOverrideItems = [
  { displayName: 'Oppo A6x 4/64gb', supplier: 'Online Purchase', qty: 1, cost: 5087.52, costAb: 9199, srp: 7990, webSrp: 7990, previewUseAbMain: true, previewSrp: 9690 },
  { displayName: 'Realme C100i 4/128gb', supplier: 'Online Purchase', qty: 1, cost: 6614.01, costAb: 10919, srp: 9990, webSrp: 9990, previewUseAbMain: true, previewSrp: 11490 },
];
const srpAdjSheets = mathCore.buildSystemInputSheets(srpOverrideItems, { includeCost: true, distributionMode: 'single', targetBranchId: 'br-molave' });
assert.equal(srpAdjSheets[0].rows[0].srp, 9690, 'Preview sheet applies adjusted SRP 9690');
assert.equal(srpAdjSheets[0].rows[1].srp, 11490, 'Preview sheet applies adjusted SRP 11490');
assert.equal(srpOverrideItems[0].srp, 7990, 'Original Web AB SRP remains untouched on item');
assert.equal(srpOverrideItems[1].webSrp, 9990, 'webSrp stays intact at 9990');
assert(indexHtml.includes('id="sysInputAbResetSrpBtn"'), 'Preview modal includes Reset All Web SRP button');

// BIR OR Reconciliation, Monthly Books & PHP Non-VAT Tax Estimator tests
const sampleSysSales = [
  { saleKey: 'cash::br-molave::CS-101', sourceType: 'cash', branchId: 'br-molave', date: '2026-12-20', refNo: 'CS-101', amount: 15000 },
  { saleKey: 'dp::br-molave::MO-202', sourceType: 'dp', branchId: 'br-molave', date: '2026-12-21', refNo: 'MO-202', amount: 4500 },
  { saleKey: 'pay::br-tambulig::PAY-9', sourceType: 'coll', branchId: 'br-tambulig', date: '2026-12-22', refNo: 'TM-11', amount: 2200 },
];
const sampleOrs = [
  { id: 'or1', branchId: 'br-molave', date: '2026-12-20', orNo: '000501', saleKey: 'cash::br-molave::CS-101', amount: 15000 },
  { id: 'or2', branchId: 'br-molave', date: '2026-12-24', orNo: '000502', amount: 950, customerName: 'Walk-in Accessory' },
];
const birRec = mathCore.reconcileSalesWithOrRecords(sampleSysSales, sampleOrs);
assert.equal(birRec.totalSystemSales, 21700, 'BIR reconcile sums 100% of Web AB sales');
assert.equal(birRec.matchedOrCount, 1);
assert.equal(birRec.matchedSystemAmount, 15000);
assert.equal(birRec.pendingOrCount, 2);
assert.equal(birRec.pendingOrTotal, 6700, 'Pending OR equals unmatched DP + Collection');
assert.equal(birRec.standaloneOrCount, 1);
assert.equal(birRec.totalOrIssuedAmount, 15950);

assert.equal(mathCore.calcTrainGraduatedTax(250000).tax, 0);
assert.equal(mathCore.calcTrainGraduatedTax(400000).tax, 22500);
assert.equal(mathCore.calcTrainGraduatedTax(800000).tax, 102500);
assert.equal(mathCore.calcTrainGraduatedTax(1200000).tax, 202500);

// Retail gadget case: P500k monthly (P6M annualized > P3M cap), 80% COGS + OpEx -> Itemized beats 40% OSD
const retailTax = mathCore.computePhpNonVatTaxComparison({
  grossSales100Pct: 500000,
  orRecordedSales: 200000, // Must NOT shrink tax base below 100% actual system sales
  cogsTotal: 400000,
  opexTotal: 50000,
  documentedOpex: 10000,
  annualScale: 12,
});
assert.equal(retailTax.grossSales100Pct, 500000, 'Tax estimator always taxes 100% system gross sales');
assert.equal(retailTax.pctTax, 15000, '3% Percentage Tax (2551Q) on 100% gross');
assert.equal(retailTax.exceedsVatThreshold, true, 'P6M annualized exceeds P3M threshold');
assert.equal(retailTax.is8PctEligible, false);
assert.equal(retailTax.recommendedOption, 'ITEMIZED', 'Low-margin gadget retail saves under Itemized Deductions');
assert(retailTax.itemizedSavingsVsOsdProjected > 30000, 'Itemized yields large tax savings over 40% OSD');
assert(retailTax.itemized.missingReceiptTaxGap > 0, 'Missing TIN/receipt OpEx flags measurable tax gap');

const smallBizTax = mathCore.computePhpNonVatTaxComparison({
  grossSales100Pct: 200000,
  cogsTotal: 60000,
  opexTotal: 15000,
  annualScale: 12,
});
assert.equal(smallBizTax.is8PctEligible, true, 'P2.4M annualized is eligible for 8% Flat reference');
assert.equal(smallBizTax.flat8.pctTax, 0);

for (const id of [
  'tab-birBooks', 'birOrReconcileTable', 'birDisbTable',
  'birBooksTotalsForm', 'birTaxCompareTable', 'birEntryModal', 'birPhotoModal',
  'finExpGroupModeTabs', 'finExpFilterSelect', 'finExpSearchInput', 'finAddExpReceiptBtn',
  'birDisbFilterSelect', 'finExpReceiptBadge',
]) {
  assert(indexHtml.includes(`id="${id}"`), `index.html missing #${id}`);
}
assert(
  indexHtml.includes('data-tab="birBooks"') &&
  appJs.includes('loadBirBooksTab') &&
  appJs.includes('uploadBirReceiptPhoto') &&
  appJs.includes('renderFinanceExpensePanels') &&
  appJs.includes('renderExpenseReceiptActionHtml') &&
  appJs.includes("['inventory', 'repos', 'stockswap', 'birBooks']"),
  'Staff & Admin BIR Books UI, Smart Expenses, and Receipt Upload workflow are wired'
);

// Smart Expense Category Aggregation + Receipt Lookup tests
const expSamples = [
  { branch_id: 'br-molave', expense_date: '2026-12-20', expense_type: 'OTHER EXPENSES', particular: 'SSS AND PAG IBIG PAYMENT', amount: 4200 },
  { branch_id: 'br-molave', expense_date: '2026-12-20', expense_type: 'OTHER EXPENSES', particular: 'WATER', amount: 120 },
  { branch_id: 'br-tambulig', expense_date: '2026-12-20', expense_type: 'WATER BILL', particular: 'DEC WATER DISTRICT', amount: 450 },
  { branch_id: 'br-molave', expense_date: '2026-12-21', expense_type: 'OTHER EXPENSES', particular: 'LOAN: SYRA (10K)', amount: 10000 },
  { branch_id: 'br-bonifacio', expense_date: '2026-12-21', expense_type: 'OTHER EXPENSES', particular: 'WASHING MOTOR', amount: 150 },
  { branch_id: 'br-tambulig', expense_date: '2026-12-22', expense_type: 'OTHER EXPENSES', particular: 'DOWNY / ZONROX', amount: 310 },
  { branch_id: 'br-molave', expense_date: '2026-12-22', expense_type: 'OTHER EXPENSES', particular: 'NTC RENEWAL', amount: 1800 },
];
assert.equal(mathCore.classifySmartExpenseCategory(expSamples[0]), 'Govt & Insurance Benefits');
assert.equal(mathCore.classifySmartExpenseCategory(expSamples[1]), 'Staff Meals & Pantry');
assert.equal(mathCore.classifySmartExpenseCategory(expSamples[2]), 'Utilities (Power, Wifi & Water Bill)');
assert.equal(mathCore.classifySmartExpenseCategory(expSamples[3]), 'Staff Loans & Cash Advances');
assert.equal(mathCore.classifySmartExpenseCategory(expSamples[4]), 'Fuel, Motorcycle & Field Ops');
assert.equal(mathCore.classifySmartExpenseCategory(expSamples[5]), 'Office, Store & Cleaning Supplies');
assert.equal(mathCore.classifySmartExpenseCategory(expSamples[6]), 'Permits, Licenses & Taxes');

const sampleDisb = [
  {
    id: 'd1',
    branchId: 'br-molave',
    date: '2026-12-22',
    docNo: 'OR-991',
    supplierTin: '123-456-789-000',
    amount: 1800,
    expKey: mathCore.makeExpenseReceiptKey(expSamples[6]),
    photoImgId: 'bir_img_mol_1',
  },
];
const expLookup = mathCore.buildExpenseReceiptLookup(sampleDisb);
const aggSmart = mathCore.aggregateSmartExpenses(expSamples, [], { groupMode: 'smart', receiptLookup: expLookup });
assert.equal(aggSmart.length, 7, 'Separates 6 OTHER EXPENSES + WATER BILL into 7 distinct Smart categories');
const permitGroup = aggSmart.find((r) => r.category === 'Permits, Licenses & Taxes');
assert(permitGroup && permitGroup.receiptedCount === 1 && permitGroup.tinReadyCount === 1 && permitGroup.total === 1800);
const aggRaw = mathCore.aggregateSmartExpenses(expSamples, [], { groupMode: 'raw', receiptLookup: expLookup });
assert.equal(aggRaw.length, 2, 'Raw mode collapses all 6 OTHER EXPENSES into one raw bucket');

assert(
  mathSrc.includes('recoveredFromInstallmentsList') &&
  mathSrc.includes('unmatchedInstRows') &&
  mathSrc.includes('dupCustUnit') &&
  mathSrc.includes('(?:Account|Acct|Installment)\\s*#?\\s*:\\s*(.+)$/i') &&
  buildMjs.includes('oldRowsOnPage === rows') &&
  buildMjs.includes('reconcileInstallmentsWithList'),
  'math-core.js + build-catalog.mjs preserve spaced account numbers and recover unmatched open accounts from /panel/installments'
);

const workerJsPath = path.resolve(rootDir, '..', 'ab-gadgetz-worker', 'src', 'index.js');
if (fs.existsSync(workerJsPath)) {
  const workerJs = fs.readFileSync(workerJsPath, 'utf8');
  assert(
    workerJs.includes('/api/bir/receipt-photo') &&
    workerJs.includes('state-prefix') &&
    workerJs.includes("prefix.startsWith('bir_book_')") &&
    workerJs.includes('/api/live/inventory') &&
    workerJs.includes('cashierBranchErrors'),
    'Worker defines BIR receipt photo upload/streaming routes, guarded book prefix listing, real-time inventory sync, and safe cashier diagnostics'
  );
}

// POS System Input Preview Format Save & Restore + Original Cost/SRP Retention tests
const prevFmtState = {
  includeCost: true,
  splitBySupplier: true,
  distMode: 'single',
  singleBranchId: 'br-tambulig',
  selectedDistBranches: ['br-tambulig', 'br-bonifacio'],
  showAbPicker: true,
  items: [
    {
      productId: 'p-hot70',
      displayName: 'Infinix Hot 70 4/128gb',
      supplier: 'A&K',
      qty: 8,
      branchQtys: { 'br-molave': 0, 'br-tambulig': 8, 'br-bonifacio': 0 },
      cost: 8400,
      costAb: 8459,
      costWeb: 8459,
      srp: 9450,
      webSrp: 9450,
      previewUseAbMain: false,
      previewSrp: null,
    },
    {
      productId: 'p-hot70',
      displayName: 'Infinix Hot 70 4/128gb',
      supplier: 'Online Purchase',
      qty: 1,
      branchQtys: { 'br-molave': 0, 'br-tambulig': 1, 'br-bonifacio': 0 },
      cost: 6980.76,
      costAb: 8459,
      costWeb: 8459,
      srp: 9450,
      webSrp: 9450,
      previewUseAbMain: true,
      previewSrp: 10490,
    },
    {
      productId: 'p-c100i',
      displayName: 'Realme C100i 4/128gb',
      supplier: 'Online Purchase',
      qty: 1,
      branchQtys: { 'br-molave': 0, 'br-tambulig': 1, 'br-bonifacio': 0 },
      cost: 6614.01,
      costAb: 10919,
      costWeb: 9990,
      srp: 9990,
      webSrp: 9990,
      previewUseAbMain: true,
      previewSrp: 12590,
    },
  ],
};
const capturedFmt = mathCore.captureSysInputPreviewFormat(prevFmtState);
assert(capturedFmt && capturedFmt.singleBranchId === 'br-tambulig', 'Captures branch selector TAMBULIG');
assert.equal(capturedFmt.splitBySupplier, true);
assert(
  capturedFmt.itemOverrides['p-hot70::online purchase']?.useAbMain === true &&
  capturedFmt.itemOverrides['p-hot70::online purchase']?.previewSrp === 10490 &&
  !capturedFmt.itemOverrides['p-hot70::a&k'],
  'Saves Online Purchase override independently from A&K row with same productId'
);

const restoredState = {
  includeCost: false,
  splitBySupplier: false,
  distMode: 'distributed',
  singleBranchId: 'br-molave',
  selectedDistBranches: ['br-molave'],
  showAbPicker: false,
  items: prevFmtState.items.map((x) => ({
    ...x,
    previewUseAbMain: false,
    previewSrp: null,
  })),
};
const applyRes = mathCore.applySysInputPreviewFormat(restoredState, capturedFmt);
assert.equal(applyRes.applied, true);
assert.equal(applyRes.abMainCount, 2);
assert.equal(applyRes.srpOverrideCount, 2);
assert.equal(restoredState.includeCost, true);
assert.equal(restoredState.splitBySupplier, true);
assert.equal(restoredState.distMode, 'single');
assert.equal(restoredState.singleBranchId, 'br-tambulig');
assert.equal(restoredState.items[0].previewUseAbMain, false, 'A&K row remains original');
assert.equal(restoredState.items[0].cost, 8400, 'Original A&K cost retained untouched');
assert.equal(restoredState.items[1].previewUseAbMain, true, 'Online row restores AB Main check');
assert.equal(restoredState.items[1].cost, 6980.76, 'Original Online cost retained untouched');
assert.equal(restoredState.items[1].srp, 9450, 'Original Web AB SRP retained untouched');
assert.equal(restoredState.items[1].previewSrp, 10490, 'Custom Preview SRP restored');
assert.equal(restoredState.items[2].previewSrp, 12590, 'Second Custom Preview SRP restored');

const restoredSheets = mathCore.buildSystemInputSheets(restoredState.items, {
  includeCost: restoredState.includeCost,
  distributionMode: restoredState.distMode,
  targetBranchId: restoredState.singleBranchId,
  splitBySupplier: restoredState.splitBySupplier,
});
assert.equal(restoredSheets.length, 2, 'Restores Separate A&K / Online sheets for TAMBULIG');
assert.equal(restoredSheets[0].headerTitle, 'FOR SYSTEM INPUT: TAMBULIG (A&K)');
assert.equal(restoredSheets[0].rows[0].cost, 8400);
assert.equal(restoredSheets[1].headerTitle, 'FOR SYSTEM INPUT: TAMBULIG (ONLINE)');
assert.equal(restoredSheets[1].rows[0].cost, 8459);
assert.equal(restoredSheets[1].rows[0].srp, 10490);
assert.equal(restoredSheets[1].rows[1].srp, 12590);

restoredState.items[1].previewSrp = null;
restoredState.items[1].previewUseAbMain = false;
const clearedFmt = mathCore.captureSysInputPreviewFormat(restoredState);
const reAppliedAfterClear = {
  ...restoredState,
  items: restoredState.items.map((x) => ({ ...x, previewUseAbMain: true, previewSrp: 99999 })),
};
mathCore.applySysInputPreviewFormat(reAppliedAfterClear, clearedFmt);
assert.equal(reAppliedAfterClear.items[1].previewUseAbMain, false, 'Cleared AB flag stays cleared on reopen');
assert.equal(reAppliedAfterClear.items[1].previewSrp, null, 'Cleared Preview SRP stays Web SRP on reopen');

assert(
  appJs.includes('SYSINPUT_FORMAT_STORAGE_KEY') &&
  appJs.includes('persistSysInputPreviewFormat') &&
  appJs.includes('getSavedFormatForOrder') &&
  appJs.includes('flushSysInputCloudSync') &&
  appJs.includes('scheduleRemotePosSavedOrdersMerge') &&
  appJs.includes('captureSysInputPreviewFormat') &&
  appJs.includes('applySysInputPreviewFormat'),
  'app.js wires preview format save/restore and Cloudflare D1 sync while retaining original cost & SRP'
);

// Monday-only Cashier Stockswap + Demand-Safe Donor Protection tests
const sunInfo = mathCore.getManilaWeekdayInfo(new Date('2026-12-27T10:30:00+08:00'));
assert.equal(sunInfo.isMonday, false);
assert.equal(sunInfo.weekdayName, 'Sunday');
assert.equal(sunInfo.nextMondayIso, '2026-12-28');
assert.equal(sunInfo.weekKey, '2026-12-21');

const monInfo = mathCore.getManilaWeekdayInfo(new Date('2026-12-28T09:00:00+08:00'));
assert.equal(monInfo.isMonday, true);
assert.equal(monInfo.weekdayName, 'Monday');
assert.equal(monInfo.nextMondayIso, '2026-12-28');
assert.equal(monInfo.weekKey, '2026-12-28');

const tueInfo = mathCore.getManilaWeekdayInfo(new Date('2026-12-29T14:00:00+08:00'));
assert.equal(tueInfo.isMonday, false);
assert.equal(tueInfo.nextMondayIso, '2027-01-04');

const swapBranches = [
  { id: 'br-molave', name: 'Molave' },
  { id: 'br-tambulig', name: 'Tambulig' },
  { id: 'br-bonifacio', name: 'Bonifacio' },
];
const swapTestItems = [
  {
    id: 'prd-fast-donor',
    brand: 'Infinix',
    model: 'Hot 70 Pro 5G',
    product_type: 'Cellphones',
    lifecycle_status: 'Active',
    base_price: 16790,
    byBranch: {
      'br-molave': { qtyAvailable: 4 },
      'br-tambulig': { qtyAvailable: 0 },
      'br-bonifacio': { qtyAvailable: 0 },
    },
  },
  {
    id: 'prd-safe-surplus',
    brand: 'Vivo',
    model: 'Y05E 4/64',
    product_type: 'Cellphones',
    lifecycle_status: 'Active',
    base_price: 7990,
    byBranch: {
      'br-molave': { qtyAvailable: 6 },
      'br-tambulig': { qtyAvailable: 0 },
      'br-bonifacio': { qtyAvailable: 1 },
    },
  },
  {
    id: 'prd-slow-to-demand',
    brand: 'Itel',
    model: 'A100Cs 4/64',
    product_type: 'Cellphones',
    lifecycle_status: 'Active',
    base_price: 5450,
    byBranch: {
      'br-molave': { qtyAvailable: 1 },
      'br-tambulig': { qtyAvailable: 2 },
      'br-bonifacio': { qtyAvailable: 0 },
    },
  },
  {
    id: 'prd-slow-no-demand',
    brand: 'Oppo',
    model: 'A6x 4/64',
    product_type: 'Cellphones',
    lifecycle_status: 'Active',
    base_price: 7990,
    byBranch: {
      'br-molave': { qtyAvailable: 1 },
      'br-tambulig': { qtyAvailable: 2 },
      'br-bonifacio': { qtyAvailable: 0 },
    },
  },
];
const swapDemand = {
  'prd-fast-donor::br-molave': { sold30: 3, sold90: 8, allSold: 10 },
  'prd-fast-donor::br-tambulig': { sold30: 2, sold90: 5, allSold: 7 },
  'prd-safe-surplus::br-molave': { sold30: 1, sold90: 3, allSold: 6 },
  'prd-safe-surplus::br-tambulig': { sold30: 2, sold90: 5, allSold: 8 },
  'prd-slow-to-demand::br-tambulig': { sold30: 0, sold90: 0, allSold: 0 },
  'prd-slow-to-demand::br-bonifacio': { sold30: 1, sold90: 2, allSold: 3 },
  'prd-slow-no-demand::br-tambulig': { sold30: 0, sold90: 0, allSold: 0 },
  'prd-slow-no-demand::br-bonifacio': { sold30: 0, sold90: 0, allSold: 0 },
};

const blockedOnSunday = mathCore.computeDemandSafeStockSwaps({
  items: swapTestItems,
  branches: swapBranches,
  demandByProductBranch: swapDemand,
  targetBranchId: 'br-tambulig',
  enforceMonday: true,
  now: new Date('2026-12-27T10:30:00+08:00'),
});
assert.equal(blockedOnSunday.length, 0, 'Cashier swap suggestions must return empty on Sunday when Monday gate is enforced');

const tamOnMonday = mathCore.computeDemandSafeStockSwaps({
  items: swapTestItems,
  branches: swapBranches,
  demandByProductBranch: swapDemand,
  targetBranchId: 'br-tambulig',
  enforceMonday: true,
  now: new Date('2026-12-28T09:00:00+08:00'),
});
assert(
  !tamOnMonday.some((s) => s.productId === 'prd-fast-donor'),
  'Must NOT sacrifice Molave 4-pc fast mover (30d sold 3 -> protected floor 4)'
);
const safeTamSwap = tamOnMonday.find((s) => s.productId === 'prd-safe-surplus');
assert(
  safeTamSwap &&
  safeTamSwap.fromBranchId === 'br-molave' &&
  safeTamSwap.swapQty === 2 &&
  safeTamSwap.fromAfter >= safeTamSwap.fromProtectedFloor &&
  safeTamSwap.fromProtectedFloor >= 2,
  'Transfers 2 surplus pcs from Molave while keeping Molave >= demand floor (2)'
);

const bonOnMonday = mathCore.computeDemandSafeStockSwaps({
  items: swapTestItems,
  branches: swapBranches,
  demandByProductBranch: swapDemand,
  targetBranchId: 'br-bonifacio',
  enforceMonday: true,
  now: new Date('2026-12-28T09:00:00+08:00'),
});
assert(
  bonOnMonday.some((s) => s.productId === 'prd-slow-to-demand' && s.fromBranchId === 'br-tambulig' && s.swapQty === 1),
  'Slow 2-pc donor with 0 demand shares 1 pc to a branch with active demand while keeping 1 pc'
);
assert(
  !bonOnMonday.some((s) => s.productId === 'prd-slow-no-demand'),
  'Slow 2-pc donor does NOT transfer to a branch that also has 0 demand'
);

const tamAfterExistingReq = mathCore.computeDemandSafeStockSwaps({
  items: swapTestItems,
  branches: swapBranches,
  demandByProductBranch: swapDemand,
  targetBranchId: 'br-tambulig',
  enforceMonday: true,
  now: new Date('2026-12-28T09:00:00+08:00'),
  existingRequests: [
    {
      weekKey: '2026-12-28',
      productId: 'prd-safe-surplus',
      fromBranchId: 'br-molave',
      toBranchId: 'br-tambulig',
      qty: 2,
      status: 'Pending',
    },
  ],
});
assert(
  !tamAfterExistingReq.some((s) => s.productId === 'prd-safe-surplus'),
  'Submits reserve incoming/outgoing units so same Monday surplus is not double-suggested'
);

for (const id of [
  'tab-stockswap', 'cashierQuickSwapBtn', 'cashierSwapMondayBanner',
  'cashierSwapSuggestionsCard', 'cashierSwapSuggestionsList', 'cashierSubmitSwapsBtn',
  'adminSwapRequestsPanel', 'adminSwapWindowNote',
]) {
  assert(indexHtml.includes(`id="${id}"`), `index.html missing #${id}`);
}
assert(
  indexHtml.includes('data-tab="stockswap"') &&
  buildMjs.includes('planning: planningSummary') &&
  appJs.includes('STOCKSWAP_REQUESTS_KEY') &&
  appJs.includes('loadCashierStockSwapTab') &&
  appJs.includes('handleCashierSuggestSwapsClick') &&
  appJs.includes('submitCashierStockSwapRequests') &&
  appJs.includes('renderAdminSwapRequestsPanel') &&
  appJs.includes('computeDemandSafeStockSwaps') &&
  appJs.includes('getManilaWeekdayInfo'),
  'Cashier Monday Stockswap button, demand-safe logic, staff-bundle planning, and Owner queue are wired'
);

// Repo Cloned Inventory UI + Zero "Possible Income" in Cashier Portal tests
for (const id of [
  'cashierRepoHeaderActions', 'invDatePdfWrap', 'repoDatePdfWrap',
  'repoFilterBar', 'repoCatalogFilters', 'repoPriceRange',
  'repoRamRom', 'repoPriceSortBtn',
]) {
  assert(indexHtml.includes(`id="${id}"`), `index.html missing #${id}`);
}

const repoKpiFnMatch = appJs.match(/function updateRepoHeaderKpis\([\s\S]*?(?=\r?\nfunction buildRepoGroupedCards)/);
const repoCardFnMatch = appJs.match(/function renderRepoCardHtml\([\s\S]*?(?=\r?\nfunction renderRepoBrandGrid)/);
assert(repoKpiFnMatch && repoCardFnMatch, 'updateRepoHeaderKpis and renderRepoCardHtml found in app.js');
const kpiGridMock = { innerHTML: '' };
const repoUiCtx = vm.createContext({
  fmtNum: (n) => Number(n || 0).toLocaleString('en-US'),
  fmtCurrency: (n) => `₱${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  renderAppRepoBrandThumb: () => '<div></div>',
  state: { activeTab: 'repos', activeInvTool: null },
  document: { getElementById: (id) => (id === 'inventorySummaryGrid' ? kpiGridMock : null) },
  Number,
  String,
  Infinity,
});
vm.runInContext(`${repoKpiFnMatch[0]}; ${repoCardFnMatch[0]};`, repoUiCtx);

repoUiCtx.updateRepoHeaderKpis({
  inInvCount: 25,
  inInvModelCount: 18,
  inInvOrigCost: 110000,
  inInvResaleCash: 144000,
  inInvSrpTotal: 151550,
  inInvGainLoss: 34000,
  depDueCount: 12,
  isOwnerView: false,
});
assert(
  kpiGridMock.innerHTML.includes('TOTAL') &&
  kpiGridMock.innerHTML.includes('25 units') &&
  kpiGridMock.innerHTML.includes('18 models available') &&
  !kpiGridMock.innerHTML.includes('POSSIBLE INCOME') &&
  !kpiGridMock.innerHTML.includes('144,000'),
  'Cashier Repo KPI summary clones Inventory TOTAL format and omits Possible Income'
);

repoUiCtx.updateRepoHeaderKpis({
  inInvCount: 25,
  inInvModelCount: 18,
  inInvOrigCost: 110000,
  inInvResaleCash: 144000,
  inInvSrpTotal: 151550,
  inInvGainLoss: 34000,
  depDueCount: 12,
  isOwnerView: true,
});
assert(
  kpiGridMock.innerHTML.includes('POSSIBLE INCOME IF SOLD') &&
  kpiGridMock.innerHTML.includes('144,000'),
  'Owner Admin Portal retains POSSIBLE INCOME IF SOLD card'
);

const sampleRepoCardGroup = {
  groupKey: 'INFINIX::HOT 70',
  brand: 'Infinix',
  displayModel: 'Infinix Hot 70 4/128',
  assets: { imageUrl: '' },
  units: [{ repoKey: 'rk-1', account_no: 'MO-100', repo_date: '2026-12-01' }],
  byBranch: { 'br-molave': 1 },
  inInvCnt: 1,
  untaggedCnt: 0,
  damagedCnt: 0,
  soldCnt: 0,
  finalCnt: 0,
  minSrp: 7200,
  maxSrp: 7200,
  minCash: 6800,
  maxCash: 6800,
  possibleIncomeCash: 6800,
  refResaleCash: 6800,
};
const cashierCardHtml = repoUiCtx.renderRepoCardHtml(sampleRepoCardGroup, [{ id: 'br-molave', name: 'Molave' }], false);
const ownerCardHtml = repoUiCtx.renderRepoCardHtml(sampleRepoCardGroup, [{ id: 'br-molave', name: 'Molave' }], true);
assert(
  !cashierCardHtml.includes('Possible Income') &&
  !cashierCardHtml.includes('repo-card-income-row') &&
  cashierCardHtml.includes('Repo SRP:') &&
  cashierCardHtml.includes('Cash:'),
  'Cashier Repo product card shows Repo SRP & Cash while omitting Possible Income row'
);
assert(
  ownerCardHtml.includes('Possible Income') &&
  ownerCardHtml.includes('repo-card-income-row'),
  'Owner Repo product card keeps Possible Income row'
);

// Web AB Stockswap Reconciliation & Removal of Monday Policy Details tests
assert(
  !appJs.includes('so branches do not swap') &&
  !appJs.includes('Next swap window') &&
  !indexHtml.includes('available every Monday only') &&
  !appJs.includes('available every Monday only'),
  'Removes verbose Monday policy explanation text from Cashier & Admin Stockswap banners'
);

const recAppReqs = [
  {
    id: 'SWP-1',
    requestedDate: '2026-12-19',
    fromBranchId: 'br-molave',
    fromBranch: 'Molave',
    toBranchId: 'br-tambulig',
    toBranch: 'Tambulig',
    productId: 'prd-hot70',
    sku: 'INFINIX-022',
    brand: 'Infinix',
    model: 'Hot 70 4/128gb',
    qty: 1,
    status: 'Approved',
  },
  {
    id: 'SWP-2',
    requestedDate: '2026-12-19',
    fromBranchId: 'br-molave',
    fromBranch: 'Molave',
    toBranchId: 'br-tambulig',
    toBranch: 'Tambulig',
    productId: 'prd-smart20-464',
    sku: 'INFINIX-099',
    brand: 'Infinix',
    model: 'Smart 20 4/64gb',
    qty: 1,
    status: 'Pending',
  },
  {
    id: 'SWP-3',
    requestedDate: '2026-12-20',
    fromBranchId: 'br-molave',
    fromBranch: 'Molave',
    toBranchId: 'br-bonifacio',
    toBranch: 'Bonifacio',
    productId: 'prd-vivo-y05',
    brand: 'Vivo',
    model: 'Y05E 4/64',
    qty: 1,
    status: 'Approved',
  },
  {
    id: 'SWP-4',
    requestedDate: '2026-12-21',
    fromBranchId: 'br-tambulig',
    fromBranch: 'Tambulig',
    toBranchId: 'br-molave',
    toBranch: 'Molave',
    productId: 'prd-a100c',
    brand: 'Itel',
    model: 'A100Cs 4/64',
    qty: 1,
    status: 'Approved',
  },
];
const sampleWebSwaps = [
  {
    id: 'TR-JCS-MO-2026-0079',
    kind: 'transfer',
    date: '2026-12-19',
    swNo: 'JCS-MO-2026-0079',
    fromBranchId: 'br-molave',
    fromBranch: 'Molave',
    toBranchId: 'br-tambulig',
    toBranch: 'Tambulig',
    status: 'RECIEVED',
    items: [{ code: 'INFINIX-022', productName: 'Infinix Hot 70 4/128', qty: 1 }],
  },
  {
    id: 'TR-BAG-MO-2026-0078',
    kind: 'transfer',
    date: '2026-12-20',
    swNo: 'BAG-MO-2026-0078',
    fromBranchId: 'br-molave',
    fromBranch: 'Molave',
    toBranchId: 'br-bonifacio',
    toBranch: 'Bonifacio',
    status: 'INITIAL',
    items: [],
  },
];
const recOut = mathCore.reconcileStockSwapsWithWebAb(recAppReqs, sampleWebSwaps);
assert.equal(recOut.requests[0].webMatchState, 'MATCHED_RECEIVED', 'SWP-1 matches JCS-MO-2026-0079 RECIEVED on Web AB');
assert.equal(recOut.requests[0].matchedWebSwap.swNo, 'JCS-MO-2026-0079');
assert.equal(recOut.requests[1].webMatchState, 'NOT_IN_WEB_AB', 'Smart 20 4/64 does not false-match Hot 70 4/128 transfer');
assert.equal(recOut.requests[2].webMatchState, 'CANDIDATE_WEB_AB', 'Header-only Web AB row surfaces as candidate SW # match');
assert.equal(recOut.requests[3].webMatchState, 'NOT_IN_WEB_AB');
assert.equal(recOut.summary.matchedReceived, 1);
assert.equal(recOut.summary.candidateMatch, 1);
assert.equal(recOut.summary.notInWebAb, 2);

for (const id of [
  'adminWebSwapsMirrorWrap', 'webSwapDetailModal',
]) {
  assert(indexHtml.includes(`id="${id}"`), `index.html missing #${id}`);
}
assert(
  buildMjs.includes('fetchWebStockSwapsForBranch') &&
  buildMjs.includes('webStockSwaps') &&
  buildMjs.includes('buildWebStockSwapsFromMovements') &&
  buildMjs.includes('ref_no') &&
  appJs.includes('reconcileStockSwapsWithWebAb') &&
  appJs.includes('buildWebStockSwapsFromMovements') &&
  appJs.includes('renderWebAbStockSwapMirror') &&
  appJs.includes('linkStockSwapToWebAbSwNo') &&
  appJs.includes('openWebSwapDetailModal'),
  'Web AB Stockswaps scraping, Stock Card transfer reconstruction, mirror panels, and SW # matching are wired across build-catalog, math-core, and portals'
);

const rebuiltSwaps = mathCore.buildWebStockSwapsFromMovements([
  {
    id: 'sc-br-molave-prd-honor-123-2026-12-19-JCS-MO-2026-0079',
    branch_id: 'br-molave',
    product_id: 'prd-honor-123',
    sku: 'HONOR-123',
    model: 'X5c Plus 4/128gb',
    delta_qty: -1,
    movement_type: 'STOCKCARD_TRANSFER',
    recorded_at: '2026-12-19T12:00:00.000Z',
  },
  {
    id: 'sc-br-molave-prd-honor-123-2026-12-19-JCS-MO-2026-0079',
    branch_id: 'br-molave',
    product_id: 'prd-honor-123',
    sku: 'HONOR-123',
    model: 'X5c Plus 4/128gb',
    delta_qty: -1,
    movement_type: 'STOCKCARD_TRANSFER',
    recorded_at: '2026-12-19T12:00:00.000Z',
  },
  {
    id: 'sc-br-tambulig-prd-honor-123-2026-12-19-JCS-MO-2026-0079',
    branch_id: 'br-tambulig',
    product_id: 'prd-honor-123',
    sku: 'HONOR-123',
    model: 'X5c Plus 4/128gb',
    delta_qty: 1,
    movement_type: 'STOCKCARD_TRANSFER',
    recorded_at: '2026-12-19T12:00:00.000Z',
  },
  {
    id: 'sc-br-tambulig-prd-repo-365-2026-12-27-SYW-TM-2026-2779',
    branch_id: 'br-tambulig',
    product_id: 'prd-repo-365',
    sku: 'REPO-365',
    model: 'TECNO SPARK GO 3 4/64GB (REPO)',
    delta_qty: 1,
    ref_no: 'SYW-TM-2026-2779',
    movement_type: 'STOCKCARD_DELIVERY',
    recorded_at: '2026-12-27T12:00:00.000Z',
  },
], [
  {
    id: 'TR-SYW-TM-2026-2779',
    kind: 'transfer',
    date: '2026-12-27',
    swNo: 'SYW-TM-2026-2779',
    fromBranchId: '',
    fromBranch: 'Other Branch',
    toBranchId: 'br-tambulig',
    toBranch: 'Tambulig',
    status: 'RECIEVED',
    items: [{ productName: 'TECNO SPARK GO 3 4/64GB (REPO)', qty: 1 }],
  },
]);
assert.equal(rebuiltSwaps.length, 1, 'Excludes STOCKCARD_DELIVERY and evicts stale non-transfer rows from existingSwaps');
assert.equal(rebuiltSwaps[0].swNo, 'JCS-MO-2026-0079');
assert.equal(rebuiltSwaps[0].fromBranchId, 'br-molave');
assert.equal(rebuiltSwaps[0].toBranchId, 'br-tambulig');
assert.equal(rebuiltSwaps[0].status, 'RECIEVED');
assert.equal(rebuiltSwaps[0].items.length, 1);
assert.equal(rebuiltSwaps[0].items[0].qty, 1, 'Bidirectional and duplicate Stock Card entries do not double-count qty');
assert(
  !buildMjs.includes('createRequire') && buildMjs.includes('mathCoreSandbox.ABMathCore'),
  'build-catalog.mjs loads UMD math-core.js safely via vm.runInNewContext under type:module'
);

// Live Inventory + Received Deliveries real-time overlay regression tests
const baseInvSample = {
  branches: [
    { id: 'br-molave', name: 'Molave', code: 'MOLAVE', cash_discount_pct: 5, is_active: 1 },
    { id: 'br-tambulig', name: 'Tambulig', code: 'TAMBULIG', cash_discount_pct: 5, is_active: 1 },
    { id: 'br-bonifacio', name: 'Bonifacio', code: 'BONIFACIO', cash_discount_pct: 3, is_active: 1 },
  ],
  items: [
    {
      id: 'prd-hot70',
      sku: 'INFINIX-018',
      website_codes: 'INFINIX-018',
      brand: 'Infinix',
      model: 'Hot 70 4/128gb',
      name: 'Infinix Hot 70 4/128gb',
      category: 'Cellphones',
      product_type: 'Cellphones',
      cost_price: 8400,
      base_price: 9450,
      lifecycle_status: 'Active',
      byBranch: {
        'br-molave': { qtyOnHand: 6, qtyReserved: 0, qtyAvailable: 6, reorderPoint: 2, maxStock: 6, cashUnitPrice: 8978, potentialCashSales: 53868, status: 'HEALTHY' },
        'br-tambulig': { qtyOnHand: 0, qtyReserved: 0, qtyAvailable: 0, reorderPoint: 2, maxStock: 6, cashUnitPrice: 8978, potentialCashSales: 0, status: 'OUT' },
        'br-bonifacio': { qtyOnHand: 1, qtyReserved: 0, qtyAvailable: 1, reorderPoint: 2, maxStock: 6, cashUnitPrice: 9167, potentialCashSales: 9167, status: 'LOW' },
      },
    },
    {
      id: 'prd-hot70pro-6256',
      sku: 'INFINIX - 040',
      website_codes: 'INFINIX - 040,INFINIX-040',
      brand: 'Infinix',
      model: 'Hot 70 Pro 5g 6/256gb',
      name: 'Infinix Hot 70 Pro 5g 6/256gb',
      category: 'Cellphones',
      product_type: 'Cellphones',
      cost_price: 15000,
      base_price: 17790,
      lifecycle_status: 'Active',
      byBranch: {
        'br-molave': { qtyOnHand: 2, qtyReserved: 0, qtyAvailable: 2, reorderPoint: 2, maxStock: 6, cashUnitPrice: 16901, potentialCashSales: 33802, status: 'LOW' },
        'br-tambulig': { qtyOnHand: 0, qtyReserved: 0, qtyAvailable: 0, reorderPoint: 2, maxStock: 6, cashUnitPrice: 16901, potentialCashSales: 0, status: 'OUT' },
        'br-bonifacio': { qtyOnHand: 0, qtyReserved: 0, qtyAvailable: 0, reorderPoint: 2, maxStock: 6, cashUnitPrice: 17256, potentialCashSales: 0, status: 'OUT' },
      },
    },
  ],
  summary: { totalSkus: 2, activeBranches: 3, totalStockValue: 88800, lowStockCount: 2, outOfStockCount: 3 },
};

const baseDelivsSample = [
  { portalDeliveryId: 7421, deliveryDate: '2026-12-27', deliveryNo: 'KLK-TM-2026-2787', branchId: 'br-tambulig', status: 'DELIVERY', totalDeliveredQty: 11, totalReceivedQty: 0, items: [] },
];

const staleLive = mathCore.applyLiveInventorySnapshot(baseInvSample, baseDelivsSample, {
  syncedAt: '2026-12-27T08:20:00.000Z',
  branchesOk: ['br-tambulig'],
  stockedByBranch: { 'br-tambulig': [{ code: 'INFINIX-018', name: 'Infinix Hot 70 4/128gb', category: 'Cellphones', price: 9450, qty: 0 }] },
  deliveries: [],
}, { baseSyncedAt: '2026-12-27T08:24:34.362Z' });
assert.equal(staleLive.applied, false);
assert.equal(staleLive.reason, 'stale_worker_snapshot', 'Older Worker cache never overwrites newer GitHub snapshot');

const freshLive = mathCore.applyLiveInventorySnapshot(baseInvSample, baseDelivsSample, {
  syncedAt: '2026-12-27T08:25:10.000Z',
  branchesOk: ['br-molave', 'br-tambulig'],
  stockedByBranch: {
    'br-molave': [
      { code: 'INFINIX-018', name: 'Infinix Hot 70 4/128gb', category: 'Cellphones', price: 9450, qty: 5 },
      { code: 'INFINIX - 040', name: 'Infinix Hot 70 Pro 5g 6/256gb', category: 'Cellphones', price: 17790, qty: 2 },
    ],
    'br-tambulig': [
      { code: 'INFINIX-018', name: 'Infinix Hot 70 4/128gb', category: 'Cellphones', price: 9450, qty: 9 },
      { code: 'INFINIX-040', name: 'Infinix Hot 70 Pro 5g 6/256gb', category: 'Cellphones', price: 17790, qty: 1 },
      { code: 'BTS-999', name: 'BLUETOOTH SPEAKER - BRODU 999', category: 'APPLIANCES', price: 4500, qty: 3 },
    ],
  },
  deliveries: [
    {
      portalDeliveryId: 7421,
      deliveryDate: '2026-12-27',
      deliveryNo: 'KLK-TM-2026-2787',
      branchId: 'br-tambulig',
      status: 'RECEIVED',
      totalDeliveredQty: 10,
      totalReceivedQty: 10,
      items: [
        { code: 'INFINIX-018', productName: 'Infinix Hot 70 4/128gb', productId: '', deliveredQty: 9, receivedQty: 9 },
        { code: 'INFINIX- 040', productName: 'Infinix Hot 70 Pro 5g 6/256gb', productId: '', deliveredQty: 1, receivedQty: 1 },
      ],
    },
  ],
}, { baseSyncedAt: '2026-12-27T08:24:34.362Z' });

assert.equal(freshLive.applied, true);
assert.equal(freshLive.changed, true);
assert.equal(freshLive.deliveriesChanged, true);
assert.equal(freshLive.addedSkus, 1, 'New SKU from received delivery is synthesized immediately');
const tmHot70 = freshLive.inventory.items.find((x) => x.id === 'prd-hot70').byBranch['br-tambulig'];
const boHot70 = freshLive.inventory.items.find((x) => x.id === 'prd-hot70').byBranch['br-bonifacio'];
const tmHot70Pro = freshLive.inventory.items.find((x) => x.id === 'prd-hot70pro-6256').byBranch['br-tambulig'];
const btsNew = freshLive.inventory.items.find((x) => x.sku === 'BTS-999');
assert.equal(tmHot70.qtyOnHand, 9, 'Tambulig stock updates real time when delivery is RECEIVED');
assert.equal(tmHot70.status, 'HEALTHY');
assert.equal(tmHot70Pro.qtyOnHand, 1, 'Spaced SKU matches normalized delivery code');
assert.equal(boHot70.qtyOnHand, 1, 'Branch absent from branchesOk retains existing qty safely');
assert.equal(btsNew?.product_type, 'Accessories');
assert.equal(btsNew?.byBranch['br-tambulig'].qtyOnHand, 3);
assert.equal(freshLive.allDeliveries[0].status, 'RECEIVED');
assert.equal(freshLive.allDeliveries[0].items[1].productId, 'prd-hot70pro-6256');

// Strict-mode & unchanged-deliveries regression test (must never throw ReferenceError: deliveriesChanged is not defined)
const unchangedLive = mathCore.applyLiveInventorySnapshot(freshLive.inventory, freshLive.allDeliveries, {
  syncedAt: '2026-12-27T08:30:00.000Z',
  branchesOk: ['br-molave', 'br-tambulig'],
  stockedByBranch: {
    'br-molave': [
      { code: 'INFINIX-018', name: 'Infinix Hot 70 4/128gb', category: 'Cellphones', price: 9450, qty: 5 },
      { code: 'INFINIX - 040', name: 'Infinix Hot 70 Pro 5g 6/256gb', category: 'Cellphones', price: 17790, qty: 2 },
    ],
    'br-tambulig': [
      { code: 'INFINIX-018', name: 'Infinix Hot 70 4/128gb', category: 'Cellphones', price: 9450, qty: 9 },
      { code: 'INFINIX-040', name: 'Infinix Hot 70 Pro 5g 6/256gb', category: 'Cellphones', price: 17790, qty: 1 },
      { code: 'BTS-999', name: 'BLUETOOTH SPEAKER - BRODU 999', category: 'APPLIANCES', price: 4500, qty: 3 },
    ],
  },
  deliveries: freshLive.allDeliveries,
}, { baseSyncedAt: '2026-12-27T08:25:10.000Z' });
assert.equal(unchangedLive.applied, true);
assert.equal(unchangedLive.deliveriesChanged, false);

// Strict-mode parse/run check of math-core.js + Cash Flow concurrency/negative-adjustment guards
new Function('"use strict";\n' + fs.readFileSync(path.join(rootDir, 'public/math-core.js'), 'utf8'))();
assert(
  indexHtml.includes('id="cashierSwapPrintModal" class="calc-modal hidden"') &&
  indexHtml.includes('id="adminSwapPrintAllBtn"') &&
  indexHtml.includes('id="cashierSwapPrintSheet"') &&
  indexHtml.includes('id="cashierSwapPrintAllBtn"') &&
  !indexHtml.includes('Transferring branch keeps its full 30-day demand buffer') &&
  appJs.includes('openCashierSwapPrintPreview') &&
  appJs.includes('swap-print-btn') &&
  appJs.includes('adminSwapPrintAllBtn') &&
  appJs.includes('cashier-branch-copy-btn') &&
  appJs.includes('cashier-branch-print-btn') &&
  appJs.includes('filter((s) => s.fromBranchId === branchId)') &&
  appJs.includes('printing-swap-slip') &&
  stylesCss.includes('.calc-modal,') &&
  stylesCss.includes('.pos-modal {'),
  'Admin & Cashier Stockswap include working centered Copy + Print Preview modal'
);
assert(
  indexHtml.includes('id="cfPrevDayBtn"') &&
  indexHtml.includes('id="cfNextDayBtn"') &&
  appJs.includes('shiftCfDay') &&
  appJs.includes("getElementById('cfPrevDayBtn')") &&
  appJs.includes("getElementById('cfNextDayBtn')"),
  'Daily Cash Flow has backward/forward day navigation arrows wired end-to-end'
);
assert(
  appJs.includes('bundle._chunkPromises') &&
  appJs.includes('hasCriticalData') &&
  appJs.includes('amt === 0') &&
  appJs.includes("'cashflow', 'sales', 'finance'"),
  'app.js deduplicates concurrent chunks, refuses to cache failed all-zero sales snapshots, and includes negative payment adjustments'
);
assert(
  appJs.includes('fetchWorkerLiveInventory') &&
  appJs.includes('applyWorkerInventoryToBundle') &&
  appJs.includes('applyLiveInventorySnapshot'),
  'app.js integrates live Worker inventory polling & delivery reconciliation'
);

const zProds = [
  { id: 'portal-INFINIX-039', sku: 'INFINIX- 039', brand: 'Infinix', model: 'INFINIX HOT 70 PRO 5G (6/128)', name: 'INFINIX HOT 70 PRO 5G (6/128)', cost_price: 0 },
  { id: 'portal-INFINIX-040', sku: 'INFINIX - 040', brand: 'Infinix', model: 'INFINIX HOT 70 PRO 5G (6/256)', name: 'INFINIX HOT 70 PRO 5G (6/256)', cost_price: 0 },
  { id: 'portal-BTS-041', sku: 'BTS-041', brand: 'BLUETOOTH', model: 'BTS 2802 SPEAKER', name: 'BTS 2802 SPEAKER', cost_price: 0 },
  { id: 'prd-existing', sku: 'ITEL-072', brand: 'Itel', model: 'A100Cs 3/128gb', name: 'Itel A100Cs 3/128gb', cost_price: 5059 },
];
const zFilled = mathCore.resolveZeroCostFromSavedSources(
  zProds,
  {
    orders: [{
      items: [
        { productId: 'custom::infinix-hot-70-pro-5g-6-128gb', sku: 'CUSTOM', model: 'Infinix Hot 70 Pro 5g 6/128gb', supplier: 'A&K', unitCost: 14700 },
        { productId: 'custom::infinix-hot-70-pro-5g-8-256gb', sku: 'CUSTOM', model: 'Infinix Hot 70 Pro 5g 8/256gb', supplier: 'A&K', unitCost: 16600 },
        { productId: 'custom::bluetooth-speaker-brodu-2802', sku: 'CUSTOM', model: 'Bluetooth Speaker-Brodu 2802', supplier: 'A&K', unitCost: 3900 },
        { productId: 'prd-existing', sku: 'ITEL-072', model: 'A100Cs 3/128gb', supplier: 'A&K', unitCost: 9999 },
      ],
    }],
  },
  null,
  []
);
assert.equal(zFilled, 2);
assert.equal(zProds[0].cost_price, 14700, 'Matches custom POS 6/128 unit onto portal-INFINIX-039');
assert.equal(zProds[0].cost_ak, 14700);
assert.equal(zProds[1].cost_price, 0, 'Does not false-match 8/256 POS cost onto 6/256 SKU');
assert.equal(zProds[2].cost_price, 3900, 'Matches Brodu 2802 POS speaker onto BTS-041');
assert.equal(zProds[3].cost_price, 5059, 'Never overwrites existing non-zero Web AB cost_price');
assert(
  buildMjs.includes('resolveZeroCostFromSavedSources') &&
  buildMjs.includes("fetchWithRetry(`${PORTAL_BASE}/panel/installments?page=${page}`") &&
  buildMjs.includes('reconcileInstallmentsWithList'),
  'build-catalog.mjs wires zero-cost POS recovery & resilient installments reconciliation'
);

// Installments parser & duplicate-account_no / open-priority reconciliation tests
const parsedCell1 = mathCore.parseInstallmentCell('INFINIX SMART 20 (4/128) <!-- INSTALLMENT #: MO-26-9496-04 --> Account #: MO-281-04-26');
assert.equal(parsedCell1.unitClean, 'INFINIX SMART 20 (4/128)');
assert.equal(parsedCell1.acctNo, 'MO-281-04-26');
const parsedCell2 = mathCore.parseInstallmentCell('TECNO SPARK GO 3 (4/64) Installment #: TM-26-999-12');
assert.equal(parsedCell2.unitClean, 'TECNO SPARK GO 3 (4/64)');
assert.equal(parsedCell2.acctNo, 'TM-26-999-12');

const sampleLiveInst = [
  { branch_id: 'br-tambulig', branch_name: 'Tambulig', sale_date: '2026-09-29', unit: 'INFINIX SMART 20 (4/128)', amount: 10200, term: 6, monthly: 1700, deposit: 0, principal_amount: 4500 },
  { branch_id: 'br-tambulig', branch_name: 'Tambulig', sale_date: '2025-12-23', unit: 'REDMI 14C (4/128)', amount: 6800, term: 6, monthly: 1135, deposit: 500, principal_amount: 4500 },
];
const sampleListRows = [
  { branchId: 'br-tambulig', saleDate: '2026-09-29', unitClean: 'INFINIX SMART 20 (4/128)', acctNo: 'TM-26-487-09', custName: 'PUNZALAN, MERLYN', mon: 1700, bal: 0, st: 'canceled', ph: '' },
  { branchId: 'br-tambulig', saleDate: '2026-09-29', unitClean: 'INFINIX SMART 20 (4/128)', acctNo: 'TM-09-487-26', custName: 'PUNZALAN, MERLYN', mon: 1700, bal: 6800, st: 'partially paid', ph: '09123456789' },
  { branchId: 'br-tambulig', saleDate: '2025-12-23', unitClean: 'REDMI 14C (4/128)', acctNo: '26-372-07', custName: 'MOLIJON, CELSO', mon: 1135, bal: 0, st: 'paid', ph: '' },
  { branchId: 'br-tambulig', saleDate: '2026-07-28', unitClean: 'INFINIX SMART 20 (4/64)', acctNo: '26-372-07', custName: 'MOLIJON, CELSO', mon: 1700, bal: 6800, st: 'partially paid', ph: '' },
];
const recInstStats = mathCore.reconcileInstallmentsWithList({
  liveInstallments: sampleLiveInst,
  listRows: sampleListRows,
  branchNames: { 'br-tambulig': 'Tambulig' },
});
assert.equal(recInstStats.recovered, 1, 'Recovers open second contract reusing an account_no');
const punzalanOpen = sampleLiveInst.find((x) => x.acctNo === 'TM-09-487-26' || x.account_no === 'TM-09-487-26');
const celsoOpen = sampleLiveInst.find((x) => x.account_no === '26-372-07' && x.balance === 6800);
assert.equal(punzalanOpen?.status, 'partially paid', 'Open row claims open franchise/installments slot ahead of canceled row');
assert.equal(celsoOpen?.recoveredFromInstallmentsList, true);
assert.equal(celsoOpen?.balance, 6800);

// Public Catalog Direct Inquiry (Call, Pre-Addressed SMS & Messenger) tests
const phone1 = mathCore.normalizePhPhoneContact('0917-123-4567');
assert.equal(phone1.valid, true);
assert.equal(phone1.e164, '+639171234567');
assert.equal(phone1.display, '0917 123 4567');
assert.equal(phone1.telHref, 'tel:+639171234567');
const phoneBad = mathCore.normalizePhPhoneContact('abc');
assert.equal(phoneBad.valid, false);

assert.equal(mathCore.normalizeMessengerLink('m.me/abgadgetzmolave'), 'https://m.me/abgadgetzmolave');
assert.equal(mathCore.normalizeMessengerLink('@abgadgetztambulig'), 'https://m.me/abgadgetztambulig');
assert.equal(mathCore.normalizeMessengerLink('https://www.facebook.com/abgadgetz'), 'https://www.facebook.com/abgadgetz');
assert.equal(mathCore.normalizeMessengerLink('javascript:alert(1)'), '');

const inqFull = mathCore.buildBranchInquiryLinks({
  branch: { name: 'Molave', phone: '09171234567', messengerUrl: 'm.me/abgadgetzmolave' },
  message: 'Hi Molave! Infinix Hot 70',
  userAgent: 'Mozilla/5.0 (Linux; Android 14)',
});
assert.equal(inqFull.hasPhone, true);
assert.equal(inqFull.hasMessenger, true);
assert.equal(inqFull.callHref, 'tel:+639171234567');
assert(inqFull.smsHref.startsWith('sms:+639171234567?body='));
assert.equal(inqFull.messengerHref, 'https://m.me/abgadgetzmolave?text=Hi%20Molave!%20Infinix%20Hot%2070');

const inqIos = mathCore.buildBranchInquiryLinks({
  branch: { name: 'Tambulig', phone: '+639981112222', messengerUrl: '' },
  message: 'Test iOS',
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
});
assert(inqIos.smsHref.startsWith('sms:+639981112222&body='), 'iOS uses &body= separator for pre-addressed SMS');
assert.equal(inqIos.hasMessenger, false);

const inqEmpty = mathCore.buildBranchInquiryLinks({
  branch: { name: 'Bonifacio' },
  message: 'Hello',
});
assert.equal(inqEmpty.hasPhone, false);
assert.equal(inqEmpty.callHref, '');
assert.equal(inqEmpty.smsHref, 'sms:?body=Hello');

// Incentive Sharing (Memo 0125-110926, eff. Nov 1, 2026) pure unit tests
const shCol = mathCore.computeIncentiveSharing(10000, { scheme: 'collection', ciCount: 2, soloOrNoManager: false });
assert.equal(shCol.collectorPool, 7000);
assert.equal(shCol.perCollector, 3500);
assert.equal(shCol.manager, 1500);
assert.equal(shCol.supervisor, 1000);
assert.equal(shCol.cashier, 500);
assert.equal(shCol.combinedMgrCashier, 2000);

const shBelow = mathCore.computeIncentiveSharing(10000, { scheme: 'below30k', ciCount: 1, soloOrNoManager: true });
assert.equal(shBelow.collectorPool, 7500);
assert.equal(shBelow.perCollector, 7500);
assert.equal(shBelow.manager, 1500);
assert.equal(shBelow.cashier, 500);
assert.equal(shBelow.supervisor, 500);
assert.equal(shBelow.combinedMgrCashier, 2000);
assert.equal(shBelow.soloOrNoManager, true);

// Per-100 Account Groups & Bracket Summary pure unit tests
const grpA = mathCore.parseInstallmentAccountGroup('MO-613-08-25', '2025-08-29');
assert.equal(grpA.groupLabel, 'CY 2025 (601-700)');
const grpB = mathCore.parseInstallmentAccountGroup('TM-09-486-26', '2026-09-12');
assert.equal(grpB.groupLabel, 'CY 2026 (401-500)');
const b30kSum = mathCore.summarize100AccountGroups([
  { branch_id: 'br-molave', account_no: 'MO-001-01-24', sale_date: '2024-01-10', balance: 4823, status: 'active' },
  { branch_id: 'br-molave', account_no: 'MO-002-01-24', sale_date: '2024-01-11', balance: 0, status: 'paid' },
  { branch_id: 'br-molave', account_no: '', sale_date: '2024-01-12', balance: 1200, status: 'active' },
], { skipPreSeededWebGroups: true });
assert.equal(b30kSum.groups.length, 1);
assert.equal(b30kSum.branchSummary['br-molave'].nogCount, 1);
assert.equal(b30kSum.branchSummary['br-molave'].nogBalance, 1200);
const preSum = mathCore.summarize100AccountGroups([]);
assert.equal(preSum.branchSummary['br-molave'].totalToPay, 3000);
assert.equal(preSum.branchSummary['br-tambulig'].totalToPay, 0);
assert.equal(preSum.groups.some((g) => g.groupLabel === 'CY 2024 (701-756)'), true);
assert.equal(b30kSum.groups[0].toClaimCount, 1);
assert.equal(b30kSum.groups[0].totalToPay, 1000);
assert.equal(b30kSum.grandTotalToPay, 1000);
assert.equal(mathCore.DEFAULT_B30K_BRACKET_REWARDS[20000], 1500);
assert.equal(mathCore.DEFAULT_B30K_BRACKET_REWARDS[10000], 2000);
assert.equal(mathCore.DEFAULT_B30K_BRACKET_REWARDS[1], 0);
assert.equal(mathCore.PRE_SEEDED_B30K_CLAIMED['br-molave::2025::001-100::30000'], 'February 2026');
assert.equal(mathCore.PRE_SEEDED_B30K_CLAIMED['br-molave::2023::001-100::30000'], 'Web AB');
assert.equal(mathCore.parseInstallmentAccountGroup('TM-01-405-35', '2025-06-01').year, 2025);
const tamPre = mathCore.summarize100AccountGroups([
  { branch_id: 'br-tambulig', account_no: 'TM-001-01-24', sale_date: '2024-12-01', balance: 500, status: 'active' },
], { skipPreSeededWebGroups: true });
assert.equal(tamPre.groups.length, 0);

// Web AB Account Group sync & anti-double-payment check
const webSyncedSum = mathCore.summarize100AccountGroups([], {
  webAccountGroups: {
    'br-molave': [
      {
        groupLabel: 'CY 2024 (001-100)',
        year: 2024,
        totalAccounts: 28,
        activeAccounts: 4,
        paidAccounts: 24,
        balance: 4823,
        incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'claimed', 5000: 'to_claim', 1: 'no' },
      },
    ],
  },
});
assert.equal(webSyncedSum.groups[0].fromWebAb, true);
assert.equal(webSyncedSum.groups[0].totalToPay, 1000);
assert.equal(webSyncedSum.groups[0].brackets[3].status, 'to_claim');

const catHtml = fs.readFileSync(path.join(rootDir, 'public/catalog.html'), 'utf8');
const catJs = fs.readFileSync(path.join(rootDir, 'public/catalog.js'), 'utf8');
assert(
  catHtml.includes('id="pubBranchContactBar"') &&
  catHtml.includes('id="customInquiryBar"') &&
  catJs.includes('renderPubBranchContactBar') &&
  catJs.includes('renderInquiryBarEl') &&
  catJs.includes('/api/state/branch_contacts') &&
  indexHtml.includes('id="toggleBranchContactsBtn"') &&
  indexHtml.includes('id="branchContactsPanel"') &&
  appJs.includes('renderBranchContactsPanel') &&
  appJs.includes("putWorkerState('branch_contacts'") &&
  buildMjs.includes("fetchWorkerStateBuild('branch_contacts')"),
  'Direct Call / SMS / Messenger branch inquiry links & Admin contact manager are wired end-to-end'
);

assert(
  indexHtml.includes('id="restockQuickPickCard"') &&
  indexHtml.includes('id="autoSuggestRestockBtn"') &&
  indexHtml.includes('id="restockAutoSuggestWrap"') &&
  indexHtml.includes('id="restockQuickSearchInput"') &&
  indexHtml.includes('id="restockHideOldToggle"') &&
  indexHtml.includes('id="restockQuickSupplierBtns"') &&
  indexHtml.includes('id="restockQuickBranchBtns"') &&
  indexHtml.includes('id="quickRestockPreviewBtn"') &&
  indexHtml.includes('id="quickRestockCopyBtn"') &&
  indexHtml.includes('id="copyRestockPlanBtn"') &&
  indexHtml.includes('id="quickRestockSaveBtn"') &&
  indexHtml.includes('id="quickRestockPhaseoutBtn"') &&
  indexHtml.includes('id="quickRestockClearBtn"') &&
  indexHtml.includes('id="bulkPhaseoutBtn"') &&
  !indexHtml.includes('id="orderFundsToggle"') &&
  indexHtml.includes('id="savedOrdersBody" class="hidden"') &&
  appJs.includes('restockAutoSuggestActive') &&
  appJs.includes('restockHideOldLduRepaired') &&
  appJs.includes('isHiddenOldOrSpecialRestockItem') &&
  appJs.includes('applyLifecycleOverridesToInventory') &&
  appJs.includes('saveLifecycleOverrides') &&
  appJs.includes('isRestockCardBrowse') &&
  appJs.includes('quickAdjustRestockProduct') &&
  appJs.includes('resolveQuickRestockSupplier') &&
  appJs.includes('mergeQuickPicksIntoRestockPlan') &&
  appJs.includes('updateQuickRestockCost') &&
  appJs.includes('compareRestockRowsByBrandAndCost') &&
  appJs.includes('renderQuickRestockBar') &&
  appJs.includes('copyCurrentRestockPlan') &&
  appJs.includes('${r.displayModel} - ${r.qty}') &&
  stylesCss.includes('.restock-quick-card') &&
  stylesCss.includes('.quick-chip-cost-inp') &&
  stylesCss.includes('.restock-quick-search-row') &&
  stylesCss.includes('.restock-pick-mode') &&
  stylesCss.includes('.model-card-restock-bar') &&
  !indexHtml.includes('id="cashierSwapRequestsCard"') &&
  !indexHtml.includes('id="cashierWebSwapsMirrorWrap"') &&
  fs.existsSync(path.join(rootDir, 'public/og-android-catalog.jpg')) &&
  catHtml.includes('og-android-catalog.jpg') &&
  buildMjs.includes('og-android-catalog.jpg') &&
  buildMjs.includes('buildBranchCatalogHtml') &&
  !indexHtml.includes('id="cashierSwapTypeBtns"') &&
  !indexHtml.includes('id="cashierSwapModeFilter"') &&
  indexHtml.includes('id="receivablesYearlyTable"') &&
  appJs.includes('receivablesYearlyTable') &&
  appJs.includes("ensureGhChunk(ghBundleCache, 'history-installments'") &&
  indexHtml.includes('id="stockDeductionAuditPanel"') &&
  indexHtml.includes('id="deductionAuditTable"') &&
  appJs.includes('renderStockDeductionAudit') &&
  appJs.includes('getStockDeductionAuditRows') &&
  appJs.includes('stock_deduction_audits') &&
  buildMjs.includes('remarks: ce.remarks') &&
  !appJs.includes('validWebDate') &&
  stylesCss.includes('.mini-kpi:only-child') &&
  stylesCss.includes('body.role-cashier #cashierHeaderActions .inv-date-pdf-wrap') &&
  stylesCss.includes('body.role-cashier #repoDepositedSection') &&
  indexHtml.includes('<th>Web AB Remarks</th>') &&
  indexHtml.includes('id="qrImeiBindPanel"') &&
  indexHtml.includes('id="qrWarrantyResultPanel"') &&
  indexHtml.includes('id="qrScanWarrantyView"') &&
  indexHtml.includes('value="bind_imei"') &&
  indexHtml.includes('value="warranty"') &&
  fs.readFileSync(path.join(rootDir, 'public/qr-inventory.js'), 'utf8').includes('qr_unit_imei_registry') &&
  appJs.includes('computeIncentiveSharing') &&
  appJs.includes('q-no-mgr-chk') &&
  !appJs.includes('qfr-scheme-btn') &&
  appJs.includes('renderBelow30kSharingPanel') &&
  appJs.includes('renderIncentivePayslipModal') &&
  appJs.includes('incentive_payout_ledger') &&
  indexHtml.includes('id="b30kCardGrid"') &&
  indexHtml.includes('id="ipsFinalizeBtn"') &&
  indexHtml.includes('id="incentivePayslipModal"') &&
  indexHtml.includes('Memo 0125-110926') &&
  appJs.includes('const escHtml =') &&
  appJs.includes('AB_PAYROLL_ROSTER') &&
  indexHtml.includes('id="ipsEmployeeSel"') &&
  indexHtml.includes('id="ipsExportCsvBtn"') &&
  appJs.includes('monthlyComputation') &&
  appJs.includes('partialRoleAmt') &&
  indexHtml.includes('id="quotaTopPayslipBtn"') &&
  appJs.includes('AFFORDABLY BUYING GADGETS AND ACCESSORIES SHOP') &&
  appJs.includes('AB-GADGETZ DIGITALS CELLPHONE AND ACCESSORIES TRADING') &&
  indexHtml.includes('id="incentivePayslipModal" class="calc-modal qfr-modal hidden"') &&
  appJs.includes('INCENTIVE PAYSLIP OF EMPLOYEES') &&
  appJs.includes('incentive_partial_preview') &&
  appJs.includes('__ALL_BRANCH__') &&
  appJs.includes('4. Per-100 Accounts') &&
  appJs.includes('b30kBranchWrap') &&
  indexHtml.includes('id="b30kOpenPayslipBtn" class="admin-only-el"') &&
  appJs.includes('ACTING_MGR_CHECKLIST_ITEMS') &&
  indexHtml.includes('id="ipsMgrChecklistWrap"') &&
  appJs.includes('effectiveBomQuota: roundPeso(qReport.effectiveBomQuota)') &&
  appJs.includes('Included in This Month\'s Repo Deduction') &&
  appJs.includes('web_ab_start_snapshots') &&
  indexHtml.includes('id="quotaWebReconToolBtn"') &&
  appJs.includes('computeBranchCleanlinessReport') &&
  indexHtml.includes('id="quotaCleanlinessToolBtn"') &&
  fs.existsSync(path.join(rootDir, 'public/scan.html')) &&
  fs.existsSync(path.join(rootDir, 'public/scan-manifest.webmanifest')) &&
  appJs.includes('data-qdrill="target" data-branch="${ctx.branchId}" style="text-align:right;cursor:pointer;"') &&
  fs.readFileSync(path.join(rootDir, 'public/scan.html'), 'utf8').includes('imeiAttachBox') &&
  appJs.includes('Focus List (${ym} Monthly Due Only)') &&
  appJs.includes('pm.paid >= mon * 0.975 - 5') &&
  appJs.includes('qTgtPdfSummaryBtn') &&
  fs.readFileSync(path.join(rootDir, 'public/scan.html'), 'utf8').includes('Real-Time Sync Failed (No Internet)') &&
  appJs.includes('Hold Equal (Coll. Missed)') &&
  appJs.includes('byDedup') &&
  indexHtml.includes('data-tab="sales">INCOME STATEMENT</button>') &&
  indexHtml.includes('data-tab="finance">BALANCE SHEET</button>') &&
  !indexHtml.includes('data-tab="websiteStock"') &&
  appJs.includes('txItemsByOrder') &&
  appJs.includes('AB_Gadgetz_Cash_Flow_${rep.start}_to_${rep.end}.pdf') &&
  appJs.includes('displayNetTotal') &&
  appJs.includes('mFinalizedAmt = mPaidRec') &&
  appJs.includes('displayB30kTotal') &&
  appJs.includes('computeBranchDepositQuotaAdjustments') &&
  appJs.includes('RECOVERY_PENDING') &&
  appJs.includes('recoveredAddBack') &&
  indexHtml.includes('value="RECOVERY_PENDING"') &&
  appJs.includes('resolveEffectiveMgrCashierDisplay') &&
  appJs.includes('isCashierList') &&
  appJs.includes('repo-cashier-brand-box') &&
  appJs.includes('Same-Month Repo Deductions Summary') &&
  appJs.includes('repo-cashier-verify-btn') &&
  appJs.includes('resolveRepoCutOffYm') &&
  appJs.includes('displayModelTxt') &&
  appJs.includes('monthly-due-schedule-') &&
  stylesCss.includes('z-index: 1250;') &&
  appJs.includes('zeroDpCnt') &&
  appJs.includes('buildCashSaleCategoryLookup') &&
  appJs.includes('MONTHLY TARGETS &amp; INCENTIVES') &&
  appJs.includes('cashPhoneGp') &&
  appJs.includes('repoCashierStatuses') &&
  indexHtml.includes('id="qfrMergeMgrCashierBtn"') &&
  fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8').includes('ab-gadgetz-shell-v122'),
  'Quick Card-Click Restock + IMEI/Supplier Binding + Web AB Account Group Sync & Multi-Employee Payroll-Sheet Payslip + Acting-Mgr Checklist + Option A Actual-Repo-Only Quota Deduction (with 5th-Day Grace Window) + Customer Recovery Controls + Web AB Re-activate Auto-Sync + Web AB Target Recon + Cleanliness Gate + Strict Online /scan/ PWA + Month-Only Target Drill PDF + Collection-Gated Release Target + Dedup Stock Audit + CashFlow Range PDF + Finalized Payslip Display/Sync Preservation + Receivables ensureGhChunk Fix + CashFlow Order # Column + Merged Acting-Mgr Screenshot View & One-Click Merge Cashier+Mgr Button + Compact Single-Screenshot Final Report + Open-Month Target & Possible Incentives Sheet + Each Label + Cashier Brand-Segregated Repo List + Cashier Verify Button + Cashier Multi-Select Repo Status Buttons & PDF Sync + Top Final Report & Mobile Repo/Rebate Summaries + Repo PDF Brand-Stripped Models + Reconciled Monthly/Daily Due Schedule PDF + Final Report Drill Z-Index & Screenshot Mode + Cash Flow Zero-DP Installment Count Sync + Segregated Cellphone vs Accessory Cash Sales & GP & SW v122 wired end-to-end'
);

console.log('3. Portal, catalog, PWA, inquiry, alerts & test-gate integrity checks passed.');
console.log('ALL_CI_CHECKS_PASSED');
