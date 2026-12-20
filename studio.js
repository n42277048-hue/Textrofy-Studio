(function () {
  const cv = document.getElementById("cv");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const el = id => document.getElementById(id);

  // 6 Fresh Visual Palettes (Picked randomly on every Shuffle / Render!)
  const PALETTES = [
    { name: "Golden Royal",  bg1: "#3d2203", bg2: "#160d04", bg3: "#070401", acc: "#ffd23f", acc2: "#16a34a", txt: "#fffdf5" },
    { name: "Cosmic Neon",   bg1: "#31126b", bg2: "#100826", bg3: "#05020f", acc: "#38bdf8", acc2: "#f43f5e", txt: "#f8fafc" },
    { name: "Emerald Pulse", bg1: "#065f46", bg2: "#04211a", bg3: "#020b09", acc: "#34d399", acc2: "#ffd23f", txt: "#ecfdf5" },
    { name: "Sunset Fire",   bg1: "#7c2d12", bg2: "#240c06", bg3: "#0c0402", acc: "#fb923c", acc2: "#facc15", txt: "#fff7ed" },
    { name: "Violet Luxe",   bg1: "#4c1d95", bg2: "#180a30", bg3: "#080312", acc: "#f472b6", acc2: "#fde047", txt: "#fdf4ff" },
    { name: "Ocean Electric",bg1: "#0c4a6e", bg2: "#071e30", bg3: "#030c14", acc: "#22d3ee", acc2: "#a3e635", txt: "#f0f9ff" }
  ];

  let curMode = "normal", seed = Math.floor(Math.random() * 10000);
  let activePal = PALETTES[seed % PALETTES.length];
  let geomStyle = seed % 4; // 0: rings, 1: rotating squares, 2: triangle prisms, 3: starburst
  const bgCache = document.createElement("canvas");
  let bgKey = "";

  let audioCtx = null, voiceBuf = null, voiceFile = null, bgmBuf = null;
  let logoImg = null, srtCues = [], scenes = [];
  let isRunning = false, rafId = 0, recorder = null, nodes = [];
  let analyser = null, freqData = null, blobUrl = "";

  const particles = Array.from({ length: 34 }, () => ({
    x: Math.random(), y: Math.random(), r: 2 + Math.random() * 4, s: 0.001 + Math.random() * 0.002, a: Math.random() > 0.5
  }));

  function shuffleStyle() {
    seed = Math.floor(Math.random() * 999999);
    activePal = PALETTES[seed % PALETTES.length];
    geomStyle = (seed >> 2) % 4;
    bgKey = "";
    drawFrame(0.3, false);
    el("statusMsg").textContent = `🎲 Fresh Look: ${activePal.name} + Style #${geomStyle + 1}`;
  }

  function setMode(m) {
    curMode = m;
    el("modeNormalBtn").classList.toggle("active", m === "normal");
    el("modeAiBtn").classList.toggle("active", m === "ai");
    el("aiScenesCard").style.display = (m === "ai" || scenes.length) ? "block" : "none";
  }
  window.txSelectMode = setMode;
  el("modeNormalBtn").onclick = () => setMode("normal");
  el("modeAiBtn").onclick = () => setMode("ai");
  el("shuffleBtn").onclick = shuffleStyle;

  // Settings Modal
  el("closeSettingsBtn").onclick = () => el("settingsModal").classList.remove("open");
  el("settingsModal").onclick = e => { if (e.target.id === "settingsModal") el("settingsModal").classList.remove("open"); };

  function loadCfg() {
    try {
      const c = JSON.parse(localStorage.getItem("tx_ai_cfg") || "{}");
      if (c.provider) el("apiProvider").value = c.provider;
      if (c.preset) el("apiModelSelect").value = c.preset;
      if (c.custom) el("apiCustomModel").value = c.custom;
      if (c.key) el("apiKeyInput").value = c.key;
    } catch (e) {}
  }
  function getCfg() {
    return {
      provider: el("apiProvider").value,
      key: el("apiKeyInput").value.trim(),
      model: el("apiCustomModel").value.trim() || el("apiModelSelect").value
    };
  }
  el("saveApiBtn").onclick = () => {
    localStorage.setItem("tx_ai_cfg", JSON.stringify({
      provider: el("apiProvider").value, preset: el("apiModelSelect").value,
      custom: el("apiCustomModel").value.trim(), key: el("apiKeyInput").value.trim()
    }));
    el("apiStatus").textContent = "✅ API Settings saved locally!";
  };
  el("clearApiBtn").onclick = () => {
    localStorage.removeItem("tx_ai_cfg"); el("apiKeyInput").value = ""; el("apiStatus").textContent = "🗑 Cleared!";
  };

  async function callAI(prompt, sendAudio) {
    const { provider, key, model } = getCfg();
    if (provider === "none" || !key) throw new Error("NO_KEY");
    if (provider === "gemini") {
      const parts = [{ text: prompt }];
      if (sendAudio && voiceFile) {
        if (voiceFile.size > 14 * 1024 * 1024) throw new Error("Audio must be under 14MB for Gemini inline API.");
        const b64 = await new Promise((res, rej) => {
          const fr = new FileReader(); fr.onload = () => res(fr.result.split(",")[1]); fr.onerror = rej; fr.readAsDataURL(voiceFile);
        });
        parts.unshift({ inline_data: { mime_type: voiceFile.type || "audio/mp3", data: b64 } });
      }
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts }] })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message || "Gemini error");
      return j.candidates?.[0]?.content?.parts?.[0]?.text || "";
    }
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
      body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] })
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || "OpenRouter error");
    return j.choices?.[0]?.message?.content || "";
  }

  el("testApiBtn").onclick = async () => {
    el("apiStatus").textContent = "Testing...";
    try { const out = await callAI("Reply only: OK", false); el("apiStatus").textContent = `✅ Connected: ${out.slice(0, 30)}`; }
    catch (err) { el("apiStatus").textContent = `❌ ${err.message === "NO_KEY" ? "Paste your API key first!" : err.message}`; }
  };

  // Helpers
  function setProg(wrapId, barId, txtId, pctId, pct, label) {
    el(wrapId).classList.add("show");
    el(barId).style.width = `${Math.min(100, Math.max(0, pct))}%`;
    el(pctId).textContent = `${Math.round(Math.min(100, Math.max(0, pct)))}%`;
    if (label) el(txtId).textContent = label;
  }
  function toSec(t) {
    const m = String(t || "").trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000 : 0;
  }
  function parseSRT(txt) {
    if (!txt || !txt.trim()) return [];
    return txt.trim().split(/\r?\n\r?\n/).map(b => {
      const ls = b.split(/\r?\n/), i = ls.findIndex(l => l.includes("-->"));
      if (i === -1) return null;
      const [a, c] = ls[i].split("-->");
      return { start: toSec(a), end: toSec(c), text: ls.slice(i + 1).join(" ").trim() };
    }).filter(Boolean);
  }
  function makePrompt(title) {
    const topic = String(title || "dynamic cinematic background").slice(0, 110);
    return `Create a vibrant 3D studio-grade illustration visually representing "${topic}", dramatic golden & neon lighting, depth of field, clean modern aesthetic. NO text, NO logos, NO copyrighted characters, NO watermark.`;
  }
  function getDims() {
    const q = Number(el("resQuality").value) || 720, r = el("aspectRatio").value;
    return r === "16:9" ? { W: Math.round(q * 16 / 9), H: q } : r === "1:1" ? { W: q, H: q } : { W: q, H: Math.round(q * 16 / 9) };
  }
  function resizeCanvas() {
    const { W, H } = getDims();
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; bgKey = ""; }
  }
  function ensureBg() {
    const W = cv.width, H = cv.height, k = `${W}x${H}_${activePal.name}_${geomStyle}`;
    if (bgKey === k) return;
    bgKey = k; bgCache.width = W; bgCache.height = H;
    const c = bgCache.getContext("2d");
    const g = c.createRadialGradient(W * 0.5, H * 0.3, 12, W * 0.5, H * 0.5, Math.max(W, H) * 0.85);
    g.addColorStop(0, activePal.bg1); g.addColorStop(0.55, activePal.bg2); g.addColorStop(1, activePal.bg3);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = activePal.acc; c.globalAlpha = 0.08; c.lineWidth = Math.max(1, W * 0.002);
    for (let i = -5; i <= 5; i++) {
      c.beginPath(); c.moveTo(W * 0.5 + i * W * 0.06, H * 0.72); c.lineTo(W * 0.5 + i * W * 0.24, H); c.stroke();
    }
    c.globalAlpha = 1;
  }
  function rRect(x, y, w, h, r) {
    const rd = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + rd, y);
    ctx.arcTo(x + w, y, x + w, y + h, rd); ctx.arcTo(x + w, y + h, x, y + h, rd);
    ctx.arcTo(x, y + h, x, y, rd); ctx.arcTo(x, y, x + w, y, rd); ctx.closePath();
  }
  function wrap(txt, maxW) {
    const ws = String(txt || "").split(/\s+/).filter(Boolean), out = []; let cur = "";
    for (const w of ws) {
      const t = cur ? cur + " " + w : w;
      if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t;
    }
    if (cur) out.push(cur);
    return out;
  }
  function durTotal() {
    return voiceBuf ? voiceBuf.duration : scenes.length ? Math.max(8, Math.max(...scenes.map(s => +s.end || 0))) : 18;
  }

  // Scene Editor UI
  function renderScenes() {
    const box = el("sceneList");
    if (!scenes.length) { el("aiScenesCard").style.display = curMode === "ai" ? "block" : "none"; box.innerHTML = `<div class="hint">MP3 upload karke <strong>⚡ Generate SRT & Scenes</strong> dabao!</div>`; return; }
    el("aiScenesCard").style.display = "block";
    box.innerHTML = scenes.map((s, i) => `
      <div class="scene-card">
        <div class="scene-head"><span>🎬 Scene ${i + 1} (${(+s.start).toFixed(1)}s–${(+s.end).toFixed(1)}s)</span><button type="button" class="btn-soft" data-del="${i}">Delete</button></div>
        <input type="text" data-t="${i}" value="${String(s.title || "").replace(/"/g, "&quot;")}" placeholder="Scene headline">
        <label style="margin-top:8px;">Optional Photo for Scene ${i + 1} (auto 3D Zoom/Pan)</label>
        <input type="file" accept="image/*" data-ph="${i}">
        ${s.prompt ? `<div class="prompt-box"><strong>🎨 ChatGPT Prompt:</strong> ${s.prompt}<div style="margin-top:6px;"><button type="button" class="btn-soft" data-cp="${i}">📋 Copy Prompt</button></div></div>` : ""}
      </div>`).join("");
    box.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { scenes.splice(+b.dataset.del, 1); renderScenes(); });
    box.querySelectorAll("[data-t]").forEach(inp => inp.onchange = () => { scenes[+inp.dataset.t].title = inp.value; scenes[+inp.dataset.t].prompt = makePrompt(inp.value); });
    box.querySelectorAll("[data-ph]").forEach(inp => inp.onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      const img = new Image(); img.onload = () => { scenes[+inp.dataset.ph].img = img; drawFrame(scenes[+inp.dataset.ph].start + 0.1, false); };
      img.src = URL.createObjectURL(f);
    });
    box.querySelectorAll("[data-cp]").forEach(b => b.onclick = () => {
      navigator.clipboard.writeText(scenes[+b.dataset.cp].prompt || ""); b.textContent = "✅ Copied!";
      setTimeout(() => b.textContent = "📋 Copy Prompt", 1400);
    });
  }
  el("addSceneBtn").onclick = () => {
    const end = scenes.length ? +scenes[scenes.length - 1].end || 0 : 0;
    scenes.push({ start: end, end: end + 5, title: "New Scene", prompt: makePrompt("New Scene"), img: null });
    renderScenes();
  };

  // File Inputs
  async function ensureCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") await audioCtx.resume();
  }
  el("voiceInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    voiceFile = f; await ensureCtx();
    voiceBuf = await audioCtx.decodeAudioData(await f.arrayBuffer());
    el("voiceInfo").textContent = `✅ Loaded: ${f.name} (${voiceBuf.duration.toFixed(1)}s)`;
    el("statusMsg").textContent = "Ready! Ab ⚡ Generate SRT & Scenes ya 🚀 Create Video dabao.";
  };
  el("bgmInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    await ensureCtx(); bgmBuf = await audioCtx.decodeAudioData(await f.arrayBuffer());
    el("statusMsg").textContent = "✅ Background music added!";
  };
  el("logoInput").onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image(); img.onload = () => { logoImg = img; drawFrame(0.3, false); };
    img.src = URL.createObjectURL(f);
  };
  el("srtInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    el("srtText").value = await f.text(); srtCues = parseSRT(el("srtText").value);
  };
  el("srtText").oninput = () => { srtCues = parseSRT(el("srtText").value); };

  // AUTO GENERATE SRT & SCENES (With real 0% -> 100% progress bar!)
  el("genSrtBtn").onclick = async () => {
    const dur = durTotal();
    let pct = 5;
    setProg("srtProgWrap", "srtProgBar", "srtProgTxt", "srtProgPct", pct, "Analyzing audio & building scenes...");
    const timer = setInterval(() => { if (pct < 88) { pct += 4; setProg("srtProgWrap", "srtProgBar", "srtProgTxt", "srtProgPct", pct); } }, 180);

    try {
      const cfg = getCfg();
      // Real AI Audio-to-SRT + Scenes when API key exists
      if (curMode === "ai" && cfg.provider !== "none" && cfg.key) {
        const prompt = `Analyze the ${voiceFile && cfg.provider === "gemini" ? "attached audio" : "provided text"} (duration ~${dur.toFixed(1)}s).
Return strictly valid JSON with NO markdown fences:
{"srt":"complete accurate SRT subtitle text","scenes":[{"start":0,"end":4,"title":"short punchy visual headline","prompt":"vibrant 3D cinematic image prompt with NO text, NO logos, NO copyrighted characters"}]}
Existing text/SRT: ${el("srtText").value.trim() || "(transcribe accurately from audio)"}`;
        const txt = await callAI(prompt, cfg.provider === "gemini" && !!voiceFile);
        const data = JSON.parse(txt.replace(/```json|```/gi, "").trim());
        if (data.srt) { el("srtText").value = data.srt; srtCues = parseSRT(data.srt); }
        if (Array.isArray(data.scenes) && data.scenes.length) {
          scenes = data.scenes.map(s => ({ ...s, img: null }));
        }
        clearInterval(timer);
        setProg("srtProgWrap", "srtProgBar", "srtProgTxt", "srtProgPct", 100, `✅ AI created real SRT + ${scenes.length} scenes & prompts!`);
        renderScenes(); shuffleStyle(); return;
      }

      // Smart Local Fallback (Works instantly without any API key!)
      const existing = parseSRT(el("srtText").value);
      if (existing.length) {
        srtCues = existing;
        scenes = existing.map(c => ({ start: c.start, end: c.end, title: c.text.slice(0, 48), prompt: makePrompt(c.text), img: null }));
      } else {
        // Beat-based dynamic auto-scenes across audio duration
        const n = Math.max(3, Math.min(8, Math.round(dur / 5)));
        const step = dur / n;
        const head = el("headlineInput").value.trim() || el("brandTitle").value.trim() || "TEXTROFY STUDIO";
        scenes = Array.from({ length: n }, (_, i) => ({
          start: +(i * step).toFixed(1), end: +((i + 1) * step).toFixed(1),
          title: i === 0 ? head : i === n - 1 ? "FOLLOW & SHARE! 🔥" : `Scene ${i + 1}`,
          prompt: makePrompt(head), img: null
        }));
      }
      await new Promise(r => setTimeout(r, 450));
      clearInterval(timer);
      setProg("srtProgWrap", "srtProgBar", "srtProgTxt", "srtProgPct", 100,
        curMode === "ai" ? "ℹ️ No API key found — created smart local scenes! Add free Gemini key in ⚙️ Settings for real MP3→SRT." : `✅ Created ${scenes.length} fresh dynamic scenes!`);
      renderScenes(); shuffleStyle();
    } catch (err) {
      clearInterval(timer);
      setProg("srtProgWrap", "srtProgBar", "srtProgTxt", "srtProgPct", 100, `⚠️ ${err.message}`);
    }
  };

  // Draw Dynamic 3D-Look Frame
  function drawFrame(t, animate) {
    const W = cv.width, H = cv.height, isLand = W > H, u = Math.min(W, H) / 720;
    const dur = durTotal(), p = Math.min(1, t / Math.max(1, dur));
    ensureBg(); ctx.drawImage(bgCache, 0, 0);

    const active = scenes.find(s => t >= s.start && t <= s.end) || scenes[scenes.length - 1] || {
      start: 0, end: dur, title: el("headlineInput").value.trim() || el("brandTitle").value.trim() || "TEXTROFY STUDIO"
    };
    const sp = Math.max(0, Math.min(1, (t - active.start) / Math.max(0.5, active.end - active.start)));
    const ease = 1 - Math.pow(1 - Math.min(1, sp * 3.5), 3);

    // Optional uploaded scene photo (3D Ken Burns zoom/pan)
    if (active.img) {
      const z = 1.04 + 0.08 * sp, sc = Math.max(W / active.img.width, H / active.img.height) * z;
      const dw = active.img.width * sc, dh = active.img.height * sc;
      ctx.save(); ctx.globalAlpha = 0.52;
      ctx.drawImage(active.img, (W - dw) / 2 + Math.sin(t * 0.4) * 14, (H - dh) / 2, dw, dh);
      ctx.restore();
      const ov = ctx.createLinearGradient(0, 0, 0, H);
      ov.addColorStop(0, "rgba(0,0,0,0.55)"); ov.addColorStop(0.5, "rgba(0,0,0,0.35)"); ov.addColorStop(1, "rgba(0,0,0,0.8)");
      ctx.fillStyle = ov; ctx.fillRect(0, 0, W, H);
    }

    // Audio Beat Pulse
    let energy = 0.25;
    if (freqData && analyser && animate) {
      energy = freqData.slice(0, 8).reduce((a, b) => a + b, 0) / (8 * 255);
    }

    // Unique 3D Procedural Background Shapes (changes per seed!)
    ctx.save();
    ctx.translate(W / 2, H * 0.45);
    const pulse = 1 + energy * 0.16;
    ctx.scale(pulse, pulse);
    ctx.rotate(t * (geomStyle % 2 === 0 ? 0.3 : -0.35));
    ctx.strokeStyle = activePal.acc; ctx.globalAlpha = 0.22; ctx.lineWidth = 3 * u;
    if (geomStyle === 0) {
      ctx.beginPath(); ctx.arc(0, 0, 210 * u, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = activePal.acc2; ctx.setLineDash([20 * u, 16 * u]);
      ctx.beginPath(); ctx.arc(0, 0, 165 * u, 0, Math.PI * 2); ctx.stroke();
    } else if (geomStyle === 1) {
      ctx.strokeRect(-185 * u, -185 * u, 370 * u, 370 * u);
      ctx.rotate(0.785); ctx.strokeStyle = activePal.acc2; ctx.strokeRect(-155 * u, -155 * u, 310 * u, 310 * u);
    } else if (geomStyle === 2) {
      for (let k = 0; k < 3; k++) { ctx.rotate(2.09); ctx.beginPath(); ctx.moveTo(0, -210 * u); ctx.lineTo(180 * u, 105 * u); ctx.lineTo(-180 * u, 105 * u); ctx.closePath(); ctx.stroke(); }
    } else {
      for (let k = 0; k < 8; k++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(90 * u, 0); ctx.lineTo(240 * u, 0); ctx.stroke(); }
    }
    ctx.restore();

    // Floating Particles
    for (const pt of particles) {
      if (animate) { pt.y -= pt.s * (1 + energy); if (pt.y < 0) pt.y = 1; }
      ctx.fillStyle = pt.a ? activePal.acc : activePal.acc2; ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.arc(pt.x * W, pt.y * H, pt.r * u, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Top-left Brand Badge (Zero overlap!)
    const brand = el("brandTitle").value.trim();
    if (brand || logoImg) {
      ctx.save(); ctx.textAlign = "left";
      ctx.font = `800 ${Math.round(20 * u)}px system-ui,sans-serif`;
      const tw = brand ? ctx.measureText(brand).width : 0, ph = 46 * u;
      const pw = Math.min(W * 0.84, (logoImg ? 50 * u : 18 * u) + tw + 24 * u);
      ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.strokeStyle = activePal.acc; ctx.lineWidth = 1.5;
      rRect(W * 0.05, H * 0.035, pw, ph, ph / 2); ctx.fill(); ctx.stroke();
      let tx = W * 0.05 + 16 * u;
      if (logoImg) {
        const s = ph - 10 * u; ctx.save(); rRect(W * 0.05 + 5 * u, H * 0.035 + 5 * u, s, s, s * 0.3); ctx.clip();
        ctx.drawImage(logoImg, W * 0.05 + 5 * u, H * 0.035 + 5 * u, s, s); ctx.restore();
        tx = W * 0.05 + s + 14 * u;
      }
      if (brand) { ctx.fillStyle = activePal.acc; ctx.fillText(brand, tx, H * 0.035 + ph * 0.65); }
      ctx.restore();
    }

    // Center Kinetic Title Card (When no subtitle covers or stylized card)
    ctx.save(); ctx.textAlign = "center";
    ctx.translate(W / 2, H * 0.44 + (1 - ease) * 28 * u);
    ctx.globalAlpha = 0.25 + 0.75 * ease;
    if (logoImg && !active.img) {
      const s = 112 * u; ctx.save(); rRect(-s / 2, -165 * u, s, s, 26 * u); ctx.clip();
      ctx.drawImage(logoImg, -s / 2, -165 * u, s, s); ctx.restore();
    }
    ctx.font = `900 ${Math.round((isLand ? 44 : 40) * u)}px system-ui,sans-serif`;
    ctx.fillStyle = activePal.acc;
    wrap(active.title, W * 0.84).slice(0, 3).forEach((ln, i) => ctx.fillText(ln, 0, (-12 + i * 48) * u));
    ctx.restore();

    // Live Neon Audio Spectrum
    const bars = 26, bw = 8 * u, gap = 6 * u, sx = (W - bars * (bw + gap)) / 2, wy = H * (isLand ? 0.74 : 0.71);
    for (let i = 0; i < bars; i++) {
      const amp = (freqData && analyser && animate) ? (freqData[Math.min(freqData.length - 1, i)] || 22) / 255 : 0.25 + 0.45 * Math.abs(Math.sin(t * 4 + i * 0.5));
      const bh = Math.max(6 * u, amp * 54 * u);
      ctx.fillStyle = i % 2 === 0 ? activePal.acc : activePal.acc2;
      rRect(sx + i * (bw + gap), wy - bh / 2, bw, bh, bw / 2); ctx.fill();
    }

    // Subtle Moving Anti-Theft Watermark
    const wm = el("wmText").value.trim();
    if (wm) {
      ctx.save(); ctx.globalAlpha = 0.13; ctx.fillStyle = activePal.txt; ctx.textAlign = "center";
      ctx.font = `800 ${Math.round(22 * u)}px system-ui,sans-serif`;
      ctx.translate(W * 0.5 + Math.sin(t * 0.4) * W * 0.25, H * 0.5 + Math.cos(t * 0.3) * H * 0.26);
      ctx.rotate(-0.18); ctx.fillText(wm, 0, 0); ctx.restore();
    }

    // Progress Bar
    ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(0, H - 7 * u, W, 7 * u);
    ctx.fillStyle = activePal.acc; ctx.fillRect(0, H - 7 * u, W * p, 7 * u);

    // Subtitles (Exact SRT!)
    const cue = srtCues.find(c => t >= c.start && t <= c.end);
    if (cue) {
      ctx.save(); ctx.textAlign = "center"; ctx.font = `700 ${Math.round(24 * u)}px system-ui,sans-serif`;
      const ls = wrap(cue.text, W * 0.84), lh = 32 * u, bh = ls.length * lh + 20 * u, by = H - (isLand ? 58 : 96) * u - bh;
      ctx.fillStyle = "rgba(0,0,0,0.78)"; rRect(W * 0.06, by, W * 0.88, bh, 14 * u); ctx.fill();
      ctx.fillStyle = "#fff"; ls.forEach((ln, i) => ctx.fillText(ln, W / 2, by + 32 * u + i * lh));
      ctx.restore();
    }
  }

  async function run(record) {
    await ensureCtx(); resizeCanvas();
    if (!scenes.length) {
      const dur = durTotal();
      scenes = [{ start: 0, end: dur, title: el("headlineInput").value.trim() || el("brandTitle").value.trim() || "TEXTROFY STUDIO", img: null }];
    }
    srtCues = parseSRT(el("srtText").value);
    const dur = durTotal();
    el("exportBox").classList.remove("show");

    const dest = audioCtx.createMediaStreamDestination();
    const comp = audioCtx.createDynamicsCompressor();
    comp.connect(dest); comp.connect(audioCtx.destination);
    analyser = audioCtx.createAnalyser(); analyser.fftSize = 64;
    freqData = new Uint8Array(analyser.frequencyBinCount);

    const keep = audioCtx.createOscillator(), kg = audioCtx.createGain();
    kg.gain.value = 0.0001; keep.connect(kg); kg.connect(dest); keep.start(); nodes.push(keep);

    if (voiceBuf) {
      const vs = audioCtx.createBufferSource(); vs.buffer = voiceBuf;
      vs.connect(analyser); vs.connect(comp); vs.start(); nodes.push(vs);
    }
    if (bgmBuf) {
      const bs = audioCtx.createBufferSource(), bg = audioCtx.createGain();
      bg.gain.value = (Number(el("bgmVol").value) || 14) / 100;
      bs.buffer = bgmBuf; bs.loop = true; bs.connect(bg); bg.connect(comp); bs.start(); nodes.push(bs);
    }

    const chunks = [];
    if (record) {
      const q = Number(el("resQuality").value) || 720;
      const bps = q === 1080 ? 5200000 : q === 720 ? 3000000 : 1500000;
      const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
      const mime = MediaRecorder.isTypeSupported("video/mp4;codecs=avc1,mp4a.40.2") ? "video/mp4;codecs=avc1,mp4a.40.2" :
                   MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" :
                   MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus") ? "video/webm;codecs=vp8,opus" : "video/webm";
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bps });
      recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        const blob = new Blob(chunks, { type: mime });
        blobUrl = URL.createObjectURL(blob);
        const ext = mime.includes("mp4") ? "mp4" : "webm";
        el("outPreview").src = blobUrl;
        el("dlLink").href = blobUrl;
        el("dlLink").download = `textrofy-${q}p-${Date.now()}.${ext}`;
        el("dlLink").textContent = `⬇ Download ${q}p Video (.${ext.toUpperCase()})`;
        el("exportMeta").textContent = `${cv.width}×${cv.height} · ${(blob.size / 1048576).toFixed(2)} MB · Ready!`;
        el("exportBox").classList.add("show");
        setProg("renderProgWrap", "renderProgBar", "renderProgTxt", "renderProgPct", 100, "✅ Done! Tap Download below.");
      };
      recorder.start(300);
      setProg("renderProgWrap", "renderProgBar", "renderProgTxt", "renderProgPct", 0, `Rendering ${q}p...`);
    }

    isRunning = true; el("playBtn").disabled = true; el("renderBtn").disabled = true; el("stopBtn").disabled = false;
    const t0 = audioCtx.currentTime;
    function tick() {
      if (!isRunning) return;
      const elapsed = audioCtx.currentTime - t0;
      if (analyser && freqData) analyser.getByteFrequencyData(freqData);
      drawFrame(elapsed, true);
      if (record) setProg("renderProgWrap", "renderProgBar", "renderProgTxt", "renderProgPct", (elapsed / dur) * 100, `Rendering ${Math.min(dur, elapsed).toFixed(0)}s / ${dur.toFixed(0)}s`);
      if (elapsed >= dur) { stopAll(); return; }
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);
  }
  function stopAll() {
    isRunning = false; cancelAnimationFrame(rafId);
    nodes.forEach(n => { try { n.stop(); } catch (e) {} }); nodes = [];
    if (recorder && recorder.state !== "inactive") recorder.stop(); recorder = null;
    el("playBtn").disabled = false; el("renderBtn").disabled = false; el("stopBtn").disabled = true;
  }

  el("playBtn").onclick = () => run(false);
  el("renderBtn").onclick = () => run(true);
  el("stopBtn").onclick = stopAll;
  ["resQuality", "aspectRatio"].forEach(id => el(id).onchange = () => { resizeCanvas(); drawFrame(0.3, false); });

  loadCfg(); resizeCanvas(); drawFrame(0.3, false);
  if (location.hash === "#ai") setMode("ai");
  if (location.hash === "#settings") el("settingsModal").classList.add("open");
})();
