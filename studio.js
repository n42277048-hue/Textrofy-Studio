(function () {
  const cv = document.getElementById("cv");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const statusEl = document.getElementById("statusMsg");

  const THEMES = {
    cosmic: { bg1: "#291554", bg2: "#120a27", bg3: "#06030f", acc: "#ffd24c", acc2: "#10b981", card: "rgba(18,12,38,0.86)", txt: "#ffffff" },
    cyber:  { bg1: "#3b0764", bg2: "#0f172a", bg3: "#020617", acc: "#38bdf8", acc2: "#f43f5e", card: "rgba(15,23,42,0.88)", txt: "#f8fafc" },
    luxury: { bg1: "#2c2208", bg2: "#120f08", bg3: "#070604", acc: "#fbbf24", acc2: "#f59e0b", card: "rgba(20,17,10,0.9)", txt: "#fefce8" },
    emerald:{ bg1: "#064e3b", bg2: "#06211a", bg3: "#020c09", acc: "#34d399", acc2: "#a7f3d0", card: "rgba(6,33,26,0.88)", txt: "#ecfdf5" },
    clean:  { bg1: "#e0e7ff", bg2: "#f8fafc", bg3: "#eef2ff", acc: "#4f46e5", acc2: "#059669", card: "rgba(255,255,255,0.92)", txt: "#0f172a" }
  };

  let audioCtx = null, voiceBuffer = null, bgmBuffer = null;
  let logoImg = null, scenePhotos = [null, null, null, null], srtCues = [];
  let isRunning = false, rafId = 0, recorder = null;
  let activeNodes = [], analyser = null, freqData = null;

  const particles = Array.from({ length: 50 }, () => ({
    x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 3.5,
    s: 0.0005 + Math.random() * 0.0012, alt: Math.random() > 0.45
  }));

  const el = id => document.getElementById(id);

  // Tabs
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".form-section").forEach(s => s.classList.remove("active"));
      btn.classList.add("active");
      el(btn.dataset.tab).classList.add("active");
    };
  });

  // Helpers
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
    const words = String(text || "").split(/\s+/), lines = [];
    let cur = "";
    for (const w of words) {
      if (!w) continue;
      const test = cur ? cur + " " + w : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function drawCoverPhoto(img, t, sceneIdx) {
    if (!img) return;
    const W = cv.width, H = cv.height;
    const zoom = 1.04 + 0.06 * Math.sin(t * 0.45 + sceneIdx);
    const panX = Math.sin(t * 0.3 + sceneIdx) * 18;
    const scale = Math.max(W / img.width, H / img.height) * zoom;
    const dw = img.width * scale, dh = img.height * scale;
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.drawImage(img, (W - dw) / 2 + panX, (H - dh) / 2, dw, dh);
    ctx.restore();
    // Dark contrast overlay so text stays crisp
    const ov = ctx.createLinearGradient(0, 0, 0, H);
    ov.addColorStop(0, "rgba(5,3,15,0.65)");
    ov.addColorStop(0.5, "rgba(5,3,15,0.45)");
    ov.addColorStop(1, "rgba(5,3,15,0.82)");
    ctx.fillStyle = ov;
    ctx.fillRect(0, 0, W, H);
  }

  // Presets
  function loadPreset(type) {
    el("videoMode").value = type;
    if (type === "quiz") {
      el("brandTitle").value = "TEXTROFY QUIZ";
      el("hookText").value = "ONLY TRUE FANS GET 7/7! 😱";
      el("qText").value = "Iron Man (2008) se pehle Robert Downey Jr. ne 2005 mein kis role ke liye meeting ki thi?";
      el("optA").value = "Doctor Doom"; el("optB").value = "Reed Richards";
      el("optC").value = "Johnny Storm"; el("optD").value = "Silver Surfer";
      el("ansOpt").value = "A";
      el("teaserLines").value = "💰 Day-1 Box Office Record\n🧩 Emoji Decode Challenge\n💎 Secret MCU History";
      el("ctaText").value = "LINK IN BIO & PINNED COMMENT!";
    } else if (type === "promo") {
      el("brandTitle").value = "TEXTROFY STUDIO";
      el("hookText").value = "LAUNCH YOUR BRAND FASTER 🚀";
      el("qText").value = "Create Studio-Quality Reels, YouTube Promos & Story Videos in Minutes";
      el("optA").value = "⚡ Zero Watermark Export"; el("optB").value = "🎙️ AI Voice & SRT Sync";
      el("optC").value = "🎨 3D Motion Themes"; el("optD").value = "📱 9:16 + 16:9 + 1:1";
      el("teaserLines").value = "100% Free Browser Studio\nCustom Brand Logo & Photos\nReady for Creators";
      el("ctaText").value = "TRY TEXTROFY STUDIO TODAY!";
    } else if (type === "story") {
      el("brandTitle").value = "TEXTROFY FACTS";
      el("hookText").value = "3 UNBELIEVABLE FACTS 🤯";
      el("qText").value = "Har roz naye trending facts aur kahaniyan jo aapne pehle kabhi nahi suni hongi!";
      el("optA").value = "Fact #1: Space & Science"; el("optB").value = "Fact #2: Hidden History";
      el("optC").value = "Fact #3: Cinema Secrets"; el("optD").value = "Bonus Twist at the End!";
      el("teaserLines").value = "Watch Till The End 👀\nShare With a Friend\nFollow for Daily Stories";
      el("ctaText").value = "FOLLOW & CHECK LINK IN BIO!";
    } else {
      el("brandTitle").value = "TEXTROFY PODCAST";
      el("hookText").value = "DEEP TALK HIGHLIGHTS 🎙️";
      el("qText").value = "Success, Consistency & Creator Growth Mindset — Episode Highlights";
      el("optA").value = "Consistency Beats Talent"; el("optB").value = "Build Your Own Brand";
      el("optC").value = "Stay Original Always"; el("optD").value = "Start Today, Improve Daily";
      el("teaserLines").value = "Listen With Headphones 🎧\nFull Episode Out Now\nDrop Your Thoughts Below";
      el("ctaText").value = "SUBSCRIBE FOR MORE CLIPS!";
    }
    srtCues = parseSRT(el("srtText").value);
    drawFrame(0.4, Number(el("durationSec").value) || 20, true);
  }

  // Event Listeners
  el("presetQuiz").onclick = () => loadPreset("quiz");
  el("presetPromo").onclick = () => loadPreset("promo");
  el("presetStory").onclick = () => loadPreset("story");
  el("presetPodcast").onclick = () => loadPreset("podcast");

  el("autoSrtBtn").onclick = () => {
    const dur = voiceBuffer ? voiceBuffer.duration : (Number(el("durationSec").value) || 20);
    const lines = [
      el("hookText").value || "Welcome!",
      el("qText").value || "Check this out!",
      [el("optA").value, el("optB").value, el("optC").value, el("optD").value].filter(Boolean).join(" · "),
      el("ctaText").value || "Link in Bio!"
    ].filter(Boolean);
    const step = dur / lines.length;
    const fmt = s => {
      const h = String(Math.floor(s / 3600)).padStart(2, "0");
      const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
      const sec = String(Math.floor(s % 60)).padStart(2, "0");
      const ms = String(Math.floor((s % 1) * 1000)).padStart(3, "0");
      return `${h}:${m}:${sec},${ms}`;
    };
    const out = lines.map((txt, i) => `${i + 1}\n${fmt(i * step)} --> ${fmt((i + 1) * step)}\n${txt}`).join("\n\n");
    el("srtText").value = out;
    srtCues = parseSRT(out);
    statusEl.textContent = `✅ Auto-SRT ready (${lines.length} synced lines)!`;
  };

  el("srtText").oninput = () => { srtCues = parseSRT(el("srtText").value); };
  el("srtInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const t = await f.text();
    el("srtText").value = t;
    srtCues = parseSRT(t);
    statusEl.textContent = `✅ SRT loaded (${srtCues.length} lines).`;
  };

  el("logoInput").onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => { logoImg = img; drawFrame(0.4, 20, true); statusEl.textContent = "✅ Logo loaded!"; };
    img.src = URL.createObjectURL(f);
  };

  ["scenePhoto1", "scenePhoto2", "scenePhoto3", "scenePhoto4"].forEach((id, idx) => {
    el(id).onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => { scenePhotos[idx] = img; drawFrame(0.4, 20, true); statusEl.textContent = `✅ Scene ${idx + 1} photo loaded!`; };
      img.src = URL.createObjectURL(f);
    };
  });

  async function ensureAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") await audioCtx.resume();
  }

  el("voiceInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    statusEl.textContent = "Loading voiceover...";
    await ensureAudioCtx();
    voiceBuffer = await audioCtx.decodeAudioData(await f.arrayBuffer());
    el("durationSec").value = Math.ceil(voiceBuffer.duration);
    statusEl.textContent = `✅ Voiceover ready (${voiceBuffer.duration.toFixed(1)}s)!`;
  };

  el("bgmInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    statusEl.textContent = "Loading background music...";
    await ensureAudioCtx();
    bgmBuffer = await audioCtx.decodeAudioData(await f.arrayBuffer());
    statusEl.textContent = "✅ Background music loaded!";
  };

  function playSfx(dest, type) {
    if (!audioCtx || !el("sfxToggle").checked) return;
    const now = audioCtx.currentTime;
    const g = audioCtx.createGain();
    g.connect(audioCtx.destination);
    if (dest) g.connect(dest);
    const o = audioCtx.createOscillator();
    if (type === "tick") {
      o.type = "sine"; o.frequency.setValueAtTime(920, now);
      g.gain.setValueAtTime(0.06, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      o.connect(g); o.start(now); o.stop(now + 0.06);
    } else if (type === "ding") {
      o.type = "triangle"; o.frequency.setValueAtTime(784, now); o.frequency.setValueAtTime(1046, now + 0.09);
      g.gain.setValueAtTime(0.14, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      o.connect(g); o.start(now); o.stop(now + 0.46);
    } else {
      o.type = "sine"; o.frequency.setValueAtTime(280, now); o.frequency.exponentialRampToValueAtTime(75, now + 0.25);
      g.gain.setValueAtTime(0.1, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      o.connect(g); o.start(now); o.stop(now + 0.3);
    }
  }

  function drawWaveform(W, H, th, yBase) {
    if (!el("waveToggle").checked) return;
    const bars = 28, bw = Math.min(12, W * 0.012), gap = bw * 0.9;
    const totalW = bars * (bw + gap);
    const sx = (W - totalW) / 2;
    ctx.save();
    for (let i = 0; i < bars; i++) {
      let amp = 0.25;
      if (freqData && analyser) {
        amp = (freqData[Math.min(freqData.length - 1, i * 2)] || 20) / 255;
      } else {
        amp = 0.2 + 0.5 * Math.abs(Math.sin(performance.now() * 0.005 + i * 0.45));
      }
      const bh = Math.max(8, amp * 68);
      ctx.fillStyle = i % 2 === 0 ? th.acc : th.acc2;
      rRect(sx + i * (bw + gap), yBase - bh / 2, bw, bh, bw / 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWatermark(W, H, t, th) {
    const wm = el("wmText").value.trim();
    if (!wm) return;
    const op = Math.max(0.05, Math.min(0.4, (Number(el("wmOpacity").value) || 12) / 100));
    ctx.save();
    ctx.globalAlpha = op;
    ctx.font = "800 28px system-ui,sans-serif";
    ctx.fillStyle = th.txt;
    ctx.textAlign = "center";
    // Smooth continuous anti-theft floating drift
    const wx = W * 0.5 + Math.sin(t * 0.42) * (W * 0.26);
    const wy = H * 0.5 + Math.cos(t * 0.33) * (H * 0.28);
    ctx.translate(wx, wy);
    ctx.rotate(-0.18);
    ctx.fillText(wm, 0, 0);
    ctx.restore();
  }

  function drawFrame(t, dur, isPreviewStatic) {
    const W = cv.width, H = cv.height, isLand = W > H, p = Math.min(1, t / Math.max(1, dur));
    const th = THEMES[el("videoTheme").value] || THEMES.cosmic;
    const mode = el("videoMode").value;

    // 1. Background Gradient
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.3, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    bg.addColorStop(0, th.bg1); bg.addColorStop(0.55, th.bg2); bg.addColorStop(1, th.bg3);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // 2. Scene Index & Optional Per-Scene Photo (3D Ken Burns)
    const scIdx = p < 0.22 ? 0 : p < 0.62 ? 1 : p < 0.82 ? 2 : 3;
    const activePhoto = scenePhotos[scIdx] || scenePhotos.find(Boolean);
    if (activePhoto) drawCoverPhoto(activePhoto, t, scIdx);

    // 3. Subtle 3D Perspective Floor Grid + Particles
    ctx.save();
    ctx.strokeStyle = th.acc2; ctx.globalAlpha = 0.08; ctx.lineWidth = 1.5;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath(); ctx.moveTo(W / 2 + i * 60, H * 0.72); ctx.lineTo(W / 2 + i * 240, H); ctx.stroke();
    }
    ctx.restore();

    for (const pt of particles) {
      if (!isPreviewStatic) { pt.y -= pt.s; if (pt.y < 0) pt.y = 1; }
      ctx.fillStyle = pt.alt ? th.acc : th.acc2;
      ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.arc(pt.x * W, pt.y * H, pt.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 4. TOP-LEFT BRAND BADGE (Bug Fixed: explicit textAlign = 'left'!)
    const brand = (el("brandTitle").value || "TEXTROFY STUDIO").trim();
    ctx.save();
    ctx.textAlign = "left";
    ctx.font = "800 26px system-ui,sans-serif";
    const textW = ctx.measureText(brand).width;
    const pillW = Math.min(W * 0.82, textW + 104);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.strokeStyle = th.acc; ctx.lineWidth = 1.5;
    rRect(W * 0.05, H * 0.035, pillW, 64, 32); ctx.fill(); ctx.stroke();
    if (logoImg) {
      ctx.save(); rRect(W * 0.05 + 8, H * 0.035 + 7, 50, 50, 12); ctx.clip();
      ctx.drawImage(logoImg, W * 0.05 + 8, H * 0.035 + 7, 50, 50); ctx.restore();
    } else {
      ctx.font = "bold 30px sans-serif"; ctx.fillStyle = th.acc;
      ctx.fillText("🏆", W * 0.05 + 16, H * 0.035 + 43);
    }
    ctx.font = "800 26px system-ui,sans-serif"; ctx.fillStyle = th.acc;
    ctx.fillText(brand, W * 0.05 + 70, H * 0.035 + 41);
    ctx.restore();

    // 5. MAIN CONTENT BY MODE
    const cx = W / 2, cy = H * 0.44;
    ctx.textAlign = "center";
    const hook = el("hookText").value || "WATCH THIS!";
    const qMain = el("qText").value || "Create Amazing Videos with Textrofy Studio";
    const opts = [
      el("optA").value ? "A) " + el("optA").value : "",
      el("optB").value ? "B) " + el("optB").value : "",
      el("optC").value ? "C) " + el("optC").value : "",
      el("optD").value ? "D) " + el("optD").value : ""
    ].filter(Boolean);
    const teasers = (el("teaserLines").value || "").split("\n").map(s => s.trim()).filter(Boolean).slice(0, 3);
    const cta = el("ctaText").value || "LINK IN BIO & PINNED COMMENT!";

    if (mode === "visualizer") {
      // PODCAST / MUSIC VISUALIZER MODE
      ctx.save();
      ctx.strokeStyle = th.acc2; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx, cy - 80, 130, 0, Math.PI * 2); ctx.stroke();
      if (logoImg) {
        ctx.save(); ctx.beginPath(); ctx.arc(cx, cy - 80, 118, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(logoImg, cx - 118, cy - 198, 236, 236); ctx.restore();
      } else {
        ctx.font = "110px sans-serif"; ctx.fillText("🎙️", cx, cy - 42);
      }
      ctx.fillStyle = th.acc; ctx.font = "900 44px system-ui,sans-serif";
      wrapLines(hook, W * 0.85).forEach((ln, i) => ctx.fillText(ln, cx, cy + 100 + i * 52));
      ctx.fillStyle = th.txt; ctx.font = "600 28px system-ui,sans-serif";
      wrapLines(qMain, W * 0.82).slice(0, 2).forEach((ln, i) => ctx.fillText(ln, cx, cy + 185 + i * 36));
      drawWaveform(W, H, th, cy + 290);
      ctx.restore();
    } else if (scIdx === 0) {
      // SCENE 1: 3D HOOK INTRO
      const sc = Math.min(1, p / 0.08);
      ctx.save(); ctx.translate(cx, cy); ctx.scale(0.85 + 0.15 * sc, 0.85 + 0.15 * sc);
      ctx.strokeStyle = th.acc2; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, -145, 86, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "90px sans-serif"; ctx.fillStyle = th.acc;
      ctx.fillText(mode === "quiz" ? "❓" : mode === "promo" ? "🚀" : "🔥", 0, -112);

      ctx.fillStyle = th.acc2; rRect(-230, -30, 460, 56, 28); ctx.fill();
      ctx.fillStyle = "#041b13"; ctx.font = "900 26px system-ui,sans-serif";
      ctx.fillText(mode.toUpperCase() + " SPOTLIGHT", 0, 7);

      ctx.fillStyle = th.acc;
      ctx.font = isLand ? "900 62px system-ui,sans-serif" : "900 54px system-ui,sans-serif";
      wrapLines(hook, W * 0.86).forEach((ln, i) => ctx.fillText(ln, 0, 95 + i * 66));
      ctx.restore();
      drawWaveform(W, H, th, H * 0.72);
    } else if (scIdx === 1) {
      // SCENE 2: QUESTION / FEATURE CARDS + TIMER
      const sp = (p - 0.22) / 0.40;
      const cw = isLand ? W * 0.78 : W * 0.88, ch = isLand ? H * 0.56 : H * 0.50;
      const cx0 = cx - cw / 2, cy0 = cy - ch / 2 - 20;
      ctx.fillStyle = th.card; ctx.strokeStyle = th.acc2; ctx.lineWidth = 4;
      rRect(cx0, cy0, cw, ch, 26); ctx.fill(); ctx.stroke();

      ctx.fillStyle = th.acc; ctx.font = "800 26px system-ui,sans-serif";
      ctx.fillText(mode === "quiz" ? "CHALLENGE QUESTION 🎯" : "KEY HIGHLIGHTS ✨", cx, cy0 + 48);

      ctx.fillStyle = th.txt; ctx.font = isLand ? "700 32px system-ui,sans-serif" : "700 31px system-ui,sans-serif";
      const qLines = wrapLines(qMain, cw - 60);
      qLines.forEach((ln, i) => ctx.fillText(ln, cx, cy0 + 96 + i * 40));

      const cols = ["#6d28d9", "#0284c7", "#db2777", "#d97706"];
      const startY = cy0 + 115 + qLines.length * 40;
      opts.forEach((op, i) => {
        if (sp < i * 0.08) return;
        const cleanOp = mode === "quiz" ? op : op.replace(/^[A-D]\)\s*/, "");
        if (isLand) {
          const bw = (cw - 100) / 2, bx = i % 2 === 0 ? cx0 + 36 : cx0 + 64 + bw, by = startY + Math.floor(i / 2) * 76;
          ctx.fillStyle = cols[i % 4]; rRect(bx, by, bw, 60, 14); ctx.fill();
          ctx.fillStyle = "#fff"; ctx.font = "700 25px system-ui,sans-serif"; ctx.fillText(cleanOp, bx + bw / 2, by + 38);
        } else {
          const bw = cw - 72, bx = cx0 + 36, by = startY + i * 78;
          ctx.fillStyle = cols[i % 4]; rRect(bx, by, bw, 62, 15); ctx.fill();
          ctx.fillStyle = "#fff"; ctx.font = "700 27px system-ui,sans-serif"; ctx.fillText(cleanOp, cx, by + 39);
        }
      });

      if (mode === "quiz") {
        const rx = cx, ry = cy0 + ch + 62;
        ctx.strokeStyle = "rgba(255,255,255,0.2)"; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.arc(rx, ry, 38, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = th.acc; ctx.beginPath();
        ctx.arc(rx, ry, 38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - sp)); ctx.stroke();
        ctx.fillStyle = th.txt; ctx.font = "800 26px system-ui,sans-serif";
        ctx.fillText(Math.max(1, Math.ceil(5 * (1 - sp))) + "s", rx, ry + 9);
      }
    } else if (scIdx === 2) {
      // SCENE 3: ANSWER REVEAL / TEASER CARDS
      const sp = (p - 0.62) / 0.20;
      const ansKey = el("ansOpt").value;
      if (mode === "quiz") {
        const ansVal = el("opt" + ansKey) ? el("opt" + ansKey).value : "";
        ctx.fillStyle = th.acc2; rRect(cx - 260, cy - 235, 520, 72, 36); ctx.fill();
        ctx.fillStyle = "#042419"; ctx.font = "900 30px system-ui,sans-serif";
        ctx.fillText(`✅ ANSWER: ${ansKey}) ${ansVal}`, cx, cy - 189);
      } else {
        ctx.fillStyle = th.acc; ctx.font = "900 44px system-ui,sans-serif";
        ctx.fillText("WHY YOU'LL LOVE THIS 🔥", cx, cy - 185);
      }
      teasers.forEach((line, i) => {
        if (sp < i * 0.14) return;
        const bw = isLand ? 680 : W * 0.86, bx = cx - bw / 2, by = cy - 110 + i * 125;
        ctx.fillStyle = th.card; ctx.strokeStyle = th.acc; ctx.lineWidth = 3;
        rRect(bx, by, bw, 96, 20); ctx.fill(); ctx.stroke();
        ctx.fillStyle = th.txt; ctx.font = "700 29px system-ui,sans-serif";
        ctx.fillText(line, cx, by + 58);
      });
      drawWaveform(W, H, th, cy + 280);
    } else {
      // SCENE 4: GRAND CTA FINALE
      const bounce = isPreviewStatic ? 0 : Math.sin(t * 7) * 12;
      if (logoImg) {
        ctx.save(); rRect(cx - 95, cy - 230, 190, 190, 34); ctx.clip();
        ctx.drawImage(logoImg, cx - 95, cy - 230, 190, 190); ctx.restore();
      } else {
        ctx.font = "130px sans-serif"; ctx.fillText("🏆", cx, cy - 95);
      }
      ctx.fillStyle = th.acc; ctx.font = "900 48px system-ui,sans-serif";
      ctx.fillText(brand, cx, cy + 20);
      ctx.fillStyle = th.acc2; rRect(cx - 320, cy + 65, 640, 82, 41); ctx.fill();
      ctx.fillStyle = "#042116"; ctx.font = "900 28px system-ui,sans-serif";
      ctx.fillText("🔗 " + cta, cx, cy + 116);
      ctx.fillStyle = th.acc; ctx.font = "bold 50px sans-serif";
      ctx.fillText("👇  👇  👇", cx, cy + 215 + bounce);
    }

    // 6. MOVING SUBTLE GHOST WATERMARK
    drawWatermark(W, H, t, th);

    // 7. PROGRESS BAR
    ctx.fillStyle = "rgba(255,255,255,0.15)"; ctx.fillRect(0, H - 8, W, 8);
    ctx.fillStyle = th.acc; ctx.fillRect(0, H - 8, W * p, 8);

    // 8. EXACT SRT SUBTITLES
    if (el("showSub").checked && srtCues.length) {
      const cue = srtCues.find(c => t >= c.start && t <= c.end);
      if (cue) {
        ctx.font = isLand ? "700 34px system-ui,sans-serif" : "700 32px system-ui,sans-serif";
        const lines = wrapLines(cue.text, W * 0.84);
        const lh = 42, boxH = lines.length * lh + 26;
        const pos = el("subPos").value;
        const boxY = pos === "top" ? H * 0.14 : pos === "mid" ? H * 0.72 : H - (isLand ? 80 : 155) - boxH;
        ctx.fillStyle = "rgba(0,0,0,0.78)";
        rRect(W * 0.06, boxY, W * 0.88, boxH, 16); ctx.fill();
        ctx.fillStyle = "#ffffff";
        lines.forEach((ln, i) => ctx.fillText(ln, cx, boxY + 42 + i * lh));
      }
    }
  }

  async function runStudio(record) {
    await ensureAudioCtx();
    const ratio = el("aspectRatio").value;
    cv.width = ratio === "16:9" ? 1920 : ratio === "1:1" ? 1080 : 1080;
    cv.height = ratio === "16:9" ? 1080 : ratio === "1:1" ? 1080 : 1920;

    srtCues = parseSRT(el("srtText").value);
    const dur = voiceBuffer ? voiceBuffer.duration : Math.max(5, Number(el("durationSec").value) || 20);
    const dest = audioCtx.createMediaStreamDestination();

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    freqData = new Uint8Array(analyser.frequencyBinCount);

    // Keep-alive silent oscillator so MediaStream always has a valid audio track even with 0 audio uploaded
    const keepOsc = audioCtx.createOscillator();
    const keepGain = audioCtx.createGain();
    keepGain.gain.value = 0.0001;
    keepOsc.connect(keepGain); keepGain.connect(dest); keepOsc.start();
    activeNodes.push(keepOsc);

    if (voiceBuffer) {
      const vSrc = audioCtx.createBufferSource();
      const vGain = audioCtx.createGain();
      vGain.gain.value = (Number(el("voiceVol").value) || 100) / 100;
      vSrc.buffer = voiceBuffer;
      vSrc.connect(vGain);
      vGain.connect(analyser);
      vGain.connect(audioCtx.destination);
      vGain.connect(dest);
      vSrc.start();
      activeNodes.push(vSrc);
    }

    if (bgmBuffer) {
      const bSrc = audioCtx.createBufferSource();
      const bGain = audioCtx.createGain();
      bGain.gain.value = (Number(el("bgmVol").value) || 15) / 100;
      bSrc.buffer = bgmBuffer; bSrc.loop = true;
      bSrc.connect(bGain);
      bGain.connect(audioCtx.destination);
      bGain.connect(dest);
      bSrc.start();
      activeNodes.push(bSrc);
    }

    const chunks = [];
    if (record) {
      const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
      const mime = MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" :
                   MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus" : "video/webm";
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6500000 });
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        const ext = mime.includes("mp4") ? "mp4" : "webm";
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(chunks, { type: mime }));
        a.download = `textrofy-studio-${Date.now()}.${ext}`;
        a.click();
        statusEl.textContent = `✅ Video downloaded (${ext.toUpperCase()})!`;
      };
      recorder.start(250);
      statusEl.textContent = `🔴 Rendering (${dur.toFixed(0)}s)... Please wait until finished.`;
    } else {
      statusEl.textContent = "▶ Preview playing...";
    }

    isRunning = true;
    el("playBtn").disabled = true; el("recBtn").disabled = true; el("stopBtn").disabled = false;

    const t0 = performance.now();
    let lastSc = -1, lastTick = -1;
    playSfx(dest, "whoosh");

    function loop() {
      if (!isRunning) return;
      const elapsed = (performance.now() - t0) / 1000;
      if (analyser && freqData) analyser.getByteFrequencyData(freqData);

      const p = elapsed / dur;
      const sc = p < 0.22 ? 0 : p < 0.62 ? 1 : p < 0.82 ? 2 : 3;
      if (sc !== lastSc) {
        if (lastSc !== -1) playSfx(dest, sc === 2 || sc === 3 ? "ding" : "whoosh");
        lastSc = sc;
      }
      if (sc === 1 && el("videoMode").value === "quiz") {
        const sec = Math.floor(elapsed);
        if (sec !== lastTick) { playSfx(dest, "tick"); lastTick = sec; }
      }

      drawFrame(elapsed, dur, false);
      if (elapsed >= dur) { stopAll(); return; }
      rafId = requestAnimationFrame(loop);
    }
    rafId = requestAnimationFrame(loop);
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
  el("aspectRatio").onchange = () => {
    const r = el("aspectRatio").value;
    cv.width = r === "16:9" ? 1920 : 1080;
    cv.height = r === "16:9" ? 1080 : r === "1:1" ? 1080 : 1920;
    drawFrame(0.4, 20, true);
  };

  loadPreset("quiz");
})();
