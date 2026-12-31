import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import seedSnapshot from '../seedSnapshot.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(rootDir, 'public');
const distDir = path.join(rootDir, 'dist');
const mathCoreSandbox = { console, Date, Math, Map, Set, Array, Object, String, Number, Boolean, RegExp, JSON, Promise };
vm.runInNewContext(fs.readFileSync(path.join(publicDir, 'math-core.js'), 'utf8'), mathCoreSandbox);
const mathCore = mathCoreSandbox.ABMathCore;

const BRANCHES = [
  { id: 'br-molave', slug: 'molave', name: 'Molave', cash_discount_pct: 5, portalId: 23 },
  { id: 'br-tambulig', slug: 'tambulig', name: 'Tambulig', cash_discount_pct: 5, portalId: 32 },
  { id: 'br-bonifacio', slug: 'bonifacio', name: 'Bonifacio', cash_discount_pct: 3, portalId: 44 },
];

const PORTAL_BASE = 'https://app.abgadgetz.com.ph';
const AB_WORKER_URL = 'https://ab-gadgetz-worker.ab-gadgetz-worker.workers.dev';

async function fetchWorkerStateBuild(key, timeoutMs = 6000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${AB_WORKER_URL}/api/state/${encodeURIComponent(key)}?_=${Date.now()}`, {
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const CANON_REPO_BRANDS = {
  INFINIX: 'Infinix', TECNO: 'Tecno', REALME: 'Realme', ITEL: 'Itel',
  REDMI: 'Redmi', VIVO: 'Vivo', HONOR: 'Honor', SAMSUNG: 'Samsung',
  NUBIA: 'Nubia', ZTE: 'ZTE', POCO: 'Poco', OPPO: 'Oppo', APPLE: 'Apple',
};

function canonRepoBrand(raw, fallbackBrand = '') {
  const up = String(raw || '').trim().toUpperCase();
  if (up && CANON_REPO_BRANDS[up]) return CANON_REPO_BRANDS[up];
  if (up && up !== 'OTHER') return String(raw).trim();
  const u = String(fallbackBrand || '').toUpperCase();
  if (/\b(IPHONE|IPAD|APPLE)\b/.test(u)) return 'Apple';
  if (/\bGALAXY\b|\bSAMSUNG\b/.test(u)) return 'Samsung';
  if (/\b(XIAOMI|REDMI)\b/.test(u)) return 'Redmi';
  for (const [k, label] of Object.entries(CANON_REPO_BRANDS)) {
    if (u.includes(k)) return label;
  }
  return 'Other';
}

const REPO_MODEL_FALLBACK_PHOTOS = [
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

function resolveCategoryFallbackPhoto(item) {
  const text = `${item?.name || ''} ${item?.model || ''} ${item?.category || ''} ${item?.brand || ''}`.toUpperCase();
  const pType = item?.product_type || item?.productType || '';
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
  if (pType === 'Cellphones' || item?.isRepo) return '/img/cat-phone.png';
  return '/img/cat-accessory.png';
}

function findSameBrandPhonePhoto(targetItem, products, getUrlsFn, targetRefPrice = 0) {
  const brand = canonRepoBrand(targetItem?.brand, targetItem?.name || targetItem?.model || '');
  const text = `${targetItem?.name || ''} ${targetItem?.model || ''} ${targetItem?.category || ''}`.toUpperCase();
  if (/KEYPAD|SPEAKER|\bBRUDO\b|\bBRODU\b|\bBTS\s*\d|POWER\s*120|WASHING|SINGLE\s*TUB/i.test(text)) return '';
  const stripCore = (s) => String(s || '')
    .replace(/\b\d{1,2}\s*\/\s*\d{2,4}\s*(?:GB)?\b/gi, '')
    .replace(/\b(?:32|64|128|256|512|1024)\s*GB\b/gi, '')
    .replace(/\b(?:5G|4G)\b/gi, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const targetCore = stripCore(`${brand} ${targetItem?.model || targetItem?.name || ''}`);
  const refPrice = Number(targetRefPrice || targetItem?.base_price || targetItem?.basePrice || 0) || 0;
  let coreMatchUrl = '';
  let closestUrl = '';
  let bestDiff = Infinity;
  for (const p of products || []) {
    if ((p.product_type || p.productType || 'Cellphones') !== 'Cellphones') continue;
    const urls = getUrlsFn(p);
    if (!urls.length) continue;
    const pBrand = canonRepoBrand(p.brand, p.name || p.model || '');
    if (pBrand !== brand) continue;
    const pCore = stripCore(`${pBrand} ${p.model || p.name || ''}`);
    if (targetCore && pCore === targetCore) {
      coreMatchUrl = urls[0];
      break;
    }
    const diff = refPrice > 0 && Number(p.base_price) > 0 ? Math.abs(Number(p.base_price) - refPrice) : 0;
    if (diff < bestDiff) {
      bestDiff = diff;
      closestUrl = urls[0];
    }
  }
  return coreMatchUrl || closestUrl;
}

function findFallbackPhotoForProduct(p, products, photoOverrides) {
  const getProdUrls = (cand) => {
    if (!cand) return [];
    if (Array.isArray(photoOverrides?.[cand.id]) && photoOverrides[cand.id].length) return photoOverrides[cand.id].filter(Boolean);
    if (Array.isArray(cand.imageUrls) && cand.imageUrls.length) return cand.imageUrls.filter(Boolean);
    if (cand.imageUrl) return [cand.imageUrl];
    return String(cand.image_urls || '').split(/[|\r\n]+/).map((u) => u.trim()).filter(Boolean);
  };
  const pType = p?.product_type || p?.productType || 'Cellphones';
  if (pType === 'Cellphones') {
    const label = `${p?.brand || ''} ${p?.model || p?.name || ''}`;
    for (const [rx, url] of REPO_MODEL_FALLBACK_PHOTOS) {
      if (rx.test(label)) return url;
    }
    const brandPhoto = findSameBrandPhonePhoto(p, products, getProdUrls);
    if (brandPhoto) return brandPhoto;
  }
  return resolveCategoryFallbackPhoto(p);
}

const isRepoProductEntry = (p) => {
  if (!p) return false;
  if (p.isRepo) return true;
  const cat = String(p.category || '').trim();
  const sku = String(p.sku || '').trim();
  const codes = String(p.website_codes || p.websiteCodes || '').trim();
  const name = String(p.name || '').trim();
  const model = String(p.model || '').trim();
  return /^REPO$/i.test(cat)
    || /\bREPO-\d+/i.test(sku)
    || /\bREPO-\d+/i.test(codes)
    || /\(\s*(?:REPAIRED|REPO)\s*\)|\bREPO\b\s*$/i.test(name)
    || /\(\s*(?:REPAIRED|REPO)\s*\)|\bREPO\b\s*$/i.test(model);
};

const AUTO_REPO_INV_START_DATE = '2026-12-01';

function resolveBuildRepoStatus(r, lifecycleEntries) {
  const cleanModel = String(r?.item || '').replace(/ACCT\s*#.*$/i, '').trim();
  const acctUpper = String(r?.account_no || cleanModel || r?.item || '').trim().toUpperCase();
  const rDate = String(r?.repo_date || '').slice(0, 10);
  const repoKey = `${String(r?.branch_id || '').trim()}::${acctUpper}::${rDate}`;
  const st = String(lifecycleEntries?.[repoKey]?.status || '').trim().toLowerCase();
  if (st === 'in_inventory' || st === 'damaged' || st === 'sold' || st === 'untagged') return { repoKey, status: st };
  return { repoKey, status: rDate && rDate >= AUTO_REPO_INV_START_DATE ? 'in_inventory' : 'untagged' };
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

function buildRepoCatalogEntriesForBranch(branchObj, allRepos, lifecycleEntries, products, branchPrice, photoOverrides, todayIso) {
  const entries = [];
  if (!Array.isArray(allRepos) || !lifecycleEntries) return entries;
  const branchNames = { 'br-molave': 'Molave', 'br-tambulig': 'Tambulig', 'br-bonifacio': 'Bonifacio' };
  const stripSpecs = (s) => String(s || '')
    .replace(/\b\d{1,2}\s*\/\s*\d{2,4}\s*(?:GB)?\b/gi, '')
    .replace(/\b(32|64|128|256|512|1024)\s*GB\b/gi, '')
    .replace(/\b(5G|4G)\b/gi, '');
  const normToks = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  const round50 = (v) => Math.max(0, Math.round((Number(v) || 0) / 50) * 50);
  const getProdUrls = (p) => {
    if (!p) return [];
    if (Array.isArray(photoOverrides?.[p.id]) && photoOverrides[p.id].length) return photoOverrides[p.id].filter(Boolean);
    return String(p.image_urls || '').split(/[|\r\n]+/).map((u) => u.trim()).filter(Boolean);
  };
  const dNow = new Date(`${todayIso}T00:00:00Z`);
  const discountRate = (Number(branchObj.cash_discount_pct) || 5) / 100;
  const grouped = new Map();
  let seq = 0;

  for (const r of allRepos) {
    const rDate = String(r.repo_date || '').slice(0, 10);
    const { repoKey, status: effRepoStatus } = resolveBuildRepoStatus(r, lifecycleEntries);
    if (effRepoStatus !== 'in_inventory') continue;

    const cleanModel = String(r.item || '')
      .replace(/ACCT\s*#.*$/i, '')
      .replace(/\(REPO\)|\bREPO\b|REPAIRED\s*UNIT/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const target = normToks(cleanModel);
    const targetCore = normToks(stripSpecs(cleanModel));
    const tTokens = target.split(' ').filter(Boolean);
    const cTokens = targetCore.split(' ').filter(Boolean);

    let srpProd = null;
    let srpScore = 0;
    let photoProd = null;
    let photoScore = 0;

    for (const p of products) {
      const pn = String(p.name || p.model || '').toUpperCase();
      if (/REPO|LDU|REPAIRED|FREEBIE|FREE\b|DEMO\b/i.test(pn)) continue;
      const fullLabel = pn.startsWith(String(p.brand || '').toUpperCase()) ? pn : `${p.brand || ''} ${pn}`.trim();
      const pNorm = normToks(fullLabel);
      const pCore = normToks(stripSpecs(fullLabel));
      const pPrice = branchPrice.get(`${r.branch_id}::${p.id}`) ?? branchPrice.get(`${branchObj.id}::${p.id}`) ?? (Number(p.base_price) || 0);

      if (pPrice > 0) {
        let sScore = 0;
        if (pNorm === target || normToks(pn) === target) sScore = 2;
        else {
          let hits = 0;
          for (const tok of tTokens) if (pNorm.includes(tok)) hits++;
          const candScore = hits / Math.max(tTokens.length || 1, normToks(pn).split(' ').filter(Boolean).length || 1);
          if (hits >= Math.min(2, tTokens.length) && candScore >= 0.5) sScore = candScore;
        }
        if (sScore > srpScore) {
          srpScore = sScore;
          srpProd = p;
        }
      }

      const urls = getProdUrls(p);
      if (urls.length > 0 && (p.product_type || 'Cellphones') === 'Cellphones') {
        let pScore = 0;
        if (pNorm === target || normToks(pn) === target) pScore = 10;
        else if (targetCore && pCore === targetCore) pScore = 8;
        else {
          const coreWords = pCore.split(' ').filter(Boolean);
          let cHits = 0;
          for (const tok of cTokens) if (coreWords.includes(tok)) cHits++;
          const ratio = cHits / Math.max(cTokens.length || 1, coreWords.length || 1);
          if (cHits >= Math.min(2, cTokens.length) && ratio >= 0.78) pScore = ratio;
        }
        if (pScore > photoScore) {
          photoScore = pScore;
          photoProd = p;
        }
      }
    }

    const brand = canonRepoBrand(srpProd?.brand || photoProd?.brand, cleanModel);
    const webAmt = Number(r.amount) || 0;
    const matchedSrp = srpProd ? (branchPrice.get(`${r.branch_id}::${srpProd.id}`) ?? Number(srpProd.base_price) ?? 0) : 0;
    const refSrp = matchedSrp > 0 ? matchedSrp : webAmt;
    if (refSrp <= 0) continue;

    const repoPhotoOverride = Array.isArray(photoOverrides?.[`repo::${target}`]) ? photoOverrides[`repo::${target}`].filter(Boolean) : [];
    const srpProdUrls = getProdUrls(srpProd);
    const matchedPhotoUrls = (photoProd && canonRepoBrand(photoProd.brand, photoProd.name) === brand) ? getProdUrls(photoProd) : [];
    let imageUrls = repoPhotoOverride.length ? repoPhotoOverride : (srpProdUrls.length ? srpProdUrls : matchedPhotoUrls);
    if (!imageUrls.length) {
      const fullRepoLabel = `${brand} ${cleanModel}`.trim();
      let modelFallbackUrl = '';
      for (const [rx, url] of REPO_MODEL_FALLBACK_PHOTOS) {
        if (rx.test(fullRepoLabel)) {
          modelFallbackUrl = url;
          break;
        }
      }
      if (!modelFallbackUrl) {
        modelFallbackUrl = findSameBrandPhonePhoto({ brand, model: cleanModel, name: fullRepoLabel }, products, getProdUrls, refSrp);
      }
      if (!modelFallbackUrl) {
        modelFallbackUrl = resolveCategoryFallbackPhoto({ name: fullRepoLabel, model: cleanModel, category: brand, product_type: 'Cellphones', isRepo: true });
      }
      if (modelFallbackUrl) imageUrls = [modelFallbackUrl];
    }

    const exactCost = Number(srpProd?.cost_price || srpProd?.cost_ab || srpProd?.cost_ak || srpProd?.cost_online || 0) || 0;
    const dRepo = rDate ? new Date(`${rDate}T00:00:00Z`) : dNow;
    const daysOnDisplay = Math.max(0, Math.round((dNow - dRepo) / 86400000));
    const cappedMonths = Math.min(3, Math.floor(daysOnDisplay / 30));
    const baseRepoSrp = round50(Math.max(500, refSrp - Math.max(500, refSrp * 0.20)));
    const monthlyStep = round50(Math.min(1000, Math.max(250, baseRepoSrp * 0.05)));
    const floorSrp = round50(Math.max(refSrp * 0.50, exactCost > 0 ? exactCost * 0.65 : 0));
    const suggestedSrp = Math.max(floorSrp, baseRepoSrp - monthlyStep * cappedMonths);
    const cashPrice = round50(suggestedSrp * (1 - discountRate));

    seq++;
    const escapedBrand = String(brand || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const modelNoBrand = (escapedBrand ? cleanModel.replace(new RegExp(`^${escapedBrand}\\s+`, 'i'), '').trim() : cleanModel) || cleanModel;
    const displayModel = cleanRepoDisplayModel(modelNoBrand);
    const groupKey = normalizeRepoCatalogGroupKey(brand, displayModel);
    const isCatFallback = (urls) => !urls.length || String(urls[0] || '').startsWith('/img/cat-');

    let grp = grouped.get(groupKey);
    if (!grp) {
      grp = {
        groupKey,
        brand,
        displayModel,
        units: [],
        imageUrls: imageUrls.slice(),
        newSrp: matchedSrp > 0 ? matchedSrp : 0,
        origSrp: refSrp,
      };
      grouped.set(groupKey, grp);
    } else {
      if (!/\(\d+\/\d+\)/.test(grp.displayModel) && /\(\d+\/\d+\)/.test(displayModel)) {
        grp.displayModel = displayModel;
      }
      if (isCatFallback(grp.imageUrls) && !isCatFallback(imageUrls)) {
        grp.imageUrls = imageUrls.slice();
      }
      if (matchedSrp > grp.newSrp) grp.newSrp = matchedSrp;
      if (refSrp > grp.origSrp) grp.origSrp = refSrp;
    }

    grp.units.push({
      repoKey,
      repoBranchId: r.branch_id,
      repoBranchName: branchNames[r.branch_id] || r.branch_id,
      repoDate: rDate,
      basePrice: suggestedSrp,
      cashPrice,
      newSrp: matchedSrp > 0 ? matchedSrp : 0,
      origSrp: refSrp,
    });
  }

  for (const g of grouped.values()) {
    const localUnits = g.units.filter((u) => u.repoBranchId === branchObj.id);
    const otherUnits = g.units.filter((u) => u.repoBranchId !== branchObj.id);
    const pricePool = (localUnits.length ? localUnits : g.units)
      .slice()
      .sort((a, b) => (a.basePrice - b.basePrice) || String(a.repoDate || '').localeCompare(String(b.repoDate || '')));
    const primary = pricePool[0];
    const minBasePrice = Math.min(...pricePool.map((u) => u.basePrice));
    const maxBasePrice = Math.max(...pricePool.map((u) => u.basePrice));
    const minCashPrice = Math.min(...pricePool.map((u) => u.cashPrice));
    const maxCashPrice = Math.max(...pricePool.map((u) => u.cashPrice));
    const otherBranches = [...new Set(otherUnits.map((u) => u.repoBranchName).filter(Boolean))];
    const groupSlug = g.groupKey.replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || `grp-${entries.length + 1}`;

    entries.push({
      productId: `repo-grp-${branchObj.id}-${groupSlug}`,
      repoGroupKey: g.groupKey,
      repoKey: primary.repoKey,
      repoKeys: g.units.map((u) => u.repoKey),
      repoUnits: g.units,
      repoUnitCount: g.units.length,
      repoBranchId: primary.repoBranchId,
      repoBranchName: primary.repoBranchName,
      repoDate: primary.repoDate,
      brand: g.brand,
      model: `${g.displayModel} (Repo)`,
      name: `${g.brand} ${g.displayModel} (Repo)`,
      productType: 'Cellphones',
      basePrice: minBasePrice,
      maxBasePrice,
      cashPrice: minCashPrice,
      maxCashPrice,
      newSrp: g.newSrp,
      origSrp: g.origSrp,
      imageUrl: g.imageUrls[0] || '',
      imageUrls: g.imageUrls,
      branchAvailable: localUnits.length,
      otherBranchAvailable: otherUnits.length,
      otherBranches,
      isRepo: true,
    });
  }
  return entries;
}

async function fetchWithRetry(url, options = {}, attempts = 5) {
  const backoff = [600, 1400, 2600, 4500];
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const opts = options.signal || typeof AbortSignal?.timeout !== 'function'
        ? options
        : { ...options, signal: AbortSignal.timeout(25000) };
      const res = await fetch(url, opts);
      if ((res.status >= 500 || res.status === 429) && i < attempts - 1) {
        await new Promise((r) => setTimeout(r, backoff[i] || 3000));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, backoff[i] || 3000));
      }
    }
  }
  throw lastErr;
}

function manilaDateDaysAgo(days = 0) {
  return new Date(Date.now() - days * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
}

function collectCookies(res, jar) {
  for (const raw of res.headers.getSetCookie?.() || []) {
    const pair = raw.split(';')[0];
    const i = pair.indexOf('=');
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
}

const cookieHeader = (jar) => Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join('; ');

// Same login flow as the Admin Portal's working adapter: load the login page,
// read the form action + CSRF token, then POST the credentials.
async function portalLogin(username, password, jar) {
  const pageRes = await fetchWithRetry(`${PORTAL_BASE}/`, { redirect: 'manual' });
  collectCookies(pageRes, jar);
  const html = await pageRes.text();

  const actionMatch = html.match(/<form[^>]*action=["']([^"']+)["']/i);
  const postUrl = actionMatch ? new URL(actionMatch[1], PORTAL_BASE).toString() : `${PORTAL_BASE}/`;
  const csrfMatch = html.match(/name=["'](_token|csrf_token|csrf_test_name)["'][^>]*value=["']([^"']+)["']/i);

  const form = new URLSearchParams();
  form.set('username', username);
  form.set('password', password);
  if (csrfMatch) form.set(csrfMatch[1], csrfMatch[2]);

  const postRes = await fetchWithRetry(postUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookieHeader(jar) },
    body: form.toString(),
    redirect: 'manual',
  });
  collectCookies(postRes, jar);
  if (postRes.status >= 400) throw new Error(`Portal login failed with HTTP ${postRes.status}`);
}

async function loginAndFetchPortal(username, password, prevAbSummary = {}) {
  const jar = new Map();
  await portalLogin(username, password, jar);

  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');

  const parseNum = (t) => Number(String(t || '').replace(/[^0-9.-]/g, '')) || 0;
  const extractCells = (trHtml) =>
    [...trHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      m[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim()
    );
  const parseStockCardDate = (raw) => {
    const MONTHS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
    const m = String(raw || '').trim().match(/^([A-Za-z]{3})-(\d{1,2})-(\d{2,4})$/);
    if (!m) return '';
    const mm = MONTHS[m[1].toLowerCase()];
    if (!mm) return '';
    const dd = String(m[2]).padStart(2, '0');
    const yy = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${yy}-${mm}-${dd}`;
  };
  const parseStockCardTable = (html) => {
    const entries = [];
    for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const tds = extractCells(tr[1]);
      if (tds.length < 6) continue;
      const dateStr = parseStockCardDate(tds[0]);
      if (!dateStr) continue;
      const txType = (tds[2] || '').toUpperCase().trim();
      const oldQty = parseInt(String(tds[4] || '').replace(/[^0-9-]/g, ''), 10);
      const newQty = parseInt(String(tds[5] || '').replace(/[^0-9-]/g, ''), 10);
      if (!Number.isFinite(oldQty) || !Number.isFinite(newQty)) continue;
      const deltaQty = newQty - oldQty;
      if (deltaQty === 0) continue;
      const remarks = String(tds[6] || '').trim();
      entries.push({ dateStr, ref: tds[1] || '', txType, oldQty, newQty, deltaQty, remarks });
    }
    return entries;
  };
  const parseMonthlyRows = (html) => {
    const rows = [];
    for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const tds = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
        m[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+\n/g, '\n').trim()
      );
      if (tds.length < 7) continue;
      const lines = tds[1].split('\n').map((s) => s.trim()).filter(Boolean);
      const itemName = (lines[0] || '').trim();
      const itemCode = (lines[1] || '').trim();
      const category = (tds[2] || '').trim();
      const unitPrice = Number(tds[3].replace(/[^0-9.]/g, '')) || 0;
      const available = parseInt(tds[4].replace(/[^0-9-]/g, ''), 10) || 0;
      const sales = parseInt(tds[5].replace(/[^0-9-]/g, ''), 10) || 0;
      const installment = parseInt(tds[6].replace(/[^0-9-]/g, ''), 10) || 0;
      const hasMonthlyMove = [5, 6, 7, 8, 9, 10, 11, 12].some((idx) => (parseInt((tds[idx] || '').replace(/[^0-9-]/g, ''), 10) || 0) !== 0);
      const viewLink = (tr[1].match(/href=["'](\/panel\/stocks\/view\/\d+)["']/i) || [])[1] || '';
      if (itemCode) rows.push({ itemName, itemCode, category, unitPrice, available, sales, installment, hasMonthlyMove, viewLink });
    }
    return rows;
  };

  const result = new Map();
  const stockCardsByBranch = new Map();
  const succeededCodesByBranch = new Map();
  const liveInstallments = [];
  const allPhoneByAcct = new Map();
  const allPhoneByName = new Map();
  const livePayments = [];
  const liveOnlinePayments = [];
  const liveExpenses = [];
  const livePastDues = [];
  const liveTransactions = [];

  const prevMonthDate = new Date(year, now.getMonth() - 1, 1);
  const prevY = prevMonthDate.getFullYear();
  const prevM = String(prevMonthDate.getMonth() + 1).padStart(2, '0');

  for (const b of BRANCHES) {
    const url = `${PORTAL_BASE}/panel/stocks/branch_monthly_inventory/${b.portalId}/${year}/${month}`;
    const res = await fetchWithRetry(url, { headers: { Cookie: cookieHeader(jar) }, redirect: 'manual' });
    if (!res.ok) throw new Error(`Portal fetch failed for ${b.name}: HTTP ${res.status}`);
    const html = await res.text();
    if (html.includes('Sign In to AB GADGETZ')) {
      throw new Error('Portal login was rejected (got the sign-in page instead of inventory). Check PORTAL_USERNAME / PORTAL_PASSWORD secrets.');
    }
    const rows = parseMonthlyRows(html);
    if (rows.length === 0) {
      throw new Error(`Portal returned no inventory rows for ${b.name}; refusing to publish empty stock.`);
    }
    result.set(b.id, rows);

    // Collect items that had movements in current or previous month and fetch their daily Stock Cards
    const linkToRow = new Map();
    for (const r of rows) {
      if (r.hasMonthlyMove && r.viewLink) linkToRow.set(r.viewLink, r);
    }
    try {
      const prevRes = await fetchWithRetry(`${PORTAL_BASE}/panel/stocks/branch_monthly_inventory/${b.portalId}/${prevY}/${prevM}`, { headers: { Cookie: cookieHeader(jar) } });
      if (prevRes.ok) {
        const prevHtml = await prevRes.text();
        if (!prevHtml.includes('Sign In to AB GADGETZ')) {
          for (const r of parseMonthlyRows(prevHtml)) {
            if (r.hasMonthlyMove && r.viewLink && !linkToRow.has(r.viewLink)) linkToRow.set(r.viewLink, r);
          }
        }
      }
    } catch {}

    const cardItems = Array.from(linkToRow.values());
    const branchCardEntries = [];
    const succeededCodes = new Set();
    const failedCardRows = [];
    const batchSize = 4;
    const fetchOneCard = async (r) => {
      const cRes = await fetchWithRetry(`${PORTAL_BASE}${r.viewLink}`, { headers: { Cookie: cookieHeader(jar) } });
      if (!cRes.ok) throw new Error(`HTTP ${cRes.status}`);
      const cHtml = await cRes.text();
      if (cHtml.includes('Sign In to AB GADGETZ')) throw new Error('Session expired');
      const entries = parseStockCardTable(cHtml);
      succeededCodes.add(String(r.itemCode || '').trim().toUpperCase());
      for (const e of entries) {
        branchCardEntries.push({ ...e, itemCode: r.itemCode, itemName: r.itemName, category: r.category, unitPrice: r.unitPrice });
      }
    };
    for (let i = 0; i < cardItems.length; i += batchSize) {
      const batch = cardItems.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (r) => {
          try {
            await fetchOneCard(r);
          } catch {
            failedCardRows.push(r);
          }
        })
      );
    }
    for (const r of failedCardRows) {
      try {
        await new Promise((resDelay) => setTimeout(resDelay, 250));
        await fetchOneCard(r);
      } catch {}
    }
    stockCardsByBranch.set(b.id, branchCardEntries);
    succeededCodesByBranch.set(b.id, succeededCodes);

    try {
      const acctRes = await fetchWithRetry(`${PORTAL_BASE}/panel/accounts/branch/${b.portalId}`, { headers: { Cookie: cookieHeader(jar) } });
      if (acctRes.ok) {
        const acctHtml = await acctRes.text();
        let grpRows = parseWebAccountGroupsHtml(acctHtml);
        if (grpRows.length === 0) {
          const ajaxRes = await fetchWithRetry(`${PORTAL_BASE}/panel/accounts/branch/${b.portalId}?draw=1&start=0&length=500`, {
            headers: {
              Cookie: cookieHeader(jar),
              'X-Requested-With': 'XMLHttpRequest',
              Accept: 'application/json, text/javascript, */*; q=0.01',
            },
          });
          if (ajaxRes.ok) {
            const ajaxTxt = await ajaxRes.text();
            try {
              const j = JSON.parse(ajaxTxt);
              const list = Array.isArray(j?.data) ? j.data : [];
              for (const row of list) {
                const cells = Array.isArray(row) ? row : Object.values(row || {});
                const txtCells = cells.map((c) => String(c || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim());
                const gLbl = txtCells.find((c) => /CY\s*\d{4}/i.test(c)) || '';
                if (!gLbl) continue;
                const incText = txtCells.find((c) => /30,000\.00/i.test(c)) || '';
                const parseInc = (amtRe) => {
                  const m = incText.match(new RegExp(`${amtRe}\\s*(claimed|to\\s*claim|no)`, 'i'));
                  if (!m) return 'no';
                  const st = m[1].toLowerCase().replace(/\s+/g, '_');
                  return st === 'claimed' ? 'claimed' : (st === 'to_claim' ? 'to_claim' : 'no');
                };
                grpRows.push({
                  groupLabel: gLbl,
                  year: parseInt(txtCells[2], 10) || parseInt(gLbl.match(/\d{4}/)?.[0] || '0', 10) || 0,
                  totalAccounts: parseInt(String(txtCells[3] || '').replace(/,/g, ''), 10) || 0,
                  activeAccounts: parseInt(String(txtCells[4] || '').replace(/,/g, ''), 10) || 0,
                  paidAccounts: parseInt(String(txtCells[5] || '').replace(/,/g, ''), 10) || 0,
                  balance: parseNum(txtCells[6]),
                  incentiveStates: {
                    30000: parseInc('30,000\\.00'),
                    20000: parseInc('20,000\\.00'),
                    10000: parseInc('10,000\\.00'),
                    5000: parseInc('5,000\\.00'),
                    1: parseInc('1\\.00'),
                  },
                });
              }
            } catch {}
          }
        }
        console.log(`[Web Account Groups] ${b.id}: ${grpRows.length} groups`);
        if (grpRows.length > 0) liveWebAccountGroups[b.id] = grpRows;
      }
    } catch {}

    try {
      const instRes = await fetchWithRetry(`${PORTAL_BASE}/panel/franchise/installments/${b.portalId}`, { headers: { Cookie: cookieHeader(jar) } });
      if (instRes.ok) {
        const instHtml = (await instRes.text()).replace(/<!--[\s\S]*?-->/g, ' ');
        for (const tr of instHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
          const tds = extractCells(tr[1]);
          if (tds.length < 11 || !/^\d{4}-\d{2}-\d{2}/.test(tds[1])) continue;
          liveInstallments.push({
            branch_id: b.id, branch_name: b.name, sale_date: tds[1].slice(0, 10),
            unit: tds[2] || '', amount: parseNum(tds[3]), term: parseInt(tds[4], 10) || 0,
            monthly: parseNum(tds[5]), deposit: parseNum(tds[9]), principal_amount: parseNum(tds[10]),
          });
        }
      }
    } catch {}

    const phoneByAcct = new Map();
    const phoneByName = new Map();
    try {
      for (let page = 1; page <= 40; page++) {
        const custRes = await fetch(`${PORTAL_BASE}/panel/branches/customers/view/${b.portalId}?page=${page}`, { headers: { Cookie: cookieHeader(jar) } });
        if (!custRes.ok) break;
        const custHtml = await custRes.text();
        let rowsOnPage = 0;
        for (const tr of custHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
          const tds = extractCells(tr[1]);
          if (tds.length < 3 || !tds[1] || tds[1] === 'Account Number') continue;
          rowsOnPage++;
          const phMatch = String(tds[0] || '').match(/(?:\+?63|0)9\d{9}/);
          if (!phMatch) continue;
          const ph = phMatch[0];
          const acct = String(tds[1] || '').trim().toUpperCase();
          const nm = String(tds[0] || '').replace(/(?:\+?63|0)9\d{9}.*$/, '').trim().toUpperCase();
          if (acct) { phoneByAcct.set(acct, ph); allPhoneByAcct.set(`${b.id}::${acct}`, ph); }
          if (nm) { phoneByName.set(nm, ph); allPhoneByName.set(`${b.id}::${nm}`, ph); }
        }
        if (rowsOnPage === 0 || !custHtml.includes(`?page=${page + 1}`)) break;
      }
    } catch {}

    try {
      const payRes = await fetch(`${PORTAL_BASE}/panel/franchise/payments/${b.portalId}`, { headers: { Cookie: cookieHeader(jar) } });
      if (payRes.ok) {
        const payHtml = await payRes.text();
        for (const tr of payHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
          const tds = extractCells(tr[1]);
          if (tds.length < 10 || !/^\d{4}-\d{2}-\d{2}/.test(tds[1])) continue;
          const acctNo = tds[3];
          const custName = tds[4];
          livePayments.push({
            pay_id: tr[1].match(/payments\/view\/(\d+)/)?.[1] || '',
            branch_id: b.id, branch_name: b.name, payment_date: tds[1].slice(0, 10),
            account_no: acctNo, customer_name: custName, amount: parseNum(tds[5]),
            principal: parseNum(tds[6]), interest: parseNum(tds[7]), penalties: parseNum(tds[8]), rebates: parseNum(tds[9]),
            contact_no: phoneByAcct.get(String(acctNo || '').trim().toUpperCase()) || phoneByName.get(String(custName || '').trim().toUpperCase()) || '',
          });
        }
      }
    } catch {}

    // Overlay Web AB's authoritative Rebates column (Payments Report filter) onto this branch's payments.
    try {
      const pg = await fetch(`${PORTAL_BASE}/panel/payments`, { headers: { Cookie: cookieHeader(jar) } });
      const token = (await pg.text()).match(/name="_token" value="([^"]+)"/)?.[1];
      const mine = livePayments.filter((p) => p.branch_id === b.id);
      const cutoff = new Date(now.getTime() - 62 * 86400000).toISOString().slice(0, 10);
      const dates = [...new Set(mine.map((p) => p.payment_date))].filter((d) => d >= cutoff);
      const fetchDate = async (date) => {
        const body = new URLSearchParams({ _token: token, branch: String(b.portalId), payment_date: date });
        const r = await fetch(`${PORTAL_BASE}/panel/payments/filter/date`, {
          method: 'POST', redirect: 'manual',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookieHeader(jar) }, body: body.toString(),
        });
        if (!r.ok) return;
        const html = await r.text();
        const pool = new Map(); const byId = new Map();
        let onlineAmt = 0;
        for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
          const t = extractCells(tr[1]);
          if (t.length < 5 || !/^\d{4}-\d{2}-\d{2}/.test(t[0])) continue;
          const status = String(t[7] || '').trim().toLowerCase();
          if (status.includes('cancel')) continue;
          const vid = tr[1].match(/payments\/view\/(\d+)/)?.[1];
          if (vid) byId.set(vid, { reb: parseNum(t[3]), pen: parseNum(t[4]) });
          const mode = String(t[5] || '').trim().toUpperCase();
          if (mode && mode !== 'CASH') onlineAmt += parseNum(t[2]) + parseNum(t[4]);
          const k = String(t[1]).trim().toUpperCase() + '|' + parseNum(t[2]);
          if (!pool.has(k)) pool.set(k, []);
          pool.get(k).push({ reb: parseNum(t[3]), pen: parseNum(t[4]) });
        }
        liveOnlinePayments.push({ branch_id: b.id, pay_date: date, online_amount: Number(onlineAmt.toFixed(2)) });
        for (const p of mine.filter((x) => x.payment_date === date)) {
          const ex = p.pay_id && byId.get(p.pay_id);
          if (ex) { p.rebates = ex.reb; p.penalties = ex.pen; p.rebates_synced = true; continue; }
          const q = pool.get(String(p.customer_name).trim().toUpperCase() + '|' + p.amount);
          if (q && q.length) { const m = q.shift(); p.rebates = m.reb; p.penalties = m.pen; p.rebates_synced = true; }
        }
      };
      if (token) for (let i = 0; i < dates.length; i += 5) await Promise.all(dates.slice(i, i + 5).map((d) => fetchDate(d).catch(() => {})));
    } catch {}

    let emptyExpStreak = 0;
    for (let mOffset = 0; mOffset < 60; mOffset++) {
      const d = new Date(now.getFullYear(), now.getMonth() - mOffset, 1);
      const ey = d.getFullYear();
      const em = String(d.getMonth() + 1).padStart(2, '0');
      try {
        const expRes = await fetch(`${PORTAL_BASE}/panel/franchise/expenses/${b.portalId}/${ey}/${em}`, { headers: { Cookie: cookieHeader(jar) } });
        if (expRes.ok) {
          const expHtml = await expRes.text();
          let found = 0;
          for (const tr of expHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
            const tds = extractCells(tr[1]);
            if (tds.length < 4 || !/^\d{4}-\d{2}-\d{2}/.test(tds[0])) continue;
            found++;
            liveExpenses.push({
              branch_id: b.id, branch_name: b.name, expense_date: tds[0].slice(0, 10),
              expense_type: tds[1] || 'OTHER EXPENSES', particular: tds[2] || '', amount: parseNum(tds[3]),
            });
          }
          if (found > 0) emptyExpStreak = 0;
          else if (mOffset >= 2 && ++emptyExpStreak >= 3) break;
        } else if (mOffset >= 2 && ++emptyExpStreak >= 3) break;
      } catch {
        if (mOffset >= 2 && ++emptyExpStreak >= 3) break;
      }
    }

    for (let mOffset = 0; mOffset < 3; mOffset++) {
      const td = new Date(now.getFullYear(), now.getMonth() - mOffset, 1);
      const ty = td.getFullYear();
      const tm = String(td.getMonth() + 1).padStart(2, '0');
      try {
        const txRes = await fetch(`${PORTAL_BASE}/panel/franchise/sales/${b.portalId}/${ty}/${tm}`, { headers: { Cookie: cookieHeader(jar) } });
        if (txRes.ok) {
          const txHtml = await txRes.text();
          for (const tr of txHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
            const tds = extractCells(tr[1]);
            if (tds.length < 7) continue;
            const date = tds[1] || '';
            const orderNo = (tds[2] || '').trim().toUpperCase();
            if (!/^\d{4}-\d{2}-\d{2}/.test(date) || !orderNo) continue;
            const amount = parseNum(tds[3]);
            const discount = parseNum(tds[4]);
            const srp = parseNum(tds[5]);
            const unitCost = parseNum(tds[6]);
            if (unitCost > 0 || amount > 0) {
              liveTransactions.push({ branch_id: b.id, tx_date: date.slice(0, 10), order_no: orderNo, amount, discount, srp, unit_cost: unitCost });
            }
          }
        }
      } catch {}
    }

    try {
      const seenPd = new Set();
      for (const pdPath of [`/panel/pastdues/${b.portalId}/all`, `/panel/pastdues/${b.portalId}/3`]) {
        const pdRes = await fetch(`${PORTAL_BASE}${pdPath}`, { headers: { Cookie: cookieHeader(jar) } });
        if (!pdRes.ok) continue;
        const pdHtml = await pdRes.text();
        for (const tr of pdHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
          const tds = extractCells(tr[1]);
          if (tds.length < 6 || !/^\d{4}-\d{2}-\d{2}/.test(tds[0])) continue;
          const acct = tds[1] || '';
          const dedupeKey = `${b.id}::${acct || tds[3] || ''}`;
          if (seenPd.has(dedupeKey)) continue;
          seenPd.add(dedupeKey);
          livePastDues.push({
            branch_id: b.id, branch_name: b.name, release_date: tds[0].slice(0, 10),
            account_no: acct, unit: tds[2] || '', customer_name: tds[3] || '',
            contact_no: tds[4] || phoneByAcct.get(String(acct || '').trim().toUpperCase()) || phoneByName.get(String(tds[3] || '').trim().toUpperCase()) || '',
            barangay: tds[5] || '',
            balance: parseNum(tds[12] || tds[10] || 0),
            days_due: parseInt(String(tds[9] || '0').replace(/[^0-9-]/g, ''), 10) || 0,
            amortization: parseNum(tds[8] || 0),
            amount_due: parseNum(tds[10] || 0),
            months_due: parseInt(String(tds[11] || '0').replace(/[^0-9]/g, ''), 10) || 0,
            remarks: String(tds[15] || '').trim(),
          });
        }
      }
    } catch {}
  }

  // Scrape Repo Lists & Deposit Lists for all 3 branches
  const liveRepos = [];
  const liveDeposits = [];
  const depositBranchesOk = new Set();
  for (const b of BRANCHES) {
    try {
      const seenRepoKeys = new Set();
      for (let page = 1; page <= 3; page++) {
        const suffix = page === 1 ? '' : `?page=${page}`;
        const rRes = await fetchWithRetry(`${PORTAL_BASE}/panel/franchise/repo_lists/${b.portalId}${suffix}`, { headers: { Cookie: cookieHeader(jar) } });
        if (!rRes.ok) break;
        const rHtml = await rRes.text();
        let pageRows = 0;
        for (const tr of rHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
          const tds = extractCells(tr[1]);
          if (tds.length < 6 || !/^\d{4}-\d{2}-\d{2}/.test(tds[0])) continue;
          pageRows++;
          const repoDate = tds[0].slice(0, 10);
          if (page > 1 && repoDate < AUTO_REPO_INV_START_DATE) continue;
          const itemRaw = String(tds[1] || '').trim();
          const acctMatch = itemRaw.match(/ACCT\s*#?:?\s*([A-Z0-9-]+)/i);
          const acctNo = acctMatch ? acctMatch[1] : '';
          const dedupeKey = `${b.id}::${(acctNo || itemRaw).toUpperCase()}::${repoDate}`;
          if (seenRepoKeys.has(dedupeKey)) continue;
          seenRepoKeys.add(dedupeKey);
          liveRepos.push({
            branch_id: b.id,
            repo_date: repoDate,
            item: itemRaw,
            account_no: acctNo,
            customer_name: String(tds[2] || '').trim(),
            amount: parseNum(tds[4] || 0),
            balance: parseNum(tds[5] || 0),
            status: String(tds[6] || 'repo').trim(),
          });
        }
        const hasNextPage = new RegExp(`repo_lists/${b.portalId}\\?page=${page + 1}\\b`, 'i').test(rHtml);
        if (!hasNextPage || pageRows === 0) break;
      }
    } catch {}
    try {
      const dRes = await fetchWithRetry(`${PORTAL_BASE}/panel/franchise/deposits/${b.portalId}`, { headers: { Cookie: cookieHeader(jar) } });
      if (dRes.ok) {
        const dHtml = await dRes.text();
        if (/Deposit Lists|id=["']kt_customers_table["']/i.test(dHtml)) {
          depositBranchesOk.add(b.id);
          for (const tr of dHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
            const tds = extractCells(tr[1]);
            if (tds.length < 7 || !/^\d{4}-\d{2}-\d{2}/.test(tds[0])) continue;
            const itemRaw = String(tds[1] || '').replace(/\s+/g, ' ').trim();
            const acctMatch = itemRaw.match(/ACCT\s*#?:?\s*([A-Z0-9-]+)/i);
            const cleanItem = itemRaw.replace(/ACCT\s*#?:?.*$/i, '').trim();
            liveDeposits.push({
              branch_id: b.id,
              branch_name: b.name,
              release_date: tds[0].slice(0, 10),
              item: cleanItem,
              account_no: acctMatch ? acctMatch[1].toUpperCase() : '',
              customer_name: String(tds[2] || '').replace(/\s+/g, ' ').trim(),
              amount: parseNum(tds[3] || 0),
              balance: parseNum(tds[5] || 0),
              status: String(tds[6] || 'deposited').trim().toLowerCase(),
              installment_id: tr[1].match(/installments\/view\/(\d+)/i)?.[1] || '',
              customer_id: tr[1].match(/customers\/(\d+)/i)?.[1] || '',
            });
          }
        }
      }
    } catch {}
  }

  // Include online Cash Sales (GCash / Bank Transfer / Palawan Pay) from /panel/orders/view/<id>
  // and exclude canceled cash orders (which still appear in /panel/franchise/sales).
  const canceledOrderKeys = new Set();
  try {
    const orderCutoff = new Date(now.getTime() - 62 * 86400000).toISOString().slice(0, 10);
    const orderDetailCutoff = new Date(now.getTime() - 14 * 86400000).toISOString().slice(0, 10);
    const branchIdByName = { MOLAVE: 'br-molave', TAMBULIG: 'br-tambulig', BONIFACIO: 'br-bonifacio' };
    const recentOrders = [];
    for (let page = 1; page <= 12; page++) {
      const oRes = await fetchWithRetry(`${PORTAL_BASE}/panel/orders?page=${page}`, { headers: { Cookie: cookieHeader(jar) } });
      if (!oRes.ok) break;
      const oHtml = await oRes.text();
      let minDate = '9999-99-99';
      let found = 0;
      for (const tr of oHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const t = extractCells(tr[1]);
        if (t.length < 7 || !/^\d{4}-\d{2}-\d{2}/.test(t[0])) continue;
        found++;
        const dt = t[0].slice(0, 10);
        if (dt < minDate) minDate = dt;
        if (dt < orderCutoff) continue;
        const status = String(t[6] || '').trim().toLowerCase();
        const branchId = branchIdByName[String(t[5] || '').trim().toUpperCase()] || '';
        const orderNo = String(t[1] || '').split(/\s+OR\s*#/i)[0].trim().toUpperCase();
        if (status.includes('cancel')) {
          if (branchId && orderNo) canceledOrderKeys.add(`${branchId}::${orderNo}`);
          continue;
        }
        if (dt < orderDetailCutoff) continue;
        const oid = tr[1].match(/\/panel\/orders\/view\/(\d+)/i)?.[1];
        const amt = parseNum(t[2]);
        if (oid && branchId && amt > 0) recentOrders.push({ id: oid, dt, branchId, amt });
      }
      if (found === 0 || minDate < orderCutoff) break;
    }
    if (canceledOrderKeys.size > 0) {
      for (let idx = liveTransactions.length - 1; idx >= 0; idx--) {
        const tx = liveTransactions[idx];
        if (canceledOrderKeys.has(`${tx.branch_id}::${String(tx.order_no || '').trim().toUpperCase()}`)) {
          liveTransactions.splice(idx, 1);
        }
      }
    }
    const onlineByKey = new Map(liveOnlinePayments.map((r) => [`${r.branch_id}|${r.pay_date}`, r]));
    for (let i = 0; i < recentOrders.length; i += 5) {
      await Promise.all(recentOrders.slice(i, i + 5).map(async (o) => {
        try {
          const dRes = await fetchWithRetry(`${PORTAL_BASE}/panel/orders/view/${o.id}`, { headers: { Cookie: cookieHeader(jar) } });
          if (!dRes.ok) return;
          const dHtml = await dRes.text();
          const plain = dHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
          const m = plain.match(/Change\s+(?:&#8369;|₱)\s*[\d,.]+\s+Payment\s+([A-Z0-9 _-]+?)\s+ACKNOWLEDGEMENT/i)
            || plain.match(/Amount Paid\s+(?:&#8369;|₱)\s*[\d,.]+[\s\S]{0,60}?Payment\s+([A-Z0-9 _-]+?)\s+ACKNOWLEDGEMENT/i);
          const mode = (m ? m[1] : '').trim().toUpperCase();
          if (!mode || mode === 'CASH') return;
          const key = `${o.branchId}|${o.dt}`;
          if (onlineByKey.has(key)) {
            onlineByKey.get(key).online_amount = Number((onlineByKey.get(key).online_amount + o.amt).toFixed(2));
          } else {
            const row = { branch_id: o.branchId, pay_date: o.dt, online_amount: Number(o.amt.toFixed(2)) };
            onlineByKey.set(key, row);
            liveOnlinePayments.push(row);
          }
        } catch {}
      }));
    }
  } catch {}

  const liveWebStockSwaps = [];
  let masterCatalogRows = [];
  // Optional: if branch cashier credentials are provided, fetch exact Online Payments
  // (including online downpayments) from /panel/reports/sales and override partial totals.
  try {
    let cashierCreds = null;
    const localCashierPath = path.resolve(rootDir, '..', 'branch-sync-hub', 'data', '.cashier_credentials.json');
    if (process.env.CASHIER_CREDENTIALS_JSON) {
      cashierCreds = JSON.parse(process.env.CASHIER_CREDENTIALS_JSON);
    } else if (fs.existsSync(localCashierPath)) {
      cashierCreds = JSON.parse(fs.readFileSync(localCashierPath, 'utf8'));
    }
    const swapBrByName = {
      MOLAVE: 'br-molave',
      TAMBULIG: 'br-tambulig',
      BONIFACIO: 'br-bonifacio',
      DUMINGAG: 'br-dumingag',
    };
    const swapNameById = {
      'br-molave': 'Molave',
      'br-tambulig': 'Tambulig',
      'br-bonifacio': 'Bonifacio',
      'br-dumingag': 'Dumingag',
    };
    const parseStockSwapDetailItems = (dHtml) => {
      const items = [];
      for (const tr of dHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const tds = extractCells(tr[1]);
        if (tds.length < 2) continue;
        const headJoin = tds.join(' ').toUpperCase();
        if (/^(DATE|CODE|ITEM|MODEL|PRODUCT)\b/.test(headJoin) || headJoin.includes('DESTINATION BRANCH') || headJoin.includes('SOURCE BRANCH')) continue;
        if (tds.length >= 3 && /^[A-Z0-9-]{3,16}$/i.test(tds[0])) {
          const code = tds[0].trim().toUpperCase();
          const productName = tds[1].trim();
          const qty = Math.max(1, parseInt(String(tds[2] || '1').replace(/[^0-9-]/g, ''), 10) || 1);
          if (productName) items.push({ code, productName, productId: '', qty });
        } else {
          const productName = tds[0].trim();
          const qty = Math.max(1, parseInt(String(tds[1] || '1').replace(/[^0-9-]/g, ''), 10) || 1);
          if (productName && !/^TOTAL$/i.test(productName)) items.push({ code: '', productName, productId: '', qty });
        }
      }
      return items;
    };
    const fetchWebStockSwapsForBranch = async (cookieJar, viewerBranchId) => {
      const out = [];
      const tryPaths = ['/panel/cashier/stockswap', '/public_html/panel/cashier/stockswap'];
      let swHtml = '';
      for (const pth of tryPaths) {
        try {
          const r = await fetchWithRetry(`${PORTAL_BASE}${pth}`, { headers: { Cookie: cookieHeader(cookieJar) } });
          if (r.ok) {
            const txt = await r.text();
            if (!txt.includes('Sign In to AB GADGETZ') && /Transfers|Incomings|Stockswaps/i.test(txt)) {
              swHtml = txt;
              break;
            }
          }
        } catch {}
      }
      if (!swHtml) return out;
      const viewerName = swapNameById[viewerBranchId] || viewerBranchId;
      for (const tblMatch of swHtml.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)) {
        const tblHtml = tblMatch[1];
        const thText = [...tblHtml.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)]
          .map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase())
          .join(' | ');
        const isTransferTbl = thText.includes('SW #') || thText.includes('DESTINATION');
        const isIncomingTbl = !isTransferTbl && thText.includes('SOURCE');
        if (!isTransferTbl && !isIncomingTbl) continue;

        for (const tr of tblHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
          const tds = extractCells(tr[1]);
          if (tds.length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(tds[0])) continue;
          const date = tds[0].slice(0, 10);
          const urlMatch = tr[1].match(/(?:href|data-url|data-href)=["']([^"']*stockswap[^"']+)["']/i)
            || tr[1].match(/['"](\/panel\/[^'"]*stockswap\/[^'"]+)['"]/i);
          const detailUrl = urlMatch ? urlMatch[1] : '';
          const portalRowId = (detailUrl.match(/(\d+)(?:\/)?$/) || [])[1] || '';

          if (isTransferTbl) {
            const swNo = String(tds[1] || '').trim().toUpperCase();
            const destRaw = String(tds[2] || '').trim().toUpperCase();
            const status = String(tds[3] || '').trim().toUpperCase() || 'PENDING';
            const toBranchId = swapBrByName[destRaw] || `br-${destRaw.toLowerCase()}`;
            out.push({
              id: swNo ? `TR-${swNo}` : `TR-${viewerBranchId}-${date}-${portalRowId || out.length}`,
              kind: 'transfer',
              date,
              swNo,
              fromBranchId: viewerBranchId,
              fromBranch: viewerName,
              toBranchId,
              toBranch: swapNameById[toBranchId] || destRaw,
              status,
              source: 'web_stockswap_page',
              viewerBranchId,
              detailUrl,
              items: [],
            });
          } else {
            const srcRaw = String(tds[1] || '').trim().toUpperCase();
            const status = String(tds[2] || '').trim().toUpperCase() || 'PENDING';
            const fromBranchId = swapBrByName[srcRaw] || `br-${srcRaw.toLowerCase()}`;
            out.push({
              id: `IN-${viewerBranchId}-${fromBranchId}-${date}-${portalRowId || out.length}`,
              kind: 'incoming',
              date,
              swNo: '',
              fromBranchId,
              fromBranch: swapNameById[fromBranchId] || srcRaw,
              toBranchId: viewerBranchId,
              toBranch: viewerName,
              status,
              source: 'web_stockswap_page',
              viewerBranchId,
              detailUrl,
              items: [],
            });
          }
        }
      }
      // Best-effort detail fetch for latest 16 rows with direct view links
      const withUrl = out.filter((x) => x.detailUrl && !/^#|^javascript:/i.test(x.detailUrl)).slice(0, 16);
      for (let i = 0; i < withUrl.length; i += 4) {
        await Promise.all(
          withUrl.slice(i, i + 4).map(async (row) => {
            try {
              const targetUrl = row.detailUrl.startsWith('http') ? row.detailUrl : `${PORTAL_BASE}${row.detailUrl.startsWith('/') ? '' : '/'}${row.detailUrl}`;
              const dr = await fetchWithRetry(targetUrl, { headers: { Cookie: cookieHeader(cookieJar) } });
              if (!dr.ok) return;
              const dHtml = await dr.text();
              if (/Sign In to AB GADGETZ/i.test(dHtml)) return;
              const parsed = parseStockSwapDetailItems(dHtml);
              if (parsed.length) row.items = parsed;
            } catch {}
          })
        );
      }
      return out;
    };
    const parseCashierMasterRows = (html) => {
      const rows = [];
      for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const tds = extractCells(tr[1]);
        if (tds.length < 5) continue;
        const itemCode = String(tds[0] || '').trim();
        const itemName = String(tds[1] || '').trim();
        if (!itemCode || !itemName || /^code$/i.test(itemCode) || /^name$/i.test(itemName)) continue;
        const category = String(tds[2] || '').trim();
        const available = parseInt(String(tds[3] || '').replace(/[^0-9-]/g, ''), 10) || 0;
        const unitPrice = Number(String(tds[4] || '').replace(/[^0-9.]/g, '')) || 0;
        const status = String(tds[5] || '').trim().toLowerCase();
        rows.push({ itemCode, itemName, category, available, unitPrice, status });
      }
      return rows;
    };

    const fetchMasterCatalogFromJar = async (cookieJar) => {
      const masterRows = [];
      const seenCodes = new Set();
      let basePath = '/panel/cashier/inventory';
      for (let page = 1; page <= 45; page++) {
        let html = '';
        let ok = false;
        const tryPaths = page === 1 ? ['/panel/cashier/inventory', '/public_html/panel/cashier/inventory'] : [basePath];
        for (const pth of tryPaths) {
          try {
            const r = await fetchWithRetry(`${PORTAL_BASE}${pth}?page=${page}`, { headers: { Cookie: cookieHeader(cookieJar) } });
            if (r.ok) {
              const txt = await r.text();
              if (!txt.includes('Sign In to AB GADGETZ')) {
                const parsed = parseCashierMasterRows(txt);
                if (parsed.length > 0) {
                  html = txt;
                  basePath = pth;
                  ok = true;
                  for (const mr of parsed) {
                    const uk = mr.itemCode.toUpperCase();
                    if (seenCodes.has(uk)) continue;
                    seenCodes.add(uk);
                    masterRows.push(mr);
                  }
                  break;
                }
              }
            }
          } catch {}
        }
        if (!ok || !new RegExp(`[?&]page=${page + 1}\\b`, 'i').test(html)) break;
      }
      return masterRows;
    };

    if (cashierCreds && typeof cashierCreds === 'object') {
      const onlineMap = new Map(liveOnlinePayments.map((r) => [`${r.branch_id}|${r.pay_date}`, r]));
      for (const [branchId, cred] of Object.entries(cashierCreds)) {
        if (!cred?.username || !cred?.password) continue;
        try {
          const cJar = new Map();
          await portalLogin(cred.username, cred.password, cJar);
          if (masterCatalogRows.length === 0) {
            masterCatalogRows = await fetchMasterCatalogFromJar(cJar).catch(() => []);
          }
          const branchSwaps = await fetchWebStockSwapsForBranch(cJar, branchId).catch(() => []);
          if (branchSwaps.length > 0) liveWebStockSwaps.push(...branchSwaps);
          const sRes = await fetchWithRetry(`${PORTAL_BASE}/panel/reports/sales`, { headers: { Cookie: cookieHeader(cJar) } });
          if (!sRes.ok) continue;
          const sHtml = await sRes.text();
          for (const tr of sHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
            const tds = extractCells(tr[1]);
            if (tds.length < 7 || !/^\d{4}-\d{2}-\d{2}$/.test(tds[0])) continue;
            const payDate = tds[0].slice(0, 10);
            const onlineAmt = Number(parseNum(tds[5]).toFixed(2));
            const key = `${branchId}|${payDate}`;
            if (onlineMap.has(key)) onlineMap.get(key).online_amount = onlineAmt;
            else {
              const row = { branch_id: branchId, pay_date: payDate, online_amount: onlineAmt };
              onlineMap.set(key, row);
              liveOnlinePayments.push(row);
            }
          }
        } catch {}
      }
    }
    if (masterCatalogRows.length === 0) {
      masterCatalogRows = await fetchMasterCatalogFromJar(jar).catch(() => []);
    }
  } catch {}

  // Scrape live Web AB Installment Balance Summary & Collection Quota for each branch
  const liveBranchWebSummaries = {};
  for (const b of BRANCHES) {
    try {
      const bRes = await fetchWithRetry(`${PORTAL_BASE}/panel/branches/${b.portalId}`, { headers: { Cookie: cookieHeader(jar) } });
      if (bRes.ok) {
        const bHtml = await bRes.text();
        const idx = bHtml.search(/Installment Balance Summary/i);
        if (idx >= 0) {
          const txt = bHtml.slice(idx, idx + 3500).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
          const curM = txt.match(/Current Month\s+([\d,]+\.\d{2})/i);
          const m46 = txt.match(/4-6 Months\s+([\d,]+\.\d{2})\s+(\d+)\s+Accounts?/i);
          const m712 = txt.match(/7-12 Months\s+([\d,]+\.\d{2})\s+(\d+)\s+Accounts?/i);
          const mQ = txt.match(/Qo?uta\s+([\d,]+\.\d{2})/i);
          const bal4to6 = m46 ? parseNum(m46[1]) : 0;
          const bal7to12 = m712 ? parseNum(m712[1]) : 0;
          const computedQuota = Number((bal4to6 * 0.275 + bal7to12 * 0.11).toFixed(2));
          liveBranchWebSummaries[b.id] = {
            branchId: b.id,
            branchName: b.name,
            currentBalance: curM ? parseNum(curM[1]) : Number((bal4to6 + bal7to12).toFixed(2)),
            bal4to6,
            acct4to6: m46 ? parseInt(m46[2], 10) : 0,
            bal7to12,
            acct7to12: m712 ? parseInt(m712[2], 10) : 0,
            liveQuota: mQ ? parseNum(mQ[1]) : computedQuota,
            computedQuota,
            scrapedAt: new Date().toISOString(),
          };
        }
      }
    } catch {}
  }

  // Fetch latest deliveries from /panel/deliveries (+ latest 40 delivery views)
  const liveDeliveries = [];
  try {
    const dListRes = await fetchWithRetry(`${PORTAL_BASE}/panel/deliveries`, { headers: { Cookie: cookieHeader(jar) } });
    if (dListRes.ok) {
      const dHtml = await dListRes.text();
      const brMap = { MOLAVE: 'br-molave', TAMBULIG: 'br-tambulig', BONIFACIO: 'br-bonifacio' };
      const dHeaders = [];
      for (const tr of dHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const tds = extractCells(tr[1]);
        if (tds.length < 4 || !/^\d{4}-\d{2}-\d{2}$/.test(tds[0].trim())) continue;
        const linkMatch = tr[1].match(/href=["']\/panel\/deliveries\/view\/(\d+)["']/i);
        const portalDeliveryId = linkMatch ? parseInt(linkMatch[1], 10) : 0;
        const branchId = brMap[String(tds[2] || '').trim().toUpperCase()] || '';
        if (!portalDeliveryId || !branchId) continue;
        dHeaders.push({
          portalDeliveryId,
          deliveryDate: tds[0].trim().slice(0, 10),
          deliveryNo: String(tds[1] || '').trim(),
          branchId,
          status: String(tds[3] || 'RECEIVED').trim().toUpperCase(),
        });
      }
      const targetHeaders = dHeaders.slice(0, 40);
      for (let i = 0; i < targetHeaders.length; i += 4) {
        const chunk = targetHeaders.slice(i, i + 4);
        const done = await Promise.all(
          chunk.map(async (h) => {
            try {
              const vRes = await fetchWithRetry(`${PORTAL_BASE}/panel/deliveries/view/${h.portalDeliveryId}`, { headers: { Cookie: cookieHeader(jar) } });
              if (!vRes.ok) return { ...h, totalDeliveredQty: 0, totalReceivedQty: 0, totalAmount: 0, items: [] };
              const vHtml = await vRes.text();
              const items = [];
              let totD = 0, totR = 0, totAmt = 0;
              for (const tr of vHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
                const tds = extractCells(tr[1]);
                if (tds.length < 6) continue;
                const code = String(tds[0] || '').replace(/\s+/g, ' ').trim();
                const productName = String(tds[1] || '').trim();
                if (!code || code.toUpperCase() === 'TOTAL' || code.toUpperCase() === 'CODE:') continue;
                const deliveredQty = parseInt(String(tds[2] || '0').replace(/[^0-9-]/g, ''), 10) || 0;
                const receivedQty = parseInt(String(tds[3] || '0').replace(/[^0-9-]/g, ''), 10) || 0;
                const lineAmount = parseNum(tds[4]);
                items.push({
                  code,
                  productName,
                  productId: '',
                  deliveredQty,
                  receivedQty,
                  lineAmount,
                  unitSrp: deliveredQty > 0 ? Number((lineAmount / deliveredQty).toFixed(2)) : 0,
                  itemStatus: String(tds[5] || '').trim().toUpperCase(),
                });
                totD += deliveredQty;
                totR += receivedQty;
                totAmt += lineAmount;
              }
              return { ...h, totalDeliveredQty: totD, totalReceivedQty: totR, totalAmount: Number(totAmt.toFixed(2)), items };
            } catch {
              return { ...h, totalDeliveredQty: 0, totalReceivedQty: 0, totalAmount: 0, items: [] };
            }
          })
        );
        liveDeliveries.push(...done);
      }
    }
  } catch {}

  // Enrich liveInstallments (last ~48 months) with account_no, customer_name, balance, status, and contact_no from /panel/installments
  // Also recover any open active accounts present in /panel/installments that /panel/franchise/installments skipped (e.g. TM-09-486-26).
  try {
    const cutoff14 = new Date(now.getTime() - 1460 * 86400000).toISOString().slice(0, 10);
    const brByUpper = new Map(BRANCHES.map((b) => [b.name.toUpperCase(), b.id]));
    const brNameById = Object.fromEntries(BRANCHES.map((b) => [b.id, b.name]));
    const rawFranchiseCount = liveInstallments.length;
    const listRows = [];
    let pagesFetched = 0;
    for (let page = 1; page <= 400; page++) {
      let r = null;
      try {
        r = await fetchWithRetry(`${PORTAL_BASE}/panel/installments?page=${page}`, { headers: { Cookie: cookieHeader(jar) } });
      } catch {
        continue;
      }
      if (!r || !r.ok) continue;
      pagesFetched++;
      const html = await r.text();
      const cleanHtml = html.replace(/<!--[\s\S]*?-->/g, ' ');
      let rows = 0;
      let oldRowsOnPage = 0;
      for (const tr of cleanHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const tds = extractCells(tr[1]);
        if (tds.length < 8 || !/^\d{4}-\d{2}-\d{2}/.test(tds[0])) continue;
        rows++;
        const saleDate = tds[0].slice(0, 10);
        if (saleDate < cutoff14) { oldRowsOnPage++; continue; }
        const branchId = brByUpper.get(String(tds[6] || '').trim().toUpperCase());
        if (!branchId) continue;
        const { unitClean, acctNo } = mathCore.parseInstallmentCell(tds[1]);
        const custName = String(tds[2] || '').trim();
        const mon = parseNum(tds[3]);
        const bal = parseNum(tds[5]);
        const st = String(tds[7] || '').trim().toLowerCase();
        const ph = allPhoneByAcct.get(`${branchId}::${acctNo.toUpperCase()}`) || allPhoneByName.get(`${branchId}::${custName.toUpperCase()}`) || '';
        listRows.push({ branchId, saleDate, unitClean, acctNo, custName, mon, bal, st, ph });
      }
      if (rows === 0 || oldRowsOnPage === rows || !html.includes(`page=${page + 1}`)) break;
    }

    const recStats = mathCore.reconcileInstallmentsWithList({
      liveInstallments,
      listRows,
      branchNames: brNameById,
    });
    const branchOpenSummary = {};
    for (const b of BRANCHES) {
      const openRows = liveInstallments.filter(
        (x) => x.branch_id === b.id && Number(x.balance) > 0 && !/^(paid|fully paid|closed|canceled|cancelled|void|repo)$/i.test(String(x.status || '').trim())
      );
      branchOpenSummary[b.id] = {
        openCount: openRows.length,
        openBal: Number(openRows.reduce((s, x) => s + (Number(x.balance) || 0), 0).toFixed(2)),
      };
    }
    console.log('[Installments Sync]', JSON.stringify({ pagesFetched, rawFranchiseCount, listRows: listRows.length, ...recStats, branchOpenSummary }));
  } catch {}

  const liveAbWebMonthlySummary = prevAbSummary && typeof prevAbSummary === 'object' ? { ...prevAbSummary } : {};
  const liveWebAccountGroups = {};
  const hasPrevDashHistory = Object.keys(liveAbWebMonthlySummary).length >= 12;
  const maxDashMonths = hasPrevDashHistory ? 2 : 48;
  try {
    const dashRes = await fetchWithRetry(`${PORTAL_BASE}/panel/franchise`, { headers: { Cookie: cookieHeader(jar) } });
    if (dashRes.ok) {
      const dashHtml = await dashRes.text();
      const dashCsrf = dashHtml.match(/<form action="\/panel\/franchise" method="post">[\s\S]*?name="_token" value="([^"]+)"/i)?.[1];
      if (dashCsrf) {
        const parseBranchDash = (plainAll, bName) => {
          const re = new RegExp(`${bName}\\s+Summary\\s+DOWNPAYMENTS([\\s\\S]*?)(?=BONIFACIO\\s+Summary\\s+DOWNPAYMENTS|MOLAVE\\s+Summary\\s+DOWNPAYMENTS|TAMBULIG\\s+Summary\\s+DOWNPAYMENTS|Server Time:|$)`, 'i');
          const m = plainAll.match(re);
          if (!m) return null;
          const clean = 'DOWNPAYMENTS' + m[1];
          const grab = (label) => {
            const rm = clean.match(new RegExp(`\\b${label}\\s*₱\\s*([\\d,.-]+)`, 'i'));
            return rm ? Number(rm[1].replace(/,/g, '')) || 0 : 0;
          };
          return {
            downpayments: grab('DOWNPAYMENTS'),
            insUnitProfit: grab('INS\\.\\s*UNIT\\s*PROFIT'),
            cashSales: grab('CASH\\s*SALES'),
            salesIncome: grab('SALES\\s*INCOME'),
            payments: grab('PAYMENTS'),
            interestIncome: grab('INTEREST\\s*INCOME'),
            otherIncome: grab('OTHER\\s*INCOME'),
            expenses: grab('EXPENSES'),
            grossSales: grab('GROSS\\s*SALES'),
            netProfit: grab('NET\\s*PROFIT'),
          };
        };
        let emptyDashStreak = 0;
        for (let mOffset = 0; mOffset < maxDashMonths; mOffset++) {
          const dt = new Date(now.getFullYear(), now.getMonth() - mOffset, 1);
          const dy = String(dt.getFullYear());
          const dm = String(dt.getMonth() + 1).padStart(2, '0');
          const ym = `${dy}-${dm}`;
          if (ym < '2023-01') break;
          try {
            const pRes = await fetchWithRetry(`${PORTAL_BASE}/panel/franchise`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookieHeader(jar) },
              body: new URLSearchParams({ _token: dashCsrf, month: dm, year: dy }).toString(),
            });
            if (!pRes.ok) continue;
            const pHtml = await pRes.text();
            const plainAll = pHtml.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#8369;/g, '₱').replace(/\s+/g, ' ');
            const bon = parseBranchDash(plainAll, 'BONIFACIO');
            const mol = parseBranchDash(plainAll, 'MOLAVE');
            const tam = parseBranchDash(plainAll, 'TAMBULIG');
            const hasActivity = [bon, mol, tam].some((x) => x && (x.grossSales !== 0 || x.expenses !== 0 || x.netProfit !== 0));
            if (hasActivity) {
              emptyDashStreak = 0;
              liveAbWebMonthlySummary[ym] = {
                'br-bonifacio': bon,
                'br-molave': mol,
                'br-tambulig': tam,
              };
            } else if (++emptyDashStreak >= 3) {
              break;
            }
          } catch {}
        }
      }
    }
  } catch {}

  return { inventoryByBranch: result, stockCardsByBranch, succeededCodesByBranch, liveInstallments, livePayments, liveOnlinePayments, liveExpenses, livePastDues, liveDeliveries, liveTransactions, liveBranchWebSummaries, liveRepos, liveDeposits, depositBranchesOk: [...depositBranchesOk], liveAbWebMonthlySummary, masterCatalogRows, liveWebStockSwaps, liveWebAccountGroups };
}

const PHONE_CATEGORIES = new Set(['CELLPHONES', 'REPO', 'KEYPAD CELLPHONES']);
const KNOWN_BRANDS = [
  ['infinix', 'Infinix'], ['tecno', 'Tecno'], ['realme', 'Realme'], ['itel', 'Itel'], ['redmi', 'Redmi'],
  ['vivo', 'Vivo'], ['samsung', 'Samsung'], ['nubia', 'Nubia'], ['oppo', 'Oppo'], ['apple', 'Apple'],
  ['iphone', 'Apple'], ['ipad', 'Apple'], ['poco', 'Poco'], ['honor', 'Honor'], ['zte', 'ZTE'], ['tcl', 'TCL'],
  ['bts', 'BTS'], ['brodu', 'Brodu'], ['bavin', 'Bavin'], ['orashare', 'Orashare'], ['romoss', 'Romoss'],
  ['awei', 'Awei'], ['haylou', 'Haylou'], ['jbl', 'JBL'], ['t&g', 'T&G'],
];

function parseWebAccountGroupsHtml(html) {
  const rows = [];
  const tbody = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] || html;
  const trMatches = [...tbody.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  for (const tr of trMatches) {
    const tds = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      m[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim()
    );
    if (tds.length < 8) continue;
    const groupLabel = tds[1] || '';
    if (!/CY\s*\d{4}/i.test(groupLabel)) continue;
    const year = parseInt(tds[2], 10) || 0;
    const totalAccounts = parseInt(tds[3].replace(/,/g, ''), 10) || 0;
    const activeAccounts = parseInt(tds[4].replace(/,/g, ''), 10) || 0;
    const paidAccounts = parseInt(tds[5].replace(/,/g, ''), 10) || 0;
    const balance = parseNum(tds[6]);
    const incText = tds[8] || tds[7] || '';
    const parseInc = (amtRe) => {
      const m = incText.match(new RegExp(`${amtRe}\\s*(claimed|to\\s*claim|no)`, 'i'));
      if (!m) return 'no';
      const st = m[1].toLowerCase().replace(/\s+/g, '_');
      return st === 'claimed' ? 'claimed' : (st === 'to_claim' ? 'to_claim' : 'no');
    };
    rows.push({
      groupLabel,
      year,
      totalAccounts,
      activeAccounts,
      paidAccounts,
      balance,
      incentiveStates: {
        30000: parseInc('30,000\\.00'),
        20000: parseInc('20,000\\.00'),
        10000: parseInc('10,000\\.00'),
        5000: parseInc('5,000\\.00'),
        1: parseInc('1\\.00'),
      },
    });
  }
  return rows;
}

// Builds a catalog entry for an item that exists on the AB website but not in our product list.
function makePortalProduct(row) {
  const name = row.itemName.trim();
  const firstWord = name.split(/\s+/)[0].toLowerCase();
  const brand = (KNOWN_BRANDS.find(([k]) => firstWord.startsWith(k)) || [null, 'Other'])[1];
  const isPhone = PHONE_CATEGORIES.has(row.category.toUpperCase()) && row.unitPrice >= 2500;
  return {
    id: `portal-${row.itemCode.toUpperCase().replace(/[^A-Z0-9]+/g, '-')}`,
    sku: row.itemCode,
    brand,
    model: name,
    name,
    category: row.category,
    website_codes: row.itemCode,
    product_type: isPhone ? 'Cellphones' : 'Accessories',
    unit: 'pc',
    cost_price: 0,
    base_price: row.unitPrice,
    image_urls: '',
    lifecycle_status: 'Active',
  };
}

const normCode = (s) => String(s || '').toUpperCase().replace(/\s+/g, '');

async function main() {
  const products = seedSnapshot.products.map((p) => ({ ...p }));
  const branchPrice = new Map(); // `${branchId}::${productId}` -> price from the AB website
  const newProducts = new Set(); // ids of items auto-added from the AB website
  const invMap = new Map(seedSnapshot.branch_inventory.map((r) => [`${r.branch_id}::${r.product_id}`, { ...r }]));
  const ruleMap = new Map(seedSnapshot.customer_catalog_rules.map((r) => [`${r.customer_id}::${r.product_id}`, Boolean(r.is_visible)]));

  const codeToProduct = new Map();
  for (const p of products) {
    const rawCodes = String(p.website_codes || p.sku || '').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
    for (const c of rawCodes) {
      codeToProduct.set(c, p);
    }
  }

  const user = process.env.PORTAL_USERNAME;
  const pass = process.env.PORTAL_PASSWORD;
  let liveSynced = false;
  let liveSyncNote = 'No portal credentials provided; using last published snapshot.';
  let allMovements = Array.isArray(seedSnapshot.inventory_movements) ? [...seedSnapshot.inventory_movements] : [];
  let allInstallments = Array.isArray(seedSnapshot.portal_installments) ? [...seedSnapshot.portal_installments] : [];
  let allPayments = Array.isArray(seedSnapshot.portal_payments) ? [...seedSnapshot.portal_payments] : [];
  let allExpenses = Array.isArray(seedSnapshot.portal_expenses) ? [...seedSnapshot.portal_expenses] : [];
  let allPastDues = Array.isArray(seedSnapshot.portal_past_dues) ? [...seedSnapshot.portal_past_dues] : [];
  let allTransactions = Array.isArray(seedSnapshot.portal_transactions) ? [...seedSnapshot.portal_transactions] : [];
  let allDeliveries = Array.isArray(seedSnapshot.portal_deliveries)
    ? seedSnapshot.portal_deliveries.map((d) => ({
        portalDeliveryId: d.portal_delivery_id,
        deliveryDate: d.delivery_date,
        deliveryNo: d.delivery_no,
        branchId: d.branch_id,
        status: d.status,
        totalDeliveredQty: d.total_delivered_qty || 0,
        totalReceivedQty: d.total_received_qty || 0,
        totalAmount: d.total_amount || 0,
        items: (() => { try { return JSON.parse(d.items_json || '[]'); } catch { return []; } })(),
      }))
    : [];
  const prevInvMap = new Map(seedSnapshot.branch_inventory.map((r) => [`${r.branch_id}::${r.product_id}`, Number(r.qty_on_hand) || 0]));

  let prevAbSummary = {};
  let prevOnlinePayments = [];
  let prevSyncedAt = '';
  let prevBranchWebSummaries = {};
  let allRepos = [];
  let allDeposits = [];
  let allWebStockSwaps = [];
  let allWebAccountGroups = {};
  // Load previously deployed live state from GitHub Pages so downtime or partial scrapes never wipe live history
  try {
    const prevRes = await fetch(`https://ab-gadgetz.github.io/data/admin-bundle.json?cb=${Date.now()}`);
    if (prevRes.ok) {
      const prevBundle = await prevRes.json();
      prevSyncedAt = String(prevBundle?.syncedAt || '');
      if (prevBundle?.abWebMonthlySummary && typeof prevBundle.abWebMonthlySummary === 'object') {
        prevAbSummary = prevBundle.abWebMonthlySummary;
      }
      if (Array.isArray(prevBundle?.portal_online_payments)) {
        prevOnlinePayments = prevBundle.portal_online_payments;
      }
      if (prevBundle?.branchWebSummaries && typeof prevBundle.branchWebSummaries === 'object') {
        prevBranchWebSummaries = prevBundle.branchWebSummaries;
      }
      if (Array.isArray(prevBundle?.allInstallments) && prevBundle.allInstallments.length > 0) {
        allInstallments = prevBundle.allInstallments;
      }
      if (Array.isArray(prevBundle?.allExpenses) && prevBundle.allExpenses.length > 0) {
        allExpenses = prevBundle.allExpenses;
      }
      if (Array.isArray(prevBundle?.allPastDues) && prevBundle.allPastDues.length > 0) {
        allPastDues = prevBundle.allPastDues;
      }
      if (Array.isArray(prevBundle?.allRepos) && prevBundle.allRepos.length > 0) {
        allRepos = prevBundle.allRepos;
      }
      if (Array.isArray(prevBundle?.allDeposits) && prevBundle.allDeposits.length > 0) {
        allDeposits = prevBundle.allDeposits;
      }
      if (Array.isArray(prevBundle?.allDeliveries) && prevBundle.allDeliveries.length > 0) {
        allDeliveries = prevBundle.allDeliveries;
      }
      if (Array.isArray(prevBundle?.webStockSwaps) && prevBundle.webStockSwaps.length > 0) {
        allWebStockSwaps = prevBundle.webStockSwaps;
      }
      if (prevBundle?.webAccountGroups && typeof prevBundle.webAccountGroups === 'object') {
        allWebAccountGroups = { ...prevBundle.webAccountGroups };
      }
      if (Array.isArray(prevBundle?.portal_transactions) && prevBundle.portal_transactions.length > 0) {
        const txM = new Map(allTransactions.map((t) => [`${t.branch_id}::${t.order_no}`, t]));
        for (const t of prevBundle.portal_transactions) {
          txM.set(`${t.branch_id}::${t.order_no}`, t);
        }
        allTransactions = [...txM.values()];
      }
      if (Array.isArray(prevBundle?.allPayments) && prevBundle.allPayments.length > 0) {
        const payKey = (p) => p?.pay_id
          ? `id:${p.pay_id}`
          : `${p.branch_id || ''}|${String(p.payment_date || '').slice(0, 10)}|${String(p.account_no || '').trim().toUpperCase()}|${Math.round(Number(p.amount) || 0)}`;
        const pMap = new Map(allPayments.map((p) => [payKey(p), p]));
        for (const p of prevBundle.allPayments) {
          if (p?.payment_date) pMap.set(payKey(p), p);
        }
        allPayments = [...pMap.values()];
      }
      if (Array.isArray(prevBundle?.inventory?.items) && prevBundle.inventory.items.length > 0) {
        const byProdId = new Map(products.map((p) => [p.id, p]));
        for (const item of prevBundle.inventory.items) {
          if (!item?.id) continue;
          let p = byProdId.get(item.id);
          if (!p) {
            p = {
              id: item.id,
              sku: item.sku || item.id,
              brand: item.brand || 'OTHER',
              model: item.model || item.name || item.sku,
              name: item.name || item.model || item.sku,
              category: item.category || 'Cellphones',
              website_codes: item.website_codes || item.sku || '',
              product_type: item.product_type || 'Cellphones',
              unit: item.unit || 'pc',
              cost_price: Number(item.cost_price) || 0,
              base_price: Number(item.base_price) || 0,
              image_urls: '',
              lifecycle_status: item.lifecycle_status || 'Active',
            };
            products.push(p);
            byProdId.set(p.id, p);
            for (const c of String(p.website_codes || p.sku || '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean)) {
              if (!codeToProduct.has(c)) codeToProduct.set(c, p);
            }
          } else if (Number(item.base_price) > 0) {
            p.base_price = Number(item.base_price);
          }
          for (const b of BRANCHES) {
            const cell = item.byBranch?.[b.id];
            if (cell) {
              const qh = Number(cell.qtyOnHand) || 0;
              prevInvMap.set(`${b.id}::${item.id}`, qh);
              const existingCell = invMap.get(`${b.id}::${item.id}`);
              invMap.set(`${b.id}::${item.id}`, {
                branch_id: b.id,
                product_id: item.id,
                qty_on_hand: qh,
                qty_reserved: Number(cell.qtyReserved) || 0,
                reorder_point: existingCell?.reorder_point ?? Number(cell.reorderPoint) ?? 2,
                max_stock: existingCell?.max_stock ?? Number(cell.maxStock) ?? 6,
              });
              if (Number(cell.branchPrice) > 0) branchPrice.set(`${b.id}::${item.id}`, Number(cell.branchPrice));
            }
          }
        }
        // Explicitly keep prd-bavin-093 baseline at 4 so fixing its code whitespace doesn't log a false +4 restock
        if (prevInvMap.get('br-bonifacio::prd-bavin-093') === 0) {
          prevInvMap.set('br-bonifacio::prd-bavin-093', 4);
        }
      }
      if (Array.isArray(prevBundle?.catalogRules) && prevBundle.catalogRules.length > 0) {
        for (const r of prevBundle.catalogRules) {
          if (r?.customer_id && r?.product_id) {
            ruleMap.set(`${r.customer_id}::${r.product_id}`, Boolean(r.is_visible));
          }
        }
      }
      if (Array.isArray(prevBundle?.allMovements)) {
        const cleanPrev = prevBundle.allMovements.filter((m) => m.id !== 'live-br-bonifacio-prd-bavin-093');
        const seenIds = new Set(cleanPrev.map((m) => String(m.id)));
        for (const m of allMovements) {
          if (!seenIds.has(String(m.id))) cleanPrev.push(m);
        }
        allMovements = cleanPrev;
      }
    }
  } catch {}

  let liveBranchWebSummaries = { ...prevBranchWebSummaries };
  let abWebMonthlySummary = { ...prevAbSummary };
  let allOnlinePayments = [...(seedSnapshot.portal_online_payments || []), ...prevOnlinePayments];
  const partialWarnings = [];
  if (user && pass) {
    try {
      const {
        inventoryByBranch: liveData,
        stockCardsByBranch: fetchedStockCards,
        succeededCodesByBranch,
        liveInstallments: fetchedInstallments,
        livePayments: fetchedPayments,
        liveOnlinePayments: fetchedOnlinePayments,
        liveExpenses: fetchedExpenses,
        livePastDues: fetchedPastDues,
        liveDeliveries: fetchedDeliveries,
        liveTransactions: fetchedTransactions,
        liveBranchWebSummaries: fetchedWebSummaries,
        liveRepos: fetchedRepos,
        liveDeposits: fetchedDeposits,
        depositBranchesOk: fetchedDepositBranchesOk,
        liveAbWebMonthlySummary: fetchedAbWebMonthlySummary,
        masterCatalogRows: fetchedMasterCatalogRows,
        liveWebStockSwaps: fetchedWebStockSwaps,
        liveWebAccountGroups: fetchedWebAccountGroups,
      } = await loginAndFetchPortal(user, pass, prevAbSummary);
      if (fetchedWebAccountGroups && typeof fetchedWebAccountGroups === 'object') {
        for (const [bid, rows] of Object.entries(fetchedWebAccountGroups)) {
          if (Array.isArray(rows) && rows.length > 0) allWebAccountGroups[bid] = rows;
        }
      }
      if (Array.isArray(fetchedWebStockSwaps) && fetchedWebStockSwaps.length > 0) {
        const swMap = new Map(allWebStockSwaps.map((w) => [w.id, w]));
        for (const w of fetchedWebStockSwaps) {
          const mappedItems = (w.items || []).map((it) => ({
            ...it,
            productId:
              it.productId ||
              codeToProduct.get(String(it.code || '').replace(/\s+/g, '').toUpperCase())?.id ||
              codeToProduct.get(String(it.code || '').trim().toUpperCase())?.id ||
              '',
          }));
          swMap.set(w.id, { ...w, items: mappedItems });
        }
        allWebStockSwaps = [...swMap.values()].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 300);
      }
      if (fetchedAbWebMonthlySummary && Object.keys(fetchedAbWebMonthlySummary).length > 0) {
        abWebMonthlySummary = fetchedAbWebMonthlySummary;
      }
      if (Array.isArray(fetchedOnlinePayments) && fetchedOnlinePayments.length > 0) {
        const opMap = new Map(allOnlinePayments.map((o) => [`${o.branch_id}::${o.pay_date}`, o]));
        for (const o of fetchedOnlinePayments) {
          opMap.set(`${o.branch_id}::${o.pay_date}`, o);
        }
        allOnlinePayments = [...opMap.values()].sort((a, b) => String(b.pay_date).localeCompare(String(a.pay_date)));
      }
      if (fetchedWebSummaries && Object.keys(fetchedWebSummaries).length > 0) {
        liveBranchWebSummaries = { ...liveBranchWebSummaries, ...fetchedWebSummaries };
      }
      if (Array.isArray(fetchedRepos) && fetchedRepos.length > 0) {
        if (allRepos.length === 0 || fetchedRepos.length >= Math.floor(allRepos.length * 0.5)) {
          allRepos = fetchedRepos;
        } else {
          partialWarnings.push(`Repo list shrank abnormally (${fetchedRepos.length} vs ${allRepos.length}) -> kept snapshot`);
        }
      }
      if (Array.isArray(fetchedDepositBranchesOk) && fetchedDepositBranchesOk.length > 0) {
        const okSet = new Set(fetchedDepositBranchesOk);
        const preserved = allDeposits.filter((d) => !okSet.has(d.branch_id));
        allDeposits = [...preserved, ...(Array.isArray(fetchedDeposits) ? fetchedDeposits : [])];
      }
      if (Array.isArray(fetchedTransactions) && fetchedTransactions.length > 0) {
        const txMap = new Map(allTransactions.map((t) => [`${t.branch_id}::${t.order_no}`, t]));
        for (const t of fetchedTransactions) {
          txMap.set(`${t.branch_id}::${t.order_no}`, t);
        }
        allTransactions = [...txMap.values()].sort((a, b) => String(b.tx_date).localeCompare(String(a.tx_date)));
      }
      if (fetchedDeliveries && fetchedDeliveries.length > 0) {
        const delivAlnumMap = new Map();
        for (const [k, v] of codeToProduct.entries()) {
          const al = String(k || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
          if (al && !delivAlnumMap.has(al)) delivAlnumMap.set(al, v);
        }
        allDeliveries = fetchedDeliveries.map((d) => ({
          ...d,
          items: (d.items || []).map((it) => {
            const rawC = String(it.code || '').trim().toUpperCase();
            return {
              ...it,
              productId:
                it.productId ||
                codeToProduct.get(rawC)?.id ||
                codeToProduct.get(rawC.replace(/\s+/g, ''))?.id ||
                delivAlnumMap.get(rawC.replace(/[^A-Z0-9]/gi, ''))?.id ||
                '',
            };
          }),
        }));
      }
      if (fetchedInstallments.length > 0) {
        if (allInstallments.length === 0 || fetchedInstallments.length >= Math.floor(allInstallments.length * 0.85)) {
          const fetchedAcctSet = new Set(
            fetchedInstallments
              .filter((x) => x.account_no)
              .map((x) => `${x.branch_id || ''}::${String(x.account_no).trim().toUpperCase()}`)
          );
          const repoAcctSet = new Set(
            allRepos
              .filter((r) => r.account_no)
              .map((r) => `${r.branch_id || ''}::${String(r.account_no).trim().toUpperCase()}`)
          );
          const preservedPreRepo = allInstallments
            .filter((oldInst) => {
              if (!oldInst.account_no) return false;
              const k = `${oldInst.branch_id || ''}::${String(oldInst.account_no).trim().toUpperCase()}`;
              return !fetchedAcctSet.has(k) && repoAcctSet.has(k);
            })
            .map((oldInst) => ({ ...oldInst, status: 'repo' }));
          allInstallments = [...fetchedInstallments, ...preservedPreRepo].sort((a, b) => String(b.sale_date).localeCompare(String(a.sale_date)));
        } else {
          partialWarnings.push(`Installments shrank abnormally (${fetchedInstallments.length} vs ${allInstallments.length}) -> kept snapshot`);
        }
      }
      if (fetchedPayments.length > 0) {
        const minFetchedPayDate = fetchedPayments.reduce((min, p) => {
          const d = String(p.payment_date || '').slice(0, 10);
          return d && (!min || d < min) ? d : min;
        }, '');
        const payBoundaryKey = (p) => `${p.branch_id || ''}|${String(p.payment_date || '').slice(0, 10)}|${String(p.account_no || '').trim().toUpperCase()}|${Math.round(Number(p.amount) || 0)}`;
        const boundaryKeys = new Set(
          fetchedPayments
            .filter((p) => String(p.payment_date || '').slice(0, 10) === minFetchedPayDate)
            .map(payBoundaryKey)
        );
        const priorPayments = minFetchedPayDate
          ? allPayments.filter((p) => {
              const d = String(p.payment_date || '').slice(0, 10);
              return d && (d < minFetchedPayDate || (d === minFetchedPayDate && !boundaryKeys.has(payBoundaryKey(p))));
            })
          : [];
        allPayments = [...priorPayments, ...fetchedPayments].sort((a, b) => String(b.payment_date).localeCompare(String(a.payment_date)));
      }
      if (fetchedExpenses.length > 0) {
        const minFetchedExpDate = fetchedExpenses.reduce((min, e) => {
          const d = String(e.expense_date || '').slice(0, 10);
          return d && (!min || d < min) ? d : min;
        }, '');
        const expBoundaryKey = (e) => `${e.branch_id || ''}|${String(e.expense_date || '').slice(0, 10)}|${String(e.title || '').trim().toUpperCase()}|${Math.round(Number(e.amount) || 0)}`;
        const expBoundaryKeys = new Set(
          fetchedExpenses
            .filter((e) => String(e.expense_date || '').slice(0, 10) === minFetchedExpDate)
            .map(expBoundaryKey)
        );
        const priorExpenses = minFetchedExpDate
          ? allExpenses.filter((e) => {
              const d = String(e.expense_date || '').slice(0, 10);
              return d && (d < minFetchedExpDate || (d === minFetchedExpDate && !expBoundaryKeys.has(expBoundaryKey(e))));
            })
          : [];
        allExpenses = [...priorExpenses, ...fetchedExpenses].sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date)));
      }
      if (fetchedPastDues.length > 0) {
        if (allPastDues.length === 0 || fetchedPastDues.length >= Math.floor(allPastDues.length * 0.4)) {
          allPastDues = fetchedPastDues.sort((a, b) => String(b.release_date).localeCompare(String(a.release_date)));
        } else {
          partialWarnings.push(`Past dues shrank abnormally (${fetchedPastDues.length} vs ${allPastDues.length}) -> kept snapshot`);
        }
      }
      const nowIso = new Date().toISOString();
      const liveCardMovements = [];
      const replacedProdBranchKeys = new Set();
      for (const [branchId, rows] of liveData.entries()) {
        const bObj = BRANCHES.find((x) => x.id === branchId);
        let prevBranchStocked = 0;
        for (const p of products) {
          if ((Number(invMap.get(`${branchId}::${p.id}`)?.qty_on_hand) || 0) > 0) prevBranchStocked++;
        }
        if ((!Array.isArray(rows) || rows.length === 0) && prevBranchStocked > 5) {
          partialWarnings.push(`${bObj?.name || branchId} stock scrape empty -> kept last ${prevBranchStocked} stocked SKUs`);
          continue;
        }
        // Live portal is the source of truth for stock: preserve thresholds, zero out available, then apply portal counts.
        for (const p of products) {
          const prevCell = invMap.get(`${branchId}::${p.id}`);
          invMap.set(`${branchId}::${p.id}`, {
            branch_id: branchId,
            product_id: p.id,
            qty_on_hand: 0,
            qty_reserved: 0,
            reorder_point: prevCell?.reorder_point ?? 2,
            max_stock: prevCell?.max_stock ?? 6,
          });
        }
        const totals = new Map();
        for (const row of rows) {
          let prod = codeToProduct.get(row.itemCode.trim().toUpperCase());

          // Brand-new item on the AB website that is not in our product list yet:
          // import active SKUs even if currently 0-stock so they appear in Admin & POS search.
          if (!prod && (row.available > 0 || row.hasMonthlyMove || row.unitPrice > 0) && row.itemName) {
            prod = makePortalProduct(row);
            products.push(prod);
            codeToProduct.set(row.itemCode.trim().toUpperCase(), prod);
            newProducts.add(prod.id);
          }
          if (!prod) continue;

          totals.set(prod.id, (totals.get(prod.id) || 0) + Math.max(0, row.available));
          // Price on the AB website is the source of truth (per branch).
          if (row.unitPrice > 0 && (row.available > 0 || row.hasMonthlyMove)) {
            branchPrice.set(`${branchId}::${prod.id}`, row.unitPrice);
          } else if (row.unitPrice > 0 && !(Number(prod.base_price) > 0)) {
            prod.base_price = row.unitPrice;
          }
        }
        for (const [pid, qty] of totals.entries()) {
          const prevCell = invMap.get(`${branchId}::${pid}`);
          invMap.set(`${branchId}::${pid}`, {
            branch_id: branchId,
            product_id: pid,
            qty_on_hand: qty,
            qty_reserved: 0,
            reorder_point: prevCell?.reorder_point ?? 2,
            max_stock: prevCell?.max_stock ?? 6,
          });
        }

        // Track only products whose Stock Card fetch actually succeeded so we never wipe failed/older products
        for (const codeUpper of succeededCodesByBranch?.get(branchId) || []) {
          const prod = codeToProduct.get(codeUpper);
          if (prod) replacedProdBranchKeys.add(`${branchId}::${prod.id}`);
        }

        // Convert actual portal Stock Card daily entries into movements for Activity Log & Daily Inventory PDF
        const cardEntries = fetchedStockCards?.get(branchId) || [];
        let cardIdx = 0;
        for (const ce of cardEntries) {
          let prod = codeToProduct.get(String(ce.itemCode || '').trim().toUpperCase());
          if (!prod && ce.itemName) {
            prod = makePortalProduct(ce);
            products.push(prod);
            codeToProduct.set(String(ce.itemCode || '').trim().toUpperCase(), prod);
            newProducts.add(prod.id);
          }
          if (!prod) continue;
          replacedProdBranchKeys.add(`${branchId}::${prod.id}`);
          const isSale = ce.txType === 'ORDER' || ce.txType === 'INSTALLMENT';
          const mType = isSale ? `STOCKCARD_SALE_${ce.txType}` : `STOCKCARD_${ce.txType}`;
          liveCardMovements.push({
            id: `sc-${branchId}-${prod.id}-${ce.dateStr}-${ce.ref || cardIdx++}`,
            branch_id: branchId,
            branch_name: bObj ? bObj.name : branchId,
            product_id: prod.id,
            sku: prod.sku,
            product_name: prod.name,
            brand: prod.brand,
            model: prod.model || prod.name,
            product_type: prod.product_type || 'Cellphones',
            base_price: branchPrice.get(`${branchId}::${prod.id}`) ?? prod.base_price,
            delta_qty: ce.deltaQty,
            ref_no: String(ce.ref || '').trim(),
            remarks: ce.remarks || '',
            movement_type: mType,
            recorded_at: `${ce.dateStr}T12:00:00.000Z`,
          });
        }
      }
      if (liveCardMovements.length > 0) {
        const preservedPrev = allMovements.filter((m) => !replacedProdBranchKeys.has(`${m.branch_id}::${m.product_id}`));
        allMovements = [...liveCardMovements, ...preservedPrev].sort((a, b) =>
          String(b.recorded_at).localeCompare(String(a.recorded_at))
        );
      }

      // Merge Web AB Master Inventory (e.g. /panel/cashier/inventory: zero-stock APPLIANCES, SPEAKERS, new SKUs)
      if (Array.isArray(fetchedMasterCatalogRows) && fetchedMasterCatalogRows.length > 0) {
        const normCodeMap = new Map();
        for (const [k, v] of codeToProduct.entries()) {
          normCodeMap.set(normCode(k), v);
        }
        for (const mr of fetchedMasterCatalogRows) {
          if (!mr.itemCode || !mr.itemName) continue;
          if (mr.status && mr.status.includes('inactive')) continue;
          if (/\bREPO\b/i.test(mr.category || '')) continue;
          if (/\bFREEBIE\b|\bPROMO\b/i.test(mr.itemName) && (Number(mr.unitPrice) || 0) <= 50) continue;
          const upCode = mr.itemCode.trim().toUpperCase();
          let prod = codeToProduct.get(upCode) || normCodeMap.get(normCode(upCode));
          if (!prod) {
            prod = makePortalProduct(mr);
            products.push(prod);
            codeToProduct.set(upCode, prod);
            normCodeMap.set(normCode(upCode), prod);
            newProducts.add(prod.id);
            for (const br of BRANCHES) {
              if (!invMap.has(`${br.id}::${prod.id}`)) {
                invMap.set(`${br.id}::${prod.id}`, {
                  branch_id: br.id,
                  product_id: prod.id,
                  qty_on_hand: 0,
                  qty_reserved: 0,
                  reorder_point: 2,
                  max_stock: 6,
                });
              }
            }
          } else if (mr.unitPrice > 0 && !(Number(prod.base_price) > 0)) {
            prod.base_price = mr.unitPrice;
          }
        }
      }
      liveSynced = true;
      liveSyncNote = partialWarnings.length > 0
        ? `Partial sync (${partialWarnings.join('; ')})`
        : `Live stock & prices synced from app.abgadgetz.com.ph (${newProducts.size} new item(s) auto-added, master=${fetchedMasterCatalogRows?.length || 0})`;
      console.log('Live portal sync succeeded.', partialWarnings.length ? `Warnings: ${partialWarnings.join('; ')}` : '');
    } catch (err) {
      liveSyncNote = `Live sync FAILED, showing last published snapshot${prevSyncedAt ? ` (${prevSyncedAt})` : ''}: ${err.message}`;
      console.log(`::warning title=Live portal sync failed::${err.message}`);
    }
  } else {
    console.log('::warning title=No portal credentials::PORTAL_USERNAME / PORTAL_PASSWORD secrets are missing.');
  }

  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(distDir, 'data'), { recursive: true });

  for (const file of ['styles.css', 'math-core.js', 'sw.js', 'qr-inventory.js', 'catalog.js', 'app.js', 'ab-logo.png', 'ab-logo-square.png', 'og-catalog-preview.jpg', 'og-android-catalog.jpg', 'manifest.webmanifest', 'scan-manifest.webmanifest']) {
    if (fs.existsSync(path.join(publicDir, file))) {
      fs.copyFileSync(path.join(publicDir, file), path.join(distDir, file));
    }
  }
  const srcImgDir = path.join(publicDir, 'img');
  if (fs.existsSync(srcImgDir)) {
    const destImgDir = path.join(distDir, 'img');
    fs.mkdirSync(destImgDir, { recursive: true });
    for (const f of fs.readdirSync(srcImgDir)) {
      const fp = path.join(srcImgDir, f);
      if (fs.statSync(fp).isFile()) fs.copyFileSync(fp, path.join(destImgDir, f));
    }
  }
  const srcVendorDir = path.join(publicDir, 'vendor');
  if (fs.existsSync(srcVendorDir)) {
    const destVendorDir = path.join(distDir, 'vendor');
    fs.mkdirSync(destVendorDir, { recursive: true });
    for (const f of fs.readdirSync(srcVendorDir)) {
      const fp = path.join(srcVendorDir, f);
      if (fs.statSync(fp).isFile()) fs.copyFileSync(fp, path.join(destVendorDir, f));
    }
  }

  const rawHtml = fs.readFileSync(path.join(publicDir, 'catalog.html'), 'utf8');
  const buildBranchCatalogHtml = (branchObj) => {
    const branchTitle = `AB Gadgetz ${branchObj.name} — Available Phones &amp; Installment Catalog`;
    const branchDesc = `Browse available smartphones, ${branchObj.cash_discount_pct}% cash discount &amp; easy monthly installments at AB Gadgetz ${branchObj.name}. Official branch catalog.`;
    const branchUrl = `https://ab-gadgetz.github.io/${branchObj.slug}/`;
    return rawHtml
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${branchTitle}</title>`)
      .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${branchTitle}$2`)
      .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${branchDesc}$2`)
      .replace(/(<meta name="description" content=")[^"]*(")/, `$1${branchDesc}$2`)
      .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${branchTitle}$2`)
      .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${branchDesc}$2`)
      .replace('</head>', `  <meta property="og:url" content="${branchUrl}" />\n</head>`);
  };
  const photoOverridesPath = path.join(publicDir, 'product-photos.json');
  const filePhotoOverrides = fs.existsSync(photoOverridesPath)
    ? (JSON.parse(fs.readFileSync(photoOverridesPath, 'utf8'))?.photos || {})
    : {};
  const [workerPhotosRes, workerLifecycleRes, workerPosOrdersRes, workerSupplierCostsRes, workerBranchContactsRes] = await Promise.all([
    fetchWorkerStateBuild('product_photos'),
    fetchWorkerStateBuild('repo_lifecycle'),
    fetchWorkerStateBuild('pos_saved_orders'),
    fetchWorkerStateBuild('supplier_costs'),
    fetchWorkerStateBuild('branch_contacts'),
  ]);
  const contactsFilePath = path.join(publicDir, 'branch-contacts.json');
  const fileBranchContacts = fs.existsSync(contactsFilePath)
    ? (JSON.parse(fs.readFileSync(contactsFilePath, 'utf8'))?.branches || {})
    : {};
  const workerBranchContactsMap = workerBranchContactsRes?.branches && typeof workerBranchContactsRes.branches === 'object'
    ? workerBranchContactsRes.branches
    : {};
  const mergedBranchContacts = { updatedAt: workerBranchContactsRes?.updatedAt || null, branches: {} };
  for (const b of BRANCHES) {
    const rawC = { ...(fileBranchContacts[b.id] || {}), ...(workerBranchContactsMap[b.id] || {}) };
    const pNorm = mathCore.normalizePhPhoneContact ? mathCore.normalizePhPhoneContact(rawC.phone || '') : { valid: Boolean(rawC.phone), e164: String(rawC.phone || '').trim() };
    const mNorm = mathCore.normalizeMessengerLink ? mathCore.normalizeMessengerLink(rawC.messengerUrl || '') : String(rawC.messengerUrl || '').trim();
    mergedBranchContacts.branches[b.id] = {
      phone: pNorm.valid ? pNorm.e164 : '',
      messengerUrl: mNorm,
    };
  }
  if (typeof mathCore.resolveZeroCostFromSavedSources === 'function') {
    const recoveredCostsCount = mathCore.resolveZeroCostFromSavedSources(
      products,
      workerPosOrdersRes,
      workerSupplierCostsRes,
      seedSnapshot.ab_supplier_catalog || []
    );
    if (recoveredCostsCount > 0) console.log(`Filled ${recoveredCostsCount} zero-cost SKU(s) from saved POS/Supplier costs.`);
  }
  const photoOverrides = { ...filePhotoOverrides, ...(workerPhotosRes?.photos || {}) };
  const repoLifecycleEntries = workerLifecycleRes?.entries && typeof workerLifecycleRes.entries === 'object' ? workerLifecycleRes.entries : {};
  const todayBuildIso = manilaDateDaysAgo(0);
  const preOrderPath = path.join(publicDir, 'preorder-units.json');
  const preOrderUnits = fs.existsSync(preOrderPath)
    ? (JSON.parse(fs.readFileSync(preOrderPath, 'utf8'))?.units || [])
    : [];
  const pcCatalogPath = path.join(publicDir, 'branch-catalogs.json');
  const pcCatalogSnapshot = fs.existsSync(pcCatalogPath) ? JSON.parse(fs.readFileSync(pcCatalogPath, 'utf8')) : null;
  let totalStockedInInvMap = 0;
  for (const p of products) {
    if (isRepoProductEntry(p) || (p.lifecycle_status || 'Active') === 'Discontinued') continue;
    for (const br of BRANCHES) {
      const cell = invMap.get(`${br.id}::${p.id}`);
      if (cell && ((cell.qty_on_hand || 0) - (cell.qty_reserved || 0)) > 0) {
        totalStockedInInvMap++;
        break;
      }
    }
  }
  const useEmergencyPcSnapshot = Boolean(pcCatalogSnapshot) && totalStockedInInvMap === 0;
  const catalogBuildSyncedAt = (!liveSynced && prevSyncedAt) ? prevSyncedAt : new Date().toISOString();
  for (const b of BRANCHES) {
    const repoCatalogItems = buildRepoCatalogEntriesForBranch(b, allRepos, repoLifecycleEntries, products, branchPrice, photoOverrides, todayBuildIso);
    const buildAccessoryCatalogEntries = () => {
      const accDiscountRate = b.cash_discount_pct / 100;
      const accCatalogId = `cat-${b.id}`;
      const accList = [];
      for (const p of products) {
        if ((p.product_type || 'Cellphones') !== 'Accessories') continue;
        if (isRepoProductEntry(p)) continue;
        if ((p.lifecycle_status || 'Active') === 'Discontinued') continue;
        const ruleKey = `${accCatalogId}::${p.id}`;
        const isVisible = ruleMap.has(ruleKey) ? ruleMap.get(ruleKey) : true;
        if (!isVisible) continue;
        const cell = invMap.get(`${b.id}::${p.id}`);
        const branchAvailable = cell ? Math.max(0, (cell.qty_on_hand || 0) - (cell.qty_reserved || 0)) : 0;
        const otherBranches = [];
        if (branchAvailable <= 0) {
          for (const ob of BRANCHES) {
            if (ob.id === b.id) continue;
            const oCell = invMap.get(`${ob.id}::${p.id}`);
            const oAvail = oCell ? Math.max(0, (oCell.qty_on_hand || 0) - (oCell.qty_reserved || 0)) : 0;
            if (oAvail > 0) otherBranches.push(ob.name);
          }
          if (otherBranches.length === 0) continue;
        }
        let price = branchPrice.get(`${b.id}::${p.id}`) ?? p.base_price;
        if ((!price || price <= 0) && otherBranches.length > 0) {
          for (const ob of BRANCHES) {
            const op = branchPrice.get(`${ob.id}::${p.id}`);
            if (op && op > 0) { price = op; break; }
          }
        }
        if (!price || price <= 0) continue;
        const rawImageUrls = Array.isArray(photoOverrides[p.id])
          ? photoOverrides[p.id]
          : String(p.image_urls || '').split(/[|\r\n]+/).map((u) => u.trim()).filter(Boolean);
        const imageUrls = rawImageUrls.length ? rawImageUrls : [findFallbackPhotoForProduct(p, products, photoOverrides)].filter(Boolean);
        accList.push({
          productId: p.id,
          brand: p.brand || p.category || 'Accessories',
          model: p.model || p.name,
          name: p.name,
          productType: 'Accessories',
          basePrice: price,
          cashPrice: Math.round(price * (1 - accDiscountRate)),
          imageUrl: imageUrls[0] || '',
          imageUrls,
          branchAvailable,
          otherBranches,
        });
      }
      return accList;
    };
    const pcBranch = useEmergencyPcSnapshot ? pcCatalogSnapshot?.[b.slug] : null;
    if (pcBranch) {
      if (Array.isArray(pcBranch.catalog)) {
        for (const item of pcBranch.catalog) {
          if (Array.isArray(photoOverrides[item.productId])) {
            item.imageUrls = photoOverrides[item.productId];
            item.imageUrl = item.imageUrls[0] || '';
          }
          if (!item.imageUrl) {
            const fbUrl = findFallbackPhotoForProduct(item, products, photoOverrides);
            if (fbUrl) {
              item.imageUrls = [fbUrl];
              item.imageUrl = fbUrl;
            }
          }
        }
        const existingIds = new Set(pcBranch.catalog.map((x) => x.productId));
        const extraAccessories = buildAccessoryCatalogEntries().filter((a) => !existingIds.has(a.productId));
        pcBranch.catalog = [
          ...pcBranch.catalog.filter((x) => !x?.isRepo && !isRepoProductEntry(x)),
          ...extraAccessories,
          ...repoCatalogItems,
        ];
      }
      const bDir = path.join(distDir, b.slug);
      fs.writeFileSync(path.join(distDir, 'data', b.slug + '.json'), JSON.stringify(pcBranch));
      fs.mkdirSync(bDir, { recursive: true });
      fs.writeFileSync(path.join(bDir, 'index.html'), buildBranchCatalogHtml(b));
      continue;
    }
    const discountRate = b.cash_discount_pct / 100;
    const catalogId = `cat-${b.id}`;
    const catalog = [];
    for (const p of products) {
      if (isRepoProductEntry(p)) continue;
      if ((p.lifecycle_status || 'Active') === 'Discontinued') continue;
      const ruleKey = `${catalogId}::${p.id}`;
      const isVisible = ruleMap.has(ruleKey) ? ruleMap.get(ruleKey) : true;
      if (!isVisible) continue;
      const cell = invMap.get(`${b.id}::${p.id}`);
      const branchAvailable = cell ? Math.max(0, (cell.qty_on_hand || 0) - (cell.qty_reserved || 0)) : 0;
      const otherBranches = [];
      if (branchAvailable <= 0) {
        for (const ob of BRANCHES) {
          if (ob.id === b.id) continue;
          const oCell = invMap.get(`${ob.id}::${p.id}`);
          const oAvail = oCell ? Math.max(0, (oCell.qty_on_hand || 0) - (oCell.qty_reserved || 0)) : 0;
          if (oAvail > 0) otherBranches.push(ob.name);
        }
        if (otherBranches.length === 0) continue;
      }
      const rawImageUrls = Array.isArray(photoOverrides[p.id])
        ? photoOverrides[p.id]
        : String(p.image_urls || '').split(/[|\r\n]+/).map((u) => u.trim()).filter(Boolean);
      const imageUrls = rawImageUrls.length ? rawImageUrls : [findFallbackPhotoForProduct(p, products, photoOverrides)].filter(Boolean);
      let price = branchPrice.get(`${b.id}::${p.id}`) ?? p.base_price;
      if ((!price || price <= 0) && otherBranches.length > 0) {
        for (const ob of BRANCHES) {
          const op = branchPrice.get(`${ob.id}::${p.id}`);
          if (op && op > 0) { price = op; break; }
        }
      }
      if (!price || price <= 0) continue; // never show a ₱0 price to customers
      catalog.push({
        productId: p.id,
        sku: p.sku || '',
        brand: p.brand,
        model: p.model || p.name,
        name: p.name,
        productType: p.product_type || 'Cellphones',
        basePrice: price,
        cashPrice: Math.round(price * (1 - discountRate)),
        imageUrl: imageUrls[0] || '',
        imageUrls,
        branchAvailable,
        otherBranches,
      });
    }

    for (const u of preOrderUnits) {
      if (!u?.brand || !u?.model) continue;
      const imgs = Array.isArray(u.imageUrls) ? u.imageUrls.filter(Boolean) : [];
      const price = Math.max(0, Number(u.basePrice) || 0);
      catalog.push({
        productId: String(u.id || `po-${u.brand}-${u.model}`),
        brand: String(u.brand).trim(),
        model: String(u.model).trim(),
        name: `${String(u.brand).trim()} ${String(u.model).trim()}`,
        productType: u.productType || 'Cellphones',
        basePrice: price,
        cashPrice: price > 0 ? Math.round(price * (1 - discountRate)) : 0,
        imageUrl: imgs[0] || '',
        imageUrls: imgs,
        branchAvailable: 0,
        otherBranches: [],
        isPreOrder: true,
      });
    }

    for (const rItem of repoCatalogItems) {
      catalog.push(rItem);
    }

    const payload = {
      branch: {
        id: b.id,
        name: b.name,
        cash_discount_pct: b.cash_discount_pct,
        phone: mergedBranchContacts.branches[b.id]?.phone || '',
        messengerUrl: mergedBranchContacts.branches[b.id]?.messengerUrl || '',
      },
      catalog,
      installmentRates: seedSnapshot.installment_settings,
      syncedAt: catalogBuildSyncedAt,
      liveSynced,
      liveSyncNote,
    };
    fs.writeFileSync(path.join(distDir, 'data', `${b.slug}.json`), JSON.stringify(payload));
    const branchDir = path.join(distDir, b.slug);
    fs.mkdirSync(branchDir, { recursive: true });
    fs.writeFileSync(path.join(branchDir, 'index.html'), buildBranchCatalogHtml(b));
    console.log(`Built ${b.name}: ${catalog.length} available models`);
  }

  // Build full GitHub Pages Admin Portal bundle (Inventory, Receivables, Finance, Catalogs, Activity Log)
  let totalStockValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  const syncedAtIso = new Date().toISOString();
  const effectiveSyncedAt = (!liveSynced && prevSyncedAt) ? prevSyncedAt : syncedAtIso;

  const inventoryItems = products.map((p) => {
    const byBranch = {};
    let totalOnHand = 0;
    let totalAvailable = 0;
    let latestPrice = Number(p.base_price) || 0;
    for (const b of BRANCHES) {
      const bp = branchPrice.get(`${b.id}::${p.id}`);
      if (bp && bp > 0) latestPrice = bp;
    }
    for (const b of BRANCHES) {
      const c = invMap.get(`${b.id}::${p.id}`);
      const qtyOnHand = c ? Number(c.qty_on_hand) || 0 : 0;
      const qtyReserved = c ? Number(c.qty_reserved) || 0 : 0;
      const available = Math.max(0, qtyOnHand - qtyReserved);
      const reorderPoint = c?.reorder_point ?? 2;
      const maxStock = c?.max_stock ?? 6;
      const discountRate = (b.cash_discount_pct || 0) / 100;
      const cashUnitPrice = Math.round(latestPrice * (1 - discountRate));
      const potentialCashSales = available * cashUnitPrice;
      totalOnHand += qtyOnHand;
      totalAvailable += available;
      totalStockValue += qtyOnHand * (Number(p.cost_price) || 0);

      let isLow = false;
      if ((p.lifecycle_status || 'Active') === 'Active') {
        if (latestPrice < 10000) isLow = available > 0 && available <= (b.name === 'Molave' ? 2 : 1);
        else if (latestPrice < 20000) isLow = available > 0 && available <= 2;
      }
      let status = 'HEALTHY';
      if (available === 0) { status = 'OUT'; outOfStockCount++; }
      else if (isLow || available <= reorderPoint) { status = 'LOW'; lowStockCount++; }

      byBranch[b.id] = {
        qtyOnHand,
        qtyReserved,
        qtyAvailable: available,
        reorderPoint,
        maxStock,
        cashUnitPrice,
        potentialCashSales,
        status,
        updatedAt: effectiveSyncedAt,
      };
    }
    const rawImageUrls = Array.isArray(photoOverrides[p.id])
      ? photoOverrides[p.id]
      : String(p.image_urls || '').split(/[|\r\n]+/).map((u) => u.trim()).filter(Boolean);
    const imageUrls = rawImageUrls.length ? rawImageUrls : [findFallbackPhotoForProduct(p, products, photoOverrides)].filter(Boolean);
    const { image_urls: _dropImageUrls, ...prodClean } = p;
    return {
      ...prodClean,
      base_price: latestPrice,
      cost_price: Number(p.cost_price) || 0,
      product_type: p.product_type || 'Cellphones',
      lifecycle_status: p.lifecycle_status || 'Active',
      imageUrl: imageUrls[0] || '',
      imageUrls,
      totalOnHand,
      totalAvailable,
      stockValue: Number((totalOnHand * (Number(p.cost_price) || 0)).toFixed(2)),
      byBranch,
    };
  });

  const catalogViewsByBranch = {};
  let viewsTotal = 0;
  let viewsWeekly = 0;
  let viewsMonthly = 0;
  await Promise.all(
    BRANCHES.map(async (b) => {
      try {
        const r = await fetch(`https://hits.sh/api/urns/maynardrdelossantos.github.io/ab-gadgetz-catalog-views/${b.slug}`);
        if (r.ok) {
          const j = await r.json();
          const t = Number(j.total) || 0;
          const w = Number(j.weekly) || 0;
          const m = Number(j.monthly) || 0;
          catalogViewsByBranch[b.id] = { total: t, weekly: w, monthly: m };
          viewsTotal += t;
          viewsWeekly += w;
          viewsMonthly += m;
          return;
        }
      } catch {}
      catalogViewsByBranch[b.id] = { total: 0, weekly: 0, monthly: 0 };
    })
  );

  // Compute exact 30-day/90-day/all-time demand identical to server.js getPlanningPayload()
  let planningSummary = null;
  if (!liveSynced && seedSnapshot.planning_demand?.demandByProductBranch) {
    planningSummary = seedSnapshot.planning_demand;
  } else {
    const since30Date = manilaDateDaysAgo(30);
    const since90Date = manilaDateDaysAgo(90);
    const normUnit = (s) =>
      String(s || '')
        .toLowerCase()
        .replace(/\bplus\b/g, '+')
        .replace(/\bgalaxy\b/g, '')
        .replace(/gb\b/g, '')
        .replace(/\b4g\b/g, '')
        .replace(/[^a-z0-9+]/g, '');
    const prodByNorm = new Map();
    for (const p of products) {
      if ((p.is_active ?? 1) === 0) continue;
      for (const k of [normUnit(p.name), normUnit(`${p.brand || ''} ${p.model || ''}`)].filter(Boolean)) {
        const ex = prodByNorm.get(k);
        if (!ex || ((ex.lifecycle_status || 'Active') !== 'Active' && (p.lifecycle_status || 'Active') === 'Active')) {
          prodByNorm.set(k, p);
        }
      }
    }
    const demandPB = new Map();
    const ensureD = (pid, bid) => {
      const k = `${pid}::${bid}`;
      if (!demandPB.has(k)) {
        demandPB.set(k, { cash30: 0, instMv30: 0, instPt30: 0, cash90: 0, instMv90: 0, instPt90: 0, allTimeSold: 0, allTimeRestocked: 0 });
      }
      return demandPB.get(k);
    };
    for (const m of allMovements) {
      const mt = String(m.movement_type || '').toUpperCase();
      if (mt.includes('TRANSFER') || mt.includes('FREE')) continue;
      if (!m.product_id || !m.branch_id) continue;
      const d = ensureD(m.product_id, m.branch_id);
      const dt = String(m.recorded_at || '').slice(0, 10);
      const q = Math.abs(Number(m.delta_qty) || 0);
      if (Number(m.delta_qty) < 0) {
        d.allTimeSold += q;
        const isInst = mt.includes('INSTALLMENT');
        if (dt >= since90Date) {
          if (isInst) d.instMv90 += q;
          else d.cash90 += q;
        }
        if (dt >= since30Date) {
          if (isInst) d.instMv30 += q;
          else d.cash30 += q;
        }
      } else if (Number(m.delta_qty) > 0 && (mt.includes('DELIVERY') || mt.includes('STOCK'))) {
        d.allTimeRestocked += q;
      }
    }
    for (const ir of allInstallments) {
      const dt = String(ir.sale_date || '').slice(0, 10);
      if (dt < since90Date) continue;
      const p = prodByNorm.get(normUnit(ir.unit));
      if (!p || !ir.branch_id) continue;
      const d = ensureD(p.id, ir.branch_id);
      d.instPt90 += 1;
      if (dt >= since30Date) d.instPt30 += 1;
      d.allTimeSold = Math.max(d.allTimeSold, d.cash90 + Math.max(d.instMv90, d.instPt90));
    }
    const demandByProductBranch = {};
    const demandByProduct = {};
    for (const [k, d] of demandPB.entries()) {
      const [pid] = k.split('::');
      const sold30 = d.cash30 + Math.max(d.instMv30, d.instPt30);
      const sold90 = d.cash90 + Math.max(d.instMv90, d.instPt90);
      const allSold = Math.max(d.allTimeSold, sold90);
      demandByProductBranch[k] = { sold30, sold90, allSold, restocked: d.allTimeRestocked };
      if (!demandByProduct[pid]) demandByProduct[pid] = { sold30: 0, sold90: 0, allSold: 0, restocked: 0 };
      demandByProduct[pid].sold30 += sold30;
      demandByProduct[pid].sold90 += sold90;
      demandByProduct[pid].allSold += allSold;
      demandByProduct[pid].restocked += d.allTimeRestocked;
    }
    planningSummary = { demandByProductBranch, demandByProduct };
  }

  const adminBundle = {
    inventory: {
      branches: BRANCHES.map((b) => ({ id: b.id, name: b.name, code: b.slug.toUpperCase(), cash_discount_pct: b.cash_discount_pct, is_active: 1 })),
      items: inventoryItems,
      summary: {
        totalSkus: products.length,
        activeBranches: BRANCHES.length,
        totalStockValue: Number(totalStockValue.toFixed(2)),
        lowStockCount,
        outOfStockCount,
      },
    },
    planning: planningSummary,
    catalogRules: (seedSnapshot.customer_catalog_rules || []).filter((r) => String(r?.customer_id || '').startsWith('cat-br-')),
    preOrderUnits,
    installmentRates: seedSnapshot.installment_settings || [],
    orderBudgetItems: seedSnapshot.order_budget_items || [],
    staffPinHashes: seedSnapshot.staff_pin_hashes || null,
    catalogViews: { byBranch: catalogViewsByBranch, total: viewsTotal, weekly: viewsWeekly, monthly: viewsMonthly },
    allMovements: allMovements.slice(0, 6000),
    allInstallments,
    portal_transactions: allTransactions,
    portal_online_payments: allOnlinePayments,
    allPayments,
    allExpenses,
    allPastDues,
    allDeliveries,
    allRepos,
    allDeposits,
    webStockSwaps: mathCore.buildWebStockSwapsFromMovements(allMovements || [], allWebStockSwaps || []).slice(0, 300),
    branchFollowups: (() => {
      const fPath = path.join(publicDir, 'branch-followups.json');
      try {
        if (fs.existsSync(fPath)) return JSON.parse(fs.readFileSync(fPath, 'utf8'));
      } catch {}
      return { updatedAt: null, followups: {}, repoVerified: {}, paymentAudits: {} };
    })(),
    branchContacts: mergedBranchContacts,
    branchWebSummaries: liveBranchWebSummaries,
    webAccountGroups: allWebAccountGroups,
    abWebMonthlySummary,
    branchQuotas: (() => {
      const qPath = path.join(publicDir, 'branch-quotas.json');
      let qData = { updatedAt: null, months: {} };
      try {
        if (fs.existsSync(qPath)) qData = JSON.parse(fs.readFileSync(qPath, 'utf8')) || qData;
      } catch {}
      if (!qData.months || typeof qData.months !== 'object') qData.months = {};
      const todayManila = manilaDateDaysAgo(0);
      const curYm = todayManila.slice(0, 7);
      if (todayManila.endsWith('-01') && Object.keys(liveBranchWebSummaries).length > 0) {
        if (!qData.months[curYm]) qData.months[curYm] = {};
        let changed = false;
        for (const [bid, ws] of Object.entries(liveBranchWebSummaries)) {
          if (!qData.months[curYm][bid]) qData.months[curYm][bid] = {};
          if (!qData.months[curYm][bid].lockedAt && ws.liveQuota > 0) {
            qData.months[curYm][bid].bomBal4to6 = ws.bal4to6;
            qData.months[curYm][bid].bomBal7to12 = ws.bal7to12;
            qData.months[curYm][bid].bomQuota = ws.liveQuota;
            qData.months[curYm][bid].lockedAt = new Date().toISOString();
            changed = true;
          }
        }
        if (changed) {
          qData.updatedAt = new Date().toISOString();
          try { fs.writeFileSync(qPath, JSON.stringify(qData, null, 2)); } catch {}
        }
      }
      return qData;
    })(),
    purchaseOrders: (seedSnapshot.purchase_orders || []).map((o) => {
      let parsedItems = [];
      try {
        parsedItems = typeof o.items_json === 'string' ? JSON.parse(o.items_json || '[]') : Array.isArray(o.items) ? o.items : [];
      } catch {
        parsedItems = [];
      }
      return {
        id: o.id,
        title: o.title,
        status: o.status,
        supplierFilter: o.supplier_filter || o.supplierFilter || 'LOWEST',
        notes: o.notes || '',
        expectedDate: o.expected_date || o.expectedDate || '',
        abDeliveryRefs: o.ab_delivery_refs || o.abDeliveryRefs || '',
        items: parsedItems,
        createdAt: o.created_at || o.createdAt || '',
        updatedAt: o.updated_at || o.updatedAt || '',
      };
    }),
    abSupplierCatalog: (() => {
      const todayIso = manilaDateDaysAgo(0);
      const addMonths = (iso, months = 3) => {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return '';
        const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
        const tf = new Date(Date.UTC(y, mo + months, 1));
        const ld = new Date(Date.UTC(tf.getUTCFullYear(), tf.getUTCMonth() + 1, 0)).getUTCDate();
        return new Date(Date.UTC(tf.getUTCFullYear(), tf.getUTCMonth(), Math.min(d, ld))).toISOString().slice(0, 10);
      };
      const has3Mo = (since) => Boolean(since) && todayIso >= addMonths(since, 3);
      const normK = (s) => String(s || '').toLowerCase().replace(/\(repo\)|\(repaired.*?\)|\(ldu\)|\(limited\)|\(new model\)/gi, ' ').replace(/\bbt\b/gi, 'bluetooth').replace(/(\d+)\s*gb\b/gi, '$1').replace(/(\d+)\s*[+/]\s*(\d+)/g, ' $1_$2 ').replace(/[^a-z0-9_]+/g, ' ').replace(/\s+/g, ' ').trim();
      const compK = (s) => normK(s).replace(/[_ ]+/g, '');
      const aliases = {
        pocom8s5g8256: ['prd-poco-85'], pocom8s5g8gb256gb: ['prd-poco-85'],
        infinixgt50pro12256: ['prd-infinix-021'], infinixgt50pro12256gb: ['prd-infinix-021'],
        xpad20pro8256: ['prd-infinix-098', 'prd-xpad-098'], xpad20pro8256gb: ['prd-infinix-098', 'prd-xpad-098'],
        infinixxpad20pro8256: ['prd-infinix-098', 'prd-xpad-098'], xpad30ebtkeyboard: ['prd-xpad-099'],
        xwatchh4xw4l: ['prd-infinix-058'], smartwatchh5proxw5p: ['prd-infinix-032'],
        xwatchn5pro: ['prd-infinix-031'], gtwatch5pro: ['prd-watch-019'],
      };
      const validProds = inventoryItems.filter((p) => !/\bREPO\b|\bREPAIRED\b|\bLDU\b|FREEBIE|FREE BUNDLE|\bFREE\b|\bDEMO\b/.test(`${p.name || ''} ${p.model || ''}`.toUpperCase()));
      const matchEntry = (brand, modelName) => {
        const ce = compK(modelName);
        if (aliases[ce]) {
          const h = validProds.filter((p) => aliases[ce].includes(p.id));
          if (h.length) return h;
        }
        const tk = normK(modelName);
        const rr = tk.match(/\b\d+_\d+\b/g) || [];
        const bu = String(brand || '').toUpperCase();
        const pool = validProds.filter((p) => {
          const tu = `${p.brand || ''} ${p.model || ''} ${p.name || ''}`.toUpperCase();
          if (bu === 'POCO') return tu.includes('POCO');
          if (bu === 'OPPO') return tu.includes('OPPO');
          if (bu === 'ANKER') return tu.includes('ANKER') || tu.includes('SOUNDCORE');
          if (bu === 'INFINIX') return tu.includes('INFINIX') || tu.includes('XPAD') || tu.includes('XBOOK') || tu.includes('GTBOOK') || tu.includes('XWATCH') || tu.includes('XBUDS');
          return !bu || tu.includes(bu);
        });
        const exact = pool.filter((p) => compK(`${p.brand || ''} ${p.model || ''}`) === ce || compK(p.name) === ce);
        if (exact.length) return exact;
        const words = tk.split(' ').filter((w) => w && !/^\d+_\d+$/.test(w) && !['poco', 'oppo', 'infinix', 'anker', 'tecno', 'realme', 'itel', '5g', '4g', 'bt', 'limited'].includes(w));
        if (!words.length) return [];
        return pool.filter((p) => {
          const pk = normK(`${p.brand || ''} ${p.model || ''} ${p.name || ''}`);
          const pw = new Set(pk.split(' '));
          const pr = pk.match(/\b\d+_\d+\b/g) || [];
          if (rr.length) { for (const r of rr) if (!pr.includes(r)) return false; } else if (pr.length) return false;
          if (/KEYBOARD|CASE|PENCIL/i.test(modelName)) {
            const extra = pk.split(' ').filter((w) => w && !['infinix', 'oppo', 'poco', 'tecno', 'bt', 'bluetooth', 'keyboard', 'case'].includes(w) && !words.includes(w));
            if (extra.some((w) => /\d/.test(w))) return false;
          }
          return words.every((w) => pw.has(w));
        });
      };

      const rawEntries = Array.isArray(seedSnapshot.ab_supplier_catalog) ? seedSnapshot.ab_supplier_catalog : [];
      const coveredBrands = new Set(rawEntries.map((r) => String(r.brand || '').toUpperCase()).filter(Boolean));
      const matchedIds = new Set();
      const entries = rawEntries.map((r) => {
        const isAvail = r.is_available === undefined ? true : Boolean(r.is_available);
        const hits = isAvail ? matchEntry(r.brand, r.model_name) : [];
        const matchedProd = hits[0] || (r.matched_product_id ? inventoryItems.find((it) => it.id === r.matched_product_id) : null);
        if (isAvail) {
          for (const p of hits) {
            matchedIds.add(p.id);
            p.cost_ab = Number(r.dp_cost) || p.cost_ab;
            p.supplier_missing_since = '';
            p.last_supplier_seen_at = r.stock_date || todayIso;
            if (p.lifecycle_status === 'Subject to Phaseout') p.lifecycle_status = 'Active';
          }
        }
        const totalAvail = matchedProd
          ? BRANCHES.reduce((s, b) => s + (matchedProd.byBranch?.[b.id]?.qtyAvailable || 0), 0)
          : 0;
        return {
          id: r.id,
          brand: r.brand,
          category: r.category,
          modelName: r.model_name,
          dpCost: Number(r.dp_cost) || 0,
          colorsNotes: r.colors_notes || '',
          matchedProductId: hits[0]?.id || r.matched_product_id || '',
          stockDate: r.stock_date || '',
          isAvailable: isAvail,
          updatedAt: r.updated_at || '',
          productName: matchedProd?.name || '',
          productSku: matchedProd?.sku || '',
          basePrice: Number(matchedProd?.base_price) || 0,
          costPrice: Number(matchedProd?.cost_price) || 0,
          costAb: matchedProd?.cost_ab ?? null,
          costAk: matchedProd?.cost_ak ?? null,
          costOnline: matchedProd?.cost_online ?? null,
          lifecycleStatus: matchedProd?.lifecycle_status || '',
          totalAvail,
        };
      });
      // Advance covered-brand missing products & 3-month auto-phaseout
      for (const p of inventoryItems) {
        if (matchedIds.has(p.id)) continue;
        if (p.lifecycle_status === 'Subject to Phaseout') {
          const ms = String(p.supplier_missing_since || '').trim() || todayIso;
          p.supplier_missing_since = ms;
          if (has3Mo(ms)) p.lifecycle_status = 'Phaseout / Do Not Reorder';
        } else if (p.lifecycle_status === 'Active' && coveredBrands.size) {
          const pTextU = `${String(p.brand || '').toUpperCase()} ${String(p.name || '').toUpperCase()}`;
          const isCovered = [...coveredBrands].some((bu) => (bu === 'ANKER' ? pTextU.includes('ANKER') || pTextU.includes('SOUNDCORE') : bu === 'INFINIX' ? pTextU.includes('INFINIX') || pTextU.includes('XPAD') || pTextU.includes('XBOOK') || pTextU.includes('GTBOOK') : pTextU.includes(bu)));
          const isExcluded = /\bREPO\b|\bREPAIRED\b|\bLDU\b|FREEBIE|FREE BUNDLE|\bFREE\b|\bDEMO\b/.test(pTextU);
          if (isCovered && !isExcluded) {
            const ms = String(p.supplier_missing_since || '').trim() || todayIso;
            p.supplier_missing_since = ms;
            p.lifecycle_status = has3Mo(ms) ? 'Phaseout / Do Not Reorder' : 'Subject to Phaseout';
          }
        }
      }
      const stockDate = entries.reduce((mx, e) => (e.stockDate && e.stockDate > mx ? e.stockDate : mx), '');
      return { stockDate, entries };
    })(),
    syncedAt: effectiveSyncedAt,
    liveSynced,
    liveSyncNote,
  };
  fs.writeFileSync(path.join(distDir, 'data', 'admin-bundle.json'), JSON.stringify(adminBundle));

  // Split bundles for fast mobile & desktop loading
  const cutoff120d = new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10);
  const keepInCoreInst = (i) =>
    String(i.sale_date || '') >= cutoff120d ||
    !/^(paid|fully paid|closed|canceled|cancelled|void|repo)$/i.test(String(i.status || '').trim());
  const recentInstallments = (adminBundle.allInstallments || []).filter(keepInCoreInst);
  const historyInstallments = (adminBundle.allInstallments || []).filter((i) => !keepInCoreInst(i));
  const staffBundle = {
    inventory: { branches: adminBundle.inventory?.branches || [], items: [] },
    planning: planningSummary,
    webStockSwaps: adminBundle.webStockSwaps || [],
    installmentRates: adminBundle.installmentRates || [],
    staffPinHashes: adminBundle.staffPinHashes || null,
    instCutoff: cutoff120d,
    allInstallments: recentInstallments,
    allPayments: adminBundle.allPayments || [],
    allPastDues: adminBundle.allPastDues || [],
    allRepos: adminBundle.allRepos || [],
    allDeposits: adminBundle.allDeposits || [],
    branchFollowups: adminBundle.branchFollowups || { updatedAt: null, followups: {}, repoVerified: {}, paymentAudits: {} },
    branchWebSummaries: adminBundle.branchWebSummaries || {},
    webAccountGroups: adminBundle.webAccountGroups || {},
    branchQuotas: adminBundle.branchQuotas || { updatedAt: null, months: {} },
    syncedAt: adminBundle.syncedAt,
    liveSynced: adminBundle.liveSynced,
    liveSyncNote: adminBundle.liveSyncNote,
  };
  const coreBundle = {
    ...adminBundle,
    inventory: { branches: adminBundle.inventory?.branches || [], items: [], summary: adminBundle.inventory?.summary || {} },
    inventorySyncedAt: adminBundle.syncedAt,
    catalogRules: [],
    abSupplierCatalog: undefined,
    instCutoff: cutoff120d,
    allInstallments: recentInstallments,
    allMovements: [],
    portal_transactions: [],
    portal_online_payments: [],
    allExpenses: [],
  };
  fs.writeFileSync(path.join(distDir, 'data', 'staff-bundle.json'), JSON.stringify(staffBundle));
  fs.writeFileSync(path.join(distDir, 'data', 'core-bundle.json'), JSON.stringify(coreBundle));
  fs.writeFileSync(path.join(distDir, 'data', 'movements-bundle.json'), JSON.stringify({ syncedAt: adminBundle.syncedAt, allMovements: adminBundle.allMovements || [] }));
  fs.writeFileSync(path.join(distDir, 'data', 'transactions-bundle.json'), JSON.stringify({ syncedAt: adminBundle.syncedAt, portal_transactions: adminBundle.portal_transactions || [], portal_online_payments: adminBundle.portal_online_payments || [] }));
  fs.writeFileSync(path.join(distDir, 'data', 'expenses-bundle.json'), JSON.stringify({ syncedAt: adminBundle.syncedAt, allExpenses: adminBundle.allExpenses || [] }));
  fs.writeFileSync(path.join(distDir, 'data', 'inventory-bundle.json'), JSON.stringify({ syncedAt: adminBundle.syncedAt, inventory: adminBundle.inventory, catalogRules: adminBundle.catalogRules || [], abSupplierCatalog: adminBundle.abSupplierCatalog }));
  fs.writeFileSync(path.join(distDir, 'data', 'history-installments.json'), JSON.stringify({ syncedAt: adminBundle.syncedAt, historyInstallments }));
  console.log(`Split bundles: staff=${Math.round(Buffer.byteLength(JSON.stringify(staffBundle)) / 1024)}KB, core=${Math.round(Buffer.byteLength(JSON.stringify(coreBundle)) / 1024)}KB`);

  // Minify dist/styles.css safely
  const distCssPath = path.join(distDir, 'styles.css');
  if (fs.existsSync(distCssPath)) {
    const minCss = fs.readFileSync(distCssPath, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*([{}:;,>~+])\s*/g, '$1')
      .replace(/;}/g, '}');
    fs.writeFileSync(distCssPath, minCss);
  }
  const staffPinsJsonPath = path.join(publicDir, 'staff-pins.json');
  if (fs.existsSync(staffPinsJsonPath)) {
    fs.copyFileSync(staffPinsJsonPath, path.join(distDir, 'data', 'staff-pins.json'));
  } else if (seedSnapshot.staff_pin_hashes || seedSnapshot.staff_pins_enc) {
    fs.writeFileSync(
      path.join(distDir, 'data', 'staff-pins.json'),
      JSON.stringify({
        updatedAt: syncedAtIso,
        hashes: seedSnapshot.staff_pin_hashes || {},
        encryptedPins: seedSnapshot.staff_pins_enc || null,
      })
    );
  }
  if (fs.existsSync(path.join(publicDir, 'index.html'))) {
    fs.mkdirSync(path.join(distDir, 'admin'), { recursive: true });
    fs.mkdirSync(path.join(distDir, 'staff'), { recursive: true });
    const cacheBust = Date.now();
    const baseManifest = fs.existsSync(path.join(publicDir, 'manifest.webmanifest'))
      ? JSON.parse(fs.readFileSync(path.join(publicDir, 'manifest.webmanifest'), 'utf8'))
      : { name: 'AB Gadgetz', short_name: 'AB Gadgetz', display: 'standalone', background_color: '#15191f', theme_color: '#15191f', icons: [] };
    const adminManifest = {
      ...baseManifest,
      name: 'AB Gadgetz Admin',
      short_name: 'AB Admin',
      start_url: '/admin/',
      scope: '/admin/',
      icons: (baseManifest.icons || []).map((ic) => ({ ...ic, src: '/ab-logo-square.png' })),
    };
    const staffManifest = {
      ...baseManifest,
      name: 'AB Gadgetz Staff',
      short_name: 'AB Staff',
      start_url: '/staff/',
      scope: '/staff/',
      icons: (baseManifest.icons || []).map((ic) => ({ ...ic, src: '/ab-logo-square.png' })),
    };
    fs.writeFileSync(path.join(distDir, 'admin', 'manifest.webmanifest'), JSON.stringify(adminManifest, null, 2));
    fs.writeFileSync(path.join(distDir, 'staff', 'manifest.webmanifest'), JSON.stringify(staffManifest, null, 2));

    const adminHtml = fs
      .readFileSync(path.join(publicDir, 'index.html'), 'utf8')
      .replace(/href="\/manifest\.webmanifest"/g, 'href="./manifest.webmanifest"')
      .replace(/href="\/ab-logo-square\.png"/g, 'href="../ab-logo-square.png"')
      .replace(/href="\/styles\.css"/g, `href="../styles.css?v=${cacheBust}"`)
      .replace(/src="\/ab-logo-square\.png"/g, 'src="../ab-logo-square.png"')
      .replace(/src="\/ab-logo\.png"/g, 'src="../ab-logo.png"')
      .replace(/src="\/math-core\.js"/g, `src="../math-core.js?v=${cacheBust}"`)
      .replace(/src="\/vendor\/qrcode\.min\.js"/g, `src="../vendor/qrcode.min.js?v=${cacheBust}"`)
      .replace(/src="\/qr-inventory\.js"/g, `src="../qr-inventory.js?v=${cacheBust}"`)
      .replace(/src="\/app\.js"/g, `src="../app.js?v=${cacheBust}"`);
    const adminHtmlWithMode = adminHtml.replace('<script src="../app.js', '<script>window.AB_PORTAL_MODE="admin";</script><script src="../app.js');
    const staffHtml = adminHtml
      .replace('<script src="../app.js', '<script>window.AB_PORTAL_MODE="staff";</script><script src="../app.js')
      .replace('<title>Owner Admin Portal</title>', '<title>Staff Portal — AB Gadgetz</title>')
      .replace('OWNER ADMIN PORTAL • REALTIME SYNC', 'STAFF PORTAL • VIEW & PDF ONLY')
      .replace('id="loginRoleSelect" value="ADMIN"', 'id="loginRoleSelect" value="CASHIER"')
      .replace('id="loginRoleWrap" class="hidden"', 'id="loginRoleWrap"')
      .replace('id="loginBranchWrap" class="hidden"', 'id="loginBranchWrap"');
    fs.writeFileSync(path.join(distDir, 'admin', 'index.html'), adminHtmlWithMode);
    fs.writeFileSync(path.join(distDir, 'staff', 'index.html'), staffHtml);
    if (fs.existsSync(path.join(publicDir, 'scan.html'))) {
      const rawScanHtml = fs.readFileSync(path.join(publicDir, 'scan.html'), 'utf8');
      fs.mkdirSync(path.join(distDir, 'scan'), { recursive: true });
      fs.writeFileSync(path.join(distDir, 'scan', 'index.html'), rawScanHtml);
      for (const sb of [
        { id: 'br-molave', slug: 'molave', name: 'Molave' },
        { id: 'br-tambulig', slug: 'tambulig', name: 'Tambulig' },
        { id: 'br-bonifacio', slug: 'bonifacio', name: 'Bonifacio' },
      ]) {
        const brScanDir = path.join(distDir, 'scan', sb.slug);
        fs.mkdirSync(brScanDir, { recursive: true });
        fs.writeFileSync(path.join(brScanDir, 'scan-manifest.webmanifest'), JSON.stringify({
          name: `AB Scanner — ${sb.name}`,
          short_name: `Scan ${sb.name}`,
          description: `Camera-only QR scanner for AB Gadgetz ${sb.name}.`,
          start_url: `/scan/${sb.slug}/`,
          scope: `/scan/${sb.slug}/`,
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#0d1117',
          theme_color: '#0d1117',
          icons: [{ src: '/ab-logo-square.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
        }, null, 2));
        const brScanHtml = rawScanHtml
          .replace('<title>AB Store QR Scanner</title>', `<title>AB Scanner — ${sb.name}</title>`)
          .replace('href="/scan-manifest.webmanifest"', `href="/scan/${sb.slug}/scan-manifest.webmanifest"`)
          .replace('<script src="/vendor/jsQR.min.js"></script>', `<script>window.AB_LOCKED_SCAN_BRANCH="${sb.id}";</script>\n  <script src="/vendor/jsQR.min.js"></script>`);
        fs.writeFileSync(path.join(brScanDir, 'index.html'), brScanHtml);
      }
    }
    console.log(`Built Full Admin & Staff Portals: ${inventoryItems.length} products, ${adminBundle.allPayments.length} payments, ${adminBundle.allInstallments.length} installments`);
  }

  const landingHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AB Gadgetz — Official Branch Smartphone Catalog</title>
  <meta name="description" content="Browse available smartphones, cash discounts &amp; easy monthly installments at AB Gadgetz Molave, Tambulig &amp; Bonifacio." />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="AB Gadgetz" />
  <meta property="og:url" content="https://ab-gadgetz.github.io/" />
  <meta property="og:title" content="AB Gadgetz — Official Branch Smartphone Catalog" />
  <meta property="og:description" content="Browse available smartphones, cash discounts &amp; easy monthly installments at AB Gadgetz Molave, Tambulig &amp; Bonifacio." />
  <meta property="og:image" content="https://ab-gadgetz.github.io/og-android-catalog.jpg" />
  <meta property="og:image:secure_url" content="https://ab-gadgetz.github.io/og-android-catalog.jpg" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1344" />
  <meta property="og:image:height" content="756" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="https://ab-gadgetz.github.io/og-android-catalog.jpg" />
  <link rel="icon" href="./ab-logo-square.png" type="image/png" />
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="wrap" style="max-width:460px;margin:32px auto;">
    <div class="card" style="text-align:center;padding:24px;">
      <img src="./ab-logo-square.png" alt="Logo" class="portal-logo-img" style="margin-bottom:12px;" />
      <h2 style="margin:0 0 6px;color:var(--gold-bright);">Select Your Branch Catalog</h2>
      <p class="muted small" style="margin:0 0 18px;">View available units, cash prices &amp; installment options</p>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <a href="./molave/" style="display:block;padding:12px;border-radius:10px;background:var(--gold);color:#15191f;font-weight:800;text-decoration:none;">Molave Catalog</a>
        <a href="./tambulig/" style="display:block;padding:12px;border-radius:10px;background:var(--gold);color:#15191f;font-weight:800;text-decoration:none;">Tambulig Catalog</a>
        <a href="./bonifacio/" style="display:block;padding:12px;border-radius:10px;background:var(--gold);color:#15191f;font-weight:800;text-decoration:none;">Bonifacio Catalog</a>
      </div>
    </div>
  </div>
</body>
</html>`;
  fs.writeFileSync(path.join(distDir, 'index.html'), landingHtml);
}

main();
