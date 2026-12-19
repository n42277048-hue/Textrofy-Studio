(function () {
  const DICT = {
    en: {
      nav_home: "Studio",
      nav_guides: "Creator Guides",
      nav_about: "About",
      nav_contact: "Contact",
      hero_title: "Create Pro <span>Quiz, Promo & Story Videos</span> in Minutes",
      hero_sub: "Free browser-based motion graphics studio by Textrofy. Upload just audio, text, SRT, or photos — export crisp 9:16 Reels, 16:9 YouTube & 1:1 videos with zero watermarks.",
      g_voice: "🎙️ Get Free AI Voice (AI Studio)",
      g_bgm: "🎵 Free No-Copyright Music",
      g_img: "🖼️ Free Safe Images",
      g_guide: "📖 How to Make & Earn",
      tab_content: "1. Mode & Text",
      tab_media: "2. Photos & Theme",
      tab_audio: "3. Audio & SRT",
      tab_brand: "4. Watermark & Size",
      btn_play: "▶ Preview",
      btn_rec: "⬇ Render & Download",
      btn_stop: "⏹ Stop",
      seo_title: "Why Creators Use Textrofy Studio",
      footer_rights: "All rights reserved. Created & Developed by Jeetu Maurya."
    },
    hi: {
      nav_home: "स्टूडियो",
      nav_guides: "क्रिएटर गाइड",
      nav_about: "हमारे बारे में",
      nav_contact: "संपर्क",
      hero_title: "कुछ ही मिनटों में प्रो <span>Quiz, Promo और Story वीडियो</span> बनाएं",
      hero_sub: "Textrofy का फ्री ऑनलाइन मोशन-ग्राफिक्स वीडियो स्टूडियो। सिर्फ ऑडियो, टेक्स्ट, SRT या फोटो अपलोड करें — और बिना वॉटरमार्क के 9:16 Reels, 16:9 YouTube व 1:1 वीडियो डाउनलोड करें।",
      g_voice: "🎙️ फ्री AI वॉइस लाएं (AI Studio)",
      g_bgm: "🎵 फ्री बिना-कॉपीराइट म्यूजिक",
      g_img: "🖼️ फ्री सेफ फोटो गाइड",
      g_guide: "📖 वीडियो व कमाई गाइड",
      tab_content: "1. मोड व टेक्स्ट",
      tab_media: "2. फोटो व थीम",
      tab_audio: "3. ऑडियो व SRT",
      tab_brand: "4. वॉटरमार्क व साइज",
      btn_play: "▶ प्रीव्यू चलाएं",
      btn_rec: "⬇ वीडियो डाउनलोड करें",
      btn_stop: "⏹ रोकें",
      seo_title: "Textrofy Studio क्यों सबसे बेस्ट है?",
      footer_rights: "सर्वाधिकार सुरक्षित। क्रिएटर व डेवलपर: Jeetu Maurya।"
    }
  };

  let curLang = localStorage.getItem("tx_lang") || "en";
  let curTheme = localStorage.getItem("tx_theme") || "dark";

  function applyTheme() {
    document.body.classList.toggle("light", curTheme === "light");
    const btn = document.getElementById("themeToggle");
    if (btn) btn.textContent = curTheme === "light" ? "🌙 Dark" : "☀️ Light";
  }

  function applyLang() {
    const map = DICT[curLang] || DICT.en;
    document.querySelectorAll("[data-i18n]").forEach(el => {
      const k = el.getAttribute("data-i18n");
      if (map[k]) el.innerHTML = map[k];
    });
    document.querySelectorAll("[data-lang-block]").forEach(el => {
      el.style.display = el.getAttribute("data-lang-block") === curLang ? "block" : "none";
    });
    const btn = document.getElementById("langToggle");
    if (btn) btn.textContent = curLang === "en" ? "🇮🇳 हिंदी" : "🌐 English";
  }

  function injectFragment(el, html) {
    if (!html || !html.trim()) return;
    el.classList.add("has-ad");
    const range = document.createRange();
    range.selectNode(el);
    el.innerHTML = "";
    el.appendChild(range.createContextualFragment(html));
  }

  function mountShell() {
    const cfg = window.TEXTROFY_CONFIG || {};
    const page = location.pathname.split("/").pop() || "index.html";

    // Head ad scripts (AdSense / Adsterra Social Bar)
    if (cfg.ads && cfg.ads.headCode && cfg.ads.headCode.trim()) {
      const r = document.createRange();
      r.selectNode(document.head);
      document.head.appendChild(r.createContextualFragment(cfg.ads.headCode));
    }

    const header = document.getElementById("siteHeader");
    if (header) {
      header.className = "site-header";
      header.innerHTML = `
        <div class="nav-inner">
          <a href="index.html" class="brand">
            <span class="brand-badge">▶</span>
            <span>${cfg.brandName || "Textrofy Studio"}</span>
          </a>
          <nav class="nav-links">
            <a href="index.html" class="${page === "index.html" ? "active" : ""}" data-i18n="nav_home">Studio</a>
            <a href="guides.html" class="${page === "guides.html" ? "active" : ""}" data-i18n="nav_guides">Creator Guides</a>
            <a href="about.html" class="${page === "about.html" ? "active" : ""}" data-i18n="nav_about">About</a>
            <a href="contact.html" class="${page === "contact.html" ? "active" : ""}" data-i18n="nav_contact">Contact</a>
          </nav>
          <div class="nav-actions">
            <button type="button" class="chip-btn" id="themeToggle">☀️ Light</button>
            <button type="button" class="chip-btn" id="langToggle">🇮🇳 हिंदी</button>
          </div>
        </div>`;
      document.getElementById("themeToggle").onclick = () => {
        curTheme = curTheme === "dark" ? "light" : "dark";
        localStorage.setItem("tx_theme", curTheme);
        applyTheme();
      };
      document.getElementById("langToggle").onclick = () => {
        curLang = curLang === "en" ? "hi" : "en";
        localStorage.setItem("tx_lang", curLang);
        applyLang();
      };
    }

    const footer = document.getElementById("siteFooter");
    if (footer) {
      footer.className = "site-footer";
      const s = cfg.social || {};
      const socialHtml = Object.entries(s)
        .filter(([, url]) => url && url.trim())
        .map(([name, url]) => `<a class="chip-btn" href="${url}" target="_blank" rel="noopener">${name.toUpperCase()}</a>`)
        .join("");
      footer.innerHTML = `
        <div class="container">
          <div><strong>${cfg.brandName || "Textrofy Studio"}</strong> · ${cfg.domain || "https://studio.textrofy.info"}</div>
          ${socialHtml ? `<div class="social-row">${socialHtml}</div>` : ""}
          <div class="footer-links">
            <a href="index.html">Studio</a>
            <a href="guides.html">Creator Guides</a>
            <a href="about.html">About Us</a>
            <a href="contact.html">Contact</a>
            <a href="privacy.html">Privacy Policy</a>
            <a href="terms.html">Terms & Disclaimer</a>
          </div>
          <div>Support: <a href="mailto:${cfg.supportEmail || "textrofysupport@gmail.com"}">${cfg.supportEmail || "textrofysupport@gmail.com"}</a></div>
          <div style="margin-top:6px;">© ${new Date().getFullYear()} ${cfg.brandName || "Textrofy Studio"}. <span data-i18n="footer_rights">All rights reserved. Created & Developed by Jeetu Maurya.</span></div>
        </div>`;
    }

    // Mount Ads from config.js (only if non-empty)
    if (cfg.ads) {
      document.querySelectorAll("[data-ad-slot]").forEach(el => {
        const slot = el.getAttribute("data-ad-slot");
        if (cfg.ads[slot]) injectFragment(el, cfg.ads[slot]);
      });
    }

    // Mount Sponsors from config.js (only if non-empty)
    const spWrap = document.querySelector("[data-sponsor-slot]");
    if (spWrap && Array.isArray(cfg.sponsors) && cfg.sponsors.length > 0) {
      spWrap.classList.add("has-sponsors");
      spWrap.innerHTML = cfg.sponsors.map(sp => `
        <div class="card-3d">
          <h3 style="margin:0 0 6px;font-size:16px;color:var(--accent);">${sp.title || ""}</h3>
          <p style="margin:0 0 12px;font-size:13px;color:var(--muted);">${sp.desc || ""}</p>
          <a href="${sp.url || "#"}" target="_blank" rel="noopener sponsored" class="chip-btn">${sp.btn || "Learn More"} →</a>
        </div>`).join("");
    }

    applyTheme();
    applyLang();
  }

  document.addEventListener("DOMContentLoaded", mountShell);
})();
