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

  return {
    roundToNearest50,
    suggestedDownPayment,
    calc4MoAmortization,
    computeInstallmentPlan,
    sanitizeCashTxCost,
    cleanRepoDisplayModel,
    normalizeRepoCatalogGroupKey,
    fastManilaDateFromIso,
  };
});
