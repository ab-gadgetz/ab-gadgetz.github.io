#!/usr/bin/env node
/**
 * One-command live audit comparing GitHub Pages bundles + Cloudflare Worker
 * cashflow/receivables against Web AB dashboard benchmarks, Income Statement
 * calculations, Inventory stock/cost completeness, and AR portfolio parity.
 */
const BASE = 'https://ab-gadgetz.github.io/data';
const WORKER = 'https://ab-gadgetz-worker.ab-gadgetz-worker.workers.dev';
const BRANCHES = ['br-molave', 'br-tambulig', 'br-bonifacio'];

async function getJson(url) {
  const r = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Date.now());
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

function normKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\bplus\b/g, '+')
    .replace(/\bgalaxy\b/g, '')
    .replace(/gb\b/g, '')
    .replace(/\b4g\b/g, '')
    .replace(/[^a-z0-9+]/g, '');
}

async function main() {
  const [core, inv, txB, expB, wCash, wRec] = await Promise.all([
    getJson(`${BASE}/core-bundle.json`),
    getJson(`${BASE}/inventory-bundle.json`),
    getJson(`${BASE}/transactions-bundle.json`),
    getJson(`${BASE}/expenses-bundle.json`),
    getJson(`${WORKER}/api/live/cashflow`),
    getJson(`${WORKER}/api/live/receivables`),
  ]);

  const ym = /^\d{4}-\d{2}$/.test(String(wCash.month || ''))
    ? String(wCash.month)
    : String(core.syncedAt || new Date().toISOString()).slice(0, 7);

  console.log('=== 1. SYNC FRESHNESS ===');
  console.log({
    month: ym,
    ghCoreSyncedAt: core.syncedAt,
    ghInvSyncedAt: inv.syncedAt,
    workerCashSyncedAt: wCash.syncedAt,
    workerRecSyncedAt: wRec.syncedAt,
    chunksAligned: core.inventorySyncedAt === inv.syncedAt,
  });

  console.log('\n=== 2. INCOME STATEMENT & CASH FLOW VS WEB AB SUMMARY ===');
  const abSummary = core.abWebMonthlySummary?.[ym] || {};
  for (const bid of BRANCHES) {
    const ab = abSummary[bid] || {};
    const ghCash = (txB.portal_transactions || []).filter((t) => t.branch_id === bid && String(t.tx_date || '').startsWith(ym));
    const wCashTx = (wCash.transactions || []).filter((t) => t.branch_id === bid && String(t.tx_date || '').startsWith(ym));
    const ghPay = (core.allPayments || []).filter((p) => p.branch_id === bid && String(p.payment_date || '').startsWith(ym));
    const wPay = (wCash.payments || []).filter((p) => p.branch_id === bid && String(p.payment_date || '').startsWith(ym));
    const ghInst = (core.allInstallments || []).filter((i) => i.branch_id === bid && !/cancel|void/i.test(i.status || '') && String(i.sale_date || '').startsWith(ym));
    const ghExp = (expB.allExpenses || []).filter((e) => e.branch_id === bid && String(e.expense_date || '').startsWith(ym));
    const wExp = (wCash.expenses || []).filter((e) => e.branch_id === bid && String(e.expense_date || '').startsWith(ym));
    const sum = (arr, fn) => Number(arr.reduce((s, x) => s + (Number(fn(x)) || 0), 0).toFixed(2));
    console.log(bid, {
      cashSales: { webAb: ab.cashSales, gh: sum(ghCash, (x) => x.amount), worker: sum(wCashTx, (x) => x.amount) },
      downpayments: { webAb: ab.downpayments, gh: sum(ghInst, (x) => x.deposit) },
      payments: { webAb: ab.payments, gh: sum(ghPay, (x) => x.amount), worker: sum(wPay, (x) => x.amount) },
      interest: { webAb: ab.interestIncome, gh: sum(ghPay, (x) => x.interest), worker: sum(wPay, (x) => x.interest) },
      expenses: { webAb: ab.expenses, gh: sum(ghExp, (x) => x.amount), worker: sum(wExp, (x) => x.amount) },
    });
  }

  console.log('\n=== 3. INVENTORIES AUDIT ===');
  const items = inv.inventory?.items || [];
  const phonesByBr = { 'br-molave': 0, 'br-tambulig': 0, 'br-bonifacio': 0 };
  let totalPhoneUnits = 0, zeroPhoneSkus = 0, zeroAccSkus = 0, totalStockCost = 0;
  for (const it of items) {
    const qty = Number(it.totalOnHand || 0);
    const cost = Number(it.cost_price || 0);
    totalStockCost += qty * cost;
    if ((it.product_type || 'Cellphones') === 'Cellphones') {
      totalPhoneUnits += qty;
      for (const bid of BRANCHES) phonesByBr[bid] += Number(it.byBranch?.[bid]?.qtyOnHand || 0);
      if (qty > 0 && cost <= 0) zeroPhoneSkus++;
    } else if (qty > 0 && cost <= 0) {
      zeroAccSkus++;
    }
  }
  console.log({
    cellphoneUnits: totalPhoneUnits,
    cellphonesByBranch: phonesByBr,
    totalStockValueAtCost: Number(totalStockCost.toFixed(2)),
    zeroCostPhoneSkus: zeroPhoneSkus,
    zeroCostAccessorySkus: zeroAccSkus,
  });

  console.log('\n=== 4. RECEIVABLES AUDIT VS WEB AB ACCOUNTS ===');
  const pds = (wRec.pastDues?.length ? wRec.pastDues : core.allPastDues) || [];
  const coreSummaries = core.branchWebSummaries || {};
  const webSummaries = wRec.branchWebSummaries || coreSummaries || {};
  const ghCoreTs = String(core.syncedAt || '');
  const wRecTs = String(wRec.syncedAt || '');
  for (const bid of BRANCHES) {
    const openInst = (core.allInstallments || []).filter(
      (i) => i.branch_id === bid && Number(i.balance) > 0 && !/^(paid|fully paid|closed|canceled|cancelled|void|repo)$/i.test(i.status || '')
    );
    const openKeys = new Set(openInst.map((i) => String(i.account_no || '').trim().toUpperCase()));
    const openBal = openInst.reduce((s, i) => s + Number(i.balance || 0), 0);
    const extraPdBal = pds
      .filter((d) => d.branch_id === bid && !openKeys.has(String(d.account_no || '').trim().toUpperCase()))
      .reduce((s, d) => s + Number(d.balance || 0), 0);
    const portalPortfolio = openBal + extraPdBal;
    const snapCurBal = Number(coreSummaries[bid]?.currentBalance) || 0;
    const webCurBal = Number(webSummaries[bid]?.currentBalance) || 0;
    const ghPayMax = (core.allPayments || [])
      .filter((p) => p.branch_id === bid)
      .reduce((s, p) => s + (Number(p.principal) || 0), 0);
    const wPaySum = (wCash.payments || [])
      .filter((p) => p.branch_id === bid && String(p.payment_date || '').startsWith(ym))
      .reduce((s, p) => s + (Number(p.principal) || 0), 0);
    const ghPayMonth = (core.allPayments || [])
      .filter((p) => p.branch_id === bid && String(p.payment_date || '').startsWith(ym))
      .reduce((s, p) => s + (Number(p.principal) || 0), 0);
    const postPrincipalDelta = ghCoreTs && wRecTs && wRecTs > ghCoreTs ? Number((wPaySum - ghPayMonth).toFixed(2)) : 0;
    console.log(bid, {
      webAbBalance: webCurBal,
      portalPortfolio,
      diff: Number((portalPortfolio - webCurBal).toFixed(2)),
      snapshotDiff: snapCurBal > 0 ? Number((portalPortfolio - snapCurBal).toFixed(2)) : null,
      postSnapshotPrincipalCollected: postPrincipalDelta,
      openInstCount: openInst.length,
    });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
