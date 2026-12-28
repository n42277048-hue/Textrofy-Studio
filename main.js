/* ==========================================================================
   Textrofy Studio — Minimal Accessible Client-Side Interactions
   No tracking, no ad scripts, no external dependencies, no backend calls.
   ========================================================================== */

(function () {
  "use strict";

  const CONTACT_EMAIL = "textrofysupport@gmail.com";

  // ------------------------------------------------------------------------
  // 1. Mobile Navigation Drawer
  // ------------------------------------------------------------------------
  const menuToggle = document.getElementById("menu-toggle");
  const mobileNav = document.getElementById("mobile-nav");

  function setMobileNav(open) {
    if (!menuToggle || !mobileNav) return;
    mobileNav.setAttribute("data-open", String(open));
    mobileNav.setAttribute("aria-hidden", String(!open));
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");

    const icon = menuToggle.querySelector("svg");
    if (icon) {
      icon.innerHTML = open
        ? '<path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
        : '<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
    }
  }

  if (menuToggle && mobileNav) {
    menuToggle.addEventListener("click", () => {
      const isOpen = mobileNav.getAttribute("data-open") === "true";
      setMobileNav(!isOpen);
    });

    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setMobileNav(false));
    });
  }

  // ------------------------------------------------------------------------
  // 2. Desktop Policies Dropdown
  // ------------------------------------------------------------------------
  const dropdown = document.getElementById("policies-dropdown");
  const dropdownTrigger = document.getElementById("policies-trigger");

  function setDropdown(open) {
    if (!dropdown || !dropdownTrigger) return;
    dropdown.setAttribute("data-open", String(open));
    dropdownTrigger.setAttribute("aria-expanded", String(open));
  }

  if (dropdown && dropdownTrigger) {
    dropdownTrigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const isOpen = dropdown.getAttribute("data-open") === "true";
      setDropdown(!isOpen);
    });

    document.addEventListener("click", (event) => {
      if (!dropdown.contains(event.target)) {
        setDropdown(false);
      }
    });
  }

  // Close mobile nav & dropdown when resizing to desktop
  window.addEventListener("resize", () => {
    if (window.innerWidth >= 860) {
      setMobileNav(false);
    } else {
      setDropdown(false);
    }
  });

  // ------------------------------------------------------------------------
  // 3. Request Access Info Modal (No fake checkout / no payment collection)
  // ------------------------------------------------------------------------
  const modal = document.getElementById("access-modal");
  const modalCloseBtn = document.getElementById("modal-close");
  const modalBackdrop = document.getElementById("modal-backdrop");
  const modalPlanName = document.getElementById("modal-plan-name");
  const modalPlanPrice = document.getElementById("modal-plan-price");
  const modalMailto = document.getElementById("modal-mailto");
  const modalCopyBtn = document.getElementById("modal-copy-email");
  const modalCopyFeedback = document.getElementById("modal-copy-feedback");

  let lastTriggerEl = null;

  function openAccessModal(planName, planPrice, triggerEl) {
    if (!modal) return;
    lastTriggerEl = triggerEl || document.activeElement;

    if (modalPlanName) modalPlanName.textContent = planName;
    if (modalPlanPrice) modalPlanPrice.textContent = planPrice;

    if (modalMailto) {
      const subject = encodeURIComponent(`Access Request: ${planName} (${planPrice})`);
      const body = encodeURIComponent(
        `Hello Textrofy Studio,\n\nI would like to request information about access for the ${planName} plan (${planPrice}).\n\nThank you.`
      );
      modalMailto.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
    }

    if (modalCopyFeedback) modalCopyFeedback.textContent = "";

    modal.setAttribute("data-open", "true");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";

    setTimeout(() => {
      if (modalCloseBtn) modalCloseBtn.focus();
    }, 30);
  }

  function closeAccessModal() {
    if (!modal || modal.getAttribute("data-open") !== "true") return;
    modal.setAttribute("data-open", "false");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";

    if (lastTriggerEl && typeof lastTriggerEl.focus === "function") {
      lastTriggerEl.focus();
    }
  }

  document.querySelectorAll("[data-request-plan]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const planName = btn.getAttribute("data-plan-name") || "Pro";
      const planPrice = btn.getAttribute("data-plan-price") || "₹49 / 28 days";
      openAccessModal(planName, planPrice, btn);
    });
  });

  if (modalCloseBtn) {
    modalCloseBtn.addEventListener("click", closeAccessModal);
  }

  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", closeAccessModal);
  }

  // Global keyboard shortcuts (Escape closes modal, drawer, and dropdown)
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeAccessModal();
      setMobileNav(false);
      setDropdown(false);
    }

    // Simple focus trap when modal is open
    if (event.key === "Tab" && modal && modal.getAttribute("data-open") === "true") {
      const focusable = modal.querySelectorAll(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  // ------------------------------------------------------------------------
  // 4. Copy Email Helper (works in modal and Contact page)
  // ------------------------------------------------------------------------
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  }

  function bindCopyButton(btn, feedbackEl, value) {
    if (!btn) return;
    btn.addEventListener("click", async () => {
      try {
        await copyText(value);
        if (feedbackEl) {
          feedbackEl.textContent = "Copied " + value;
        }
        const original = btn.textContent;
        btn.textContent = "Email Copied";
        setTimeout(() => {
          btn.textContent = original;
          if (feedbackEl) feedbackEl.textContent = "";
        }, 2200);
      } catch (_err) {
        if (feedbackEl) {
          feedbackEl.textContent = "Select and copy: " + value;
        }
      }
    });
  }

  bindCopyButton(modalCopyBtn, modalCopyFeedback, CONTACT_EMAIL);

  document.querySelectorAll("[data-copy-email]").forEach((btn) => {
    const targetId = btn.getAttribute("data-feedback-target");
    const feedbackEl = targetId ? document.getElementById(targetId) : null;
    bindCopyButton(btn, feedbackEl, btn.getAttribute("data-copy-email") || CONTACT_EMAIL);
  });

  // ------------------------------------------------------------------------
  // 5. Dynamic copyright year fallback
  // ------------------------------------------------------------------------
  document.querySelectorAll("[data-current-year]").forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });
})();
