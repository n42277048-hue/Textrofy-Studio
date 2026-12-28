# Textrofy Studio — Static Website

A clean, fast, mobile-first **glassmorphism** static website for **Textrofy Studio** built with pure HTML, Vanilla CSS, and minimal JavaScript. Ready to deploy directly on **GitHub Pages** with relative paths and separate HTML files so direct reloads never 404.

## Structure

```text
textrofy-studio/
├── .nojekyll
├── index.html          # Landing page (Hero, 3 Utility Apps, 28-day Pricing, Policy Directory)
├── about.html          # About Us
├── contact.html        # Contact Us (textrofysupport@gmail.com, +91-9235207462, Sitapur 261136 full address)
├── privacy.html        # Privacy Policy (static site stance, no ad scripts/trackers, server log note)
├── terms.html          # Terms & Conditions (digital utility usage rules, no betting/gaming/loan claims)
├── refund.html         # Refund & Cancellation Policy (digital access; 5–7 working days review)
├── 404.html            # Custom fallback page
└── assets/
    ├── css/styles.css  # Glassmorphism design system & mobile-safe spacing
    ├── js/main.js      # Mobile drawer, dropdown, Request Access modal, copy email helper
    └── images/         # Optimized progressive JPEGs & SVG favicon
```

## Deploy to GitHub Pages

1. Create a new GitHub repository (e.g., `textrofy-studio`).
2. Upload the contents of this folder (including `.nojekyll`, all `.html` files, and the `assets/` directory) to the root of the `main` branch.
3. In your repository, go to **Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**, pick `main` and `/ (root)`, then click **Save**.
5. Your site will be live at `https://<username>.github.io/<repo>/` within a minute.

## Highlights

- Pure static HTML/CSS/JS — no build step, no database, no backend server, no login wall, no ad scripts or popups.
- Transparent 28-day plans (`₹29`, `₹49`, `₹99`) with an info-only **Request Access** modal (no fake checkout).
- Accessible navigation, keyboard focus trapping in modals, `prefers-reduced-motion` support, and relative links that work cleanly under any GitHub Pages subpath.
