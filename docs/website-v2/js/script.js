/* =========================================================
   House DOC v2.0 — Subtle Scroll Choreography & Interactions
   ========================================================= */

(() => {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const header = document.getElementById("siteHeader");
  const scrollProgress = document.getElementById("scrollProgress");
  const timeline = document.getElementById("timeline");
  const timelineFill = document.getElementById("timelineFill");
  const phases = Array.from(document.querySelectorAll(".phase"));
  const navLinks = Array.from(document.querySelectorAll(".main-nav .nav-link"));

  let ticking = false;

  function onScroll() {
    const scrollY = window.scrollY;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (scrollY / maxScroll) * 100)) : 0;

    if (scrollProgress) scrollProgress.style.width = `${pct}%`;
    if (header) header.classList.toggle("scrolled", scrollY > 20);

    if (timeline && timelineFill) {
      const rect = timeline.getBoundingClientRect();
      const triggerY = window.innerHeight * 0.56;
      const drawn = Math.min(rect.height, Math.max(0, triggerY - rect.top));
      timelineFill.style.height = `${rect.height > 0 ? (drawn / rect.height) * 100 : 0}%`;
    }

    phases.forEach((phase) => {
      const rect = phase.getBoundingClientRect();
      phase.classList.toggle("reached", rect.top <= window.innerHeight * 0.62);
    });

    ticking = false;
  }

  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        requestAnimationFrame(onScroll);
        ticking = true;
      }
    },
    { passive: true }
  );

  /* Scroll-reveal animations */
  const revealEls = document.querySelectorAll(".reveal-up, .reveal-left, .reveal-right, .reveal-scale");
  if (!prefersReducedMotion && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          const delay = parseInt(el.dataset.delay || "0", 10);
          if (delay > 0) el.style.transitionDelay = `${delay}ms`;
          el.classList.add("is-visible");
          obs.unobserve(el);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -36px 0px" }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  /* Header nav scroll-spy */
  const trackedIds = ["progetto", "percorso", "team"];
  const trackedSections = trackedIds.map((id) => document.getElementById(id)).filter(Boolean);
  if ("IntersectionObserver" in window && trackedSections.length) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navLinks.forEach((link) => {
            link.classList.toggle("active", link.getAttribute("href") === `#${entry.target.id}`);
          });
        });
      },
      { rootMargin: "-35% 0px -55% 0px" }
    );
    trackedSections.forEach((sec) => spy.observe(sec));
  }

  /* Persona tabs (C2) */
  const personaTabs = document.querySelectorAll("[data-persona]");
  const personaViews = document.querySelectorAll(".persona-view");
  personaTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.persona;
      personaTabs.forEach((t) => {
        const isActive = t === tab;
        t.classList.toggle("active", isActive);
        t.setAttribute("aria-selected", String(isActive));
      });
      personaViews.forEach((view) => {
        view.classList.toggle("active", view.id === `persona-${target}`);
      });
    });
  });

  /* Mobile menu */
  const menuToggle = document.getElementById("menuToggle");
  const mainNav = document.getElementById("mainNav");
  if (menuToggle && mainNav) {
    menuToggle.addEventListener("click", () => {
      const open = mainNav.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(open));
    });
    mainNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mainNav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* Image Lightbox */
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxClose = document.getElementById("lightboxClose");

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("open");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  document.querySelectorAll(".zoomable").forEach((img) => {
    img.addEventListener("click", () => {
      if (!lightbox || !lightboxImg) return;
      lightboxImg.src = img.src;
      lightboxImg.alt = img.alt;
      if (lightboxCaption) lightboxCaption.textContent = img.dataset.caption || img.alt || "";
      lightbox.classList.add("open");
      lightbox.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
    });
  });

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) closeLightbox();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLightbox();
  });

  onScroll();
})();
