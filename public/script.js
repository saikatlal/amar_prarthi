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
  const voterSearchForm = document.getElementById("voterSearchForm");
  const searchSerial = document.getElementById("searchSerial");
  const searchName = document.getElementById("searchName");
  const searchFather = document.getElementById("searchFather");
  const searchMother = document.getElementById("searchMother");
  const searchVoterNo = document.getElementById("searchVoterNo");
  const searchDob = document.getElementById("searchDob");
  const voterWardFilter = document.getElementById("voterWardFilter");
  const voterClearBtn = document.getElementById("voterClearBtn");
  const verifySubmitBtn = document.getElementById("verifySubmitBtn");
  const resultsToolbar = document.getElementById("resultsToolbar");
  const voterCountText = document.getElementById("voterCountText");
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

  function openVoterSearchModal() {
    if (!voterSearchModal) return;
    voterSearchModal.hidden = false;
    syncBodyScrollLock();
    if (searchSerial) setTimeout(() => searchSerial.focus(), 50);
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

  if (voterModalClose) voterModalClose.addEventListener("click", closeVoterSearchModal);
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

  function resetPopupResults() {
    lastResults = [];
    verifyError.hidden = true;
    resultsToolbar.hidden = true;
    voterResultsGrid.hidden = true;
    voterTableWrap.hidden = true;
    voterEmpty.hidden = true;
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

  if (voterSearchForm) {
    voterSearchForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const serial = searchSerial.value.trim();
      const name = searchName.value.trim();
      const father = searchFather.value.trim();
      const mother = searchMother.value.trim();
      const voterNo = searchVoterNo.value.trim();
      const dob = searchDob.value.trim();
      const ward = voterWardFilter.value.trim();

      verifyError.hidden = true;
      voterEmpty.hidden = true;
      voterResultsGrid.hidden = true;
      voterTableWrap.hidden = true;
      resultsToolbar.hidden = true;

      if (!serial && !name && !father && !mother && !voterNo && !dob) {
        verifyError.textContent = "অনুগ্রহ করে কমপক্ষে যেকোনো একটি ঘর পূরণ করে সার্চ করুন।";
        verifyError.hidden = false;
        return;
      }

      verifySubmitBtn.disabled = true;
      verifySubmitBtn.textContent = "সার্চ হচ্ছে...";

      try {
        const params = new URLSearchParams();
        if (serial) params.set("serial", serial);
        if (name) params.set("name", name);
        if (father) params.set("father", father);
        if (mother) params.set("mother", mother);
        if (voterNo) params.set("voter_no", voterNo);
        if (dob) params.set("dob", dob);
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
        resultsToolbar.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } catch {
        verifyError.textContent = "সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।";
        verifyError.hidden = false;
      } finally {
        verifySubmitBtn.disabled = false;
        verifySubmitBtn.innerHTML = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2.2"/><path d="M20 20L16.5 16.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><span>সার্চ করুন</span>`;
      }
    });
  }

  if (voterClearBtn) {
    voterClearBtn.addEventListener("click", () => {
      searchSerial.value = "";
      searchName.value = "";
      searchFather.value = "";
      searchMother.value = "";
      searchVoterNo.value = "";
      searchDob.value = "";
      voterWardFilter.value = "";
      resetPopupResults();
      if (searchSerial) searchSerial.focus();
    });
  }

  function openVoterSlip(v) {
    if (!v || !infoModal) return;
    modalEyebrow.textContent = lastIsDemo ? "নমুনা ভোটার স্লিপ" : "ভোটার তথ্য স্লিপ";
    modalTitle.textContent = v.name;
    modalBody.innerHTML = `
      <div class="slip-a4-sheet">
        <div class="slip-header-banner">
          <img src="assets/horse-symbol.jpg" alt="ঘোড়া মার্কা" class="slip-horse-logo">
          <div class="slip-header-center">
            <div class="slip-header-line slip-header-title">ভোটার তথ্য স্লিপ</div>
            <div class="slip-header-line">ইউনিয়ন পরিষদ নির্বাচন-২০২৭</div>
            <div class="slip-header-line">কুলাঘাট ইউনিয়ন পরিষদ</div>
            <div class="slip-header-line">সদর, লালমনিরহাট।</div>
          </div>
          <img src="assets/idris-ali-portrait.jpg" alt="মোঃ ইদ্রিস আলী" class="slip-candidate-photo">
        </div>
        <div class="slip-box">
          <table class="slip-table">
            <tbody>
              <tr><th>ক্রমিক</th><td>${escapeHtml(v.serial || "-")}</td></tr>
              <tr><th>নাম</th><td><strong>${escapeHtml(v.name || "-")}</strong></td></tr>
              <tr><th>পিতা/স্বামীর নাম</th><td>${escapeHtml(v.father || "-")}</td></tr>
              <tr><th>মাতার নাম</th><td>${escapeHtml(v.mother || "-")}</td></tr>
              <tr><th>ভোটার নাম্বার</th><td>${escapeHtml(v.voter_no || "-")}</td></tr>
              <tr><th>জন্ম তারিখ</th><td>${escapeHtml(v.dob || "-")}</td></tr>
              <tr><th>গ্রামঃ</th><td>${escapeHtml(v.village || "-")}</td></tr>
            </tbody>
          </table>
        </div>
        <div class="slip-appeal-box">
          <p class="slip-appeal-text">প্রিয় ভোটার আপনার গুরুত্বপূর্ন ভোট টি চেয়ারম্যান পদপ্রার্থী আপনাদের সকলের পরিচিত মোঃ ইদ্রিস আলী কে ঘোড়া মার্কায় ভোট দিন</p>
        </div>
      </div>
      <div class="slip-actions">
        <button type="button" class="btn-secondary" id="closeSlipBtn">বন্ধ করুন</button>
        <button type="button" class="btn-primary" id="printSlipBtn">A4 স্লিপ প্রিন্ট করুন</button>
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
