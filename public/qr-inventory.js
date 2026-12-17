(function (root) {
  const BRANCH_NAMES = { 'br-molave': 'Molave', 'br-tambulig': 'Tambulig', 'br-bonifacio': 'Bonifacio' };

  function encodeQrPayload(kind, parts = {}) {
    if (kind === 'repo') {
      const b = String(parts.branchId || '').trim();
      const acct = String(parts.accountNo || '').trim().toUpperCase().replace(/\|/g, '-');
      const dt = String(parts.repoDate || '').slice(0, 10);
      return `ABG|R|${b}|${acct}|${dt}`;
    }
    if (kind === 'deposited') {
      const b = String(parts.branchId || '').trim();
      const acct = String(parts.accountNo || '').trim().toUpperCase().replace(/\|/g, '-');
      return `ABG|D|${b}|${acct}`;
    }
    if (kind === 'shelf') {
      return `ABG|S|${String(parts.productId || '').trim()}`;
    }
    const pid = String(parts.productId || '').trim();
    const serial = String(parts.serial || 'U1').trim().replace(/\|/g, '-');
    return `ABG|P|${pid}|${serial}`;
  }

  function parseQrPayload(raw) {
    const txt = String(raw || '').trim();
    if (!txt) return null;
    const parts = txt.split('|');
    if (parts[0] !== 'ABG' || parts.length < 3) return { kind: 'unknown', raw: txt };
    const code = parts[1];
    if (code === 'R' && parts.length >= 5) {
      const branchId = parts[2];
      const accountNo = parts[3];
      const repoDate = parts[4];
      return { kind: 'repo', branchId, accountNo, repoDate, repoKey: `${branchId}::${accountNo}::${repoDate}`, raw: txt };
    }
    if (code === 'D' && parts.length >= 4) {
      const branchId = parts[2];
      const accountNo = parts[3];
      return { kind: 'deposited', branchId, accountNo, depKey: `${branchId}::${accountNo}`, raw: txt };
    }
    if (code === 'P' && parts.length >= 4) {
      return { kind: 'unit', productId: parts[2], serial: parts[3], raw: txt };
    }
    if (code === 'S' && parts.length >= 3) {
      return { kind: 'shelf', productId: parts[2], raw: txt };
    }
    return { kind: 'unknown', raw: txt };
  }

  function playScanTone(type = 'ok') {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = type === 'err' ? 'sawtooth' : 'sine';
      osc.frequency.value = type === 'ok' ? 1040 : type === 'dup' ? 660 : 260;
      gain.gain.value = 0.08;
      osc.start();
      osc.stop(ctx.currentTime + (type === 'err' ? 0.22 : 0.11));
      setTimeout(() => ctx.close().catch(() => {}), 320);
      if (navigator.vibrate) navigator.vibrate(type === 'err' ? [90, 50, 90] : 40);
    } catch {}
  }

  function getActiveBranchIdForQr() {
    if (typeof state !== 'undefined' && state.userRole !== 'ADMIN' && state.userBranchId) return state.userBranchId;
    return document.getElementById('globalBranch')?.value || '';
  }

  function asciiClean(v) {
    return String(v == null ? '' : v)
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[\u2022\u00b7]/g, '|')
      .replace(/\u20b1/g, 'PHP ')
      .replace(/[^\x20-\x7e]/g, '');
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

  function buildStickerCandidates(scope, branchFilter, mode = 'unique') {
    const out = [];
    const todayIso = typeof todayStr !== 'undefined' ? todayStr : new Date().toISOString().slice(0, 10);
    const batchTag = todayIso.slice(5, 10).replace('-', '');
    const lcMap = typeof getRepoLifecycleMap === 'function' ? getRepoLifecycleMap() : {};

    if (scope === 'repo') {
      const allRepos = (typeof state !== 'undefined' ? state.quotasData?.repos : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.allRepos : null) || [];
      for (const r of allRepos) {
        if (branchFilter && r.branch_id !== branchFilter) continue;
        const st = typeof getRepoLifecycleStatus === 'function' ? getRepoLifecycleStatus(r, lcMap) : 'in_inventory';
        if (st !== 'in_inventory') continue;
        const acct = String(r.account_no || '').trim().toUpperCase();
        const rDate = String(r.repo_date || '').slice(0, 10);
        const cleanModel = String(r.item || '').replace(/ACCT\s*#.*$/i, '').replace(/\(REPO\)|\bREPO\b/gi, '').replace(/\s+/g, ' ').trim();
        const payload = encodeQrPayload('repo', { branchId: r.branch_id, accountNo: acct || cleanModel, repoDate: rDate });
        const altId = typeof getRepoLifecycleKey === 'function' ? getRepoLifecycleKey(r) : `${r.branch_id}::${acct || cleanModel}::${rDate}`;
        const brand = resolveStickerBrand('', cleanModel);
        out.push({
          id: payload,
          altId,
          brand,
          label: cleanModel || 'Repo Unit',
          sub: `REPO • ${BRANCH_NAMES[r.branch_id] || r.branch_id} • ${acct || rDate}`,
          tag: acct || rDate,
          branchName: BRANCH_NAMES[r.branch_id] || r.branch_id,
          badge: 'REPO',
          qty: 1,
          stickers: [{ payload, title: cleanModel, tag: acct || rDate, sub: `REPO | ${BRANCH_NAMES[r.branch_id] || r.branch_id} | ${rDate}` }],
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
        const payload = encodeQrPayload('deposited', { branchId: d.branch_id, accountNo: acct || cleanModel });
        const altId = typeof getDepositLifecycleKey === 'function' ? getDepositLifecycleKey(d) : `${d.branch_id}::${acct || cleanModel}`;
        const brand = resolveStickerBrand('', cleanModel);
        out.push({
          id: payload,
          altId,
          brand,
          label: cleanModel || 'Deposited Unit',
          sub: `DEPOSITED • ${BRANCH_NAMES[d.branch_id] || d.branch_id} • ${acct}`,
          tag: acct,
          branchName: BRANCH_NAMES[d.branch_id] || d.branch_id,
          badge: 'DEPOSITED',
          qty: 1,
          stickers: [{ payload, title: cleanModel, tag: acct, sub: `DEPOSITED | ${BRANCH_NAMES[d.branch_id] || d.branch_id}` }],
        });
      }
      return out;
    }

    const invItems = (typeof state !== 'undefined' ? state.inventory?.items : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.inventory?.items : null) || [];
    const invBranches = (typeof state !== 'undefined' ? state.inventory?.branches : null) || (typeof ghBundleCache !== 'undefined' ? ghBundleCache?.inventory?.branches : null) || [];
    const wantType = scope === 'accessories' ? 'Accessories' : 'Cellphones';
    const targetBranches = branchFilter ? invBranches.filter((b) => b.id === branchFilter) : invBranches;

    for (const it of invItems) {
      if (typeof isRepoInventoryItem === 'function' && isRepoInventoryItem(it)) continue;
      if ((it.product_type || 'Cellphones') !== wantType) continue;
      let avail = 0;
      for (const b of targetBranches) avail += Math.max(0, Number(it.byBranch?.[b.id]?.qtyAvailable) || 0);
      if (avail <= 0) continue;
      const bLabel = branchFilter ? (BRANCH_NAMES[branchFilter] || branchFilter) : 'All Branches';
      const title = String(it.name || it.model || '').trim();
      const brand = String(it.brand || it.category || resolveStickerBrand('', title) || 'Other').trim();
      const skuTag = String(it.sku || it.id).trim();
      const stickers = [];
      if (mode === 'shelf') {
        stickers.push({
          payload: encodeQrPayload('shelf', { productId: it.id }),
          title,
          tag: `${skuTag} (SHELF)`,
          sub: `${wantType === 'Accessories' ? 'ACC' : 'NEW'} | ${bLabel} | Qty ${avail}`,
        });
      } else {
        for (let u = 1; u <= avail; u++) {
          const serial = `${batchTag}-${String(u).padStart(2, '0')}`;
          stickers.push({
            payload: encodeQrPayload('unit', { productId: it.id, serial }),
            title,
            tag: `${skuTag} #${u}/${avail}`,
            sub: `${wantType === 'Accessories' ? 'ACC' : 'NEW'} | ${bLabel} | Unit ${serial}`,
          });
        }
      }
      out.push({
        id: it.id,
        altId: it.id,
        brand,
        label: title,
        sub: `${bLabel} • ${avail} unit${avail === 1 ? '' : 's'} • ${skuTag}`,
        tag: skuTag,
        branchName: bLabel,
        badge: wantType === 'Accessories' ? 'ACC' : 'NEW',
        qty: stickers.length,
        stickers,
      });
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

  function generateQrStickersPdf(stickers, format = 'a4', scope = 'repo') {
    const jspdfNs = window.jspdf || window.jspdf?.default;
    if (!jspdfNs?.jsPDF) throw new Error('PDF library still loading — please try again in 2 seconds.');
    if (!stickers.length) throw new Error('Select at least 1 item to generate QR stickers.');

    const todayIso = typeof todayStr !== 'undefined' ? todayStr : new Date().toISOString().slice(0, 10);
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
        doc.setFontSize(6.5);
        doc.text('AB-GADGETZ', tx, 5.5);
        doc.setFontSize(6.2);
        const titleLines = doc.splitTextToSize(asciiClean(st.title), tw).slice(0, 3);
        doc.text(titleLines, tx, 9.2);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6);
        doc.text(asciiClean(st.tag).slice(0, 22), tx, H - 6.2);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.2);
        doc.text(asciiClean(st.sub).slice(0, 26), tx, H - 2.6);
      });
      doc.save(`AB_Gadgetz_QR_${scope}_${format}_${todayIso}.pdf`);
      return;
    }

    // A4 Sticker Sheet: 3 cols x 8 rows = 24 crisp stickers/page
    const doc = new jspdfNs.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const cols = 3, rows = 8;
    const marginX = 7.5, marginY = 8.5;
    const cellW = 65, cellH = 35;
    const qrSize = 24;

    stickers.forEach((st, idx) => {
      const pageIdx = Math.floor(idx / (cols * rows));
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
      doc.setFontSize(6.8);
      doc.text('AB-GADGETZ', tx, y + 6.5);
      doc.setFontSize(7.2);
      const lines = doc.splitTextToSize(asciiClean(st.title), tw).slice(0, 3);
      doc.text(lines, tx, y + 11);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.text(asciiClean(st.tag).slice(0, 22), tx, y + cellH - 8.2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.8);
      doc.setTextColor(71, 85, 105);
      doc.text(asciiClean(st.sub).slice(0, 28), tx, y + cellH - 4.4);
      void pageIdx;
    });

    doc.save(`AB_Gadgetz_QR_${scope}_A4_${todayIso}.pdf`);
  }

  // --- Sticker Modal Controller ---
  let stickerCandidates = [];
  let visibleStickerCandidates = [];
  const selectedStickerIds = new Set();
  let stickerFocusId = '';
  let stickerFocusBrand = '';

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
      if (search && !`${it.brand || ''} ${it.label} ${it.sub} ${it.tag}`.toLowerCase().includes(search)) return false;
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

  function renderQrStickerModalList({ selectAllByDefault = false } = {}) {
    const scope = document.getElementById('qrStickerScopeSelect')?.value || 'repo';
    const modeSel = document.getElementById('qrStickerModeSelect');
    if (modeSel) {
      const isUniqueOnly = scope === 'repo' || scope === 'deposited';
      modeSel.disabled = isUniqueOnly;
      if (isUniqueOnly) modeSel.value = 'unique';
    }
    const mode = modeSel?.value || 'unique';
    const branchId = getActiveBranchIdForQr();
    const q = String(document.getElementById('qrStickerSearchInput')?.value || '').trim().toLowerCase();
    const listEl = document.getElementById('qrStickerItemList');
    const metaEl = document.getElementById('qrStickerCountMeta');
    if (!listEl) return;

    stickerCandidates = buildStickerCandidates(scope, branchId, mode);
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
          totalStickers += it.qty;
        }
      }
      if (metaEl) metaEl.textContent = `${selItems} item(s) • ${totalStickers} sticker(s)`;
    };

    const focusBannerHtml = (stickerFocusId || stickerFocusBrand)
      ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border-radius:8px;background:rgba(214,190,122,0.14);border:1px solid rgba(214,190,122,0.5);margin-bottom:4px;font-size:11.5px;">
           <span style="color:#f3e2a2;font-weight:700;">🎯 ${stickerFocusId ? `Focused Model: ${visible[0]?.label || stickerFocusId}` : `Brand Filter: ${stickerFocusBrand}`}</span>
           <button type="button" id="qrStickerClearFocusBtn" class="secondary" style="padding:2px 8px;font-size:10.5px;min-height:0;">Show All</button>
         </div>`
      : '';

    const renderRow = (it) => `
      <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:7px;background:#141b24;border:1px solid #233041;cursor:pointer;margin:0;">
        <span style="display:flex;align-items:center;gap:8px;min-width:0;">
          <input type="checkbox" class="qr-st-chk" data-id="${it.id.replace(/"/g, '&quot;')}" ${selectedStickerIds.has(it.id) ? 'checked' : ''} style="margin:0;width:15px;height:15px;flex-shrink:0;" />
          <span style="min-width:0;">
            <div style="font-size:12px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${it.label}</div>
            <div style="font-size:10.5px;color:#94a3b8;">${it.sub}</div>
          </span>
        </span>
        <span style="font-size:10.5px;font-weight:800;color:#dfd09b;white-space:nowrap;">${it.qty} QR</span>
      </label>
    `;

    const groupedByBrand = groupStickersByBrand(visible);
    listEl.innerHTML = visible.length
      ? focusBannerHtml + groupedByBrand.map(([brand, items]) => {
          const allBrandSel = items.every((x) => selectedStickerIds.has(x.id));
          const brandQty = items.reduce((s, x) => s + x.qty, 0);
          return `
            <div style="margin-top:4px;">
              <label style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 9px;border-radius:7px;background:#1c2430;border:1px solid #2e3b4e;cursor:pointer;margin:0 0 4px;">
                <span style="display:flex;align-items:center;gap:7px;">
                  <input type="checkbox" class="qr-brand-chk" data-brand="${brand.replace(/"/g, '&quot;')}" ${allBrandSel ? 'checked' : ''} style="margin:0;width:14px;height:14px;" />
                  <strong style="font-size:11.5px;color:#dfd09b;letter-spacing:0.4px;text-transform:uppercase;">${brand}</strong>
                </span>
                <span style="font-size:10.5px;color:#94a3b8;font-weight:700;">${items.length} model(s) • ${brandQty} QR</span>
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
    if (scopeSel) scopeSel.value = initialScope;
    if (searchInp) searchInp.value = '';
    if (msgEl) msgEl.textContent = '';
    selectedStickerIds.clear();
    modal.classList.remove('hidden');

    await ensureQrScopeDataLoaded(initialScope);
    renderQrStickerModalList({ selectAllByDefault: true });
  }

  // --- QR Physical Inventory Scanner Controller ---
  const scanState = {
    scope: 'repo',
    actionMode: 'count',
    filter: 'missing',
    cameraActive: false,
    stream: null,
    rafId: null,
    lastCode: '',
    lastCodeAt: 0,
    verifiedRepos: new Set(),
    verifiedDeps: new Set(),
    verifiedUnitSerials: {}, // productId -> Set of unique serials
    shelfCounts: {},         // productId -> integer count
    issues: [],              // [{ code, reason, at }]
  };

  function getScanStorageKey() {
    return `ab_qr_scan_sess_v1::${getActiveBranchIdForQr() || 'ALL'}::${scanState.scope}`;
  }

  function persistScanSession() {
    try {
      const serialObj = {};
      for (const [pid, setVal] of Object.entries(scanState.verifiedUnitSerials)) {
        serialObj[pid] = Array.from(setVal);
      }
      sessionStorage.setItem(getScanStorageKey(), JSON.stringify({
        verifiedRepos: Array.from(scanState.verifiedRepos),
        verifiedDeps: Array.from(scanState.verifiedDeps),
        verifiedUnitSerials: serialObj,
        shelfCounts: scanState.shelfCounts,
        issues: scanState.issues.slice(0, 100),
      }));
    } catch {}
  }

  function restoreScanSession() {
    scanState.verifiedRepos = new Set();
    scanState.verifiedDeps = new Set();
    scanState.verifiedUnitSerials = {};
    scanState.shelfCounts = {};
    scanState.issues = [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(getScanStorageKey()) || 'null');
      if (!saved) return;
      (saved.verifiedRepos || []).forEach((k) => scanState.verifiedRepos.add(k));
      (saved.verifiedDeps || []).forEach((k) => scanState.verifiedDeps.add(k));
      for (const [pid, arr] of Object.entries(saved.verifiedUnitSerials || {})) {
        scanState.verifiedUnitSerials[pid] = new Set(arr);
      }
      scanState.shelfCounts = saved.shelfCounts || {};
      scanState.issues = Array.isArray(saved.issues) ? saved.issues : [];
    } catch {}
  }

  function setScanFeedback(kind, msg) {
    const el = document.getElementById('qrScanFeedbackBanner');
    if (!el) return;
    el.classList.remove('hidden');
    if (kind === 'ok') {
      el.style.cssText = 'padding:8px 11px;border-radius:9px;margin-bottom:10px;font-size:12px;font-weight:700;background:rgba(16,185,129,0.18);border:1px solid rgba(52,211,153,0.55);color:#86efac;';
    } else if (kind === 'dup') {
      el.style.cssText = 'padding:8px 11px;border-radius:9px;margin-bottom:10px;font-size:12px;font-weight:700;background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.5);color:#fde68a;';
    } else {
      el.style.cssText = 'padding:8px 11px;border-radius:9px;margin-bottom:10px;font-size:12px;font-weight:700;background:rgba(239,68,68,0.18);border:1px solid rgba(248,113,113,0.55);color:#fca5a5;';
    }
    el.textContent = msg;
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
          const scanned = scanState.verifiedRepos.has(key) ? 1 : 0;
          return { key, kind: 'repo', branchId: r.branch_id, branchName: BRANCH_NAMES[r.branch_id] || r.branch_id, label, sub: `${BRANCH_NAMES[r.branch_id] || r.branch_id} • ${acct} • ${rDate}`, tag: acct, expected: 1, scanned, rawRepo: r };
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
          const scanned = scanState.verifiedDeps.has(key) ? 1 : 0;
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
      const serialCnt = scanState.verifiedUnitSerials[it.id]?.size || 0;
      const shelfCnt = Number(scanState.shelfCounts[it.id]) || 0;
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

  function markRepoSoldByKey(repoKey, label) {
    const role = (typeof state !== 'undefined' ? state.userRole : 'STAFF') || 'STAFF';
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
    setScanFeedback('ok', `✅ Marked SOLD: ${label} (${repoKey.split('::')[1] || ''}) — synced to Cloudflare D1!`);
    playScanTone('ok');
    renderQrScanDashboard();
    return true;
  }

  function handleScannedQrCode(rawText) {
    const parsed = parseQrPayload(rawText);
    if (!parsed || parsed.kind === 'unknown') {
      playScanTone('err');
      scanState.issues.unshift({ code: String(rawText || '').slice(0, 60), reason: 'Unrecognized QR format (not an AB-Gadgetz sticker)', at: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) });
      setScanFeedback('err', `⚠️ Unrecognized QR code: ${String(rawText || '').slice(0, 48)}`);
      persistScanSession();
      renderQrScanDashboard();
      return;
    }

    const activeBranch = getActiveBranchIdForQr();
    const expectedRows = getExpectedRowsForScan();

    if (parsed.kind === 'repo') {
      if (activeBranch && parsed.branchId !== activeBranch) {
        playScanTone('err');
        const reason = `Wrong Branch! Belongs to ${BRANCH_NAMES[parsed.branchId] || parsed.branchId} (${parsed.accountNo})`;
        scanState.issues.unshift({ code: parsed.accountNo, reason, at: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) });
        setScanFeedback('err', `⚠️ ${reason}`);
        persistScanSession();
        renderQrScanDashboard();
        return;
      }
      const match = expectedRows.find((r) => r.key === parsed.repoKey);
      if (scanState.actionMode === 'mark_sold') {
        markRepoSoldByKey(parsed.repoKey, match?.label || parsed.accountNo);
        return;
      }
      if (!match) {
        playScanTone('err');
        const reason = `Repo ${parsed.accountNo} is NOT in active In-Inventory list (may already be Sold or Damaged)`;
        scanState.issues.unshift({ code: parsed.accountNo, reason, at: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) });
        setScanFeedback('err', `⚠️ ${reason}`);
      } else if (scanState.verifiedRepos.has(parsed.repoKey)) {
        playScanTone('dup');
        setScanFeedback('dup', `✓ Already Scanned: ${match.label} (${parsed.accountNo})`);
      } else {
        scanState.verifiedRepos.add(parsed.repoKey);
        playScanTone('ok');
        setScanFeedback('ok', `✅ Verified On Hand: ${match.label} (${parsed.accountNo})`);
      }
      persistScanSession();
      renderQrScanDashboard();
      return;
    }

    if (parsed.kind === 'deposited') {
      if (activeBranch && parsed.branchId !== activeBranch) {
        playScanTone('err');
        const reason = `Wrong Branch Deposit! Belongs to ${BRANCH_NAMES[parsed.branchId] || parsed.branchId} (${parsed.accountNo})`;
        scanState.issues.unshift({ code: parsed.accountNo, reason, at: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) });
        setScanFeedback('err', `⚠️ ${reason}`);
      } else {
        const match = expectedRows.find((r) => r.key === parsed.depKey);
        if (!match) {
          playScanTone('err');
          const reason = `Deposited unit ${parsed.accountNo} not found in active Deposited list`;
          scanState.issues.unshift({ code: parsed.accountNo, reason, at: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) });
          setScanFeedback('err', `⚠️ ${reason}`);
        } else if (scanState.verifiedDeps.has(parsed.depKey)) {
          playScanTone('dup');
          setScanFeedback('dup', `✓ Already Scanned Deposit: ${match.label} (${parsed.accountNo})`);
        } else {
          scanState.verifiedDeps.add(parsed.depKey);
          playScanTone('ok');
          setScanFeedback('ok', `✅ Verified Deposited Unit: ${match.label} (${parsed.accountNo})`);
        }
      }
      persistScanSession();
      renderQrScanDashboard();
      return;
    }

    if (parsed.kind === 'unit' || parsed.kind === 'shelf') {
      const match = expectedRows.find((r) => r.key === parsed.productId);
      if (!match) {
        playScanTone('err');
        const reason = `SKU ${parsed.productId} has 0 expected stock in this scope/branch (Extra unit!)`;
        scanState.issues.unshift({ code: parsed.raw, reason, at: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) });
        setScanFeedback('err', `⚠️ ${reason}`);
      } else if (parsed.kind === 'unit') {
        if (!scanState.verifiedUnitSerials[parsed.productId]) scanState.verifiedUnitSerials[parsed.productId] = new Set();
        if (scanState.verifiedUnitSerials[parsed.productId].has(parsed.serial)) {
          playScanTone('dup');
          setScanFeedback('dup', `✓ Already Scanned Box ${parsed.serial}: ${match.label} (${match.scanned}/${match.expected})`);
        } else {
          scanState.verifiedUnitSerials[parsed.productId].add(parsed.serial);
          const nextCnt = match.scanned + 1;
          if (nextCnt > match.expected) {
            playScanTone('err');
            scanState.issues.unshift({ code: `${match.label} #${parsed.serial}`, reason: `Over-count: ${nextCnt} scanned vs ${match.expected} in system`, at: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) });
            setScanFeedback('err', `⚠️ Over-Count: ${match.label} (${nextCnt}/${match.expected})`);
          } else {
            playScanTone('ok');
            setScanFeedback('ok', `✅ Verified: ${match.label} (${nextCnt} / ${match.expected})`);
          }
        }
      } else {
        scanState.shelfCounts[parsed.productId] = (Number(scanState.shelfCounts[parsed.productId]) || 0) + 1;
        const nextCnt = match.scanned + 1;
        playScanTone(nextCnt > match.expected ? 'err' : 'ok');
        setScanFeedback(nextCnt > match.expected ? 'err' : 'ok', `${nextCnt > match.expected ? '⚠️ Over-Count' : '✅ Verified'}: ${match.label} (${nextCnt} / ${match.expected})`);
      }
      persistScanSession();
      renderQrScanDashboard();
    }
  }

  function renderQrScanDashboard() {
    const kpiEl = document.getElementById('qrScanKpiRow');
    const listEl = document.getElementById('qrScanListWrap');
    const subEl = document.getElementById('qrScanBranchSub');
    if (!kpiEl || !listEl) return;

    const activeBranch = getActiveBranchIdForQr();
    const bName = activeBranch ? (BRANCH_NAMES[activeBranch] || activeBranch) : 'All Branches';
    if (subEl) subEl.textContent = `${bName} • ${scanState.actionMode === 'mark_sold' ? 'Quick Mark Repo Sold Mode' : 'Live On-Hand Verification'}`;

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
            <div style="padding:7px 9px;border-radius:8px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.35);font-size:11.5px;">
              <div style="font-weight:800;color:#fde68a;">⚠️ ${is.code} <span style="font-weight:500;color:#94a3b8;">(${is.at})</span></div>
              <div style="color:#e2e8f0;margin-top:2px;">${is.reason}</div>
            </div>
          `).join('')
        : '<div class="muted small" style="padding:14px;text-align:center;">No scan mismatches or extra units detected.</div>';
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
                <div style="font-size:12px;font-weight:700;color:#f8fafc;">${r.label}</div>
                <div style="font-size:10.5px;color:#94a3b8;">${r.sub}</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <span style="font-size:11.5px;font-weight:800;color:${over ? '#fde68a' : ok ? '#6ee7b7' : '#fca5a5'};">${r.scanned} / ${r.expected}</span>
                ${r.kind === 'repo' && !ok ? `<button type="button" class="secondary qr-quick-sold-btn" data-rkey="${r.key.replace(/"/g, '&quot;')}" data-rlabel="${r.label.replace(/"/g, '&quot;')}" style="padding:3px 7px;font-size:10.5px;min-height:0;border-color:rgba(52,211,153,0.5);color:#86efac;">✅ Sold</button>` : ''}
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
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
      s.onload = () => resolve(window.jsQR);
      s.onerror = () => reject(new Error('Could not load camera QR decoder.'));
      document.head.appendChild(s);
    });
  }

  function stopQrCamera() {
    scanState.cameraActive = false;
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
      const detector = useNative ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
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
          if (detected) {
            const now = Date.now();
            if (detected !== scanState.lastCode || now - scanState.lastCodeAt > 2000) {
              scanState.lastCode = detected;
              scanState.lastCodeAt = now;
              handleScannedQrCode(detected);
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

  function exportQrScanAuditPdf() {
    const jspdfNs = window.jspdf || window.jspdf?.default;
    if (!jspdfNs?.jsPDF) { alert('PDF library still loading.'); return; }
    const activeBranch = getActiveBranchIdForQr();
    const bName = activeBranch ? (BRANCH_NAMES[activeBranch] || activeBranch) : 'All Branches';
    const todayIso = typeof todayStr !== 'undefined' ? todayStr : new Date().toISOString().slice(0, 10);
    const rows = getExpectedRowsForScan();
    const totExp = rows.reduce((s, r) => s + r.expected, 0);
    const totVer = rows.reduce((s, r) => s + Math.min(r.expected, r.scanned), 0);
    const missingRows = rows.filter((r) => r.scanned < r.expected);

    const doc = new jspdfNs.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(asciiClean(`AB-GADGETZ - QR PHYSICAL INVENTORY AUDIT (${bName.toUpperCase()})`), 14, 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(asciiClean(`Date: ${todayIso}  |  Scope: ${scanState.scope.toUpperCase()}  |  Verified: ${totVer}/${totExp}  |  Missing: ${Math.max(0, totExp - totVer)}  |  Mismatches: ${scanState.issues.length}`), 14, 23);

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
    const endY = Math.min(265, (doc.lastAutoTable?.finalY || 120) + 18);
    doc.setFontSize(9);
    doc.text('Counted By: ______________________    Audited By: ______________________    Owner: ______________________', 14, endY);
    doc.save(`AB_Gadgetz_QR_Audit_${bName}_${scanState.scope}_${todayIso}.pdf`);
  }

  async function openQrScanModal(initialScope = 'repo') {
    const modal = document.getElementById('qrScanModal');
    const scopeSel = document.getElementById('qrScanScopeSelect');
    const actSel = document.getElementById('qrScanActionMode');
    const fb = document.getElementById('qrScanFeedbackBanner');
    if (!modal) return;
    scanState.scope = initialScope;
    scanState.actionMode = 'count';
    scanState.filter = 'missing';
    if (scopeSel) scopeSel.value = initialScope;
    if (actSel) actSel.value = 'count';
    if (fb) fb.classList.add('hidden');
    modal.classList.remove('hidden');

    await ensureQrScopeDataLoaded(initialScope);
    restoreScanSession();
    renderQrScanDashboard();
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
    document.getElementById('qrStickerScopeSelect')?.addEventListener('change', async (e) => {
      const nextScope = e.currentTarget.value;
      stickerFocusId = '';
      stickerFocusBrand = '';
      await ensureQrScopeDataLoaded(nextScope);
      renderQrStickerModalList({ selectAllByDefault: true });
    });
    document.getElementById('qrStickerModeSelect')?.addEventListener('change', renderQrStickerModalList);
    document.getElementById('qrStickerSearchInput')?.addEventListener('input', renderQrStickerModalList);
    document.getElementById('qrStickerSelectAllChk')?.addEventListener('change', (e) => {
      const checked = e.currentTarget.checked;
      for (const it of visibleStickerCandidates) {
        if (checked) selectedStickerIds.add(it.id);
        else selectedStickerIds.delete(it.id);
      }
      renderQrStickerModalList();
    });
    document.getElementById('qrGeneratePdfBtn')?.addEventListener('click', () => {
      const msgEl = document.getElementById('qrStickerStatusMsg');
      try {
        const format = document.getElementById('qrStickerFormatSelect')?.value || 'a4';
        const scope = document.getElementById('qrStickerScopeSelect')?.value || 'repo';
        const stickers = [];
        for (const it of visibleStickerCandidates) {
          if (selectedStickerIds.has(it.id)) stickers.push(...it.stickers);
        }
        generateQrStickersPdf(stickers, format, scope);
        if (msgEl) msgEl.textContent = `✓ Downloaded ${stickers.length} unique QR sticker(s)!`;
      } catch (err) {
        if (msgEl) msgEl.textContent = err?.message || 'Could not generate QR sticker PDF.';
      }
    });

    document.getElementById('closeQrScanModalBtn')?.addEventListener('click', () => {
      stopQrCamera();
      document.getElementById('qrScanModal')?.classList.add('hidden');
    });
    document.getElementById('qrScanModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'qrScanModal') {
        stopQrCamera();
        e.currentTarget.classList.add('hidden');
      }
    });
    document.getElementById('qrScanScopeSelect')?.addEventListener('change', async (e) => {
      scanState.scope = e.target.value;
      await ensureQrScopeDataLoaded(scanState.scope);
      restoreScanSession();
      renderQrScanDashboard();
    });
    document.getElementById('qrScanActionMode')?.addEventListener('change', (e) => {
      scanState.actionMode = e.target.value;
      renderQrScanDashboard();
    });
    document.getElementById('qrToggleCameraBtn')?.addEventListener('click', () => {
      if (scanState.cameraActive) stopQrCamera();
      else startQrCamera();
    });
    const submitManual = () => {
      const inp = document.getElementById('qrScanManualInput');
      if (!inp) return;
      const val = inp.value.trim();
      inp.value = '';
      if (val) handleScannedQrCode(val);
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
    document.getElementById('qrExportAuditPdfBtn')?.addEventListener('click', exportQrScanAuditPdf);
    document.getElementById('qrResetScanBtn')?.addEventListener('click', () => {
      if (!window.confirm('Reset scanned counts for this scope?')) return;
      scanState.verifiedRepos.clear();
      scanState.verifiedDeps.clear();
      scanState.verifiedUnitSerials = {};
      scanState.shelfCounts = {};
      scanState.issues = [];
      persistScanSession();
      document.getElementById('qrScanFeedbackBanner')?.classList.add('hidden');
      renderQrScanDashboard();
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireQrInventoryUi);
    else wireQrInventoryUi();
  }

  root.ABQrInventory = {
    encodeQrPayload,
    parseQrPayload,
    filterStickerCandidates,
    groupStickersByBrand,
    openQrStickerModal,
    openQrScanModal,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
