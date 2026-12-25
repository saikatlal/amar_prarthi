/* ==========================================================================
   মোঃ ইদ্রিস আলী — হোম পেজ ইন্টারঅ্যাক্টিভ স্ক্রিপ্ট
   (ভোটার তথ্য সার্চ আলাদা পাতা voter-search.html ও voter-search.js-এ স্থানান্তরিত)
   ========================================================================== */

(() => {
  const header = document.getElementById("siteHeader");
  const navToggle = document.getElementById("navToggle");
  const primaryNav = document.getElementById("primaryNav");
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));
  const sections = Array.from(document.querySelectorAll("main section[id]"));

  /* 1. Header Scroll State + Scroll Progress + Back-to-Top + Scroll-Spy */
  const scrollProgress = document.getElementById("scrollProgress");
  const backToTop = document.getElementById("backToTop");

  function updateHeaderAndSpy() {
    const y = window.scrollY;
    header.classList.toggle("scrolled", y > 24);

    if (scrollProgress) {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, (y / docHeight) * 100) : 0;
      scrollProgress.style.width = `${pct}%`;
    }
    if (backToTop) {
      backToTop.classList.toggle("visible", y > 420);
    }

    let currentId = "home";
    const offset = y + 150;
    for (const section of sections) {
      if (section.offsetTop <= offset) {
        currentId = section.id;
      }
    }
    if (currentId === "pledges") currentId = "about";

    for (const link of navLinks) {
      const target = link.getAttribute("href").replace("#", "");
      link.classList.toggle("active", target === currentId);
    }
  }
  window.addEventListener("scroll", updateHeaderAndSpy, { passive: true });
  updateHeaderAndSpy();

  if (backToTop) {
    backToTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  /* 1b. Hero 3-Slide Carousel (Auto-play, Arrows, Dots, Swipe, Pause on Hover) */
  const heroSlides = Array.from(document.querySelectorAll(".hero-slide"));
  const heroDots = Array.from(document.querySelectorAll(".hero-dot"));
  const heroPrev = document.getElementById("heroPrev");
  const heroNext = document.getElementById("heroNext");
  const heroSection = document.getElementById("home");
  let activeSlide = 0;
  let slideTimer = null;

  function goToSlide(index) {
    if (!heroSlides.length) return;
    activeSlide = (index + heroSlides.length) % heroSlides.length;
    heroSlides.forEach((s, i) => {
      const on = i === activeSlide;
      s.classList.toggle("active", on);
      s.setAttribute("aria-hidden", String(!on));
    });
    heroDots.forEach((d, i) => {
      const on = i === activeSlide;
      d.classList.remove("active");
      void d.offsetWidth; // restart progress dot bar animation
      d.classList.toggle("active", on);
      d.setAttribute("aria-selected", String(on));
    });
  }

  function startAutoSlide() {
    stopAutoSlide();
    if (heroSlides.length <= 1) return;
    slideTimer = setInterval(() => goToSlide(activeSlide + 1), 6500);
  }

  function stopAutoSlide() {
    if (slideTimer) {
      clearInterval(slideTimer);
      slideTimer = null;
    }
  }

  if (heroSlides.length > 1) {
    if (heroPrev) heroPrev.addEventListener("click", () => { goToSlide(activeSlide - 1); startAutoSlide(); });
    if (heroNext) heroNext.addEventListener("click", () => { goToSlide(activeSlide + 1); startAutoSlide(); });
    heroDots.forEach((dot) => {
      dot.addEventListener("click", () => {
        goToSlide(Number(dot.dataset.goto));
        startAutoSlide();
      });
    });

    if (heroSection) {
      heroSection.addEventListener("mouseenter", stopAutoSlide);
      heroSection.addEventListener("mouseleave", startAutoSlide);
      let touchStartX = 0;
      heroSection.addEventListener("touchstart", (e) => { touchStartX = e.changedTouches[0].screenX; }, { passive: true });
      heroSection.addEventListener("touchend", (e) => {
        const dx = e.changedTouches[0].screenX - touchStartX;
        if (Math.abs(dx) > 50) {
          goToSlide(dx < 0 ? activeSlide + 1 : activeSlide - 1);
          startAutoSlide();
        }
      }, { passive: true });
    }
    startAutoSlide();
  }

  /* 2. Mobile Navigation Drawer */
  navToggle.addEventListener("click", () => {
    const open = primaryNav.classList.toggle("open");
    navToggle.classList.toggle("open", open);
    navToggle.setAttribute("aria-expanded", String(open));
  });
  document.querySelectorAll(".primary-nav a").forEach((a) => {
    a.addEventListener("click", () => {
      primaryNav.classList.remove("open");
      navToggle.classList.remove("open");
      navToggle.setAttribute("aria-expanded", "false");
    });
  });

  /* 3. Staggered Scroll Reveal */
  const reveals = document.querySelectorAll(".reveal");
  // Auto-stagger sibling cards inside grids for smooth cascade motion
  document.querySelectorAll(".pledges-grid, .dev-grid, .services-grid, .gallery-grid").forEach((grid) => {
    grid.querySelectorAll(".reveal").forEach((card, i) => {
      card.style.transitionDelay = `${Math.min(i * 65, 390)}ms`;
    });
  });

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
    );
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("visible"));
  }

  /* 4. Development Plan Filter */
  const filterBtns = document.querySelectorAll(".filter-btn");
  const devCards = document.querySelectorAll(".dev-card");
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.dataset.filter;
      filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
      devCards.forEach((card) => {
        card.classList.toggle("hidden-card", filter !== "all" && card.dataset.category !== filter);
      });
    });
  });

  /* 5. Gallery Lightbox */
  const galleryItems = Array.from(document.querySelectorAll(".gallery-item"));
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxClose = document.getElementById("lightboxClose");
  const lightboxPrev = document.getElementById("lightboxPrev");
  const lightboxNext = document.getElementById("lightboxNext");
  let activeGalleryIndex = 0;

  function showGalleryImage(index) {
    activeGalleryIndex = (index + galleryItems.length) % galleryItems.length;
    const item = galleryItems[activeGalleryIndex];
    const img = item.querySelector("img");
    const cap = item.querySelector(".gallery-caption");
    lightboxImg.src = img.currentSrc || img.src;
    lightboxImg.alt = img.alt;
    lightboxCaption.textContent = cap ? cap.textContent : img.alt;
  }

  galleryItems.forEach((item, idx) => {
    item.addEventListener("click", () => {
      showGalleryImage(idx);
      lightbox.hidden = false;
      document.body.style.overflow = "hidden";
      lightboxClose.focus();
    });
  });

  function closeLightbox() {
    lightbox.hidden = true;
    document.body.style.overflow = "";
  }

  lightboxClose.addEventListener("click", closeLightbox);
  lightboxPrev.addEventListener("click", () => showGalleryImage(activeGalleryIndex - 1));
  lightboxNext.addEventListener("click", () => showGalleryImage(activeGalleryIndex + 1));
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!lightbox.hidden) closeLightbox();
    } else if (!lightbox.hidden) {
      if (e.key === "ArrowLeft") showGalleryImage(activeGalleryIndex - 1);
      if (e.key === "ArrowRight") showGalleryImage(activeGalleryIndex + 1);
    }
  });

  /* 7. Citizen Feedback Form */
  const feedbackForm = document.getElementById("feedbackForm");
  const formError = document.getElementById("formError");
  const formSuccess = document.getElementById("formSuccess");
  const resetFormBtn = document.getElementById("resetFormBtn");

  feedbackForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("citizenName").value.trim();
    const phone = document.getElementById("citizenPhone").value.trim();
    const ward = document.getElementById("citizenWard").value;
    const topic = document.getElementById("citizenTopic").value;
    const message = document.getElementById("citizenMessage").value.trim();

    if (!name || !phone || !message) {
      formError.textContent = "অনুগ্রহ করে নাম, মোবাইল নম্বর এবং আপনার বার্তা পূরণ করুন।";
      formError.hidden = false;
      return;
    }
    if (phone.length < 8) {
      formError.textContent = "অনুগ্রহ করে একটি সঠিক মোবাইল নম্বর লিখুন।";
      formError.hidden = false;
      return;
    }

    const submitBtn = feedbackForm.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    formError.hidden = true;

    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, ward, topic, message })
      });
      const data = await res.json();
      if (!res.ok) {
        formError.textContent = data.error || "বার্তা পাঠানো যায়নি। পুনরায় চেষ্টা করুন।";
        formError.hidden = false;
        return;
      }
      feedbackForm.hidden = true;
      formSuccess.hidden = false;
    } catch {
      formError.textContent = "সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। পরে আবার চেষ্টা করুন।";
      formError.hidden = false;
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  resetFormBtn.addEventListener("click", () => {
    feedbackForm.reset();
    formSuccess.hidden = true;
    feedbackForm.hidden = false;
  });
})();
