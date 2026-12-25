export const IMPORTER_PANEL_HTML = `
  <div id="importerView" class="hidden">
    <div class="card">
      <div style="font-weight:700;font-size:15px;margin-bottom:6px;">PDF 试卷去水印预处理 & 智能导入</div>
      <div class="svc-desc" style="margin-bottom:10px;">
        支持上传任意 PDF 试卷（含配套答案 PDF，或无答案由 AI 自动推算）。先在本地 Canvas 清洗浅灰斜向水印（自动保护彩色/浅蓝涂色图形），再裁剪配图或一键 AI 识别入库。
      </div>
      <div class="form-grid">
        <div class="field">
          <label>试卷 PDF（必填）</label>
          <input id="pdfExamInput" type="file" accept="application/pdf" />
        </div>
        <div class="field">
          <label>配套答案 PDF（选填）</label>
          <input id="pdfAnswerInput" type="file" accept="application/pdf" />
        </div>
        <div class="field">
          <label>去水印亮度阈值：<span id="wmBrightVal">195</span>（越大越温和）</label>
          <input id="wmBright" type="range" min="150" max="245" value="195" />
        </div>
        <div class="field">
          <label>色彩保护阈值：<span id="wmSatVal">28</span>（保护浅蓝/彩色图）</label>
          <input id="wmSat" type="range" min="8" max="80" value="28" />
        </div>
      </div>
      <div class="toolbar" style="margin-top:10px;align-items:center;">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input id="wmEnabled" type="checkbox" checked /> 开启自动去水印
        </label>
        <button class="btn-sm" id="btnToggleCompare">切换原图 / 去水印对比</button>
        <button class="btn-sm btn-primary" id="btnRenderPdf">重新渲染去水印</button>
      </div>
    </div>

    <div id="pdfPreviewCard" class="card hidden">
      <div class="log-head">
        <strong id="pdfPageTitle">页面预览（在图上拖拽可框选裁剪配图）</strong>
        <div class="toolbar">
          <button class="btn-sm" id="btnPrevPage">上一页</button>
          <button class="btn-sm" id="btnNextPage">下一页</button>
          <button class="btn-sm btn-primary" id="btnSaveFullPage">保存当前页为无水印整页图</button>
        </div>
      </div>
      <div style="overflow:auto;max-height:520px;border:1px solid var(--line);border-radius:8px;background:#fff;position:relative;">
        <canvas id="pdfCanvas" style="display:block;max-width:100%;cursor:crosshair;"></canvas>
      </div>
      <div id="cropList" style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap;"></div>
    </div>

    <div class="card">
      <div style="font-weight:700;margin-bottom:6px;">AI 自动识别（默认通义千问 VL，Key 仅保存在浏览器本地）</div>
      <div class="form-grid">
        <div class="field">
          <label>模型协议</label>
          <input id="aiProvider" placeholder="openai 或 gemini" value="openai" />
        </div>
        <div class="field">
          <label>模型名</label>
          <input id="aiModel" value="qwen-vl-max" />
        </div>
        <div class="field">
          <label>API Base URL（阿里云百炼 / OpenAI 兼容）</label>
          <input id="aiBaseUrl" value="https://dashscope.aliyuncs.com/compatible-mode" />
        </div>
        <div class="field">
          <label>API Key</label>
          <input id="aiApiKey" type="password" placeholder="粘贴阿里云百炼 API Key (sk-...)" />
        </div>
      </div>
      <div class="toolbar" style="margin-top:10px;">
        <button class="btn-primary btn-sm" id="btnAiParse">使用去水印图片 AI 识别试卷</button>
        <button class="btn-sm" id="btnLoadSampleJson">载入空白整卷模板 JSON</button>
        <button class="btn-primary btn-sm" id="btnImportPaper">一键上传配图并导入题库</button>
      </div>
    </div>

    <div class="card">
      <div class="log-head">
        <strong>待导入试卷 JSON（可校对/编辑后入库）</strong>
        <span class="svc-desc" id="importStatus">未开始</span>
      </div>
      <textarea id="paperJsonText" style="width:100%;min-height:220px;font-family:Consolas,monospace;font-size:12px;padding:10px;border:1px solid var(--line);border-radius:8px;background:#f9fcfa;"></textarea>
    </div>

    <div class="card">
      <div class="log-head">
        <strong>识别与导入历史记录（重启服务不丢失）</strong>
        <button class="btn-sm" id="btnRefreshHistory">刷新记录</button>
      </div>
      <div id="importHistoryList" class="svc-desc">暂无历史记录</div>
    </div>
  </div>
`;

export const IMPORTER_SCRIPT = `
  let pdfjsLibRef = null;
  const renderedPages = []; // { label, kind: 'exam'|'answer', origCanvas, cleanCanvas }
  let activePageIdx = 0;
  let showOriginal = false;
  const savedCrops = []; // { filename, dataUrl, uploadedUrl? }
  let dragStart = null;

  async function ensurePdfJs() {
    if (pdfjsLibRef) return pdfjsLibRef;
    const mod = await import('/vendor/pdf.min.mjs');
    mod.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
    pdfjsLibRef = mod;
    return mod;
  }

  function applyWatermarkClean(srcCanvas, brightnessThreshold, satThreshold) {
    const dst = document.createElement('canvas');
    dst.width = srcCanvas.width;
    dst.height = srcCanvas.height;
    const sctx = srcCanvas.getContext('2d');
    const dctx = dst.getContext('2d');
    const img = sctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // 浅灰低饱和度水印像素漂白，保护深色文字与浅蓝分数涂色块
      if (lum > brightnessThreshold && sat < satThreshold) {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
      }
    }
    dctx.putImageData(img, 0, 0);
    return dst;
  }

  function drawActivePage(rect) {
    if (!renderedPages.length) return;
    const p = renderedPages[activePageIdx];
    const src = showOriginal ? p.origCanvas : p.cleanCanvas;
    const canvas = document.getElementById('pdfCanvas');
    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(src, 0, 0);
    if (rect) {
      ctx.strokeStyle = '#2e8b57';
      ctx.lineWidth = 3;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    }
    document.getElementById('pdfPageTitle').textContent =
      p.label + '（' + (activePageIdx + 1) + '/' + renderedPages.length + ' · ' + (showOriginal ? '原图' : '已去水印') + '）';
  }

  async function renderSelectedPdfs() {
    const examFile = document.getElementById('pdfExamInput').files[0];
    const ansFile = document.getElementById('pdfAnswerInput').files[0];
    if (!examFile) {
      showToast('请先选择试卷 PDF');
      return;
    }
    const bright = Number(document.getElementById('wmBright').value) || 195;
    const sat = Number(document.getElementById('wmSat').value) || 28;
    const wmOn = document.getElementById('wmEnabled').checked;
    const lib = await ensurePdfJs();

    renderedPages.length = 0;
    const files = [{ file: examFile, kind: 'exam', prefix: '试卷' }];
    if (ansFile) files.push({ file: ansFile, kind: 'answer', prefix: '答案' });

    showToast('正在渲染并去水印...');
    for (const item of files) {
      const buf = await item.file.arrayBuffer();
      const doc = await lib.getDocument({ data: buf }).promise;
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const vp = page.getViewport({ scale: 1.6 });
        const orig = document.createElement('canvas');
        orig.width = Math.round(vp.width);
        orig.height = Math.round(vp.height);
        await page.render({ canvasContext: orig.getContext('2d'), viewport: vp }).promise;
        const clean = wmOn ? applyWatermarkClean(orig, bright, sat) : orig;
        renderedPages.push({ label: item.prefix + ' 第' + i + '页', kind: item.kind, origCanvas: orig, cleanCanvas: clean });
      }
    }
    activePageIdx = 0;
    document.getElementById('pdfPreviewCard').classList.remove('hidden');
    drawActivePage();
    showToast('渲染完成，共 ' + renderedPages.length + ' 页');
  }

  function renderCropList() {
    const box = document.getElementById('cropList');
    box.innerHTML = savedCrops.map((c, idx) =>
      '<div style="border:1px solid #dbe6df;border-radius:8px;padding:6px;background:#f9fcfa;width:140px;">' +
      '<img src="' + c.dataUrl + '" style="width:100%;height:70px;object-fit:contain;background:#fff;" />' +
      '<div style="font-size:11px;margin:4px 0;word-break:break-all;">' + escapeHtml(c.uploadedUrl || c.filename) + '</div>' +
      '<button class="btn-sm" style="width:100%;" onclick="removeCrop(' + idx + ')">移除</button>' +
      '</div>'
    ).join('');
  }
  window.removeCrop = (idx) => { savedCrops.splice(idx, 1); renderCropList(); };

  document.getElementById('wmBright').oninput = (e) => { document.getElementById('wmBrightVal').textContent = e.target.value; };
  document.getElementById('wmSat').oninput = (e) => { document.getElementById('wmSatVal').textContent = e.target.value; };
  document.getElementById('btnRenderPdf').onclick = () => renderSelectedPdfs().catch((e) => showToast(e.message));
  document.getElementById('pdfExamInput').onchange = () => renderSelectedPdfs().catch((e) => showToast(e.message));
  document.getElementById('pdfAnswerInput').onchange = () => {
    if (document.getElementById('pdfExamInput').files[0]) renderSelectedPdfs().catch((e) => showToast(e.message));
  };
  document.getElementById('btnToggleCompare').onclick = () => { showOriginal = !showOriginal; drawActivePage(); };
  document.getElementById('btnPrevPage').onclick = () => { if (activePageIdx > 0) { activePageIdx--; drawActivePage(); } };
  document.getElementById('btnNextPage').onclick = () => { if (activePageIdx < renderedPages.length - 1) { activePageIdx++; drawActivePage(); } };
  document.getElementById('btnSaveFullPage').onclick = () => {
    if (!renderedPages.length) return;
    const p = renderedPages[activePageIdx];
    const dataUrl = p.cleanCanvas.toDataURL('image/png');
    savedCrops.push({ filename: p.kind + '_p' + (activePageIdx + 1) + '.png', dataUrl });
    renderCropList();
    showToast('已保存当前页无水印图');
  };

  // 鼠标拖拽框选裁图
  const pdfCanvas = document.getElementById('pdfCanvas');
  function canvasPos(e) {
    const r = pdfCanvas.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - r.left) / r.width) * pdfCanvas.width),
      y: Math.round(((e.clientY - r.top) / r.height) * pdfCanvas.height),
    };
  }
  pdfCanvas.addEventListener('mousedown', (e) => { if (renderedPages.length) dragStart = canvasPos(e); });
  pdfCanvas.addEventListener('mousemove', (e) => {
    if (!dragStart) return;
    const cur = canvasPos(e);
    drawActivePage({
      x: Math.min(dragStart.x, cur.x),
      y: Math.min(dragStart.y, cur.y),
      w: Math.abs(cur.x - dragStart.x),
      h: Math.abs(cur.y - dragStart.y),
    });
  });
  pdfCanvas.addEventListener('mouseup', (e) => {
    if (!dragStart || !renderedPages.length) return;
    const cur = canvasPos(e);
    const x = Math.min(dragStart.x, cur.x);
    const y = Math.min(dragStart.y, cur.y);
    const w = Math.abs(cur.x - dragStart.x);
    const h = Math.abs(cur.y - dragStart.y);
    dragStart = null;
    drawActivePage();
    if (w < 20 || h < 20) return;
    const src = renderedPages[activePageIdx].cleanCanvas;
    const crop = document.createElement('canvas');
    crop.width = w;
    crop.height = h;
    crop.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h);
    savedCrops.push({ filename: 'crop_' + (savedCrops.length + 1) + '.png', dataUrl: crop.toDataURL('image/png') });
    renderCropList();
    showToast('已裁剪保存配图');
  });

  // 持久化 AI 配置与草稿到 localStorage
  let currentHistoryId = null;
  let importHistoryItems = [];

  for (const [elId, storeKey] of [
    ['aiProvider', 'linxi_ai_provider'],
    ['aiModel', 'linxi_ai_model'],
    ['aiBaseUrl', 'linxi_ai_base_url'],
    ['aiApiKey', 'linxi_ai_key'],
  ]) {
    const val = localStorage.getItem(storeKey);
    if (val) document.getElementById(elId).value = val;
  }

  const paperJsonEl = document.getElementById('paperJsonText');
  const savedDraft = localStorage.getItem('linxi_paper_draft_json');
  if (savedDraft) paperJsonEl.value = savedDraft;
  paperJsonEl.addEventListener('input', () => {
    localStorage.setItem('linxi_paper_draft_json', paperJsonEl.value);
  });

  function extractAndParseJson(raw) {
    let s = String(raw || '').trim();
    // 剥离 markdown 代码块围栏
    const fence = s.match(/\\\`\\\`\\\`(?:json)?\\s*([\\s\\S]*?)\\s*\\\`\\\`\\\`/i);
    if (fence) s = fence[1].trim();
    const first = s.indexOf('{');
    const last = s.lastIndexOf('}');
    if (first >= 0 && last > first) {
      s = s.slice(first, last + 1);
    }
    try {
      return { ok: true, data: JSON.parse(s), text: s };
    } catch (e1) {
      // 容错：去掉 } / ] 前多余尾随逗号后重试
      const cleaned = s.replace(/,\\s*([}\\]])/g, '$1');
      try {
        return { ok: true, data: JSON.parse(cleaned), text: cleaned };
      } catch (e2) {
        return { ok: false, error: e2.message || e1.message };
      }
    }
  }

  function countQuestions(payload) {
    if (!payload || !Array.isArray(payload.sections)) return 0;
    return payload.sections.reduce((sum, sec) => sum + (Array.isArray(sec.questions) ? sec.questions.length : 0), 0);
  }

  async function saveHistoryEntry(entry) {
    try {
      const res = await api('/api/import-history', {
        method: 'POST',
        body: JSON.stringify(entry),
      });
      if (res.item?.id) currentHistoryId = res.item.id;
      await loadImportHistory();
    } catch (err) {
      console.warn('保存历史记录失败', err);
    }
  }

  async function loadImportHistory() {
    try {
      const res = await api('/api/import-history');
      importHistoryItems = res.items || [];
      const box = document.getElementById('importHistoryList');
      if (!importHistoryItems.length) {
        box.innerHTML = '<div class="svc-desc">暂无历史记录（AI 识别或导入成功后会自动保存）</div>';
        return;
      }
      box.innerHTML = importHistoryItems.map((item) => {
        const badge = item.status === 'imported'
          ? '<span class="badge badge-on">已入库</span>'
          : '<span class="badge badge-ext">识别草稿</span>';
        const timeText = item.updatedAt ? new Date(item.updatedAt).toLocaleString() : '';
        const sid = escapeHtml(item.id);
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #edf3ef;">' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<strong>' + escapeHtml(item.title || '未命名试卷') + '</strong>' + badge +
              (item.questionCount ? '<span class="svc-desc">' + item.questionCount + ' 题</span>' : '') +
            '</div>' +
            '<div class="svc-desc">' + escapeHtml(timeText) + (item.sourcePdf ? ' · ' + escapeHtml(item.sourcePdf) : '') + (item.model ? ' · ' + escapeHtml(item.model) : '') + '</div>' +
          '</div>' +
          '<div class="actions">' +
            '<button class="btn-sm" onclick="restoreHistory(\\'' + sid + '\\')">载入到编辑器</button>' +
            '<button class="btn-sm btn-danger" onclick="deleteHistory(\\'' + sid + '\\')">删除</button>' +
          '</div>' +
        '</div>';
      }).join('');
    } catch (err) {
      document.getElementById('importHistoryList').textContent = '加载历史失败：' + err.message;
    }
  }

  window.restoreHistory = (id) => {
    const item = importHistoryItems.find((i) => i.id === id);
    if (!item) return;
    currentHistoryId = item.id;
    paperJsonEl.value = item.jsonText || '';
    localStorage.setItem('linxi_paper_draft_json', paperJsonEl.value);
    document.getElementById('importStatus').textContent = '已载入历史记录：' + (item.title || item.id);
    showToast('已载入到编辑器');
  };

  window.deleteHistory = async (id) => {
    if (!confirm('确定删除这条历史记录吗？（不会删除已入库试卷）')) return;
    await api('/api/import-history/' + encodeURIComponent(id), { method: 'DELETE' });
    if (currentHistoryId === id) currentHistoryId = null;
    await loadImportHistory();
    showToast('已删除记录');
  };

  document.getElementById('btnRefreshHistory').onclick = () => loadImportHistory();
  loadImportHistory();

  document.getElementById('btnLoadSampleJson').onclick = () => {
    const sample = JSON.stringify({
      title: '示例导入试卷',
      subject: 'math',
      edition: '人教版',
      grade: 3,
      semester: 1,
      totalScore: 100,
      durationSec: 3600,
      hasAnswerPdf: false,
      sections: [
        {
          title: '一、填一填',
          totalPoints: 2,
          questions: [
            { orderNo: '1', points: 2, questionType: 'fill', inputMode: 'number', stemText: '25 + 37 = ?', answerValue: '62', analysis: '25+37=62', aiEstimated: true }
          ]
        }
      ]
    }, null, 2);
    paperJsonEl.value = sample;
    localStorage.setItem('linxi_paper_draft_json', sample);
  };

  document.getElementById('btnAiParse').onclick = async () => {
    if (!renderedPages.length) { showToast('请先选择并渲染 PDF'); return; }
    const apiKey = document.getElementById('aiApiKey').value.trim();
    if (!apiKey) { showToast('请填写 API Key'); return; }
    const provider = document.getElementById('aiProvider').value.trim().toLowerCase() || 'openai';
    const model = document.getElementById('aiModel').value.trim() || 'qwen-vl-max';
    const baseUrl = document.getElementById('aiBaseUrl').value.trim().replace(/\\/$/, '');
    localStorage.setItem('linxi_ai_provider', provider);
    localStorage.setItem('linxi_ai_model', model);
    localStorage.setItem('linxi_ai_base_url', baseUrl);
    localStorage.setItem('linxi_ai_key', apiKey);
    const examFileName = document.getElementById('pdfExamInput').files[0]?.name || '';
    const ansFileName = document.getElementById('pdfAnswerInput').files[0]?.name || '';
    const hasAns = renderedPages.some((p) => p.kind === 'answer');
    const prompt = '请把这些去水印的小学试卷图片' + (hasAns ? '（含官方答案页）' : '（无答案页，请自行演算并把每题 aiEstimated 设为 true）') +
      '识别为严格 JSON（不要 markdown 代码块，不要任何额外解释），结构：{ title, subject("math"|"chinese"|"english"), edition("人教版"), grade(3), semester(1|2), totalScore(100), durationSec(3600), hasAnswerPdf(' + hasAns + '), sections:[{ title, totalPoints, questions:[{ orderNo, points, questionType("choice"|"judge"|"fill"|"calc"|"manual"), inputMode("number"|"fraction"|"compare"|"unit"|"expr"|"text"), stemText, options:[{key,label}]|null, answerValue, aliases:[], analysis, aiEstimated }] }] }';

    document.getElementById('importStatus').textContent = 'AI 识别中...（本地代理）';
    try {
      const images = renderedPages.map((p) => p.cleanCanvas.toDataURL('image/jpeg', 0.86));
      const data = await api('/api/ai-parse', {
        method: 'POST',
        body: JSON.stringify({ provider, model, baseUrl, apiKey, prompt, images }),
      });
      const parsed = extractAndParseJson(data.text || '');
      const formattedText = parsed.ok ? JSON.stringify(parsed.data, null, 2) : String(data.text || '').trim();
      paperJsonEl.value = formattedText;
      localStorage.setItem('linxi_paper_draft_json', formattedText);
      currentHistoryId = null;
      await saveHistoryEntry({
        status: 'draft',
        title: (parsed.ok && parsed.data?.title) || examFileName.replace(/\\.pdf$/i, '') || '未命名识别草稿',
        sourcePdf: examFileName,
        answerPdf: ansFileName,
        model,
        questionCount: parsed.ok ? countQuestions(parsed.data) : 0,
        jsonText: formattedText,
      });
      if (parsed.ok) {
        document.getElementById('importStatus').textContent = 'AI 识别完成并已存入历史记录，请校对后点击入库';
        showToast('AI 识别完成（已自动保存草稿）');
      } else {
        document.getElementById('importStatus').textContent = '识别文本已保存至历史，但 JSON 解析有误：' + parsed.error;
        showToast('已保存原文，但 JSON 格式需修正：' + parsed.error);
      }
    } catch (err) {
      document.getElementById('importStatus').textContent = '识别失败：' + err.message;
      showToast('AI 识别失败：' + err.message);
    }
  };

  document.getElementById('btnImportPaper').onclick = async () => {
    const raw = paperJsonEl.value.trim();
    if (!raw) { showToast('请先填写或 AI 识别试卷 JSON'); return; }
    const parsed = extractAndParseJson(raw);
    if (!parsed.ok) {
      document.getElementById('importStatus').textContent = 'JSON 解析失败：' + parsed.error;
      showToast('JSON 格式不正确：' + parsed.error);
      return;
    }
    const payload = parsed.data;
    const formatted = JSON.stringify(payload, null, 2);
    paperJsonEl.value = formatted;
    localStorage.setItem('linxi_paper_draft_json', formatted);
    document.getElementById('importStatus').textContent = '正在上传配图并导入（若后端未启动会自动拉起）...';
    try {
      const impData = await api('/api/import-paper', {
        method: 'POST',
        body: JSON.stringify({
          payload,
          crops: savedCrops.map((c) => ({ filename: c.filename, dataUrl: c.dataUrl, uploadedUrl: c.uploadedUrl })),
        }),
      });
      if (Array.isArray(impData.uploadedCrops)) {
        impData.uploadedCrops.forEach((url, idx) => {
          if (savedCrops[idx] && url) savedCrops[idx].uploadedUrl = url;
        });
        renderCropList();
      }
      await saveHistoryEntry({
        id: currentHistoryId || undefined,
        status: 'imported',
        title: impData.paper.title,
        sourcePdf: document.getElementById('pdfExamInput').files[0]?.name || '',
        answerPdf: document.getElementById('pdfAnswerInput').files[0]?.name || '',
        model: document.getElementById('aiModel').value.trim(),
        questionCount: impData.questionCount,
        paperId: impData.paper.id,
        jsonText: formatted,
      });
      document.getElementById('importStatus').textContent = '已入库：' + impData.paper.title + '（' + impData.questionCount + ' 题）';
      showToast('试卷已导入，小程序首页刷新即可答卷！');
    } catch (err) {
      document.getElementById('importStatus').textContent = '导入失败：' + err.message;
      showToast('导入失败：' + err.message);
    }
  };
`;
