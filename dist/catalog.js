const BRAND_ORDER = [
  'infinix', 'tecno', 'realme', 'itel', 'redmi', 'vivo',
  'honor', 'samsung', 'nubia', 'zte', 'poco', 'oppo', 'apple',
];

const BRAND_THEMES = {
  infinix: { label: 'Infinix', accent: '#77e82a' },
  tecno:   { label: 'TECNO',   accent: '#3b82f6' },
  realme:  { label: 'realme',  accent: '#ffd600' },
  itel:    { label: 'itel',    accent: '#ff3355' },
  redmi:   { label: 'Redmi',   accent: '#ff6900' },
  vivo:    { label: 'vivo',    accent: '#60a5fa' },
  honor:   { label: 'HONOR',   accent: '#38bdf8' },
  samsung: { label: 'SAMSUNG', accent: '#3b82f6' },
  nubia:   { label: 'nubia',   accent: '#ef4444' },
  zte:     { label: 'ZTE',     accent: '#06b6d4' },
  poco:    { label: 'POCO',    accent: '#facc15' },
  oppo:    { label: 'oppo',    accent: '#10b981' },
  apple:   { label: 'Apple',   accent: '#f8fafc' },
};

const PUB_REPO_MODEL_FALLBACK_PHOTOS = [
  [/\bREDMI\s*15C\s*5G\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/xiaomi-redmi-15c.jpg'],
  [/\bREDMI\s*15C\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/xiaomi-redmi-15c-4g.jpg'],
  [/\bREDMI\s*14C\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/xiaomi-redmi-14c.jpg'],
  [/\bREDMI\s*NOTE\s*14\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/xiaomi-redmi-note-14-4g-gl.jpg'],
  [/\bHONOR\s*X6C\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/honor-x6c.jpg'],
  [/\bHONOR\s*X7D\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/honor-x7d-4g.jpg'],
  [/\bINFINIX\s*HOT\s*60I\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/infinix-hot-60i.jpg'],
  [/\bINFINIX\s*SMART\s*10\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/infinix-smart-10.jpg'],
  [/\bVIVO\s*Y04\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/vivo-y04.jpg'],
  [/\bITEL\s*A100C\b/i, 'https://fdn2.gsmarena.com/vv/bigpic/itel-a100c.jpg'],
  [/\b(?:BRUDO|BRODU)\b.*\b1908\b|\bBTS\s*-?\s*1908\b/i, '/img/cat-speaker.png'],
];

function resolvePubFallbackPhoto(item) {
  if (!item) return '/img/cat-accessory.png';
  const text = `${item.name || ''} ${item.model || ''} ${item.category || ''} ${item.brand || ''}`.toUpperCase();
  if (item.isRepo || (item.productType || 'Cellphones') === 'Cellphones') {
    for (const [rx, url] of PUB_REPO_MODEL_FALLBACK_PHOTOS) {
      if (rx.test(text)) return url;
    }
  }
  if (/BLUETOOTH\s*SPEAKER|\bSPEAKER\b|\bBRUDO\b|\bBRODU\b|\bBTS\s*-?\s*\d/i.test(text)) return '/img/cat-speaker.png';
  if (/MICROPHONE|\bMIC\b|KTS\s*M10|JBL\s*30S/i.test(text)) return '/img/cat-mic.png';
  if (/POWERBANK|POWER\s*BANK|\b(?:10|20)K\s*MAH\b/i.test(text)) return '/img/cat-powerbank.png';
  if (/EARPHONE|HEADSET|HEADPHONE|EARBUD|AIRPOD|\bBUDS\b/i.test(text)) return '/img/cat-headset.png';
  if (/CHARGER|ADAPTER|ADAPTOR|BAVIN\s*PC|QNET\s*HEAD/i.test(text)) return '/img/cat-charger.png';
  if (/CABLE|\bCORD\b|TYPE\s*C|MICRO\s*USB|BAVIN\s*CB|HOCO\s*X/i.test(text)) return '/img/cat-cable.png';
  if (/TEMPERED/i.test(text)) return '/img/cat-tempered.png';
  if (/\bCASE\b|ARMOR|XUNDD|SILICON/i.test(text)) return '/img/cat-case.png';
  if (/MEMORY\s*CARD|SD\s*CARD/i.test(text)) return '/img/cat-memory.png';
  if (/FLASHDRIVE|FLASH\s*DRIVE|\bUSB\s*\//i.test(text)) return '/img/cat-flashdrive.png';
  if (/\bSIM\b|SIM\s*CARD/i.test(text)) return '/img/cat-sim.png';
  if (/BATTERY|BATTERIES/i.test(text)) return '/img/cat-battery.png';
  if (/KEYPAD|ITEL\s*POWER\s*120|ITEL\s*(?:9020|9310|2210)|\bI16\s*PRO\b/i.test(text)) return '/img/cat-keypad.png';
  if ((item.productType || 'Cellphones') === 'Cellphones' || item.isRepo) return '/img/cat-phone.png';
  return '/img/cat-accessory.png';
}

function renderRepoBrandThumb(brandName, compact = false) {
  const bKey = String(brandName || '').toLowerCase();
  const t = BRAND_THEMES[bKey] || { label: brandName || 'PHONE', accent: '#e7c55f' };
  const wordmark = bKey === 'apple'
    ? `<svg width="${compact ? 22 : 30}" height="${compact ? 24 : 32}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.78-.96 2.84 1.04.08 2.08-.52 2.72-1.3"/></svg>`
    : `<span style="font-weight:900;font-size:${compact ? '15px' : '22px'};letter-spacing:0.6px;">${t.label}</span>`;
  return `<div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:radial-gradient(circle at 50% 35%, ${t.accent}22 0%, #141922 78%);color:${t.accent};padding:8px;text-align:center;">${wordmark}<span style="font-size:${compact ? '8.5px' : '10px'};font-weight:800;letter-spacing:1px;color:#fed7aa;background:rgba(124,45,18,0.85);padding:2px 7px;border-radius:999px;border:1px solid #f97316;">REPO UNIT</span></div>`;
}

const pubState = {
  branchSlug: '',
  data: null,
  selectedBrand: 'ALL',
  priceSort: 'asc',
  compareIds: [],
};

function fmtCurrency(n) {
  return '₱' + (Number(n) || 0).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function fmtNum(n) {
  return (Number(n) || 0).toLocaleString('en-PH');
}

function suggestedDownPayment(price) {
  const p = Number(price) || 0;
  if (p <= 0) return 0;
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
  return Math.round(p * 0.5);
}

function calc4MoAmortization(price, rates) {
  const r4 = (rates || []).find((r) => r.months === 4)?.monthly_rate || 0.09;
  if (!price || price <= 0) return 0;
  const dp = suggestedDownPayment(price);
  const bal = Math.max(0, price - dp);
  const raw = (bal + bal * r4 * 4) / 4;
  return Math.ceil((raw - 1e-9) / 5) * 5;
}

function detectAppleRam(modelStr) {
  const s = String(modelStr || '');
  if (/\biphone\s*xr\b/i.test(s)) return 3;
  if (/\biphone\s*17\s*pro/i.test(s)) return 12;
  if (/\biphone\s*(16|17)\b/i.test(s)) return 8;
  if (/\biphone\s*15\s*pro/i.test(s)) return 8;
  if (/\biphone\s*(14|15)\b/i.test(s)) return 6;
  if (/\biphone\s*(12|13)\s*pro/i.test(s)) return 6;
  if (/\biphone\s*(11|12|13)\b/i.test(s)) return 4;
  if (/\biphone\s*se\s*5g\b/i.test(s)) return 4;
  if (/\biphone\s*xs\b/i.test(s)) return 4;
  if (/\biphone\s*x\b/i.test(s)) return 3;
  if (/\biphone\s*(7|8)\s*plus\b/i.test(s)) return 3;
  if (/\biphone\s*(7|8)\b/i.test(s)) return 2;
  if (/\bipad\b.*\b(a16|11th)\b/i.test(s)) return 6;
  if (/\bipad\b.*\bair\b/i.test(s)) return 8;
  return 0;
}

function extractRamRom(modelStr, brandStr) {
  const s = String(modelStr || '');
  const slashMatch = s.match(/\b(\d{1,2})\s*\/\s*(\d{2,4})\s*(?:gb)?\b/i);
  if (slashMatch) return `${slashMatch[1]}/${slashMatch[2]}GB`;
  const isApple = /\b(iphone|ipad|apple)\b/i.test(s) || /^apple$/i.test(String(brandStr || '').trim());
  if (isApple) {
    const ram = detectAppleRam(s);
    const romMatch = s.match(/\b(32|64|128|256|512|1024)\s*(?:gb)?\b/i);
    const rom = romMatch ? romMatch[1] : '';
    if (ram && rom) return `${ram}/${rom}GB`;
    if (ram) return `${ram}GB RAM`;
    if (rom) return `${rom}GB`;
    return '';
  }
  const romMatch = s.match(/\b(32|64|128|256|512|1024)\s*gb\b/i);
  return romMatch ? `${romMatch[1]}GB` : '';
}

function resolveBranchSlug() {
  const pathParts = window.location.pathname.toLowerCase().split('/').filter(Boolean);
  for (const b of ['molave', 'tambulig', 'bonifacio']) {
    if (pathParts.includes(b)) return b;
  }
  const params = new URLSearchParams(window.location.search);
  return (params.get('branch') || 'molave').toLowerCase();
}

function renderPublicCatalog() {
  if (!pubState.data) return;
  const { branch, catalog, installmentRates } = pubState.data;

  const searchQ = (document.getElementById('pubSearchInput').value || '').trim().toLowerCase();
  const pType = document.getElementById('pubProductType').value;
  const priceRangeVal = document.getElementById('pubPriceRange').value;
  const ramRomEl = document.getElementById('pubRamRom');

  const isRepoType = pType === 'REPO';
  if (pType === 'Accessories') {
    ramRomEl.classList.add('hidden');
    ramRomEl.value = 'ALL';
  } else {
    ramRomEl.classList.remove('hidden');
    const prevVal = ramRomEl.value || 'ALL';
    const specsSet = new Set();
    catalog.forEach((item) => {
      if (isRepoType && !item.isRepo) return;
      if (!isRepoType && item.productType !== 'Cellphones') return;
      const spec = extractRamRom(item.model, item.brand);
      if (spec) specsSet.add(spec);
    });
    const sortedSpecs = Array.from(specsSet).sort((a, b) => {
      const parseSpec = (s) => {
        const m = s.match(/^(\d+)\/(\d+)GB$/i);
        if (m) return [Number(m[1]), Number(m[2])];
        const ramOnly = s.match(/^(\d+)GB RAM$/i);
        if (ramOnly) return [Number(ramOnly[1]), 0];
        const r = s.match(/^(\d+)GB$/i);
        return [999, r ? Number(r[1]) : 0];
      };
      const [aRam, aRom] = parseSpec(a);
      const [bRam, bRom] = parseSpec(b);
      return aRam - bRam || aRom - bRom || a.localeCompare(b);
    });
    ramRomEl.innerHTML = `<option value="ALL">All RAM/ROM</option>${sortedSpecs
      .map((s) => `<option value="${s}">${s}</option>`)
      .join('')}`;
    ramRomEl.value = sortedSpecs.includes(prevVal) ? prevVal : 'ALL';
  }

  let minPrice = 0;
  let maxPrice = Infinity;
  if (priceRangeVal && priceRangeVal !== 'ALL') {
    const [lo, hi] = priceRangeVal.split('-').map(Number);
    if (Number.isFinite(lo)) minPrice = lo;
    if (Number.isFinite(hi)) maxPrice = hi;
  }
  const selectedRamRom = pType !== 'Accessories' ? ramRomEl.value : 'ALL';
  const asc = pubState.priceSort !== 'desc';
  document.getElementById('pubPriceSortBtn').textContent = asc ? 'Price ↑' : 'Price ↓';

  const filtered = catalog
    .filter((item) => {
      if (!item.isPreOrder && !item.isRepo) {
        const localQty = Number(item.branchAvailable) || 0;
        const otherQty = Array.isArray(item.otherBranches) ? item.otherBranches.length : 0;
        if (localQty <= 0 && otherQty === 0) return false;
      }
      if (isRepoType) {
        if (!item.isRepo) return false;
      } else if (pType !== 'ALL' && item.productType !== pType) {
        return false;
      }
      if (searchQ && !`${item.brand} ${item.model}`.toLowerCase().includes(searchQ)) return false;
      const price = Number(item.basePrice) || 0;
      if (priceRangeVal !== 'ALL' && !(item.isPreOrder && price <= 0) && (price < minPrice || price > maxPrice)) return false;
      if (selectedRamRom !== 'ALL' && extractRamRom(item.model, item.brand) !== selectedRamRom) return false;
      return true;
    })
    .sort((a, b) => {
      const rankOf = (x) => {
        if ((x.branchAvailable || 0) > 0) return x.isRepo ? 1 : 0;
        if (x.isPreOrder) return 3;
        return 2;
      };
      const aRank = rankOf(a);
      const bRank = rankOf(b);
      if (aRank !== bRank) return aRank - bRank;
      const diff = (Number(a.basePrice) || 0) - (Number(b.basePrice) || 0);
      return (asc ? diff : -diff) || a.model.localeCompare(b.model);
    });

  const localAvailCount = filtered.filter((x) => (x.branchAvailable || 0) > 0 && !x.isRepo).length;
  const repoCount = filtered.filter((x) => x.isRepo).length;
  const repoUnitsTotal = filtered
    .filter((x) => x.isRepo)
    .reduce((s, x) => s + Math.max(1, Number(x.repoUnitCount) || Number(x.branchAvailable) || 1), 0);
  const preOrderCount = filtered.filter((x) => x.isPreOrder).length;
  const otherAvailCount = filtered.filter((x) => (x.branchAvailable || 0) <= 0 && !x.isPreOrder && !x.isRepo).length;
  const metaParts = [`${branch.name} Branch`];
  if (otherAvailCount > 0 || preOrderCount > 0 || repoCount > 0) {
    metaParts.push(`${fmtNum(localAvailCount)} in stock`);
    if (repoCount > 0) {
      metaParts.push(repoUnitsTotal > repoCount ? `${fmtNum(repoCount)} repo (${fmtNum(repoUnitsTotal)} units)` : `${fmtNum(repoCount)} repo`);
    }
    if (otherAvailCount > 0) metaParts.push(`${fmtNum(otherAvailCount)} at other branches`);
    if (preOrderCount > 0) metaParts.push(`${fmtNum(preOrderCount)} pre-order`);
  } else {
    metaParts.push(`${fmtNum(filtered.length)} available model(s)`);
  }
  document.getElementById('pubCatalogMeta').textContent = metaParts.join(' • ');

  const brandNewItems = filtered.filter((x) => !x.isRepo);
  const repoItems = filtered.filter((x) => x.isRepo);

  const groups = new Map();
  for (const item of brandNewItems) {
    const b = item.brand || 'Other';
    if (!groups.has(b)) groups.set(b, []);
    groups.get(b).push(item);
  }
  const sortedGroups = Array.from(groups.entries()).sort((a, b) => {
    const ra = BRAND_ORDER.indexOf(a[0].toLowerCase());
    const rb = BRAND_ORDER.indexOf(b[0].toLowerCase());
    const oa = ra < 0 ? BRAND_ORDER.length : ra;
    const ob = rb < 0 ? BRAND_ORDER.length : rb;
    return oa - ob || a[0].localeCompare(b[0]);
  });

  const strip = document.getElementById('pubBrandStrip');
  const grid = document.getElementById('pubCatalogGrid');

  if (!filtered.length) {
    strip.classList.add('hidden');
    grid.className = 'shopee-grid';
    grid.innerHTML = '<div class="muted small">No available units match this filter in this branch.</div>';
    return;
  }

  if (isRepoType) {
    pubState.selectedBrand = 'REPO';
  } else if (pubState.selectedBrand === 'REPO' && repoItems.length === 0) {
    pubState.selectedBrand = 'ALL';
  } else if (pubState.selectedBrand !== 'ALL' && pubState.selectedBrand !== 'REPO' && !groups.has(pubState.selectedBrand)) {
    pubState.selectedBrand = 'ALL';
  }
  const activeBrand = pubState.selectedBrand;

  strip.classList.remove('hidden');
  strip.innerHTML = isRepoType
    ? `<button type="button" class="shopee-brand-chip active" data-brand="REPO" style="border-color:#f97316;color:#fff;background:#c2410c;">🟠 Repo Units (${fmtNum(repoItems.length)})</button>`
    : [
        `<button type="button" class="shopee-brand-chip ${activeBrand === 'ALL' ? 'active' : ''}" data-brand="ALL">All (${fmtNum(filtered.length)})</button>`,
        ...(repoItems.length > 0
          ? [`<button type="button" class="shopee-brand-chip ${activeBrand === 'REPO' ? 'active' : ''}" data-brand="REPO" style="border-color:#f97316;color:${activeBrand === 'REPO' ? '#fff' : '#fdba74'};background:${activeBrand === 'REPO' ? '#c2410c' : 'rgba(124,45,18,0.45)'};">🟠 Repo Units (${fmtNum(repoItems.length)})</button>`]
          : []),
        ...sortedGroups.map(([b, list]) => {
          const t = BRAND_THEMES[b.toLowerCase()] || { label: b };
          return `<button type="button" class="shopee-brand-chip ${activeBrand === b ? 'active' : ''}" data-brand="${b}">${t.label} (${fmtNum(list.length)})</button>`;
        }),
      ].join('');
  strip.querySelectorAll('.shopee-brand-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      pubState.selectedBrand = chip.dataset.brand;
      renderPublicCatalog();
    });
  });

  const cashPct = branch.cash_discount_pct ?? (/bonifacio/i.test(branch.name) ? 3 : 5);
  const renderPubCardHtml = (item) => {
    const theme = BRAND_THEMES[(item.brand || '').toLowerCase()] || { label: item.brand || '', accent: '#e7c55f' };
    const mo4 = calc4MoAmortization(item.basePrice, installmentRates);
    const cardImg = item.imageUrl || resolvePubFallbackPhoto(item);
    const imgHtml = `<img src="${cardImg}" alt="${item.name}" loading="lazy" />`;
    const installBanner = mo4 > 0
      ? `<div class="shopee-badge-installment"><span>4-Mo Est</span><span>${fmtCurrency(mo4)}/mo</span></div>`
      : '';
    const isComp = pubState.compareIds.includes(item.productId);
    const isLocal = (item.branchAvailable || 0) > 0;
    const isPreOrder = Boolean(item.isPreOrder);
    const isRepo = Boolean(item.isRepo);
    const otherList = Array.isArray(item.otherBranches) ? item.otherBranches : [];
    const localQty = Number(item.branchAvailable) || 0;
    const otherQty = Number(item.otherBranchAvailable) || Number(item.repoUnitCount) || 1;
    const repoBadgeText = isLocal
      ? (localQty > 1 ? `Repo • ${localQty} Avail` : 'Repo • 1 Left')
      : (otherQty > 1 ? `Repo • ${otherQty} @ ${otherList.join('/')}` : `Repo @ ${otherList.join(' / ')}`);
    const availBadgeHtml = isPreOrder
      ? `<span class="shopee-badge-avail" style="background:#3b0764;color:#e9d5ff;border-color:#a855f7;box-shadow:0 2px 6px rgba(0,0,0,0.45);">Pre-Order</span>`
      : isRepo
        ? `<span class="shopee-badge-avail" style="background:#7c2d12;color:#fed7aa;border-color:#f97316;box-shadow:0 2px 6px rgba(0,0,0,0.45);">${repoBadgeText}</span>`
        : isLocal
          ? `<span class="shopee-badge-avail" style="background:rgba(21,25,31,0.92);">Available</span>`
          : `<span class="shopee-badge-avail" style="background:#15191f;color:#fbbf24;border-color:#fbbf24;box-shadow:0 2px 6px rgba(0,0,0,0.45);">At ${otherList.join(' / ')}</span>`;
    const hasPrice = Number(item.basePrice) > 0;
    let priceBlockHtml;
    if (!hasPrice) {
      priceBlockHtml = `
        <div class="shopee-price-row">
          <span class="shopee-price-main" style="color:#e9d5ff;">Pre-Order</span>
        </div>
        <div class="shopee-srp-sub">
          <span>Price TBA</span>
          <span style="color:#c084fc;">View Photos ›</span>
        </div>`;
    } else if (isRepo) {
      const anchorNewSrp = Number(item.newSrp) || 0;
      const anchorRefSrp = anchorNewSrp > 0 ? anchorNewSrp : (Number(item.origSrp) || 0);
      const hasAnchor = anchorRefSrp > (Number(item.cashPrice) || 0);
      const anchorLabel = anchorNewSrp > 0 ? 'Brand New SRP' : 'Orig. SRP';
      const cashSavings = hasAnchor ? Math.max(0, Math.round(anchorRefSrp - (Number(item.cashPrice) || 0))) : 0;
      const minDp = suggestedDownPayment(item.basePrice);
      const hasRange = Number(item.maxCashPrice) > Number(item.cashPrice) || Number(item.maxBasePrice) > Number(item.basePrice);
      const hasSrpRange = Number(item.maxBasePrice) > Number(item.basePrice);
      priceBlockHtml = `
        ${hasAnchor ? `<div class="repo-new-srp-row"><span>${anchorLabel}</span><s>${fmtCurrency(anchorRefSrp)}</s></div>` : ''}
        <div class="shopee-price-row">
          <span class="shopee-price-main">${hasRange ? '<span style="font-size:10px;font-weight:700;color:var(--muted);margin-right:3px;">From</span>' : ''}${fmtCurrency(item.cashPrice)}</span>
          ${cashSavings > 0
            ? `<span class="shopee-save-pill">SAVE ${fmtCurrency(cashSavings)}</span>`
            : `<span class="shopee-discount-pill">-${cashPct}% Cash</span>`}
        </div>
        <div class="shopee-srp-sub">
          <span>Repo SRP ${fmtCurrency(item.basePrice)}${hasSrpRange ? `–${fmtCurrency(item.maxBasePrice)}` : ''}${minDp > 0 ? ` • DP ${fmtCurrency(minDp)}` : ''}</span>
          <span style="color:var(--gold);">Installment ›</span>
        </div>
        <div class="repo-trust-line">✓ Checked &amp; Tested</div>`;
    } else {
      priceBlockHtml = `
        <div class="shopee-price-row">
          <span class="shopee-price-main">${fmtCurrency(item.cashPrice)}</span>
          <span class="shopee-discount-pill">-${cashPct}% Cash</span>
        </div>
        <div class="shopee-srp-sub">
          <span>SRP ${fmtCurrency(item.basePrice)}</span>
          <span style="color:var(--gold);">${isPreOrder ? 'Pre-Order ›' : 'Installment ›'}</span>
        </div>`;
    }
    return `
      <div class="shopee-card" data-calc-id="${item.productId}">
        <div class="shopee-thumb">
          ${imgHtml}
          <span class="shopee-badge-brand" style="color:${theme.accent};">${theme.label}</span>
          ${availBadgeHtml}
          ${installBanner}
        </div>
        <div class="shopee-body">
          <div class="shopee-title"><span class="logo-branch-pill"><img src="../ab-logo-square.png" alt="Logo" class="shopee-mall-logo" /><span>${branch.name}</span></span>${item.model}</div>
          <div>
            ${priceBlockHtml}
            <button type="button" class="shopee-compare-btn ${isComp ? 'selected' : ''}" data-compare-id="${item.productId}">
              ${isComp ? '✓ In Compare' : '+ Compare'}
            </button>
          </div>
        </div>
      </div>
    `;
  };

  if (activeBrand === 'ALL' && brandNewItems.length > 0 && repoItems.length > 0) {
    grid.className = 'catalog-split-sections';
    grid.innerHTML = `
      <div>
        <div class="catalog-section-head"><span>🆕 BRAND NEW</span><span>${fmtNum(brandNewItems.length)} model(s)</span></div>
        <div class="shopee-grid">${brandNewItems.map(renderPubCardHtml).join('')}</div>
      </div>
      <div>
        <div class="catalog-section-head repo"><span>🟠 REPO UNITS</span><span>${(() => { const repoSectionUnits = repoItems.reduce((s, x) => s + Math.max(1, Number(x.repoUnitCount) || Number(x.branchAvailable) || 1), 0); return `${fmtNum(repoItems.length)} model(s)${repoSectionUnits > repoItems.length ? ` • ${fmtNum(repoSectionUnits)} unit(s)` : ''}`; })()}</span></div>
        <div class="shopee-grid">${repoItems.map(renderPubCardHtml).join('')}</div>
      </div>
    `;
  } else {
    const displayItems = (activeBrand === 'REPO' || isRepoType)
      ? repoItems
      : activeBrand === 'ALL'
        ? brandNewItems
        : (groups.get(activeBrand) || []);
    grid.className = 'shopee-grid';
    grid.innerHTML = displayItems.map(renderPubCardHtml).join('');
  }

  grid.querySelectorAll('.shopee-compare-btn[data-compare-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleCompareProduct(btn.dataset.compareId);
    });
  });

  grid.querySelectorAll('.shopee-card[data-calc-id]').forEach((card) => {
    card.addEventListener('click', () => {
      const item = catalog.find((c) => c.productId === card.dataset.calcId);
      if (item) openCustomerCalcModal(item, branch, installmentRates);
    });
  });
  renderCompareBar();
}

function parseRamRomScore(modelStr, brandStr) {
  const s = String(modelStr || '');
  const slashMatch = s.match(/\b(\d{1,2})\s*\/\s*(\d{2,4})\s*(?:gb)?\b/i);
  if (slashMatch) {
    const ram = Number(slashMatch[1]) || 0;
    const rom = Number(slashMatch[2]) || 0;
    return { label: `${ram}/${rom}GB`, ram, rom, score: ram * 10000 + rom };
  }
  const isApple = /\b(iphone|ipad|apple)\b/i.test(s) || /^apple$/i.test(String(brandStr || '').trim());
  if (isApple) {
    const ram = detectAppleRam(s);
    const romMatch = s.match(/\b(32|64|128|256|512|1024)\s*(?:gb)?\b/i);
    const rom = romMatch ? Number(romMatch[1]) || 0 : 0;
    const label = ram && rom ? `${ram}/${rom}GB` : ram ? `${ram}GB RAM` : rom ? `${rom}GB` : '—';
    return { label, ram, rom, score: ram * 10000 + rom };
  }
  const romMatch = s.match(/\b(32|64|128|256|512|1024)\s*gb\b/i);
  if (romMatch) {
    const rom = Number(romMatch[1]) || 0;
    return { label: `${rom}GB`, ram: 0, rom, score: rom };
  }
  return { label: '—', ram: 0, rom: 0, score: 0 };
}

function getLowestMonthlyPlan(srp, rates) {
  if (!srp || srp <= 0 || !Array.isArray(rates) || !rates.length) return null;
  const dp = suggestedDownPayment(srp);
  if (dp >= srp) return null;
  let best = null;
  for (const r of rates) {
    const plan = computeInstallmentPlan(srp, dp, Number(r.months), Number(r.monthly_rate));
    if (!best || plan.monthlyAmortization < best.monthlyAmortization) {
      best = plan;
    }
  }
  return best;
}

function toggleCompareProduct(productId) {
  const idx = pubState.compareIds.indexOf(productId);
  if (idx >= 0) {
    pubState.compareIds.splice(idx, 1);
  } else {
    if (pubState.compareIds.length >= 3) {
      alert('You can compare up to 3 products at a time. Remove one first.');
      return;
    }
    pubState.compareIds.push(productId);
  }
  renderPublicCatalog();
}

function renderCompareBar() {
  const bar = document.getElementById('pubCompareBar');
  const itemsWrap = document.getElementById('pubCompareItems');
  const openBtn = document.getElementById('pubCompareOpenBtn');
  if (!bar || !itemsWrap || !openBtn) return;

  const catalog = pubState.data?.catalog || [];
  pubState.compareIds = pubState.compareIds.filter((id) => catalog.some((c) => c.productId === id));
  const count = pubState.compareIds.length;
  bar.classList.toggle('hidden', count === 0);
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('has-compare-bar', count > 0);
  }

  itemsWrap.innerHTML = pubState.compareIds
    .map((id) => {
      const it = catalog.find((c) => c.productId === id);
      if (!it) return '';
      return `<span class="pub-compare-chip"><span class="pub-compare-chip-label">${it.model}</span><button type="button" data-remove-compare="${id}" aria-label="Remove">✕</button></span>`;
    })
    .join('');

  itemsWrap.querySelectorAll('[data-remove-compare]').forEach((b) => {
    b.addEventListener('click', () => toggleCompareProduct(b.dataset.removeCompare));
  });

  openBtn.textContent = `Compare (${count})`;
  openBtn.disabled = count < 2;
  openBtn.style.opacity = count < 2 ? '0.55' : '1';
}

function openCompareModal() {
  if (pubState.compareIds.length < 2 || !pubState.data) return;
  const { branch, catalog, installmentRates } = pubState.data;
  const items = pubState.compareIds
    .map((id) => catalog.find((c) => c.productId === id))
    .filter(Boolean);
  if (items.length < 2) return;

  const enriched = items.map((it) => {
    const spec = parseRamRomScore(it.model, it.brand);
    const lowestPlan = getLowestMonthlyPlan(it.basePrice, installmentRates);
    return {
      item: it,
      spec,
      cashPrice: Number(it.cashPrice) || 0,
      lowestMonthly: lowestPlan ? lowestPlan.monthlyAmortization : Infinity,
      lowestMonths: lowestPlan ? lowestPlan.months : 0,
      minDp: suggestedDownPayment(it.basePrice),
    };
  });

  const bestSpecScore = Math.max(...enriched.map((e) => e.spec.score));
  const bestCashPrice = Math.min(...enriched.map((e) => e.cashPrice));
  const bestMonthly = Math.min(...enriched.map((e) => e.lowestMonthly));

  const wrap = document.getElementById('pubCompareTableWrap');
  wrap.innerHTML = `
    <div class="compare-swipe-hint ${enriched.length > 2 ? 'show-mobile' : ''}">← Swipe sideways to compare all ${enriched.length} units →</div>
    <div class="compare-grid cols-${enriched.length}" style="--cmp-cols:${enriched.length};">
      ${enriched
        .map((e) => {
          const it = e.item;
          const winSpec = bestSpecScore > 0 && e.spec.score === bestSpecScore;
          const winCash = bestCashPrice > 0 && e.cashPrice === bestCashPrice;
          const winMonthly = Number.isFinite(bestMonthly) && e.lowestMonthly === bestMonthly;
          const cmpImg = it.imageUrl || resolvePubFallbackPhoto(it);
          const imgHtml = `<img src="${cmpImg}" alt="${it.model}" />`;
          return `
            <div class="compare-col">
              <button type="button" class="compare-remove-col-btn" data-cmp-drop="${it.productId}" title="Remove from compare" aria-label="Remove">✕</button>
              <div class="compare-photo">${imgHtml}</div>
              <div>
                <div style="font-size:10px;font-weight:800;color:var(--gold);">${it.brand}</div>
                <div style="font-size:12px;font-weight:800;color:var(--text);line-height:1.25;">${it.model}</div>
              </div>
              <div class="compare-metric">
                <div class="compare-metric-label">RAM / ROM</div>
                <div class="compare-metric-val">${e.spec.label}</div>
                ${winSpec ? `<span class="compare-win-badge">🏆 Best RAM/ROM</span>` : ''}
              </div>
              <div class="compare-metric">
                <div class="compare-metric-label">Cash Price</div>
                <div class="compare-metric-val" style="color:var(--green);">${it.isRepo && (Number(it.maxCashPrice) > Number(it.cashPrice) || Number(it.maxBasePrice) > Number(it.basePrice)) ? `From ${fmtCurrency(e.cashPrice)}` : fmtCurrency(e.cashPrice)}</div>
                <div class="small muted">${it.isRepo ? 'Repo SRP' : 'SRP'} ${fmtCurrency(it.basePrice)}${it.isRepo && Number(it.maxBasePrice) > Number(it.basePrice) ? `–${fmtCurrency(it.maxBasePrice)}` : ''}</div>
                ${(() => {
                  if (!it.isRepo) return '';
                  const totalAvail = Math.max(1, Number(it.repoUnitCount) || Number(it.branchAvailable) || 1);
                  const qtyLine = totalAvail > 1
                    ? `<div class="small" style="color:#fed7aa;font-weight:700;">${Number(it.branchAvailable) > 0 ? `${it.branchAvailable} avail at ${branch.name}` : `${totalAvail} avail`}</div>`
                    : '';
                  const aNew = Number(it.newSrp) || 0;
                  const aRef = aNew > 0 ? aNew : (Number(it.origSrp) || 0);
                  const saveLine = aRef > e.cashPrice
                    ? `<div class="small" style="color:#fdba74;font-weight:700;">${aNew > 0 ? 'New SRP' : 'Orig.'} <s>${fmtCurrency(aRef)}</s> • SAVE ${fmtCurrency(Math.round(aRef - e.cashPrice))}</div>`
                    : '';
                  return `${qtyLine}${saveLine}`;
                })()}
                ${winCash ? `<span class="compare-win-badge">🏆 Best Cash Price</span>` : ''}
              </div>
              <div class="compare-metric">
                <div class="compare-metric-label">Lowest Monthly</div>
                <div class="compare-metric-val" style="color:var(--gold-bright);">
                  ${Number.isFinite(e.lowestMonthly) ? `${fmtCurrency(e.lowestMonthly)}/mo` : '—'}
                </div>
                <div class="small muted">${e.lowestMonths ? `${e.lowestMonths} mos • DP ${fmtCurrency(e.minDp)}` : ''}</div>
                ${winMonthly ? `<span class="compare-win-badge">🏆 Lowest Monthly</span>` : ''}
              </div>
              <button type="button" class="secondary compare-open-terms-btn" data-id="${it.productId}" style="margin-top:auto;padding:7px 6px;font-size:11px;border-color:var(--gold);color:var(--gold-bright);">Installment Terms ›</button>
            </div>
          `;
        })
        .join('')}
    </div>
  `;

  wrap.querySelectorAll('.compare-remove-col-btn[data-cmp-drop]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleCompareProduct(btn.dataset.cmpDrop);
      if (pubState.compareIds.length >= 2) openCompareModal();
      else document.getElementById('pubCompareModal').classList.add('hidden');
    });
  });

  wrap.querySelectorAll('.compare-open-terms-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('pubCompareModal').classList.add('hidden');
      const it = catalog.find((c) => c.productId === btn.dataset.id);
      if (it) openCustomerCalcModal(it, branch, installmentRates);
    });
  });

  document.getElementById('pubCompareModal').classList.remove('hidden');
}

document.getElementById('pubCompareClearBtn')?.addEventListener('click', () => {
  pubState.compareIds = [];
  renderPublicCatalog();
});
document.getElementById('pubCompareOpenBtn')?.addEventListener('click', openCompareModal);
document.getElementById('closeCompareModalBtn')?.addEventListener('click', () => {
  document.getElementById('pubCompareModal').classList.add('hidden');
});
document.getElementById('pubCompareModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'pubCompareModal') {
    document.getElementById('pubCompareModal').classList.add('hidden');
  }
});

// Installment & Cash Calculator Modal + Photo Lightbox
const calcModalState = { item: null, branch: null, rates: [], photos: [], photoIdx: 0, selectedMonths: null };

function computeInstallmentPlan(srp, dp, months, monthlyRate) {
  const balance = Math.max(0, srp - dp);
  const rawMonthly = (balance + balance * monthlyRate * months) / months;
  const monthlyAmortization = Math.ceil((rawMonthly - 1e-9) / 5) * 5;
  const rebate = Math.round(monthlyAmortization * 0.025);
  const onTimePayment = monthlyAmortization - rebate;
  const totalInstallments = monthlyAmortization * months;
  const totalContractPrice = dp + totalInstallments;
  const totalWithRebates = dp + onTimePayment * months;
  return { months, dp, monthlyAmortization, onTimePayment, totalContractPrice, totalWithRebates };
}

function renderCalcModalPhoto() {
  const img = document.getElementById('calcModalImg');
  const noImg = document.getElementById('calcModalNoImg');
  const zoomBtn = document.getElementById('calcZoomBtn');
  const nav = document.getElementById('calcPhotoNav');
  const count = document.getElementById('calcPhotoCount');
  const photos = calcModalState.photos?.length
    ? calcModalState.photos
    : (calcModalState.item ? [resolvePubFallbackPhoto(calcModalState.item)] : []);
  if (!photos.length) {
    img.classList.add('hidden');
    img.removeAttribute('src');
    noImg.innerHTML = '📱';
    noImg.classList.remove('hidden');
    zoomBtn.classList.add('hidden');
    nav.classList.add('hidden');
    return;
  }
  noImg.classList.add('hidden');
  img.classList.remove('hidden');
  zoomBtn.classList.remove('hidden');
  img.src = photos[calcModalState.photoIdx];
  if (photos.length > 1) {
    nav.classList.remove('hidden');
    count.textContent = `${calcModalState.photoIdx + 1} / ${photos.length}`;
  } else {
    nav.classList.add('hidden');
  }
}

function buildCatalogInquiryText(item, branch, plan) {
  const bName = branch?.name || 'AB-Gadgetz';
  const fullModel = `${item?.brand ? `${item.brand} ` : ''}${item?.model || ''}`.trim();
  if (plan && Number(item?.basePrice) > 0) {
    return `Hi AB-Gadgetz ${bName} Branch! I'd like to inquire/reserve ${fullModel} — Cash: ${fmtCurrency(item.cashPrice)} | Installment: ${plan.months} mos at ${fmtCurrency(plan.monthlyAmortization)}/mo (On-time: ${fmtCurrency(plan.onTimePayment)}/mo, DP: ${fmtCurrency(plan.dp)}).`;
  }
  return `Hi AB-Gadgetz ${bName} Branch! I'd like to inquire about ${fullModel}${Number(item?.cashPrice) > 0 ? ` (${fmtCurrency(item.cashPrice)} Cash)` : ' (Pre-Order)'}.`;
}

function buildCatalogCustomInquiryText(branch, srp, cashPrice, plan) {
  const bName = branch?.name || 'AB-Gadgetz';
  if (plan && Number(srp) > 0) {
    return `Hi AB-Gadgetz ${bName} Branch! Checking installment for unit price ${fmtCurrency(srp)} (Cash: ${fmtCurrency(cashPrice)}) — ${plan.months} mos at ${fmtCurrency(plan.monthlyAmortization)}/mo (On-time: ${fmtCurrency(plan.onTimePayment)}/mo, DP: ${fmtCurrency(plan.dp)}).`;
  }
  return `Hi AB-Gadgetz ${bName} Branch! I'd like to inquire about available units & installment options.`;
}

function getBranchInquiryLinks(message) {
  const branch = pubState.data?.branch || calcModalState.branch || {};
  const mc = typeof ABMathCore !== 'undefined' ? ABMathCore : null;
  if (mc?.buildBranchInquiryLinks) {
    return mc.buildBranchInquiryLinks({
      branch,
      message,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    });
  }
  const msg = String(message || '').trim();
  return {
    hasPhone: false,
    hasMessenger: false,
    displayPhone: '',
    callHref: '',
    smsHref: `sms:?body=${encodeURIComponent(msg)}`,
    messengerHref: '',
    baseMessenger: '',
    message: msg,
  };
}

function escPubAttr(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderPubBranchContactBar() {
  const bar = document.getElementById('pubBranchContactBar');
  const branch = pubState.data?.branch;
  if (!bar || !branch) return;
  const greeting = `Hi AB-Gadgetz ${branch.name} Branch! I'd like to inquire about an available unit.`;
  const links = getBranchInquiryLinks(greeting);
  if (!links.hasPhone && !links.hasMessenger) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }
  bar.classList.remove('hidden');
  bar.innerHTML = `
    <span class="small muted" style="font-weight:700;">Contact ${escPubAttr(branch.name)}${links.displayPhone ? ` (${escPubAttr(links.displayPhone)})` : ''}:</span>
    ${links.hasPhone ? `<a href="${escPubAttr(links.callHref)}" class="pub-contact-pill call">📞 Call Branch</a>` : ''}
    ${links.hasPhone ? `<a href="${escPubAttr(links.smsHref)}" class="pub-contact-pill sms">💬 Text Branch</a>` : ''}
    ${links.hasMessenger ? `<a href="${escPubAttr(links.messengerHref)}" target="_blank" rel="noopener noreferrer" class="pub-contact-pill messenger">💬 Messenger</a>` : ''}
  `;
}

function renderInquiryBarEl(bar, { msg, shareTitle }) {
  if (!bar) return;
  const links = getBranchInquiryLinks(msg);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const copyIdleLabel = links.hasMessenger ? '📋 Copy Inquiry' : '📋 Copy for Messenger';
  bar.classList.remove('hidden');
  bar.innerHTML = `
    ${links.hasPhone ? `<a href="${escPubAttr(links.callHref)}" class="secondary pub-inq-btn call">📞 Call Branch</a>` : ''}
    <a href="${escPubAttr(links.smsHref)}" class="secondary pub-inq-btn sms">💬 SMS Branch</a>
    ${links.hasMessenger ? `<a href="${escPubAttr(links.messengerHref)}" target="_blank" rel="noopener noreferrer" class="secondary pub-inq-btn messenger" data-inq-messenger="1">💬 Messenger</a>` : ''}
    <button type="button" class="secondary pub-inq-btn copy" data-inq-copy="1">${copyIdleLabel}</button>
    ${canShare ? `<button type="button" class="secondary pub-inq-btn share" data-inq-share="1">📤 Share</button>` : ''}
  `;
  bar.querySelector('[data-inq-messenger]')?.addEventListener('click', () => {
    try { navigator.clipboard?.writeText(msg).catch(() => {}); } catch {}
  });
  bar.querySelector('[data-inq-copy]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(msg);
      btn.textContent = links.hasMessenger ? '✓ Copied! Ready to paste' : '✓ Copied! Paste in Messenger';
      setTimeout(() => { btn.textContent = copyIdleLabel; }, 2200);
    } catch {
      window.prompt('Copy inquiry message:', msg);
    }
  });
  bar.querySelector('[data-inq-share]')?.addEventListener('click', () => {
    navigator.share({ title: shareTitle || 'AB-Gadgetz Inquiry', text: msg }).catch(() => {});
  });
}

function renderCalcInquiryBar(plan) {
  const bar = document.getElementById('calcInquiryBar');
  const item = calcModalState.item;
  const branch = pubState.data?.branch || calcModalState.branch;
  if (!bar || !item) return;
  const msg = buildCatalogInquiryText(item, branch, plan);
  renderInquiryBarEl(bar, { msg, shareTitle: `${item.brand || ''} ${item.model || ''}`.trim() });
}

function renderCalcBreakdown(plan) {
  const box = document.getElementById('calcBreakdownBox');
  if (!plan) {
    box.classList.add('hidden');
    box.innerHTML = '';
    renderCalcInquiryBar(null);
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div style="font-weight:700;color:var(--gold-bright);margin-bottom:8px;">${plan.months}-Month Summary</div>
    <div class="calc-bd-row"><span>Down Payment</span><strong>${fmtCurrency(plan.dp)}</strong></div>
    <div class="calc-bd-row"><span>Monthly Payment</span><strong>${fmtCurrency(plan.monthlyAmortization)} / mo</strong></div>
    <div class="calc-bd-row"><span>On-Time Payment (2.5% Rebate)</span><strong style="color:var(--green);">${fmtCurrency(plan.onTimePayment)} / mo</strong></div>
    <div class="calc-bd-row" style="border-top:1px solid rgba(255,255,255,0.1);padding-top:6px;margin-top:4px;">
      <span>Total Contract Price</span><strong>${fmtCurrency(plan.totalContractPrice)}</strong>
    </div>
    <div class="calc-bd-row">
      <span>Total if Paid On Time</span><strong style="color:var(--gold-bright);">${fmtCurrency(plan.totalWithRebates)}</strong>
    </div>
  `;
  renderCalcInquiryBar(plan);
}

function parseCommaNum(val) {
  const cleaned = String(val || '').replace(/[^\d]/g, '');
  return cleaned === '' ? NaN : Number(cleaned);
}

function formatCommaInput(el) {
  const cleaned = String(el.value || '').replace(/[^\d]/g, '');
  el.value = cleaned === '' ? '' : Number(cleaned).toLocaleString('en-PH');
  return cleaned === '' ? NaN : Number(cleaned);
}

function renderCalcTerms() {
  const item = calcModalState.item;
  const grid = document.getElementById('calcTermsGrid');
  const errEl = document.getElementById('calcDpError');
  const dpInput = document.getElementById('calcDpInput');
  if (!item) return;

  const srp = Number(item.basePrice) || 0;
  const minDp = suggestedDownPayment(srp);
  const dpVal = parseCommaNum(dpInput.value);
  if (!Number.isFinite(dpVal) || dpVal < minDp || dpVal >= srp) {
    errEl.textContent = srp > 0
      ? `Enter a down payment between ${fmtCurrency(minDp)} and ${fmtCurrency(Math.max(minDp, srp - 1))}.`
      : 'Pricing unavailable for this unit.';
    errEl.classList.remove('hidden');
    grid.innerHTML = '';
    renderCalcBreakdown(null);
    return;
  }
  errEl.classList.add('hidden');
  const rates = (calcModalState.rates || []).slice().sort((a, b) => a.months - b.months);
  if (!calcModalState.selectedMonths || !rates.some((r) => r.months === calcModalState.selectedMonths)) {
    calcModalState.selectedMonths = rates[0]?.months || 4;
  }
  const plans = rates.map((r) => computeInstallmentPlan(srp, dpVal, r.months, Number(r.monthly_rate) || 0));
  grid.innerHTML = plans
    .map((p) => {
      const active = p.months === calcModalState.selectedMonths;
      return `
        <button type="button" class="calc-term-card ${active ? 'active' : ''}" data-months="${p.months}">
          <div class="calc-term-badge">${p.months} Months</div>
          <div style="font-size:1.15rem;font-weight:800;color:var(--gold-bright);">${fmtCurrency(p.monthlyAmortization)}<span style="font-size:0.75rem;font-weight:500;color:var(--muted);">/mo</span></div>
          <div style="font-size:0.78rem;color:var(--green);margin-top:3px;">On-time: ${fmtCurrency(p.onTimePayment)}/mo</div>
        </button>
      `;
    })
    .join('');
  grid.querySelectorAll('.calc-term-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      calcModalState.selectedMonths = Number(btn.dataset.months);
      renderCalcTerms();
    });
  });
  renderCalcBreakdown(plans.find((p) => p.months === calcModalState.selectedMonths) || plans[0]);
}

function openCustomerCalcModal(item, branch, installmentRates) {
  const modal = document.getElementById('customerCalcModal');
  const srp = Number(item.basePrice) || 0;
  const minDp = suggestedDownPayment(srp);
  const cashDiscountPct = branch.cash_discount_pct ?? (/bonifacio/i.test(branch.name) ? 3 : 5);
  calcModalState.item = { ...item };
  calcModalState.branch = branch;
  calcModalState.rates = installmentRates || [];
  calcModalState.photos = Array.isArray(item.imageUrls) && item.imageUrls.length
    ? item.imageUrls
    : (item.imageUrl ? [item.imageUrl] : []);
  calcModalState.photoIdx = 0;
  calcModalState.selectedMonths = 4;

  document.getElementById('calcModalTitle').textContent = `${item.brand ? item.brand + ' ' : ''}${item.model}`;
  const subEl = document.getElementById('calcModalSub');
  const otherList = Array.isArray(item.otherBranches) ? item.otherBranches : [];
  if (item.isPreOrder) {
    subEl.textContent = `Pre-Order • Inquire at ${branch.name} Branch`;
    subEl.style.color = '#e9d5ff';
  } else if (item.isRepo) {
    const localQty = Number(item.branchAvailable) || 0;
    const otherQty = Number(item.otherBranchAvailable) || 0;
    const totalQty = Number(item.repoUnitCount) || Math.max(1, localQty + otherQty);
    if (localQty > 0) {
      subEl.textContent = `${localQty > 1 ? `${localQty} Repo Units` : 'Repo Unit'} • Available at ${branch.name} Branch${otherQty > 0 && otherList.length ? ` (+${otherQty} at ${otherList.join(' & ')})` : ''}`;
    } else {
      subEl.textContent = `${totalQty > 1 ? `${totalQty} Repo Units` : 'Repo Unit'} • Located at AB-Gadgetz ${otherList.join(' & ')}`;
    }
    subEl.style.color = '#fdba74';
  } else if ((item.branchAvailable || 0) <= 0 && otherList.length) {
    subEl.textContent = `Out of stock in ${branch.name} • Available at AB-Gadgetz ${otherList.join(' & ')}`;
    subEl.style.color = '#fbbf24';
  } else {
    subEl.textContent = `${branch.name} • Available`;
    subEl.style.color = '';
  }
  const calcSrpEl = document.getElementById('calcSrpText');
  const calcCashEl = document.getElementById('calcCashText');
  const calcMinDpEl = document.getElementById('calcMinDpText');
  const dpInput = document.getElementById('calcDpInput');

  const applyCalcItemPricing = (activeSrp, activeCashPrice) => {
    const activeMinDp = suggestedDownPayment(activeSrp);
    calcModalState.item = { ...item, basePrice: activeSrp, cashPrice: activeCashPrice };
    if (item.isRepo && activeSrp > 0) {
      const anchorNewSrp = Number(item.newSrp) || 0;
      const anchorRefSrp = anchorNewSrp > 0 ? anchorNewSrp : (Number(item.origSrp) || 0);
      const anchorLabel = anchorNewSrp > 0 ? 'Brand New SRP' : 'Orig. SRP';
      const cashSavings = anchorRefSrp > (Number(activeCashPrice) || 0) ? Math.round(anchorRefSrp - (Number(activeCashPrice) || 0)) : 0;
      calcSrpEl.innerHTML = `Repo SRP ${fmtCurrency(activeSrp)}${anchorRefSrp > activeSrp ? ` <span style="font-size:12px;font-weight:600;color:var(--muted);">(${anchorLabel} <s>${fmtCurrency(anchorRefSrp)}</s>)</span>` : ''}`;
      calcCashEl.textContent = cashSavings > 0
        ? `${fmtCurrency(activeCashPrice)} • SAVE ${fmtCurrency(cashSavings)} vs ${anchorNewSrp > 0 ? 'Brand New' : 'Orig.'}`
        : `${fmtCurrency(activeCashPrice)} (${cashDiscountPct}% off)`;
    } else {
      calcSrpEl.textContent = activeSrp > 0 ? fmtCurrency(activeSrp) : 'Price TBA';
      calcCashEl.textContent = activeSrp > 0 ? `${fmtCurrency(activeCashPrice)} (${cashDiscountPct}% off)` : 'Pre-Order';
    }
    calcMinDpEl.textContent = activeSrp > 0 ? `Min DP: ${fmtCurrency(activeMinDp)}` : 'Pre-Order Unit';
    dpInput.value = fmtNum(activeMinDp);
  };

  applyCalcItemPricing(srp, item.cashPrice);

  let tierPicker = document.getElementById('calcRepoTierPicker');
  if (!tierPicker && calcMinDpEl?.parentNode) {
    tierPicker = document.createElement('div');
    tierPicker.id = 'calcRepoTierPicker';
    tierPicker.className = 'repo-tier-picker hidden';
    calcMinDpEl.parentNode.insertBefore(tierPicker, calcMinDpEl.nextSibling);
  }
  if (tierPicker) {
    const rawUnits = item.isRepo && Array.isArray(item.repoUnits) ? item.repoUnits : [];
    const orderedUnits = rawUnits.slice().sort((a, b) => {
      const aLocal = a.repoBranchId === branch.id ? 0 : 1;
      const bLocal = b.repoBranchId === branch.id ? 0 : 1;
      if (aLocal !== bLocal) return aLocal - bLocal;
      return (Number(a.basePrice) || 0) - (Number(b.basePrice) || 0);
    });
    const tierMap = new Map();
    for (const u of orderedUnits) {
      const tk = `${u.repoBranchName || ''}::${u.basePrice}::${u.cashPrice}`;
      if (!tierMap.has(tk)) {
        tierMap.set(tk, {
          isLocal: u.repoBranchId === branch.id,
          branchName: u.repoBranchName || '',
          basePrice: Number(u.basePrice) || 0,
          cashPrice: Number(u.cashPrice) || 0,
          count: 0,
        });
      }
      tierMap.get(tk).count++;
    }
    const tiers = Array.from(tierMap.values());
    const distinctBranches = new Set(tiers.map((t) => t.branchName).filter(Boolean)).size;
    if (tiers.length > 1) {
      tierPicker.innerHTML = tiers.map((t, idx) => {
        const unitLbl = `${t.count} ${t.count === 1 ? 'unit' : 'units'}`;
        const brTag = distinctBranches > 1 && t.branchName ? `${t.branchName} • ` : '';
        return `<button type="button" class="repo-tier-pill ${idx === 0 ? 'active' : ''}" data-tier-idx="${idx}">${brTag}${unitLbl} • ${fmtCurrency(t.basePrice)} SRP</button>`;
      }).join('');
      tierPicker.classList.remove('hidden');
      tierPicker.querySelectorAll('.repo-tier-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = tiers[Number(btn.dataset.tierIdx)];
          if (!picked) return;
          tierPicker.querySelectorAll('.repo-tier-pill').forEach((b) => b.classList.toggle('active', b === btn));
          applyCalcItemPricing(picked.basePrice, picked.cashPrice);
          renderCalcTerms();
        });
      });
    } else {
      tierPicker.innerHTML = '';
      tierPicker.classList.add('hidden');
    }
  }

  renderCalcModalPhoto();
  renderCalcTerms();
  modal.classList.remove('hidden');
}

const lightboxState = { scale: 1, tx: 0, ty: 0, dragging: false, startX: 0, startY: 0, pinchDist: 0, pinchScale: 1 };
function applyLightboxTransform() {
  const wrap = document.getElementById('lightboxMediaWrap');
  const img = document.getElementById('lightboxImg');
  if (lightboxState.scale <= 1) { lightboxState.scale = 1; lightboxState.tx = 0; lightboxState.ty = 0; }
  wrap.style.transform = `translate(${lightboxState.tx}px, ${lightboxState.ty}px) scale(${lightboxState.scale})`;
  img.style.cursor = lightboxState.scale > 1 ? 'grab' : 'zoom-in';
  document.getElementById('lightboxZoomPct').textContent = `${Math.round(lightboxState.scale * 100)}%`;
}
function setLightboxZoom(nextScale) {
  lightboxState.scale = Math.min(4, Math.max(1, nextScale));
  applyLightboxTransform();
}
function renderLightboxPhoto() {
  const photos = calcModalState.photos || [];
  if (!photos.length) return;
  document.getElementById('lightboxImg').src = photos[calcModalState.photoIdx];
  document.getElementById('lightboxCount').textContent = photos.length > 1 ? `Photo ${calcModalState.photoIdx + 1} of ${photos.length}` : '1 photo';
  document.getElementById('lightboxPrev').classList.toggle('hidden', photos.length <= 1);
  document.getElementById('lightboxNext').classList.toggle('hidden', photos.length <= 1);
  lightboxState.scale = 1; lightboxState.tx = 0; lightboxState.ty = 0;
  applyLightboxTransform();
}
function openPhotoLightbox() {
  if (!calcModalState.photos?.length) return;
  const item = calcModalState.item;
  document.getElementById('lightboxTitle').textContent = item ? `${item.brand ? item.brand + ' ' : ''}${item.model}` : 'Photo';
  renderLightboxPhoto();
  document.getElementById('photoLightboxModal').classList.remove('hidden');
}

document.getElementById('closeCalcModalBtn').addEventListener('click', () => document.getElementById('customerCalcModal').classList.add('hidden'));
document.getElementById('customerCalcModal').addEventListener('click', (e) => {
  if (e.target.id === 'customerCalcModal') document.getElementById('customerCalcModal').classList.add('hidden');
});
document.getElementById('calcPrevPhoto').addEventListener('click', () => {
  if (!calcModalState.photos.length) return;
  calcModalState.photoIdx = (calcModalState.photoIdx - 1 + calcModalState.photos.length) % calcModalState.photos.length;
  renderCalcModalPhoto();
});
document.getElementById('calcNextPhoto').addEventListener('click', () => {
  if (!calcModalState.photos.length) return;
  calcModalState.photoIdx = (calcModalState.photoIdx + 1) % calcModalState.photos.length;
  renderCalcModalPhoto();
});
document.getElementById('calcDpInput').addEventListener('input', (e) => {
  formatCommaInput(e.target);
  renderCalcTerms();
});
document.getElementById('calcModalImg').addEventListener('click', openPhotoLightbox);
document.getElementById('calcZoomBtn').addEventListener('click', openPhotoLightbox);
document.getElementById('closeLightboxBtn').addEventListener('click', () => document.getElementById('photoLightboxModal').classList.add('hidden'));
document.getElementById('lightboxZoomIn').addEventListener('click', () => setLightboxZoom(lightboxState.scale + 0.5));
document.getElementById('lightboxZoomOut').addEventListener('click', () => setLightboxZoom(lightboxState.scale - 0.5));
document.getElementById('lightboxZoomReset').addEventListener('click', () => setLightboxZoom(1));
document.getElementById('lightboxPrev').addEventListener('click', (e) => {
  e.stopPropagation();
  calcModalState.photoIdx = (calcModalState.photoIdx - 1 + calcModalState.photos.length) % calcModalState.photos.length;
  renderCalcModalPhoto(); renderLightboxPhoto();
});
document.getElementById('lightboxNext').addEventListener('click', (e) => {
  e.stopPropagation();
  calcModalState.photoIdx = (calcModalState.photoIdx + 1) % calcModalState.photos.length;
  renderCalcModalPhoto(); renderLightboxPhoto();
});
const lbStage = document.getElementById('lightboxStage');
const lbImg = document.getElementById('lightboxImg');
lbStage.addEventListener('click', (e) => { if (e.target === lbStage) document.getElementById('photoLightboxModal').classList.add('hidden'); });
lbImg.addEventListener('dblclick', (e) => { e.preventDefault(); setLightboxZoom(lightboxState.scale > 1.1 ? 1 : 2.2); });
lbStage.addEventListener('wheel', (e) => { e.preventDefault(); setLightboxZoom(lightboxState.scale + (e.deltaY < 0 ? 0.25 : -0.25)); }, { passive: false });
lbImg.addEventListener('mousedown', (e) => {
  if (lightboxState.scale <= 1) return;
  lightboxState.dragging = true; lightboxState.startX = e.clientX - lightboxState.tx; lightboxState.startY = e.clientY - lightboxState.ty;
});
window.addEventListener('mousemove', (e) => {
  if (!lightboxState.dragging) return;
  lightboxState.tx = e.clientX - lightboxState.startX; lightboxState.ty = e.clientY - lightboxState.startY; applyLightboxTransform();
});
window.addEventListener('mouseup', () => { lightboxState.dragging = false; });
let lbSwipeStartX = null;
lbStage.addEventListener('touchstart', (e) => {
  if (e.touches.length === 2) {
    lightboxState.pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    lightboxState.pinchScale = lightboxState.scale; lightboxState.dragging = false; lbSwipeStartX = null;
  } else if (e.touches.length === 1 && lightboxState.scale > 1) {
    lightboxState.dragging = true; lightboxState.startX = e.touches[0].clientX - lightboxState.tx; lightboxState.startY = e.touches[0].clientY - lightboxState.ty; lbSwipeStartX = null;
  } else if (e.touches.length === 1) {
    lbSwipeStartX = e.touches[0].clientX;
  }
}, { passive: true });
lbStage.addEventListener('touchmove', (e) => {
  if (e.touches.length === 2 && lightboxState.pinchDist > 0) {
    e.preventDefault();
    const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    setLightboxZoom(lightboxState.pinchScale * (dist / lightboxState.pinchDist));
  } else if (e.touches.length === 1 && lightboxState.dragging) {
    e.preventDefault();
    lightboxState.tx = e.touches[0].clientX - lightboxState.startX; lightboxState.ty = e.touches[0].clientY - lightboxState.startY; applyLightboxTransform();
  }
}, { passive: false });
lbStage.addEventListener('touchend', (e) => {
  if (lbSwipeStartX !== null && lightboxState.scale <= 1 && calcModalState.photos.length > 1 && e.changedTouches?.length) {
    const dx = e.changedTouches[0].clientX - lbSwipeStartX;
    if (Math.abs(dx) > 40) {
      calcModalState.photoIdx = dx < 0
        ? (calcModalState.photoIdx + 1) % calcModalState.photos.length
        : (calcModalState.photoIdx - 1 + calcModalState.photos.length) % calcModalState.photos.length;
      renderCalcModalPhoto(); renderLightboxPhoto();
    }
  }
  lbSwipeStartX = null; lightboxState.dragging = false; lightboxState.pinchDist = 0;
});

const calcPhotoBoxEl = document.querySelector('.calc-photo-box');
if (calcPhotoBoxEl) {
  let calcSwipeX = null;
  calcPhotoBoxEl.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) calcSwipeX = e.touches[0].clientX;
  }, { passive: true });
  calcPhotoBoxEl.addEventListener('touchend', (e) => {
    if (calcSwipeX !== null && calcModalState.photos.length > 1 && e.changedTouches?.length) {
      const dx = e.changedTouches[0].clientX - calcSwipeX;
      if (Math.abs(dx) > 35) {
        calcModalState.photoIdx = dx < 0
          ? (calcModalState.photoIdx + 1) % calcModalState.photos.length
          : (calcModalState.photoIdx - 1 + calcModalState.photos.length) % calcModalState.photos.length;
        renderCalcModalPhoto();
      }
    }
    calcSwipeX = null;
  });
}

const customCalcState = { selectedMonths: 4 };

function renderCustomCalcResults() {
  const rawSrp = document.getElementById('customSrpInput').value.trim();
  const dpInput = document.getElementById('customDpInput');
  const minDpHint = document.getElementById('customMinDpHint');
  const cashHint = document.getElementById('customCashHint');
  const errEl = document.getElementById('customCalcError');
  const grid = document.getElementById('customTermsGrid');
  const box = document.getElementById('customBreakdownBox');

  const isPreview = rawSrp === '';
  const srp = isPreview ? 10000 : parseCommaNum(rawSrp);

  if (!Number.isFinite(srp) || srp <= 0) {
    minDpHint.textContent = 'Suggested Min DP: —';
    cashHint.textContent = 'Cash Option: —';
    errEl.textContent = 'Enter a valid unit price.';
    errEl.classList.remove('hidden');
    document.getElementById('customInquiryBar')?.classList.add('hidden');
    return;
  }

  const branch = pubState.data?.branch;
  const cashPct = branch ? (branch.cash_discount_pct ?? (/bonifacio/i.test(branch.name) ? 3 : 5)) : 5;
  const cashPrice = Math.round(srp * (1 - cashPct / 100));
  const minDp = suggestedDownPayment(srp);

  dpInput.placeholder = fmtNum(minDp);
  minDpHint.textContent = isPreview
    ? `Example (₱10,000) • Suggested Min DP: ${fmtCurrency(minDp)}`
    : `Suggested Min DP: ${fmtCurrency(minDp)}`;
  cashHint.textContent = `Cash (${cashPct}% off): ${fmtCurrency(cashPrice)}`;

  const rawDp = dpInput.value.trim();
  const dpVal = rawDp === '' ? minDp : parseCommaNum(rawDp);
  if (!Number.isFinite(dpVal) || dpVal < minDp || dpVal >= srp) {
    errEl.textContent = `Down payment must be between ${fmtCurrency(minDp)} and ${fmtCurrency(Math.max(minDp, srp - 1))}.`;
    errEl.classList.remove('hidden');
    document.getElementById('customInquiryBar')?.classList.add('hidden');
    return;
  }
  errEl.classList.add('hidden');

  const rates = (pubState.data?.installmentRates || [
    { months: 4, monthly_rate: 0.09 },
    { months: 6, monthly_rate: 0.08 },
    { months: 9, monthly_rate: 0.067 },
    { months: 12, monthly_rate: 0.056 },
  ]).slice().sort((a, b) => a.months - b.months);

  if (!rates.some((r) => r.months === customCalcState.selectedMonths)) {
    customCalcState.selectedMonths = rates[0]?.months || 4;
  }

  const plans = rates.map((r) => computeInstallmentPlan(srp, dpVal, r.months, Number(r.monthly_rate) || 0));
  grid.innerHTML = plans
    .map((p) => {
      const active = p.months === customCalcState.selectedMonths;
      return `
        <button type="button" class="calc-term-card ${active ? 'active' : ''}" data-months="${p.months}">
          <div class="calc-term-badge">${p.months} Months</div>
          <div style="font-size:1.15rem;font-weight:800;color:var(--gold-bright);">${fmtCurrency(p.monthlyAmortization)}<span style="font-size:0.75rem;font-weight:500;color:var(--muted);">/mo</span></div>
          <div style="font-size:0.78rem;color:var(--green);margin-top:3px;">On-time: ${fmtCurrency(p.onTimePayment)}/mo</div>
        </button>
      `;
    })
    .join('');

  grid.querySelectorAll('.calc-term-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      customCalcState.selectedMonths = Number(btn.dataset.months);
      renderCustomCalcResults();
    });
  });

  const plan = plans.find((p) => p.months === customCalcState.selectedMonths) || plans[0];
  box.classList.remove('hidden');
  box.innerHTML = `
    <div style="font-weight:700;color:var(--gold-bright);margin-bottom:8px;">${plan.months}-Month Summary</div>
    <div class="calc-bd-row"><span>Down Payment</span><strong>${fmtCurrency(plan.dp)}</strong></div>
    <div class="calc-bd-row"><span>Monthly Payment</span><strong>${fmtCurrency(plan.monthlyAmortization)} / mo</strong></div>
    <div class="calc-bd-row"><span>On-Time Payment (2.5% Rebate)</span><strong style="color:var(--green);">${fmtCurrency(plan.onTimePayment)} / mo</strong></div>
    <div class="calc-bd-row" style="border-top:1px solid rgba(255,255,255,0.1);padding-top:6px;margin-top:4px;">
      <span>Total Contract Price</span><strong>${fmtCurrency(plan.totalContractPrice)}</strong>
    </div>
    <div class="calc-bd-row">
      <span>Total if Paid On Time</span><strong style="color:var(--gold-bright);">${fmtCurrency(plan.totalWithRebates)}</strong>
    </div>
  `;
  const customBar = document.getElementById('customInquiryBar');
  const customMsg = buildCatalogCustomInquiryText(branch, srp, cashPrice, plan);
  renderInquiryBarEl(customBar, { msg: customMsg, shareTitle: `${branch?.name || 'AB-Gadgetz'} Installment Quote` });
}

document.getElementById('openCustomCalcBtn').addEventListener('click', () => {
  const branch = pubState.data?.branch;
  document.getElementById('customCalcSub').textContent = branch
    ? `${branch.name} Branch • Tap price to edit`
    : 'Tap price to edit';
  const srpInput = document.getElementById('customSrpInput');
  const dpInput = document.getElementById('customDpInput');
  srpInput.value = '';
  dpInput.value = '';
  renderCustomCalcResults();
  document.getElementById('customPriceCalcModal').classList.remove('hidden');
});
document.getElementById('customSrpInput').addEventListener('focus', (e) => {
  if (e.target.value) e.target.select();
});
document.getElementById('customDpInput').addEventListener('focus', (e) => {
  if (e.target.value) e.target.select();
});
document.getElementById('closeCustomCalcBtn').addEventListener('click', () => {
  document.getElementById('customPriceCalcModal').classList.add('hidden');
});
document.getElementById('customPriceCalcModal').addEventListener('click', (e) => {
  if (e.target.id === 'customPriceCalcModal') {
    document.getElementById('customPriceCalcModal').classList.add('hidden');
  }
});
document.getElementById('customSrpInput').addEventListener('input', (e) => {
  formatCommaInput(e.target);
  const dpInput = document.getElementById('customDpInput');
  dpInput.value = '';
  renderCustomCalcResults();
});
document.getElementById('customDpInput').addEventListener('input', (e) => {
  formatCommaInput(e.target);
  renderCustomCalcResults();
});

document.getElementById('pubSearchInput').addEventListener('input', renderPublicCatalog);
document.getElementById('pubProductType').addEventListener('change', () => {
  pubState.selectedBrand = 'ALL';
  renderPublicCatalog();
});
document.getElementById('pubPriceRange').addEventListener('change', renderPublicCatalog);
document.getElementById('pubRamRom').addEventListener('change', renderPublicCatalog);
document.getElementById('pubPriceSortBtn').addEventListener('click', () => {
  pubState.priceSort = pubState.priceSort === 'desc' ? 'asc' : 'desc';
  renderPublicCatalog();
});

function reconcileLiveRepoItem(it, entries, currentBranchId) {
  if (!it?.isRepo || !entries || typeof entries !== 'object') return it;
  const isUnitActive = (uKey, uDate) => {
    const st = String(entries[uKey]?.status || '').trim().toLowerCase();
    if (st === 'in_inventory' || st === 'damaged' || st === 'sold' || st === 'untagged') return st === 'in_inventory';
    return String(uDate || '').slice(0, 10) >= '2026-12-01';
  };
  if (Array.isArray(it.repoUnits) && it.repoUnits.length) {
    const activeUnits = it.repoUnits.filter((u) => isUnitActive(u.repoKey, u.repoDate));
    if (!activeUnits.length) return null;
    const localUnits = activeUnits.filter((u) => u.repoBranchId === currentBranchId);
    const otherUnits = activeUnits.filter((u) => u.repoBranchId !== currentBranchId);
    const pricePool = (localUnits.length ? localUnits : activeUnits)
      .slice()
      .sort((a, b) => (Number(a.basePrice) - Number(b.basePrice)) || String(a.repoDate || '').localeCompare(String(b.repoDate || '')));
    const primary = pricePool[0];
    return {
      ...it,
      repoUnits: activeUnits,
      repoKeys: activeUnits.map((u) => u.repoKey),
      repoUnitCount: activeUnits.length,
      branchAvailable: localUnits.length,
      otherBranchAvailable: otherUnits.length,
      otherBranches: [...new Set(otherUnits.map((u) => u.repoBranchName).filter(Boolean))],
      basePrice: Math.min(...pricePool.map((u) => Number(u.basePrice) || 0)),
      maxBasePrice: Math.max(...pricePool.map((u) => Number(u.basePrice) || 0)),
      cashPrice: Math.min(...pricePool.map((u) => Number(u.cashPrice) || 0)),
      maxCashPrice: Math.max(...pricePool.map((u) => Number(u.cashPrice) || 0)),
      repoKey: primary.repoKey,
      repoBranchId: primary.repoBranchId,
      repoBranchName: primary.repoBranchName,
      repoDate: primary.repoDate,
    };
  }
  if (!it.repoKey) return it;
  return isUnitActive(it.repoKey, it.repoDate) ? it : null;
}

async function initPublicCatalog() {
  pubState.branchSlug = resolveBranchSlug();
  const bucket = Math.floor(Date.now() / 60000);
  const res = await fetch(`../data/${encodeURIComponent(pubState.branchSlug)}.json?v=${bucket}`);
  if (!res.ok) {
    document.getElementById('pubBranchTitle').textContent = 'BRANCH NOT FOUND';
    document.getElementById('pubCatalogMeta').textContent = 'Please check the branch link (/molave/, /tambulig/, or /bonifacio/).';
    return;
  }
  const data = await res.json();
  pubState.data = data;
  document.title = `${data.branch.name} Catalog`;
  document.getElementById('pubBranchTitle').textContent = `${data.branch.name.toUpperCase()} CATALOG`;
  document.querySelectorAll('.pub-branch-label').forEach((el) => {
    el.textContent = data.branch.name;
  });
  renderPubBranchContactBar();
  renderPublicCatalog();

  // Reconcile repo units, branch contacts & non-repo branch stock against Cloudflare Worker in the background without blocking first paint
  {
    const curBranchId = data.branch?.id || '';
    if (curBranchId) {
      const cCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const cTmr = cCtrl ? setTimeout(() => cCtrl.abort(), 3000) : null;
      fetch(`https://ab-gadgetz-worker.ab-gadgetz-worker.workers.dev/api/state/branch_contacts?_=${Date.now()}`, cCtrl ? { signal: cCtrl.signal } : {})
        .then((cRes) => (cRes && cRes.ok ? cRes.json().catch(() => null) : null))
        .then((cData) => {
          const entry = cData?.branches?.[curBranchId];
          if (!entry || typeof entry !== 'object') return;
          const nextPhone = String(entry.phone || '').trim();
          const nextMessenger = String(entry.messengerUrl || '').trim();
          if (nextPhone !== String(data.branch.phone || '') || nextMessenger !== String(data.branch.messengerUrl || '')) {
            data.branch.phone = nextPhone;
            data.branch.messengerUrl = nextMessenger;
            renderPubBranchContactBar();
            if (!document.getElementById('customerCalcModal')?.classList.contains('hidden')) renderCalcTerms();
            if (!document.getElementById('customPriceCalcModal')?.classList.contains('hidden')) renderCustomCalcResults();
          }
        })
        .catch(() => {})
        .finally(() => {
          if (cTmr) clearTimeout(cTmr);
        });
    }
    if (Array.isArray(data.catalog) && data.catalog.some((x) => x.isRepo && (x.repoKey || (Array.isArray(x.repoUnits) && x.repoUnits.length)))) {
      const repoSig = (list) => list
        .filter((x) => x.isRepo)
        .map((x) => `${x.productId}:${x.branchAvailable || 0}:${x.repoUnitCount || 0}:${x.basePrice || 0}`)
        .join('|');
      const prevSig = repoSig(data.catalog);
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tmr = ctrl ? setTimeout(() => ctrl.abort(), 3000) : null;
      fetch(`https://ab-gadgetz-worker.ab-gadgetz-worker.workers.dev/api/state/repo_lifecycle?_=${Date.now()}`, ctrl ? { signal: ctrl.signal } : {})
        .then((lcRes) => (lcRes && lcRes.ok ? lcRes.json().catch(() => null) : null))
        .then((lc) => {
          const entries = lc?.entries;
          if (!entries || typeof entries !== 'object') return;
          const nextCatalog = data.catalog
            .map((it) => reconcileLiveRepoItem(it, entries, curBranchId))
            .filter(Boolean);
          if (repoSig(nextCatalog) !== prevSig) {
            data.catalog = nextCatalog;
            renderPublicCatalog();
          }
        })
        .catch(() => {})
        .finally(() => {
          if (tmr) clearTimeout(tmr);
        });
    }

    if (curBranchId && Array.isArray(data.catalog)) {
      const invCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const invTmr = invCtrl ? setTimeout(() => invCtrl.abort(), 3000) : null;
      fetch(`https://ab-gadgetz-worker.ab-gadgetz-worker.workers.dev/api/live/inventory?_=${Date.now()}`, invCtrl ? { signal: invCtrl.signal } : {})
        .then((r) => (r && r.ok ? r.json().catch(() => null) : null))
        .then((invLive) => {
          if (!invLive?.syncedAt || (data.syncedAt && String(invLive.syncedAt) < String(data.syncedAt))) return;
          const okBranches = new Set(Array.isArray(invLive.branchesOk) ? invLive.branchesOk : []);
          if (!okBranches.has(curBranchId)) return;
          const alnum = (s) => String(s || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
          const qtyByCodeByBranch = new Map();
          for (const [bid, rows] of Object.entries(invLive.stockedByBranch || {})) {
            if (!okBranches.has(bid)) continue;
            const bm = new Map();
            for (const row of rows || []) {
              const k = alnum(row.code);
              if (!k) continue;
              bm.set(k, (bm.get(k) || 0) + Math.max(0, Math.round(Number(row.qty) || 0)));
            }
            qtyByCodeByBranch.set(bid, bm);
          }
          const branchNames = { 'br-molave': 'Molave', 'br-tambulig': 'Tambulig', 'br-bonifacio': 'Bonifacio' };
          const curQtyMap = qtyByCodeByBranch.get(curBranchId) || new Map();
          let changed = false;
          for (const item of data.catalog) {
            if (item.isRepo || item.isPreOrder) continue;
            const k = alnum(item.sku);
            if (!k) continue;
            const nextCur = curQtyMap.get(k) || 0;
            if ((Number(item.branchAvailable) || 0) !== nextCur) {
              item.branchAvailable = nextCur;
              changed = true;
            }
            const nextOther = [];
            for (const [bid, bMap] of qtyByCodeByBranch.entries()) {
              if (bid === curBranchId) continue;
              if ((bMap.get(k) || 0) > 0 && branchNames[bid]) nextOther.push(branchNames[bid]);
            }
            if (nextOther.join(',') !== (item.otherBranches || []).join(',')) {
              item.otherBranches = nextOther;
              changed = true;
            }
          }
          if (changed) {
            data.catalog = data.catalog.filter((it) => it.isRepo || it.isPreOrder || it.branchAvailable > 0 || (it.otherBranches && it.otherBranches.length > 0));
            data.syncedAt = invLive.syncedAt;
            renderPublicCatalog();
          }
        })
        .catch(() => {})
        .finally(() => {
          if (invTmr) clearTimeout(invTmr);
        });
    }
  }

  try {
    const slug = encodeURIComponent(pubState.branchSlug);
    const hitImg = new Image();
    hitImg.src = `https://hits.sh/maynardrdelossantos.github.io/ab-gadgetz-catalog-views/${slug}.svg?t=${Date.now()}`;
    fetch(`https://abacus.jasoncameron.dev/hit/ab-gadgetz-views/${slug}`).catch(() => {});
    const manilaDay = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
    fetch(`https://abacus.jasoncameron.dev/hit/ab-gadgetz-views/${slug}-${manilaDay}`).catch(() => {});
  } catch {}
}

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('../sw.js').catch(() => {});
  }, { once: true });
}

initPublicCatalog();
