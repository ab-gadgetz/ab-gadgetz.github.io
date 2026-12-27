(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.ABMathCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function roundToNearest50(val) {
    return Math.max(0, Math.round((Number(val) || 0) / 50) * 50);
  }

  function suggestedDownPayment(price) {
    const p = Number(price) || 0;
    if (p <= 3999) return 500;
    if (p <= 5999) return 600;
    if (p <= 6999) return 700;
    if (p <= 7999) return 800;
    if (p <= 8999) return 900;
    if (p <= 10999) return 1000;
    if (p <= 12999) return 2000;
    if (p <= 14999) return 3000;
    if (p <= 16999) return 4000;
    if (p <= 19999) return 5000;
    return p * 0.5;
  }

  function calc4MoAmortization(price, rates) {
    const p = Number(price) || 0;
    if (p <= 0) return 0;
    const r4 = (rates || []).find((r) => Number(r.months) === 4)?.monthly_rate || 0.09;
    const dp = suggestedDownPayment(p);
    const bal = Math.max(0, p - dp);
    const raw = (bal + bal * r4 * 4) / 4;
    return Math.ceil((raw - 1e-9) / 5) * 5;
  }

  function computeInstallmentPlan(srp, dp, months, monthlyRate) {
    const s = Number(srp) || 0;
    const d = Number(dp) || 0;
    const m = Math.max(1, Number(months) || 1);
    const r = Number(monthlyRate) || 0;
    const balance = Math.max(0, s - d);
    const totalInterest = balance * r * m;
    const rawMonthly = (balance + totalInterest) / m;
    const monthlyAmortization = Math.ceil((rawMonthly - 1e-9) / 5) * 5;
    const onTimeRebate = monthlyAmortization * 0.025;
    const onTimePayment = monthlyAmortization - onTimeRebate;
    const totalContractPrice = d + monthlyAmortization * m;
    const totalWithRebates = d + onTimePayment * m;
    return {
      months: m,
      dp: d,
      balance,
      monthlyRate: r,
      monthlyAmortization,
      onTimeRebate,
      onTimePayment,
      totalContractPrice,
      totalWithRebates,
    };
  }

  function sanitizeCashTxCost(netVal, rawCostVal, guardEnabled = true) {
    const net = Math.max(0, Number(netVal) || 0);
    const rawCost = Math.max(0, Number(rawCostVal) || 0);
    if (!guardEnabled || net <= 0) {
      return { cost: rawCost, gp: net - rawCost, adjusted: false, rawCost };
    }
    if (net <= 500) {
      if (rawCost > net) {
        const clamped = net * 0.5;
        return { cost: clamped, gp: net - clamped, adjusted: true, rawCost };
      }
      return { cost: rawCost, gp: net - rawCost, adjusted: false, rawCost };
    }
    if (rawCost > net || rawCost < net * 0.55) {
      const normalized = net * 0.92;
      return { cost: normalized, gp: net - normalized, adjusted: true, rawCost };
    }
    return { cost: rawCost, gp: net - rawCost, adjusted: false, rawCost };
  }

  function cleanRepoDisplayModel(modelNoBrand) {
    return String(modelNoBrand || '')
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeRepoCatalogGroupKey(brand, modelNoBrand) {
    const b = String(brand || '').trim().toUpperCase();
    const m = String(modelNoBrand || '')
      .toUpperCase()
      .replace(/\(REPO\)|\bREPO\b/g, ' ')
      .replace(/\(?\s*(\d{1,2})\s*\/\s*(\d{2,4})\s*(?:GB)?\s*\)?/g, ' $1/$2 ')
      .replace(/[^A-Z0-9/]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return `${b}::${m}`;
  }

  function fastManilaDateFromIso(iso) {
    if (!iso) return '';
    const s = String(iso);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const ms = Date.parse(s);
    if (Number.isFinite(ms)) return new Date(ms + 28800000).toISOString().slice(0, 10);
    return s.slice(0, 10);
  }

  function suggestPosSupplierPricing(item, supplierMode = 'A&K') {
    const srp = Math.max(0, Number(item?.base_price ?? item?.srp) || 0);
    const costAk = Math.max(0, Number(item?.cost_ak) || 0);
    const costOnline = Math.max(0, Number(item?.cost_online) || 0);
    const costAb = Math.max(0, Number(item?.cost_ab) || 0);
    const costWeb = Math.max(0, Number(item?.cost_price) || 0);

    const sup = String(supplierMode || 'A&K');
    let chain = [];
    if (sup === 'Online Purchase' || sup === 'ONLINE') {
      chain = [
        ['Hist. Online', costOnline],
        ['Web AB Cost', costWeb],
        ['Hist. A&K', costAk],
        ['Hist. AB Main', costAb],
      ];
    } else if (sup === 'AB Main Supplier' || sup === 'AB') {
      chain = [
        ['Hist. AB Main', costAb],
        ['Web AB Cost', costWeb],
        ['Hist. A&K', costAk],
        ['Hist. Online', costOnline],
      ];
    } else {
      chain = [
        ['Hist. A&K', costAk],
        ['Web AB Cost', costWeb],
        ['Hist. Online', costOnline],
        ['Hist. AB Main', costAb],
      ];
    }

    let cost = 0;
    let costSource = 'Manual';
    for (const [label, val] of chain) {
      if (val > 0) {
        cost = val;
        costSource = label;
        break;
      }
    }
    return { srp, cost, costSource, costAk, costOnline, costAb, costWeb };
  }

  function distributeQtyAcrossBranches(totalQty, weightsOrIds, branchIds = ['br-molave', 'br-tambulig', 'br-bonifacio']) {
    const total = Math.max(0, Math.round(Number(totalQty) || 0));
    const ids = Array.isArray(branchIds) && branchIds.length ? branchIds : ['br-molave', 'br-tambulig', 'br-bonifacio'];
    const out = {};
    for (const id of ids) out[id] = 0;
    if (total <= 0) return out;

    const weights = ids.map((id) => {
      if (weightsOrIds && typeof weightsOrIds === 'object' && !Array.isArray(weightsOrIds)) {
        return Math.max(0, Number(weightsOrIds[id]) || 0);
      }
      return 1;
    });
    const weightSum = weights.reduce((s, w) => s + w, 0) || ids.length;
    const normWeights = weights.some((w) => w > 0) ? weights : ids.map(() => 1);

    const exacts = normWeights.map((w) => (total * w) / weightSum);
    let allocated = 0;
    const remainders = exacts.map((ex, idx) => {
      const fl = Math.floor(ex);
      out[ids[idx]] = fl;
      allocated += fl;
      return { idx, rem: ex - fl, weight: normWeights[idx] };
    });
    remainders.sort((a, b) => (b.rem - a.rem) || (b.weight - a.weight) || (a.idx - b.idx));
    let leftover = total - allocated;
    for (let i = 0; i < remainders.length && leftover > 0; i++) {
      out[ids[remainders[i].idx]] += 1;
      leftover -= 1;
    }
    return out;
  }

  function buildSystemInputSheets(items, options = {}) {
    const {
      includeCost = true,
      distributionMode = 'single',
      targetBranchId = 'br-molave',
      branchOrder = ['br-molave', 'br-tambulig', 'br-bonifacio'],
      allowedBranchIds = null,
      splitBySupplier = false,
      branchLabels = { 'br-molave': 'MOLAVE', 'br-tambulig': 'TAMBULIG', 'br-bonifacio': 'BONIFACIO' },
    } = options || {};

    const normBranchIds = Array.isArray(branchOrder) && branchOrder.length ? branchOrder : ['br-molave', 'br-tambulig', 'br-bonifacio'];
    const allowedSet = Array.isArray(allowedBranchIds) && allowedBranchIds.length ? new Set(allowedBranchIds) : null;
    const distBranchIds = allowedSet ? normBranchIds.filter((id) => allowedSet.has(id)) : normBranchIds;
    const labels = branchLabels || { 'br-molave': 'MOLAVE', 'br-tambulig': 'TAMBULIG', 'br-bonifacio': 'BONIFACIO' };
    const cleanItems = Array.isArray(items) ? items : [];

    const normSupTag = (sup) => {
      const s = String(sup || '').trim();
      if (!s || /A&K|\bAK\b/i.test(s)) return 'A&K';
      if (/ONLINE/i.test(s)) return 'ONLINE';
      if (/AB\s*MAIN/i.test(s)) return 'AB MAIN';
      return s.toUpperCase();
    };

    const resolveTotalItemQty = (it) => {
      if (it?.branchQtys && typeof it.branchQtys === 'object' && Object.keys(it.branchQtys).length > 0) {
        return normBranchIds.reduce((s, bid) => s + Math.max(0, Math.round(Number(it.branchQtys[bid]) || 0)), 0);
      }
      return Math.max(0, Math.round(Number(it?.qty) || 0));
    };

    const buildSheetRows = (subset, qtyGetter) => {
      const byRowKey = new Map();
      for (const it of subset) {
        const qty = qtyGetter(it);
        if (qty <= 0) continue;
        const name = String(it.displayName || it.displayModel || it.model || it.name || 'Item').trim();
        const cost = Math.max(0, Number(it.cost ?? it.unitCost) || 0);
        const srp = Math.max(0, Number(it.srp ?? it.base_price) || 0);
        const rowKey = `${name.toLowerCase()}::${cost.toFixed(2)}::${srp.toFixed(2)}`;
        if (byRowKey.has(rowKey)) {
          byRowKey.get(rowKey).pieces += qty;
        } else {
          byRowKey.set(rowKey, { name, pieces: qty, cost, srp, productId: it.productId || '' });
        }
      }
      return [...byRowKey.values()];
    };

    const makeSheetObj = (bid, supTag, rows) => {
      const totalPieces = rows.reduce((s, r) => s + r.pieces, 0);
      const totalCostValue = rows.reduce((s, r) => s + r.pieces * r.cost, 0);
      const totalSrpValue = rows.reduce((s, r) => s + r.pieces * r.srp, 0);
      const bLabel = labels[bid] || bid.toUpperCase();
      return {
        branchId: bid,
        branchLabel: bLabel,
        supplierTag: supTag || '',
        headerTitle: supTag ? `FOR SYSTEM INPUT: ${bLabel} (${supTag})` : `FOR SYSTEM INPUT: ${bLabel}`,
        includeCost: Boolean(includeCost),
        rows,
        totalPieces,
        totalCostValue,
        totalSrpValue,
      };
    };

    const getSupGroups = () => {
      if (!splitBySupplier) return [{ tag: '', list: cleanItems }];
      const order = ['A&K', 'ONLINE', 'AB MAIN'];
      const map = new Map();
      for (const it of cleanItems) {
        const t = normSupTag(it.supplier);
        if (!map.has(t)) map.set(t, []);
        map.get(t).push(it);
      }
      const tags = [...map.keys()].sort((a, b) => {
        const ia = order.indexOf(a);
        const ib = order.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
      });
      return tags.map((t) => ({ tag: t, list: map.get(t) }));
    };

    const supGroups = getSupGroups();
    const sheets = [];

    if (distributionMode === 'single') {
      const targetId = labels[targetBranchId] ? targetBranchId : normBranchIds[0];
      for (const sg of supGroups) {
        const rows = buildSheetRows(sg.list, resolveTotalItemQty);
        if (rows.length) sheets.push(makeSheetObj(targetId, sg.tag, rows));
      }
      return sheets;
    }

    for (const bid of (distBranchIds.length ? distBranchIds : normBranchIds)) {
      const getBranchQty = (it) => {
        if (it?.branchQtys && typeof it.branchQtys === 'object' && Object.prototype.hasOwnProperty.call(it.branchQtys, bid)) {
          return Math.max(0, Math.round(Number(it.branchQtys[bid]) || 0));
        }
        if (String(it?.branchId || '') === bid) return Math.max(0, Math.round(Number(it?.qty) || 0));
        if (!it?.branchQtys && !it?.branchId && bid === targetBranchId) return Math.max(0, Math.round(Number(it?.qty) || 0));
        return 0;
      };
      for (const sg of supGroups) {
        const rows = buildSheetRows(sg.list, getBranchQty);
        if (rows.length) sheets.push(makeSheetObj(bid, sg.tag, rows));
      }
    }
    return sheets;
  }

  function normalizePosSearchCompact(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/\bplus\b/g, '+')
      .replace(/(\d)\s*gb\b/g, '$1')
      .replace(/[^a-z0-9+]+/g, '');
  }

  function matchesPosSearchQuery(item, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    const rawHay = `${item?.brand || ''} ${item?.model || ''} ${item?.name || ''} ${item?.sku || ''} ${item?.website_codes || ''} ${item?.category || ''}`.toLowerCase();
    const compactHay = normalizePosSearchCompact(rawHay);
    const tokens = q.split(/\s+/).filter(Boolean);
    return tokens.every((tk) => {
      if (rawHay.includes(tk)) return true;
      const normTk = normalizePosSearchCompact(tk);
      return Boolean(normTk) && compactHay.includes(normTk);
    });
  }

  return {
    roundToNearest50,
    suggestedDownPayment,
    calc4MoAmortization,
    computeInstallmentPlan,
    sanitizeCashTxCost,
    cleanRepoDisplayModel,
    normalizeRepoCatalogGroupKey,
    fastManilaDateFromIso,
    suggestPosSupplierPricing,
    distributeQtyAcrossBranches,
    buildSystemInputSheets,
    matchesPosSearchQuery,
  };
});
