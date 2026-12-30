(function (root) {
  const BRANCH_NAMES = { 'br-molave': 'Molave', 'br-tambulig': 'Tambulig', 'br-bonifacio': 'Bonifacio' };
  const BRANCH_SHORT = { 'br-molave': 'M', 'br-tambulig': 'T', 'br-bonifacio': 'B' };
  const SHORT_TO_BRANCH = {
    M: 'br-molave', 'br-molave': 'br-molave',
    T: 'br-tambulig', 'br-tambulig': 'br-tambulig',
    B: 'br-bonifacio', 'br-bonifacio': 'br-bonifacio',
  };
  const DEFAULT_WORKER_URL = 'https://ab-gadgetz-worker.ab-gadgetz-worker.workers.dev';
  const QR_SIGN_PEPPER = 'ABG-QR-HMAC-V2-9F4C7E21';
  const OWNER_PIN_SALT = 'b2b93565-ecda-4421-8869-9b8e0a689dd4';
  const OWNER_PIN_HASH = 'WoqyJ8xhvUMB3110oE1lkqUeZm53MSMWRkMIh/jkLB4=';

  const REGISTRY_WORKER_KEY = 'qr_sticker_registry';
  const REGISTRY_STORAGE_KEY = 'ab_qr_sticker_registry_v1';
  const UNIT_IMEI_WORKER_KEY = 'qr_unit_imei_registry';
  const UNIT_IMEI_STORAGE_KEY = 'ab_qr_unit_imei_registry_v1';
  const AUDIT_HISTORY_WORKER_KEY = 'qr_audit_history';
  const AUDIT_HISTORY_STORAGE_KEY = 'ab_qr_audit_history_v1';
  const UNLOCK_STORAGE_KEY = 'ab_qr_owner_pin_unlock_ts';

  function defaultUnitImeiRegistry() {
    return { v: 1, updatedAt: '', entries: {} };
  }

  function buildUnitRegistryKey(parsed) {
    if (!parsed || typeof parsed !== 'object') return '';
    if (parsed.kind === 'unit') {
      const b = parsed.branchId || 'A';
      const p = parsed.productId || '';
      const batch = parsed.batchId || 'L';
      const ser = parsed.serial != null ? String(parsed.serial) : '';
      if (!p || !ser) return '';
      return `unit::${b}::${p}::${batch}::${ser}`;
    }
    if (parsed.kind === 'repo') {
      const rk = parsed.repoKey || parsed.accountNo || '';
      return rk ? `repo::${rk}` : '';
    }
    if (parsed.kind === 'deposited') {
      const dk = parsed.depKey || parsed.accountNo || '';
      return dk ? `dep::${dk}` : '';
    }
    return '';
  }

  function upsertUnitImeiRecord(reg, entry = {}) {
    const base = reg && typeof reg === 'object' ? reg : defaultUnitImeiRegistry();
    const unitKey = String(entry.unitKey || '').trim();
    if (!unitKey) return base;
    const prev = (base.entries && base.entries[unitKey]) || {};
    const nowIso = entry.updatedAt || new Date().toISOString();
    const nextRec = {
      ...prev,
      ...entry,
      unitKey,
      status: entry.status || prev.status || 'ON_HAND',
      updatedAt: nowIso,
    };
    return {
      v: 1,
      updatedAt: nowIso,
      entries: { ...(base.entries || {}), [unitKey]: nextRec },
    };
  }

  function markUnitRegistrySold(reg, opts = {}) {
    const base = reg && typeof reg === 'object' ? reg : defaultUnitImeiRegistry();
    const unitKey = String(opts.unitKey || buildUnitRegistryKey(opts.parsed) || '').trim();
    if (!unitKey) return { ok: false, reason: 'No unique unit serial for this QR.', registry: base };
    const prev = (base.entries && base.entries[unitKey]) || {};
    const alreadySold = prev.status === 'SOLD';
    const nowIso = new Date().toISOString();
    const soldDate = String(opts.soldDate || nowIso.slice(0, 10));
    const parsed = opts.parsed || {};
    const nextReg = upsertUnitImeiRecord(base, {
      unitKey,
      kind: prev.kind || parsed.kind || 'unit',
      branchId: prev.branchId || parsed.branchId || '',
      productId: prev.productId || parsed.productId || parsed.accountNo || '',
      modelLabel: opts.modelLabel || prev.modelLabel || parsed.productId || parsed.accountNo || unitKey,
      batchId: prev.batchId || parsed.batchId || '',
      serial: prev.serial || (parsed.serial != null ? String(parsed.serial) : ''),
      supplier: prev.supplier || opts.supplier || 'AB Main Supplier',
      status: 'SOLD',
      soldDate,
      soldOrderNo: opts.orderNo != null ? String(opts.orderNo).trim() : (prev.soldOrderNo || ''),
      soldCustomer: opts.customer != null ? String(opts.customer).trim() : (prev.soldCustomer || ''),
      soldByRole: opts.byRole || prev.soldByRole || '',
      updatedAt: nowIso,
      updatedBy: opts.byRole || prev.updatedBy || '',
    });
    return { ok: true, alreadySold, record: nextReg.entries[unitKey], registry: nextReg };
  }

  function lookupUnitRegistry(reg, query = '', opts = {}) {
    const entries = Object.values((reg && reg.entries) || {});
    const q = String(query || '').trim().toLowerCase();
    const sup = String(opts.supplier || 'ALL');
    const st = String(opts.status || 'ALL');
    return entries
      .filter((r) => {
        if (!r || typeof r !== 'object') return false;
        if (sup !== 'ALL' && String(r.supplier || '') !== sup) return false;
        if (st !== 'ALL' && String(r.status || 'ON_HAND') !== st) return false;
        if (!q) return true;
        const hay = [
          r.imei1, r.imei2, r.modelLabel, r.productId, r.supplier,
          r.soldOrderNo, r.soldCustomer, r.serial, r.unitKey, r.branchId,
        ].map((v) => String(v || '').toLowerCase()).join(' ');
        return hay.includes(q);
      })
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }

  function escHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function asciiClean(v) {
    return String(v == null ? '' : v)
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[\u2022\u00b7]/g, '|')
      .replace(/\u20b1/g, 'PHP ')
      .replace(/[^\x20-\x7e]/g, '');
  }

  // Pure synchronous SHA-256 (FIPS 180-4) so signing/verification works identically across iOS, Chrome, and Node vm tests
  const SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  function utf8Bytes(str) {
    const out = [];
    const s = String(str == null ? '' : str);
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        const c2 = s.charCodeAt(++i);
        c = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
        out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function sha256Hex(str) {
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    const bytes = utf8Bytes(str);
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
    bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

    const H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    const w = new Array(64);
    for (let i = 0; i < bytes.length; i += 64) {
      for (let j = 0; j < 16; j++) {
        w[j] = (bytes[i + j * 4] << 24) | (bytes[i + j * 4 + 1] << 16) | (bytes[i + j * 4 + 2] << 8) | bytes[i + j * 4 + 3];
      }
      for (let j = 16; j < 64; j++) {
        const s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        const s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let j = 0; j < 64; j++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA256_K[j] + w[j]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function computeQrSig(unsignedBody) {
    return sha256Hex(`${QR_SIGN_PEPPER}|${String(unsignedBody || '')}`).slice(0, 10).toUpperCase();
  }

  function canonBranchId(rawBranch) {
    const raw = String(rawBranch || '').trim();
    return SHORT_TO_BRANCH[raw] || SHORT_TO_BRANCH[raw.toUpperCase()] || raw;
  }

  function encodeQrPayload(kind, parts = {}) {
    const wantSigned = Boolean(parts.signed || parts.batchId);
    const bRaw = String(parts.branchId || '').trim();
    const bShort = BRANCH_SHORT[bRaw] || bRaw || 'A';

    if (kind === 'repo') {
      const acct = String(parts.accountNo || '').trim().toUpperCase().replace(/\|/g, '-');
      const dt = String(parts.repoDate || '').slice(0, 10);
      if (!wantSigned) return `ABG|R|${bRaw}|${acct}|${dt}`;
      const batchId = String(parts.batchId || '0').trim().replace(/\|/g, '-');
      const gen = Math.max(1, parseInt(parts.gen, 10) || 1);
      const body = `ABG|R2|${bShort}|${acct}|${dt}|${batchId}|${gen}`;
      return `${body}|${computeQrSig(body)}`;
    }
    if (kind === 'deposited') {
      const acct = String(parts.accountNo || '').trim().toUpperCase().replace(/\|/g, '-');
      if (!wantSigned) return `ABG|D|${bRaw}|${acct}`;
      const batchId = String(parts.batchId || '0').trim().replace(/\|/g, '-');
      const gen = Math.max(1, parseInt(parts.gen, 10) || 1);
      const body = `ABG|D2|${bShort}|${acct}|${batchId}|${gen}`;
      return `${body}|${computeQrSig(body)}`;
    }
    if (kind === 'shelf') {
      const pid = String(parts.productId || '').trim().replace(/\|/g, '-');
      if (!wantSigned) return `ABG|S|${pid}`;
      const batchId = String(parts.batchId || '0').trim().replace(/\|/g, '-');
      const body = `ABG|S2|${bShort}|${pid}|${batchId}`;
      return `${body}|${computeQrSig(body)}`;
    }
    const pid = String(parts.productId || '').trim().replace(/\|/g, '-');
    const serial = String(parts.serial || 'U1').trim().replace(/\|/g, '-');
    if (!wantSigned) return `ABG|P|${pid}|${serial}`;
    const batchId = String(parts.batchId || '0').trim().replace(/\|/g, '-');
    const body = `ABG|P2|${bShort}|${pid}|${batchId}|${serial}`;
    return `${body}|${computeQrSig(body)}`;
  }

  function parseQrPayload(raw) {
    const txt = String(raw || '').trim();
    if (!txt) return null;
    const parts = txt.split('|');
    if (parts[0] !== 'ABG' || parts.length < 3) {
      return { kind: 'unknown', tampered: /^ABG(\||$)/i.test(txt), raw: txt };
    }
    const code = parts[1];

    // Signed v2 payloads
    if (code === 'R2' && parts.length === 8) {
      const body = parts.slice(0, 7).join('|');
      const sig = String(parts[7] || '').toUpperCase();
      const sigValid = sig === computeQrSig(body);
      const branchId = canonBranchId(parts[2]);
      const accountNo = parts[3];
      const repoDate = parts[4];
      return {
        kind: 'repo',
        version: 2,
        isLegacy: false,
        branchId,
        accountNo,
        repoDate,
        batchId: parts[5],
        gen: Math.max(1, parseInt(parts[6], 10) || 1),
        sig,
        sigValid,
        tampered: !sigValid,
        repoKey: `${branchId}::${accountNo}::${repoDate}`,
        baseUnitKey: `${branchId}::${accountNo}`,
        raw: txt,
      };
    }
    if (code === 'D2' && parts.length === 7) {
      const body = parts.slice(0, 6).join('|');
      const sig = String(parts[6] || '').toUpperCase();
      const sigValid = sig === computeQrSig(body);
      const branchId = canonBranchId(parts[2]);
      const accountNo = parts[3];
      return {
        kind: 'deposited',
        version: 2,
        isLegacy: false,
        branchId,
        accountNo,
        batchId: parts[4],
        gen: Math.max(1, parseInt(parts[5], 10) || 1),
        sig,
        sigValid,
        tampered: !sigValid,
        depKey: `${branchId}::${accountNo}`,
        baseUnitKey: `${branchId}::${accountNo}`,
        raw: txt,
      };
    }
    if (code === 'P2' && parts.length === 7) {
      const body = parts.slice(0, 6).join('|');
      const sig = String(parts[6] || '').toUpperCase();
      const sigValid = sig === computeQrSig(body);
      const branchId = parts[2] === 'A' ? '' : canonBranchId(parts[2]);
      return {
        kind: 'unit',
        version: 2,
        isLegacy: false,
        branchId,
        productId: parts[3],
        batchId: parts[4],
        serial: parts[5],
        sig,
        sigValid,
        tampered: !sigValid,
        raw: txt,
      };
    }
    if (code === 'S2' && parts.length === 6) {
      const body = parts.slice(0, 5).join('|');
      const sig = String(parts[5] || '').toUpperCase();
      const sigValid = sig === computeQrSig(body);
      const branchId = parts[2] === 'A' ? '' : canonBranchId(parts[2]);
      return {
        kind: 'shelf',
        version: 2,
        isLegacy: false,
        branchId,
        productId: parts[3],
        batchId: parts[4],
        sig,
        sigValid,
        tampered: !sigValid,
        raw: txt,
      };
    }

    // Legacy v1 compatibility
    if (code === 'R' && parts.length >= 5) {
      const branchId = canonBranchId(parts[2]);
      const accountNo = parts[3];
      const repoDate = parts[4];
      return {
        kind: 'repo',
        version: 1,
        isLegacy: true,
        branchId,
        accountNo,
        repoDate,
        batchId: '',
        gen: 1,
        sigValid: true,
        tampered: false,
        repoKey: `${branchId}::${accountNo}::${repoDate}`,
        baseUnitKey: `${branchId}::${accountNo}`,
        raw: txt,
      };
    }
    if (code === 'D' && parts.length >= 4) {
      const branchId = canonBranchId(parts[2]);
      const accountNo = parts[3];
      return {
        kind: 'deposited',
        version: 1,
        isLegacy: true,
        branchId,
        accountNo,
        batchId: '',
        gen: 1,
        sigValid: true,
        tampered: false,
        depKey: `${branchId}::${accountNo}`,
        baseUnitKey: `${branchId}::${accountNo}`,
        raw: txt,
      };
    }
    if (code === 'P' && parts.length >= 4) {
      return {
        kind: 'unit',
        version: 1,
        isLegacy: true,
        branchId: '',
        productId: parts[2],
        batchId: '',
        serial: parts[3],
        sigValid: true,
        tampered: false,
        raw: txt,
      };
    }
    if (code === 'S' && parts.length >= 3) {
      return {
        kind: 'shelf',
        version: 1,
        isLegacy: true,
        branchId: '',
        productId: parts[2],
        batchId: '',
        sigValid: true,
        tampered: false,
        raw: txt,
      };
    }

    return { kind: 'unknown', tampered: true, raw: txt };
  }

  function defaultQrRegistry() {
    return {
      updatedAt: null,
      settings: {
        strictSignedOnly: false,
        allowStaffPrint: false,
        requireSpotCheck: true,
        lockBrandNewToBranch: true,
      },
      nextBatchSeq: 0,
      nextUnitSerials: {},
      batches: [],
      voidedBatches: {},
      voidedStickers: {},
      supersededKeys: {},
      securityEvents: [],
    };
  }

  function normalizeQrRegistry(raw) {
    const base = defaultQrRegistry();
    if (!raw || typeof raw !== 'object') return base;
    return {
      updatedAt: raw.updatedAt || null,
      settings: { ...base.settings, ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) },
      nextBatchSeq: Math.max(0, Number(raw.nextBatchSeq) || 0),
      nextUnitSerials: raw.nextUnitSerials && typeof raw.nextUnitSerials === 'object' ? { ...raw.nextUnitSerials } : {},
      batches: Array.isArray(raw.batches) ? raw.batches.slice(0, 150) : [],
      voidedBatches: raw.voidedBatches && typeof raw.voidedBatches === 'object' ? { ...raw.voidedBatches } : {},
      voidedStickers: raw.voidedStickers && typeof raw.voidedStickers === 'object' ? { ...raw.voidedStickers } : {},
      supersededKeys: raw.supersededKeys && typeof raw.supersededKeys === 'object' ? { ...raw.supersededKeys } : {},
      securityEvents: Array.isArray(raw.securityEvents) ? raw.securityEvents.slice(0, 120) : [],
    };
  }

  function isUnitSerialVoided(reg, { branchId = '', productId = '', batchId = '', serial = '' }) {
    const vs = reg?.voidedStickers || {};
    const keys = [
      `${branchId}::${productId}::${batchId}::${serial}`,
      `${productId}::${serial}`,
      `${batchId}::${serial}`,
    ];
    for (const k of keys) {
      if (k && vs[k]) return vs[k];
    }
    return null;
  }

  function verifyQrSecurity(parsed, registry, { expectedBranchId = '', expectedScope = '', actionMode = 'count' } = {}) {
    const reg = normalizeQrRegistry(registry);
    if (!parsed || parsed.kind === 'unknown') {
      const isMal = Boolean(parsed?.tampered);
      return {
        ok: false,
        code: isMal ? 'TAMPERED_FORMAT' : 'UNKNOWN_QR',
        severity: isMal ? 'fraud' : 'warn',
        reason: isMal
          ? 'CORRUPTED OR FORGED ABG QR! Code format tampered or incomplete.'
          : 'Unrecognized QR format (not an AB-Gadgetz sticker)',
      };
    }

    if (parsed.tampered || parsed.sigValid === false) {
      return {
        ok: false,
        code: 'TAMPERED_SIG',
        severity: 'fraud',
        reason: 'FAKE / TAMPERED QR SIGNATURE! This code was altered or generated outside AB-Gadgetz.',
      };
    }

    if (parsed.isLegacy && reg.settings.strictSignedOnly) {
      return {
        ok: false,
        code: 'UNSIGNED_BLOCKED',
        severity: 'fraud',
        reason: 'UNSIGNED LEGACY QR BLOCKED! Strict Signed-Only Security Mode is ON — reprint signed sticker.',
      };
    }

    if (parsed.batchId && reg.voidedBatches[parsed.batchId]) {
      const vb = reg.voidedBatches[parsed.batchId];
      return {
        ok: false,
        code: 'VOIDED_BATCH',
        severity: 'fraud',
        reason: `VOIDED BATCH (${parsed.batchId}): "${vb.reason || 'Voided by Admin'}" — Reject this sticker!`,
      };
    }

    if (parsed.kind === 'unit') {
      const voidHit = isUnitSerialVoided(reg, parsed);
      if (voidHit) {
        return {
          ok: false,
          code: 'VOIDED_STICKER',
          severity: 'fraud',
          reason: `VOIDED STICKER #${parsed.serial} (Batch ${parsed.batchId || 'N/A'}): "${voidHit.reason || 'Printer jam / Voided'}" — Reject!`,
        };
      }
    } else if (parsed.kind === 'repo' || parsed.kind === 'deposited') {
      const unitKey = parsed.kind === 'repo' ? parsed.repoKey : parsed.depKey;
      const batchUnitVoid = parsed.batchId ? reg.voidedStickers[`${parsed.batchId}::${unitKey}`] : null;
      if (batchUnitVoid) {
        return {
          ok: false,
          code: 'VOIDED_STICKER',
          severity: 'fraud',
          reason: `VOIDED ${parsed.kind.toUpperCase()} STICKER (${parsed.accountNo}, Batch ${parsed.batchId}) — Reject!`,
        };
      }
      const sup = reg.supersededKeys[parsed.baseUnitKey] || reg.supersededKeys[unitKey];
      if (sup && Number(parsed.gen || 1) < Number(sup.minValidGen || 1)) {
        return {
          ok: false,
          code: 'SUPERSEDED_STICKER',
          severity: 'fraud',
          reason: `OLD SUPERSEDED STICKER (Gen #${parsed.gen || 1})! Replacement Gen #${sup.minValidGen} was issued.`,
        };
      }
    }

    const shouldEnforceBranch = parsed.kind === 'repo' || parsed.kind === 'deposited' || reg.settings.lockBrandNewToBranch;
    if (shouldEnforceBranch && expectedBranchId && parsed.branchId && parsed.branchId !== expectedBranchId) {
      return {
        ok: false,
        code: 'WRONG_BRANCH',
        severity: 'fraud',
        reason: `Wrong Branch! Belongs to ${BRANCH_NAMES[parsed.branchId] || parsed.branchId}, NOT ${BRANCH_NAMES[expectedBranchId] || expectedBranchId}.`,
      };
    }

    if (actionMode === 'mark_sold' && parsed.kind !== 'repo' && parsed.kind !== 'unit') {
      return {
        ok: false,
        code: 'MARK_SOLD_UNIT_ONLY',
        severity: 'warn',
        reason: '"Mark Unit as Sold" only works on Brand-New Unit or Repo stickers — switch Scan Action to "Verify On-Hand Count" for Shelf/Deposited QRs.',
      };
    }

    if ((actionMode === 'bind_imei' || actionMode === 'warranty') && parsed.kind !== 'unit' && parsed.kind !== 'repo') {
      return {
        ok: false,
        code: 'UNIT_QR_REQUIRED',
        severity: 'warn',
        reason: 'IMEI Binding & Warranty Lookup requires a unique Unit or Repo QR sticker (not an Accessory Shelf QR).',
      };
    }

    if (expectedScope && !['mark_sold', 'bind_imei', 'warranty'].includes(actionMode)) {
      const isUnitScope = expectedScope === 'brandnew' || expectedScope === 'accessories';
      const scopeMismatch =
        (parsed.kind === 'repo' && expectedScope !== 'repo') ||
        (parsed.kind === 'deposited' && expectedScope !== 'deposited') ||
        ((parsed.kind === 'unit' || parsed.kind === 'shelf') && !isUnitScope);
      if (scopeMismatch) {
        const targetScope = parsed.kind === 'repo' ? 'repo' : (parsed.kind === 'deposited' ? 'deposited' : 'brandnew');
        const labelMap = { repo: 'Repo Units', deposited: 'Deposited Units', brandnew: 'Brand New / Accessories' };
        return {
          ok: false,
          code: 'WRONG_SCOPE',
          severity: 'warn',
          targetScope,
          reason: `Wrong Count Scope: That sticker is for "${labelMap[targetScope] || targetScope}". Switch scope to count it.`,
        };
      }
    }

    return { ok: true, isLegacy: Boolean(parsed.isLegacy) };
  }

  function getActivePrintedStatsByKey(registry) {
    const reg = normalizeQrRegistry(registry);
    const activeBySkuKey = {};
    for (const batch of reg.batches) {
      if (!batch || batch.status === 'voided' || reg.voidedBatches[batch.batchId]) continue;
      for (const entry of batch.entries || []) {
        if (entry.kind !== 'P2') continue;
        const skuBranchKey = `${entry.scope || 'brandnew'}::${entry.branchId || 'ALL'}::${entry.productId}`;
        const startS = Math.max(1, Number(entry.startSerial) || 1);
        const endS = Math.max(startS - 1, Number(entry.endSerial) || 0);
        let cnt = 0;
        for (let s = startS; s <= endS; s++) {
          const hit = isUnitSerialVoided(reg, {
            branchId: entry.branchId || '',
            productId: entry.productId,
            batchId: batch.batchId,
            serial: String(s),
          });
          if (!hit) cnt++;
        }
        activeBySkuKey[skuBranchKey] = (activeBySkuKey[skuBranchKey] || 0) + cnt;
      }
    }
    return activeBySkuKey;
  }

  function allocateStickerBatch(registry, selectedCandidates, opts = {}) {
    const reg = normalizeQrRegistry(registry);
    const todayIso = opts.todayIso || (typeof todayStr !== 'undefined' ? todayStr : new Date().toISOString().slice(0, 10));
    const mmdd = todayIso.slice(5, 10).replace('-', '');
    const seq = (Number(reg.nextBatchSeq) || 0) + 1;
    reg.nextBatchSeq = seq;
    const batchId = `${mmdd}-${seq}`;
    const actorRole = opts.actorRole || 'ADMIN';
    const format = opts.format || 'a4';
    const scope = opts.scope || 'brandnew';
    const mode = (scope === 'accessories' && opts.mode === 'shelf') ? 'shelf' : 'unique';
    const supersedeOld = Boolean(opts.supersedeOld);
    const nowIso = opts.nowIso || new Date().toISOString();

    const stickers = [];
    const batchEntries = [];
    const branchIdsUsed = new Set();

    for (const item of selectedCandidates || []) {
      const bId = item.branchId || '';
      if (bId) branchIdsUsed.add(bId);
      const bLabel = BRANCH_NAMES[bId] || item.branchName || 'Store';

      if (item.kind === 'repo' || item.kind === 'deposited') {
        const genKey = `gen::${item.kind}::${item.altId || item.id}`;
        const prevGen = Number(reg.nextUnitSerials[genKey]) || 0;
        const nextGen = prevGen + 1;
        reg.nextUnitSerials[genKey] = nextGen;
        if (supersedeOld && prevGen >= 1) {
          const baseKey = item.baseUnitKey || item.altId || item.id;
          reg.supersededKeys[baseKey] = {
            minValidGen: nextGen,
            updatedAt: nowIso,
            byRole: actorRole,
            reason: `Superseded by B${batchId}`,
          };
        }
        const payload = encodeQrPayload(item.kind, {
          signed: true,
          batchId,
          gen: nextGen,
          branchId: bId,
          accountNo: item.accountNo,
          repoDate: item.repoDate,
        });
        stickers.push({
          payload,
          title: item.label,
          tag: `${item.tag || item.accountNo} • G${nextGen}`,
          sub: `${item.badge} | ${bLabel} | B${batchId}`,
        });
        batchEntries.push({
          kind: item.kind === 'repo' ? 'R2' : 'D2',
          branchId: bId,
          key: item.altId || item.id,
          label: item.label,
          acct: item.accountNo || item.tag || '',
          gen: nextGen,
        });
        continue;
      }

      const qty = Math.max(0, Math.min(500, Math.round(Number(item.printQty ?? item.qty) || 0)));
      if (qty <= 0) continue;

      if (mode === 'shelf') {
        const payload = encodeQrPayload('shelf', {
          signed: true,
          batchId,
          branchId: bId,
          productId: item.productId,
        });
        stickers.push({
          payload,
          title: item.label,
          tag: `${item.tag} (SHELF)`,
          sub: `${item.badge} | ${bLabel} | B${batchId}`,
        });
        batchEntries.push({
          kind: 'S2',
          scope,
          branchId: bId,
          productId: item.productId,
          label: item.label,
          sku: item.tag,
        });
      } else {
        const skuBranchKey = `${scope}::${bId || 'ALL'}::${item.productId}`;
        const prevSerial = Math.max(0, Number(reg.nextUnitSerials[skuBranchKey]) || 0);
        const startSerial = prevSerial + 1;
        const endSerial = prevSerial + qty;
        reg.nextUnitSerials[skuBranchKey] = endSerial;

        for (let s = startSerial; s <= endSerial; s++) {
          const serialStr = String(s);
          const serialPad = serialStr.padStart(4, '0');
          const payload = encodeQrPayload('unit', {
            signed: true,
            batchId,
            branchId: bId,
            productId: item.productId,
            serial: serialStr,
          });
          stickers.push({
            payload,
            title: item.label,
            tag: `${item.tag} #${serialPad}`,
            sub: `${item.badge} | ${bLabel} | B${batchId}`,
          });
        }
        batchEntries.push({
          kind: 'P2',
          scope,
          branchId: bId,
          productId: item.productId,
          label: item.label,
          sku: item.tag,
          startSerial,
          endSerial,
          count: qty,
        });
      }
    }

    if (!stickers.length) {
      throw new Error('Select at least 1 sticker with Print Qty ≥ 1.');
    }

    const batchBranch = branchIdsUsed.size === 1 ? [...branchIdsUsed][0] : 'MULTI';
    const firstLabel = batchEntries[0]?.label || scope.toUpperCase();
    const batchSummary = batchEntries.length === 1
      ? `${firstLabel} (${stickers.length})`
      : `${batchEntries.length} items (${stickers.length} QRs)`;

    const batchRecord = {
      batchId,
      createdAt: nowIso,
      date: todayIso,
      byRole: actorRole,
      branchId: batchBranch,
      scope,
      format,
      mode,
      totalStickers: stickers.length,
      summary: batchSummary,
      status: 'active',
      voidReason: '',
      entries: batchEntries,
    };
    reg.batches.unshift(batchRecord);
    if (reg.batches.length > 150) reg.batches.length = 150;
    reg.updatedAt = nowIso;

    return { registry: reg, batch: batchRecord, stickers };
  }

  function applyBatchVoidToRegistry(registry, batchId, { startSerial = null, endSerial = null, reason = 'Printer jam / Voided', actorRole = 'ADMIN', nowIso = null } = {}) {
    const reg = normalizeQrRegistry(registry);
    const ts = nowIso || new Date().toISOString();
    const batch = reg.batches.find((b) => b.batchId === batchId);
    const isRange = startSerial != null && endSerial != null;

    if (!isRange) {
      reg.voidedBatches[batchId] = { reason, at: ts, byRole: actorRole };
      if (batch) {
        batch.status = 'voided';
        batch.voidReason = reason;
      }
      reg.updatedAt = ts;
      return { registry: reg, voidedCount: batch?.totalStickers || 0, batch };
    }

    const lo = Math.min(Number(startSerial) || 0, Number(endSerial) || 0);
    const hi = Math.max(Number(startSerial) || 0, Number(endSerial) || 0);
    if (lo <= 0 || hi <= 0) throw new Error('Enter valid serial numbers (e.g. 4 to 6).');

    let voidedCount = 0;
    if (batch) {
      let totalUnits = 0;
      let totalVoided = 0;
      for (const e of batch.entries || []) {
        if (e.kind !== 'P2') continue;
        for (let s = e.startSerial; s <= e.endSerial; s++) {
          totalUnits++;
          if (s >= lo && s <= hi) {
            const vk = `${e.branchId || ''}::${e.productId}::${batchId}::${s}`;
            reg.voidedStickers[vk] = { batchId, productId: e.productId, serial: s, reason, at: ts, byRole: actorRole };
            voidedCount++;
          }
          if (isUnitSerialVoided(reg, { branchId: e.branchId || '', productId: e.productId, batchId, serial: String(s) })) {
            totalVoided++;
          }
        }
      }
      batch.status = totalUnits > 0 && totalVoided >= totalUnits ? 'voided' : (voidedCount > 0 || totalVoided > 0 ? 'partial_void' : batch.status);
      if (reason) batch.voidReason = reason;
    } else {
      for (let s = lo; s <= hi; s++) {
        reg.voidedStickers[`${batchId}::${s}`] = { batchId, serial: s, reason, at: ts, byRole: actorRole };
        voidedCount++;
      }
    }
    reg.updatedAt = ts;
    return { registry: reg, voidedCount, batch };
  }

  function mergeScanPayloads(localObj, remoteObj) {
    if (!remoteObj || typeof remoteObj !== 'object') return localObj;
    if (!localObj || typeof localObj !== 'object') return remoteObj;

    const localReset = Date.parse(localObj.resetAt || localObj.startedAt || 0) || 0;
    const remoteReset = Date.parse(remoteObj.resetAt || remoteObj.startedAt || 0) || 0;

    if (remoteObj.resetAt && remoteReset > localReset) return remoteObj;
    if (localObj.resetAt && localReset > remoteReset) return localObj;

    const unionMap = (a, b) => {
      const out = { ...(a && typeof a === 'object' ? a : {}) };
      for (const [k, v] of Object.entries(b && typeof b === 'object' ? b : {})) {
        if (!out[k]) out[k] = v;
        else if (Date.parse(v?.at || 0) > Date.parse(out[k]?.at || 0)) out[k] = v;
      }
      return out;
    };

    const verifiedUnits = {};
    const addUnitMap = (src) => {
      for (const [pid, serMap] of Object.entries(src && typeof src === 'object' ? src : {})) {
        if (!verifiedUnits[pid]) verifiedUnits[pid] = {};
        if (Array.isArray(serMap)) {
          serMap.forEach((s) => { if (!verifiedUnits[pid][s]) verifiedUnits[pid][s] = { at: localObj.updatedAt || '' }; });
        } else if (serMap && typeof serMap === 'object') {
          for (const [ser, meta] of Object.entries(serMap)) {
            if (!verifiedUnits[pid][ser]) verifiedUnits[pid][ser] = meta;
          }
        }
      }
    };
    addUnitMap(localObj.verifiedUnits);
    addUnitMap(remoteObj.verifiedUnits);

    const shelfCounts = { ...(localObj.shelfCounts || {}) };
    for (const [pid, val] of Object.entries(remoteObj.shelfCounts || {})) {
      const curCnt = typeof shelfCounts[pid] === 'object' ? Number(shelfCounts[pid].count) || 0 : Number(shelfCounts[pid]) || 0;
      const remCnt = typeof val === 'object' ? Number(val.count) || 0 : Number(val) || 0;
      if (!shelfCounts[pid] || remCnt > curCnt) shelfCounts[pid] = val;
    }

    const issueSeen = new Set();
    const issues = [];
    for (const iss of [...(remoteObj.issues || []), ...(localObj.issues || [])]) {
      if (!iss || typeof iss !== 'object') continue;
      const dk = `${iss.code || ''}::${iss.reason || ''}::${iss.at || ''}`;
      if (issueSeen.has(dk)) continue;
      issueSeen.add(dk);
      issues.push(iss);
      if (issues.length >= 120) break;
    }

    return {
      sessionId: remoteObj.sessionId || localObj.sessionId || `S${Date.now()}`,
      branchId: remoteObj.branchId || localObj.branchId || '',
      scope: remoteObj.scope || localObj.scope || 'repo',
      startedAt: localObj.startedAt && (!remoteObj.startedAt || localObj.startedAt < remoteObj.startedAt) ? localObj.startedAt : (remoteObj.startedAt || localObj.startedAt),
      resetAt: localReset >= remoteReset ? (localObj.resetAt || null) : (remoteObj.resetAt || null),
      updatedAt: new Date(Math.max(Date.parse(localObj.updatedAt || 0) || 0, Date.parse(remoteObj.updatedAt || 0) || 0, Date.now())).toISOString(),
      verifiedRepos: unionMap(localObj.verifiedRepos, remoteObj.verifiedRepos),
      verifiedDeps: unionMap(localObj.verifiedDeps, remoteObj.verifiedDeps),
      verifiedUnits,
      shelfCounts,
      spotChecks: unionMap(localObj.spotChecks, remoteObj.spotChecks),
      issues,
    };
  }

  // --- Worker & Crypto Helpers ---
  function getWorkerBaseUrl() {
    return typeof AB_WORKER_URL !== 'undefined' ? AB_WORKER_URL : DEFAULT_WORKER_URL;
  }

  function readStorageJson(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorageJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  async function qrFetchWorkerState(key, force = false) {
    if (!force && typeof fetchWorkerState === 'function') {
      return await fetchWorkerState(key, false);
    }
    const base = getWorkerBaseUrl();
    const res = await fetch(`${base}/api/state/${encodeURIComponent(key)}?_=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Worker HTTP ${res.status}`);
    return await res.json();
  }

  async function qrPutWorkerState(key, payload) {
    if (typeof putWorkerState === 'function') {
      return await putWorkerState(key, payload);
    }
    const base = getWorkerBaseUrl();
    const res = await fetch(`${base}/api/state/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Worker HTTP ${res.status}`);
    return await res.json();
  }

  let cachedUnitImeiReg = defaultUnitImeiRegistry();

  function mergeUnitImeiRegistries(localReg, remoteReg) {
    const out = defaultUnitImeiRegistry();
    const lEntries = (localReg && localReg.entries) || {};
    const rEntries = (remoteReg && remoteReg.entries) || {};
    const keys = new Set([...Object.keys(lEntries), ...Object.keys(rEntries)]);
    for (const k of keys) {
      const l = lEntries[k];
      const r = rEntries[k];
      if (!l) out.entries[k] = r;
      else if (!r) out.entries[k] = l;
      else out.entries[k] = String(r.updatedAt || '') >= String(l.updatedAt || '') ? r : l;
    }
    out.updatedAt = String(remoteReg?.updatedAt || localReg?.updatedAt || new Date().toISOString());
    return out;
  }

  async function loadUnitImeiRegistry(force = false) {
    const local = readStorageJson(UNIT_IMEI_STORAGE_KEY, defaultUnitImeiRegistry());
    let merged = mergeUnitImeiRegistries(local, null);
    try {
      const remote = await qrFetchWorkerState(UNIT_IMEI_WORKER_KEY, force);
      if (remote && typeof remote === 'object' && remote.entries) {
        merged = mergeUnitImeiRegistries(local, remote);
      }
    } catch {}
    cachedUnitImeiReg = merged;
    writeStorageJson(UNIT_IMEI_STORAGE_KEY, merged);
    return merged;
  }

  function persistUnitImeiRegistry(nextReg) {
    cachedUnitImeiReg = nextReg;
    writeStorageJson(UNIT_IMEI_STORAGE_KEY, nextReg);
    qrPutWorkerState(UNIT_IMEI_WORKER_KEY, nextReg).catch(() => {});
  }

  function getDeviceTag() {
    try {
      let id = localStorage.getItem('ab_qr_device_id');
      if (!id) {
        id = Math.random().toString(36).slice(2, 7).toUpperCase();
        localStorage.setItem('ab_qr_device_id', id);
      }
      return id;
    } catch {
      return 'DEV';
    }
  }

  function getCurrentActorRole() {
    return (typeof state !== 'undefined' ? state.userRole : 'ADMIN') || 'ADMIN';
  }

  function isOwnerPinTemporarilyUnlocked() {
    if (getCurrentActorRole() === 'ADMIN') return true;
    try {
      const ts = Number(sessionStorage.getItem(UNLOCK_STORAGE_KEY) || 0);
      return ts > 0 && (Date.now() - ts) < 4 * 3600000;
    } catch {
      return false;
    }
  }

  async function checkOwnerPinMatch(pin) {
    const clean = String(pin || '').trim();
    if (!clean) return false;
    if (typeof verifyGhOwnerPin === 'function') return await verifyGhOwnerPin(clean);
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(`${OWNER_PIN_SALT}:${clean}`);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const b64 = btoa(String.fromCharCode(...new Uint8Array(digest)));
      return b64 === OWNER_PIN_HASH;
    }
    return false;
  }

  async function requireOwnerPinUnlock(actionLabel = 'perform this action') {
    if (isOwnerPinTemporarilyUnlocked()) return true;
    const entered = window.prompt(`🔒 Enter 6-digit Owner PIN to ${actionLabel}:`);
    if (!entered) return false;
    const ok = await checkOwnerPinMatch(entered);
    if (!ok) {
      alert('Incorrect Owner PIN.');
      return false;
    }
    try { sessionStorage.setItem(UNLOCK_STORAGE_KEY, String(Date.now())); } catch {}
    return true;
  }

  // --- Registry State & Atomic Sync ---
  let cachedRegistry = normalizeQrRegistry(readStorageJson(REGISTRY_STORAGE_KEY, null));
  let registryCloudOk = false;

  async function loadQrRegistry(force = false) {
    const localReg = normalizeQrRegistry(readStorageJson(REGISTRY_STORAGE_KEY, cachedRegistry));
    try {
      const remote = await qrFetchWorkerState(REGISTRY_WORKER_KEY, force);
      if (remote && typeof remote === 'object') {
        const remNorm = normalizeQrRegistry(remote);
        const remTs = Date.parse(remNorm.updatedAt || 0) || 0;
        const locTs = Date.parse(localReg.updatedAt || 0) || 0;
        const nextUnitSerials = { ...localReg.nextUnitSerials };
        for (const [k, v] of Object.entries(remNorm.nextUnitSerials || {})) {
          nextUnitSerials[k] = Math.max(Number(nextUnitSerials[k]) || 0, Number(v) || 0);
        }
        const merged = {
          ...remNorm,
          nextBatchSeq: Math.max(remNorm.nextBatchSeq, localReg.nextBatchSeq),
          nextUnitSerials,
          settings: remTs >= locTs ? remNorm.settings : localReg.settings,
          voidedBatches: { ...localReg.voidedBatches, ...remNorm.voidedBatches },
          voidedStickers: { ...localReg.voidedStickers, ...remNorm.voidedStickers },
          supersededKeys: { ...localReg.supersededKeys, ...remNorm.supersededKeys },
        };
        if (remNorm.batches.length === 0 && localReg.batches.length > 0 && locTs > remTs) {
          merged.batches = localReg.batches;
        }
        cachedRegistry = normalizeQrRegistry(merged);
        writeStorageJson(REGISTRY_STORAGE_KEY, cachedRegistry);
        registryCloudOk = true;
      }
    } catch {
      cachedRegistry = localReg;
    }
    return cachedRegistry;
  }

  async function mutateQrRegistryAtomic(mutatorFn) {
    let remote = cachedRegistry;
    try {
      const fresh = await qrFetchWorkerState(REGISTRY_WORKER_KEY, true);
      if (fresh && typeof fresh === 'object' && (fresh.updatedAt || fresh.nextBatchSeq || fresh.batches?.length)) {
        remote = normalizeQrRegistry(fresh);
        registryCloudOk = true;
      }
    } catch {
      registryCloudOk = false;
    }
    const result = mutatorFn(normalizeQrRegistry(remote));
    const nextReg = normalizeQrRegistry(result?.registry || result);
    nextReg.updatedAt = new Date().toISOString();
    cachedRegistry = nextReg;
    writeStorageJson(REGISTRY_STORAGE_KEY, nextReg);
    try {
      await qrPutWorkerState(REGISTRY_WORKER_KEY, nextReg);
      registryCloudOk = true;
    } catch {
      registryCloudOk = false;
    }
    return { ...result, registry: nextReg, syncedToCloud: registryCloudOk };
  }

  function logQrSecurityEvent(eventObj) {
    const evt = {
      type: eventObj.type || 'ALERT',
      code: String(eventObj.code || '').slice(0, 80),
      reason: String(eventObj.reason || '').slice(0, 200),
      branchId: eventObj.branchId || getActiveBranchIdForQr() || 'ALL',
      byRole: getCurrentActorRole(),
      dev: getDeviceTag(),
      at: new Date().toISOString(),
    };
    mutateQrRegistryAtomic((reg) => {
      reg.securityEvents.unshift(evt);
      if (reg.securityEvents.length > 120) reg.securityEvents.length = 120;
      return { registry: reg };
    }).then(() => {
      updateAlertsBadge();
    }).catch(() => {});
  }

  // --- Sound Alerts ---
  function playScanTone(type = 'ok') {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (type === 'fraud') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.setValueAtTime(165, now + 0.14);
        gain.gain.value = 0.11;
        osc.start(now);
        osc.stop(now + 0.34);
      } else {
        osc.type = type === 'err' ? 'sawtooth' : 'sine';
        osc.frequency.value = type === 'ok' ? 1040 : type === 'dup' ? 660 : 260;
        gain.gain.value = 0.08;
        osc.start(now);
        osc.stop(now + (type === 'err' ? 0.22 : 0.11));
      }
      setTimeout(() => ctx.close().catch(() => {}), 420);
      if (navigator.vibrate) {
        navigator.vibrate(type === 'fraud' ? [140, 50, 140, 50, 200] : type === 'err' ? [90, 50, 90] : 40);
      }
    } catch {}
  }

  function getActiveBranchIdForQr() {
    if (typeof state !== 'undefined' && state.userRole !== 'ADMIN' && state.userBranchId) return state.userBranchId;
    return document.getElementById('globalBranch')?.value || '';
  }

  const BRAND_ORDER = [
    'infinix', 'tecno', 'realme', 'itel', 'redmi', 'vivo',
    'honor', 'samsung', 'nubia', 'zte', 'poco', 'oppo', 'apple',
  ];

  function resolveStickerBrand(rawBrand, fallbackText = '') {
    if (typeof canonAppRepoBrand === 'function') return canonAppRepoBrand(rawBrand, fallbackText);
    const trimmed = String(rawBrand || '').trim();
    if (trimmed) return trimmed;
    const up = String(fallbackText || '').toUpperCase();
    for (const b of BRAND_ORDER) {
      if (up.includes(b.toUpperCase())) return b.charAt(0).toUpperCase() + b.slice(1);
    }
    return 'Other';
  }

  function buildStickerCandidates(scope, branchFilter, mode = 'unique', registry = cachedRegistry) {
    const out = [];
    const lcMap = typeof getRepoLifecycleMap === 'function' ? getRepoLifecycleMap() : {};
    const activePrinted = getActivePrintedStatsByKey(registry);

    if (scope === 'repo') {
      const allRepos = (typeof state !== 'undefined' ? state.quotasData?.repos : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.allRepos : null) || [];
      for (const r of allRepos) {
        if (branchFilter && r.branch_id !== branchFilter) continue;
        const st = typeof getRepoLifecycleStatus === 'function' ? getRepoLifecycleStatus(r, lcMap) : 'in_inventory';
        if (st !== 'in_inventory') continue;
        const acct = String(r.account_no || '').trim().toUpperCase();
        const rDate = String(r.repo_date || '').slice(0, 10);
        const cleanModel = String(r.item || '').replace(/ACCT\s*#.*$/i, '').replace(/\(REPO\)|\bREPO\b/gi, '').replace(/\s+/g, ' ').trim();
        const altId = typeof getRepoLifecycleKey === 'function' ? getRepoLifecycleKey(r) : `${r.branch_id}::${acct || cleanModel}::${rDate}`;
        const genKey = `gen::repo::${altId}`;
        const printedGen = Number(registry?.nextUnitSerials?.[genKey]) || 0;
        const legacyId = encodeQrPayload('repo', { branchId: r.branch_id, accountNo: acct || cleanModel, repoDate: rDate });
        const brand = resolveStickerBrand('', cleanModel);
        out.push({
          id: legacyId,
          altId,
          kind: 'repo',
          branchId: r.branch_id,
          baseUnitKey: `${r.branch_id}::${acct || cleanModel}`,
          accountNo: acct || cleanModel,
          repoDate: rDate,
          brand,
          label: cleanModel || 'Repo Unit',
          sub: `REPO • ${BRANCH_NAMES[r.branch_id] || r.branch_id} • ${acct || rDate}${printedGen ? ` • Printed Gen #${printedGen}` : ''}`,
          tag: acct || rDate,
          branchName: BRANCH_NAMES[r.branch_id] || r.branch_id,
          badge: 'REPO',
          qty: 1,
          activePrinted: printedGen > 0 ? 1 : 0,
        });
      }
      return out;
    }

    if (scope === 'deposited') {
      const allDeps = (typeof state !== 'undefined' ? state.quotasData?.deposits : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.allDeposits : null) || [];
      for (const d of allDeps) {
        if (branchFilter && d.branch_id !== branchFilter) continue;
        const acct = String(d.account_no || '').trim().toUpperCase();
        const cleanModel = String(d.item || '').replace(/ACCT\s*#.*$/i, '').replace(/\s+/g, ' ').trim();
        const altId = typeof getDepositLifecycleKey === 'function' ? getDepositLifecycleKey(d) : `${d.branch_id}::${acct || cleanModel}`;
        const genKey = `gen::deposited::${altId}`;
        const printedGen = Number(registry?.nextUnitSerials?.[genKey]) || 0;
        const legacyId = encodeQrPayload('deposited', { branchId: d.branch_id, accountNo: acct || cleanModel });
        const brand = resolveStickerBrand('', cleanModel);
        out.push({
          id: legacyId,
          altId,
          kind: 'deposited',
          branchId: d.branch_id,
          baseUnitKey: `${d.branch_id}::${acct || cleanModel}`,
          accountNo: acct || cleanModel,
          brand,
          label: cleanModel || 'Deposited Unit',
          sub: `DEPOSITED • ${BRANCH_NAMES[d.branch_id] || d.branch_id} • ${acct}${printedGen ? ` • Printed Gen #${printedGen}` : ''}`,
          tag: acct,
          branchName: BRANCH_NAMES[d.branch_id] || d.branch_id,
          badge: 'DEPOSITED',
          qty: 1,
          activePrinted: printedGen > 0 ? 1 : 0,
        });
      }
      return out;
    }

    const invItems = (typeof state !== 'undefined' ? state.inventory?.items : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.inventory?.items : null) || [];
    const invBranches = (typeof state !== 'undefined' ? state.inventory?.branches : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.inventory?.branches : null) || [];
    const wantType = scope === 'accessories' ? 'Accessories' : 'Cellphones';
    const targetBranches = branchFilter ? invBranches.filter((b) => b.id === branchFilter) : invBranches;

    // Split per branch even when "All Branches" is selected so every QR is strictly branch-locked
    for (const it of invItems) {
      if (typeof isRepoInventoryItem === 'function' && isRepoInventoryItem(it)) continue;
      if ((it.product_type || 'Cellphones') !== wantType) continue;
      const title = String(it.name || it.model || '').trim();
      const brand = String(it.brand || it.category || resolveStickerBrand('', title) || 'Other').trim();
      const skuTag = String(it.sku || it.id).trim();

      for (const b of targetBranches) {
        const avail = Math.max(0, Number(it.byBranch?.[b.id]?.qtyAvailable) || 0);
        if (avail <= 0) continue;
        const bLabel = BRANCH_NAMES[b.id] || b.name || b.id;
        const skuBranchKey = `${scope}::${b.id}::${it.id}`;
        const activeCnt = activePrinted[skuBranchKey] || 0;
        const lastSer = Number(registry?.nextUnitSerials?.[skuBranchKey]) || 0;
        const candId = `${it.id}::${b.id}`;
        const isShelf = wantType === 'Accessories' && mode === 'shelf';
        out.push({
          id: candId,
          altId: it.id,
          productId: it.id,
          kind: isShelf ? 'shelf' : 'unit',
          branchId: b.id,
          brand,
          label: `${title}${!branchFilter ? ` (${bLabel})` : ''}`,
          sub: `${bLabel} • Stock: ${avail} • Active QRs: ${activeCnt}${lastSer ? ` (Next #${lastSer + 1})` : ''} • ${skuTag}`,
          tag: skuTag,
          branchName: bLabel,
          badge: wantType === 'Accessories' ? 'ACC' : 'NEW',
          qty: isShelf ? 1 : avail,
          maxStock: avail,
          activePrinted: activeCnt,
        });
      }
    }
    return out;
  }

  function drawQrVector(doc, text, x, y, sizeMm) {
    if (typeof window.qrcode !== 'function') throw new Error('QR library still loading — please try again in 2 seconds.');
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    const cell = sizeMm / count;
    doc.setFillColor(0, 0, 0);
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          doc.rect(x + c * cell, y + r * cell, cell + 0.04, cell + 0.04, 'F');
        }
      }
    }
  }

  function generateQrStickersPdf(stickers, format = 'a4', scope = 'repo', batchId = '') {
    const jspdfNs = window.jspdf || window.jspdf?.default;
    if (!jspdfNs?.jsPDF) throw new Error('PDF library still loading — please try again in 2 seconds.');
    if (!stickers.length) throw new Error('Select at least 1 item to generate QR stickers.');

    const todayIso = typeof todayStr !== 'undefined' ? todayStr : new Date().toISOString().slice(0, 10);
    const batchSuffix = batchId ? `_B${batchId}` : '';

    if (format === '40x30' || format === '50x30') {
      const W = format === '50x30' ? 50 : 40;
      const H = 30;
      const doc = new jspdfNs.jsPDF({ orientation: 'landscape', unit: 'mm', format: [W, H], compress: true });
      stickers.forEach((st, idx) => {
        if (idx > 0) doc.addPage([W, H], 'landscape');
        const qrSize = 21;
        drawQrVector(doc, st.payload, 2.2, 4.5, qrSize);
        const tx = 24.5;
        const tw = W - tx - 1.5;
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        doc.text('AB-GADGETZ [SIGNED]', tx, 5.2);
        doc.setFontSize(6.0);
        const titleLines = doc.splitTextToSize(asciiClean(st.title), tw).slice(0, 3);
        doc.text(titleLines, tx, 9.0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.8);
        doc.text(asciiClean(st.tag).slice(0, 26), tx, H - 6.0);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.0);
        doc.text(asciiClean(st.sub).slice(0, 34), tx, H - 2.6);
      });
      doc.save(`AB_Gadgetz_QR_${scope}_${format}${batchSuffix}_${todayIso}.pdf`);
      return;
    }

    // A4 Sticker Sheet: 3 cols x 8 rows = 24 crisp stickers/page
    const doc = new jspdfNs.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const cols = 3, rows = 8;
    const marginX = 7.5, marginY = 8.5;
    const cellW = 65, cellH = 35;
    const qrSize = 24;

    stickers.forEach((st, idx) => {
      const pos = idx % (cols * rows);
      if (idx > 0 && pos === 0) doc.addPage('a4', 'portrait');
      const col = pos % cols;
      const row = Math.floor(pos / cols);
      const x = marginX + col * cellW;
      const y = marginY + row * cellH;

      doc.setDrawColor(195, 202, 212);
      doc.setLineWidth(0.2);
      doc.rect(x, y, cellW - 2, cellH - 2);

      drawQrVector(doc, st.payload, x + 2.5, y + 4.5, qrSize);
      const tx = x + qrSize + 4.5;
      const tw = cellW - qrSize - 8;
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.text('AB-GADGETZ • SIGNED', tx, y + 6.4);
      doc.setFontSize(7.1);
      const lines = doc.splitTextToSize(asciiClean(st.title), tw).slice(0, 3);
      doc.text(lines, tx, y + 10.8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.text(asciiClean(st.tag).slice(0, 26), tx, y + cellH - 8.2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(71, 85, 105);
      doc.text(asciiClean(st.sub).slice(0, 36), tx, y + cellH - 4.4);
    });

    doc.save(`AB_Gadgetz_QR_${scope}_A4${batchSuffix}_${todayIso}.pdf`);
  }

  // --- Sticker Modal Controller ---
  let stickerCandidates = [];
  let visibleStickerCandidates = [];
  const selectedStickerIds = new Set();
  const customPrintQtys = new Map();
  let stickerFocusId = '';
  let stickerFocusBrand = '';
  let stickerView = 'print';

  async function ensureQrScopeDataLoaded(scope) {
    const jobs = [];
    if ((scope === 'repo' || scope === 'deposited') && !(typeof state !== 'undefined' && state.quotasData?.repos)) {
      jobs.push(typeof api === 'function' ? api('/api/quotas').then((d) => { if (d && typeof state !== 'undefined') state.quotasData = d; }).catch(() => {}) : Promise.resolve());
    }
    if ((scope === 'brandnew' || scope === 'accessories') && !(typeof state !== 'undefined' && state.inventory?.items?.length)) {
      jobs.push(typeof api === 'function' ? api('/api/inventory').then((inv) => { if (inv && typeof state !== 'undefined') state.inventory = inv; }).catch(() => {}) : Promise.resolve());
    }
    if (jobs.length) await Promise.all(jobs);
  }

  function filterStickerCandidates(candidates, { focusId = '', focusBrand = '', search = '' } = {}) {
    return (candidates || []).filter((it) => {
      if (focusId && it.id !== focusId && it.altId !== focusId) return false;
      if (focusBrand && String(it.brand || '').toLowerCase() !== String(focusBrand || '').toLowerCase()) return false;
      if (search && !`${it.brand || ''} ${it.label} ${it.sub} ${it.tag} ${it.branchName || ''}`.toLowerCase().includes(search)) return false;
      return true;
    });
  }

  function groupStickersByBrand(list) {
    const groups = new Map();
    for (const it of list || []) {
      const b = String(it.brand || 'Other').trim() || 'Other';
      if (!groups.has(b)) groups.set(b, []);
      groups.get(b).push(it);
    }
    return Array.from(groups.entries()).sort((a, b) => {
      const ra = BRAND_ORDER.indexOf(a[0].toLowerCase());
      const rb = BRAND_ORDER.indexOf(b[0].toLowerCase());
      const oa = ra < 0 ? BRAND_ORDER.length : ra;
      const ob = rb < 0 ? BRAND_ORDER.length : rb;
      return oa - ob || a[0].localeCompare(b[0]);
    });
  }

  function canIssueOrVoidStickers() {
    if (cachedRegistry.settings.allowStaffPrint) return true;
    return isOwnerPinTemporarilyUnlocked();
  }

  function updateStickerPinLockBanner() {
    const banner = document.getElementById('qrStickerPinLockBanner');
    const genBtn = document.getElementById('qrGeneratePdfBtn');
    const locked = !canIssueOrVoidStickers();
    if (banner) banner.classList.toggle('hidden', !locked);
    if (genBtn) genBtn.style.opacity = locked ? '0.65' : '1';
  }

  function setStickerView(nextView) {
    stickerView = nextView;
    document.querySelectorAll('.qr-sv-tab').forEach((btn) => {
      const act = btn.dataset.qsv === nextView;
      btn.style.borderColor = act ? 'rgba(214,190,122,0.75)' : '';
      btn.style.color = act ? '#f3e2a2' : '';
    });
    document.getElementById('qrStickerPrintView')?.classList.toggle('hidden', nextView !== 'print');
    document.getElementById('qrStickerBatchesView')?.classList.toggle('hidden', nextView !== 'batches');
    document.getElementById('qrStickerRulesView')?.classList.toggle('hidden', nextView !== 'rules');
    if (nextView === 'batches') renderBatchHistoryList();
    if (nextView === 'rules') renderSecurityRulesForm();
  }

  function renderSecurityRulesForm() {
    const s = cachedRegistry.settings;
    const setChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = Boolean(val); };
    setChk('qrRuleLockPrintChk', !s.allowStaffPrint);
    setChk('qrRuleBranchLockChk', s.lockBrandNewToBranch);
    setChk('qrRuleSpotCheckChk', s.requireSpotCheck);
    setChk('qrRuleStrictSignedChk', s.strictSignedOnly);
    const msg = document.getElementById('qrRulesStatusMsg');
    if (msg) msg.textContent = '';
  }

  function renderBatchHistoryList() {
    const wrap = document.getElementById('qrBatchHistoryList');
    if (!wrap) return;
    const batches = cachedRegistry.batches || [];
    if (!batches.length) {
      wrap.innerHTML = '<div class="muted small" style="padding:14px;text-align:center;">No sticker batches registered yet. Print a PDF to track &amp; void batches cleanly.</div>';
      return;
    }
    wrap.innerHTML = batches.map((b) => {
      const voided = b.status === 'voided' || Boolean(cachedRegistry.voidedBatches?.[b.batchId]);
      const partial = b.status === 'partial_void' && !voided;
      const badgeColor = voided ? '#fca5a5' : partial ? '#fde68a' : '#86efac';
      const badgeBg = voided ? 'rgba(239,68,68,0.16)' : partial ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)';
      const badgeText = voided ? 'VOIDED' : partial ? 'PARTIAL VOID' : 'ACTIVE';
      const bLabel = b.branchId === 'MULTI' ? 'Per-Branch Split' : (BRANCH_NAMES[b.branchId] || b.branchId || 'All');
      const hasRangeEntries = (b.entries || []).some((e) => e.kind === 'P2');
      const detailText = (b.entries || []).slice(0, 3).map((e) =>
        e.kind === 'P2' ? `${e.label} (#${e.startSerial}-#${e.endSerial})` : `${e.label} (G${e.gen || 1})`
      ).join(', ') + ((b.entries || []).length > 3 ? ` +${b.entries.length - 3} more` : '');

      return `
        <div style="padding:8px 10px;border-radius:8px;background:#141b24;border:1px solid ${voided ? 'rgba(239,68,68,0.4)' : partial ? 'rgba(245,158,11,0.4)' : '#253244'};">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:12px;color:#f8fafc;">Batch ${escHtml(b.batchId)}</strong>
              <span style="font-size:10px;font-weight:800;padding:2px 6px;border-radius:999px;background:${badgeBg};color:${badgeColor};margin-left:5px;">${badgeText}</span>
              <div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">${escHtml(b.date)} • ${escHtml(bLabel)} • ${escHtml(b.scope)} (${b.totalStickers} QRs) • By ${escHtml(b.byRole)}</div>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${!voided && hasRangeEntries ? `<button type="button" class="secondary qr-void-range-btn" data-bid="${escHtml(b.batchId)}" style="padding:3px 8px;font-size:10.5px;min-height:0;border-color:rgba(245,158,11,0.5);color:#fde68a;">✂️ Void Range</button>` : ''}
              ${!voided ? `<button type="button" class="secondary qr-void-batch-btn" data-bid="${escHtml(b.batchId)}" style="padding:3px 8px;font-size:10.5px;min-height:0;border-color:rgba(248,113,113,0.5);color:#fca5a5;">🚫 Void Batch</button>` : ''}
            </div>
          </div>
          ${detailText ? `<div style="font-size:10.5px;color:#cbd5e1;margin-top:4px;">${escHtml(detailText)}</div>` : ''}
          ${b.voidReason ? `<div style="font-size:10.5px;color:#fca5a5;margin-top:3px;">Void note: ${escHtml(b.voidReason)}</div>` : ''}
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('.qr-void-batch-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await requireOwnerPinUnlock('void a QR sticker batch'))) return;
        const bid = btn.dataset.bid;
        const reason = window.prompt(`Void ENTIRE Batch ${bid}? Enter reason (e.g., Printer jam, Lost sheet):`, 'Printer jam / Voided');
        if (reason == null) return;
        await mutateQrRegistryAtomic((reg) => applyBatchVoidToRegistry(reg, bid, { reason: reason || 'Voided by Admin', actorRole: getCurrentActorRole() }));
        renderBatchHistoryList();
        renderQrStickerModalList({ selectAllByDefault: false });
      });
    });

    wrap.querySelectorAll('.qr-void-range-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await requireOwnerPinUnlock('void a sticker serial range'))) return;
        const bid = btn.dataset.bid;
        const rangeTxt = window.prompt(`Partial Void inside Batch ${bid}.\nEnter serial number or range to void (e.g., "4-6" or "5"):`, '');
        if (!rangeTxt) return;
        const m = rangeTxt.trim().match(/^(\d+)(?:\s*[-–to]+\s*(\d+))?$/i);
        if (!m) { alert('Please enter a number or range like 4-6.'); return; }
        const startS = parseInt(m[1], 10);
        const endS = m[2] ? parseInt(m[2], 10) : startS;
        const reason = window.prompt('Reason for voiding these stickers:', 'Printer jammed midway') || 'Printer jammed';
        await mutateQrRegistryAtomic((reg) => applyBatchVoidToRegistry(reg, bid, { startSerial: startS, endSerial: endS, reason, actorRole: getCurrentActorRole() }));
        renderBatchHistoryList();
        renderQrStickerModalList({ selectAllByDefault: false });
      });
    });
  }

  function renderQrStickerModalList({ selectAllByDefault = false } = {}) {
    const scope = document.getElementById('qrStickerScopeSelect')?.value || 'repo';
    const modeSel = document.getElementById('qrStickerModeSelect');
    if (modeSel) {
      const onlyUnique = scope !== 'accessories';
      modeSel.disabled = onlyUnique;
      if (onlyUnique) modeSel.value = 'unique';
    }
    const supWrap = document.getElementById('qrSupersedeOldWrap');
    if (supWrap) supWrap.classList.toggle('hidden', scope !== 'repo' && scope !== 'deposited');
    const mode = modeSel?.value || 'unique';
    const branchId = getActiveBranchIdForQr();
    const q = String(document.getElementById('qrStickerSearchInput')?.value || '').trim().toLowerCase();
    const listEl = document.getElementById('qrStickerItemList');
    const metaEl = document.getElementById('qrStickerCountMeta');
    if (!listEl) return;

    updateStickerPinLockBanner();
    stickerCandidates = buildStickerCandidates(scope, branchId, mode, cachedRegistry);
    for (const it of stickerCandidates) {
      if (customPrintQtys.has(it.id)) it.printQty = customPrintQtys.get(it.id);
      else it.printQty = it.qty;
    }

    const visible = filterStickerCandidates(stickerCandidates, {
      focusId: stickerFocusId,
      focusBrand: stickerFocusBrand,
      search: q,
    });
    visibleStickerCandidates = visible;

    if (selectAllByDefault) {
      selectedStickerIds.clear();
      visible.forEach((it) => selectedStickerIds.add(it.id));
    }
    const selAllChk = document.getElementById('qrStickerSelectAllChk');
    if (selAllChk) {
      selAllChk.checked = visible.length > 0 && visible.every((it) => selectedStickerIds.has(it.id));
    }

    const updateSelectedMeta = () => {
      let totalStickers = 0;
      let selItems = 0;
      for (const it of visible) {
        if (selectedStickerIds.has(it.id)) {
          selItems++;
          totalStickers += Math.max(0, Number(it.printQty ?? it.qty) || 0);
        }
      }
      if (metaEl) metaEl.textContent = `${selItems} item(s) • ${totalStickers} sticker(s)`;
    };

    const focusBannerHtml = (stickerFocusId || stickerFocusBrand)
      ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border-radius:8px;background:rgba(214,190,122,0.14);border:1px solid rgba(214,190,122,0.5);margin-bottom:4px;font-size:11.5px;">
           <span style="color:#f3e2a2;font-weight:700;">🎯 ${escHtml(stickerFocusId ? `Focused Model: ${visible[0]?.label || stickerFocusId}` : `Brand Filter: ${stickerFocusBrand}`)}</span>
           <button type="button" id="qrStickerClearFocusBtn" class="secondary" style="padding:2px 8px;font-size:10.5px;min-height:0;">Show All</button>
         </div>`
      : '';

    const isBulkUnit = scope === 'brandnew' || (scope === 'accessories' && mode !== 'shelf');
    const renderRow = (it) => {
      const pQty = Number(it.printQty ?? it.qty) || 0;
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:7px;background:#141b24;border:1px solid #233041;">
          <label style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;margin:0;cursor:pointer;">
            <input type="checkbox" class="qr-st-chk" data-id="${escHtml(it.id)}" ${selectedStickerIds.has(it.id) ? 'checked' : ''} style="margin:0;width:15px;height:15px;flex-shrink:0;" />
            <span style="min-width:0;">
              <div style="font-size:12px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(it.label)}</div>
              <div style="font-size:10.5px;color:#94a3b8;">${escHtml(it.sub)}</div>
            </span>
          </label>
          ${isBulkUnit
            ? `<div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                 <span style="font-size:10px;color:#94a3b8;">Qty</span>
                 <input type="number" min="0" max="500" class="qr-qty-inp" data-id="${escHtml(it.id)}" value="${pQty}" style="width:52px;padding:3px 5px;font-size:11.5px;font-weight:800;text-align:center;color:#f3e2a2;background:#0d1218;border:1px solid #334155;border-radius:6px;" />
               </div>`
            : `<span style="font-size:10.5px;font-weight:800;color:#dfd09b;white-space:nowrap;">1 QR</span>`
          }
        </div>
      `;
    };

    const groupedByBrand = groupStickersByBrand(visible);
    listEl.innerHTML = visible.length
      ? focusBannerHtml + groupedByBrand.map(([brand, items]) => {
          const allBrandSel = items.every((x) => selectedStickerIds.has(x.id));
          const brandQty = items.reduce((s, x) => s + Math.max(0, Number(x.printQty ?? x.qty) || 0), 0);
          return `
            <div style="margin-top:4px;">
              <label style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 9px;border-radius:7px;background:#1c2430;border:1px solid #2e3b4e;cursor:pointer;margin:0 0 4px;">
                <span style="display:flex;align-items:center;gap:7px;">
                  <input type="checkbox" class="qr-brand-chk" data-brand="${escHtml(brand)}" ${allBrandSel ? 'checked' : ''} style="margin:0;width:14px;height:14px;" />
                  <strong style="font-size:11.5px;color:#dfd09b;letter-spacing:0.4px;text-transform:uppercase;">${escHtml(brand)}</strong>
                </span>
                <span style="font-size:10.5px;color:#94a3b8;font-weight:700;">${items.length} row(s) • ${brandQty} QR</span>
              </label>
              <div style="display:grid;gap:4px;padding-left:8px;">
                ${items.map(renderRow).join('')}
              </div>
            </div>
          `;
        }).join('')
      : `${focusBannerHtml}<div class="muted small" style="padding:14px;text-align:center;">No stocked items match this filter.</div>`;

    listEl.querySelector('#qrStickerClearFocusBtn')?.addEventListener('click', () => {
      stickerFocusId = '';
      stickerFocusBrand = '';
      renderQrStickerModalList({ selectAllByDefault: true });
    });

    listEl.querySelectorAll('.qr-brand-chk').forEach((bChk) => {
      bChk.addEventListener('change', () => {
        const bItems = visible.filter((x) => (x.brand || 'Other') === bChk.dataset.brand);
        bItems.forEach((x) => {
          if (bChk.checked) selectedStickerIds.add(x.id);
          else selectedStickerIds.delete(x.id);
        });
        renderQrStickerModalList({ selectAllByDefault: false });
      });
    });

    listEl.querySelectorAll('.qr-st-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        if (chk.checked) selectedStickerIds.add(chk.dataset.id);
        else selectedStickerIds.delete(chk.dataset.id);
        updateSelectedMeta();
      });
    });

    listEl.querySelectorAll('.qr-qty-inp').forEach((inp) => {
      inp.addEventListener('input', () => {
        const id = inp.dataset.id;
        const val = Math.max(0, Math.min(500, parseInt(inp.value, 10) || 0));
        customPrintQtys.set(id, val);
        const it = visible.find((x) => x.id === id);
        if (it) it.printQty = val;
        if (val > 0) selectedStickerIds.add(id);
        const chk = inp.closest('div')?.parentElement?.querySelector('.qr-st-chk');
        if (chk && val > 0) chk.checked = true;
        updateSelectedMeta();
      });
    });

    updateSelectedMeta();
  }

  async function openQrStickerModal(initialScope = 'repo', opts = {}) {
    const modal = document.getElementById('qrStickerModal');
    const scopeSel = document.getElementById('qrStickerScopeSelect');
    const searchInp = document.getElementById('qrStickerSearchInput');
    const msgEl = document.getElementById('qrStickerStatusMsg');
    if (!modal) return;
    stickerFocusId = opts?.focusId || '';
    stickerFocusBrand = opts?.focusBrand || '';
    customPrintQtys.clear();
    if (scopeSel) scopeSel.value = initialScope;
    if (searchInp) searchInp.value = '';
    if (msgEl) msgEl.textContent = '';
    selectedStickerIds.clear();
    setStickerView('print');
    modal.classList.remove('hidden');

    await Promise.all([
      ensureQrScopeDataLoaded(initialScope),
      loadQrRegistry(true),
      loadUnitImeiRegistry(false),
    ]);
    renderQrStickerModalList({ selectAllByDefault: true });
  }

  // --- QR Physical Inventory Scanner Controller (Live D1 Multi-Phone Sync + Security Alerts + Spot-Checks) ---
  const scanState = {
    sessionId: `S${Date.now()}`,
    scope: 'repo',
    actionMode: 'count',
    filter: 'missing',
    view: 'scanner',
    cameraActive: false,
    cameraTargetInputId: '',
    stream: null,
    rafId: null,
    syncTimer: null,
    activeBindContext: null,
    lastCode: '',
    lastCodeAt: 0,
    lastShelfLockCode: '',
    startedAt: new Date().toISOString(),
    resetAt: null,
    verifiedRepos: {},      // repoKey -> { at, byRole, dev }
    verifiedDeps: {},       // depKey -> { at, byRole, dev }
    verifiedUnits: {},      // productId -> { serial: { at, byRole, dev } }
    shelfCounts: {},        // productId -> { count, updatedAt, byRole }
    spotChecks: {},         // targetKey -> { label, imei4, status, at, byRole }
    pendingSpotCheck: null, // { targetKey, label, serial }
    issues: [],             // [{ code, reason, severity, at, byRole }]
  };

  function getScanStorageKey(branchId = getActiveBranchIdForQr(), scope = scanState.scope) {
    return `ab_qr_scan_sess_v2::${branchId || 'ALL'}::${scope}`;
  }

  function getScanCloudKey(branchId = getActiveBranchIdForQr(), scope = scanState.scope) {
    const b = String(branchId || 'all').replace(/[^a-z0-9_-]/gi, '_');
    const s = String(scope || 'repo').replace(/[^a-z0-9_-]/gi, '_');
    return `qr_scan_${b}_${s}`;
  }

  function setCloudSyncPill(text, ok = true) {
    const pill = document.getElementById('qrScanCloudPill');
    if (!pill) return;
    pill.textContent = text;
    pill.style.borderColor = ok ? 'rgba(52,211,153,0.45)' : 'rgba(245,158,11,0.5)';
    pill.style.color = ok ? '#86efac' : '#fde68a';
  }

  function exportScanStatePayload() {
    return {
      sessionId: scanState.sessionId,
      branchId: getActiveBranchIdForQr() || '',
      scope: scanState.scope,
      startedAt: scanState.startedAt,
      resetAt: scanState.resetAt,
      updatedAt: new Date().toISOString(),
      verifiedRepos: scanState.verifiedRepos,
      verifiedDeps: scanState.verifiedDeps,
      verifiedUnits: scanState.verifiedUnits,
      shelfCounts: scanState.shelfCounts,
      spotChecks: scanState.spotChecks,
      issues: scanState.issues.slice(0, 120),
    };
  }

  function applyScanPayloadToState(payload) {
    if (!payload || typeof payload !== 'object') return;
    scanState.sessionId = payload.sessionId || scanState.sessionId;
    scanState.startedAt = payload.startedAt || scanState.startedAt;
    scanState.resetAt = payload.resetAt || null;
    scanState.verifiedRepos = payload.verifiedRepos && typeof payload.verifiedRepos === 'object' ? payload.verifiedRepos : {};
    scanState.verifiedDeps = payload.verifiedDeps && typeof payload.verifiedDeps === 'object' ? payload.verifiedDeps : {};
    scanState.verifiedUnits = payload.verifiedUnits && typeof payload.verifiedUnits === 'object' ? payload.verifiedUnits : {};
    scanState.shelfCounts = payload.shelfCounts && typeof payload.shelfCounts === 'object' ? payload.shelfCounts : {};
    scanState.spotChecks = payload.spotChecks && typeof payload.spotChecks === 'object' ? payload.spotChecks : {};
    scanState.issues = Array.isArray(payload.issues) ? payload.issues : [];
  }

  async function syncScanSessionWithCloud({ pushLocal = false } = {}) {
    const storeKey = getScanStorageKey();
    const cloudKey = getScanCloudKey();
    const localPayload = exportScanStatePayload();
    writeStorageJson(storeKey, localPayload);
    try {
      setCloudSyncPill(pushLocal ? '☁️ Syncing...' : '☁️ D1 Live', true);
      const remote = await qrFetchWorkerState(cloudKey, true).catch(() => null);
      const merged = remote && typeof remote === 'object' && remote.sessionId
        ? mergeScanPayloads(localPayload, remote)
        : localPayload;
      applyScanPayloadToState(merged);
      writeStorageJson(storeKey, merged);
      if (pushLocal || !remote?.sessionId) {
        await qrPutWorkerState(cloudKey, merged);
      }
      setCloudSyncPill(`☁️ D1 Synced`, true);
      renderQrScanDashboard();
    } catch {
      setCloudSyncPill('☁️ Local Saved', false);
    }
  }

  function restoreScanSession() {
    scanState.sessionId = `S${Date.now()}`;
    scanState.startedAt = new Date().toISOString();
    scanState.resetAt = null;
    scanState.verifiedRepos = {};
    scanState.verifiedDeps = {};
    scanState.verifiedUnits = {};
    scanState.shelfCounts = {};
    scanState.spotChecks = {};
    scanState.pendingSpotCheck = null;
    scanState.issues = [];
    const saved = readStorageJson(getScanStorageKey(), null);
    if (saved) applyScanPayloadToState(saved);
  }

  function updateAlertsBadge() {
    const btn = document.getElementById('qrAlertsViewTabBtn');
    const cnt = (cachedRegistry.securityEvents || []).length;
    if (btn) {
      btn.textContent = cnt > 0 ? `🚨 Security Log (${cnt})` : '🚨 Security Log';
    }
  }

  function setScanFeedback(kind, msg, actionHtml = '') {
    const el = document.getElementById('qrScanFeedbackBanner');
    const actEl = document.getElementById('qrScanFeedbackAction');
    if (el) {
      el.classList.remove('hidden');
      if (kind === 'ok') {
        el.style.cssText = 'padding:8px 11px;border-radius:9px;margin-bottom:8px;font-size:12px;font-weight:700;background:rgba(16,185,129,0.18);border:1px solid rgba(52,211,153,0.55);color:#86efac;';
      } else if (kind === 'dup') {
        el.style.cssText = 'padding:8px 11px;border-radius:9px;margin-bottom:8px;font-size:12px;font-weight:700;background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.5);color:#fde68a;';
      } else {
        el.style.cssText = 'padding:8px 11px;border-radius:9px;margin-bottom:8px;font-size:12px;font-weight:800;background:rgba(239,68,68,0.22);border:1.5px solid rgba(248,113,113,0.75);color:#fecaca;';
      }
      el.textContent = msg;
    }
    if (actEl) {
      if (actionHtml) {
        actEl.innerHTML = actionHtml;
        actEl.classList.remove('hidden');
      } else {
        actEl.innerHTML = '';
        actEl.classList.add('hidden');
      }
    }
  }

  function getExpectedRowsForScan() {
    const branchId = getActiveBranchIdForQr();
    const scope = scanState.scope;
    const lcMap = typeof getRepoLifecycleMap === 'function' ? getRepoLifecycleMap() : {};
    if (scope === 'repo') {
      const allRepos = (typeof state !== 'undefined' ? state.quotasData?.repos : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.allRepos : null) || [];
      return allRepos
        .filter((r) => (!branchId || r.branch_id === branchId) && (typeof getRepoLifecycleStatus === 'function' ? getRepoLifecycleStatus(r, lcMap) === 'in_inventory' : true))
        .map((r) => {
          const acct = String(r.account_no || '').trim().toUpperCase();
          const rDate = String(r.repo_date || '').slice(0, 10);
          const key = `${r.branch_id}::${acct}::${rDate}`;
          const label = String(r.item || '').replace(/ACCT\s*#.*$/i, '').replace(/\(REPO\)|\bREPO\b/gi, '').replace(/\s+/g, ' ').trim();
          const scanned = scanState.verifiedRepos[key] ? 1 : 0;
          return { key, kind: 'repo', branchId: r.branch_id, branchName: BRANCH_NAMES[r.branch_id] || r.branch_id, label, sub: `${BRANCH_NAMES[r.branch_id] || r.branch_id} • ${acct} • ${rDate}`, tag: acct, expected: 1, scanned };
        });
    }
    if (scope === 'deposited') {
      const allDeps = (typeof state !== 'undefined' ? state.quotasData?.deposits : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.allDeposits : null) || [];
      return allDeps
        .filter((d) => !branchId || d.branch_id === branchId)
        .map((d) => {
          const acct = String(d.account_no || '').trim().toUpperCase();
          const key = `${d.branch_id}::${acct}`;
          const label = String(d.item || '').replace(/ACCT\s*#.*$/i, '').replace(/\s+/g, ' ').trim();
          const scanned = scanState.verifiedDeps[key] ? 1 : 0;
          return { key, kind: 'deposited', branchId: d.branch_id, branchName: BRANCH_NAMES[d.branch_id] || d.branch_id, label, sub: `${BRANCH_NAMES[d.branch_id] || d.branch_id} • ${acct}`, tag: acct, expected: 1, scanned };
        });
    }
    const invItems = (typeof state !== 'undefined' ? state.inventory?.items : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.inventory?.items : null) || [];
    const invBranches = (typeof state !== 'undefined' ? state.inventory?.branches : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.inventory?.branches : null) || [];
    const wantType = scope === 'accessories' ? 'Accessories' : 'Cellphones';
    const targetBranches = branchId ? invBranches.filter((b) => b.id === branchId) : invBranches;
    const rows = [];
    for (const it of invItems) {
      if (typeof isRepoInventoryItem === 'function' && isRepoInventoryItem(it)) continue;
      if ((it.product_type || 'Cellphones') !== wantType) continue;
      let expected = 0;
      for (const b of targetBranches) expected += Math.max(0, Number(it.byBranch?.[b.id]?.qtyAvailable) || 0);
      if (expected <= 0) continue;
      const serialCnt = Object.keys(scanState.verifiedUnits[it.id] || {}).length;
      const shelfVal = scanState.shelfCounts[it.id];
      const shelfCnt = typeof shelfVal === 'object' ? (Number(shelfVal?.count) || 0) : (Number(shelfVal) || 0);
      const scanned = serialCnt + shelfCnt;
      rows.push({
        key: it.id,
        kind: 'product',
        label: String(it.name || it.model || '').trim(),
        sub: `${it.sku || it.id} • Expected ${expected}`,
        tag: it.sku || it.id,
        expected,
        scanned,
      });
    }
    return rows;
  }

  function renderSpotCheckBanner() {
    const banner = document.getElementById('qrSpotCheckBanner');
    const txt = document.getElementById('qrSpotCheckTargetText');
    const inp = document.getElementById('qrSpotCheckImeiInput');
    if (!banner || !txt) return;
    if (!scanState.pendingSpotCheck) {
      banner.classList.add('hidden');
      return;
    }
    txt.innerHTML = `Randomly picked unit: <strong>${escHtml(scanState.pendingSpotCheck.label)}</strong> — Visually open box / inspect unit to prove it is NOT empty!`;
    if (inp) inp.value = '';
    banner.classList.remove('hidden');
  }

  function triggerRandomSpotCheck({ manual = false } = {}) {
    if (!manual && (!cachedRegistry.settings.requireSpotCheck || scanState.scope === 'accessories' || scanState.actionMode !== 'count')) return;
    if (scanState.pendingSpotCheck && !manual) return;
    const pool = [];
    const rows = getExpectedRowsForScan();
    const labelById = new Map(rows.map((r) => [r.key, r.label]));

    for (const rKey of Object.keys(scanState.verifiedRepos)) {
      if (!scanState.spotChecks[rKey]) {
        pool.push({ targetKey: rKey, label: `${labelById.get(rKey) || rKey.split('::')[1] || rKey}` });
      }
    }
    for (const dKey of Object.keys(scanState.verifiedDeps)) {
      if (!scanState.spotChecks[dKey]) {
        pool.push({ targetKey: dKey, label: `${labelById.get(dKey) || dKey}` });
      }
    }
    for (const [pid, serMap] of Object.entries(scanState.verifiedUnits)) {
      for (const ser of Object.keys(serMap || {})) {
        const tKey = `${pid}::${ser}`;
        if (!scanState.spotChecks[tKey]) {
          pool.push({ targetKey: tKey, label: `${labelById.get(pid) || pid} (Serial #${ser})` });
        }
      }
    }
    if (!pool.length) {
      if (manual) setScanFeedback('dup', 'Scan at least 1 un-checked phone/repo unit first to run a random physical spot-check.');
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    scanState.pendingSpotCheck = pick;
    renderSpotCheckBanner();
  }

  function maybeAutoSpotCheck() {
    const rows = getExpectedRowsForScan();
    const totVerified = rows.reduce((s, r) => s + Math.min(r.expected, r.scanned), 0);
    if ([3, 10, 22, 35, 50].includes(totVerified)) {
      triggerRandomSpotCheck({ manual: false });
    }
  }

  function markRepoSoldByKey(repoKey, label) {
    const role = getCurrentActorRole();
    const nowIso = new Date().toISOString();
    if (typeof saveRepoLifecycleUpdates === 'function') {
      saveRepoLifecycleUpdates({ [repoKey]: { status: 'sold', byRole: role, at: nowIso } });
    } else if (typeof getRepoLifecycleMap === 'function' && typeof saveCloudKvState === 'function') {
      const cur = getRepoLifecycleMap();
      const next = { ...cur, [repoKey]: { status: 'sold', byRole: role, at: nowIso } };
      saveCloudKvState('repo_lifecycle', 'ab_repo_lifecycle_v1', { entries: next }, { immediate: true });
    } else {
      return false;
    }
    if (typeof renderRepoPricingTool === 'function') renderRepoPricingTool();
    setScanFeedback('ok', `✅ Marked SOLD: ${label} (${repoKey.split('::')[1] || ''}) — REMINDER: Peel QR sticker off phone before handing to buyer!`);
    playScanTone('ok');
    renderQrScanDashboard();
    return true;
  }

  function getModelLabelForParsed(parsed, expectedRows = []) {
    if (!parsed) return '';
    const uKey = buildUnitRegistryKey(parsed);
    const existing = uKey && cachedUnitImeiReg.entries?.[uKey];
    if (existing?.modelLabel) return existing.modelLabel;
    if (parsed.kind === 'repo') {
      const m = expectedRows.find((r) => r.key === parsed.repoKey);
      return m?.label || parsed.accountNo || 'Repo Unit';
    }
    if (parsed.kind === 'unit') {
      const m = expectedRows.find((r) => r.key === parsed.productId);
      return m?.label || parsed.productId || 'Unit';
    }
    return parsed.accountNo || parsed.productId || 'Unit';
  }

  function openImeiBindPanel(parsed, modelLabel, { forMarkSold = false } = {}) {
    const panel = document.getElementById('qrImeiBindPanel');
    const warPanel = document.getElementById('qrWarrantyResultPanel');
    if (!panel) return;
    if (warPanel) warPanel.classList.add('hidden');
    const unitKey = buildUnitRegistryKey(parsed);
    const existing = (cachedUnitImeiReg.entries && cachedUnitImeiReg.entries[unitKey]) || {};
    scanState.activeBindContext = { parsed, unitKey, modelLabel, forMarkSold };
    const titleEl = document.getElementById('qrImeiBindTitle');
    const subEl = document.getElementById('qrImeiBindSub');
    if (titleEl) titleEl.textContent = forMarkSold ? `✅ Sold — Attach IMEI / Customer (${modelLabel})` : `🏷️ Bind IMEI & Supplier — ${modelLabel}`;
    if (subEl) subEl.textContent = `${BRANCH_NAMES[parsed.branchId] || 'Branch'} · Serial #${parsed.serial || parsed.accountNo || '—'}${existing.imei1 ? ' · Already Bound' : ''}`;
    const i1 = document.getElementById('qrBindImei1Input');
    const i2 = document.getElementById('qrBindImei2Input');
    const sup = document.getElementById('qrBindSupplierSelect');
    const rcv = document.getElementById('qrBindReceivedDateInput');
    const ord = document.getElementById('qrBindOrderNoInput');
    const cust = document.getElementById('qrBindCustomerInput');
    if (i1) i1.value = existing.imei1 || '';
    if (i2) i2.value = existing.imei2 || '';
    if (sup) sup.value = existing.supplier || (parsed.kind === 'repo' ? 'Repo / Trade-In' : 'AB Main Supplier');
    if (rcv) rcv.value = existing.receivedDate || new Date().toISOString().slice(0, 10);
    if (ord) ord.value = existing.soldOrderNo || '';
    if (cust) cust.value = existing.soldCustomer || '';
    panel.classList.remove('hidden');
    i1?.focus();
  }

  function renderWarrantyResultPanel(parsed, modelLabel) {
    const panel = document.getElementById('qrWarrantyResultPanel');
    const bindPanel = document.getElementById('qrImeiBindPanel');
    if (!panel) return;
    if (bindPanel) bindPanel.classList.add('hidden');
    const unitKey = buildUnitRegistryKey(parsed);
    const rec = cachedUnitImeiReg.entries?.[unitKey];
    const brName = BRANCH_NAMES[parsed.branchId] || parsed.branchId || '—';
    if (!rec) {
      panel.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <div style="font-size:12.5px;font-weight:900;color:#fde68a;">🛡️ ${escHtml(modelLabel)} (${escHtml(brName)} · #${escHtml(parsed.serial || parsed.accountNo || '—')})</div>
            <div class="small muted" style="margin-top:2px;">No IMEI or Supplier bound to this QR serial yet.</div>
          </div>
          <button type="button" id="qrWarBindNowBtn" style="padding:5px 10px;font-size:11.5px;font-weight:800;min-height:0;">🏷️ Bind IMEI &amp; Supplier</button>
        </div>`;
      panel.classList.remove('hidden');
      document.getElementById('qrWarBindNowBtn')?.addEventListener('click', () => openImeiBindPanel(parsed, modelLabel));
      return;
    }
    const isSold = rec.status === 'SOLD';
    const badgeColor = isSold ? '#fca5a5' : '#86efac';
    const badgeText = isSold ? `SOLD (${escHtml(rec.soldDate || '—')})` : 'ON HAND';
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
        <div>
          <div style="font-size:13px;font-weight:900;color:#f8fafc;">🛡️ ${escHtml(rec.modelLabel || modelLabel)}</div>
          <div class="small muted">${escHtml(brName)} · Serial #${escHtml(rec.serial || parsed.serial || parsed.accountNo || '—')}</div>
        </div>
        <span style="font-size:11px;font-weight:900;padding:3px 8px;border-radius:999px;border:1px solid ${badgeColor};color:${badgeColor};">${badgeText}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:6px;font-size:11.5px;margin-bottom:8px;">
        <div><span class="muted">Supplier:</span> <strong>${escHtml(rec.supplier || '—')}</strong></div>
        <div><span class="muted">IMEI 1:</span> <strong>${escHtml(rec.imei1 || '—')}</strong></div>
        <div><span class="muted">IMEI 2:</span> <strong>${escHtml(rec.imei2 || '—')}</strong></div>
        <div><span class="muted">Received:</span> <strong>${escHtml(rec.receivedDate || '—')}</strong></div>
        <div><span class="muted">Order #:</span> <strong>${escHtml(rec.soldOrderNo || '—')}</strong></div>
        <div><span class="muted">Customer:</span> <strong>${escHtml(rec.soldCustomer || '—')}</strong></div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
        <button type="button" id="qrWarEditBtn" class="secondary" style="padding:4px 9px;font-size:11px;min-height:0;">🏷️ Edit IMEI / Supplier</button>
        ${!isSold ? `<button type="button" id="qrWarMarkSoldBtn" style="padding:4px 10px;font-size:11px;font-weight:800;min-height:0;">✅ Mark Sold</button>` : ''}
      </div>`;
    panel.classList.remove('hidden');
    document.getElementById('qrWarEditBtn')?.addEventListener('click', () => openImeiBindPanel(parsed, rec.modelLabel || modelLabel));
    document.getElementById('qrWarMarkSoldBtn')?.addEventListener('click', () => {
      const res = markUnitRegistrySold(cachedUnitImeiReg, { parsed, unitKey, modelLabel: rec.modelLabel || modelLabel, byRole: getCurrentActorRole() });
      if (res.ok) {
        persistUnitImeiRegistry(res.registry);
        if (parsed.kind === 'repo') markRepoSoldByKey(parsed.repoKey, rec.modelLabel || modelLabel);
        playScanTone('ok');
        setScanFeedback('ok', `✅ Marked SOLD: ${rec.modelLabel || modelLabel} (IMEI: ${rec.imei1 || '—'})`);
        renderWarrantyResultPanel(parsed, modelLabel);
      }
    });
  }

  function handleScannedQrCode(rawText, { fromCamera = false } = {}) {
    const parsed = parseQrPayload(rawText);
    const activeBranch = getActiveBranchIdForQr();
    const secCheck = verifyQrSecurity(parsed, cachedRegistry, {
      expectedBranchId: activeBranch,
      expectedScope: ['mark_sold', 'bind_imei', 'warranty'].includes(scanState.actionMode) ? '' : scanState.scope,
      actionMode: scanState.actionMode,
    });
    const timeLabel = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

    if (!secCheck.ok) {
      playScanTone(secCheck.severity === 'fraud' ? 'fraud' : 'err');
      if (secCheck.code === 'WRONG_SCOPE' && secCheck.targetScope) {
        const swBtn = `<button type="button" id="qrQuickSwitchScopeBtn" class="secondary" style="padding:4px 10px;font-size:11.5px;min-height:0;border-color:rgba(214,190,122,0.65);color:#f3e2a2;">🔄 Switch Scope &amp; Verify Now</button>`;
        setScanFeedback('err', `⚠️ ${secCheck.reason}`, swBtn);
        document.getElementById('qrQuickSwitchScopeBtn')?.addEventListener('click', async () => {
          const sel = document.getElementById('qrScanScopeSelect');
          if (sel) sel.value = secCheck.targetScope;
          scanState.scope = secCheck.targetScope;
          await ensureQrScopeDataLoaded(secCheck.targetScope);
          restoreScanSession();
          await syncScanSessionWithCloud({ pushLocal: false });
          handleScannedQrCode(rawText, { fromCamera: false });
        });
        return;
      }

      const iss = {
        code: String(parsed?.accountNo || parsed?.serial || rawText || '').slice(0, 60),
        reason: secCheck.reason,
        severity: secCheck.severity,
        at: timeLabel,
        byRole: getCurrentActorRole(),
      };
      scanState.issues.unshift(iss);
      setScanFeedback('err', `🚫 ${secCheck.reason}`);
      if (secCheck.severity === 'fraud') {
        logQrSecurityEvent({ type: secCheck.code, code: iss.code, reason: secCheck.reason, branchId: activeBranch });
      }
      syncScanSessionWithCloud({ pushLocal: true });
      renderQrScanDashboard();
      return;
    }

    const legacyNote = secCheck.isLegacy ? ' (Legacy Unsigned QR)' : '';
    const expectedRows = getExpectedRowsForScan();
    const scanStamp = { at: new Date().toISOString(), byRole: getCurrentActorRole(), dev: getDeviceTag() };
    const resolvedLabel = getModelLabelForParsed(parsed, expectedRows);

    if (scanState.actionMode === 'bind_imei') {
      playScanTone('ok');
      setScanFeedback('ok', `🏷️ Ready to bind IMEI & Supplier for ${resolvedLabel} (#${parsed.serial || parsed.accountNo || ''})`);
      openImeiBindPanel(parsed, resolvedLabel);
      return;
    }

    if (scanState.actionMode === 'warranty') {
      playScanTone('ok');
      setScanFeedback('ok', `🛡️ Warranty & Supplier Lookup: ${resolvedLabel}`);
      renderWarrantyResultPanel(parsed, resolvedLabel);
      return;
    }

    if (parsed.kind === 'repo') {
      const match = expectedRows.find((r) => r.key === parsed.repoKey);
      if (scanState.actionMode === 'mark_sold') {
        const res = markUnitRegistrySold(cachedUnitImeiReg, {
          parsed,
          modelLabel: match?.label || parsed.accountNo,
          supplier: 'Repo / Trade-In',
          byRole: getCurrentActorRole(),
        });
        if (res.ok) persistUnitImeiRegistry(res.registry);
        markRepoSoldByKey(parsed.repoKey, match?.label || parsed.accountNo);
        return;
      }
      if (!match) {
        playScanTone('err');
        const reason = `Repo ${parsed.accountNo} is NOT in active In-Inventory list (may already be Sold or Damaged)`;
        scanState.issues.unshift({ code: parsed.accountNo, reason, severity: 'warn', at: timeLabel, byRole: getCurrentActorRole() });
        setScanFeedback('err', `⚠️ ${reason}`);
      } else if (scanState.verifiedRepos[parsed.repoKey]) {
        playScanTone('dup');
        setScanFeedback('dup', `✓ Already Scanned: ${match.label} (${parsed.accountNo})`);
      } else {
        scanState.verifiedRepos[parsed.repoKey] = scanStamp;
        playScanTone('ok');
        setScanFeedback('ok', `✅ Verified On Hand: ${match.label} (${parsed.accountNo})${legacyNote}`);
        maybeAutoSpotCheck();
      }
      syncScanSessionWithCloud({ pushLocal: true });
      renderQrScanDashboard();
      return;
    }

    if (parsed.kind === 'deposited') {
      const match = expectedRows.find((r) => r.key === parsed.depKey);
      if (!match) {
        playScanTone('err');
        const reason = `Deposited unit ${parsed.accountNo} not found in active Deposited list`;
        scanState.issues.unshift({ code: parsed.accountNo, reason, severity: 'warn', at: timeLabel, byRole: getCurrentActorRole() });
        setScanFeedback('err', `⚠️ ${reason}`);
      } else if (scanState.verifiedDeps[parsed.depKey]) {
        playScanTone('dup');
        setScanFeedback('dup', `✓ Already Scanned Deposit: ${match.label} (${parsed.accountNo})`);
      } else {
        scanState.verifiedDeps[parsed.depKey] = scanStamp;
        playScanTone('ok');
        setScanFeedback('ok', `✅ Verified Deposited Unit: ${match.label} (${parsed.accountNo})${legacyNote}`);
        maybeAutoSpotCheck();
      }
      syncScanSessionWithCloud({ pushLocal: true });
      renderQrScanDashboard();
      return;
    }

    if (parsed.kind === 'unit' || parsed.kind === 'shelf') {
      const match = expectedRows.find((r) => r.key === parsed.productId);
      if (parsed.kind === 'unit' && scanState.actionMode === 'mark_sold') {
        const label = match?.label || resolvedLabel || parsed.productId;
        const res = markUnitRegistrySold(cachedUnitImeiReg, {
          parsed,
          modelLabel: label,
          byRole: getCurrentActorRole(),
        });
        if (res.ok) {
          persistUnitImeiRegistry(res.registry);
          const imeiTxt = res.record?.imei1 ? ` · IMEI ${res.record.imei1} (${res.record.supplier || 'AB Main Supplier'})` : '';
          const msg = res.alreadySold
            ? `✓ Already Marked SOLD (${res.record?.soldDate || ''}): ${label} #${parsed.serial}${imeiTxt}`
            : `✅ Marked Brand-New Unit SOLD: ${label} #${parsed.serial}${imeiTxt} — Peel QR sticker before handing to buyer!`;
          playScanTone(res.alreadySold ? 'dup' : 'ok');
          setScanFeedback(res.alreadySold ? 'dup' : 'ok', msg,
            `<button type="button" id="qrSoldAttachImeiBtn" class="secondary" style="padding:4px 10px;font-size:11.5px;min-height:0;border-color:rgba(56,189,248,0.55);color:#bae6fd;">🏷️ Attach IMEI / Order # / Customer</button>`);
          document.getElementById('qrSoldAttachImeiBtn')?.addEventListener('click', () => openImeiBindPanel(parsed, label, { forMarkSold: true }));
          renderQrScanDashboard();
        }
        return;
      }
      if (!match) {
        playScanTone('err');
        const reason = `SKU ${parsed.productId} has 0 expected stock in this scope/branch (Extra or transferred unit!)`;
        scanState.issues.unshift({ code: parsed.raw, reason, severity: 'warn', at: timeLabel, byRole: getCurrentActorRole() });
        setScanFeedback('err', `⚠️ ${reason}`);
      } else if (parsed.kind === 'unit') {
        const regRec = cachedUnitImeiReg.entries?.[buildUnitRegistryKey(parsed)];
        if (regRec?.status === 'SOLD') {
          playScanTone('err');
          const reason = `ALREADY MARKED SOLD (${regRec.soldDate || 'Sold'}): ${match.label} #${parsed.serial}${regRec.imei1 ? ' · IMEI ' + regRec.imei1 : ''}`;
          scanState.issues.unshift({ code: `${match.label} #${parsed.serial}`, reason, severity: 'warn', at: timeLabel, byRole: getCurrentActorRole() });
          setScanFeedback('err', `⚠️ ${reason}`);
          syncScanSessionWithCloud({ pushLocal: true });
          renderQrScanDashboard();
          return;
        }
        if (!scanState.verifiedUnits[parsed.productId]) scanState.verifiedUnits[parsed.productId] = {};
        const branchTag = parsed.branchId || 'A';
        const serialKey = parsed.batchId ? `${branchTag}#${parsed.batchId}#${parsed.serial}` : `${branchTag}#${parsed.serial}`;
        const alreadyScanned = Boolean(
          scanState.verifiedUnits[parsed.productId][serialKey] ||
          (!parsed.batchId && scanState.verifiedUnits[parsed.productId][parsed.serial])
        );
        if (alreadyScanned) {
          playScanTone('dup');
          setScanFeedback('dup', `✓ Already Scanned Box #${parsed.serial}: ${match.label} (${match.scanned}/${match.expected})`);
        } else {
          scanState.verifiedUnits[parsed.productId][serialKey] = scanStamp;
          const nextCnt = match.scanned + 1;
          if (nextCnt > match.expected) {
            playScanTone('err');
            const reason = `Over-count: ${nextCnt} unique boxes scanned vs ${match.expected} in Web AB`;
            scanState.issues.unshift({ code: `${match.label} #${parsed.serial}`, reason, severity: 'warn', at: timeLabel, byRole: getCurrentActorRole() });
            setScanFeedback('err', `⚠️ Over-Count: ${match.label} (${nextCnt}/${match.expected})`);
          } else {
            playScanTone('ok');
            const regBadge = regRec ? ` · ${regRec.supplier || ''}${regRec.imei1 ? ' · IMEI ' + regRec.imei1 : ''}` : '';
            setScanFeedback('ok', `✅ Verified: ${match.label} #${parsed.serial} (${nextCnt} / ${match.expected})${regBadge}${legacyNote}`);
            maybeAutoSpotCheck();
          }
        }
      } else {
        // Anti-double-count camera guard for Accessory Shelf QR
        if (fromCamera && scanState.lastShelfLockCode === parsed.raw) {
          playScanTone('dup');
          setScanFeedback('dup', `🛡️ Anti-Double-Count Lock: Move camera away from Shelf QR or tap "+1 Shelf" below if counting another ${match.label}.`,
            `<button type="button" id="qrManualShelfPlusOneBtn" class="secondary" style="padding:4px 10px;font-size:11.5px;min-height:0;border-color:rgba(52,211,153,0.5);color:#86efac;">+1 Confirm Another ${escHtml(match.label)}</button>`);
          document.getElementById('qrManualShelfPlusOneBtn')?.addEventListener('click', () => {
            scanState.lastShelfLockCode = '';
            handleScannedQrCode(rawText, { fromCamera: false });
          });
          return;
        }
        scanState.lastShelfLockCode = parsed.raw;
        const curShelf = typeof scanState.shelfCounts[parsed.productId] === 'object'
          ? (Number(scanState.shelfCounts[parsed.productId]?.count) || 0)
          : (Number(scanState.shelfCounts[parsed.productId]) || 0);
        const nextShelf = curShelf + 1;
        scanState.shelfCounts[parsed.productId] = { count: nextShelf, updatedAt: new Date().toISOString(), byRole: getCurrentActorRole() };
        const nextCnt = match.scanned + 1;
        playScanTone(nextCnt > match.expected ? 'err' : 'ok');
        setScanFeedback(nextCnt > match.expected ? 'err' : 'ok', `${nextCnt > match.expected ? '⚠️ Over-Count' : '✅ Verified'}: ${match.label} (${nextCnt} / ${match.expected})`);
      }
      syncScanSessionWithCloud({ pushLocal: true });
      renderQrScanDashboard();
    }
  }

  function renderSecurityAlertsList() {
    const wrap = document.getElementById('qrSecurityAlertsList');
    if (!wrap) return;
    const events = cachedRegistry.securityEvents || [];
    if (!events.length) {
      wrap.innerHTML = '<div class="muted small" style="padding:14px;text-align:center;">🛡️ Zero fraud, voided-sticker, or tampered QR alerts recorded.</div>';
      return;
    }
    wrap.innerHTML = events.map((ev) => `
      <div style="padding:8px 10px;border-radius:8px;background:rgba(239,68,68,0.1);border:1px solid rgba(248,113,113,0.4);font-size:11.5px;">
        <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <strong style="color:#fca5a5;">🚨 ${escHtml(ev.type)} • ${escHtml(BRANCH_NAMES[ev.branchId] || ev.branchId)}</strong>
          <span class="small muted">${escHtml(String(ev.at || '').slice(0, 16).replace('T', ' '))} • ${escHtml(ev.byRole)} (${escHtml(ev.dev)})</span>
        </div>
        <div style="color:#f8fafc;margin-top:3px;">${escHtml(ev.reason)}</div>
        ${ev.code ? `<div class="small muted" style="margin-top:2px;">Scanned Value: ${escHtml(ev.code)}</div>` : ''}
      </div>
    `).join('');
  }

  async function loadAuditHistory() {
    try {
      const rem = await qrFetchWorkerState(AUDIT_HISTORY_WORKER_KEY, true);
      if (rem && Array.isArray(rem.audits)) {
        writeStorageJson(AUDIT_HISTORY_STORAGE_KEY, rem);
        return rem.audits;
      }
    } catch {}
    const loc = readStorageJson(AUDIT_HISTORY_STORAGE_KEY, { audits: [] });
    return Array.isArray(loc?.audits) ? loc.audits : [];
  }

  async function renderAuditHistoryList() {
    const wrap = document.getElementById('qrAuditHistoryList');
    if (!wrap) return;
    wrap.innerHTML = '<div class="muted small" style="padding:12px;text-align:center;">Loading D1 Audit History...</div>';
    const audits = await loadAuditHistory();
    if (!audits.length) {
      wrap.innerHTML = '<div class="muted small" style="padding:14px;text-align:center;">No finalized audits yet. Finish a scan count and click "🔒 Finalize &amp; PDF" to lock an audit record.</div>';
      return;
    }
    wrap.innerHTML = audits.map((a) => `
      <div style="padding:8px 10px;border-radius:8px;background:#141b24;border:1px solid ${a.missing > 0 ? 'rgba(245,158,11,0.45)' : 'rgba(52,211,153,0.45)'};font-size:11.5px;">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong style="color:#f3e2a2;">${escHtml(a.date)} • ${escHtml(a.branchName)} (${escHtml(a.scope.toUpperCase())})</strong>
          <span style="font-weight:800;color:${a.missing > 0 ? '#fde68a' : '#86efac'};">${a.verified}/${a.expected} Verified • ${a.missing} Missing</span>
        </div>
        <div class="small muted" style="margin-top:2px;">Signed Off By: ${escHtml(a.countedBy || a.byRole)} • Spot-Checks: ${a.spotCheckCount || 0} • Mismatches: ${a.issueCount || 0} • At ${escHtml(String(a.submittedAt || '').slice(11, 16))}</div>
        ${a.missingSummary?.length ? `<div style="color:#fca5a5;margin-top:4px;font-size:10.5px;">Missing: ${escHtml(a.missingSummary.join(', '))}</div>` : ''}
      </div>
    `).join('');
  }

  function setScannerView(nextView) {
    scanState.view = nextView;
    document.querySelectorAll('.qr-sm-tab').forEach((btn) => {
      const act = btn.dataset.qrm === nextView;
      btn.style.borderColor = act ? 'rgba(214,190,122,0.75)' : '';
      btn.style.color = act ? '#f3e2a2' : '';
    });
    document.getElementById('qrScanMainView')?.classList.toggle('hidden', nextView !== 'scanner');
    document.getElementById('qrScanWarrantyView')?.classList.toggle('hidden', nextView !== 'warranty');
    document.getElementById('qrScanAlertsView')?.classList.toggle('hidden', nextView !== 'alerts');
    document.getElementById('qrScanHistoryView')?.classList.toggle('hidden', nextView !== 'history');
    if (nextView === 'warranty') {
      loadUnitImeiRegistry(false).then(() => renderWarrantyTab());
    } else if (nextView === 'alerts') {
      loadQrRegistry(true).then(() => { updateAlertsBadge(); renderSecurityAlertsList(); });
    } else if (nextView === 'history') {
      renderAuditHistoryList();
    }
  }

  function renderWarrantyTab() {
    const kpiRow = document.getElementById('qrWarrantyKpiRow');
    const listWrap = document.getElementById('qrWarrantyListWrap');
    if (!listWrap) return;
    const allEntries = Object.values(cachedUnitImeiReg.entries || {});
    const totalCount = allEntries.length;
    const onHandCount = allEntries.filter((r) => (r.status || 'ON_HAND') !== 'SOLD').length;
    const soldCount = allEntries.filter((r) => r.status === 'SOLD').length;
    if (kpiRow) {
      kpiRow.innerHTML = `
        <div class="kpi"><div class="label">TOTAL BOUND</div><div class="val">${totalCount}</div></div>
        <div class="kpi"><div class="label">ON HAND</div><div class="val" style="color:#86efac;">${onHandCount}</div></div>
        <div class="kpi"><div class="label">SOLD</div><div class="val" style="color:#fca5a5;">${soldCount}</div></div>`;
    }
    const q = document.getElementById('qrWarrantySearchInput')?.value || '';
    const sup = document.getElementById('qrWarrantySupplierFilter')?.value || 'ALL';
    const st = document.getElementById('qrWarrantyStatusFilter')?.value || 'ALL';
    const rows = lookupUnitRegistry(cachedUnitImeiReg, q, { supplier: sup, status: st });
    if (!rows.length) {
      listWrap.innerHTML = `<div class="small muted" style="padding:14px;text-align:center;">No matching IMEI / Warranty records yet. Switch Scan Action to <strong>🏷️ Bind IMEI + Supplier</strong> to register units.</div>`;
      return;
    }
    listWrap.innerHTML = rows.slice(0, 150).map((r) => {
      const isSold = r.status === 'SOLD';
      const stBadge = isSold
        ? `<span style="font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;border:1px solid #fca5a5;color:#fca5a5;">SOLD ${escHtml(r.soldDate || '')}</span>`
        : `<span style="font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;border:1px solid #86efac;color:#86efac;">ON HAND</span>`;
      return `
        <div style="padding:8px 10px;border-radius:8px;border:1px solid #243040;background:#111822;display:grid;gap:4px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:12px;color:#f8fafc;">${escHtml(r.modelLabel || r.productId || r.unitKey)} <span class="muted" style="font-weight:500;">(${escHtml(BRANCH_NAMES[r.branchId] || r.branchId || '—')} · #${escHtml(r.serial || '—')})</span></strong>
            ${stBadge}
          </div>
          <div class="small muted" style="display:flex;gap:10px;flex-wrap:wrap;">
            <span>Supplier: <strong style="color:#e2e8f0;">${escHtml(r.supplier || '—')}</strong></span>
            <span>IMEI 1: <strong style="color:#7dd3fc;">${escHtml(r.imei1 || '—')}</strong></span>
            ${r.imei2 ? `<span>IMEI 2: <strong style="color:#7dd3fc;">${escHtml(r.imei2)}</strong></span>` : ''}
            ${r.receivedDate ? `<span>Rcvd: ${escHtml(r.receivedDate)}</span>` : ''}
            ${r.soldOrderNo ? `<span>Order: ${escHtml(r.soldOrderNo)}</span>` : ''}
            ${r.soldCustomer ? `<span>Buyer: ${escHtml(r.soldCustomer)}</span>` : ''}
          </div>
          <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:2px;">
            <button type="button" class="secondary qr-war-edit-row" data-uk="${escHtml(r.unitKey)}" style="padding:3px 8px;font-size:11px;min-height:0;">🏷️ Edit</button>
            ${!isSold ? `<button type="button" class="qr-war-sold-row" data-uk="${escHtml(r.unitKey)}" style="padding:3px 9px;font-size:11px;font-weight:800;min-height:0;">✅ Mark Sold</button>` : ''}
          </div>
        </div>`;
    }).join('');
    listWrap.querySelectorAll('.qr-war-edit-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = cachedUnitImeiReg.entries?.[btn.dataset.uk];
        if (!rec) return;
        setScannerView('scanner');
        openImeiBindPanel({ kind: rec.kind || 'unit', branchId: rec.branchId, productId: rec.productId, batchId: rec.batchId, serial: rec.serial, repoKey: rec.kind === 'repo' ? rec.unitKey.replace(/^repo::/, '') : '' }, rec.modelLabel || rec.productId);
      });
    });
    listWrap.querySelectorAll('.qr-war-sold-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = cachedUnitImeiReg.entries?.[btn.dataset.uk];
        if (!rec) return;
        const res = markUnitRegistrySold(cachedUnitImeiReg, { unitKey: rec.unitKey, modelLabel: rec.modelLabel, byRole: getCurrentActorRole() });
        if (res.ok) {
          persistUnitImeiRegistry(res.registry);
          if (rec.kind === 'repo') markRepoSoldByKey(rec.unitKey.replace(/^repo::/, ''), rec.modelLabel);
          renderWarrantyTab();
        }
      });
    });
  }

  function renderQrScanDashboard() {
    const kpiEl = document.getElementById('qrScanKpiRow');
    const listEl = document.getElementById('qrScanListWrap');
    const subEl = document.getElementById('qrScanBranchSub');
    if (!kpiEl || !listEl) return;

    const activeBranch = getActiveBranchIdForQr();
    const bName = activeBranch ? (BRANCH_NAMES[activeBranch] || activeBranch) : 'All Branches';
    const spotCnt = Object.keys(scanState.spotChecks || {}).length;
    if (subEl) subEl.textContent = `${bName} • ${scanState.actionMode === 'mark_sold' ? 'Quick Mark Repo Sold Mode' : `Live Multi-Phone Count • Spot-Checks: ${spotCnt}`}`;
    updateAlertsBadge();
    renderSpotCheckBanner();

    const rows = getExpectedRowsForScan();
    const totExpected = rows.reduce((s, r) => s + r.expected, 0);
    const totVerified = rows.reduce((s, r) => s + Math.min(r.expected, r.scanned), 0);
    const totMissing = Math.max(0, totExpected - totVerified);
    const issueCnt = scanState.issues.length;

    kpiEl.innerHTML = `
      <div style="background:#141b24;border:1px solid rgba(52,211,153,0.45);border-radius:9px;padding:8px;text-align:center;">
        <div style="font-size:10px;font-weight:700;color:#94a3b8;">VERIFIED ON HAND</div>
        <div style="font-size:17px;font-weight:900;color:#6ee7b7;">${totVerified} / ${totExpected}</div>
      </div>
      <div style="background:#141b24;border:1px solid ${totMissing > 0 ? 'rgba(248,113,113,0.45)' : '#253040'};border-radius:9px;padding:8px;text-align:center;">
        <div style="font-size:10px;font-weight:700;color:#94a3b8;">NOT SCANNED YET</div>
        <div style="font-size:17px;font-weight:900;color:${totMissing > 0 ? '#fca5a5' : '#6ee7b7'};">${totMissing}</div>
      </div>
      <div style="background:#141b24;border:1px solid ${issueCnt > 0 ? 'rgba(245,158,11,0.5)' : '#253040'};border-radius:9px;padding:8px;text-align:center;">
        <div style="font-size:10px;font-weight:700;color:#94a3b8;">MISMATCHES</div>
        <div style="font-size:17px;font-weight:900;color:${issueCnt > 0 ? '#fde68a' : '#94a3b8'};">${issueCnt}</div>
      </div>
    `;

    document.querySelectorAll('.qr-scan-ftab').forEach((btn) => {
      const act = btn.dataset.qrf === scanState.filter;
      btn.style.borderColor = act ? 'rgba(214,190,122,0.75)' : '';
      btn.style.color = act ? '#f3e2a2' : '';
    });

    if (scanState.filter === 'issues') {
      listEl.innerHTML = scanState.issues.length
        ? scanState.issues.map((is) => `
            <div style="padding:7px 9px;border-radius:8px;background:${is.severity === 'fraud' ? 'rgba(239,68,68,0.14)' : 'rgba(245,158,11,0.1)'};border:1px solid ${is.severity === 'fraud' ? 'rgba(248,113,113,0.5)' : 'rgba(245,158,11,0.35)'};font-size:11.5px;">
              <div style="font-weight:800;color:${is.severity === 'fraud' ? '#fca5a5' : '#fde68a'};">${is.severity === 'fraud' ? '🚫' : '⚠️'} ${escHtml(is.code)} <span style="font-weight:500;color:#94a3b8;">(${escHtml(is.at)})</span></div>
              <div style="color:#e2e8f0;margin-top:2px;">${escHtml(is.reason)}</div>
            </div>
          `).join('')
        : '<div class="muted small" style="padding:14px;text-align:center;">No scan mismatches, void attempts, or extra units detected.</div>';
      return;
    }

    const filtered = rows.filter((r) => {
      if (scanState.filter === 'missing') return r.scanned < r.expected;
      if (scanState.filter === 'verified') return r.scanned >= r.expected;
      return true;
    });

    listEl.innerHTML = filtered.length
      ? filtered.map((r) => {
          const ok = r.scanned >= r.expected;
          const over = r.scanned > r.expected;
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 9px;border-radius:8px;background:#141b24;border:1px solid ${over ? 'rgba(245,158,11,0.5)' : ok ? 'rgba(52,211,153,0.4)' : '#233041'};">
              <div style="min-width:0;">
                <div style="font-size:12px;font-weight:700;color:#f8fafc;">${escHtml(r.label)}</div>
                <div style="font-size:10.5px;color:#94a3b8;">${escHtml(r.sub)}</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <span style="font-size:11.5px;font-weight:800;color:${over ? '#fde68a' : ok ? '#6ee7b7' : '#fca5a5'};">${r.scanned} / ${r.expected}</span>
                ${r.kind === 'repo' && !ok ? `<button type="button" class="secondary qr-quick-sold-btn" data-rkey="${escHtml(r.key)}" data-rlabel="${escHtml(r.label)}" style="padding:3px 7px;font-size:10.5px;min-height:0;border-color:rgba(52,211,153,0.5);color:#86efac;">✅ Sold</button>` : ''}
              </div>
            </div>
          `;
        }).join('')
      : `<div class="muted small" style="padding:14px;text-align:center;">${scanState.filter === 'missing' ? '🎉 All units in this scope have been verified on hand!' : 'No items in this view.'}</div>`;

    listEl.querySelectorAll('.qr-quick-sold-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        markRepoSoldByKey(btn.dataset.rkey, btn.dataset.rlabel);
      });
    });
  }

  function loadJsQrFallback() {
    if (typeof window.jsQR === 'function') return Promise.resolve(window.jsQR);
    const localSrc = typeof window !== 'undefined' && /\/(admin|staff)(\/|$)/.test(window.location.pathname)
      ? '../vendor/jsQR.min.js'
      : '/vendor/jsQR.min.js';
    const trySrc = (src) => new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => (typeof window.jsQR === 'function' ? resolve(window.jsQR) : reject(new Error('jsQR missing')));
      s.onerror = () => reject(new Error('Failed ' + src));
      document.head.appendChild(s);
    });
    return trySrc(localSrc).catch(() => trySrc('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js'));
  }

  function stopQrCamera() {
    scanState.cameraActive = false;
    scanState.lastShelfLockCode = '';
    if (scanState.rafId) { cancelAnimationFrame(scanState.rafId); scanState.rafId = null; }
    if (scanState.stream) {
      scanState.stream.getTracks().forEach((t) => t.stop());
      scanState.stream = null;
    }
    const wrap = document.getElementById('qrCameraWrap');
    const btn = document.getElementById('qrToggleCameraBtn');
    if (wrap) wrap.classList.add('hidden');
    if (btn) btn.textContent = '📷 Start Camera';
  }

  function stopBackgroundSyncTimer() {
    if (scanState.syncTimer) {
      clearInterval(scanState.syncTimer);
      scanState.syncTimer = null;
    }
  }

  async function startQrCamera() {
    const wrap = document.getElementById('qrCameraWrap');
    const video = document.getElementById('qrCameraVideo');
    const canvas = document.getElementById('qrCameraCanvas');
    const btn = document.getElementById('qrToggleCameraBtn');
    if (!video || !navigator.mediaDevices?.getUserMedia) {
      setScanFeedback('err', 'Camera not available on this device/browser — use USB/Bluetooth scanner input below.');
      return;
    }
    try {
      if (btn) btn.textContent = 'Starting camera...';
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      scanState.stream = stream;
      scanState.cameraActive = true;
      video.srcObject = stream;
      await video.play();
      if (wrap) wrap.classList.remove('hidden');
      if (btn) btn.textContent = '⏹ Stop Camera';

      const useNative = typeof window.BarcodeDetector === 'function';
      const formats = scanState.cameraTargetInputId
        ? ['code_128', 'ean_13', 'itf', 'code_39', 'qr_code']
        : ['qr_code'];
      const detector = useNative ? new window.BarcodeDetector({ formats }) : null;
      const jsQrFn = useNative ? null : await loadJsQrFallback().catch(() => null);
      const ctx2d = canvas ? canvas.getContext('2d', { willReadFrequently: true }) : null;

      const tick = async () => {
        if (!scanState.cameraActive) return;
        if (video.readyState >= 2) {
          let detected = '';
          if (detector) {
            const codes = await detector.detect(video).catch(() => []);
            if (codes?.length) detected = codes[0].rawValue || '';
          } else if (jsQrFn && ctx2d && canvas && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx2d.getImageData(0, 0, canvas.width, canvas.height);
            const res = jsQrFn(imgData.data, imgData.width, imgData.height);
            if (res?.data) detected = res.data;
          }
          if (!detected) {
            scanState.lastShelfLockCode = '';
          } else {
            const now = Date.now();
            if (scanState.cameraTargetInputId) {
              const targetInp = document.getElementById(scanState.cameraTargetInputId);
              if (targetInp) targetInp.value = detected.trim();
              scanState.cameraTargetInputId = '';
              playScanTone('ok');
              setScanFeedback('ok', `📷 Scanned IMEI Barcode: ${detected.trim()}`);
              stopQrCamera();
              return;
            }
            if (detected !== scanState.lastCode || now - scanState.lastCodeAt > 2000) {
              scanState.lastCode = detected;
              scanState.lastCodeAt = now;
              handleScannedQrCode(detected, { fromCamera: true });
            }
          }
        }
        scanState.rafId = requestAnimationFrame(tick);
      };
      scanState.rafId = requestAnimationFrame(tick);
    } catch (err) {
      stopQrCamera();
      setScanFeedback('err', `Camera permission denied or unavailable (${err?.message || 'error'}). Use USB/Bluetooth scanner input below.`);
    }
  }

  function exportQrScanAuditPdf(countedByName = '') {
    const jspdfNs = window.jspdf || window.jspdf?.default;
    if (!jspdfNs?.jsPDF) { alert('PDF library still loading.'); return; }
    const activeBranch = getActiveBranchIdForQr();
    const bName = activeBranch ? (BRANCH_NAMES[activeBranch] || activeBranch) : 'All Branches';
    const todayIso = typeof todayStr !== 'undefined' ? todayStr : new Date().toISOString().slice(0, 10);
    const rows = getExpectedRowsForScan();
    const totExp = rows.reduce((s, r) => s + r.expected, 0);
    const totVer = rows.reduce((s, r) => s + Math.min(r.expected, r.scanned), 0);
    const missingRows = rows.filter((r) => r.scanned < r.expected);
    const spots = Object.values(scanState.spotChecks || {});

    const doc = new jspdfNs.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(asciiClean(`AB-GADGETZ - QR PHYSICAL INVENTORY AUDIT (${bName.toUpperCase()})`), 14, 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(asciiClean(`Date: ${todayIso}  |  Scope: ${scanState.scope.toUpperCase()}  |  Verified: ${totVer}/${totExp}  |  Missing: ${Math.max(0, totExp - totVer)}  |  Spot-Checks: ${spots.length}  |  Mismatches: ${scanState.issues.length}`), 14, 23);

    const tableBody = (missingRows.length ? missingRows : rows).map((r) => [
      asciiClean(r.label),
      asciiClean(r.tag),
      String(r.expected),
      String(r.scanned),
      r.scanned < r.expected ? `MISSING ${r.expected - r.scanned}` : 'VERIFIED',
    ]);
    if (typeof doc.autoTable === 'function') {
      doc.autoTable({
        startY: 28,
        head: [['Unit / Model', 'Order # / SKU', 'Expected', 'Scanned', 'Status']],
        body: tableBody,
        styles: { fontSize: 8.5, cellPadding: 2 },
        headStyles: { fillColor: [21, 27, 35], textColor: [243, 226, 162] },
      });
    }
    let nextY = (doc.lastAutoTable?.finalY || 110) + 8;
    if (spots.length && typeof doc.autoTable === 'function' && nextY < 240) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('Random Physical Box Spot-Checks (Anti-Empty-Box Verification):', 14, nextY);
      doc.autoTable({
        startY: nextY + 3,
        head: [['Checked Unit', 'IMEI Last 4 / Seal Note', 'Result', 'Role']],
        body: spots.map((sp) => [
          asciiClean(sp.label),
          asciiClean(sp.imei4 || 'Seal OK'),
          sp.status === 'flagged' ? 'FLAGGED EMPTY/DAMAGED' : 'VERIFIED ON HAND',
          asciiClean(sp.byRole || ''),
        ]),
        styles: { fontSize: 8, cellPadding: 1.8 },
        headStyles: { fillColor: [30, 41, 59], textColor: [248, 250, 252] },
      });
      nextY = (doc.lastAutoTable?.finalY || nextY) + 10;
    }
    const endY = Math.min(268, nextY + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(asciiClean(`Counted By: ${countedByName || '______________________'}    Audited By: ______________________    Owner: ______________________`), 14, endY);
    doc.save(`AB_Gadgetz_QR_Audit_${bName}_${scanState.scope}_${todayIso}.pdf`);
  }

  async function finalizeAndSubmitAudit() {
    if (scanState.pendingSpotCheck) {
      setScanFeedback('err', 'Complete or report the pending Random Physical Box Spot-Check banner above before finalizing!');
      return;
    }
    const countedBy = window.prompt('Enter name of Staff / Auditor submitting this final physical audit:', getCurrentActorRole());
    if (countedBy == null) return;
    const rows = getExpectedRowsForScan();
    const totExp = rows.reduce((s, r) => s + r.expected, 0);
    const totVer = rows.reduce((s, r) => s + Math.min(r.expected, r.scanned), 0);
    const missingRows = rows.filter((r) => r.scanned < r.expected);
    const activeBranch = getActiveBranchIdForQr();
    const bName = activeBranch ? (BRANCH_NAMES[activeBranch] || activeBranch) : 'All Branches';
    const todayIso = typeof todayStr !== 'undefined' ? todayStr : new Date().toISOString().slice(0, 10);

    const record = {
      auditId: `AUD-${Date.now()}`,
      date: todayIso,
      submittedAt: new Date().toISOString(),
      branchId: activeBranch || 'ALL',
      branchName: bName,
      scope: scanState.scope,
      expected: totExp,
      verified: totVer,
      missing: Math.max(0, totExp - totVer),
      missingSummary: missingRows.slice(0, 12).map((r) => `${r.label} (${r.expected - r.scanned})`),
      spotCheckCount: Object.keys(scanState.spotChecks || {}).length,
      issueCount: scanState.issues.length,
      byRole: getCurrentActorRole(),
      countedBy: String(countedBy || getCurrentActorRole()).trim(),
    };

    try {
      const remote = await qrFetchWorkerState(AUDIT_HISTORY_WORKER_KEY, true).catch(() => null);
      const curList = Array.isArray(remote?.audits) ? remote.audits : [];
      const nextPayload = { updatedAt: new Date().toISOString(), audits: [record, ...curList].slice(0, 80) };
      writeStorageJson(AUDIT_HISTORY_STORAGE_KEY, nextPayload);
      await qrPutWorkerState(AUDIT_HISTORY_WORKER_KEY, nextPayload);
      setScanFeedback('ok', `🔒 Final Audit archived in Cloudflare D1 (${totVer}/${totExp} verified) & PDF exported!`);
    } catch {
      const cur = readStorageJson(AUDIT_HISTORY_STORAGE_KEY, { audits: [] });
      writeStorageJson(AUDIT_HISTORY_STORAGE_KEY, { updatedAt: new Date().toISOString(), audits: [record, ...(cur?.audits || [])].slice(0, 80) });
      setScanFeedback('dup', 'Saved audit locally (Cloudflare D1 offline) & exported PDF.');
    }
    exportQrScanAuditPdf(record.countedBy);
  }

  async function openQrScanModal(initialScope = 'repo') {
    const modal = document.getElementById('qrScanModal');
    const scopeSel = document.getElementById('qrScanScopeSelect');
    const actSel = document.getElementById('qrScanActionMode');
    const fb = document.getElementById('qrScanFeedbackBanner');
    const fbAct = document.getElementById('qrScanFeedbackAction');
    if (!modal) return;
    scanState.scope = initialScope;
    scanState.actionMode = 'count';
    scanState.filter = 'missing';
    if (scopeSel) scopeSel.value = initialScope;
    if (actSel) actSel.value = 'count';
    if (fb) fb.classList.add('hidden');
    if (fbAct) fbAct.classList.add('hidden');
    setScannerView('scanner');
    modal.classList.remove('hidden');

    await Promise.all([
      ensureQrScopeDataLoaded(initialScope),
      loadQrRegistry(true),
      loadUnitImeiRegistry(false),
    ]);
    restoreScanSession();
    renderQrScanDashboard();
    await syncScanSessionWithCloud({ pushLocal: false });

    stopBackgroundSyncTimer();
    scanState.syncTimer = setInterval(() => {
      if (!modal.classList.contains('hidden')) {
        loadQrRegistry(true).then(() => updateAlertsBadge()).catch(() => {});
        syncScanSessionWithCloud({ pushLocal: false }).catch(() => {});
      }
    }, 8000);
    document.getElementById('qrScanManualInput')?.focus();
  }

  function wireQrInventoryUi() {
    document.getElementById('openQrStickersBtn')?.addEventListener('click', () => openQrStickerModal('brandnew'));
    document.getElementById('openQrScanCountBtn')?.addEventListener('click', () => openQrScanModal('brandnew'));
    document.getElementById('repoQrStickersBtn')?.addEventListener('click', () => openQrStickerModal('repo'));
    document.getElementById('repoQrScanBtn')?.addEventListener('click', () => openQrScanModal('repo'));

    document.getElementById('closeQrStickerModalBtn')?.addEventListener('click', () => {
      document.getElementById('qrStickerModal')?.classList.add('hidden');
    });
    document.getElementById('qrStickerModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'qrStickerModal') e.currentTarget.classList.add('hidden');
    });

    document.querySelectorAll('.qr-sv-tab').forEach((btn) => {
      btn.addEventListener('click', () => setStickerView(btn.dataset.qsv || 'print'));
    });

    document.getElementById('qrUnlockPrintPinBtn')?.addEventListener('click', async () => {
      const ok = await requireOwnerPinUnlock('unlock QR sticker printing & voiding');
      if (ok) updateStickerPinLockBanner();
    });

    document.getElementById('qrSwitchToScannerBtn')?.addEventListener('click', () => {
      const curScope = document.getElementById('qrStickerScopeSelect')?.value || 'brandnew';
      document.getElementById('qrStickerModal')?.classList.add('hidden');
      openQrScanModal(curScope);
    });

    document.getElementById('qrStickerScopeSelect')?.addEventListener('change', async (e) => {
      const nextScope = e.currentTarget.value;
      stickerFocusId = '';
      stickerFocusBrand = '';
      customPrintQtys.clear();
      await ensureQrScopeDataLoaded(nextScope);
      renderQrStickerModalList({ selectAllByDefault: true });
    });
    document.getElementById('qrStickerModeSelect')?.addEventListener('change', () => {
      customPrintQtys.clear();
      renderQrStickerModalList({ selectAllByDefault: false });
    });
    document.getElementById('qrStickerSearchInput')?.addEventListener('input', () => renderQrStickerModalList({ selectAllByDefault: false }));
    document.getElementById('qrStickerSelectAllChk')?.addEventListener('change', (e) => {
      const checked = e.currentTarget.checked;
      for (const it of visibleStickerCandidates) {
        if (checked) selectedStickerIds.add(it.id);
        else selectedStickerIds.delete(it.id);
      }
      renderQrStickerModalList({ selectAllByDefault: false });
    });

    document.getElementById('qrQtyRemainingBtn')?.addEventListener('click', () => {
      for (const it of visibleStickerCandidates) {
        if (it.maxStock != null) {
          const rem = Math.max(0, it.maxStock - (it.activePrinted || 0));
          customPrintQtys.set(it.id, rem);
          if (rem > 0) selectedStickerIds.add(it.id);
          else selectedStickerIds.delete(it.id);
        }
      }
      renderQrStickerModalList({ selectAllByDefault: false });
    });

    document.getElementById('qrQtyFullBtn')?.addEventListener('click', () => {
      for (const it of visibleStickerCandidates) {
        if (it.maxStock != null) {
          customPrintQtys.set(it.id, it.maxStock);
          selectedStickerIds.add(it.id);
        }
      }
      renderQrStickerModalList({ selectAllByDefault: false });
    });

    document.getElementById('qrRefreshRegistryBtn')?.addEventListener('click', async () => {
      await loadQrRegistry(true);
      renderBatchHistoryList();
      renderQrStickerModalList({ selectAllByDefault: false });
    });

    document.getElementById('qrSaveRulesBtn')?.addEventListener('click', async () => {
      const msgEl = document.getElementById('qrRulesStatusMsg');
      if (!(await requireOwnerPinUnlock('change QR security rules'))) return;
      const allowStaffPrint = !document.getElementById('qrRuleLockPrintChk')?.checked;
      const lockBrandNewToBranch = Boolean(document.getElementById('qrRuleBranchLockChk')?.checked);
      const requireSpotCheck = Boolean(document.getElementById('qrRuleSpotCheckChk')?.checked);
      const strictSignedOnly = Boolean(document.getElementById('qrRuleStrictSignedChk')?.checked);
      const res = await mutateQrRegistryAtomic((reg) => {
        reg.settings = { allowStaffPrint, lockBrandNewToBranch, requireSpotCheck, strictSignedOnly };
        return { registry: reg };
      });
      updateStickerPinLockBanner();
      if (msgEl) msgEl.textContent = res.syncedToCloud ? '✅ Security rules saved & synced to Cloudflare D1!' : 'Saved locally (D1 sync offline).';
    });

    document.getElementById('qrGeneratePdfBtn')?.addEventListener('click', async () => {
      const msgEl = document.getElementById('qrStickerStatusMsg');
      const btn = document.getElementById('qrGeneratePdfBtn');
      try {
        if (!(await requireOwnerPinUnlock('register and download QR stickers'))) {
          updateStickerPinLockBanner();
          return;
        }
        updateStickerPinLockBanner();
        const format = document.getElementById('qrStickerFormatSelect')?.value || 'a4';
        const scope = document.getElementById('qrStickerScopeSelect')?.value || 'repo';
        const mode = document.getElementById('qrStickerModeSelect')?.value || 'unique';
        const supersedeOld = Boolean(document.getElementById('qrSupersedeOldChk')?.checked);
        const chosen = visibleStickerCandidates.filter((it) => selectedStickerIds.has(it.id) && (Number(it.printQty ?? it.qty) || 0) > 0);
        if (!chosen.length) throw new Error('Select at least 1 item with Qty ≥ 1.');

        if (btn) btn.disabled = true;
        if (msgEl) msgEl.textContent = 'Reserving unique serials in Cloudflare D1...';
        const res = await mutateQrRegistryAtomic((reg) =>
          allocateStickerBatch(reg, chosen, {
            scope,
            format,
            mode,
            supersedeOld,
            actorRole: getCurrentActorRole(),
          })
        );
        generateQrStickersPdf(res.stickers, format, scope, res.batch.batchId);
        renderQrStickerModalList({ selectAllByDefault: false });
        if (msgEl) {
          msgEl.textContent = `✓ Batch B${res.batch.batchId} registered (${res.stickers.length} unique signed QRs)! ${res.syncedToCloud ? '☁️ Synced D1' : '(Local)'}`;
        }
      } catch (err) {
        if (msgEl) msgEl.textContent = err?.message || 'Could not generate QR sticker PDF.';
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    const closeScanner = () => {
      stopQrCamera();
      stopBackgroundSyncTimer();
      document.getElementById('qrScanModal')?.classList.add('hidden');
    };
    document.getElementById('closeQrScanModalBtn')?.addEventListener('click', closeScanner);
    document.getElementById('qrScanModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'qrScanModal') closeScanner();
    });

    document.querySelectorAll('.qr-sm-tab').forEach((btn) => {
      btn.addEventListener('click', () => setScannerView(btn.dataset.qrm || 'scanner'));
    });

    document.getElementById('qrScanScopeSelect')?.addEventListener('change', async (e) => {
      scanState.scope = e.currentTarget.value;
      await ensureQrScopeDataLoaded(scanState.scope);
      restoreScanSession();
      renderQrScanDashboard();
      await syncScanSessionWithCloud({ pushLocal: false });
    });
    document.getElementById('qrScanActionMode')?.addEventListener('change', (e) => {
      scanState.actionMode = e.currentTarget.value;
      document.getElementById('qrImeiBindPanel')?.classList.add('hidden');
      document.getElementById('qrWarrantyResultPanel')?.classList.add('hidden');
      renderQrScanDashboard();
    });
    document.getElementById('qrImeiBindCloseBtn')?.addEventListener('click', () => {
      document.getElementById('qrImeiBindPanel')?.classList.add('hidden');
      scanState.activeBindContext = null;
    });
    document.getElementById('qrScanImei1CamBtn')?.addEventListener('click', () => {
      scanState.cameraTargetInputId = 'qrBindImei1Input';
      if (scanState.cameraActive) stopQrCamera();
      startQrCamera();
    });
    document.getElementById('qrScanImei2CamBtn')?.addEventListener('click', () => {
      scanState.cameraTargetInputId = 'qrBindImei2Input';
      if (scanState.cameraActive) stopQrCamera();
      startQrCamera();
    });
    document.getElementById('qrImeiBindSaveBtn')?.addEventListener('click', () => {
      const ctx = scanState.activeBindContext;
      if (!ctx || !ctx.unitKey) return;
      const imei1 = document.getElementById('qrBindImei1Input')?.value.trim() || '';
      const imei2 = document.getElementById('qrBindImei2Input')?.value.trim() || '';
      const supplier = document.getElementById('qrBindSupplierSelect')?.value || 'AB Main Supplier';
      const receivedDate = document.getElementById('qrBindReceivedDateInput')?.value || '';
      const soldOrderNo = document.getElementById('qrBindOrderNoInput')?.value.trim() || '';
      const soldCustomer = document.getElementById('qrBindCustomerInput')?.value.trim() || '';
      if (!imei1) {
        setScanFeedback('err', '⚠️ Please scan or type IMEI 1 before saving.');
        return;
      }
      const nextReg = upsertUnitImeiRecord(cachedUnitImeiReg, {
        unitKey: ctx.unitKey,
        kind: ctx.parsed?.kind || 'unit',
        branchId: ctx.parsed?.branchId || getActiveBranchIdForQr() || '',
        productId: ctx.parsed?.productId || ctx.parsed?.accountNo || '',
        modelLabel: ctx.modelLabel,
        batchId: ctx.parsed?.batchId || '',
        serial: ctx.parsed?.serial != null ? String(ctx.parsed.serial) : (ctx.parsed?.accountNo || ''),
        imei1,
        imei2,
        supplier,
        receivedDate,
        status: ctx.forMarkSold ? 'SOLD' : undefined,
        soldOrderNo,
        soldCustomer,
        updatedBy: getCurrentActorRole(),
      });
      persistUnitImeiRegistry(nextReg);
      document.getElementById('qrImeiBindPanel')?.classList.add('hidden');
      scanState.activeBindContext = null;
      playScanTone('ok');
      setScanFeedback('ok', `💾 Saved IMEI ${imei1} (${supplier}) for ${ctx.modelLabel}`);
      renderQrScanDashboard();
    });
    document.getElementById('qrRefreshWarrantyBtn')?.addEventListener('click', () => loadUnitImeiRegistry(true).then(() => renderWarrantyTab()));
    document.getElementById('qrWarrantySearchInput')?.addEventListener('input', () => renderWarrantyTab());
    document.getElementById('qrWarrantySupplierFilter')?.addEventListener('change', () => renderWarrantyTab());
    document.getElementById('qrWarrantyStatusFilter')?.addEventListener('change', () => renderWarrantyTab());
    document.getElementById('qrToggleCameraBtn')?.addEventListener('click', () => {
      scanState.cameraTargetInputId = '';
      if (scanState.cameraActive) stopQrCamera();
      else startQrCamera();
    });

    const submitManual = () => {
      const inp = document.getElementById('qrScanManualInput');
      if (!inp) return;
      const val = inp.value.trim();
      inp.value = '';
      if (val) handleScannedQrCode(val, { fromCamera: false });
      inp.focus();
    };
    document.getElementById('qrScanManualSubmitBtn')?.addEventListener('click', submitManual);
    document.getElementById('qrScanManualInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submitManual(); }
    });

    document.querySelectorAll('.qr-scan-ftab').forEach((btn) => {
      btn.addEventListener('click', () => {
        scanState.filter = btn.dataset.qrf || 'missing';
        renderQrScanDashboard();
      });
    });

    document.getElementById('qrSpotCheckNowBtn')?.addEventListener('click', () => triggerRandomSpotCheck({ manual: true }));

    document.getElementById('qrSpotCheckPassBtn')?.addEventListener('click', () => {
      if (!scanState.pendingSpotCheck) return;
      const imei4 = document.getElementById('qrSpotCheckImeiInput')?.value.trim() || 'Seal Verified';
      scanState.spotChecks[scanState.pendingSpotCheck.targetKey] = {
        label: scanState.pendingSpotCheck.label,
        imei4,
        status: 'verified',
        at: new Date().toISOString(),
        byRole: getCurrentActorRole(),
      };
      const doneLbl = scanState.pendingSpotCheck.label;
      scanState.pendingSpotCheck = null;
      playScanTone('ok');
      setScanFeedback('ok', `✅ Spot-Check Verified: ${doneLbl} (${imei4})`);
      syncScanSessionWithCloud({ pushLocal: true });
      renderQrScanDashboard();
    });

    document.getElementById('qrSpotCheckFailBtn')?.addEventListener('click', () => {
      if (!scanState.pendingSpotCheck) return;
      const note = document.getElementById('qrSpotCheckImeiInput')?.value.trim() || 'Box empty or seal broken';
      const target = scanState.pendingSpotCheck;
      scanState.spotChecks[target.targetKey] = {
        label: target.label,
        imei4: note,
        status: 'flagged',
        at: new Date().toISOString(),
        byRole: getCurrentActorRole(),
      };
      scanState.pendingSpotCheck = null;
      const reason = `EMPTY / DAMAGED BOX SPOT-CHECK: ${target.label} (${note})`;
      scanState.issues.unshift({
        code: target.targetKey,
        reason,
        severity: 'fraud',
        at: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
        byRole: getCurrentActorRole(),
      });
      playScanTone('fraud');
      setScanFeedback('err', `🚨 ${reason}`);
      logQrSecurityEvent({ type: 'EMPTY_BOX_SPOTCHECK', code: target.targetKey, reason, branchId: getActiveBranchIdForQr() });
      syncScanSessionWithCloud({ pushLocal: true });
      renderQrScanDashboard();
    });

    document.getElementById('qrExportAuditPdfBtn')?.addEventListener('click', () => exportQrScanAuditPdf(''));
    document.getElementById('qrFinalizeAuditBtn')?.addEventListener('click', finalizeAndSubmitAudit);
    document.getElementById('qrRefreshHistoryBtn')?.addEventListener('click', renderAuditHistoryList);
    document.getElementById('qrClearAlertsBtn')?.addEventListener('click', async () => {
      if (!(await requireOwnerPinUnlock('clear QR security alerts'))) return;
      await mutateQrRegistryAtomic((reg) => {
        reg.securityEvents = [];
        return { registry: reg };
      });
      updateAlertsBadge();
      renderSecurityAlertsList();
    });

    document.getElementById('qrResetScanBtn')?.addEventListener('click', async () => {
      const rows = getExpectedRowsForScan();
      const totVer = rows.reduce((s, r) => s + Math.min(r.expected, r.scanned), 0);
      const totExp = rows.reduce((s, r) => s + r.expected, 0);
      if (totVer > 0 && totVer < totExp && getCurrentActorRole() !== 'ADMIN') {
        if (!window.confirm(`Audit is incomplete (${totVer}/${totExp} verified). Resetting now logs a Mid-Audit Reset alert for the Owner. Continue?`)) return;
        logQrSecurityEvent({
          type: 'MID_RESET',
          code: scanState.scope,
          reason: `Staff reset incomplete scan session (${totVer}/${totExp} verified, ${scanState.issues.length} mismatches)`,
          branchId: getActiveBranchIdForQr(),
        });
      } else if (!window.confirm('Reset scanned counts for this scope across synced phones?')) {
        return;
      }
      const nowIso = new Date().toISOString();
      scanState.sessionId = `S${Date.now()}`;
      scanState.startedAt = nowIso;
      scanState.resetAt = nowIso;
      scanState.verifiedRepos = {};
      scanState.verifiedDeps = {};
      scanState.verifiedUnits = {};
      scanState.shelfCounts = {};
      scanState.spotChecks = {};
      scanState.pendingSpotCheck = null;
      scanState.issues = [];
      document.getElementById('qrScanFeedbackBanner')?.classList.add('hidden');
      document.getElementById('qrScanFeedbackAction')?.classList.add('hidden');
      await syncScanSessionWithCloud({ pushLocal: true });
      renderQrScanDashboard();
    });

    // Silently pre-fetch registry once for security badge counts
    setTimeout(() => { loadQrRegistry(false).then(updateAlertsBadge).catch(() => {}); }, 2500);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireQrInventoryUi);
    else wireQrInventoryUi();
  }

  root.ABQrInventory = {
    sha256Hex,
    computeQrSig,
    encodeQrPayload,
    parseQrPayload,
    defaultQrRegistry,
    defaultUnitImeiRegistry,
    buildUnitRegistryKey,
    upsertUnitImeiRecord,
    markUnitRegistrySold,
    lookupUnitRegistry,
    verifyQrSecurity,
    allocateStickerBatch,
    applyBatchVoidToRegistry,
    getActivePrintedStatsByKey,
    mergeScanPayloads,
    filterStickerCandidates,
    groupStickersByBrand,
    openQrStickerModal,
    openQrScanModal,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
