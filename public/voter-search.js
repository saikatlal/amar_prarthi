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

  const voterQuery = document.getElementById("voterQuery");
  const voterWardFilter = document.getElementById("voterWardFilter");
  const voterSearchForm = document.getElementById("voterSearchForm");
  const voterClearBtn = document.getElementById("voterClearBtn");
  const verifySubmitBtn = document.getElementById("verifySubmitBtn");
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
      heroRecordCount.textContent = `${toBanglaDigits(stats.total)}টি`;
      heroRecordLabel.textContent = stats.isDemo ? "নমুনা রেকর্ড লোডকৃত" : "তালিকাভুক্ত ভোটার";
      if (stats.isDemo) {
        voterDataNotice.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 8V12M12 16H12.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>বর্তমানে <strong>নমুনা (ডেমো) ডেটা</strong> দিয়ে সার্ভার চালু আছে। নিরাপত্তার স্বার্থে বাহির থেকে তালিকা আপলোড বা পুরো তালিকা দেখা যায় না—শুধু <strong>নাম/ভোটার নম্বর</strong> লিখে যাচাই করা যাবে।</span>`;
      } else {
        voterDataNotice.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>নিরাপত্তার স্বার্থে বাহির থেকে পুরো ভোটার তালিকা দেখা বা পরিবর্তন করা যায় না। শুধু <strong>কমপক্ষে ২টি অক্ষর বা সংখ্যা</strong> লিখে নিজের ভোটার তথ্য ও ভোটকেন্দ্র যাচাই করুন।</span>`;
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

  /* 4. Call Node.js Read-Only Verification API */
  voterSearchForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = voterQuery.value.trim();
    const ward = voterWardFilter.value.trim();

    verifyError.hidden = true;
    voterPrompt.hidden = true;
    voterEmpty.hidden = true;
    voterResultsGrid.hidden = true;
    voterTableWrap.hidden = true;
    resultsToolbar.hidden = true;

    if (q.length < 2) {
      verifyError.textContent = "তথ্য যাচাই করতে কমপক্ষে ২টি অক্ষর বা সংখ্যা লিখুন।";
      verifyError.hidden = false;
      return;
    }

    verifySubmitBtn.disabled = true;
    verifySubmitBtn.textContent = "যাচাই হচ্ছে...";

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
      verifySubmitBtn.textContent = "যাচাই করুন";
    }
  });

  voterClearBtn.addEventListener("click", () => {
    voterQuery.value = "";
    voterWardFilter.value = "";
    resetToPrompt();
    voterQuery.focus();
  });

  /* 5. Printable Voter Slip Modal */
  function openVoterSlip(v) {
    if (!v) return;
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
    document.body.style.overflow = "hidden";
    modalClose.focus();
    document.getElementById("printSlipBtn").addEventListener("click", () => window.print());
    document.getElementById("closeSlipBtn").addEventListener("click", closeModal);
  }

  function closeModal() {
    infoModal.hidden = true;
    document.body.style.overflow = "";
  }

  modalClose.addEventListener("click", closeModal);
  infoModal.addEventListener("click", (e) => {
    if (e.target === infoModal) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !infoModal.hidden) closeModal();
  });

  loadStats();
})();
