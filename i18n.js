(function () {
  const DICT = {
    en: {
      m_norm_t: "Normal Mode", m_norm_d: "Just upload MP3/WAV. Auto fresh unique visuals every time!",
      m_ai_t: "AI Pro Mode", m_ai_d: "Auto SRT + smart scenes + ChatGPT photo prompts via your API key.",
      seo_t: "Why Creators Love Textrofy Studio",
      rights: "Created & Developed by Jeetu Maurya."
    },
    hi: {
      m_norm_t: "नॉर्मल मोड", m_norm_d: "सिर्फ MP3/WAV अपलोड करें — हर बार नया यूनिक वीडियो अपने आप बनेगा!",
      m_ai_t: "AI प्रो मोड", m_ai_d: "आपकी API Key से असली SRT + सीन प्लान + ChatGPT फोटो प्रॉम्प्ट्स!",
      seo_t: "क्रिएटर्स Textrofy Studio क्यों पसंद करते हैं?",
      rights: "क्रिएटर व डेवलपर: Jeetu Maurya।"
    }
  };

  let curLang = localStorage.getItem("tx_lang") || "en";
  let curTheme = localStorage.getItem("tx_theme") || "light";

  function applyTheme() {
    document.body.classList.toggle("dark", curTheme === "dark");
    const b = document.getElementById("themeToggle");
    if (b) b.textContent = curTheme === "dark" ? "☀️" : "🌙";
  }
  function applyLang() {
    const m = DICT[curLang] || DICT.en;
    document.querySelectorAll("[data-i18n]").forEach(el => {
      const k = el.getAttribute("data-i18n");
      if (m[k]) el.textContent = m[k];
    });
    document.querySelectorAll("[data-lang-block]").forEach(el => {
      el.style.display = el.getAttribute("data-lang-block") === curLang ? "block" : "none";
    });
    const b = document.getElementById("langToggle");
    if (b) b.textContent = curLang === "en" ? "हिंदी" : "EN";
  }
  function inject(el, html) {
    if (!html || !html.trim()) return;
    el.classList.add("has-ad");
    const r = document.createRange(); r.selectNode(el);
    el.innerHTML = ""; el.appendChild(r.createContextualFragment(html));
  }

  function mount() {
    const cfg = window.TEXTROFY_CONFIG || {};
    const page = location.pathname.split("/").pop() || "index.html";
    const isHome = page === "index.html" || page === "";

    if (cfg.ads && cfg.ads.headCode && cfg.ads.headCode.trim()) {
      const r = document.createRange(); r.selectNode(document.head);
      document.head.appendChild(r.createContextualFragment(cfg.ads.headCode));
    }

    const header = document.getElementById("siteHeader");
    if (header) {
      header.className = "site-header";
      header.innerHTML = `
        <div class="nav-inner">
          <a href="index.html" class="brand-wrap">
            <span class="brand-circle">T</span>
            <span>${cfg.brandName || "Textrofy Studio"}</span>
          </a>
          <div class="nav-icons">
            <button type="button" class="lang-pill" id="langToggle">हिंदी</button>
            <button type="button" class="sq-btn" id="themeToggle" title="Light / Dark">🌙</button>
            <button type="button" class="sq-btn" id="topAiBtn" title="AI Mode">✨</button>
            <button type="button" class="sq-btn" id="topSettingsBtn" title="Settings & API Key">⚙️</button>
          </div>
        </div>`;
      document.getElementById("themeToggle").onclick = () => {
        curTheme = curTheme === "light" ? "dark" : "light";
        localStorage.setItem("tx_theme", curTheme); applyTheme();
      };
      document.getElementById("langToggle").onclick = () => {
        curLang = curLang === "en" ? "hi" : "en";
        localStorage.setItem("tx_lang", curLang); applyLang();
      };
      document.getElementById("topAiBtn").onclick = () => {
        if (isHome && window.txSelectMode) window.txSelectMode("ai");
        else location.href = "index.html#ai";
      };
      document.getElementById("topSettingsBtn").onclick = () => {
        const m = document.getElementById("settingsModal");
        if (m) m.classList.add("open");
        else location.href = "index.html#settings";
      };
    }

    const footer = document.getElementById("siteFooter");
    if (footer) {
      footer.className = "site-footer";
      const s = cfg.social || {};
      const soc = Object.entries(s).filter(([, u]) => u && u.trim())
        .map(([n, u]) => `<a class="guide-pill" href="${u}" target="_blank" rel="noopener">${n.toUpperCase()}</a>`).join("");
      footer.innerHTML = `
        ${soc ? `<div class="guide-bar">${soc}</div>` : ""}
        <div class="footer-links">
          <a href="index.html">Studio</a>
          <a href="guides.html">Guides</a>
          <a href="about.html">About</a>
          <a href="contact.html">Contact</a>
          <a href="privacy.html">Privacy</a>
          <a href="terms.html">Terms</a>
        </div>
        <div>Support: <a href="mailto:${cfg.supportEmail || "textrofysupport@gmail.com"}">${cfg.supportEmail || "textrofysupport@gmail.com"}</a></div>
        <div style="margin-top:4px;">© ${new Date().getFullYear()} ${cfg.brandName || "Textrofy Studio"} · <span data-i18n="rights">Created & Developed by Jeetu Maurya.</span></div>`;
    }

    // Floating 3D Bottom Dock
    if (!document.getElementById("floatingDock")) {
      const dock = document.createElement("nav");
      dock.id = "floatingDock";
      dock.className = "bottom-dock";
      dock.innerHTML = `
        <a href="index.html" class="dock-item ${isHome ? "active" : ""}"><span class="di">🏠</span>Home</a>
        <button type="button" class="dock-item" id="dockNormal"><span class="di">🎬</span>Normal</button>
        <div class="dock-center">
          <div class="halo-wrap"><button type="button" id="dockAi" title="AI Pro Mode">⚡</button></div>
          <div style="font-size:11px;font-weight:900;margin-top:2px;">AI Mode</div>
        </div>
        <a href="guides.html" class="dock-item ${page === "guides.html" ? "active" : ""}"><span class="di">📖</span>Guides</a>
        <button type="button" class="dock-item" id="dockSet"><span class="di">⚙️</span>Settings</button>`;
      document.body.appendChild(dock);
      document.getElementById("dockNormal").onclick = () => {
        if (isHome && window.txSelectMode) { window.txSelectMode("normal"); window.scrollTo({ top: 0, behavior: "smooth" }); }
        else location.href = "index.html";
      };
      document.getElementById("dockAi").onclick = () => {
        if (isHome && window.txSelectMode) { window.txSelectMode("ai"); window.scrollTo({ top: 0, behavior: "smooth" }); }
        else location.href = "index.html#ai";
      };
      document.getElementById("dockSet").onclick = () => {
        const m = document.getElementById("settingsModal");
        if (m) m.classList.add("open");
        else location.href = "index.html#settings";
      };
    }

    if (cfg.ads) {
      document.querySelectorAll("[data-ad-slot]").forEach(el => {
        if (cfg.ads[el.dataset.adSlot]) inject(el, cfg.ads[el.dataset.adSlot]);
      });
    }
    const sp = document.querySelector("[data-sponsor-slot]");
    if (sp && Array.isArray(cfg.sponsors) && cfg.sponsors.length) {
      sp.classList.add("has-sponsors");
      sp.innerHTML = cfg.sponsors.map(x => `<div class="card-3d"><h3 style="margin:0 0 6px;">${x.title}</h3><p class="hint">${x.desc}</p><a class="btn-gold dl-btn" style="margin-top:8px;" href="${x.url}" target="_blank" rel="noopener sponsored">${x.btn || "Open"}</a></div>`).join("");
    }
    applyTheme(); applyLang();
  }
  document.addEventListener("DOMContentLoaded", mount);
})();
