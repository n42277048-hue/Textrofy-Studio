(function () {
  const cv = document.getElementById("cv");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const el = id => document.getElementById(id);
  const statusEl = el("statusMsg");

  const THEMES = {
    cosmic:  { bg1: "#2d1661", bg2: "#120a29", bg3: "#06030f", acc: "#ffd24c", acc2: "#10b981", card: "rgba(18,12,42,0.88)", txt: "#ffffff" },
    cyber:   { bg1: "#4a044e", bg2: "#0f172a", bg3: "#020617", acc: "#38bdf8", acc2: "#f43f5e", card: "rgba(15,23,42,0.88)", txt: "#f8fafc" },
    luxury:  { bg1: "#332506", bg2: "#130e05", bg3: "#070502", acc: "#fbbf24", acc2: "#f59e0b", card: "rgba(22,17,8,0.92)", txt: "#fefce8" },
    emerald: { bg1: "#065f46", bg2: "#05261d", bg3: "#020d0a", acc: "#34d399", acc2: "#fde047", card: "rgba(5,36,27,0.88)", txt: "#ecfdf5" },
    clean:   { bg1: "#e0e7ff", bg2: "#f8fafc", bg3: "#e2e8f0", acc: "#4f46e5", acc2: "#059669", card: "rgba(255,255,255,0.94)", txt: "#0f172a" }
  };

  // Offscreen cached background for 5x smoother phone rendering
  const bgCache = document.createElement("canvas");
  let bgCacheKey = "";

  let audioCtx = null, voiceBuffer = null, voiceFileObj = null, bgmBuffer = null;
  let logoImg = null, srtCues = [], scenes = [];
  let isRunning = false, rafId = 0, recorder = null, activeNodes = [];
  let analyser = null, freqData = null, currentBlobUrl = "";

  const particles = Array.from({ length: 36 }, () => ({
    x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 3.5,
    s: 0.0007 + Math.random() * 0.0014, alt: Math.random() > 0.45
  }));
  const confetti = Array.from({ length: 42 }, () => ({
    x: Math.random(), y: Math.random() * -0.4, vy: 0.006 + Math.random() * 0.012,
    c: ["#ffd24c", "#10b981", "#38bdf8", "#f43f5e", "#a855f7"][Math.floor(Math.random() * 5)],
    sz: 6 + Math.random() * 8
  }));

  // --- Tabs ---
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".form-section").forEach(s => s.classList.remove("active"));
      btn.classList.add("active");
      el(btn.dataset.tab).classList.add("active");
    };
  });

  function switchTab(id) {
    document.querySelector(`.tab-btn[data-tab="${id}"]`).click();
  }

  // --- Resolution Scaling (480p / 720p / 1080p) ---
  function getCanvasDims() {
    const q = Number(el("resQuality").value) || 720;
    const r = el("aspectRatio").value;
    if (r === "16:9") return { W: Math.round(q * 16 / 9), H: q };
    if (r === "1:1") return { W: q, H: q };
    return { W: q, H: Math.round(q * 16 / 9) };
  }
  function applyCanvasSize() {
    const { W, H } = getCanvasDims();
    if (cv.width !== W || cv.height !== H) {
      cv.width = W; cv.height = H; bgCacheKey = "";
    }
  }
  function ensureBgCache(th) {
    const W = cv.width, H = cv.height, key = `${W}x${H}_${el("videoTheme").value}`;
    if (bgCacheKey === key) return;
    bgCacheKey = key;
    bgCache.width = W; bgCache.height = H;
    const c = bgCache.getContext("2d");
    const g = c.createRadialGradient(W * 0.5, H * 0.28, 10, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    g.addColorStop(0, th.bg1); g.addColorStop(0.55, th.bg2); g.addColorStop(1, th.bg3);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = th.acc2; c.globalAlpha = 0.09; c.lineWidth = Math.max(1, W * 0.002);
    for (let i = -6; i <= 6; i++) {
      c.beginPath(); c.moveTo(W * 0.5 + i * W * 0.06, H * 0.68); c.lineTo(W * 0.5 + i * W * 0.22, H); c.stroke();
    }
    for (let j = 0; j < 6; j++) {
      const y = H * 0.72 + j * H * 0.055;
      c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
    }
    c.globalAlpha = 1;
  }

  // --- Helpers ---
  function toSec(t) {
    const m = String(t || "").trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000 : 0;
  }
  function parseSRT(txt) {
    if (!txt || !txt.trim()) return [];
    return txt.trim().split(/\r?\n\r?\n/).map(b => {
      const lines = b.split(/\r?\n/);
      const idx = lines.findIndex(l => l.includes("-->"));
      if (idx === -1) return null;
      const [a, c] = lines[idx].split("-->");
      return { start: toSec(a), end: toSec(c), text: lines.slice(idx + 1).join(" ").trim() };
    }).filter(Boolean);
  }
  function rRect(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad); ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath();
  }
  function wrapLines(text, maxW) {
    const words = String(text || "").split(/\s+/).filter(Boolean), lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function makeImagePrompt(title, sub) {
    const topic = `${title} ${sub}`.trim().slice(0, 120) || "modern creative background";
    return `Create a cinematic 3D digital art background visually representing "${topic}", dramatic neon lighting, sleek depth of field, vibrant colors, high contrast, studio quality. Strictly NO text, NO letters, NO watermarks, NO logos, NO copyrighted characters.`;
  }
  function totalDuration() {
    if (voiceBuffer) return voiceBuffer.duration;
    if (scenes.length) return Math.max(5, Math.max(...scenes.map(s => Number(s.end) || 0)));
    return Math.max(5, Number(el("durationSec").value) || 20);
  }

  // --- Scene List UI ---
  function renderSceneList() {
    const box = el("sceneList");
    if (!scenes.length) {
      box.innerHTML = `<div class="info-note">Abhi koi scene nahi hai. Tab 1 se <strong>Build Scenes</strong> dabao ya upar <strong>Auto-Generate</strong> / <strong>+ Add Scene</strong> dabao.</div>`;
      return;
    }
    box.innerHTML = scenes.map((s, i) => `
      <div class="scene-card" data-idx="${i}">
        <div class="scene-head">
          <span>🎬 Scene ${i + 1} (${Number(s.start).toFixed(1)}s – ${Number(s.end).toFixed(1)}s)</span>
          <button type="button" class="mini-btn danger" data-del="${i}">Delete</button>
        </div>
        <div class="two-col">
          <div><label>Start (sec)</label><input type="number" step="0.5" data-f="start" data-i="${i}" value="${Number(s.start).toFixed(1)}"></div>
          <div><label>End (sec)</label><input type="number" step="0.5" data-f="end" data-i="${i}" value="${Number(s.end).toFixed(1)}"></div>
        </div>
        <label>Layout Style</label>
        <select data-f="layout" data-i="${i}">
          <option value="hook" ${s.layout === "hook" ? "selected" : ""}>🔥 3D Hook Intro</option>
          <option value="quiz" ${s.layout === "quiz" ? "selected" : ""}>🎯 Question + Options + Timer</option>
          <option value="reveal" ${s.layout === "reveal" ? "selected" : ""}>🎉 Reveal + Confetti Burst</option>
          <option value="story" ${s.layout === "story" ? "selected" : ""}>📖 Story / Fact Spotlight</option>
          <option value="wave" ${s.layout === "wave" ? "selected" : ""}>🎙️ Podcast Audio Spectrum</option>
          <option value="cta" ${s.layout === "cta" ? "selected" : ""}>🔗 Closing CTA Finale</option>
        </select>
        <label>Headline / Title</label>
        <input type="text" data-f="title" data-i="${i}" value="${(s.title || "").replace(/"/g, "&quot;")}">
        <label>Subtitle / Details (Options '|' se alag karo)</label>
        <textarea rows="2" data-f="body" data-i="${i}">${s.body || ""}</textarea>
        <label>Scene Photo (Optional — auto 3D Zoom/Pan)</label>
        <input type="file" accept="image/*" data-photo="${i}">
        ${s.prompt ? `
          <div class="scene-prompt-box">
            <strong>🎨 ChatGPT Photo Prompt:</strong><br>${s.prompt}
            <div style="margin-top:6px;"><button type="button" class="mini-btn" data-copy="${i}">📋 Copy Prompt</button></div>
          </div>` : ""}
      </div>`).join("");

    box.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
      scenes.splice(+b.dataset.del, 1); renderSceneList(); drawFrame(0.1, false);
    });
    box.querySelectorAll("[data-f]").forEach(inp => {
      inp.onchange = () => {
        const i = +inp.dataset.i, f = inp.dataset.f;
        scenes[i][f] = (f === "start" || f === "end") ? Number(inp.value) || 0 : inp.value;
        if (f === "title" || f === "body") scenes[i].prompt = makeImagePrompt(scenes[i].title, scenes[i].body);
        drawFrame(scenes[i].start + 0.1, false);
      };
    });
    box.querySelectorAll("[data-photo]").forEach(inp => inp.onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => { scenes[+inp.dataset.photo].img = img; statusEl.textContent = `✅ Scene ${+inp.dataset.photo + 1} photo added!`; drawFrame(scenes[+inp.dataset.photo].start + 0.1, false); };
      img.src = URL.createObjectURL(f);
    });
    box.querySelectorAll("[data-copy]").forEach(b => b.onclick = () => {
      navigator.clipboard.writeText(scenes[+b.dataset.copy].prompt || "");
      b.textContent = "✅ Copied!"; setTimeout(() => b.textContent = "📋 Copy Prompt", 1400);
    });
  }

  // --- Option 1: Build Scenes from Quick Form ---
  function buildFromQuick() {
    const mode = el("quickMode").value;
    const dur = voiceBuffer ? voiceBuffer.duration : (Number(el("durationSec").value) || 20);
    const hook = el("hookText").value.trim();
    const q = el("qText").value.trim();
    const opts = [el("optA").value, el("optB").value, el("optC").value, el("optD").value].map(x => x.trim()).filter(Boolean);
    const ans = el("ansOpt").value;
    const cta = el("ctaText").value.trim();

    const draft = [];
    if (mode === "podcast") {
      draft.push({ layout: "wave", title: hook || el("brandTitle").value || "NOW PLAYING", body: q || "" });
      if (cta) draft.push({ layout: "cta", title: cta, body: el("brandTitle").value || "" });
    } else {
      if (hook) draft.push({ layout: "hook", title: hook, body: q ? "" : (el("brandTitle").value || "") });
      if (q || opts.length) {
        draft.push({
          layout: mode === "quiz" ? "quiz" : "story",
          title: q || hook || "Highlight",
          body: opts.map((o, i) => mode === "quiz" ? `${"ABCD"[i]}) ${o}` : o).join(" | ")
        });
      }
      if (mode === "quiz" && ans) {
        const val = el("opt" + ans) ? el("opt" + ans).value.trim() : "";
        draft.push({ layout: "reveal", title: `ANSWER: ${ans}`, body: val || "Check full explanation!" });
      }
      if (cta) draft.push({ layout: "cta", title: cta, body: el("brandTitle").value || "" });
    }

    if (!draft.length) {
      statusEl.textContent = "⚠️ Kam se kam Hook, Topic ya CTA likho — ya 'Load Demo Example' dabao.";
      return;
    }
    const step = dur / draft.length;
    scenes = draft.map((d, i) => ({
      ...d, start: +(i * step).toFixed(1), end: +((i + 1) * step).toFixed(1),
      img: null, prompt: makeImagePrompt(d.title, d.body)
    }));
    renderSceneList();
    drawFrame(0.2, false);
    statusEl.textContent = `✅ ${scenes.length} smooth scenes ready (${dur.toFixed(1)}s)! Preview dabao ya Tab 2 mein customize karo.`;
  }

  el("buildQuickBtn").onclick = () => { buildFromQuick(); switchTab("tabDirector"); };
  el("sampleBtn").onclick = () => {
    el("brandTitle").value = "Textrofy Studio";
    el("quickMode").value = "quiz";
    el("hookText").value = "Can You Beat This 3-Second Challenge? 🔥";
    el("qText").value = "Which planet is known as the Red Planet in our solar system?";
    el("optA").value = "Venus"; el("optB").value = "Mars";
    el("optC").value = "Jupiter"; el("optD").value = "Saturn";
    el("ansOpt").value = "B";
    el("ctaText").value = "LINK IN BIO & PINNED COMMENT!";
    buildFromQuick();
  };

  el("addSceneBtn").onclick = () => {
    const lastEnd = scenes.length ? Number(scenes[scenes.length - 1].end) || 0 : 0;
    scenes.push({ start: lastEnd, end: lastEnd + 5, layout: "story", title: "New Scene", body: "Add your details here", img: null, prompt: makeImagePrompt("New Scene", "") });
    renderSceneList();
  };

  // --- Local API Key Manager (100% localStorage) ---
  function loadApiCfg() {
    try {
      const c = JSON.parse(localStorage.getItem("tx_ai_cfg") || "{}");
      if (c.provider) el("apiProvider").value = c.provider;
      if (c.preset) el("apiModelSelect").value = c.preset;
      if (c.custom) el("apiCustomModel").value = c.custom;
      if (c.key) el("apiKeyInput").value = c.key;
    } catch (e) {}
  }
  function getApiCfg() {
    const provider = el("apiProvider").value;
    const key = el("apiKeyInput").value.trim();
    const model = el("apiCustomModel").value.trim() || el("apiModelSelect").value;
    return { provider, key, model };
  }
  el("saveApiBtn").onclick = () => {
    localStorage.setItem("tx_ai_cfg", JSON.stringify({
      provider: el("apiProvider").value, preset: el("apiModelSelect").value,
      custom: el("apiCustomModel").value.trim(), key: el("apiKeyInput").value.trim()
    }));
    el("apiStatus").textContent = "✅ Saved locally in your browser!";
  };
  el("clearApiBtn").onclick = () => {
    localStorage.removeItem("tx_ai_cfg"); el("apiKeyInput").value = ""; el("apiProvider").value = "none";
    el("apiStatus").textContent = "🗑 Cleared from browser.";
  };

  async function callAI(prompt, includeAudio) {
    const { provider, key, model } = getApiCfg();
    if (provider === "none" || !key) throw new Error("NO_KEY");
    if (provider === "gemini") {
      const parts = [{ text: prompt }];
      if (includeAudio && voiceFileObj) {
        if (voiceFileObj.size > 14 * 1024 * 1024) throw new Error("Audio >14MB too large for inline API.");
        const b64 = await new Promise((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result.split(",")[1]);
          fr.onerror = rej;
          fr.readAsDataURL(voiceFileObj);
        });
        parts.unshift({ inline_data: { mime_type: voiceFileObj.type || "audio/mp3", data: b64 } });
      }
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts }] })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message || "Gemini API error");
      return j.candidates?.[0]?.content?.parts?.[0]?.text || "";
    } else {
      const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
        body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message || "OpenRouter API error");
      return j.choices?.[0]?.message?.content || "";
    }
  }

  el("testApiBtn").onclick = async () => {
    el("apiStatus").textContent = "Testing connection...";
    try {
      const txt = await callAI("Reply with strictly: OK", false);
      el("apiStatus").textContent = `✅ Connected! Response: ${txt.slice(0, 40)}`;
    } catch (err) {
      el("apiStatus").textContent = `❌ ${err.message === "NO_KEY" ? "Select provider and paste API key first." : err.message}`;
    }
  };

  // --- Option 2: Smart / AI Auto-Generate Scenes (Audio/SRT -> Scenes + Prompts) ---
  el("aiGenerateBtn").onclick = async () => {
    const dur = totalDuration();
    const rawSrt = el("srtText").value.trim();
    const cfg = getApiCfg();

    // Try AI Mode if user configured a key
    if (cfg.provider !== "none" && cfg.key) {
      statusEl.textContent = "🤖 AI analyzing your audio/SRT into scenes + image prompts...";
      try {
        const prompt = `Analyze the provided ${voiceFileObj && cfg.provider === "gemini" ? "voiceover audio" : "SRT/script text"} (duration ~${dur.toFixed(1)}s).
Return ONLY valid JSON (no markdown fences) matching this schema:
{"srt":"exact SRT subtitle string","scenes":[{"start":0,"end":4,"layout":"hook|quiz|reveal|story|wave|cta","title":"short punchy headline","body":"short detail or options separated by |","prompt":"detailed 3D cinematic image prompt with NO text and NO copyrighted characters"}]}
Source text: ${rawSrt || "(transcribe from attached audio)"}`;
        const reply = await callAI(prompt, cfg.provider === "gemini" && !!voiceFileObj);
        const clean = reply.replace(/```json|```/gi, "").trim();
        const data = JSON.parse(clean);
        if (data.srt) { el("srtText").value = data.srt; srtCues = parseSRT(data.srt); }
        if (Array.isArray(data.scenes) && data.scenes.length) {
          scenes = data.scenes.map(s => ({ ...s, img: null }));
          renderSceneList(); drawFrame(0.2, false);
          statusEl.textContent = `✅ AI built ${scenes.length} synced scenes + ChatGPT prompts!`;
          return;
        }
      } catch (err) {
        statusEl.textContent = `⚠️ AI fallback to Offline Mode (${err.message})`;
      }
    }

    // Offline Smart Mode (zero key needed!)
    const cues = parseSRT(rawSrt);
    if (cues.length) {
      srtCues = cues;
      scenes = cues.map((c, i) => ({
        start: c.start, end: c.end,
        layout: i === 0 ? "hook" : i === cues.length - 1 ? "cta" : "story",
        title: c.text.length > 44 ? c.text.slice(0, 42) + "..." : c.text,
        body: c.text.length > 44 ? c.text : "",
        img: null, prompt: makeImagePrompt(c.text, "")
      }));
      renderSceneList(); drawFrame(0.2, false);
      statusEl.textContent = `✅ Offline Smart Mode built ${scenes.length} SRT-synced scenes + image prompts!`;
    } else if (rawSrt) {
      el("autoSrtBtn").click();
      el("aiGenerateBtn").click();
    } else {
      buildFromQuick();
    }
  };

  // --- Audio & SRT Inputs ---
  async function ensureAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") await audioCtx.resume();
  }
  el("voiceInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    voiceFileObj = f; statusEl.textContent = "Loading voiceover...";
    await ensureAudio();
    voiceBuffer = await audioCtx.decodeAudioData(await f.arrayBuffer());
    el("durationSec").value = Math.ceil(voiceBuffer.duration);
    statusEl.textContent = `✅ Voiceover ready (${voiceBuffer.duration.toFixed(1)}s)! Tab 2 mein Auto-Generate dabao ya Preview karo.`;
  };
  el("bgmInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    await ensureAudio();
    bgmBuffer = await audioCtx.decodeAudioData(await f.arrayBuffer());
    statusEl.textContent = "✅ Background music loaded!";
  };
  el("logoInput").onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => { logoImg = img; drawFrame(0.2, false); statusEl.textContent = "✅ Logo loaded!"; };
    img.src = URL.createObjectURL(f);
  };
  el("srtInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    el("srtText").value = await f.text();
    srtCues = parseSRT(el("srtText").value);
    statusEl.textContent = `✅ SRT loaded (${srtCues.length} lines).`;
  };
  el("srtText").oninput = () => { srtCues = parseSRT(el("srtText").value); };

  el("autoSrtBtn").onclick = () => {
    const txt = el("srtText").value.trim() || `${el("hookText").value}\n${el("qText").value}\n${el("ctaText").value}`.trim();
    if (!txt) { statusEl.textContent = "⚠️ Pehle koi script text paste karo!"; return; }
    const parts = txt.split(/(?<=[.!?।])\s+|\r?\n+/).map(s => s.trim()).filter(Boolean);
    const dur = totalDuration(), step = dur / parts.length;
    const fmt = s => {
      const h = String(Math.floor(s / 3600)).padStart(2, "0");
      const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
      const sec = String(Math.floor(s % 60)).padStart(2, "0");
      const ms = String(Math.floor((s % 1) * 1000)).padStart(3, "0");
      return `${h}:${m}:${sec},${ms}`;
    };
    const out = parts.map((ln, i) => `${i + 1}\n${fmt(i * step)} --> ${fmt((i + 1) * step)}\n${ln}`).join("\n\n");
    el("srtText").value = out; srtCues = parseSRT(out);
    statusEl.textContent = `✅ Auto-SRT created (${parts.length} cues synced to ${dur.toFixed(1)}s)!`;
  };

  function playSfx(dest, type) {
    if (!audioCtx || !el("sfxToggle").checked) return;
    const now = audioCtx.currentTime;
    const g = audioCtx.createGain();
    g.connect(dest); g.connect(audioCtx.destination);
    const o = audioCtx.createOscillator();
    if (type === "tick") {
      o.type = "sine"; o.frequency.setValueAtTime(900, now);
      g.gain.setValueAtTime(0.05, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      o.connect(g); o.start(now); o.stop(now + 0.05);
    } else if (type === "ding") {
      o.type = "triangle"; o.frequency.setValueAtTime(784, now); o.frequency.setValueAtTime(1046, now + 0.08);
      g.gain.setValueAtTime(0.11, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      o.connect(g); o.start(now); o.stop(now + 0.42);
    } else {
      o.type = "sine"; o.frequency.setValueAtTime(240, now); o.frequency.exponentialRampToValueAtTime(70, now + 0.24);
      g.gain.setValueAtTime(0.08, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      o.connect(g); o.start(now); o.stop(now + 0.27);
    }
  }

  // --- Draw Engine (Optimized, Zero Drift, Dynamic 3D-style Graphics) ---
  function drawFrame(t, animate) {
    const W = cv.width, H = cv.height, isLand = W > H, scUnit = Math.min(W, H) / 720;
    const dur = totalDuration(), p = Math.min(1, t / Math.max(1, dur));
    const th = THEMES[el("videoTheme").value] || THEMES.cosmic;

    ensureBgCache(th);
    ctx.drawImage(bgCache, 0, 0);

    // Find Active Scene
    const active = scenes.find(s => t >= s.start && t <= s.end) || scenes[scenes.length - 1] || {
      start: 0, end: dur, layout: "hook", title: el("brandTitle").value || "TEXTROFY STUDIO", body: "Add text or audio to start creating!"
    };
    const sDur = Math.max(0.5, active.end - active.start);
    const sp = Math.max(0, Math.min(1, (t - active.start) / sDur));
    const ease = 1 - Math.pow(1 - Math.min(1, sp * 3.5), 3);

    // Optional Scene Photo (3D Ken Burns zoom/pan)
    if (active.img) {
      const zoom = 1.05 + 0.08 * sp;
      const scale = Math.max(W / active.img.width, H / active.img.height) * zoom;
      const dw = active.img.width * scale, dh = active.img.height * scale;
      ctx.save(); ctx.globalAlpha = 0.45;
      ctx.drawImage(active.img, (W - dw) / 2 + Math.sin(t * 0.4) * 16, (H - dh) / 2, dw, dh);
      ctx.restore();
      const ov = ctx.createLinearGradient(0, 0, 0, H);
      ov.addColorStop(0, "rgba(5,3,15,0.68)"); ov.addColorStop(0.5, "rgba(5,3,15,0.45)"); ov.addColorStop(1, "rgba(5,3,15,0.82)");
      ctx.fillStyle = ov; ctx.fillRect(0, 0, W, H);
    }

    // Dynamic Spotlight Sweep & 3D Rotating Wireframe Ring
    ctx.save();
    ctx.translate(W / 2, H * 0.44);
    ctx.rotate(t * 0.35);
    ctx.strokeStyle = th.acc; ctx.globalAlpha = 0.14; ctx.lineWidth = 2.5 * scUnit;
    ctx.strokeRect(-220 * scUnit, -220 * scUnit, 440 * scUnit, 440 * scUnit);
    ctx.rotate(0.785);
    ctx.strokeStyle = th.acc2;
    ctx.strokeRect(-185 * scUnit, -185 * scUnit, 370 * scUnit, 370 * scUnit);
    ctx.restore();

    // Floating Particles
    for (const pt of particles) {
      if (animate) { pt.y -= pt.s; if (pt.y < 0) pt.y = 1; }
      ctx.fillStyle = pt.alt ? th.acc : th.acc2; ctx.globalAlpha = 0.42;
      ctx.beginPath(); ctx.arc(pt.x * W, pt.y * H, pt.r * scUnit, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Top-left Brand Badge (No overlap!)
    const brand = el("brandTitle").value.trim();
    if (brand || logoImg) {
      ctx.save(); ctx.textAlign = "left";
      ctx.font = `800 ${Math.round(20 * scUnit)}px system-ui,sans-serif`;
      const tw = brand ? ctx.measureText(brand).width : 0;
      const ph = 46 * scUnit, pw = Math.min(W * 0.85, (logoImg ? 48 * scUnit : 16 * scUnit) + tw + 26 * scUnit);
      ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.strokeStyle = th.acc; ctx.lineWidth = 1.5;
      rRect(W * 0.045, H * 0.032, pw, ph, ph / 2); ctx.fill(); ctx.stroke();
      let tx = W * 0.045 + 16 * scUnit;
      if (logoImg) {
        const sz = ph - 10 * scUnit;
        ctx.save(); rRect(W * 0.045 + 5 * scUnit, H * 0.032 + 5 * scUnit, sz, sz, sz * 0.28); ctx.clip();
        ctx.drawImage(logoImg, W * 0.045 + 5 * scUnit, H * 0.032 + 5 * scUnit, sz, sz); ctx.restore();
        tx = W * 0.045 + sz + 14 * scUnit;
      }
      if (brand) {
        ctx.fillStyle = th.acc;
        ctx.fillText(brand, tx, H * 0.032 + ph * 0.65);
      }
      ctx.restore();
    }

    // Scene Content with Spring Easing
    const cx = W / 2, cy = H * 0.44;
    ctx.save();
    ctx.textAlign = "center";
    ctx.translate(cx, cy + (1 - ease) * 34 * scUnit);
    ctx.globalAlpha = 0.2 + 0.8 * ease;

    if (active.layout === "hook") {
      ctx.strokeStyle = th.acc2; ctx.lineWidth = 4 * scUnit;
      ctx.beginPath(); ctx.arc(0, -110 * scUnit, 64 * scUnit, 0, Math.PI * 2); ctx.stroke();
      ctx.font = `${Math.round(64 * scUnit)}px sans-serif`; ctx.fillText("🔥", 0, -88 * scUnit);
      ctx.fillStyle = th.acc;
      ctx.font = `900 ${Math.round((isLand ? 46 : 42) * scUnit)}px system-ui,sans-serif`;
      wrapLines(active.title, W * 0.84).forEach((ln, i) => ctx.fillText(ln, 0, (12 + i * 50) * scUnit));
      if (active.body) {
        ctx.fillStyle = th.txt; ctx.font = `600 ${Math.round(24 * scUnit)}px system-ui,sans-serif`;
        wrapLines(active.body, W * 0.8).forEach((ln, i) => ctx.fillText(ln, 0, (120 + i * 32) * scUnit));
      }
    } else if (active.layout === "quiz") {
      const cw = isLand ? W * 0.78 : W * 0.88, ch = (isLand ? 330 : 410) * scUnit;
      ctx.fillStyle = th.card; ctx.strokeStyle = th.acc2; ctx.lineWidth = 3 * scUnit;
      rRect(-cw / 2, -ch / 2, cw, ch, 22 * scUnit); ctx.fill(); ctx.stroke();
      ctx.fillStyle = th.txt; ctx.font = `800 ${Math.round(26 * scUnit)}px system-ui,sans-serif`;
      const qL = wrapLines(active.title, cw - 50 * scUnit);
      qL.forEach((ln, i) => ctx.fillText(ln, 0, -ch / 2 + (54 + i * 34) * scUnit));
      const items = (active.body || "").split("|").map(x => x.trim()).filter(Boolean).slice(0, 4);
      const cols = ["#7c3aed", "#0284c7", "#db2777", "#d97706"];
      const sy = -ch / 2 + (68 + qL.length * 34) * scUnit;
      items.forEach((op, i) => {
        if (sp < i * 0.08) return;
        const bw = isLand ? (cw - 80 * scUnit) / 2 : cw - 56 * scUnit;
        const bh = 48 * scUnit;
        const bx = isLand ? (i % 2 === 0 ? -cw / 2 + 28 * scUnit : 12 * scUnit) : -bw / 2;
        const by = isLand ? sy + Math.floor(i / 2) * 60 * scUnit : sy + i * 58 * scUnit;
        ctx.fillStyle = cols[i % 4]; rRect(bx, by, bw, bh, 12 * scUnit); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.font = `700 ${Math.round(21 * scUnit)}px system-ui,sans-serif`;
        ctx.fillText(op, bx + bw / 2, by + 31 * scUnit);
      });
      // Circular Countdown Ring
      const ry = ch / 2 + 48 * scUnit;
      ctx.strokeStyle = "rgba(255,255,255,0.2)"; ctx.lineWidth = 6 * scUnit;
      ctx.beginPath(); ctx.arc(0, ry, 28 * scUnit, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = th.acc; ctx.beginPath();
      ctx.arc(0, ry, 28 * scUnit, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - sp)); ctx.stroke();
      ctx.fillStyle = th.txt; ctx.font = `800 ${Math.round(20 * scUnit)}px system-ui,sans-serif`;
      ctx.fillText(Math.max(1, Math.ceil(sDur * (1 - sp))) + "s", 0, ry + 7 * scUnit);
    } else if (active.layout === "reveal") {
      // Confetti burst
      confetti.forEach(cf => {
        if (animate) { cf.y += cf.vy; if (cf.y > 0.6) cf.y = -0.5; }
        ctx.fillStyle = cf.c; ctx.fillRect((cf.x - 0.5) * W, cf.y * H, cf.sz * scUnit, cf.sz * 0.6 * scUnit);
      });
      ctx.fillStyle = th.acc2; rRect(-220 * scUnit, -90 * scUnit, 440 * scUnit, 70 * scUnit, 35 * scUnit); ctx.fill();
      ctx.fillStyle = "#032116"; ctx.font = `900 ${Math.round(30 * scUnit)}px system-ui,sans-serif`;
      ctx.fillText("🎉 " + active.title, 0, -45 * scUnit);
      ctx.fillStyle = th.acc; ctx.font = `800 ${Math.round(38 * scUnit)}px system-ui,sans-serif`;
      wrapLines(active.body, W * 0.84).forEach((ln, i) => ctx.fillText(ln, 0, (42 + i * 44) * scUnit));
    } else if (active.layout === "wave") {
      ctx.strokeStyle = th.acc2; ctx.lineWidth = 4 * scUnit;
      ctx.beginPath(); ctx.arc(0, -70 * scUnit, 82 * scUnit, 0, Math.PI * 2); ctx.stroke();
      if (logoImg) {
        ctx.save(); ctx.beginPath(); ctx.arc(0, -70 * scUnit, 74 * scUnit, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(logoImg, -74 * scUnit, -144 * scUnit, 148 * scUnit, 148 * scUnit); ctx.restore();
      } else { ctx.font = `${Math.round(70 * scUnit)}px sans-serif`; ctx.fillText("🎙️", 0, -46 * scUnit); }
      ctx.fillStyle = th.acc; ctx.font = `900 ${Math.round(34 * scUnit)}px system-ui,sans-serif`;
      wrapLines(active.title, W * 0.84).forEach((ln, i) => ctx.fillText(ln, 0, (55 + i * 40) * scUnit));
      ctx.fillStyle = th.txt; ctx.font = `600 ${Math.round(22 * scUnit)}px system-ui,sans-serif`;
      wrapLines(active.body, W * 0.8).slice(0, 2).forEach((ln, i) => ctx.fillText(ln, 0, (125 + i * 30) * scUnit));
    } else if (active.layout === "cta") {
      if (logoImg) {
        const s = 120 * scUnit;
        ctx.save(); rRect(-s / 2, -160 * scUnit, s, s, 24 * scUnit); ctx.clip();
        ctx.drawImage(logoImg, -s / 2, -160 * scUnit, s, s); ctx.restore();
      } else { ctx.font = `${Math.round(86 * scUnit)}px sans-serif`; ctx.fillText("🏆", 0, -70 * scUnit); }
      ctx.fillStyle = th.acc2; rRect(-260 * scUnit, -10 * scUnit, 520 * scUnit, 64 * scUnit, 32 * scUnit); ctx.fill();
      ctx.fillStyle = "#042116"; ctx.font = `900 ${Math.round(24 * scUnit)}px system-ui,sans-serif`;
      ctx.fillText("🔗 " + (active.title || "LINK IN BIO!").slice(0, 32), 0, 30 * scUnit);
      ctx.fillStyle = th.acc; ctx.font = `${Math.round(38 * scUnit)}px sans-serif`;
      ctx.fillText("👇  👇  👇", 0, 115 * scUnit + (animate ? Math.sin(t * 7) * 9 * scUnit : 0));
    } else {
      // Story / Facts Spotlight
      const cw = isLand ? W * 0.76 : W * 0.86, ch = 260 * scUnit;
      ctx.fillStyle = th.card; ctx.strokeStyle = th.acc; ctx.lineWidth = 2.5 * scUnit;
      rRect(-cw / 2, -ch / 2, cw, ch, 22 * scUnit); ctx.fill(); ctx.stroke();
      ctx.fillStyle = th.acc; ctx.font = `900 ${Math.round(32 * scUnit)}px system-ui,sans-serif`;
      const tl = wrapLines(active.title, cw - 50 * scUnit);
      tl.forEach((ln, i) => ctx.fillText(ln, 0, (-40 + i * 38) * scUnit));
      if (active.body) {
        ctx.fillStyle = th.txt; ctx.font = `600 ${Math.round(22 * scUnit)}px system-ui,sans-serif`;
        wrapLines(active.body.replace(/\|/g, " · "), cw - 60 * scUnit).slice(0, 3)
          .forEach((ln, i) => ctx.fillText(ln, 0, (48 + i * 28) * scUnit));
      }
    }
    ctx.restore();

    // Live Audio Waveform Visualizer
    if (el("waveToggle").checked) {
      const bars = 26, bw = 8 * scUnit, gap = 6 * scUnit, sx = (W - bars * (bw + gap)) / 2;
      const wy = H * (isLand ? 0.76 : 0.73);
      for (let i = 0; i < bars; i++) {
        const amp = (freqData && analyser && animate) ? (freqData[Math.min(freqData.length - 1, i)] || 18) / 255 : (0.2 + 0.45 * Math.abs(Math.sin(t * 4.5 + i * 0.5)));
        const bh = Math.max(6 * scUnit, amp * 46 * scUnit);
        ctx.fillStyle = i % 2 === 0 ? th.acc : th.acc2;
        rRect(sx + i * (bw + gap), wy - bh / 2, bw, bh, bw / 2); ctx.fill();
      }
    }

    // Moving Subtle Anti-Theft Ghost Watermark
    const wm = el("wmText").value.trim();
    if (wm) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(0.35, (Number(el("wmOpacity").value) || 12) / 100));
      ctx.font = `800 ${Math.round(22 * scUnit)}px system-ui,sans-serif`;
      ctx.fillStyle = th.txt; ctx.textAlign = "center";
      ctx.translate(W * 0.5 + Math.sin(t * 0.42) * W * 0.25, H * 0.5 + Math.cos(t * 0.31) * H * 0.26);
      ctx.rotate(-0.18); ctx.fillText(wm, 0, 0);
      ctx.restore();
    }

    // Progress Bar
    ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fillRect(0, H - 6 * scUnit, W, 6 * scUnit);
    ctx.fillStyle = th.acc; ctx.fillRect(0, H - 6 * scUnit, W * p, 6 * scUnit);

    // Exact SRT Subtitles
    if (el("showSub").checked && srtCues.length) {
      const cue = srtCues.find(c => t >= c.start && t <= c.end);
      if (cue) {
        ctx.save(); ctx.textAlign = "center";
        ctx.font = `700 ${Math.round(23 * scUnit)}px system-ui,sans-serif`;
        const lines = wrapLines(cue.text, W * 0.84);
        const lh = 30 * scUnit, bh = lines.length * lh + 20 * scUnit;
        const pos = el("subPos").value;
        const by = pos === "top" ? H * 0.13 : pos === "mid" ? H * 0.72 : H - (isLand ? 58 : 96) * scUnit - bh;
        ctx.fillStyle = "rgba(0,0,0,0.78)";
        rRect(W * 0.06, by, W * 0.88, bh, 14 * scUnit); ctx.fill();
        ctx.fillStyle = "#ffffff";
        lines.forEach((ln, i) => ctx.fillText(ln, W / 2, by + 30 * scUnit + i * lh));
        ctx.restore();
      }
    }
  }

  // --- Audio-Clock Locked Playback & Guaranteed Download Export ---
  async function runStudio(record) {
    await ensureAudio();
    applyCanvasSize();
    if (!scenes.length) buildFromQuick();
    srtCues = parseSRT(el("srtText").value);
    const dur = totalDuration();

    // Hide old download box while rendering
    el("exportBox").classList.remove("show");

    const dest = audioCtx.createMediaStreamDestination();
    const comp = audioCtx.createDynamicsCompressor();
    comp.connect(dest); comp.connect(audioCtx.destination);

    analyser = audioCtx.createAnalyser(); analyser.fftSize = 64;
    freqData = new Uint8Array(analyser.frequencyBinCount);

    // Silent keep-alive track so stream always carries audio cleanly
    const keepOsc = audioCtx.createOscillator(), keepG = audioCtx.createGain();
    keepG.gain.value = 0.0001; keepOsc.connect(keepG); keepG.connect(dest); keepOsc.start();
    activeNodes.push(keepOsc);

    if (voiceBuffer) {
      const vs = audioCtx.createBufferSource(), vg = audioCtx.createGain();
      vg.gain.value = (Number(el("voiceVol").value) || 100) / 100;
      vs.buffer = voiceBuffer; vs.connect(vg); vg.connect(analyser); vg.connect(comp);
      vs.start(); activeNodes.push(vs);
    }
    if (bgmBuffer) {
      const bs = audioCtx.createBufferSource(), bg = audioCtx.createGain();
      bg.gain.value = (Number(el("bgmVol").value) || 14) / 100;
      bs.buffer = bgmBuffer; bs.loop = true; bs.connect(bg); bg.connect(comp);
      bs.start(); activeNodes.push(bs);
    }

    const chunks = [];
    if (record) {
      const q = Number(el("resQuality").value) || 720;
      const bps = q === 1080 ? 5500000 : q === 720 ? 3200000 : 1600000;
      const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
      const mime = MediaRecorder.isTypeSupported("video/mp4;codecs=avc1,mp4a.40.2") ? "video/mp4;codecs=avc1,mp4a.40.2" :
                   MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" :
                   MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus") ? "video/webm;codecs=vp8,opus" : "video/webm";
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bps });
      recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = () => {
        if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
        const blob = new Blob(chunks, { type: mime });
        currentBlobUrl = URL.createObjectURL(blob);
        const ext = mime.includes("mp4") ? "mp4" : "webm";
        const fname = `textrofy-${q}p-${Date.now()}.${ext}`;
        el("outPreview").src = currentBlobUrl;
        el("dlLink").href = currentBlobUrl;
        el("dlLink").download = fname;
        el("dlLink").textContent = `⬇ Download ${q}p Video (.${ext.toUpperCase()})`;
        el("exportMeta").textContent = `Quality: ${cv.width}×${cv.height} · Size: ${(blob.size / 1048576).toFixed(2)} MB · Ready!`;
        el("exportBox").classList.add("show");
        statusEl.textContent = `✅ Render complete! Neeche yellow Download button dabao.`;
      };
      recorder.start(300);
      statusEl.textContent = `🔴 Rendering ${q}p (${dur.toFixed(0)}s)... Screen band mat karna.`;
    } else {
      statusEl.textContent = "▶ Smooth audio-locked preview playing...";
    }

    isRunning = true;
    el("playBtn").disabled = true; el("recBtn").disabled = true; el("stopBtn").disabled = false;

    const startCtx = audioCtx.currentTime;
    let lastSceneIdx = -1, lastTick = -1;
    playSfx(comp, "whoosh");

    function tick() {
      if (!isRunning) return;
      const elapsed = audioCtx.currentTime - startCtx;
      if (analyser && freqData) analyser.getByteFrequencyData(freqData);
      const sIdx = scenes.findIndex(s => elapsed >= s.start && elapsed <= s.end);
      if (sIdx !== -1 && sIdx !== lastSceneIdx) {
        if (lastSceneIdx !== -1) playSfx(comp, scenes[sIdx].layout === "reveal" || scenes[sIdx].layout === "cta" ? "ding" : "whoosh");
        lastSceneIdx = sIdx;
      }
      if (sIdx !== -1 && scenes[sIdx].layout === "quiz") {
        const sec = Math.floor(elapsed);
        if (sec !== lastTick) { playSfx(comp, "tick"); lastTick = sec; }
      }
      drawFrame(elapsed, true);
      if (elapsed >= dur) { stopAll(); return; }
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);
  }

  function stopAll() {
    isRunning = false;
    cancelAnimationFrame(rafId);
    activeNodes.forEach(n => { try { n.stop(); } catch (e) {} });
    activeNodes = [];
    if (recorder && recorder.state !== "inactive") recorder.stop();
    recorder = null;
    el("playBtn").disabled = false; el("recBtn").disabled = false; el("stopBtn").disabled = true;
  }

  el("playBtn").onclick = () => runStudio(false);
  el("recBtn").onclick = () => runStudio(true);
  el("stopBtn").onclick = stopAll;
  ["resQuality", "aspectRatio", "videoTheme"].forEach(id => {
    el(id).onchange = () => { applyCanvasSize(); drawFrame(0.2, false); };
  });

  loadApiCfg();
  applyCanvasSize();
  renderSceneList();
  drawFrame(0.2, false);
})();
