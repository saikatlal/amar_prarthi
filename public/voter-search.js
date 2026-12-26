/* ==========================================================================
   ভোটার তথ্য যাচাই (Public Read-Only Client)
   Talks exclusively to Node.js backend:
   - GET /api/voters/stats
   - GET /api/voters/verify?q=...&ward=...
   (NO upload, NO delete, NO full list dump exposed to public)
   ========================================================================== */

(() => {
  const header = document.getElementById("siteHeader");
  const navToggle = document.getElementById("navToggle");
  const primaryNav = document.getElementById("primaryNav");

  /* 1. Sticky Header, Progress Bar, Back-to-Top & Mobile Drawer */
  const scrollProgress = document.getElementById("scrollProgress");
  const backToTop = document.getElementById("backToTop");

  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    header.classList.toggle("scrolled", y > 20);
    if (scrollProgress) {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      scrollProgress.style.width = `${h > 0 ? Math.min(100, (y / h) * 100) : 0}%`;
    }
    if (backToTop) backToTop.classList.toggle("visible", y > 360);
  }, { passive: true });

  if (backToTop) {
    backToTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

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

  const openSerialSearchBtn = document.getElementById("openSerialSearchBtn");
  const voterSearchModal = document.getElementById("voterSearchModal");
  const voterSearchModalClose = document.getElementById("voterSearchModalClose");
  const searchSerial = document.getElementById("searchSerial");
  const searchName = document.getElementById("searchName");
  const searchFather = document.getElementById("searchFather");
  const searchMother = document.getElementById("searchMother");
  const searchVoterNo = document.getElementById("searchVoterNo");
  const searchDob = document.getElementById("searchDob");
  const voterWardFilter = document.getElementById("voterWardFilter");
  const voterSearchForm = document.getElementById("voterSearchForm");
  const voterClearBtn = document.getElementById("voterClearBtn");
  const verifySubmitBtn = document.getElementById("verifySubmitBtn");
  const popupVerifyError = document.getElementById("popupVerifyError");
  const resultsToolbar = document.getElementById("resultsToolbar");
  const voterCountText = document.getElementById("voterCountText");
  const voterPrompt = document.getElementById("voterPrompt");
  const verifyError = document.getElementById("verifyError");
  const voterResultsGrid = document.getElementById("voterResultsGrid");
  const voterTableWrap = document.getElementById("voterTableWrap");
  const voterTableBody = document.getElementById("voterTableBody");
  const voterEmpty = document.getElementById("voterEmpty");
  const voterDataNotice = document.getElementById("voterDataNotice");
  const heroRecordCount = document.getElementById("heroRecordCount");
  const heroRecordLabel = document.getElementById("heroRecordLabel");
  const viewBtns = document.querySelectorAll(".view-btn");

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

  /* 2. Load Aggregate Stats Only (Zero Personal Data) */
  async function loadStats() {
    try {
      const res = await fetch("/api/voters/stats");
      if (!res.ok) return;
      const stats = await res.json();
      if (heroRecordCount) heroRecordCount.textContent = `${toBanglaDigits(stats.total)}টি`;
      if (heroRecordLabel) heroRecordLabel.textContent = stats.isDemo ? "নমুনা রেকর্ড লোডকৃত" : "তালিকাভুক্ত ভোটার";
      const subEl = voterDataNotice.querySelector(".voter-notice-sub");
      if (subEl) {
        if (stats.isDemo) {
          subEl.innerHTML = `বর্তমানে <strong>নমুনা (ডেমো) ডেটা</strong> দিয়ে সার্ভার চালু আছে। নিরাপত্তার স্বার্থে বাহির থেকে তালিকা আপলোড বা পুরো তালিকা দেখা যায় না—শুধু <strong>নাম/ভোটার নম্বর</strong> লিখে যাচাই করা যাবে।`;
        } else {
          subEl.innerHTML = `নিরাপত্তার স্বার্থে বাহির থেকে পুরো ভোটার তালিকা দেখা বা পরিবর্তন করা যায় না। শুধু <strong>কমপক্ষে ২টি অক্ষর বা সংখ্যা</strong> লিখে নিজের ভোটার তথ্য ও ভোটকেন্দ্র যাচাই করুন।`;
        }
      }
    } catch {
      heroRecordCount.textContent = "—";
    }
  }

  /* 3. View Switcher */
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

  function syncBodyLock() {
    const anyOpen = (voterSearchModal && !voterSearchModal.hidden) || (infoModal && !infoModal.hidden);
    document.body.style.overflow = anyOpen ? "hidden" : "";
  }

  function openSearchPopup() {
    if (!voterSearchModal) return;
    if (popupVerifyError) popupVerifyError.hidden = true;
    voterSearchModal.hidden = false;
    syncBodyLock();
    if (searchSerial) setTimeout(() => searchSerial.focus(), 50);
  }

  function closeSearchPopup() {
    if (!voterSearchModal) return;
    voterSearchModal.hidden = true;
    syncBodyLock();
  }

  if (openSerialSearchBtn) {
    openSerialSearchBtn.addEventListener("click", openSearchPopup);
  }
  if (voterSearchModalClose) {
    voterSearchModalClose.addEventListener("click", closeSearchPopup);
  }
  if (voterSearchModal) {
    voterSearchModal.addEventListener("click", (e) => {
      if (e.target === voterSearchModal) closeSearchPopup();
    });
  }

  /* 4. Call Verification API from Popup -> Close Popup -> Show Results on Main Page */
  voterSearchForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const serial = searchSerial.value.trim();
    const name = searchName.value.trim();
    const father = searchFather.value.trim();
    const mother = searchMother.value.trim();
    const voterNo = searchVoterNo.value.trim();
    const dob = searchDob.value.trim();
    const ward = voterWardFilter.value.trim();

    if (popupVerifyError) popupVerifyError.hidden = true;

    if (!serial && !name && !father && !mother && !voterNo && !dob) {
      if (popupVerifyError) {
        popupVerifyError.textContent = "অনুগ্রহ করে কমপক্ষে যেকোনো একটি ঘর পূরণ করে সার্চ করুন।";
        popupVerifyError.hidden = false;
      }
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
        if (popupVerifyError) {
          popupVerifyError.textContent = data.error || "তথ্য যাচাই করা যায়নি।";
          popupVerifyError.hidden = false;
        }
        return;
      }

      // Close popup and render results on the MAIN page
      closeSearchPopup();
      verifyError.hidden = true;
      voterPrompt.hidden = true;
      voterEmpty.hidden = true;
      voterResultsGrid.hidden = true;
      voterTableWrap.hidden = true;
      resultsToolbar.hidden = true;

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
      if (popupVerifyError) {
        popupVerifyError.textContent = "সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।";
        popupVerifyError.hidden = false;
      }
    } finally {
      verifySubmitBtn.disabled = false;
      verifySubmitBtn.textContent = "সার্চ করুন";
    }
  });

  voterClearBtn.addEventListener("click", () => {
    searchSerial.value = "";
    searchName.value = "";
    searchFather.value = "";
    searchMother.value = "";
    searchVoterNo.value = "";
    searchDob.value = "";
    voterWardFilter.value = "";
    if (popupVerifyError) popupVerifyError.hidden = true;
    resetToPrompt();
    if (searchSerial) searchSerial.focus();
  });

  /* 5. Printable A4 Voter Slip Modal */
  function openVoterSlip(v) {
    if (!v) return;
    modalEyebrow.textContent = lastIsDemo ? "নমুনা ভোটার স্লিপ" : "ভোটার তথ্য স্লিপ";
    modalTitle.textContent = v.name;
    modalBody.innerHTML = `
      <div class="slip-a4-sheet">
        <div class="slip-header-banner">
          <img src="assets/horse-symbol.jpg" alt="ঘোড়া মার্কা" class="slip-horse-logo">
          <div class="slip-header-line slip-header-title">ভোটার তথ্য স্লিপ</div>
          <div class="slip-header-line">ইউনিয়ন পরিষদ নির্বাচন-২০২৭</div>
          <div class="slip-header-line">কুলাঘাট ইউনিয়ন পরিষদ</div>
          <div class="slip-header-line">সদর, লালমনিরহাট।</div>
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
    document.body.style.overflow = "hidden";
    modalClose.focus();
    document.getElementById("printSlipBtn").addEventListener("click", () => window.print());
    document.getElementById("closeSlipBtn").addEventListener("click", closeModal);
  }

  function closeModal() {
    infoModal.hidden = true;
    syncBodyLock();
  }

  modalClose.addEventListener("click", closeModal);
  infoModal.addEventListener("click", (e) => {
    if (e.target === infoModal) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (infoModal && !infoModal.hidden) {
        closeModal();
      } else if (voterSearchModal && !voterSearchModal.hidden) {
        closeSearchPopup();
      }
    }
  });

  loadStats();
})();
