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

  function resolvePreviewAbMainCost(item) {
    const actualCost = Math.max(0, Number(item?.cost ?? item?.unitCost) || 0);
    const abMainCost = Math.max(0, Number(item?.costAb ?? item?.abMainCost ?? item?.cost_ab) || 0);
    const webAbCost = Math.max(0, Number(item?.costWeb ?? item?.webAbCost ?? item?.cost_price) || 0);
    const targetAbCost = abMainCost > 0 ? abMainCost : webAbCost;
    const sourceTag = abMainCost > 0 ? 'AB Main' : (webAbCost > 0 ? 'Web AB' : 'None');
    return { actualCost, abMainCost, webAbCost, targetAbCost, sourceTag };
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
        const resCost = resolvePreviewAbMainCost(it);
        const cost = it?.previewUseAbMain && resCost.targetAbCost > 0 ? resCost.targetAbCost : resCost.actualCost;
        const origSrp = Math.max(0, Number(it.srp ?? it.base_price) || 0);
        const customSrp = it?.previewSrp != null ? Math.max(0, Number(it.previewSrp) || 0) : 0;
        const srp = customSrp > 0 ? customSrp : origSrp;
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

  function getSysInputOverrideKeys(it) {
    const supKey = String(it?.supplier || 'A&K').trim().toLowerCase() || 'a&k';
    const pid = String(it?.productId || '').trim();
    const nameNorm = String(it?.displayName || it?.displayModel || it?.model || it?.name || '').trim().toLowerCase();
    return {
      idKey: pid ? `${pid}::${supKey}` : '',
      nameKey: nameNorm ? `name::${nameNorm}::${supKey}` : '',
    };
  }

  function captureSysInputPreviewFormat(previewState) {
    if (!previewState || typeof previewState !== 'object') return null;
    const validBranches = ['br-molave', 'br-tambulig', 'br-bonifacio'];
    const rawSelected = Array.isArray(previewState.selectedDistBranches)
      ? previewState.selectedDistBranches.filter((b) => validBranches.includes(b))
      : [];
    const selectedDistBranches = rawSelected.length ? [...new Set(rawSelected)] : [...validBranches];
    const singleBranchId = validBranches.includes(previewState.singleBranchId)
      ? previewState.singleBranchId
      : 'br-molave';

    const itemOverrides = {};
    for (const it of previewState.items || []) {
      const { idKey, nameKey } = getSysInputOverrideKeys(it);
      const origSrp = Math.max(0, Number(it?.srp ?? it?.base_price) || 0);
      const rawCustomSrp = it?.previewSrp != null ? Math.max(0, Number(it.previewSrp) || 0) : 0;
      const customSrp = rawCustomSrp > 0 && Math.abs(rawCustomSrp - origSrp) > 0.005
        ? Math.round(rawCustomSrp * 100) / 100
        : null;
      const resCost = resolvePreviewAbMainCost(it);
      const useAbMain = Boolean(it?.previewUseAbMain) && resCost.targetAbCost > 0;
      if (!useAbMain && customSrp === null) continue;
      const entry = { useAbMain, previewSrp: customSrp };
      if (idKey) itemOverrides[idKey] = entry;
      if (nameKey) itemOverrides[nameKey] = entry;
    }

    return {
      v: 1,
      includeCost: previewState.includeCost !== false,
      splitBySupplier: Boolean(previewState.splitBySupplier),
      distMode: previewState.distMode === 'distributed' ? 'distributed' : 'single',
      singleBranchId,
      selectedDistBranches,
      showAbPicker: Boolean(previewState.showAbPicker) || Object.keys(itemOverrides).length > 0,
      itemOverrides,
      savedAt: new Date().toISOString(),
    };
  }

  function applySysInputPreviewFormat(previewState, savedFormat) {
    if (!previewState || !Array.isArray(previewState.items)) {
      return { applied: false, abMainCount: 0, srpOverrideCount: 0 };
    }
    const validBranches = ['br-molave', 'br-tambulig', 'br-bonifacio'];
    const hasFmt = Boolean(savedFormat && typeof savedFormat === 'object');
    if (hasFmt) {
      if (typeof savedFormat.includeCost === 'boolean') previewState.includeCost = savedFormat.includeCost;
      if (typeof savedFormat.splitBySupplier === 'boolean') previewState.splitBySupplier = savedFormat.splitBySupplier;
      if (savedFormat.distMode === 'single' || savedFormat.distMode === 'distributed') {
        previewState.distMode = savedFormat.distMode;
      }
      if (validBranches.includes(savedFormat.singleBranchId)) {
        previewState.singleBranchId = savedFormat.singleBranchId;
      }
      if (Array.isArray(savedFormat.selectedDistBranches)) {
        const cleaned = [...new Set(savedFormat.selectedDistBranches.filter((b) => validBranches.includes(b)))];
        if (cleaned.length) previewState.selectedDistBranches = cleaned;
      }
    }

    const hasOverrideMap = Boolean(hasFmt && savedFormat.itemOverrides && typeof savedFormat.itemOverrides === 'object');
    let abMainCount = 0;
    let srpOverrideCount = 0;

    for (const it of previewState.items) {
      const { idKey, nameKey } = getSysInputOverrideKeys(it);
      const resCost = resolvePreviewAbMainCost(it);
      const origSrp = Math.max(0, Number(it?.srp ?? it?.base_price) || 0);
      let rawUseAb = Boolean(it?.previewUseAbMain);
      let rawCustomSrp = it?.previewSrp != null ? Math.max(0, Number(it.previewSrp) || 0) : 0;

      if (hasOverrideMap) {
        const ovr = (idKey && savedFormat.itemOverrides[idKey]) || (nameKey && savedFormat.itemOverrides[nameKey]) || null;
        rawUseAb = Boolean(ovr?.useAbMain);
        rawCustomSrp = ovr?.previewSrp != null ? Math.max(0, Number(ovr.previewSrp) || 0) : 0;
      }

      it.previewUseAbMain = rawUseAb && resCost.targetAbCost > 0;
      it.previewSrp = rawCustomSrp > 0 && Math.abs(rawCustomSrp - origSrp) > 0.005
        ? Math.round(rawCustomSrp * 100) / 100
        : null;

      if (it.previewUseAbMain) abMainCount++;
      if (it.previewSrp != null) srpOverrideCount++;
    }

    if (hasFmt && typeof savedFormat.showAbPicker === 'boolean') {
      previewState.showAbPicker = savedFormat.showAbPicker || abMainCount > 0 || srpOverrideCount > 0;
    } else if (abMainCount > 0 || srpOverrideCount > 0) {
      previewState.showAbPicker = true;
    }

    return {
      applied: hasFmt || abMainCount > 0 || srpOverrideCount > 0,
      abMainCount,
      srpOverrideCount,
    };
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

  function normBirRefKey(val) {
    return String(val || '')
      .trim()
      .toUpperCase()
      .replace(/^#+/, '')
      .replace(/\s+/g, '');
  }

  function reconcileSalesWithOrRecords(systemSales, orEntries) {
    const sales = Array.isArray(systemSales) ? systemSales : [];
    const ors = Array.isArray(orEntries) ? orEntries : [];
    const usedOrIndices = new Set();

    const findMatchingOr = (sale) => {
      const sKey = String(sale?.saleKey || '').trim();
      const sRef = normBirRefKey(sale?.refNo);
      const sBranch = String(sale?.branchId || '').trim();
      const sDate = String(sale?.date || '').slice(0, 10);
      const sAmt = Math.round((Number(sale?.amount) || 0) * 100) / 100;

      if (sKey) {
        for (let idx = 0; idx < ors.length; idx++) {
          if (usedOrIndices.has(idx)) continue;
          const o = ors[idx];
          if (String(o?.saleKey || '').trim() === sKey) {
            return { idx, method: 'linked' };
          }
        }
      }
      if (sRef) {
        for (let idx = 0; idx < ors.length; idx++) {
          if (usedOrIndices.has(idx)) continue;
          const o = ors[idx];
          if (sBranch && o?.branchId && String(o.branchId).trim() !== sBranch) continue;
          if (normBirRefKey(o?.refNo) === sRef) {
            return { idx, method: 'ref' };
          }
        }
      }
      if (sBranch && sDate && sAmt > 0) {
        for (let idx = 0; idx < ors.length; idx++) {
          if (usedOrIndices.has(idx)) continue;
          const o = ors[idx];
          if (o?.saleKey || normBirRefKey(o?.refNo)) continue;
          if (String(o?.branchId || '').trim() !== sBranch) continue;
          if (String(o?.date || '').slice(0, 10) !== sDate) continue;
          const oAmt = Math.round((Number(o?.amount) || 0) * 100) / 100;
          if (Math.abs(oAmt - sAmt) <= 0.01) {
            return { idx, method: 'date_amount' };
          }
        }
      }
      return null;
    };

    let totalSystemSales = 0;
    let matchedSystemAmount = 0;
    let matchedOrAmount = 0;
    let pendingOrTotal = 0;
    const matchedRows = [];
    const pendingOrRows = [];

    for (const sale of sales) {
      const amt = Number(sale?.amount) || 0;
      totalSystemSales += amt;
      const m = findMatchingOr(sale);
      if (m) {
        usedOrIndices.add(m.idx);
        const orEntry = ors[m.idx];
        matchedSystemAmount += amt;
        matchedOrAmount += Number(orEntry?.amount) || amt;
        matchedRows.push({ sale, orEntry, matchMethod: m.method });
      } else {
        pendingOrTotal += amt;
        pendingOrRows.push(sale);
      }
    }

    const standaloneOrRows = [];
    let standaloneOrTotal = 0;
    for (let idx = 0; idx < ors.length; idx++) {
      if (usedOrIndices.has(idx)) continue;
      const o = ors[idx];
      standaloneOrRows.push(o);
      standaloneOrTotal += Number(o?.amount) || 0;
    }

    const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    const totalOrIssuedAmount = matchedOrAmount + standaloneOrTotal;
    const recordedPct = totalSystemSales > 0 ? Math.min(100, Math.round((matchedSystemAmount / totalSystemSales) * 1000) / 10) : 0;

    return {
      totalSystemSales: r2(totalSystemSales),
      totalSystemCount: sales.length,
      matchedOrCount: matchedRows.length,
      matchedSystemAmount: r2(matchedSystemAmount),
      matchedOrAmount: r2(matchedOrAmount),
      pendingOrCount: pendingOrRows.length,
      pendingOrTotal: r2(pendingOrTotal),
      standaloneOrCount: standaloneOrRows.length,
      standaloneOrTotal: r2(standaloneOrTotal),
      totalOrIssuedAmount: r2(totalOrIssuedAmount),
      recordedPct,
      matchedRows,
      pendingOrRows,
      standaloneOrRows,
    };
  }

  function calcTrainGraduatedTax(annualTaxableIncome) {
    const inc = Math.max(0, Number(annualTaxableIncome) || 0);
    let tax = 0;
    let bracketLabel = '0% (Exempt <= P250k)';
    if (inc <= 250000) {
      tax = 0;
    } else if (inc <= 400000) {
      tax = (inc - 250000) * 0.15;
      bracketLabel = '15% over P250k';
    } else if (inc <= 800000) {
      tax = 22500 + (inc - 400000) * 0.20;
      bracketLabel = 'P22.5k + 20% over P400k';
    } else if (inc <= 2000000) {
      tax = 102500 + (inc - 800000) * 0.25;
      bracketLabel = 'P102.5k + 25% over P800k';
    } else if (inc <= 8000000) {
      tax = 402500 + (inc - 2000000) * 0.30;
      bracketLabel = 'P402.5k + 30% over P2M';
    } else {
      tax = 2202500 + (inc - 8000000) * 0.35;
      bracketLabel = 'P2.2025M + 35% over P8M';
    }
    return {
      tax: Math.round(tax * 100) / 100,
      bracketLabel,
    };
  }

  function computePhpNonVatTaxComparison(inputs = {}) {
    const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    // Compliance invariant: always compute BIR taxes on 100% of actual system gross sales.
    const grossSales100Pct = Math.max(0, Number(inputs.grossSales100Pct) || 0);
    const cogsTotal = Math.max(0, Number(inputs.cogsTotal) || 0);
    const opexTotal = Math.max(0, Number(inputs.opexTotal) || 0);
    const annualScale = Math.max(1, Number(inputs.annualScale) || 1);
    const deductPtInItemized = inputs.deductPtInItemized !== false;
    const isMixedEarner = Boolean(inputs.isMixedEarner);

    const pctTaxRate = 0.03;
    const pctTax = r2(grossSales100Pct * pctTaxRate);
    const annualizedGross = r2(grossSales100Pct * annualScale);
    const exceedsVatThreshold = annualizedGross > 3000000;
    const is8PctEligible = !exceedsVatThreshold;

    // Option 1: Graduated Income Tax + 40% OSD + 3% Percentage Tax
    const osdDeduction = r2(grossSales100Pct * 0.40);
    const taxableOsdPeriod = r2(Math.max(0, grossSales100Pct - osdDeduction));
    const osdPeriodCalc = calcTrainGraduatedTax(taxableOsdPeriod);
    const osdAnnualCalc = calcTrainGraduatedTax(taxableOsdPeriod * annualScale);
    const incomeTaxOsdProjected = r2(osdAnnualCalc.tax / annualScale);
    const totalTaxOsdPeriod = r2(pctTax + osdPeriodCalc.tax);
    const totalTaxOsdProjected = r2(pctTax + incomeTaxOsdProjected);

    // Option 2: Graduated Income Tax + Itemized Deductions (COGS + OpEx + 3% PT) + 3% PT
    const ptDeductible = deductPtInItemized ? pctTax : 0;
    const itemizedDeductionTotal = r2(cogsTotal + opexTotal + ptDeductible);
    const taxableItemizedPeriod = r2(Math.max(0, grossSales100Pct - itemizedDeductionTotal));
    const itemizedPeriodCalc = calcTrainGraduatedTax(taxableItemizedPeriod);
    const itemizedAnnualCalc = calcTrainGraduatedTax(taxableItemizedPeriod * annualScale);
    const incomeTaxItemizedProjected = r2(itemizedAnnualCalc.tax / annualScale);
    const totalTaxItemizedPeriod = r2(pctTax + itemizedPeriodCalc.tax);
    const totalTaxItemizedProjected = r2(pctTax + incomeTaxItemizedProjected);

    // Itemized check using only receipt+TIN-backed disbursements when provided
    const hasDocSplit = inputs.documentedOpex != null || inputs.documentedCogs != null;
    const docCogs = inputs.documentedCogs != null ? Math.max(0, Number(inputs.documentedCogs) || 0) : cogsTotal;
    const docOpex = inputs.documentedOpex != null ? Math.max(0, Number(inputs.documentedOpex) || 0) : opexTotal;
    const docItemizedTotal = r2(docCogs + docOpex + ptDeductible);
    const taxableDocItemized = r2(Math.max(0, grossSales100Pct - docItemizedTotal));
    const docAnnualCalc = calcTrainGraduatedTax(taxableDocItemized * annualScale);
    const docProjectedIncomeTax = r2(docAnnualCalc.tax / annualScale);
    const totalTaxDocItemizedProjected = r2(pctTax + docProjectedIncomeTax);

    // Option 3: 8% Flat Income Tax Reference (valid only if annualized gross <= P3,000,000)
    const exemption8PctAnnual = isMixedEarner ? 0 : 250000;
    const taxable8PctPeriod = r2(Math.max(0, grossSales100Pct - exemption8PctAnnual));
    const incomeTax8PctPeriod = r2(taxable8PctPeriod * 0.08);
    const incomeTax8PctProjected = r2((Math.max(0, annualizedGross - exemption8PctAnnual) * 0.08) / annualScale);
    const totalTax8PctPeriod = incomeTax8PctPeriod;
    const totalTax8PctProjected = incomeTax8PctProjected;

    // Choose lowest valid legal tax option (projected annual rate gives apples-to-apples comparison across monthly/quarterly)
    const validCandidates = [
      { key: 'OSD', total: totalTaxOsdProjected, label: 'Graduated + 40% OSD' },
      { key: 'ITEMIZED', total: totalTaxItemizedProjected, label: 'Graduated + Itemized Deductions' },
    ];
    if (is8PctEligible) {
      validCandidates.push({ key: 'FLAT_8', total: totalTax8PctProjected, label: '8% Flat Rate' });
    }
    validCandidates.sort((a, b) => a.total - b.total);
    const recommended = validCandidates[0];
    const itemizedSavingsVsOsdPeriod = r2(totalTaxOsdPeriod - totalTaxItemizedPeriod);
    const itemizedSavingsVsOsdProjected = r2(totalTaxOsdProjected - totalTaxItemizedProjected);

    return {
      grossSales100Pct: r2(grossSales100Pct),
      annualScale,
      annualizedGross,
      exceedsVatThreshold,
      is8PctEligible,
      pctTax,
      osd: {
        deductions: osdDeduction,
        taxablePeriod: taxableOsdPeriod,
        incomeTaxPeriod: osdPeriodCalc.tax,
        incomeTaxProjected: incomeTaxOsdProjected,
        bracketLabel: osdAnnualCalc.bracketLabel,
        pctTax,
        totalTaxPeriod: totalTaxOsdPeriod,
        totalTaxProjected: totalTaxOsdProjected,
      },
      itemized: {
        cogsTotal: r2(cogsTotal),
        opexTotal: r2(opexTotal),
        ptDeductible: r2(ptDeductible),
        deductions: itemizedDeductionTotal,
        taxablePeriod: taxableItemizedPeriod,
        incomeTaxPeriod: itemizedPeriodCalc.tax,
        incomeTaxProjected: incomeTaxItemizedProjected,
        bracketLabel: itemizedAnnualCalc.bracketLabel,
        pctTax,
        totalTaxPeriod: totalTaxItemizedPeriod,
        totalTaxProjected: totalTaxItemizedProjected,
        hasDocSplit,
        documentedDeductions: docItemizedTotal,
        documentedProjectedIncomeTax: docProjectedIncomeTax,
        documentedTotalTaxProjected: totalTaxDocItemizedProjected,
        missingReceiptTaxGap: r2(Math.max(0, totalTaxDocItemizedProjected - totalTaxItemizedProjected)),
      },
      flat8: {
        eligible: is8PctEligible,
        taxablePeriod: taxable8PctPeriod,
        incomeTaxPeriod: incomeTax8PctPeriod,
        incomeTaxProjected: incomeTax8PctProjected,
        pctTax: 0,
        totalTaxPeriod: totalTax8PctPeriod,
        totalTaxProjected: totalTax8PctProjected,
      },
      recommendedOption: recommended.key,
      recommendedLabel: recommended.label,
      itemizedSavingsVsOsdPeriod,
      itemizedSavingsVsOsdProjected,
    };
  }

  const SMART_EXPENSE_RULES = [
    { category: 'Store Rent', pattern: /\bRENT\b|\bRENTAL\b/ },
    { category: 'Govt & Insurance Benefits', pattern: /\bSSS\b|\bPHILHEALTH\b|\bPAG[- ]?IBIG\b|\bPAGIBIG\b|\bGOODLIFE\b|\bINSURANCE\b/ },
    { category: 'Staff Loans & Cash Advances', pattern: /\bCASH\s*ADV|\bC\s*[/.]?\s*A\b|\bCA\s+FUND|\bLOAN\b/ },
    { category: 'Fuel, Motorcycle & Field Ops', pattern: /\bGAS\b|\bFUEL\b|\bGASOLINE\b|\bDIESEL\b|\bVULC|\bVULGATE\b|\bCHANGE\s*OIL|\bWASHING\s*MOTOR|\bMOTOR\b|\bTIRE\b/ },
    { category: 'Permits, Licenses & Taxes', pattern: /\bNTC\b|\bBIR\b|\bPERMIT\b|\bMAYOR|\bDTI\b|\bLICENSE\b|\bTAX\b|\bCLEARANCE\b/ },
    { category: 'Utilities (Power, Wifi & Water Bill)', pattern: /\bELECTRIC|\bZAMSURECO|\bZANECO|\bMORELCO|\bWIFI\b|\bPLDT\b|\bGLOBE\b|\bCONVERGE|\bINTERNET\b|\bWATER\s*BILL|\bLOAD\b/ },
    { category: 'Repairs, Maintenance & Upkeep', pattern: /\bMAINT|\bAIRCON|\bREPAIR|\bBATTERY\b|\bCLEANING\b|\bDECOR|\bMATERIALS\b|\bBOLT\b|\bLABOR\b/ },
    { category: 'Payroll, Wages & Incentives', pattern: /\bSALARY\b|\bPAYROLL\b|\bPAYSLIP\b|\bWAGE\b|\bINCENTIVE|\bCOMMISSION\b/ },
    { category: 'Staff Meals & Pantry', pattern: /\bLUNCH\b|\bSNACK|\bMEAL|\bTUBIG\b|\bWATER\b|\bCOKE\b|\bCOFFEE\b|\bFOOD\b/ },
    { category: 'Office, Store & Cleaning Supplies', pattern: /\bSUPPL|\bXEROX\b|\bPHOTOCOPY|\bPRINT\b|\bBALLPEN\b|\bBOND\b|\bPAPER\b|\bTAPE\b|\bBULSITA|\bTRASH\b|\bDOWNY\b|\bZONROX\b|\bSURF\b|\bSHAMPOO\b|\bSUNSILK\b|\bALCOHOL\b|\bPOWDER\b|\bSPRAY\b/ },
    { category: 'Marketing, Freight & Banking', pattern: /\bGCASH\b|\bSWIPE\b|\bBANK\b|\bFREIGHT|\bLBC\b|\bJ&T|\bSHIPPING|\bUMBRELLA|\bDONATION|\bFUN\s*RUN|\bPROMO|\bTARP|\bADS\b/ },
  ];

  function classifySmartExpenseCategory(expense) {
    const rawType = String(expense?.expense_type || 'General').trim() || 'General';
    const part = String(expense?.particular || '').trim();
    const upperType = rawType.toUpperCase();
    const combined = `${upperType} ${part.toUpperCase()}`
      .replace(/&#0*39;/g, "'")
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();

    if (upperType === 'RENT BILL') return 'Store Rent';
    if (upperType === 'CASH ADVANCE') return 'Staff Loans & Cash Advances';
    if (upperType === 'GAS') return 'Fuel, Motorcycle & Field Ops';
    if (upperType === 'SALARY' || upperType === 'INCENTIVES') return 'Payroll, Wages & Incentives';
    if (upperType === 'ELECTRIC BILL' || upperType === 'WIFI BILL' || upperType === 'WATER BILL') {
      return 'Utilities (Power, Wifi & Water Bill)';
    }
    if (upperType === 'LUNCH/ SNACK ALLOWANCE') return 'Staff Meals & Pantry';
    if (upperType === 'OFFICE SUPPLIES') return 'Office, Store & Cleaning Supplies';
    if (upperType === 'MAINTENANCE') return 'Repairs, Maintenance & Upkeep';
    if (upperType === 'GCASH/ SWIPE') return 'Marketing, Freight & Banking';

    for (const rule of SMART_EXPENSE_RULES) {
      if (rule.pattern.test(combined)) return rule.category;
    }
    return upperType === 'OTHER EXPENSES' ? 'Other Unclassified Expenses' : rawType;
  }

  function makeLegacyExpenseReceiptKey(e) {
    const d = String(e?.expense_date || '').slice(0, 10);
    const t = String(e?.expense_type || '').trim();
    const a = Number(e?.amount) || 0;
    return `exp::${e?.branch_id || ''}::${d}::${t}::${a}`;
  }

  function makeExpenseReceiptKey(e) {
    const d = String(e?.expense_date || '').slice(0, 10);
    const t = String(e?.expense_type || '').trim();
    const a = (Number(e?.amount) || 0).toFixed(2);
    const p = String(e?.particular || '').trim().toUpperCase().slice(0, 40);
    return `exp::${e?.branch_id || ''}::${d}::${t}::${a}::${p}`;
  }

  function buildExpenseReceiptLookup(disbursements) {
    const byKey = new Map();
    const byFallback = new Map();
    const list = Array.isArray(disbursements) ? disbursements : [];
    for (const d of list) {
      if (d?.expKey) {
        byKey.set(String(d.expKey), d);
      }
      const fk = `${d?.branchId || ''}::${String(d?.date || '').slice(0, 10)}::${(Number(d?.amount) || 0).toFixed(2)}`;
      if (!byFallback.has(fk)) byFallback.set(fk, d);
    }
    return { byKey, byFallback, all: list };
  }

  function matchExpenseReceipt(expense, lookup) {
    if (!expense || !lookup) return null;
    const exactKey = makeExpenseReceiptKey(expense);
    if (lookup.byKey?.has(exactKey)) return lookup.byKey.get(exactKey);
    const legacyKey = makeLegacyExpenseReceiptKey(expense);
    if (lookup.byKey?.has(legacyKey)) return lookup.byKey.get(legacyKey);
    const fk = `${expense.branch_id || ''}::${String(expense.expense_date || '').slice(0, 10)}::${(Number(expense.amount) || 0).toFixed(2)}`;
    return lookup.byFallback?.get(fk) || null;
  }

  function aggregateSmartExpenses(curRows, prevRows, opts = {}) {
    const mode = opts.groupMode === 'raw' ? 'raw' : 'smart';
    const lookup = opts.receiptLookup || null;
    const map = new Map();

    const getCat = (e) => (mode === 'smart'
      ? classifySmartExpenseCategory(e)
      : (String(e?.expense_type || 'General').trim() || 'General'));

    const ensure = (cat) => {
      if (!map.has(cat)) {
        map.set(cat, {
          category: cat,
          expenseType: cat,
          'br-molave': 0,
          'br-tambulig': 0,
          'br-bonifacio': 0,
          total: 0,
          prev: 0,
          count: 0,
          receiptedCount: 0,
          receiptedAmount: 0,
          tinReadyCount: 0,
          rawTypes: new Map(),
        });
      }
      return map.get(cat);
    };

    for (const e of curRows || []) {
      const cat = getCat(e);
      const row = ensure(cat);
      const amt = Number(e?.amount) || 0;
      if (row[e?.branch_id] != null) row[e.branch_id] += amt;
      row.total += amt;
      row.count += 1;
      const rawT = String(e?.expense_type || 'General').trim() || 'General';
      row.rawTypes.set(rawT, (row.rawTypes.get(rawT) || 0) + amt);
      if (lookup) {
        const rec = matchExpenseReceipt(e, lookup);
        if (rec) {
          const hasPhoto = Boolean(rec.photoImgId || rec.photoRef);
          const hasTin = Boolean(String(rec.supplierTin || '').trim());
          if (hasPhoto) {
            row.receiptedCount += 1;
            row.receiptedAmount += amt;
          }
          if (hasPhoto && hasTin) row.tinReadyCount += 1;
        }
      }
    }

    for (const e of prevRows || []) {
      const row = ensure(getCat(e));
      row.prev += Number(e?.amount) || 0;
    }

    return Array.from(map.values())
      .filter((r) => r.total > 0 || r.prev > 0)
      .map((r) => ({
        ...r,
        topRawTypes: [...r.rawTypes.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([k]) => k),
      }))
      .sort((a, b) => b.total - a.total);
  }

  function getManilaWeekdayInfo(nowInput = new Date()) {
    const d0 = nowInput instanceof Date ? nowInput : new Date(nowInput || Date.now());
    const baseMs = Number.isFinite(d0.getTime()) ? d0.getTime() : Date.now();
    // Asia/Manila is permanently UTC+8 (no daylight saving changes)
    const manilaMs = baseMs + 8 * 3600 * 1000;
    const mDate = new Date(manilaMs);
    const weekday = mDate.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
    const isoDate = mDate.toISOString().slice(0, 10);
    const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const shortNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const diffToMon = -((weekday + 6) % 7);
    const weekKey = new Date(mDate.getTime() + diffToMon * 86400000).toISOString().slice(0, 10);
    const daysUntilNextMon = weekday === 1 ? 0 : ((8 - weekday) % 7 || 7);
    const nextMonDate = new Date(mDate.getTime() + daysUntilNextMon * 86400000);
    const nextMondayIso = nextMonDate.toISOString().slice(0, 10);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const nextMondayLabel = `Mon, ${months[nextMonDate.getUTCMonth()]} ${nextMonDate.getUTCDate()}, ${nextMonDate.getUTCFullYear()}`;
    return {
      isoDate,
      weekday,
      weekdayName: names[weekday],
      weekdayShort: shortNames[weekday],
      isMonday: weekday === 1,
      weekKey,
      nextMondayIso,
      nextMondayLabel,
    };
  }

  function computeDemandSafeStockSwaps(options = {}) {
    const {
      items = [],
      branches = [
        { id: 'br-molave', name: 'Molave' },
        { id: 'br-tambulig', name: 'Tambulig' },
        { id: 'br-bonifacio', name: 'Bonifacio' },
      ],
      demandByProductBranch = null,
      targetBranchId = 'ALL',
      typeFilter = 'Cellphones',
      modeFilter = 'DEMAND_AND_ZERO',
      existingRequests = [],
      enforceMonday = false,
      now = new Date(),
    } = options || {};

    const dayInfo = getManilaWeekdayInfo(now);
    if (enforceMonday && !dayInfo.isMonday) return [];

    const readDemand = (pid, bid) => {
      const k = `${pid}::${bid}`;
      let rec = null;
      if (demandByProductBranch instanceof Map) rec = demandByProductBranch.get(k);
      else if (demandByProductBranch && typeof demandByProductBranch === 'object') rec = demandByProductBranch[k];
      return {
        sold30: Math.max(0, Number(rec?.sold30) || 0),
        sold90: Math.max(0, Number(rec?.sold90) || 0),
        allSold: Math.max(0, Number(rec?.allSold) || 0),
      };
    };

    const reservedOut = new Map();
    const reservedIn = new Map();
    const requestedPairsThisWeek = new Set();
    for (const req of Array.isArray(existingRequests) ? existingRequests : []) {
      const st = String(req?.status || 'Pending');
      if (st === 'Pending' || st === 'Approved') {
        const qty = Math.max(0, Math.round(Number(req?.qty) || 0));
        if (qty > 0) {
          const fk = `${req.productId}::${req.fromBranchId}`;
          const tk = `${req.productId}::${req.toBranchId}`;
          reservedOut.set(fk, (reservedOut.get(fk) || 0) + qty);
          reservedIn.set(tk, (reservedIn.get(tk) || 0) + qty);
        }
        if (!req.weekKey || req.weekKey === dayInfo.weekKey) {
          requestedPairsThisWeek.add(`${req.productId}::${req.fromBranchId}::${req.toBranchId}`);
        }
      }
    }

    const suggestions = [];
    for (const item of Array.isArray(items) ? items : []) {
      if (!item) continue;
      if (Boolean(item.is_repo) || /^\s*REPO[:\s-]/i.test(String(item.name || item.model || ''))) continue;
      if ((item.lifecycle_status || 'Active') !== 'Active') continue;
      const pType = item.product_type || 'Cellphones';
      if (typeFilter !== 'ALL' && pType !== typeFilter) continue;

      const branchStates = branches.map((b) => {
        const cell = item.byBranch?.[b.id] || { qtyAvailable: 0 };
        const avail = Math.max(0, Math.round(Number(cell.qtyAvailable) || 0));
        const resOut = reservedOut.get(`${item.id}::${b.id}`) || 0;
        const resIn = reservedIn.get(`${item.id}::${b.id}`) || 0;
        const effAvail = Math.max(0, avail - resOut);
        const effWithIncoming = effAvail + resIn;
        const dem = readDemand(item.id, b.id);
        const monthlyPace = Math.max(dem.sold30, Math.ceil(dem.sold90 / 3));
        const demandFloor = dem.sold30 > 0 ? Math.max(dem.sold30 + 1, Math.ceil(dem.sold90 / 3)) : Math.ceil(dem.sold90 / 3);
        const baseDisplayFloor = (dem.sold90 > 0 || dem.sold30 > 0 || b.id === 'br-molave') ? 2 : 1;
        const protectedStock = Math.min(effAvail, Math.max(baseDisplayFloor, demandFloor));
        const safeSurplus = Math.max(0, effAvail - protectedStock);
        return {
          branchId: b.id,
          branchName: b.name,
          avail,
          effAvail,
          effWithIncoming,
          sold30: dem.sold30,
          sold90: dem.sold90,
          monthlyPace,
          protectedStock,
          safeSurplus,
          remainingSurplus: safeSurplus,
        };
      });

      const donors = branchStates
        .filter((d) => d.remainingSurplus >= 1)
        .sort((a, b) => b.remainingSurplus - a.remainingSurplus || a.sold30 - b.sold30 || b.effAvail - a.effAvail);

      if (!donors.length) continue;

      const needy = branchStates
        .filter((bs) => {
          if (targetBranchId !== 'ALL' && bs.branchId !== targetBranchId) return false;
          const hasDemand = bs.sold30 > 0 || bs.sold90 > 0;
          if (modeFilter === 'DEMAND_ONLY') {
            return hasDemand && bs.effWithIncoming < Math.max(1, bs.monthlyPace);
          }
          if (bs.effWithIncoming === 0) return true;
          if (modeFilter === 'ZERO_ONLY') return false;
          if (hasDemand && bs.effWithIncoming < bs.monthlyPace) return true;
          if (modeFilter === 'ALL_BALANCE' && bs.effWithIncoming === 1 && donors.some((d) => d.branchId !== bs.branchId && d.effAvail >= 3)) {
            return true;
          }
          return false;
        })
        .sort((a, b) => a.effWithIncoming - b.effWithIncoming || (b.sold30 * 3 + b.sold90) - (a.sold30 * 3 + a.sold90));

      for (const target of needy) {
        const hasTargetDemand = target.sold30 > 0 || target.sold90 > 0;
        const donor = donors.find((d) => {
          if (d.branchId === target.branchId || d.remainingSurplus < 1) return false;
          // Do not weaken an active donor if target only wants a speculative 0-demand fill unless donor has >= 3 units
          if (!hasTargetDemand && d.effAvail < 3) return false;
          // Do not transfer from a faster-moving donor unless donor still keeps >= monthlyPace + 1
          if (d.monthlyPace > target.monthlyPace && (d.effAvail - 1) <= d.monthlyPace) return false;
          return true;
        });
        if (!donor) continue;

        let desired = 1;
        let tierRank = 3;
        let priority = '0-STOCK FILL';
        if (target.effWithIncoming === 0 && hasTargetDemand) {
          tierRank = 1;
          priority = 'HIGH DEMAND · 0 STOCK';
          desired = Math.max(1, Math.min(2, target.monthlyPace || 1));
        } else if (target.effWithIncoming > 0 && target.monthlyPace > target.effWithIncoming) {
          tierRank = 2;
          priority = 'DEMAND SHORTAGE';
          desired = Math.max(1, Math.min(2, target.monthlyPace - target.effWithIncoming));
        } else if (target.effWithIncoming > 0) {
          tierRank = 4;
          priority = 'BALANCE';
          desired = 1;
        }

        const swapQty = Math.min(donor.remainingSurplus, desired);
        if (swapQty <= 0) continue;

        donor.remainingSurplus -= swapQty;
        const fromAfter = donor.avail - swapQty;
        const pairKey = `${item.id}::${donor.branchId}::${target.branchId}`;
        suggestions.push({
          productId: item.id,
          sku: item.website_codes || item.sku || '',
          model: item.model || item.name || '',
          brand: item.brand || '',
          productType: pType,
          price: Number(item.base_price) || 0,
          fromBranchId: donor.branchId,
          fromBranch: donor.branchName,
          fromBefore: donor.avail,
          fromAfter,
          fromProtectedFloor: donor.protectedStock,
          fromSafeSurplus: donor.safeSurplus,
          fromSold30: donor.sold30,
          fromSold90: donor.sold90,
          toBranchId: target.branchId,
          toBranch: target.branchName,
          toBefore: target.avail,
          toAfter: target.avail + swapQty,
          toSold30: target.sold30,
          toSold90: target.sold90,
          toMonthlyPace: target.monthlyPace,
          swapQty,
          tierRank,
          priority,
          alreadyRequestedThisWeek: requestedPairsThisWeek.has(pairKey),
          weekKey: dayInfo.weekKey,
          reason: hasTargetDemand
            ? `${target.branchName} stock ${target.avail} (sold ${target.sold30}/30d, ${target.sold90}/90d) · ${donor.branchName} keeps ${donor.protectedStock}+ (surplus ${donor.safeSurplus})`
            : `${target.branchName} 0 stock · ${donor.branchName} has ${donor.avail} (keeps ${donor.protectedStock}+ for demand ${donor.sold30}/30d)`,
        });
      }
    }

    suggestions.sort((a, b) => {
      if (a.tierRank !== b.tierRank) return a.tierRank - b.tierRank;
      const demA = a.toSold30 * 3 + a.toSold90;
      const demB = b.toSold30 * 3 + b.toSold90;
      if (demB !== demA) return demB - demA;
      if (b.fromSafeSurplus !== a.fromSafeSurplus) return b.fromSafeSurplus - a.fromSafeSurplus;
      return a.price - b.price || String(a.model).localeCompare(String(b.model));
    });
    return suggestions;
  }

  function reconcileStockSwapsWithWebAb(appRequests = [], webSwaps = []) {
    const normCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
    const extractSpec = (s) => {
      const m = String(s || '').toLowerCase().match(/(\d+)\s*[/+]\s*(\d+)/);
      return m ? `${m[1]}/${m[2]}` : '';
    };
    const normName = (s) =>
      String(s || '')
        .toLowerCase()
        .replace(/\(repo\)|\(repaired.*?\)|\(ldu\)/gi, ' ')
        .replace(/\b(4g|5g|gb)\b/gi, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const shiftIsoDays = (iso, delta) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return '';
      const d = new Date(`${iso}T00:00:00Z`);
      return new Date(d.getTime() + delta * 86400000).toISOString().slice(0, 10);
    };
    const itemMatchesReq = (it, req) => {
      if (!it || !req) return false;
      if (it.productId && req.productId && String(it.productId) === String(req.productId)) return true;
      const cA = normCode(it.code || it.sku);
      const cB = normCode(req.sku || req.code);
      if (cA && cB && cA === cB) return true;
      const nA = normName(it.productName || it.model || it.name);
      const nB = normName(`${req.brand || ''} ${req.model || ''}`) || normName(req.model);
      if (!nA || !nB) return false;
      const spA = extractSpec(it.productName || it.model);
      const spB = extractSpec(req.model);
      if (spA && spB && spA !== spB) return false;
      const compA = nA.replace(/\s+/g, '');
      const compB = nB.replace(/\s+/g, '');
      return compA === compB || (compA.length >= 6 && compB.includes(compA)) || (compB.length >= 6 && compA.includes(compB));
    };

    const reqList = Array.isArray(appRequests) ? appRequests : [];
    const webList = Array.isArray(webSwaps) ? webSwaps : [];
    const webMatchedIds = new Map();

    const addWebMatch = (webId, reqId) => {
      if (!webId) return;
      if (!webMatchedIds.has(webId)) webMatchedIds.set(webId, []);
      webMatchedIds.get(webId).push(reqId);
    };

    const isReceivedStatus = (st) => /RE(?:CEI|CIE)VED|COMPLETED/i.test(String(st || ''));

    const enrichedReqs = reqList.map((req) => {
      const reqStatus = String(req?.status || 'Pending');
      if (reqStatus === 'Declined') {
        return { ...req, webMatchState: 'DECLINED', matchedWebSwap: null, candidateWebSwaps: [] };
      }

      const manualSwNo = String(req?.webSwNo || '').trim().toUpperCase();
      if (manualSwNo) {
        const hit = webList.find((w) => String(w?.swNo || '').trim().toUpperCase() === manualSwNo) || {
          id: `manual-${manualSwNo}`,
          swNo: manualSwNo,
          date: req.requestedDate || '',
          fromBranchId: req.fromBranchId,
          toBranchId: req.toBranchId,
          status: reqStatus === 'Completed' ? 'RECIEVED' : 'LINKED',
        };
        addWebMatch(hit.id, req.id);
        return {
          ...req,
          webMatchState: isReceivedStatus(hit.status) ? 'MATCHED_RECEIVED' : 'MATCHED_IN_TRANSIT',
          matchedWebSwap: hit,
          candidateWebSwaps: [],
        };
      }

      const reqDate = String(req?.requestedDate || req?.weekKey || req?.requestedAt || '').slice(0, 10);
      const minDate = shiftIsoDays(reqDate, -1);
      const maxDate = shiftIsoDays(reqDate, 14);

      const branchMatches = webList.filter((w) => {
        if (!w) return false;
        const wDate = String(w.date || '').slice(0, 10);
        if (minDate && wDate && wDate < minDate) return false;
        if (maxDate && wDate && wDate > maxDate) return false;
        const toOk = w.toBranchId && req.toBranchId && w.toBranchId === req.toBranchId;
        const fromOk = w.fromBranchId && req.fromBranchId && w.fromBranchId === req.fromBranchId;
        if (w.kind === 'incoming') return toOk && (!w.fromBranchId || fromOk);
        return fromOk && toOk;
      });

      let exactHit = branchMatches.find((w) => Array.isArray(w.items) && w.items.some((it) => itemMatchesReq(it, req)));
      if (exactHit) {
        addWebMatch(exactHit.id, req.id);
        return {
          ...req,
          webMatchState: isReceivedStatus(exactHit.status) ? 'MATCHED_RECEIVED' : 'MATCHED_IN_TRANSIT',
          matchedWebSwap: exactHit,
          candidateWebSwaps: [],
        };
      }

      const headerOnlyMatches = branchMatches.filter((w) => !Array.isArray(w.items) || w.items.length === 0);
      if (headerOnlyMatches.length > 0) {
        return {
          ...req,
          webMatchState: 'CANDIDATE_WEB_AB',
          matchedWebSwap: headerOnlyMatches[0],
          candidateWebSwaps: headerOnlyMatches,
        };
      }

      return {
        ...req,
        webMatchState: 'NOT_IN_WEB_AB',
        matchedWebSwap: null,
        candidateWebSwaps: [],
      };
    });

    const annotatedWebSwaps = webList.map((w) => ({
      ...w,
      matchedReqIds: webMatchedIds.get(w.id) || [],
    }));

    const matchedReceived = enrichedReqs.filter((r) => r.webMatchState === 'MATCHED_RECEIVED').length;
    const matchedInTransit = enrichedReqs.filter((r) => r.webMatchState === 'MATCHED_IN_TRANSIT').length;
    const candidateMatch = enrichedReqs.filter((r) => r.webMatchState === 'CANDIDATE_WEB_AB').length;
    const notInWebAb = enrichedReqs.filter((r) => r.webMatchState === 'NOT_IN_WEB_AB').length;

    return {
      requests: enrichedReqs,
      webSwaps: annotatedWebSwaps,
      summary: {
        totalRequests: enrichedReqs.length,
        matchedReceived,
        matchedInTransit,
        candidateMatch,
        notInWebAb,
        webTransferCount: annotatedWebSwaps.filter((w) => w.kind === 'transfer').length,
        webIncomingCount: annotatedWebSwaps.filter((w) => w.kind === 'incoming').length,
      },
    };
  }

  function buildWebStockSwapsFromMovements(movements = [], existingSwaps = []) {
    const brNames = {
      'br-molave': 'Molave',
      'br-tambulig': 'Tambulig',
      'br-bonifacio': 'Bonifacio',
      'br-dumingag': 'Dumingag',
    };
    const refBranchHint = (swNo) => {
      const parts = String(swNo || '').toUpperCase().split('-');
      const tag = parts[1] || '';
      if (tag === 'MO') return 'br-molave';
      if (tag === 'TB' || tag === 'TM') return 'br-tambulig';
      if (tag === 'BO') return 'br-bonifacio';
      if (tag === 'DU') return 'br-dumingag';
      return '';
    };
    const cleanRef = (val) => {
      const s = String(val || '').trim().toUpperCase();
      if (!s || s === 'N/A' || s === 'NA' || s === 'UNDEFINED' || s === 'NULL' || /^\d{1,5}$/.test(s)) return '';
      return s;
    };
    const extractRef = (m) => {
      const r1 = cleanRef(m?.ref_no);
      if (r1) return r1;
      const idMatch = String(m?.id || '').match(/-\d{4}-\d{2}-\d{2}-(.+)$/);
      return cleanRef(idMatch ? idMatch[1] : '');
    };

    const transferRefs = new Set();
    const nonTransferRefs = new Set();
    for (const m of Array.isArray(movements) ? movements : []) {
      if (!m) continue;
      const mt = String(m.movement_type || '').toUpperCase();
      const ref = extractRef(m);
      if (!ref) continue;
      if (mt.includes('TRANSFER') || mt.includes('SWAP')) transferRefs.add(ref);
      else if (mt.startsWith('STOCKCARD_')) nonTransferRefs.add(ref);
    }

    const byKey = new Map();
    for (const w of Array.isArray(existingSwaps) ? existingSwaps : []) {
      if (!w) continue;
      const sw = cleanRef(w.swNo);
      if (w.source !== 'web_stockswap_page' && sw && nonTransferRefs.has(sw) && !transferRefs.has(sw)) continue;
      const k = sw ? `SW::${sw}` : String(w.id || '');
      if (!k) continue;
      byKey.set(k, { ...w, swNo: sw || w.swNo || '' });
    }

    const mvGroups = new Map();
    const seenMovementKeys = new Set();
    for (const m of Array.isArray(movements) ? movements : []) {
      if (!m) continue;
      const mt = String(m.movement_type || '').toUpperCase();
      if (!mt.includes('TRANSFER') && !mt.includes('SWAP')) continue;
      const dq = Number(m.delta_qty) || 0;
      const bid = String(m.branch_id || '').trim();
      if (m.id) {
        const dedupeKey = `${String(m.id)}::${dq}::${bid}`;
        if (seenMovementKeys.has(dedupeKey)) continue;
        seenMovementKeys.add(dedupeKey);
      }
      const swNo = extractRef(m);
      const dt = String(m.recorded_at || '').slice(0, 10);
      const key = swNo ? `SW::${swNo}` : `DT::${dt}::${bid}`;
      if (!mvGroups.has(key)) {
        mvGroups.set(key, {
          swNo,
          date: dt,
          outBranches: new Map(),
          inBranches: new Map(),
          outItems: new Map(),
          inItems: new Map(),
        });
      }
      const grp = mvGroups.get(key);
      if (dt && (!grp.date || dt > grp.date)) grp.date = dt;
      const qty = Math.max(1, Math.abs(Math.round(dq)) || 1);
      const pKey = String(m.product_id || m.sku || m.model || m.product_name || '').trim().toUpperCase();
      const itemEntry = {
        code: String(m.sku || '').trim(),
        productName: String(m.model || m.product_name || 'Unit').trim(),
        productId: String(m.product_id || '').trim(),
        qty,
      };
      if (dq < 0) {
        if (bid) grp.outBranches.set(bid, (grp.outBranches.get(bid) || 0) + qty);
        const prev = grp.outItems.get(pKey);
        if (prev) prev.qty += qty;
        else if (pKey) grp.outItems.set(pKey, { ...itemEntry });
      } else if (dq > 0) {
        if (bid) grp.inBranches.set(bid, (grp.inBranches.get(bid) || 0) + qty);
        const prev = grp.inItems.get(pKey);
        if (prev) prev.qty += qty;
        else if (pKey) grp.inItems.set(pKey, { ...itemEntry });
      }
    }

    const pickTopBranch = (m) => {
      let best = '';
      let bestQ = -1;
      for (const [b, q] of m.entries()) {
        if (q > bestQ) { best = b; bestQ = q; }
      }
      return best;
    };

    for (const [key, grp] of mvGroups.entries()) {
      const ex = byKey.get(key) || null;
      const topOut = pickTopBranch(grp.outBranches);
      const topIn = pickTopBranch(grp.inBranches);
      const hintBr = refBranchHint(grp.swNo);
      const fromBranchId = topOut || ex?.fromBranchId || (hintBr && hintBr !== topIn ? hintBr : '');
      const toBranchId = topIn || ex?.toBranchId || '';

      const mergedItemsMap = new Map();
      for (const [pk, it] of grp.outItems.entries()) mergedItemsMap.set(pk, { ...it });
      for (const [pk, it] of grp.inItems.entries()) {
        if (mergedItemsMap.has(pk)) {
          mergedItemsMap.get(pk).qty = Math.max(mergedItemsMap.get(pk).qty, it.qty);
        } else {
          mergedItemsMap.set(pk, { ...it });
        }
      }
      const items = mergedItemsMap.size
        ? [...mergedItemsMap.values()]
        : (Array.isArray(ex?.items) ? ex.items : []);

      let status = ex?.status || '';
      if (!status) {
        if (grp.outBranches.size > 0 && grp.inBranches.size > 0) status = 'RECIEVED';
        else if (grp.inBranches.size > 0) status = 'RECIEVED';
        else status = 'INITIAL';
      } else if (grp.outBranches.size > 0 && grp.inBranches.size > 0) {
        status = 'RECIEVED';
      }

      const kind = ex?.kind || (fromBranchId ? 'transfer' : 'incoming');
      byKey.set(key, {
        id: ex?.id || (grp.swNo ? `TR-${grp.swNo}` : `TR-${key}`),
        kind,
        date: ex?.date || grp.date || '',
        swNo: grp.swNo || ex?.swNo || '',
        fromBranchId,
        fromBranch: brNames[fromBranchId] || ex?.fromBranch || (fromBranchId ? fromBranchId : 'Other Branch'),
        toBranchId,
        toBranch: brNames[toBranchId] || ex?.toBranch || toBranchId || '',
        status,
        items,
      });
    }

    return [...byKey.values()]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.swNo || '').localeCompare(String(a.swNo || '')));
  }

  function applyLiveInventorySnapshot(inventory, allDeliveries, invLive, options = {}) {
    const safeInv = inventory && typeof inventory === 'object' ? inventory : { branches: [], items: [], summary: {} };
    const safeDelivs = Array.isArray(allDeliveries) ? allDeliveries : [];
    const invSyncedAt = String(invLive?.syncedAt || '').trim();
    const baseSyncedAt = String(options?.baseSyncedAt || '').trim();
    if (!invLive || typeof invLive !== 'object' || !invSyncedAt) {
      return { applied: false, reason: 'missing_live', changed: false, deliveriesChanged: false, updatedCells: 0, addedSkus: 0, inventory: safeInv, allDeliveries: safeDelivs };
    }
    if (baseSyncedAt && invSyncedAt < baseSyncedAt) {
      return { applied: false, reason: 'stale_worker_snapshot', changed: false, deliveriesChanged: false, updatedCells: 0, addedSkus: 0, inventory: safeInv, allDeliveries: safeDelivs };
    }

    const defaultBranches = [
      { id: 'br-molave', name: 'Molave', code: 'MOLAVE', cash_discount_pct: 5, is_active: 1 },
      { id: 'br-tambulig', name: 'Tambulig', code: 'TAMBULIG', cash_discount_pct: 5, is_active: 1 },
      { id: 'br-bonifacio', name: 'Bonifacio', code: 'BONIFACIO', cash_discount_pct: 3, is_active: 1 },
    ];
    const branches = Array.isArray(safeInv.branches) && safeInv.branches.length ? safeInv.branches : defaultBranches;
    const branchesOkSet = new Set(Array.isArray(invLive.branchesOk) ? invLive.branchesOk : []);
    const nextItems = (Array.isArray(safeInv.items) ? safeInv.items : []).map((it) => ({
      ...it,
      byBranch: { ...(it.byBranch || {}) },
    }));

    const exactMap = new Map();
    const noSpaceMap = new Map();
    const alnumMap = new Map();
    const registerItemCodes = (it) => {
      const tokens = [
        String(it?.sku || '').trim(),
        ...String(it?.website_codes || '').split(',').map((s) => s.trim()),
      ].filter(Boolean);
      for (const tok of tokens) {
        const up = tok.toUpperCase();
        const ns = up.replace(/\s+/g, '');
        const al = up.replace(/[^A-Z0-9]/g, '');
        if (!exactMap.has(up)) exactMap.set(up, it);
        if (ns && !noSpaceMap.has(ns)) noSpaceMap.set(ns, it);
        if (al && !alnumMap.has(al)) alnumMap.set(al, it);
      }
    };
    for (const it of nextItems) registerItemCodes(it);

    const findByCode = (rawCode) => {
      const up = String(rawCode || '').trim().toUpperCase();
      if (!up) return null;
      return (
        exactMap.get(up) ||
        noSpaceMap.get(up.replace(/\s+/g, '')) ||
        alnumMap.get(up.replace(/[^A-Z0-9]/g, '')) ||
        null
      );
    };

    const PHONE_CATS = new Set(['CELLPHONES', 'REPO', 'KEYPAD CELLPHONES']);
    let addedSkus = 0;
    let updatedCells = 0;
    let changed = false;

    for (const b of branches) {
      if (!branchesOkSet.has(b.id)) continue;
      const rows = Array.isArray(invLive.stockedByBranch?.[b.id]) ? invLive.stockedByBranch[b.id] : [];
      const qtyByProdId = new Map();
      const priceByProdId = new Map();

      for (const r of rows) {
        const codeRaw = String(r?.code || '').trim();
        if (!codeRaw) continue;
        let prod = findByCode(codeRaw);
        const q = Math.max(0, Math.round(Number(r?.qty) || 0));
        const uPrice = Number(r?.price) || 0;
        if (!prod && (q > 0 || uPrice > 0) && r?.name) {
          const al = codeRaw.toUpperCase().replace(/[^A-Z0-9]/g, '') || String(nextItems.length + 1);
          const cleanName = String(r.name || codeRaw).trim();
          const catRaw = String(r.category || '').trim();
          const pType = PHONE_CATS.has(catRaw.toUpperCase()) ? 'Cellphones' : 'Accessories';
          const brandGuess = cleanName.split(/\s+/)[0] || 'OTHER';
          const modelGuess = cleanName.toLowerCase().startsWith(brandGuess.toLowerCase() + ' ')
            ? cleanName.slice(brandGuess.length).trim()
            : cleanName;
          const byBranchInit = {};
          for (const br of branches) {
            const dr = (Number(br.cash_discount_pct) || 0) / 100;
            byBranchInit[br.id] = {
              qtyOnHand: 0,
              qtyReserved: 0,
              qtyAvailable: 0,
              reorderPoint: 2,
              maxStock: 6,
              cashUnitPrice: Math.round(uPrice * (1 - dr)),
              potentialCashSales: 0,
              status: 'OUT',
              updatedAt: invSyncedAt,
            };
          }
          prod = {
            id: `portal-${al}`,
            sku: codeRaw,
            website_codes: codeRaw,
            brand: brandGuess,
            model: modelGuess || cleanName,
            name: cleanName,
            category: catRaw || pType,
            product_type: pType,
            unit: 'pc',
            cost_price: 0,
            base_price: uPrice,
            lifecycle_status: 'Active',
            imageUrl: pType === 'Cellphones' ? '/img/cat-phone.png' : '/img/cat-accessory.png',
            imageUrls: [pType === 'Cellphones' ? '/img/cat-phone.png' : '/img/cat-accessory.png'],
            totalOnHand: 0,
            totalAvailable: 0,
            stockValue: 0,
            byBranch: byBranchInit,
          };
          nextItems.push(prod);
          registerItemCodes(prod);
          addedSkus++;
          changed = true;
        }
        if (!prod) continue;
        qtyByProdId.set(prod.id, (qtyByProdId.get(prod.id) || 0) + q);
        if (uPrice > 0 && (q > 0 || !(Number(priceByProdId.get(prod.id)) > 0))) {
          priceByProdId.set(prod.id, uPrice);
        }
      }

      const discountRate = (Number(b.cash_discount_pct) || 0) / 100;
      for (const item of nextItems) {
        const prevCell = item.byBranch?.[b.id] || {};
        const nextOnHand = qtyByProdId.has(item.id) ? qtyByProdId.get(item.id) : 0;
        const qtyReserved = Math.max(0, Number(prevCell.qtyReserved) || 0);
        const nextAvail = Math.max(0, nextOnHand - qtyReserved);
        const unitPrice = priceByProdId.get(item.id) || Number(item.base_price) || 0;
        if (priceByProdId.has(item.id) && nextOnHand > 0 && unitPrice > 0) {
          item.base_price = unitPrice;
        }
        const reorderPoint = Number(prevCell.reorderPoint ?? 2);
        const maxStock = Number(prevCell.maxStock ?? 6);
        const cashUnitPrice = Math.round(unitPrice * (1 - discountRate));
        const potentialCashSales = nextAvail * cashUnitPrice;

        let isLow = false;
        if ((item.lifecycle_status || 'Active') === 'Active') {
          if (unitPrice > 0 && unitPrice < 10000) isLow = nextAvail > 0 && nextAvail <= (b.name === 'Molave' ? 2 : 1);
          else if (unitPrice >= 10000 && unitPrice < 20000) isLow = nextAvail > 0 && nextAvail <= 2;
        }
        let status = 'HEALTHY';
        if (nextAvail === 0) status = 'OUT';
        else if (isLow || nextAvail <= reorderPoint) status = 'LOW';

        if (Number(prevCell.qtyOnHand || 0) !== nextOnHand || Number(prevCell.qtyAvailable || 0) !== nextAvail) {
          updatedCells++;
          changed = true;
        }

        item.byBranch[b.id] = {
          qtyOnHand: nextOnHand,
          qtyReserved,
          qtyAvailable: nextAvail,
          reorderPoint,
          maxStock,
          cashUnitPrice,
          potentialCashSales,
          status,
          updatedAt: invSyncedAt,
        };
      }
    }

    let totalStockValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const item of nextItems) {
      let totalOnHand = 0;
      let totalAvailable = 0;
      for (const b of branches) {
        const c = item.byBranch?.[b.id];
        if (!c) continue;
        totalOnHand += Number(c.qtyOnHand) || 0;
        totalAvailable += Number(c.qtyAvailable) || 0;
        if (c.status === 'OUT') outOfStockCount++;
        else if (c.status === 'LOW') lowStockCount++;
      }
      item.totalOnHand = totalOnHand;
      item.totalAvailable = totalAvailable;
      item.stockValue = Number((totalOnHand * (Number(item.cost_price) || 0)).toFixed(2));
      totalStockValue += item.stockValue;
    }

    const delivKey = (d) => String(Number(d?.portalDeliveryId || d?.id) || d?.deliveryNo || '');
    const delivMap = new Map();
    for (const d of safeDelivs) {
      const k = delivKey(d);
      if (k) delivMap.set(k, d);
    }
    let deliveriesChanged = false;
    for (const ld of Array.isArray(invLive.deliveries) ? invLive.deliveries : []) {
      const k = delivKey(ld);
      if (!k) continue;
      const prevD = delivMap.get(k);
      const mappedItems = (Array.isArray(ld.items) && ld.items.length ? ld.items : (prevD?.items || [])).map((it) => {
        const matched = it.productId ? null : findByCode(it.code);
        return {
          ...it,
          productId: it.productId || matched?.id || '',
        };
      });
      const mergedD = {
        ...(prevD || {}),
        ...ld,
        totalDeliveredQty: ld.totalDeliveredQty || prevD?.totalDeliveredQty || 0,
        totalReceivedQty: ld.totalReceivedQty ?? prevD?.totalReceivedQty ?? 0,
        totalAmount: ld.totalAmount || prevD?.totalAmount || 0,
        items: mappedItems,
      };
      if (
        !prevD ||
        String(prevD.status || '').toUpperCase() !== String(mergedD.status || '').toUpperCase() ||
        Number(prevD.totalReceivedQty || 0) !== Number(mergedD.totalReceivedQty || 0) ||
        (prevD.items?.length || 0) !== mappedItems.length
      ) {
        deliveriesChanged = true;
        changed = true;
      }
      delivMap.set(k, mergedD);
    }
    const mergedDeliveries = [...delivMap.values()]
      .sort((a, b) => String(b.deliveryDate || '').localeCompare(String(a.deliveryDate || '')) || (Number(b.portalDeliveryId || 0) - Number(a.portalDeliveryId || 0)))
      .slice(0, 80);

    return {
      applied: true,
      changed,
      deliveriesChanged,
      updatedCells,
      addedSkus,
      syncedAt: invSyncedAt,
      inventory: {
        branches,
        items: nextItems,
        summary: {
          ...(safeInv.summary || {}),
          totalSkus: nextItems.length,
          activeBranches: branches.length,
          totalStockValue: Number(totalStockValue.toFixed(2)),
          lowStockCount,
          outOfStockCount,
        },
      },
      allDeliveries: mergedDeliveries,
    };
  }

  function resolveZeroCostFromSavedSources(products = [], posSavedOrders = null, supplierCostsState = null, abSupplierEntries = []) {
    const cleanArr = Array.isArray(products) ? products : [];
    const extractSpecTag = (s) => {
      const m = String(s || '').match(/\b(\d{1,2})\s*[/+]\s*(\d{2,4})(?:\s*gb)?\b/i);
      return m ? `${m[1]}_${m[2]}` : '';
    };
    const extractNumModelTags = (s) => {
      const raw = String(s || '').toUpperCase().replace(/\b\d{1,2}\s*[/+]\s*\d{2,4}\s*(?:GB)?\b/g, ' ');
      return [...new Set((raw.match(/\b[A-Z]*\d+[A-Z0-9]*\b/g) || []).filter((t) => t !== '5G' && t !== '4G'))];
    };
    const normModelStr = (s) =>
      String(s || '')
        .toLowerCase()
        .replace(/\(repo\)|\(repaired.*?\)|\(ldu\)/gi, ' ')
        .replace(/\bspeaker\b|\bbluetooth\b|\bbts\b|\bbrodu\b|\bbrudo\b/gi, ' ')
        .replace(/\b(\d+)\s*[/+]\s*(\d+)\s*(?:gb)?\b/gi, ' $1_$2 ')
        .replace(/\b(\d+)\s*gb\b/gi, '$1')
        .replace(/[^a-z0-9_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const normSku = (s) => String(s || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();

    const workerCostsMap = supplierCostsState?.costs && typeof supplierCostsState.costs === 'object'
      ? supplierCostsState.costs
      : (supplierCostsState && typeof supplierCostsState === 'object' ? supplierCostsState : {});

    const posItems = [];
    const orders = Array.isArray(posSavedOrders?.orders) ? posSavedOrders.orders : (Array.isArray(posSavedOrders) ? posSavedOrders : []);
    for (const o of orders) {
      for (const it of Array.isArray(o?.items) ? o.items : []) {
        const c = Number(it?.unitCost) || 0;
        if (c <= 0) continue;
        const sup = String(it?.supplier || '').trim();
        const mText = `${it?.brand || ''} ${it?.model || it?.displayModel || ''}`.trim();
        posItems.push({
          productId: String(it?.productId || '').trim(),
          skuNorm: normSku(it?.sku),
          modelRaw: mText,
          spec: extractSpecTag(mText),
          numTags: extractNumModelTags(mText),
          words: normModelStr(mText).split(' ').filter((w) => w && !/^\d+_\d+$/.test(w)),
          cost: c,
          costAb: Number(it?.costAb) || (/AB\s*MAIN/i.test(sup) ? c : 0),
          costAk: Number(it?.costAk) || (/A\s*&\s*K/i.test(sup) ? c : 0),
          costOnline: Number(it?.costOnline) || (/ONLINE/i.test(sup) ? c : 0),
        });
      }
    }

    const abByProdId = new Map();
    for (const r of Array.isArray(abSupplierEntries) ? abSupplierEntries : []) {
      const pid = String(r?.matchedProductId || r?.matched_product_id || '').trim();
      const dp = Number(r?.dpCost ?? r?.dp_cost) || 0;
      if (pid && dp > 0 && !abByProdId.has(pid)) abByProdId.set(pid, dp);
    }

    let updatedCount = 0;
    for (const p of cleanArr) {
      if (!p) continue;
      if (/\bREPO\b|\bREPO-\d+/i.test(`${p.sku || ''} ${p.name || ''} ${p.model || ''}`)) continue;

      // 1. Direct Worker supplier_costs override map
      const wc = workerCostsMap?.[p.id];
      if (wc && typeof wc === 'object') {
        if (Number(wc.cost_ab) > 0 && !(Number(p.cost_ab) > 0)) p.cost_ab = Number(wc.cost_ab);
        if (Number(wc.cost_ak) > 0 && !(Number(p.cost_ak) > 0)) p.cost_ak = Number(wc.cost_ak);
        if (Number(wc.cost_online) > 0 && !(Number(p.cost_online) > 0)) p.cost_online = Number(wc.cost_online);
      }
      if (abByProdId.has(p.id) && !(Number(p.cost_ab) > 0)) {
        p.cost_ab = abByProdId.get(p.id);
      }

      if ((Number(p.cost_price) || 0) > 0) continue;

      let chosen = 0;
      const pidCost = Number(wc?.cost_ab) || Number(wc?.cost_ak) || Number(wc?.cost_online) || Number(p.cost_ab) || Number(p.cost_ak) || Number(p.cost_online) || 0;
      if (pidCost > 0) {
        chosen = pidCost;
      } else if (posItems.length > 0) {
        const pSkuSet = new Set(
          [p.sku, ...String(p.website_codes || '').split(',')]
            .map(normSku)
            .filter((k) => k && k !== 'CUSTOM')
        );
        const pName = `${p.brand || ''} ${p.model || p.name || ''}`.trim();
        const pSpec = extractSpecTag(pName) || extractSpecTag(p.name);
        const pWords = new Set(normModelStr(pName).split(' ').filter((w) => w && !/^\d+_\d+$/.test(w)));
        const pNumTags = extractNumModelTags(pName);

        let hit = posItems.find((pi) => pi.productId && pi.productId === p.id);
        if (!hit && pSkuSet.size > 0) hit = posItems.find((pi) => pi.skuNorm && pSkuSet.has(pi.skuNorm));
        if (!hit) {
          hit = posItems.find((pi) => {
            if (pSpec && pi.spec && pSpec !== pi.spec) return false;
            if ((pSpec && !pi.spec) || (!pSpec && pi.spec)) {
              // Require same spec when either item specifies RAM/ROM
              return false;
            }
            if (pNumTags.length && pi.numTags.length && !pNumTags.every((t) => pi.numTags.includes(t))) return false;
            return pi.words.length > 0 && pi.words.every((w) => pWords.has(w));
          });
        }
        if (hit) {
          chosen = hit.cost;
          if (hit.costAb > 0 && !(Number(p.cost_ab) > 0)) p.cost_ab = hit.costAb;
          if (hit.costAk > 0 && !(Number(p.cost_ak) > 0)) p.cost_ak = hit.costAk;
          if (hit.costOnline > 0 && !(Number(p.cost_online) > 0)) p.cost_online = hit.costOnline;
        }
      }

      if (chosen > 0) {
        p.cost_price = Number(chosen.toFixed(2));
        updatedCount++;
      }
    }
    return updatedCount;
  }

  /**
   * Parse the combined Unit / Account cell from Web AB's /panel/installments table,
   * stripping leftover HTML comments and supporting Account / Acct / Installment prefixes.
   */
  function parseInstallmentCell(rawCell) {
    const clean = String(rawCell || '')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/-->/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const acctMatch = clean.match(/(?:Account|Acct|Installment)\s*#?\s*:\s*(.+)$/i);
    const acctNo = (acctMatch?.[1] || '').replace(/\s+/g, ' ').trim();
    const unitClean = clean.replace(/\s*(?:Account|Acct|Installment)\s*#?\s*:[\s\S]*$/i, '').trim();
    return { unitClean, acctNo };
  }

  /**
   * Enrich /panel/franchise/installments rows using /panel/installments rows and recover
   * any open contract omitted by franchise/installments, without blocking reused account_nos.
   */
  function reconcileInstallmentsWithList({ liveInstallments = [], listRows = [], branchNames = {} } = {}) {
    const instArr = Array.isArray(liveInstallments) ? liveInstallments : [];
    const rows = Array.isArray(listRows) ? listRows : [];
    const CLOSED_RE = /^(paid|fully paid|closed|canceled|cancelled|void|repo)$/i;
    const isRowOpen = (r) => Number(r?.bal) > 0 && !CLOSED_RE.test(String(r?.st || '').trim());
    const normUnit = (s) => String(s || '').replace(/\s+/g, ' ').trim().toUpperCase();
    const compactUnit = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '');

    const matchedIdx = new Set();
    const instPool = new Map();
    instArr.forEach((inst, idx) => {
      const k = `${inst.branch_id}::${String(inst.sale_date || '').slice(0, 10)}::${Math.round(Number(inst.monthly) || 0)}`;
      if (!instPool.has(k)) instPool.set(k, []);
      instPool.get(k).push(idx);
    });

    // Prioritize open contracts ahead of closed/canceled rows so same-date/monthly collisions
    // claim the open slot cleanly first.
    const sortedRows = [...rows].sort((a, b) => Number(isRowOpen(b)) - Number(isRowOpen(a)));

    const matchKeyOf = (row, useCompact) => {
      const k = `${row.branchId}::${row.saleDate}::${Math.round(Number(row.mon) || 0)}`;
      const candidates = instPool.get(k) || [];
      const rowU = useCompact ? compactUnit(row.unitClean) : normUnit(row.unitClean);
      return candidates.find((idx) => {
        if (matchedIdx.has(idx)) return false;
        const candU = useCompact ? compactUnit(instArr[idx].unit) : normUnit(instArr[idx].unit);
        return rowU && candU === rowU;
      });
    };

    const assignRow = (idx, row) => {
      matchedIdx.add(idx);
      instArr[idx].account_no = row.acctNo || '';
      instArr[idx].customer_name = row.custName || '';
      instArr[idx].balance = Number(row.bal) || 0;
      instArr[idx].status = String(row.st || '').trim().toLowerCase();
      instArr[idx].contact_no = row.ph || '';
    };

    const step1Unmatched = [];
    for (const row of sortedRows) {
      let pickIdx = matchKeyOf(row, false);
      if (pickIdx === undefined) pickIdx = matchKeyOf(row, true);
      if (pickIdx !== undefined) assignRow(pickIdx, row);
      else step1Unmatched.push(row);
    }

    const unmatchedInstRows = [];
    for (const row of step1Unmatched) {
      const k = `${row.branchId}::${row.saleDate}::${Math.round(Number(row.mon) || 0)}`;
      const candidates = instPool.get(k) || [];
      const pickIdx = candidates.find((idx) => !matchedIdx.has(idx));
      if (pickIdx !== undefined) assignRow(pickIdx, row);
      else unmatchedInstRows.push(row);
    }

    const enrichedContractKeys = new Set();
    const enrichedCustUnitKeys = new Set();
    const registerEnriched = (x) => {
      const bid = String(x.branch_id || x.branchId || '').trim();
      const acct = String(x.account_no || x.acctNo || '').trim().toUpperCase();
      const sd = String(x.sale_date || x.saleDate || '').slice(0, 10);
      const monR = Math.round(Number(x.monthly ?? x.mon) || 0);
      const cust = String(x.customer_name || x.custName || '').trim().toUpperCase();
      const cUnit = compactUnit(x.unit ?? x.unitClean);
      if (acct) {
        enrichedContractKeys.add(`${bid}::${acct}::${sd}::${monR}`);
        if (cust) enrichedContractKeys.add(`${bid}::${acct}::${cust}::${sd}`);
      }
      if (cust) {
        enrichedCustUnitKeys.add(`${bid}::${cust}::${cUnit}::${sd}::${monR}`);
      }
    };
    for (const x of instArr) {
      if (x.account_no || x.customer_name) registerEnriched(x);
    }

    let fuzzyMatched = 0;
    let recovered = 0;
    for (const row of unmatchedInstRows) {
      const sdMs = Date.parse(`${row.saleDate}T00:00:00Z`) || 0;
      const rowU = compactUnit(row.unitClean);
      const fuzzyIdx = instArr.findIndex((inst, idx) => {
        if (matchedIdx.has(idx) || inst.branch_id !== row.branchId) return false;
        if (compactUnit(inst.unit) !== rowU) return false;
        const iMs = Date.parse(`${String(inst.sale_date || '').slice(0, 10)}T00:00:00Z`) || 0;
        return Math.abs(sdMs - iMs) <= 3 * 86400000 && Math.abs((Number(inst.monthly) || 0) - (Number(row.mon) || 0)) <= 25;
      });
      if (fuzzyIdx >= 0) {
        assignRow(fuzzyIdx, row);
        registerEnriched(instArr[fuzzyIdx]);
        fuzzyMatched++;
        continue;
      }

      if (!isRowOpen(row)) continue;
      const bid = row.branchId;
      const acct = String(row.acctNo || '').trim().toUpperCase();
      const sd = row.saleDate;
      const monR = Math.round(Number(row.mon) || 0);
      const cust = String(row.custName || '').trim().toUpperCase();
      const cUnit = compactUnit(row.unitClean);
      const dupAcctContract = acct && (
        enrichedContractKeys.has(`${bid}::${acct}::${sd}::${monR}`) ||
        (cust && enrichedContractKeys.has(`${bid}::${acct}::${cust}::${sd}`))
      );
      const dupCustUnit = !acct && cust && enrichedCustUnitKeys.has(`${bid}::${cust}::${cUnit}::${sd}::${monR}`);
      if (dupAcctContract || dupCustUnit) continue;

      const estTerm = row.mon > 0 && row.bal / row.mon > 6.5 ? 12 : 6;
      const estAmount = row.mon > 0 ? Number((row.mon * estTerm).toFixed(2)) : Number(row.bal) || 0;
      const recObj = {
        branch_id: bid,
        branch_name: branchNames[bid] || bid,
        sale_date: sd,
        unit: row.unitClean,
        amount: estAmount,
        term: estTerm,
        monthly: Number(row.mon) || 0,
        deposit: 0,
        principal_amount: Number(((Number(row.bal) || 0) * 0.72).toFixed(2)),
        account_no: row.acctNo || '',
        customer_name: row.custName || '',
        balance: Number(row.bal) || 0,
        status: String(row.st || '').trim().toLowerCase(),
        contact_no: row.ph || '',
        recoveredFromInstallmentsList: true,
      };
      instArr.push(recObj);
      registerEnriched(recObj);
      recovered++;
    }

    return {
      totalAfter: instArr.length,
      matchedExact: matchedIdx.size - fuzzyMatched,
      matchedFuzzy: fuzzyMatched,
      recovered,
    };
  }

  /**
   * Normalize a Philippine mobile/landline number for tel: / sms: hrefs and readable display.
   */
  function normalizePhPhoneContact(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return { valid: false, raw: '', e164: '', display: '', telHref: '', smsTarget: '' };
    const cleaned = trimmed.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
    const digits = cleaned.replace(/\D/g, '');
    let e164 = '';
    let display = trimmed;
    if (/^09\d{9}$/.test(digits)) {
      e164 = `+63${digits.slice(1)}`;
      display = `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
    } else if (/^639\d{9}$/.test(digits)) {
      e164 = `+${digits}`;
      const local = `0${digits.slice(2)}`;
      display = `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
    } else if (/^9\d{9}$/.test(digits)) {
      e164 = `+63${digits}`;
      display = `0${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
    } else if (digits.length >= 7 && digits.length <= 15) {
      e164 = cleaned.startsWith('+') ? `+${digits}` : digits;
      display = trimmed;
    } else {
      return { valid: false, raw: trimmed, e164: '', display: '', telHref: '', smsTarget: '' };
    }
    return {
      valid: true,
      raw: trimmed,
      e164,
      display,
      telHref: `tel:${e164}`,
      smsTarget: e164,
    };
  }

  /**
   * Normalize a Facebook / Messenger handle or URL while blocking non-HTTPS schemes.
   */
  function normalizeMessengerLink(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return '';
    if (/^https?:\/\//i.test(trimmed)) {
      const hm = trimmed.match(/^https?:\/\/([^/?#\s]+)([^\s]*)$/i);
      if (!hm) return '';
      const host = hm[1].toLowerCase();
      const rest = hm[2] || '';
      if (/(?:^|\.)m\.me$/i.test(host)) {
        return `https://m.me${rest}`.replace(/\/+$/, '');
      }
      if (/(?:^|\.)(?:facebook\.com|fb\.com|messenger\.com)$/i.test(host)) {
        return `https://${host}${rest}`;
      }
      return '';
    }
    const bare = trimmed.replace(/^@+/, '').replace(/^\/+/, '');
    if (/^m\.me\//i.test(bare)) return `https://${bare.replace(/\/+$/, '')}`;
    if (/^(?:www\.)?(?:facebook\.com|fb\.com|messenger\.com)\//i.test(bare)) return `https://${bare}`;
    if (/^[a-zA-Z0-9._-]{3,120}$/.test(bare)) return `https://m.me/${bare}`;
    return '';
  }

  /**
   * Build safe tel:, pre-addressed sms:, and Messenger inquiry hrefs for a branch catalog.
   */
  function buildBranchInquiryLinks({ branch = {}, message = '', userAgent = '' } = {}) {
    const phoneInfo = normalizePhPhoneContact(branch?.phone || branch?.mobile || '');
    const msg = String(message || '').trim();
    const isIOS = /iPad|iPhone|iPod/i.test(String(userAgent || ''));
    const smsSep = isIOS ? '&' : '?';
    const bodySuffix = msg ? `${smsSep}body=${encodeURIComponent(msg)}` : '';
    const smsHref = phoneInfo.valid
      ? `sms:${phoneInfo.smsTarget}${bodySuffix}`
      : (msg ? `sms:${isIOS ? '&' : '?'}body=${encodeURIComponent(msg)}` : 'sms:');

    const baseMessenger = normalizeMessengerLink(branch?.messengerUrl || branch?.messenger || '');
    let messengerHref = '';
    if (baseMessenger) {
      if (msg && /^https:\/\/m\.me\//i.test(baseMessenger)) {
        const joiner = baseMessenger.includes('?') ? '&' : '?';
        messengerHref = `${baseMessenger}${joiner}text=${encodeURIComponent(msg)}`;
      } else {
        messengerHref = baseMessenger;
      }
    }

    return {
      hasPhone: phoneInfo.valid,
      hasMessenger: Boolean(messengerHref),
      displayPhone: phoneInfo.display,
      callHref: phoneInfo.valid ? phoneInfo.telHref : '',
      smsHref,
      messengerHref,
      baseMessenger,
      message: msg,
    };
  }

  const INCENTIVE_SHARING_SCHEMES = {
    collection: {
      key: 'collection',
      label: 'Collection Quota Hit',
      managerPct: 0.15,
      cashierPct: 0.05,
      collectorPct: 0.70,
      supervisorPct: 0.10,
    },
    below30k: {
      key: 'below30k',
      label: 'Below ₱30k Collectibles (100 Accts)',
      managerPct: 0.15,
      cashierPct: 0.05,
      collectorPct: 0.75,
      supervisorPct: 0.05,
    },
  };

  function computeIncentiveSharing(totalPool, opts = {}) {
    const schemeKey = opts.scheme === 'below30k' ? 'below30k' : 'collection';
    const s = INCENTIVE_SHARING_SCHEMES[schemeKey];
    const pool = Math.max(0, Number(totalPool) || 0);
    const ciCount = Math.max(1, parseInt(opts.ciCount || '1', 10) || 1);
    const soloOrNoManager = Boolean(opts.soloOrNoManager);

    const collectorPool = pool * s.collectorPct;
    const perCollector = collectorPool / ciCount;
    const supervisor = pool * s.supervisorPct;
    const manager = pool * s.managerPct;
    const cashier = pool * s.cashierPct;
    const combinedMgrCashier = manager + cashier;

    return {
      scheme: s.key,
      schemeLabel: s.label,
      pool,
      ciCount,
      soloOrNoManager,
      collectorPct: s.collectorPct,
      collectorPool,
      perCollector,
      supervisorPct: s.supervisorPct,
      supervisor,
      managerPct: s.managerPct,
      manager,
      cashierPct: s.cashierPct,
      cashier,
      combinedMgrCashierPct: s.managerPct + s.cashierPct,
      combinedMgrCashier,
    };
  }

  const DEFAULT_B30K_BRACKET_REWARDS = {
    30000: 1000,
    20000: 1500,
    10000: 2000,
    5000: 1000,
    1: 0, // Remains as is (Bugas)
  };

  const PRE_SEEDED_B30K_CLAIMED = {
    'br-molave::2023::001-100::30000': 'Web AB',
    'br-molave::2023::001-100::20000': 'Web AB',
    'br-molave::2023::001-100::10000': 'Web AB',
    'br-molave::2023::101-200::30000': 'Web AB',
    'br-molave::2023::101-200::20000': 'Web AB',
    'br-molave::2023::301-400::30000': 'Web AB',
    'br-molave::2023::301-400::20000': 'Web AB',
    'br-molave::2023::301-400::10000': 'Web AB',
    'br-molave::2024::001-100::30000': 'January 2025',
    'br-molave::2024::001-100::20000': 'January 2025',
    'br-molave::2024::001-100::10000': 'February 2025',
    'br-molave::2024::101-200::30000': 'March 2025',
    'br-molave::2024::101-200::20000': 'June 2025',
    'br-molave::2024::101-200::10000': 'September 2025',
    'br-molave::2024::201-300::30000': 'May 2025',
    'br-molave::2024::201-300::20000': 'June 2025',
    'br-molave::2024::201-300::10000': 'October 2025',
    'br-molave::2024::301-400::30000': 'December 2025',
    'br-molave::2024::401-500::30000': 'August 2025',
    'br-molave::2024::401-500::20000': 'October 2025',
    'br-molave::2024::401-500::10000': 'December 2025',
    'br-molave::2024::501-600::30000': 'September 2025',
    'br-molave::2024::501-600::20000': 'November 2025',
    'br-molave::2024::701-756::30000': 'September 2025',
    'br-molave::2024::701-756::20000': 'October 2025',
    'br-molave::2024::701-756::10000': 'November 2025',
    'br-molave::2025::001-100::30000': 'February 2026',
  };

  const PRE_SEEDED_WEB_ACCOUNT_GROUPS = {
    'br-molave': [
      { groupLabel: 'CY 2023 (001-100)', year: 2023, totalAccounts: 3, activeAccounts: 2, paidAccounts: 1, balance: 7570, incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'claimed', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2023 (101-200)', year: 2023, totalAccounts: 6, activeAccounts: 6, paidAccounts: 0, balance: 19600, incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2023 (201-300)', year: 2023, totalAccounts: 9, activeAccounts: 7, paidAccounts: 2, balance: 55100, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2023 (301-400)', year: 2023, totalAccounts: 17, activeAccounts: 2, paidAccounts: 15, balance: 8125, incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'claimed', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2024 (001-100)', year: 2024, totalAccounts: 28, activeAccounts: 4, paidAccounts: 24, balance: 4823, incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'claimed', 5000: 'to_claim', 1: 'no' } },
      { groupLabel: 'CY 2024 (101-200)', year: 2024, totalAccounts: 57, activeAccounts: 8, paidAccounts: 49, balance: 6600, incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'claimed', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2024 (201-300)', year: 2024, totalAccounts: 85, activeAccounts: 4, paidAccounts: 81, balance: 4379, incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'claimed', 5000: 'to_claim', 1: 'no' } },
      { groupLabel: 'CY 2024 (301-400)', year: 2024, totalAccounts: 97, activeAccounts: 12, paidAccounts: 85, balance: 25193, incentiveStates: { 30000: 'claimed', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2024 (401-500)', year: 2024, totalAccounts: 100, activeAccounts: 10, paidAccounts: 90, balance: 9975, incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'claimed', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2024 (501-600)', year: 2024, totalAccounts: 100, activeAccounts: 8, paidAccounts: 92, balance: 19301, incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2024 (601-700)', year: 2024, totalAccounts: 100, activeAccounts: 19, paidAccounts: 81, balance: 38454, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2024 (701-756)', year: 2024, totalAccounts: 56, activeAccounts: 8, paidAccounts: 48, balance: 4250, incentiveStates: { 30000: 'claimed', 20000: 'claimed', 10000: 'claimed', 5000: 'to_claim', 1: 'no' } },
      { groupLabel: 'CY 2025 (001-100)', year: 2025, totalAccounts: 100, activeAccounts: 16, paidAccounts: 84, balance: 22252, incentiveStates: { 30000: 'claimed', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2025 (101-200)', year: 2025, totalAccounts: 100, activeAccounts: 25, paidAccounts: 75, balance: 38988, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
    ],
    'br-tambulig': [
      { groupLabel: 'CY 2025 (001-100)', year: 2025, totalAccounts: 100, activeAccounts: 19, paidAccounts: 81, balance: 34470, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2025 (101-200)', year: 2025, totalAccounts: 100, activeAccounts: 18, paidAccounts: 82, balance: 51517, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2025 (201-300)', year: 2025, totalAccounts: 100, activeAccounts: 14, paidAccounts: 86, balance: 33073, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2025 (301-400)', year: 2025, totalAccounts: 100, activeAccounts: 20, paidAccounts: 80, balance: 90268, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2025 (401-500)', year: 2025, totalAccounts: 100, activeAccounts: 10, paidAccounts: 90, balance: 32881, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2026 (001-100)', year: 2026, totalAccounts: 100, activeAccounts: 22, paidAccounts: 78, balance: 47728, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2026 (101-200)', year: 2026, totalAccounts: 100, activeAccounts: 21, paidAccounts: 79, balance: 41870, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2026 (201-300)', year: 2026, totalAccounts: 100, activeAccounts: 32, paidAccounts: 68, balance: 73151, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2026 (301-400)', year: 2026, totalAccounts: 100, activeAccounts: 73, paidAccounts: 27, balance: 219360, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2026 (401-500)', year: 2026, totalAccounts: 100, activeAccounts: 85, paidAccounts: 15, balance: 419805, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
      { groupLabel: 'CY 2026 (501-600)', year: 2026, totalAccounts: 87, activeAccounts: 83, paidAccounts: 4, balance: 666599, incentiveStates: { 30000: 'no', 20000: 'no', 10000: 'no', 5000: 'no', 1: 'no' } },
    ],
  };

  function parseInstallmentAccountGroup(accountNo, saleDate) {
    const raw = String(accountNo || '').trim().toUpperCase();
    const sdYear = /^\d{4}/.test(String(saleDate || '')) ? parseInt(String(saleDate).slice(0, 4), 10) : 0;
    const sdMo = /^\d{4}-\d{2}/.test(String(saleDate || '')) ? parseInt(String(saleDate).slice(5, 7), 10) : 0;
    const m = raw.match(/^[A-Z]{1,4}-(\d+)-(\d+)-(\d{2,4})/);
    let serial = 0;
    let year = sdYear;
    if (m) {
      const p1 = parseInt(m[1], 10) || 0;
      const p2 = parseInt(m[2], 10) || 0;
      const p3 = parseInt(m[3], 10) || 0;
      const yr = p3 < 100 ? 2000 + p3 : p3;
      const maxYr = new Date().getFullYear() + 1;
      if (yr >= 2022 && yr <= maxYr && (!sdYear || Math.abs(yr - sdYear) <= 1)) {
        year = yr;
      } else if (sdYear >= 2022 && sdYear <= maxYr) {
        year = sdYear;
      }
      if (p1 >= 1 && p1 <= 12 && (p2 > 12 || (sdMo > 0 && p1 === sdMo && p2 !== sdMo))) {
        serial = p2;
      } else {
        serial = p1;
      }
    }
    if (!serial || !year) {
      return { year: year || 0, serial: 0, bracketStart: 0, bracketEnd: 0, groupKey: 'NOG', groupLabel: 'Not on Group' };
    }
    const bracketStart = Math.floor((serial - 1) / 100) * 100 + 1;
    const bracketEnd = bracketStart + 99;
    const pad = (n) => String(n).padStart(3, '0');
    return {
      year,
      serial,
      bracketStart,
      bracketEnd,
      groupKey: `${year}::${pad(bracketStart)}-${pad(bracketEnd)}`,
      groupLabel: `CY ${year} (${pad(bracketStart)}-${pad(bracketEnd)})`,
    };
  }

  function summarize100AccountGroups(installments, opts = {}) {
    const branchFilter = String(opts.branchId || '').trim();
    const rewardsIn = opts.bracketRewards || {};
    const bracketRewards = {
      30000: Number(rewardsIn[30000] ?? DEFAULT_B30K_BRACKET_REWARDS[30000]) || 0,
      20000: Number(rewardsIn[20000] ?? DEFAULT_B30K_BRACKET_REWARDS[20000]) || 0,
      10000: Number(rewardsIn[10000] ?? DEFAULT_B30K_BRACKET_REWARDS[10000]) || 0,
      5000: Number(rewardsIn[5000] ?? DEFAULT_B30K_BRACKET_REWARDS[5000]) || 0,
      1: Number(rewardsIn[1] ?? DEFAULT_B30K_BRACKET_REWARDS[1]) || 0,
    };
    const claimedMap = {
      ...PRE_SEEDED_B30K_CLAIMED,
      ...((opts.claimedMap && typeof opts.claimedMap === 'object') ? opts.claimedMap : {}),
    };
    const rawWeb = (opts.webAccountGroups && typeof opts.webAccountGroups === 'object') ? opts.webAccountGroups : {};
    const webGroupsByBranch = {
      ...((!opts.skipPreSeededWebGroups) ? PRE_SEEDED_WEB_ACCOUNT_GROUPS : {}),
      ...Object.fromEntries(Object.entries(rawWeb).filter(([, v]) => Array.isArray(v) && v.length > 0)),
    };
    const thresholds = [
      { threshold: 30000, label: '₱30k' },
      { threshold: 20000, label: '₱20k' },
      { threshold: 10000, label: '₱10k' },
      { threshold: 5000, label: '₱5k' },
      { threshold: 1, label: '₱0 (Bugas)' },
    ];

    const groupMap = new Map();
    const branchesFromWeb = new Set();
    const groups = [];
    const branchSummary = {};
    let grandTotalToPay = 0;

    for (const [bId, rows] of Object.entries(webGroupsByBranch)) {
      if (!Array.isArray(rows) || rows.length === 0) continue;
      if (branchFilter && branchFilter !== 'ALL' && bId !== branchFilter) continue;
      branchesFromWeb.add(bId);
      for (const wr of rows) {
        const lbl = String(wr.groupLabel || '').trim();
        const m = lbl.match(/CY\s*(\d{4})\s*\((\d+)-(\d+)\)/i);
        const year = Number(wr.year) || (m ? Number(m[1]) : 0);
        const bracketStart = m ? Number(m[2]) : 0;
        const bracketEnd = m ? Number(m[3]) : 0;
        const pad = (n) => String(n).padStart(3, '0');
        const groupKey = (year && bracketStart) ? `${year}::${pad(bracketStart)}-${pad(bracketEnd)}` : lbl;
        groupMap.set(`${bId}::${groupKey}`, {
          branchId: bId,
          year,
          bracketStart,
          bracketEnd,
          groupKey,
          groupLabel: lbl || `CY ${year} (${pad(bracketStart)}-${pad(bracketEnd)})`,
          totalAccounts: Number(wr.totalAccounts) || 0,
          activeAccounts: Number(wr.activeAccounts) || 0,
          paidAccounts: Number(wr.paidAccounts) || 0,
          balance: Number(wr.balance) || 0,
          webIncentiveStates: wr.incentiveStates || null,
          fromWebAb: true,
        });
      }
    }

    for (const inst of installments || []) {
      const bId = String(inst?.branch_id || '').trim();
      if (!bId || branchesFromWeb.has(bId)) continue;
      if (branchFilter && branchFilter !== 'ALL' && bId !== branchFilter) continue;
      const sd = String(inst?.sale_date || '').slice(0, 10);
      if (bId === 'br-tambulig' && sd && sd < '2025-05-08') continue;
      const g = parseInstallmentAccountGroup(inst.account_no, inst.sale_date);
      if (bId === 'br-tambulig' && g.year > 0 && g.year < 2025) continue;
      const bal = Math.max(0, Number(inst.balance) || 0);
      const st = String(inst.status || '').toLowerCase();
      const isPaid = st === 'paid' || bal <= 0.01;
      if (g.groupKey === 'NOG') {
        if (!branchSummary[bId]) {
          branchSummary[bId] = {
            branchId: bId, fromWebAb: false, groupCount: 0, toClaimCount: 0, totalToPay: 0,
            yearTotals: {}, nogCount: 0, nogBalance: 0,
            byBracket: { 30000: { count: 0, amount: 0 }, 20000: { count: 0, amount: 0 }, 10000: { count: 0, amount: 0 }, 5000: { count: 0, amount: 0 }, 1: { count: 0, amount: 0 } },
          };
        }
        if (!isPaid) {
          branchSummary[bId].nogCount += 1;
          branchSummary[bId].nogBalance += bal;
        }
        continue;
      }
      const mapKey = `${bId}::${g.groupKey}`;
      if (!groupMap.has(mapKey)) {
        groupMap.set(mapKey, {
          branchId: bId,
          year: g.year,
          bracketStart: g.bracketStart,
          bracketEnd: g.bracketEnd,
          groupKey: g.groupKey,
          groupLabel: g.groupLabel,
          totalAccounts: 0,
          activeAccounts: 0,
          paidAccounts: 0,
          balance: 0,
          status: 'ACTIVE',
          webIncentiveStates: null,
          fromWebAb: false,
        });
      }
      const row = groupMap.get(mapKey);
      row.totalAccounts += 1;
      if (isPaid) {
        row.paidAccounts += 1;
      } else {
        row.activeAccounts += 1;
        row.balance += bal;
      }
      row.status = row.activeAccounts > 0 ? 'ACTIVE' : 'PAID';
    }

    for (const row of groupMap.values()) {
      const brackets = thresholds.map((t) => {
        const webSt = row.webIncentiveStates ? row.webIncentiveStates[t.threshold] : null;
        const canQualifyComputed = row.totalAccounts >= (row.year >= 2026 ? 10 : 2) && row.balance <= t.threshold;
        const qualified = webSt ? (webSt === 'to_claim' || webSt === 'claimed') : canQualifyComputed;
        const claimKey = `${row.branchId}::${row.groupKey}::${t.threshold}`;
        const claimedVal = claimedMap[claimKey];
        const webClaimed = webSt === 'claimed';
        const localClaimed = Boolean(claimedVal);
        const claimed = webClaimed || localClaimed;
        const status = claimed ? 'claimed' : (qualified ? 'to_claim' : 'no');
        const reward = bracketRewards[t.threshold] || 0;
        const payable = status === 'to_claim' ? reward : 0;
        const syncStatus = webClaimed && localClaimed ? 'MATCHED' : (localClaimed && webSt === 'to_claim' ? 'LOCAL_PAID_WAIT_WEB' : (webClaimed ? 'WEB_CLAIMED' : ''));
        return {
          threshold: t.threshold,
          label: t.label,
          claimKey,
          qualified,
          claimed,
          webClaimed,
          localClaimed,
          syncStatus,
          claimedNote: typeof claimedVal === 'string' ? claimedVal : (webClaimed ? 'Web AB' : ''),
          status,
          reward,
          payable,
        };
      });
      const totalToPay = brackets.reduce((s, b) => s + b.payable, 0);
      const totalClaimed = brackets.reduce((s, b) => s + (b.claimed ? b.reward : 0), 0);
      const toClaimCount = brackets.filter((b) => b.status === 'to_claim').length;
      const fullRow = { ...row, brackets, totalToPay, totalClaimed, toClaimCount };
      groups.push(fullRow);

      if (!branchSummary[row.branchId]) {
        branchSummary[row.branchId] = {
          branchId: row.branchId,
          fromWebAb: Boolean(row.fromWebAb),
          groupCount: 0,
          toClaimCount: 0,
          totalToPay: 0,
          yearTotals: {},
          nogCount: 0,
          nogBalance: 0,
          byBracket: {
            30000: { count: 0, amount: 0 },
            20000: { count: 0, amount: 0 },
            10000: { count: 0, amount: 0 },
            5000: { count: 0, amount: 0 },
            1: { count: 0, amount: 0 },
          },
        };
      }
      const bs = branchSummary[row.branchId];
      bs.groupCount += 1;
      bs.toClaimCount += toClaimCount;
      bs.totalToPay += totalToPay;
      if (row.year) {
        bs.yearTotals[row.year] = (bs.yearTotals[row.year] || 0) + (Number(row.balance) || 0);
      }
      for (const b of brackets) {
        if (b.status === 'to_claim') {
          bs.byBracket[b.threshold].count += 1;
          bs.byBracket[b.threshold].amount += b.payable;
        }
      }
      grandTotalToPay += totalToPay;
    }

    groups.sort((a, b) => a.branchId.localeCompare(b.branchId) || a.year - b.year || a.bracketStart - b.bracketStart);
    return { groups, branchSummary, grandTotalToPay, bracketRewards };
  }

  return {
    INCENTIVE_SHARING_SCHEMES,
    computeIncentiveSharing,
    DEFAULT_B30K_BRACKET_REWARDS,
    PRE_SEEDED_B30K_CLAIMED,
    parseInstallmentAccountGroup,
    summarize100AccountGroups,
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
    resolvePreviewAbMainCost,
    buildSystemInputSheets,
    captureSysInputPreviewFormat,
    applySysInputPreviewFormat,
    matchesPosSearchQuery,
    reconcileSalesWithOrRecords,
    calcTrainGraduatedTax,
    computePhpNonVatTaxComparison,
    classifySmartExpenseCategory,
    makeExpenseReceiptKey,
    makeLegacyExpenseReceiptKey,
    buildExpenseReceiptLookup,
    matchExpenseReceipt,
    aggregateSmartExpenses,
    getManilaWeekdayInfo,
    computeDemandSafeStockSwaps,
    buildWebStockSwapsFromMovements,
    reconcileStockSwapsWithWebAb,
    applyLiveInventorySnapshot,
    resolveZeroCostFromSavedSources,
    parseInstallmentCell,
    reconcileInstallmentsWithList,
    normalizePhPhoneContact,
    normalizeMessengerLink,
    buildBranchInquiryLinks,
  };
});
