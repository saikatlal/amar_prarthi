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
      if (infoModal && !infoModal.hidden) {
        closeSlipModal();
      } else if (voterSearchModal && !voterSearchModal.hidden) {
        closeVoterSearchModal();
      } else if (!lightbox.hidden) {
        closeLightbox();
      }
    } else if (!lightbox.hidden) {
      if (e.key === "ArrowLeft") showGalleryImage(activeGalleryIndex - 1);
      if (e.key === "ArrowRight") showGalleryImage(activeGalleryIndex + 1);
    }
  });

  /* 6. Voter Search Popup Modal */
  const voterSearchModal = document.getElementById("voterSearchModal");
  const voterModalClose = document.getElementById("voterModalClose");
  const voterModalStats = document.getElementById("voterModalStats");
  const voterDataNotice = document.getElementById("voterDataNotice");
  const voterSearchForm = document.getElementById("voterSearchForm");
  const voterQuery = document.getElementById("voterQuery");
  const voterWardFilter = document.getElementById("voterWardFilter");
  const verifySubmitBtn = document.getElementById("verifySubmitBtn");
  const voterClearBtn = document.getElementById("voterClearBtn");
  const resultsToolbar = document.getElementById("resultsToolbar");
  const voterCountText = document.getElementById("voterCountText");
  const voterPrompt = document.getElementById("voterPrompt");
  const verifyError = document.getElementById("verifyError");
  const voterResultsGrid = document.getElementById("voterResultsGrid");
  const voterTableWrap = document.getElementById("voterTableWrap");
  const voterTableBody = document.getElementById("voterTableBody");
  const voterEmpty = document.getElementById("voterEmpty");
  const viewBtns = document.querySelectorAll("#voterSearchModal .view-btn");

  const infoModal = document.getElementById("infoModal");
  const modalClose = document.getElementById("modalClose");
  const modalEyebrow = document.getElementById("modalEyebrow");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");

  let lastResults = [];
  let lastIsDemo = true;
  let currentView = "cards";
  let statsLoaded = false;

  function toBanglaDigits(num) {
    const map = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    return String(num).replace(/\d/g, (d) => map[d]);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function syncBodyScrollLock() {
    const anyOpen =
      (voterSearchModal && !voterSearchModal.hidden) ||
      (infoModal && !infoModal.hidden) ||
      (lightbox && !lightbox.hidden);
    document.body.style.overflow = anyOpen ? "hidden" : "";
  }

  async function loadVoterStats() {
    if (statsLoaded) return;
    try {
      const res = await fetch("/api/voters/stats");
      if (!res.ok) return;
      const stats = await res.json();
      statsLoaded = true;
      if (voterModalStats) {
        const label = stats.isDemo ? "নমুনা রেকর্ড" : "তালিকাভুক্ত ভোটার";
        voterModalStats.textContent = `${toBanglaDigits(stats.total)}টি ${label}`;
        voterModalStats.hidden = false;
      }
      if (voterDataNotice) {
        if (stats.isDemo) {
          voterDataNotice.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 8V12M12 16H12.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>বর্তমানে <strong>নমুনা (ডেমো) ডেটা</strong> দিয়ে সার্ভার চালু আছে। নিরাপত্তার স্বার্থে বাহির থেকে তালিকা আপলোড বা পুরো তালিকা দেখা যায় না—শুধু <strong>নাম/ভোটার নম্বর</strong> লিখে সার্চ করুন।</span>`;
        } else {
          voterDataNotice.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>নিরাপত্তার স্বার্থে বাহির থেকে পুরো ভোটার তালিকা দেখা বা পরিবর্তন করা যায় না। শুধু <strong>কমপক্ষে ২টি অক্ষর বা সংখ্যা</strong> লিখে নিজের ভোটার তথ্য ও ভোটকেন্দ্র যাচাই করুন।</span>`;
        }
      }
    } catch {
      // Ignore stats error silently
    }
  }

  function openVoterSearchModal() {
    if (!voterSearchModal) return;
    voterSearchModal.hidden = false;
    syncBodyScrollLock();
    loadVoterStats();
    if (voterQuery) setTimeout(() => voterQuery.focus(), 50);
  }

  function closeVoterSearchModal() {
    if (!voterSearchModal) return;
    voterSearchModal.hidden = true;
    syncBodyScrollLock();
  }

  document.querySelectorAll('a[href="/voter-search"]').forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      openVoterSearchModal();
    });
  });

  if (voterModalClose) {
    voterModalClose.addEventListener("click", closeVoterSearchModal);
  }
  if (voterSearchModal) {
    voterSearchModal.addEventListener("click", (e) => {
      if (e.target === voterSearchModal) closeVoterSearchModal();
    });
  }

  viewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      currentView = btn.dataset.view;
      viewBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      renderCurrentResults();
    });
  });

  function resetToPrompt() {
    lastResults = [];
    verifyError.hidden = true;
    resultsToolbar.hidden = true;
    voterResultsGrid.hidden = true;
    voterTableWrap.hidden = true;
    voterEmpty.hidden = true;
    voterPrompt.hidden = false;
  }

  function renderCurrentResults() {
    if (!lastResults.length) return;
    voterResultsGrid.hidden = currentView !== "cards";
    voterTableWrap.hidden = currentView !== "table";

    if (currentView === "cards") {
      voterResultsGrid.innerHTML = lastResults
        .map((v, idx) => `
          <article class="voter-card">
            <div class="voter-card-head">
              <h4>${escapeHtml(v.name)}</h4>
              <span class="voter-ward-badge">ক্রমিক: ${escapeHtml(v.serial || "-")}</span>
            </div>
            <div class="voter-meta-list">
              <span><strong>ক্রমিক:</strong> ${escapeHtml(v.serial || "-")}</span>
              <span><strong>নাম:</strong> ${escapeHtml(v.name || "-")}</span>
              <span><strong>পিতা/স্বামীর নাম:</strong> ${escapeHtml(v.father || "-")}</span>
              <span><strong>মাতার নাম:</strong> ${escapeHtml(v.mother || "-")}</span>
              <span><strong>ভোটার নাম্বার:</strong> ${escapeHtml(v.voter_no || "-")}</span>
              <span><strong>জন্ম তারিখ:</strong> ${escapeHtml(v.dob || "-")}</span>
              <span><strong>গ্রামঃ</strong> ${escapeHtml(v.village || "-")}</span>
            </div>
            <button type="button" class="voter-slip-btn" data-voter-idx="${idx}">তথ্য স্লিপ দেখুন / প্রিন্ট</button>
          </article>
        `)
        .join("");

      voterResultsGrid.querySelectorAll(".voter-slip-btn").forEach((btn) => {
        btn.addEventListener("click", () => openVoterSlip(lastResults[Number(btn.dataset.voterIdx)]));
      });
    } else {
      voterTableBody.innerHTML = lastResults
        .map((v, idx) => `
          <tr>
            <td>${escapeHtml(v.serial || "-")}</td>
            <td><strong>${escapeHtml(v.name || "-")}</strong></td>
            <td>${escapeHtml(v.father || "-")}</td>
            <td>${escapeHtml(v.mother || "-")}</td>
            <td>${escapeHtml(v.voter_no || "-")}</td>
            <td>${escapeHtml(v.dob || "-")}</td>
            <td>${escapeHtml(v.village || "-")}</td>
            <td><button type="button" class="table-slip-btn" data-voter-idx="${idx}">স্লিপ</button></td>
          </tr>
        `)
        .join("");

      voterTableBody.querySelectorAll(".table-slip-btn").forEach((btn) => {
        btn.addEventListener("click", () => openVoterSlip(lastResults[Number(btn.dataset.voterIdx)]));
      });
    }
  }

  let searchTimer = null;

  async function performVoterSearch({ showMinLenError = true } = {}) {
    const q = voterQuery.value.trim();
    const ward = voterWardFilter.value.trim();

    verifyError.hidden = true;
    voterPrompt.hidden = true;
    voterEmpty.hidden = true;
    voterResultsGrid.hidden = true;
    voterTableWrap.hidden = true;
    resultsToolbar.hidden = true;

    if (q.length < 2) {
      if (showMinLenError) {
        verifyError.textContent = "তথ্য যাচাই করতে কমপক্ষে ২টি অক্ষর বা সংখ্যা লিখুন।";
        verifyError.hidden = false;
      } else {
        resetToPrompt();
      }
      return;
    }

    verifySubmitBtn.disabled = true;
    verifySubmitBtn.textContent = "সার্চ হচ্ছে...";

    try {
      const params = new URLSearchParams({ q });
      if (ward) params.set("ward", ward);
      const res = await fetch(`/api/voters/verify?${params.toString()}`);
      const data = await res.json();

      if (!res.ok) {
        verifyError.textContent = data.error || "তথ্য যাচাই করা যায়নি।";
        verifyError.hidden = false;
        return;
      }

      lastIsDemo = Boolean(data.isDemo);
      lastResults = data.results || [];

      if (lastResults.length === 0) {
        voterEmpty.hidden = false;
        return;
      }

      const modeLabel = lastIsDemo ? "নমুনা ফলাফল" : "মিলে যাওয়া তথ্য";
      const extraNote = data.truncated ? ` (প্রথম ${toBanglaDigits(lastResults.length)}টি প্রদর্শিত)` : "";
      voterCountText.textContent = `মোট ${toBanglaDigits(data.matchCount)}টি ${modeLabel} পাওয়া গেছে${extraNote}`;
      resultsToolbar.hidden = false;
      renderCurrentResults();
    } catch {
      verifyError.textContent = "সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।";
      verifyError.hidden = false;
    } finally {
      verifySubmitBtn.disabled = false;
      verifySubmitBtn.textContent = "সার্চ করুন";
    }
  }

  if (voterSearchForm) {
    voterSearchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      clearTimeout(searchTimer);
      performVoterSearch({ showMinLenError: true });
    });
  }

  if (voterQuery) {
    voterQuery.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        performVoterSearch({ showMinLenError: false });
      }, 280);
    });
  }

  if (voterWardFilter) {
    voterWardFilter.addEventListener("change", () => {
      if (voterQuery && voterQuery.value.trim().length >= 2) {
        clearTimeout(searchTimer);
        performVoterSearch({ showMinLenError: false });
      }
    });
  }

  if (voterClearBtn) {
    voterClearBtn.addEventListener("click", () => {
      voterQuery.value = "";
      voterWardFilter.value = "";
      resetToPrompt();
      voterQuery.focus();
    });
  }

  function openVoterSlip(v) {
    if (!v || !infoModal) return;
    modalEyebrow.textContent = lastIsDemo ? "নমুনা ভোটার স্লিপ" : "ভোটার তথ্য স্লিপ";
    modalTitle.textContent = v.name;
    modalBody.innerHTML = `
      <div class="slip-box">
        <div class="slip-row"><span>ক্রমিক</span><strong>${escapeHtml(v.serial || "-")}</strong></div>
        <div class="slip-row"><span>নাম</span><strong>${escapeHtml(v.name || "-")}</strong></div>
        <div class="slip-row"><span>পিতা/স্বামীর নাম</span><strong>${escapeHtml(v.father || "-")}</strong></div>
        <div class="slip-row"><span>মাতার নাম</span><strong>${escapeHtml(v.mother || "-")}</strong></div>
        <div class="slip-row"><span>ভোটার নাম্বার</span><strong>${escapeHtml(v.voter_no || "-")}</strong></div>
        <div class="slip-row"><span>জন্ম তারিখ</span><strong>${escapeHtml(v.dob || "-")}</strong></div>
        <div class="slip-row"><span>গ্রামঃ</span><strong>${escapeHtml(v.village || "-")}</strong></div>
      </div>
      <p class="slip-foot">কুলাঘাট ইউনিয়ন পরিষদ, সদর, লালমনিরহাট • মোঃ ইদ্রিস আলী</p>
      <div class="slip-actions">
        <button type="button" class="btn-secondary" id="closeSlipBtn">বন্ধ করুন</button>
        <button type="button" class="btn-primary" id="printSlipBtn">স্লিপ প্রিন্ট করুন</button>
      </div>
    `;
    infoModal.hidden = false;
    syncBodyScrollLock();
    modalClose.focus();
    document.getElementById("printSlipBtn").addEventListener("click", () => window.print());
    document.getElementById("closeSlipBtn").addEventListener("click", closeSlipModal);
  }

  function closeSlipModal() {
    if (!infoModal) return;
    infoModal.hidden = true;
    syncBodyScrollLock();
  }

  if (modalClose) modalClose.addEventListener("click", closeSlipModal);
  if (infoModal) {
    infoModal.addEventListener("click", (e) => {
      if (e.target === infoModal) closeSlipModal();
    });
  }

})();
