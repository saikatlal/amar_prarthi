/* ==========================================================================
   অ্যাডমিন প্যানেল স্ক্রিপ্ট (Password-Protected Node.js API)
   ========================================================================== */

(() => {
  const loginCard = document.getElementById("loginCard");
  const loginForm = document.getElementById("loginForm");
  const loginError = document.getElementById("loginError");
  const adminPass = document.getElementById("adminPass");
  const logoutBtn = document.getElementById("logoutBtn");
  const adminDashboard = document.getElementById("adminDashboard");

  const adminTotal = document.getElementById("adminTotal");
  const adminMsgCount = document.getElementById("adminMsgCount");
  const adminMode = document.getElementById("adminMode");
  const adminMessagesBody = document.getElementById("adminMessagesBody");
  const noMessagesText = document.getElementById("noMessagesText");
  const refreshMessagesBtn = document.getElementById("refreshMessagesBtn");

  const adminCsvInput = document.getElementById("adminCsvInput");
  const downloadSampleCsvBtn = document.getElementById("downloadSampleCsvBtn");
  const resetDemoBtn = document.getElementById("resetDemoBtn");
  const csvStatus = document.getElementById("csvStatus");

  const addVoterForm = document.getElementById("addVoterForm");
  const addError = document.getElementById("addError");
  const addSuccess = document.getElementById("addSuccess");

  const adminFilterInput = document.getElementById("adminFilterInput");
  const adminTableBody = document.getElementById("adminTableBody");

  let allVoters = [];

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

  function showDashboard(show) {
    loginCard.hidden = show;
    adminDashboard.hidden = !show;
    logoutBtn.hidden = !show;
  }

  function updateStats(stats) {
    adminTotal.textContent = `${toBanglaDigits(stats.total)}টি`;
    if (adminMsgCount) adminMsgCount.textContent = `${toBanglaDigits(stats.totalMessages || 0)}টি`;
    const dbName = stats.engine && stats.engine.includes("MySQL") ? "MySQL" : "SQLite";
    adminMode.textContent = stats.isDemo ? `${dbName} • নমুনা` : `${dbName} • আসল তালিকা`;
  }

  async function loadMessages() {
    if (!adminMessagesBody) return;
    const res = await fetch("/api/admin/messages");
    if (!res.ok) return;
    const data = await res.json();
    if (data.stats) updateStats(data.stats);
    const list = data.messages || [];
    noMessagesText.hidden = list.length > 0;
    adminMessagesBody.innerHTML = list.map((m) => `
      <tr>
        <td><strong>${escapeHtml(m.name)}</strong></td>
        <td>${escapeHtml(m.phone)}</td>
        <td>${escapeHtml([m.ward, m.topic].filter(Boolean).join(" • ") || "-")}</td>
        <td>${escapeHtml(m.message)}</td>
        <td>${escapeHtml(new Date(m.created_at).toLocaleString("bn-BD"))}</td>
        <td><button type="button" class="btn-del btn-del-msg" data-id="${escapeHtml(m.id)}">মুছুন</button></td>
      </tr>
    `).join("");

    adminMessagesBody.querySelectorAll(".btn-del-msg").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("বার্তাটি মুছে ফেলতে চান?")) return;
        const delRes = await fetch(`/api/admin/messages/${encodeURIComponent(btn.dataset.id)}`, { method: "DELETE" });
        if (delRes.ok) loadMessages();
      });
    });
  }

  if (refreshMessagesBtn) refreshMessagesBtn.addEventListener("click", loadMessages);

  function renderAdminTable() {
    const q = adminFilterInput.value.trim().toLowerCase();
    const list = q
      ? allVoters.filter((v) => `${v.name} ${v.father} ${v.voter_no} ${v.village} ${v.center}`.toLowerCase().includes(q))
      : allVoters;

    adminTableBody.innerHTML = list.slice(0, 200).map((v) => `
      <tr>
        <td>${escapeHtml(v.serial || "-")}</td>
        <td><strong>${escapeHtml(v.name)}</strong></td>
        <td>${escapeHtml(v.father || "-")}</td>
        <td>${escapeHtml(v.voter_no || "-")}</td>
        <td><span class="voter-ward-badge">ওয়ার্ড ${escapeHtml(v.ward || "-")}</span></td>
        <td>${escapeHtml(v.center || "-")}</td>
        <td><button type="button" class="btn-del" data-id="${escapeHtml(v.id)}">মুছুন</button></td>
      </tr>
    `).join("");

    adminTableBody.querySelectorAll(".btn-del").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("আপনি কি নিশ্চিতভাবে এই রেকর্ডটি মুছে ফেলতে চান?")) return;
        const res = await fetch(`/api/admin/voters/${encodeURIComponent(btn.dataset.id)}`, { method: "DELETE" });
        if (res.ok) loadAdminVoters();
      });
    });
  }

  async function loadAdminVoters() {
    const res = await fetch("/api/admin/voters");
    if (res.status === 401) {
      showDashboard(false);
      return;
    }
    const data = await res.json();
    allVoters = data.voters || [];
    updateStats(data.stats);
    renderAdminTable();
    loadMessages();
  }

  async function checkSession() {
    const res = await fetch("/api/admin/status");
    const data = await res.json();
    if (data.authenticated) {
      showDashboard(true);
      loadAdminVoters();
    } else {
      showDashboard(false);
    }
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.hidden = true;
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: adminPass.value })
    });
    const data = await res.json();
    if (!res.ok) {
      loginError.textContent = data.error || "লগইন ব্যর্থ হয়েছে।";
      loginError.hidden = false;
      return;
    }
    adminPass.value = "";
    showDashboard(true);
    loadAdminVoters();
  });

  logoutBtn.addEventListener("click", async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    showDashboard(false);
  });

  adminCsvInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    csvStatus.hidden = true;
    const reader = new FileReader();
    reader.onload = async () => {
      const res = await fetch("/api/admin/upload-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: String(reader.result || "") })
      });
      const data = await res.json();
      csvStatus.hidden = false;
      if (!res.ok) {
        csvStatus.textContent = "ত্রুটি: " + (data.error || "আপলোড ব্যর্থ।");
        return;
      }
      csvStatus.textContent = `সফলভাবে ${toBanglaDigits(data.stats.total)}টি ভোটার রেকর্ড সার্ভারে সংরক্ষিত হয়েছে!`;
      loadAdminVoters();
    };
    reader.readAsText(file, "UTF-8");
  });

  downloadSampleCsvBtn.addEventListener("click", () => {
    const csvRows = [
      "serial,name,father,mother,ward,voter_no,village,center",
      "1,মোঃ আব্দুর রহিম,মৃত করিম উদ্দিন,মোছাঃ আমেনা বেগম,১,5201000101,কুলাঘাট বাজার,কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়",
      "2,মোছাঃ ফাতেমা খাতুন,মোঃ জব্বার আলী,মোছাঃ রাবেয়া বেগম,২,5201000212,বড়বাড়ি,বড়বাড়ি সরকারি প্রাথমিক বিদ্যালয়"
    ];
    const blob = new Blob(["\uFEFF" + csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kulaghat-voter-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  });

  resetDemoBtn.addEventListener("click", async () => {
    if (!confirm("নমুনা ডেটায় ফিরে যেতে চান?")) return;
    const res = await fetch("/api/admin/reset-demo", { method: "POST" });
    if (res.ok) {
      csvStatus.textContent = "নমুনা ডেটায় রিসেট সম্পন্ন হয়েছে।";
      csvStatus.hidden = false;
      loadAdminVoters();
    }
  });

  addVoterForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    addError.hidden = true;
    addSuccess.hidden = true;

    const payload = {
      serial: document.getElementById("vSerial").value.trim(),
      ward: document.getElementById("vWard").value.trim(),
      name: document.getElementById("vName").value.trim(),
      voter_no: document.getElementById("vNo").value.trim(),
      father: document.getElementById("vFather").value.trim(),
      mother: document.getElementById("vMother").value.trim(),
      village: document.getElementById("vVillage").value.trim(),
      center: document.getElementById("vCenter").value.trim()
    };

    const res = await fetch("/api/admin/voters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      addError.textContent = data.error || "রেকর্ড যোগ করা যায়নি।";
      addError.hidden = false;
      return;
    }
    addVoterForm.reset();
    addSuccess.textContent = "নতুন ভোটার রেকর্ড সফলভাবে যোগ হয়েছে!";
    addSuccess.hidden = false;
    loadAdminVoters();
  });

  adminFilterInput.addEventListener("input", renderAdminTable);

  checkSession();
})();
