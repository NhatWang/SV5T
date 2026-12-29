let adminUsername = "";
let adminRole = "";
let adminClassName = "";
let currentCentralStudentId = "";
let currentStudentDetailData = null;
let currentStudentDetailLevel = "truong";
let _activityParticipantsMap = {};

const categoryLabels = {
  daoDucTot: "Đạo đức tốt",
  hocTapTot: "Học tập tốt",
  theLucTot: "Thể lực tốt",
  tinhNguyenTot: "Tình nguyện tốt",
  hoiNhapTot: "Hội nhập tốt",
  khac: "Khác"
};

async function checkAdminSession() {
  try {
    const res = await fetch("/api/admin/me", {
      method: "GET",
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) {
      window.location.href = "/admin.html";
      return;
    }

    if (data.admin.mustChangePassword) {
      window.location.href = "/admin-change-password.html";
      return;
    }

    adminUsername = data.admin.username;
    adminRole = data.admin.role;
    adminClassName = data.admin.className || "";
    if (typeof initPushNotifications === "function") {
      await initPushNotifications("admin", { exempt: adminRole === "super_admin" });
    }

    initAdminDashboard();
  } catch (error) {
    console.error("Check admin session error:", error);
    window.location.href = "/admin.html";
  }
}

checkAdminSession();

function formatDateSafe(dateValue) {
  if (!dateValue) return "Chưa cập nhật";

  const date = new Date(dateValue);

  if (isNaN(date.getTime())) {
    return "Chưa cập nhật";
  }

  if (date.getFullYear() === 1970) {
    return "Chưa cập nhật";
  }

  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function formatAwardLevel(level) {
  if (level === "truong") return "Cấp Trường";
  if (level === "dhqg") return "Cấp ĐHQG-HCM";
  if (level === "thanh") return "Cấp Thành phố";
  if (level === "trung_uong") return "Cấp Trung ương";
  return "Chưa xác định";
}

function formatCategory(category) {
  return categoryLabels[category] || category || "Chưa rõ";
}

function formatAiValidity(value) {
  if (value === true) return "Đề xuất hợp lệ";
  if (value === false) return "Đề xuất chưa hợp lệ";
  return "Không xác định / cần kiểm tra";
}

function formatEvidenceStatus(status) {
  if (status === "pending") return "Đang chờ xử lý";
  if (status === "ai_valid") return "AI đánh giá hợp lệ";
  if (status === "ai_invalid") return "AI đánh giá không hợp lệ";
  if (status === "partial_valid") return "Hợp lệ một phần";
  if (status === "manual_review") return "Cần admin kiểm tra";
  if (status === "approved_by_admin") return "Đã duyệt";
  if (status === "rejected_by_admin") return "Từ chối";
  if (status === "rejected") return "Từ chối";
  if (status === "need_more_info") return "Cần bổ sung";
  return status || "Chưa cập nhật";
}

function formatQRVerification(evidence) {
  const qr = evidence?.qrVerification;
  if (!qr || !qr.hasQR) return "";
  if (qr.studentNameFound || qr.studentIdFound) {
    const parts = [];
    if (qr.ocrMethod === "vision" && qr.foundPage) {
      parts.push(`Vision OCR: trang ${qr.foundPage}`);
    } else if (qr.ocrMethod === "text") {
      parts.push("Text match");
    }
    if (qr.pdfFileName) parts.push(escapeHtml(qr.pdfFileName));
    const detail = parts.length ? ` — ${parts.join(" | ")}` : "";
    return `<br><small style="color:#065f46;background:#d1fae5;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px">QR xác nhận hợp lệ${detail}</small>`;
  }
  if (qr.error) {
    return `<br><small style="color:#6b7280;background:#f3f4f6;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px">QR lỗi: ${escapeHtml(qr.error)}</small>`;
  }
  return `<br><small style="color:#92400e;background:#fef3c7;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px">QR: Không tìm thấy tên sinh viên trong tài liệu</small>`;
}

function formatSv5tStatus(status) {
  if (status === "not_started") return "Chưa đăng ký hệ thống SV5T";
  if (status === "in_progress") return "Đang thực hiện";
  if (status === "completed") return "Hoàn thành 5/5";
  if (status === "submitted") return "Đã nộp xét duyệt";
  if (status === "approved") return "Đã duyệt";
  if (status === "rejected") return "Từ chối";
  return status || "Chưa cập nhật";
}

function showAdminTab(tabId, button) {
  document.querySelectorAll(".tab-content").forEach((tab) => {
    tab.classList.remove("active");
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.remove("active");
  });

  document.querySelectorAll(".sidebar-submenu button").forEach((btn) => {
    btn.classList.remove("active");
  });

  const tab = document.getElementById(tabId);

  if (tab) {
    tab.classList.add("active");
  }

  if (tabId === "technical") {
    openTechnicalTab();
  } else {
    stopTechnicalMonitoring();
  }

  if (button) {
    button.classList.add("active");
  }

  const uploadTabs = [
    "uploadStudents",
    "uploadClassAdmins",
    "uploadActivities"
  ];

  const uploadMenu = document.getElementById("uploadDataMenu");
  const uploadArrow = document.getElementById("uploadMenuArrow");

  if (uploadTabs.includes(tabId)) {
    if (uploadMenu) {
      uploadMenu.classList.add("open");
    }

    if (uploadArrow) {
      uploadArrow.textContent = "▴";
    }

    if (button) {
      button.classList.add("active");
    }
  }

  if (tabId === "centralEvidenceTab") {
    loadCentralEvidences();
  }

  if (tabId === "checkin") {
    loadCheckinSessions();
  }

  if (tabId === "mssvRequests") {
    loadMssvRequests();
  }

  if (window.innerWidth <= 768) closeSidebar();
}

async function loadClassSelectorForSuperAdmin() {
  if (adminRole !== "super_admin") return;

  const picker = document.getElementById("superAdminClassPicker");
  const select = document.getElementById("superAdminClassSelect");
  const table = document.getElementById("studentsTable");

  if (picker) {
    picker.classList.remove("hidden");
  }

  if (!select) return;

  select.innerHTML = `<option value="ALL">Tất cả chi Hội</option>`;

  try {
    const res = await fetch("/api/admin-dashboard/classes/summary", {
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) {
      if (table) {
        table.innerHTML = `<tr><td colspan="7">Không thể tải danh sách chi Hội.</td></tr>`;
      }
      return;
    }

    const summaries = (data.summaries || []).slice().sort((a, b) =>
      a.className.localeCompare(b.className, undefined, { numeric: true, sensitivity: "base" })
    );

    summaries.forEach((item) => {
      const option = document.createElement("option");
      option.value = item.className;
      option.textContent = item.className;
      select.appendChild(option);
    });

    loadAllStudents();
  } catch (error) {
    console.error("Load class selector error:", error);

    if (table) {
      table.innerHTML = `<tr><td colspan="7">Không thể kết nối server khi tải danh sách chi Hội.</td></tr>`;
    }
  }
}

function handleSuperAdminClassChange() {
  const select = document.getElementById("superAdminClassSelect");
  const val = select?.value;

  if (!val || val === "ALL") {
    loadAllStudents();
    return;
  }

  loadClassStudents(val);
}

window.handleSuperAdminClassChange = handleSuperAdminClassChange;
window.sortAndRenderStudents = sortAndRenderStudents;

async function loadAllStudents() {
  try {
    const res = await fetch("/api/admin-dashboard/all-students", { credentials: "include" });
    const data = await res.json();
    const table = document.getElementById("studentsTable");
    if (!table) return;

    const countLabel = document.getElementById("studentsCountLabel");
    if (countLabel) countLabel.textContent = `Tổng số sinh viên: ${data.totalStudents || 0}`;

    const sortSelect = document.getElementById("studentSortSelect");
    if (sortSelect) sortSelect.value = "";

    if (!data.success || !data.students.length) {
      table.innerHTML = `<tr><td colspan="7">Chưa có sinh viên nào.</td></tr>`;
      currentClassStudentsList = [];
      renderStudentsCompletionSummary([]);
      return;
    }

    currentClassStudentsList = data.students;
    renderStudentsCompletionSummary(data.students);
    renderStudentsTable(data.students);
  } catch (error) {
    console.error("Load all students error:", error);
  }
}

function setupSuperAdminView() {
  const studentsTabBtn = document.getElementById("studentsTabBtn");
  const studentsTab = document.getElementById("students");

  if (studentsTabBtn) {
    studentsTabBtn.style.display = "block";
    studentsTabBtn.classList.remove("active");
  }

  if (studentsTab) {
    studentsTab.classList.remove("active");
  }

  const overviewBtn = document.getElementById("overviewTabBtn");
  showAdminTab("overview", overviewBtn);

  loadClassSelectorForSuperAdmin();
}

function initAdminDashboard() {
  const sortSelect = document.getElementById("studentSortSelect");
  if (sortSelect) {
    sortSelect.addEventListener("change", sortAndRenderStudents);
  }

  const adminInfo = document.getElementById("adminInfo");

  if (adminInfo) {
    adminInfo.textContent =
      adminRole === "super_admin"
        ? `Super Admin: ${adminUsername}`
        : `BCH chi Hội: ${adminClassName}`;
  }

  const adminClassUploadNote = document.getElementById("adminClassUploadNote");
  if (adminClassUploadNote) {
    adminClassUploadNote.style.display = adminRole === "admin" ? "" : "none";
  }

  if (adminRole === "admin") {
    const classSummaryTabBtn = document.getElementById("classSummaryTabBtn");

    if (classSummaryTabBtn) {
      classSummaryTabBtn.style.display = "none";
    }

    const evidenceTabBtn = document.getElementById("evidenceTabBtn");

    if (evidenceTabBtn) {
      evidenceTabBtn.style.display = "flex";
    }

    const collectiveEvaluationTabBtn = document.getElementById(
      "collectiveEvaluationTabBtn"
    );

    if (collectiveEvaluationTabBtn) {
      collectiveEvaluationTabBtn.style.display = "block";
    }

    const collectiveEvaluationPanel = document.getElementById(
      "collectiveEvaluationPanel"
    );

    if (collectiveEvaluationPanel) {
      collectiveEvaluationPanel.classList.remove("hidden");
    }

    const evaluationClassNameInput = document.getElementById("evaluationClassName");

    if (evaluationClassNameInput) {
      evaluationClassNameInput.value = adminClassName;
      evaluationClassNameInput.readOnly = true;
    }

    document.getElementById("overviewTitle").textContent =
      `Quản lý chi Hội ${adminClassName}`;

    document.getElementById("overviewDescription").textContent =
      "Bạn có thể xem tiến độ sinh viên, duyệt minh chứng, upload hoạt động và cập nhật đánh giá Chi Hội của chi Hội mình.";

    loadClassStudents(adminClassName);
    loadCollectiveProgress(adminClassName);
    loadAllEvidences();
    loadUploadedActivities();
    loadOverviewStats();
    fetchPendingBadge();
    setInterval(fetchPendingBadge, 60000);
  }

  if (adminRole === "super_admin") {
    document.getElementById("overviewTitle").textContent =
      "Tổng quan Liên chi Hội";

    document.getElementById("overviewDescription").textContent =
      "Bạn có thể xem tiến độ tập thể các chi Hội, duyệt minh chứng toàn khoa, upload sinh viên và upload hoạt động.";

    const fixSection = document.getElementById("fixActivatedSection");
    if (fixSection) fixSection.classList.remove("hidden");

    const maintenanceSection = document.getElementById("maintenanceSection");
    if (maintenanceSection) maintenanceSection.classList.remove("hidden");

    const aiStatusSection = document.getElementById("aiStatusSection");
    if (aiStatusSection) aiStatusSection.classList.remove("hidden");

    const broadcastPushSection = document.getElementById("broadcastPushSection");
    if (broadcastPushSection) broadcastPushSection.classList.remove("hidden");

    const classSupportListSection = document.getElementById("classSupportListSection");
    if (classSupportListSection) classSupportListSection.classList.remove("hidden");

    const technicalTabBtn = document.getElementById("technicalTabBtn");
    if (technicalTabBtn) technicalTabBtn.classList.remove("hidden");

    loadMaintenanceStatus();
    loadClassSupportList();
    setupClassAdminReset();

    const collectiveEvaluationTabBtn = document.getElementById(
      "collectiveEvaluationTabBtn"
    );

    if (collectiveEvaluationTabBtn) {
      collectiveEvaluationTabBtn.style.display = "none";
    }

    const collectiveEvaluationPanel = document.getElementById(
      "collectiveEvaluationPanel"
    );

    if (collectiveEvaluationPanel) {
      collectiveEvaluationPanel.classList.add("hidden");
    }

    setupSuperAdminView();

    loadAllEvidences();
    loadAllCollectiveProgress();
    loadUploadedActivities();
    loadOverviewStats();
    fetchPendingBadge();
    setInterval(fetchPendingBadge, 60000);
  }
}

async function fetchPendingBadge() {
  try {
    const res = await fetch("/api/admin/evidences/pending-count", { credentials: "include" });
    if (!res.ok) return;
    const data = await res.json();
    if (!data.success) return;

    const schoolBadge = document.getElementById("evidencePendingBadge");
    const centralBadge = document.getElementById("centralEvidencePendingBadge");

    if (schoolBadge) {
      schoolBadge.textContent = data.schoolPending;
      schoolBadge.classList.toggle("hidden", data.schoolPending === 0);
    }
    if (centralBadge) {
      centralBadge.textContent = data.centralPending;
      centralBadge.classList.toggle("hidden", data.centralPending === 0);
    }
  } catch {}

  try {
    const res = await fetch("/api/admin-dashboard/mssv-requests?status=pending", { credentials: "include" });
    if (!res.ok) return;
    const data = await res.json();
    if (!data.success) return;

    const badge = document.getElementById("mssvRequestsPendingBadge");
    const count = (data.requests || []).length;

    if (badge) {
      badge.textContent = count;
      badge.classList.toggle("hidden", count === 0);
    }
  } catch {}
}

let currentClassStudentsList = [];

async function loadClassStudents(className) {
  if (!className) return;

  try {
    const res = await fetch(
      `/api/admin-dashboard/class/${encodeURIComponent(className)}/students`,
      { credentials: "include" }
    );

    const data = await res.json();
    const table = document.getElementById("studentsTable");
    if (!table) return;

    table.innerHTML = "";

    const countLabel = document.getElementById("studentsCountLabel");
    if (countLabel) {
      countLabel.textContent = `Tổng số sinh viên: ${data.totalStudents || 0}`;
    }

    const sortSelect = document.getElementById("studentSortSelect");
    if (sortSelect) sortSelect.value = "";

    if (!data.success || data.students.length === 0) {
      table.innerHTML = `<tr><td colspan="7">Chưa có sinh viên trong chi Hội này.</td></tr>`;
      currentClassStudentsList = [];
      renderStudentsCompletionSummary([]);
      return;
    }

    currentClassStudentsList = data.students;
    renderStudentsCompletionSummary(data.students);
    renderStudentsTable(data.students);
  } catch (error) {
    console.error("Load class students error:", error);
  }
}

function isCompletedTruong(s) {
  return s.totalCompletedCriteria === 5;
}
function isCompletedDhqg(s) {
  return s.higherLevelStatus?.dhqg?.isCompleted === true;
}
function isCompletedThanh(s) {
  return s.higherLevelStatus?.thanh?.isCompleted === true;
}
function isCompletedTrungUong(s) {
  return s.centralSummary?.isCentralQualified === true;
}

function renderStudentsCompletionSummary(students) {
  const el = document.getElementById("studentsCompletionSummary");
  if (!el) return;

  if (!students || students.length === 0) {
    el.style.display = "none";
    el.innerHTML = "";
    return;
  }

  const cTruong = students.filter(isCompletedTruong).length;
  const cDhqg = students.filter(isCompletedDhqg).length;
  const cThanh = students.filter(isCompletedThanh).length;
  const cTrungUong = students.filter(isCompletedTrungUong).length;
  const total = students.length;

  el.style.display = "";
  el.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:10px;padding:12px 14px;background:var(--bg-card,#f9fafb);border:1px solid var(--border);border-radius:8px;font-size:0.88rem;">
      <span style="font-weight:700;color:var(--text);margin-right:4px;align-self:center;">Nhận xét tổng:</span>
      <span style="padding:4px 10px;border-radius:20px;background:#dbeafe;color:#1d4ed8;font-weight:600;">
        Cấp Trường: <strong>${cTruong}/${total}</strong>
      </span>
      <span style="padding:4px 10px;border-radius:20px;background:#ede9fe;color:#6d28d9;font-weight:600;">
        Cấp ĐHQG: <strong>${cDhqg}/${total}</strong>
      </span>
      <span style="padding:4px 10px;border-radius:20px;background:#dcfce7;color:#15803d;font-weight:600;">
        Cấp Thành phố: <strong>${cThanh}/${total}</strong>
      </span>
      <span style="padding:4px 10px;border-radius:20px;background:#fef3c7;color:#b45309;font-weight:600;">
        Cấp Trung ương: <strong>${cTrungUong}/${total}</strong>
      </span>
    </div>
  `;
}

function sortAndRenderStudents() {
  const sortKey = document.getElementById("studentSortSelect")?.value || "";
  if (!currentClassStudentsList.length) {
    console.warn("[sort] currentClassStudentsList trống, không có dữ liệu để sort.");
    return;
  }
  renderStudentsTable(currentClassStudentsList, sortKey);
}

function getProgressForLevel(student, level) {
  if (level === "truong") return student.totalCompletedCriteria || 0;
  if (level === "dhqg") return student.higherLevelStatus?.dhqg?.completedCount || 0;
  if (level === "thanh") return student.higherLevelStatus?.thanh?.completedCount || 0;
  if (level === "trungUong") return student.centralSummary?.mandatoryCompletedCount || 0;
  return 0;
}

function renderStudentsTable(students, sortKey = "") {
  const table = document.getElementById("studentsTable");
  if (!table) return;

  let list = [...students];

  if (sortKey === "truong") {
    list.sort((a, b) => {
      const diff = Number(isCompletedTruong(b)) - Number(isCompletedTruong(a));
      if (diff !== 0) return diff;
      const progDiff = getProgressForLevel(b, "truong") - getProgressForLevel(a, "truong");
      if (progDiff !== 0) return progDiff;
      return (a.fullName || "").localeCompare(b.fullName || "", "vi");
    });
  } else if (sortKey === "dhqg") {
    list.sort((a, b) => {
      const diff = Number(isCompletedDhqg(b)) - Number(isCompletedDhqg(a));
      if (diff !== 0) return diff;
      const progDiff = getProgressForLevel(b, "dhqg") - getProgressForLevel(a, "dhqg");
      if (progDiff !== 0) return progDiff;
      return (a.fullName || "").localeCompare(b.fullName || "", "vi");
    });
  } else if (sortKey === "thanh") {
    list.sort((a, b) => {
      const diff = Number(isCompletedThanh(b)) - Number(isCompletedThanh(a));
      if (diff !== 0) return diff;
      const progDiff = getProgressForLevel(b, "thanh") - getProgressForLevel(a, "thanh");
      if (progDiff !== 0) return progDiff;
      return (a.fullName || "").localeCompare(b.fullName || "", "vi");
    });
  } else if (sortKey === "trungUong") {
    list.sort((a, b) => {
      const diff = Number(isCompletedTrungUong(b)) - Number(isCompletedTrungUong(a));
      if (diff !== 0) return diff;
      const progDiff = getProgressForLevel(b, "trungUong") - getProgressForLevel(a, "trungUong");
      if (progDiff !== 0) return progDiff;
      return (a.fullName || "").localeCompare(b.fullName || "", "vi");
    });
  }

  table.innerHTML = "";
  list.forEach((student) => {
    const completedTruong = isCompletedTruong(student);
    const completedDhqg = isCompletedDhqg(student);
    const completedThanh = isCompletedThanh(student);
    const completedTrungUong = isCompletedTrungUong(student);

    const levelBadges = [
      completedTruong ? `<span style="display:inline-block;padding:3px 8px;border-radius:12px;background:#dbeafe;color:#1d4ed8;font-size:0.75rem;font-weight:600;white-space:nowrap;">Đã hoàn thành cấp Trường</span>` : "",
      completedDhqg ? `<span style="display:inline-block;padding:3px 8px;border-radius:12px;background:#ede9fe;color:#6d28d9;font-size:0.75rem;font-weight:600;white-space:nowrap;">Đã hoàn thành cấp ĐHQG</span>` : "",
      completedThanh ? `<span style="display:inline-block;padding:3px 8px;border-radius:12px;background:#dcfce7;color:#15803d;font-size:0.75rem;font-weight:600;white-space:nowrap;">Đã hoàn thành cấp Thành phố</span>` : "",
      completedTrungUong ? `<span style="display:inline-block;padding:3px 8px;border-radius:12px;background:#fef3c7;color:#b45309;font-size:0.75rem;font-weight:600;white-space:nowrap;">Đã hoàn thành cấp Trung ương</span>` : ""
    ].filter(Boolean).join("<br>");

    const row = document.createElement("tr");
    row.innerHTML = `
  <td>${escapeHtml(student.studentId)}</td>
  <td>
    <button class="student-detail-link" onclick="openStudentDetail('${escapeHtml(student.studentId)}')">
      ${escapeHtml(student.fullName)}
    </button>
  </td>
  <td>${escapeHtml(student.className)}</td>
  <td>${student.totalCompletedCriteria}/5 (${student.progressPercent}%)</td>
  <td>${formatSv5tStatus(student.sv5tStatus)}</td>
  <td style="min-width:160px;">${levelBadges}</td>
  <td>
    <button class="danger-btn" onclick="deleteStudent('${escapeHtml(student.studentId)}', '${escapeHtml(student.className)}')">Xóa</button>
  </td>
`;
    table.appendChild(row);
  });
}

async function loadCollectiveProgress(className) {
  if (!className) return;

  try {
    const res = await fetch(
      `/api/admin-dashboard/class/${encodeURIComponent(className)}/collective-progress`,
      {
        credentials: "include"
      }
    );

    const data = await res.json();

    if (!data.success) return;

    const collective = data.collectiveProgress;

    document.getElementById("collectiveClassName").textContent =
      `chi Hội ${data.className}`;

    document.getElementById("collectiveProgressFill").style.width =
      `${data.completedPercent}%`;

    document.getElementById("collectiveProgressText").innerHTML = `
      <strong>Kết quả tập thể:</strong>
      ${
        collective.isCollectiveAchieved
          ? `<span class="status-note success">Đạt danh hiệu tập thể Chi Hội</span>`
          : `<span class="status-note warning">Chưa đạt danh hiệu tập thể Chi Hội</span>`
      }
      <br><br>

      <strong>Sinh viên đạt SV5T:</strong>
      ${data.completedStudents}/${data.totalStudents} sinh viên
      (${data.completedPercent}%)
      <br>

      <strong>Yêu cầu tối thiểu:</strong>
      ${collective.requiredPercent}% sinh viên đạt SV5T
      ${
        collective.requiredStudentCount !== undefined
          ? `, tương đương tối thiểu ${collective.requiredStudentCount} sinh viên`
          : ""
      }
      <br>

      <strong>Ghi chú:</strong> ${collective.note}
    `;

    const categoryStats = document.getElementById("categoryStats");
    categoryStats.innerHTML = "";

    const checks = collective.checks || {};
    const criteria = collective.criteria || {};

    const checkItems = [
      {
        key: "chiHoiRatingStrong",
        label: criteria.chiHoiRatingStrong || "Chi Hội xếp loại Mạnh"
      },
      {
        key: "hasRegistrationForm",
        label: criteria.hasRegistrationForm || "Có hình thức đăng ký SV5T"
      },
      {
        key: "hasSupportActivities",
        label: criteria.hasSupportActivities || "Có hoạt động tạo môi trường SV5T"
      },
      {
        key: "enoughSv5tRate",
        label:
          criteria.enoughSv5tRate ||
          "Đạt tỷ lệ sinh viên SV5T theo quy mô Chi Hội"
      },
      {
        key: "noViolation",
        label: criteria.noViolation || "Không có sinh viên vi phạm"
      }
    ];

    const checkTitle = document.createElement("h4");
    checkTitle.textContent = "Điều kiện danh hiệu tập thể Chi Hội";
    categoryStats.appendChild(checkTitle);

    checkItems.forEach((item) => {
      const div = document.createElement("div");
      div.className = "activity-item";

      div.innerHTML = `
        ${checks[item.key] ? "✅" : "❌"}
        <strong>${item.label}</strong>
      `;

      categoryStats.appendChild(div);
    });

    const categoryTitle = document.createElement("h4");
    categoryTitle.textContent = "Thống kê từng tiêu chí SV5T";
    categoryStats.appendChild(categoryTitle);

    Object.keys(data.categoryStats).forEach((category) => {
      const item = data.categoryStats[category];

      const div = document.createElement("div");
      div.className = "activity-item";

      div.innerHTML = `
        <strong>${item.label}</strong>:
        ${item.completedCount}/${data.totalStudents} sinh viên đạt
        (${item.percent}%)
      `;

      categoryStats.appendChild(div);
    });
  } catch (error) {
    console.error("Load collective progress error:", error);
  }
}

async function loadAllCollectiveProgress() {
  try {
    const res = await fetch("/api/admin-dashboard/classes/summary", {
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) return;

    document.getElementById("collectiveClassName").textContent =
      "Tiến độ tập thể tất cả các chi Hội";

    const totalClasses = data.summaries.length;

    const achievedClasses = data.summaries.filter((item) => {
      return item.collectiveProgress?.isCollectiveAchieved === true;
    }).length;

    const averagePercent =
      totalClasses > 0
        ? Math.round(
            data.summaries.reduce((sum, item) => {
              return sum + item.completedPercent;
            }, 0) / totalClasses
          )
        : 0;

    document.getElementById("collectiveProgressFill").style.width =
      `${averagePercent}%`;

    document.getElementById("collectiveProgressText").innerHTML = `
      <strong>Kết quả tập thể:</strong>
      ${achievedClasses}/${totalClasses} chi Hội đạt danh hiệu tập thể Chi Hội
      <br>

      <strong>Tiến độ trung bình:</strong>
      ${averagePercent}%
    `;

    const categoryStats = document.getElementById("categoryStats");
    categoryStats.innerHTML = "";

    data.summaries.forEach((item) => {
      const collective = item.collectiveProgress || {};

      const requiredPercent = collective.requiredPercent || 0;
      const requiredStudentCount = collective.requiredStudentCount || 0;
      const isAchieved = collective.isCollectiveAchieved === true;

      const div = document.createElement("div");
      div.className = "activity-item";

      div.innerHTML = `
        ${isAchieved ? "✅" : "❌"}
        <strong>${item.className}</strong>:
        ${item.completedStudents}/${item.totalStudents} sinh viên đạt SV5T
        (${item.completedPercent}%).
        Yêu cầu: ${requiredPercent}% (${requiredStudentCount} sinh viên cần đạt).
        ${isAchieved ? "Đạt danh hiệu tập thể Chi Hội." : "Chưa đạt danh hiệu tập thể Chi Hội."}
      `;

      categoryStats.appendChild(div);
    });
  } catch (error) {
    console.error("Load all collective progress error:", error);
  }
}

let allEvidencesCache = [];

async function loadAllEvidences() {
  try {
    const awardLevel =
      document.getElementById("evidenceAwardLevelFilter")?.value || "";

    const status =
      document.getElementById("evidenceStatusFilter")?.value || "";

    const category =
      document.getElementById("evidenceCategoryFilter")?.value || "";

    const params = new URLSearchParams();

    if (awardLevel) params.append("awardLevel", awardLevel);
    if (status) params.append("status", status);
    if (category) params.append("category", category);

    const res = await fetch(
      `/api/admin-dashboard/evidences/all?${params.toString()}`,
      {
        credentials: "include"
      }
    );

    const data = await res.json();

    if (!data.success) {
      alert(data.message || "Không thể tải danh sách minh chứng.");
      return;
    }

    allEvidencesCache = data.evidences || [];
    applyEvidenceFilters();
  } catch (error) {
    console.error("Load evidences error:", error);
    alert("Không thể kết nối server khi tải minh chứng.");
  }
}

function applyEvidenceFilters() {
  const search = (document.getElementById("evidenceSearch")?.value || "").trim().toLowerCase();
  const sortDir = document.getElementById("evidenceClassSort")?.value || "";

  let list = [...allEvidencesCache];

  if (search) {
    list = list.filter((ev) => {
      const student = ev.student || {};
      return (
        (student.studentId || "").toLowerCase().includes(search) ||
        (student.fullName || "").toLowerCase().includes(search)
      );
    });
  }

  if (sortDir === "asc") {
    list.sort((a, b) =>
      (a.student?.className || "").localeCompare(b.student?.className || "", "vi", { numeric: true })
    );
  } else if (sortDir === "desc") {
    list.sort((a, b) =>
      (b.student?.className || "").localeCompare(a.student?.className || "", "vi", { numeric: true })
    );
  }

  renderEvidencesTable(list);
}

function renderEvidencesTable(evidences) {
  const tbody = document.getElementById("evidencesTable");

  if (!tbody) return;

  tbody.innerHTML = "";

  if (!evidences || evidences.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="9">Không có minh chứng nào.</td>
      </tr>
    `;
    return;
  }

  evidences.forEach((evidence) => {
    const row = document.createElement("tr");
    const student = evidence.student || {};

    const fileUrl = evidence.fileUrl
      ? evidence.fileUrl
      : evidence.filePath
      ? `/${evidence.filePath.replace(/\\/g, "/")}`
      : "";

    row.innerHTML = `
      <td>${evidence.studentId || ""}</td>

      <td>${student.fullName || "Chưa rõ"}</td>

      <td>${student.className || "Chưa cập nhật"}</td>

      <td>
        <span class="award-badge ${evidence.awardLevel || "truong"}">
          ${formatAwardLevel(evidence.awardLevel)}
        </span>
      </td>

      <td>${formatCategory(evidence.category)}</td>

      <td>
        ${
          fileUrl
            ? `<a href="${fileUrl}" target="_blank">Xem file</a>`
            : `<span>Chưa lưu R2 / không có file</span>`
        }
      </td>

      <td>
        <small>
          <strong>AI:</strong> ${formatAiValidity(evidence.aiResult?.isValid)}
          <br>
          <strong>Độ tin cậy:</strong> ${evidence.aiResult?.confidence || 0}%
          <br>
          <strong>Lý do:</strong> ${evidence.aiResult?.reason || "Không có"}
        </small>
      </td>

      <td>
        ${formatEvidenceStatus(evidence.status)}
        ${evidence.adminReview?.note ? `<br><small style="color:#92400e;background:#fef3c7;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px">Ghi chú: ${escapeHtml(evidence.adminReview.note)}</small>` : ""}
        ${formatQRVerification(evidence)}
      </td>

      <td>${renderEvidenceActions(evidence)}</td>
    `;

    tbody.appendChild(row);
  });
}

function formatKyNangEvidenceType(value) {
  if (value === "skill_course") {
    return "Khóa kỹ năng thực hành xã hội";
  }

  if (value === "skill_competition_award_khoa_or_above") {
    return "Giải cuộc thi kỹ năng từ cấp Khoa trở lên";
  }

  if (value === "skill_competition_award_truong_or_above") {
    return "Giải cuộc thi kỹ năng từ cấp Trường trở lên";
  }

  if (value === "skill_reporter_khoa_or_above") {
    return "Báo cáo viên chi Hội kỹ năng từ cấp Khoa trở lên";
  }

  if (value === "skill_reporter_truong_or_above") {
    return "Báo cáo viên chi Hội kỹ năng từ cấp Trường trở lên";
  }

  if (value === "union_association_award_truong_or_above") {
    return "Khen thưởng Đoàn/Hội từ cấp Trường trở lên";
  }

  if (value === "student_leader_competition_finalist_truong_or_above") {
    return "Chung kết thủ lĩnh sinh viên cấp Trường trở lên";
  }

  return "Không áp dụng";
}

function shouldShowManualEvidenceFields(evidence) {
  const confidence = Number(evidence.aiResult?.confidence || 0);
  const isValid = evidence.aiResult?.isValid;

  const matchedType = String(evidence.aiResult?.matchedType || "")
    .trim()
    .toLowerCase();

  const unknownMatchedType =
    !matchedType ||
    matchedType.includes("không xác định") ||
    matchedType.includes("khong xac dinh") ||
    matchedType.includes("unknown");

  return isValid !== true || confidence < 70 || unknownMatchedType;
}

function renderManualEvidenceFields(evidence) {
  if (!shouldShowManualEvidenceFields(evidence)) {
    return "";
  }

  if (evidence.category === "hoiNhapTot") {
    return `
      <div class="manual-evidence-fields">
        <label>Admin chọn nhóm Hội nhập</label>
        <select class="manual-subcriteria-select">
          <option value="">Chọn nhóm</option>
          <option value="ngoaiNgu">Ngoại ngữ</option>
          <option value="kyNang">Kỹ năng</option>
          <option value="hoiNhap">Hoạt động hội nhập</option>
        </select>

        <label>Loại minh chứng ngoại ngữ nếu chọn Ngoại ngữ</label>
<select class="manual-foreign-language-select">
  <option value="">Không áp dụng</option>
  <option value="course_score">Điểm học phần ngoại ngữ</option>
  <option value="language_certificate">Chứng chỉ ngoại ngữ</option>
  <option value="international_exchange">Giao lưu quốc tế / hội nghị / hội thảo quốc tế</option>
  <option value="integration_competition_award">Giải cuộc thi kiến thức hội nhập</option>
  <option value="foreign_language_academic_competition_award">Giải cuộc thi học thuật bằng ngoại ngữ</option>
</select>

        <label>Loại kỹ năng nếu chọn Kỹ năng</label>
        <select class="manual-ky-nang-select">
          <option value="">Không áp dụng</option>
          <option value="skill_course">Khóa kỹ năng thực hành xã hội</option>
          <option value="skill_competition_award_khoa_or_above">Giải cuộc thi kỹ năng từ cấp Khoa trở lên</option>
          <option value="skill_competition_award_truong_or_above">Giải cuộc thi kỹ năng từ cấp Trường trở lên</option>
          <option value="skill_reporter_khoa_or_above">Báo cáo viên chi Hội kỹ năng từ cấp Khoa trở lên</option>
          <option value="skill_reporter_truong_or_above">Báo cáo viên chi Hội kỹ năng từ cấp Trường trở lên</option>
          <option value="union_association_award_truong_or_above">Khen thưởng Đoàn/Hội từ cấp Trường trở lên</option>
          <option value="student_leader_competition_finalist_truong_or_above">Chung kết thủ lĩnh sinh viên cấp Trường trở lên</option>
        </select>

        <label>Loại hoạt động hội nhập nếu chọn Hoạt động hội nhập</label>
        <select class="manual-hoi-nhap-select">
          <option value="">Không áp dụng</option>
          <option value="international_exchange">Giao lưu quốc tế / hội nghị / hội thảo quốc tế</option>
          <option value="integration_competition_khoa_or_above">Cuộc thi tìm hiểu văn hóa/hội nhập từ cấp Khoa trở lên</option>
          <option value="integration_competition_award_truong_or_above">Giải Ba trở lên cuộc thi kiến thức hội nhập từ cấp Trường trở lên</option>
          <option value="foreign_language_academic_competition_award_truong_or_above">Giải Ba trở lên cuộc thi học thuật bằng ngoại ngữ</option>
          <option value="official_international_program_member">Thành viên chính thức chương trình quốc tế</option>
          <option value="international_program_volunteer">Tình nguyện viên chương trình quốc tế</option>
          <option value="integration_activity_truong_or_above">Hoạt động hội nhập từ cấp Trường trở lên</option>
        </select>
      </div>
    `;
  }

  if (evidence.category === "hocTapTot") {
    return `
      <div class="manual-evidence-fields">
        <label>Admin chọn loại minh chứng học tập</label>
        <select class="manual-academic-type-select">
          <option value="">Chọn loại học tập</option>
          <option value="hocThuat_3_activities">Hoạt động học thuật 1/3</option>
          <option value="nghienCuu">Nghiên cứu khoa học / khóa luận</option>
          <option value="sangTao">Ý tưởng sáng tạo / nghiên cứu</option>
          <option value="troGiang">Trợ giảng</option>
          <option value="baiBao">Bài báo / tham luận</option>
          <option value="doiTuyen">Đội tuyển học thuật</option>
          <option value="khac_direct">Minh chứng học thuật đạt trực tiếp</option>
        </select>
      </div>
    `;
  }

  if (evidence.category === "tinhNguyenTot") {
    return `
      <div class="manual-evidence-fields">
        <label>Số ngày tình nguyện admin xác nhận</label>
        <input
          class="manual-volunteer-days-input"
          type="number"
          min="0"
          step="1"
          placeholder="Ví dụ: 5"
        />

        <label>
          <input class="manual-volunteer-award-checkbox" type="checkbox" />
          Có khen thưởng / xác nhận tình nguyện
        </label>
      </div>
    `;
  }

  return "";
}

function renderEvidenceActions(evidence) {
  if (evidence.status === "approved_by_admin") {
    return `<span class="status-note success">Đã duyệt</span>`;
  }

  if (evidence.status === "rejected_by_admin") {
    return `<span class="status-note danger">Đã từ chối</span>`;
  }

  if (evidence.status === "pending") {
    return `<span class="status-note warning">AI đang kiểm tra</span>`;
  }

  return `
    ${renderManualEvidenceFields(evidence)}

    <button onclick="reviewEvidence('${evidence._id}', 'approved_by_admin', this)">
      Duyệt
    </button>

    <button onclick="reviewEvidence('${evidence._id}', 'rejected_by_admin', this)">
      Từ chối
    </button>

    <button onclick="reviewEvidence('${evidence._id}', 'need_more_info', this)">
      Bổ sung
    </button>
  `;
}

async function reviewEvidence(evidenceId, status, buttonElement) {
  const note = prompt("Nhập ghi chú duyệt minh chứng:", "");

  try {

    const row = buttonElement?.closest("tr");

const manualSubCriteria =
  row?.querySelector(".manual-subcriteria-select")?.value || "";

const manualForeignLanguageEvidenceType =
  row?.querySelector(".manual-foreign-language-select")?.value || "";

const manualKyNangEvidenceType =
  row?.querySelector(".manual-ky-nang-select")?.value || "";

const manualHoiNhapEvidenceType =
  row?.querySelector(".manual-hoi-nhap-select")?.value || "";

const manualAcademicEvidenceType =
  row?.querySelector(".manual-academic-type-select")?.value || "";

const manualVolunteerDays =
  row?.querySelector(".manual-volunteer-days-input")?.value || "";

const manualHasVolunteerAward =
  row?.querySelector(".manual-volunteer-award-checkbox")?.checked || false;
    const res = await fetch(
      `/api/admin-dashboard/evidences/${evidenceId}/review`,
      {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
  status,
  note: note || "",
  reviewedBy: adminUsername,

manualReview: {
  subCriteria: manualSubCriteria,
  foreignLanguageEvidenceType: manualForeignLanguageEvidenceType,
  kyNangEvidenceType: manualKyNangEvidenceType,
  hoiNhapEvidenceType: manualHoiNhapEvidenceType,
  academicEvidenceType: manualAcademicEvidenceType,
  volunteerDays: manualVolunteerDays,
  hasVolunteerAward: manualHasVolunteerAward
}
})
      }
    );

    const data = await res.json();

    if (!data.success) {
      alert(data.message || "Không thể xử lý minh chứng.");
      return;
    }

    updateEvidenceRowAfterReview(buttonElement, status);
    fetchPendingBadge();

    if (adminRole === "admin" && adminClassName) {
      loadClassStudents(adminClassName);
      loadCollectiveProgress(adminClassName);
    }

    if (adminRole === "super_admin") {
      loadAllCollectiveProgress();
    }
  } catch (error) {
    console.error("Review evidence error:", error);
    alert("Không thể duyệt minh chứng");
  }
}

function updateEvidenceRowAfterReview(buttonElement, status) {
  if (!buttonElement) return;

  const row = buttonElement.closest("tr");

  if (!row) return;

  const statusCell = row.children[7];
  const actionCell = row.children[8];

  if (!statusCell || !actionCell) return;

  statusCell.textContent = formatEvidenceStatus(status);

  if (status === "approved_by_admin") {
    actionCell.innerHTML = `<span class="status-note success">Đã duyệt</span>`;
    return;
  }

  if (status === "rejected_by_admin") {
    actionCell.innerHTML = `<span class="status-note danger">Đã từ chối</span>`;
    return;
  }

  if (status === "need_more_info") {
    actionCell.innerHTML = `<span class="status-note warning">Cần bổ sung</span>`;
  }
}

async function uploadStudentsExcel() {
  const fileInput = document.getElementById("studentExcelFile");
  const message = document.getElementById("uploadStudentsMessage");

  message.textContent = "";

  if (!fileInput.files[0]) {
    message.textContent = "Vui lòng chọn file Excel.";
    return;
  }

  const formData = new FormData();
  formData.append("file", fileInput.files[0]);

  try {
    const res = await fetch("/api/admin-dashboard/upload-students", {
      method: "POST",
      body: formData,
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) {
      message.textContent = data.message || "Upload thất bại.";
      return;
    }

    message.textContent = `${data.message}. Thêm mới: ${data.inserted || 0}`;

    if (data.success) {
      fileInput.value = "";

      if (adminRole === "admin" && adminClassName) {
        loadClassStudents(adminClassName);
        loadCollectiveProgress(adminClassName);
      }

      if (adminRole === "super_admin") {
        loadAllCollectiveProgress();
      }
    }
  } catch (error) {
    console.error("Upload students error:", error);
    message.textContent = "Không thể upload danh sách sinh viên.";
  }
}

async function uploadActivitiesExcel() {
  const fileInput = document.getElementById("activityExcelFile");
  const message = document.getElementById("uploadActivitiesMessage");

  message.textContent = "";

  if (!fileInput || !fileInput.files[0]) {
    message.textContent = "Vui lòng chọn file Excel hoạt động.";
    return;
  }

  const formData = new FormData();
  formData.append("file", fileInput.files[0]);

  try {
    const res = await fetch("/api/admin-dashboard/upload-activities", {
      method: "POST",
      body: formData,
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) {
      message.textContent = data.message || "Upload hoạt động thất bại.";
      return;
    }

    message.textContent =
      `Upload hoạt động thành công. Số hoạt động đã tạo: ${data.createdActivities || 0}.`;

    if (data.errors && data.errors.length > 0) {
      message.textContent += ` Có ${data.errors.length} dòng bị lỗi, vui lòng kiểm tra lại file Excel.`;
      console.warn("Upload activity row errors:", data.errors);
    }

    fileInput.value = "";

    await loadUploadedActivities();

    if (adminRole === "admin" && adminClassName) {
      await loadClassStudents(adminClassName);
      await loadCollectiveProgress(adminClassName);
    }

    if (adminRole === "super_admin") {
      await loadAllCollectiveProgress();
    }
  } catch (error) {
    console.error("Upload activities error:", error);
    message.textContent = "Không thể upload hoạt động.";
  }
}

async function updateCollectiveEvaluation() {
  let className = document.getElementById("evaluationClassName").value.trim();

  if (adminRole === "admin") {
    className = adminClassName;
  }

  const chiHoiRating = document.getElementById("chiHoiRating").value;
  const hasRegistrationForm =
    document.getElementById("hasRegistrationForm").checked;
  const hasSupportActivities =
    document.getElementById("hasSupportActivities").checked;
  const hasViolation = document.getElementById("hasViolation").checked;

  const message = document.getElementById("collectiveEvaluationMessage");

  message.textContent = "";
  message.className = "";

  if (!className) {
    message.textContent = "Vui lòng nhập tên chi Hội / Chi Hội";
    message.className = "msg-error";
    return;
  }

  try {
    const res = await fetch(
      `/api/admin-dashboard/class/${encodeURIComponent(className)}/collective-evaluation`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify({
          chiHoiRating,
          hasRegistrationForm,
          hasSupportActivities,
          hasViolation
        })
      }
    );

    const data = await res.json();

    if (!data.success) {
      message.textContent =
        data.message || "Không thể cập nhật đánh giá Chi Hội";
      message.className = "msg-error";
      return;
    }

    message.textContent = data.message;
    message.className = "msg-success";

    if (adminRole === "super_admin") {
      await loadAllCollectiveProgress();
    }

    if (adminRole === "admin" && adminClassName === className) {
      await loadCollectiveProgress(className);
    }
  } catch (error) {
    console.error("Update collective evaluation error:", error);

    message.textContent = "Không thể kết nối server";
    message.className = "msg-error";
  }
}

function fillCollectiveEvaluationForm(className) {
  const input = document.getElementById("evaluationClassName");

  if (input) {
    input.value = className;
  }

  const tabBtn = document.getElementById("collectiveEvaluationTabBtn");
  showAdminTab("collectiveEvaluation", tabBtn);
}

async function loadUploadedActivities() {
  try {
    const organizerLevel =
      document.getElementById("activityOrganizerLevelFilter")?.value || "";

    const params = new URLSearchParams();

    if (organizerLevel) {
      params.append("organizerLevel", organizerLevel);
    }

    const res = await fetch(
      `/api/admin-dashboard/activities/uploaded?${params.toString()}`,
      {
        credentials: "include"
      }
    );

    const data = await res.json();

    const table = document.getElementById("uploadedActivitiesTable");

    if (!table) return;

    table.innerHTML = "";
    _activityParticipantsMap = {};

    if (!data.success || !data.activities || data.activities.length === 0) {
      table.innerHTML = `
        <tr>
          <td colspan="9">Chưa có hoạt động nào được upload.</td>
        </tr>
      `;
      return;
    }

    data.activities.forEach((activity) => {
      const row = document.createElement("tr");

      const participantCount = activity.participants
        ? activity.participants.length
        : 0;

      let detail = "";

      if (activity.category === "hoiNhapTot") {
        detail = formatHoiNhapSubCriteria(activity.subCriteria);
      } else if (activity.category === "hocTapTot") {
        detail = formatAcademicEvidenceType(activity.academicEvidenceType);
      } else if (activity.category === "tinhNguyenTot") {
        detail = activity.volunteerDays
          ? `${activity.volunteerDays} ngày`
          : "Chưa cập nhật số ngày";
      } else {
        detail = "-";
      }

      const activityId = String(activity._id);
      _activityParticipantsMap[activityId] = {
        title: activity.title || "Không rõ",
        participants: activity.participants || [],
        activity
      };

      row.innerHTML = `
  <td>
    <button class="activity-title-btn" onclick="openActivityParticipantsModal('${activityId}')" style="background:none;border:none;padding:0;color:var(--blue,#2563eb);font-weight:600;cursor:pointer;text-align:left;font-size:inherit;text-decoration:underline;text-underline-offset:2px;">
      ${escapeHtml(activity.title || "Không rõ")}
    </button>
  </td>

  <td>
    <span class="award-badge ${activity.organizerLevel || "khac"}">
      ${formatOrganizerLevel(activity.organizerLevel)}
    </span>
  </td>

  <td>${categoryLabels[activity.category] || activity.category}</td>

  <td>
  ${
    activity.category === "hoiNhapTot" && activity.subCriteria === "kyNang"
      ? formatKyNangEvidenceType(activity.kyNangEvidenceType)
      : activity.category === "hoiNhapTot" && activity.subCriteria === "hoiNhap"
      ? formatHoiNhapEvidenceType(activity.hoiNhapEvidenceType)
      : "Không áp dụng"
  }
</td>

  <td>${detail}</td>
  <td>${formatDateSafe(activity.date)}</td>
  <td>${participantCount}</td>
  <td>${activity.uploadedBy || "admin"}</td>
  <td>
    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button
        class="edit-btn"
        onclick="openEditActivityModal(_activityParticipantsMap[String('${activityId}')]?.activity)"
      >
        Sửa
      </button>
      <button
        class="danger-btn"
        onclick="deleteUploadedActivity('${activity._id}')"
      >
        Xóa
      </button>
    </div>
  </td>
`;

      table.appendChild(row);
    });
  } catch (error) {
    console.error("Load uploaded activities error:", error);
  }
}

function formatOrganizerLevel(level) {
  if (level === "chi_hoi") return "Chi Hội";
  if (level === "bo_mon") return "Chi Hội";
  if (level === "khoa") return "Khoa";
  if (level === "truong") return "Trường";
  if (level === "dhqg") return "ĐHQG-HCM";
  if (level === "thanh") return "Thành phố";
  if (level === "quoc_gia") return "Quốc gia";
  if (level === "quoc_te") return "Quốc tế";
  return "Khác / chưa rõ";
}

function formatHoiNhapSubCriteria(value) {
  if (value === "ngoaiNgu") return "Ngoại ngữ";
  if (value === "kyNang") return "Kỹ năng";
  if (value === "hoiNhap") return "Hoạt động hội nhập";
  return "-";
}

function formatAcademicEvidenceType(value) {
  if (value === "hocThuat_3_activities") return "Hoạt động học thuật 1/3";
  if (value === "nghienCuu") return "Nghiên cứu khoa học / khóa luận";
  if (value === "sangTao") return "Ý tưởng sáng tạo / nghiên cứu";
  if (value === "troGiang") return "Trợ giảng";
  if (value === "baiBao") return "Bài báo / tham luận";
  if (value === "doiTuyen") return "Đội tuyển học thuật";
  if (value === "khac_direct") return "Minh chứng học thuật đạt trực tiếp";
  return "-";
}

async function deleteUploadedActivity(activityId) {
  const confirmed = confirm(
    "Bạn có chắc muốn xóa hoạt động này? Tiến độ của sinh viên liên quan sẽ được cập nhật lại nếu đây là hoạt động cấp Trường."
  );

  if (!confirmed) return;

  try {
    const res = await fetch(`/api/admin-dashboard/activities/${activityId}`, {
      method: "DELETE",
      credentials: "include"
    });

    const data = await res.json();

    alert(data.message || "Đã xử lý yêu cầu xóa hoạt động");

    if (data.success) {
      await loadUploadedActivities();

      if (adminRole === "admin" && adminClassName) {
        await loadClassStudents(adminClassName);
        await loadCollectiveProgress(adminClassName);
      }

      if (adminRole === "super_admin") {
        await loadAllCollectiveProgress();
      }
    }
  } catch (error) {
    console.error("Delete uploaded activity error:", error);
    alert("Không thể xóa hoạt động");
  }
}

function formatHoiNhapEvidenceType(value) {
  if (value === "international_exchange") {
    return "Hoạt động giao lưu quốc tế / hội nghị / hội thảo quốc tế";
  }

  if (value === "integration_competition_khoa_or_above") {
    return "Cuộc thi tìm hiểu văn hóa/hội nhập từ cấp Khoa trở lên";
  }

  if (value === "integration_competition_award_truong_or_above") {
    return "Giải Ba trở lên cuộc thi kiến thức hội nhập từ cấp Trường trở lên";
  }

  if (value === "foreign_language_academic_competition_award_truong_or_above") {
    return "Giải Ba trở lên cuộc thi học thuật bằng ngoại ngữ từ cấp Trường trở lên";
  }

  if (value === "official_international_program_member") {
    return "Thành viên chính thức chương trình giao lưu/hợp tác quốc tế";
  }

  if (value === "international_program_volunteer") {
    return "Tình nguyện viên chương trình giao lưu/hợp tác quốc tế";
  }

  if (value === "integration_activity_truong_or_above") {
    return "Hoạt động hội nhập do cấp Trường tổ chức trở lên";
  }

  return "Không áp dụng";
} 

async function generateStudentResetCode() {
  const studentIdInput = document.getElementById("resetStudentIdByAdmin");
  const resultBox = document.getElementById("adminResetResult");

  if (!studentIdInput || !resultBox) return;

  const studentId = studentIdInput.value.trim();

  resultBox.classList.add("hidden");
  resultBox.innerHTML = "";

  if (!studentId) {
    resultBox.classList.remove("hidden");
    resultBox.innerHTML = `
      <p class="msg-error">Vui lòng nhập MSSV cần reset.</p>
    `;
    return;
  }

  try {
    const res = await fetch(
      `/api/admin-dashboard/students/${encodeURIComponent(studentId)}/generate-reset-code`,
      {
        method: "POST",
        credentials: "include"
      }
    );

    const data = await res.json();

    resultBox.classList.remove("hidden");

    if (!data.success) {
      resultBox.innerHTML = `
        <p class="msg-error">${data.message || "Không thể tạo mã reset."}</p>
      `;
      return;
    }

    resultBox.innerHTML = `
      <div class="reset-result-header">
        <h3>Mã reset đã tạo</h3>
        <p>Mã này chỉ hiển thị một lần. Hãy gửi cho đúng sinh viên sau khi xác minh.</p>
      </div>

      <div class="reset-student-info">
        <p><strong>Sinh viên:</strong> ${data.student.fullName}</p>
        <p><strong>MSSV:</strong> ${data.student.studentId}</p>
        <p><strong>chi Hội:</strong> ${data.student.className || "Chưa cập nhật"}</p>
      </div>

      <div class="reset-code-display">
        ${data.resetCode}
      </div>

      <p class="helper-text">
        Mã có hiệu lực trong ${data.expiresInMinutes || 10} phút.
      </p>
    `;
  } catch (error) {
    console.error("Generate reset code error:", error);

    resultBox.classList.remove("hidden");
    resultBox.innerHTML = `
      <p class="msg-error">Không thể kết nối server.</p>
    `;
  }
}

function setupClassAdminReset() {
  document.getElementById("classAdminResetSection")?.classList.remove("hidden");
  const label = document.getElementById("resetPasswordTabLabel");
  if (label) label.textContent = "Reset mật khẩu";
  const title = document.getElementById("resetPasswordTitle");
  if (title) title.textContent = "Reset mật khẩu";
  loadClassAdmins();
}

async function loadClassAdmins() {
  const select = document.getElementById("resetClassAdminSelect");
  if (!select) return;

  try {
    const res = await fetch("/api/admin-dashboard/admins", { credentials: "include" });
    const data = await res.json();
    if (!data.success) throw new Error(data.message);

    select.innerHTML =
      `<option value="">Chọn tài khoản</option>` +
      data.admins
        .map((a) => {
          const note = a.mustChangePassword ? " (chưa đổi mật khẩu lần đầu)" : "";
          return `<option value="${escapeHtml(a.username)}">${escapeHtml(a.className)} — ${escapeHtml(a.username)}${note}</option>`;
        })
        .join("");
  } catch (error) {
    console.error("Load class admins error:", error);
    select.innerHTML = `<option value="">Không tải được danh sách</option>`;
  }
}

async function generateClassAdminResetCode() {
  const select = document.getElementById("resetClassAdminSelect");
  const resultBox = document.getElementById("classAdminResetResult");
  if (!select || !resultBox) return;

  const showError = (text) => {
    resultBox.classList.remove("hidden");
    resultBox.innerHTML = `<p class="msg-error">${escapeHtml(text)}</p>`;
  };

  resultBox.classList.add("hidden");
  resultBox.innerHTML = "";

  const username = select.value;
  if (!username) {
    showError("Vui lòng chọn tài khoản admin chi Hội.");
    return;
  }

  try {
    const res = await fetch(
      `/api/admin-dashboard/admins/${encodeURIComponent(username)}/generate-reset-code`,
      { method: "POST", credentials: "include" }
    );
    const data = await res.json();

    if (!data.success) {
      showError(data.message || "Không thể tạo mã reset.");
      return;
    }

    resultBox.classList.remove("hidden");
    resultBox.innerHTML = `
      <div class="reset-result-header">
        <h3>Mã reset đã tạo</h3>
        <p>Mã này chỉ hiển thị một lần. Hãy gửi cho đúng người phụ trách tài khoản.</p>
      </div>
      <div class="reset-student-info">
        <p><strong>Tài khoản:</strong> ${escapeHtml(data.admin.username)}</p>
        <p><strong>chi Hội:</strong> ${escapeHtml(data.admin.className)}</p>
      </div>
      <div class="reset-code-display">${escapeHtml(data.resetCode)}</div>
      <p class="helper-text">Mã có hiệu lực trong ${escapeHtml(data.expiresInMinutes || 10)} phút.</p>
    `;
  } catch (error) {
    console.error("Generate class admin reset code error:", error);
    showError("Không thể kết nối server.");
  }
}

async function uploadClassSupportExcel() {
  const fileInput = document.getElementById("classSupportExcelFile");
  const message = document.getElementById("uploadClassSupportMessage");

  if (!message) return;

  message.textContent = "";
  message.className = "";

  if (!fileInput || !fileInput.files[0]) {
    message.textContent = "Vui lòng chọn file Excel.";
    message.className = "status-text-warning";
    return;
  }

  const formData = new FormData();
  formData.append("file", fileInput.files[0]);

  try {
    const res = await fetch("/api/admin-dashboard/upload-class-support", {
      method: "POST",
      body: formData,
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) {
      const errorText =
        Array.isArray(data.errors) && data.errors.length > 0
          ? data.errors
              .slice(0, 5)
              .map((item, index) => `${index + 1}. ${item.reason}`)
              .join("<br>")
          : "";

      message.innerHTML = `
        ${data.message || "Upload thất bại."}
        ${errorText ? `<br>${errorText}` : ""}
      `;
      message.className = "status-text-warning";
      return;
    }

    fileInput.value = "";

    message.innerHTML = `
      Upload thông tin hỗ trợ chi Hội thành công.
      <br>
      Đã cập nhật: <strong>${data.updatedCount || 0}</strong> /
      ${data.totalRows || 0} dòng.
    `;
    message.className = "status-text-success";
  } catch (error) {
    console.error("Upload class support error:", error);

    message.textContent = "Không thể kết nối server.";
    message.className = "status-text-warning";
  }
}

async function loadCentralEvidences() {
  try {
    const res = await fetch("/api/admin-dashboard/central-evidences", {
  credentials: "include"
});

    const data = await res.json();

    if (!data.success) {
      alert(data.message || "Không thể tải minh chứng Trung ương.");
      return;
    }

    renderCentralEvidenceTable(data.evidences || []);
  } catch (error) {
    console.error("Load central evidences error:", error);
    alert("Không thể kết nối server.");
  }
}

function renderCentralEvidenceTable(evidences) {
  const table = document.getElementById("centralEvidenceTable");

  if (!table) return;

  if (!Array.isArray(evidences) || evidences.length === 0) {
    table.innerHTML = `
      <tr>
        <td colspan="9">Chưa có minh chứng cấp Trung ương.</td>
      </tr>
    `;
    return;
  }

  table.innerHTML = evidences
    .map((evidence) => {
      const fileUrl = evidence.fileUrl || evidence.url || "#";

      return `
        <tr>
          <td>${escapeHtml(evidence.fullName || evidence.studentName || evidence.student?.fullName || "Chưa cập nhật")}</td>
          <td>${escapeHtml(evidence.studentId || evidence.student?.studentId || "")}</td>
          <td>${escapeHtml(formatCategoryLabel(evidence.category))}</td>
          <td>${escapeHtml(formatCentralEvidenceType(evidence.evidenceType))}</td>
          <td>${escapeHtml(formatAdditionalCriteriaKey(evidence.additionalCriteriaKey))}</td>
          <td>
            ${
              fileUrl && fileUrl !== "#"
                ? `<a href="${fileUrl}" target="_blank" rel="noopener noreferrer">Xem file</a>`
                : "Không có file"
            }
          </td>
          <td>
            ${escapeHtml(formatEvidenceStatus(evidence.status))}
            ${evidence.adminReview?.note ? `<br><small style="color:#92400e;background:#fef3c7;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px">Ghi chú: ${escapeHtml(evidence.adminReview.note)}</small>` : ""}
            ${formatQRVerification(evidence)}
          </td>
          <td>${formatDate(evidence.createdAt)}</td>
          <td>
            ${
              evidence.status === "manual_review"
                ? `
                  <button onclick="reviewCentralEvidence('${evidence._id}', 'approve', this)">
                    Duyệt
                  </button>
                  <button onclick="reviewCentralEvidence('${evidence._id}', 'reject', this)">
                    Không duyệt
                  </button>
                `
                : "Đã xử lý"
            }
          </td>
        </tr>
      `;
    })
    .join("");
}

async function reviewCentralEvidence(evidenceId, action, buttonElement) {
  const note =
    action === "reject"
      ? prompt("Nhập lý do không duyệt minh chứng:")
      : prompt("Ghi chú duyệt minh chứng, có thể bỏ trống:");

  if (action === "reject" && !note) {
    alert("Vui lòng nhập lý do không duyệt.");
    return;
  }

  try {
    const res = await fetch(
      `/api/admin-dashboard/central-evidence/${evidenceId}/review`,
      {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          action,
          note: note || ""
        })
      }
    );

    const data = await res.json();

    if (!data.success) {
      alert(data.message || "Không thể xử lý minh chứng.");
      return;
    }

    updateCentralEvidenceRowAfterReview(buttonElement, action);
    fetchPendingBadge();
  } catch (error) {
    console.error("Review central evidence error:", error);
    alert("Không thể kết nối server.");
  }
}

function updateCentralEvidenceRowAfterReview(buttonElement, action) {
  if (!buttonElement) return;

  const row = buttonElement.closest("tr");

  if (!row) return;

  const statusCell = row.children[6];
  const actionCell = row.children[8];

  if (!statusCell || !actionCell) return;

  if (action === "approve") {
    statusCell.textContent = "Đã duyệt";
    actionCell.innerHTML = `<span class="status-note success">Đã xử lý</span>`;
    return;
  }

  if (action === "reject") {
    statusCell.textContent = "Từ chối";
    actionCell.innerHTML = `<span class="status-note danger">Đã xử lý</span>`;
  }
}

window.reviewCentralEvidence = reviewCentralEvidence;

async function deleteStudent(studentId, className) {
  const confirmed = window.confirm(
    `Bạn có chắc muốn xóa sinh viên ${studentId} không?\n\nHành động này sẽ xóa toàn bộ minh chứng của sinh viên và không thể khôi phục.`
  );

  if (!confirmed) return;

  try {
    const res = await fetch(
      `/api/admin-dashboard/students/${encodeURIComponent(studentId)}`,
      {
        method: "DELETE",
        credentials: "include"
      }
    );

    const data = await res.json();

    if (!data.success) {
      alert(data.message || "Không thể xóa sinh viên.");
      return;
    }

    alert(data.message);
    loadClassStudents(className);
  } catch (error) {
    console.error("Delete student error:", error);
    alert("Không thể kết nối server.");
  }
}

window.deleteStudent = deleteStudent;

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatCategoryLabel(category) {
  return categoryLabels[category] || category || "Chưa cập nhật";
}

function formatCentralEvidenceType(type) {
  const map = {
    central_mandatory: "Tiêu chuẩn bắt buộc",
    central_additional: "Tiêu chí đạt thêm",
    default: "Minh chứng"
  };

  return map[type] || type || "Minh chứng";
}

function formatAdditionalCriteriaKey(key) {
  const map = {
    daoDuc_1: "Đạo đức - Gương tiêu biểu",
    daoDuc_2: "Đạo đức - Đảng viên xuất sắc",

    hocTap_1: "Học tập - Nghiên cứu khoa học",
    hocTap_2: "Học tập - Bài báo WoS/Scopus Q1, Q2",
    hocTap_3: "Học tập - Bài báo WoS/Scopus Q3, Q4",
    hocTap_4: "Học tập - Sản phẩm sáng tạo",
    hocTap_5: "Học tập - Giải học thuật quốc gia/quốc tế",

    theLuc_1: "Thể lực - Giải thể thao từ cấp tỉnh",

    tinhNguyen_1: "Tình nguyện - Dự án tình nguyện",
    tinhNguyen_2: "Tình nguyện - Khen thưởng tình nguyện",

    hoiNhap_1: "Hội nhập - Ban chủ nhiệm CLB ngoại ngữ",
    hoiNhap_2: "Hội nhập - Giải hội nhập/học thuật bằng ngoại ngữ",
    hoiNhap_3: "Hội nhập - Hai ngoại ngữ"
  };

  return map[key] || key || "-";
}

function formatDate(value) {
  return formatDateSafe(value);
}

function toggleUploadMenu() {
  const menu = document.getElementById("uploadDataMenu");
  const arrow = document.getElementById("uploadMenuArrow");

  if (!menu) return;

  menu.classList.toggle("open");

  if (arrow) {
    arrow.textContent = menu.classList.contains("open") ? "▴" : "▾";
  }
}

function openSidebar() {
  document.getElementById("mainSidebar")?.classList.add("open");
  document.getElementById("sidebarOverlay")?.classList.add("active");
  document.body.style.overflow = "hidden";
}

function closeSidebar() {
  document.getElementById("mainSidebar")?.classList.remove("open");
  document.getElementById("sidebarOverlay")?.classList.remove("active");
  document.body.style.overflow = "";
}

window.applyEvidenceFilters = applyEvidenceFilters;
window.openSidebar = openSidebar;
window.closeSidebar = closeSidebar;
window.toggleUploadMenu = toggleUploadMenu;
window.showAdminTab = showAdminTab;

async function openStudentDetail(studentId) {
  const modal = document.getElementById("studentDetailModal");
  const title = document.getElementById("studentDetailTitle");
  const subtitle = document.getElementById("studentDetailSubtitle");
  const body = document.getElementById("studentDetailBody");

  if (!modal || !body) return;

  modal.classList.remove("hidden");
  currentStudentDetailLevel = "truong";

  title.textContent = "Chi tiết sinh viên";
  subtitle.textContent = `MSSV: ${studentId}`;
  body.innerHTML = "Đang tải dữ liệu...";

  try {
    const res = await fetch(
      `/api/admin-dashboard/students/${encodeURIComponent(studentId)}/sv5t-detail`,
      {
        credentials: "include"
      }
    );

    const data = await res.json();

    if (!data.success) {
      body.innerHTML = `
        <p class="msg-error">${escapeHtml(data.message || "Không thể tải chi tiết sinh viên.")}</p>
      `;
      return;
    }

    renderStudentDetailModal(data);
  } catch (error) {
    console.error("Open student detail error:", error);

    body.innerHTML = `
      <p class="msg-error">Không thể kết nối server.</p>
    `;
  }
}

function closeStudentDetailModal() {
  const modal = document.getElementById("studentDetailModal");

  if (modal) {
    modal.classList.add("hidden");
  }
}

function renderStudentDetailModal(data) {
  currentStudentDetailData = data;

  const title = document.getElementById("studentDetailTitle");
  const subtitle = document.getElementById("studentDetailSubtitle");
  const body = document.getElementById("studentDetailBody");

  const student = data.student || {};
  const details = data.details || {};

  if (title) {
    title.textContent = student.fullName || "Chi tiết sinh viên";
  }

  if (subtitle) {
    subtitle.textContent =
      `MSSV: ${student.studentId || ""} • chi Hội: ${student.className || "Chưa cập nhật"} • Tiến độ cấp Trường: ${data.completedCount || 0}/5 (${data.progressPercent || 0}%)`;
  }

  if (!body) return;

  body.innerHTML = `
    ${renderStudentLevelTabs()}

    <div class="student-detail-grid">
      ${Object.keys(categoryLabels)
        .map((category) => {
          return renderStudentCategoryDetail(
            category,
            details[category] || {},
            currentStudentDetailLevel
          );
        })
        .join("")}
    </div>
  `;
}

function renderStudentLevelTabs() {
  const levelList = [
    {
      key: "truong",
      label: "Cấp Trường"
    },
    {
      key: "dhqg",
      label: "Cấp ĐHQG-HCM"
    },
    {
      key: "thanh",
      label: "Cấp Thành phố"
    },
    {
      key: "trung_uong",
      label: "Cấp Trung ương"
    }
  ];

  return `
    <div class="student-level-tabs">
      ${levelList
        .map((level) => {
          const active = currentStudentDetailLevel === level.key;

          return `
            <button
              type="button"
              class="student-level-tab ${active ? "active" : ""}"
              onclick="setStudentDetailLevel('${level.key}')"
            >
              ${escapeHtml(level.label)}
            </button>
          `;
        })
        .join("")}
    </div>
  `;
}

function setStudentDetailLevel(level) {
  currentStudentDetailLevel = level;

  if (currentStudentDetailData) {
    renderStudentDetailModal(currentStudentDetailData);
  }
}

window.setStudentDetailLevel = setStudentDetailLevel;

function renderLevelProgress(levels = {}) {
  const levelList = [
    {
      key: "truong",
      label: "Cấp Trường"
    },
    {
      key: "dhqg",
      label: "Cấp ĐHQG-HCM"
    },
    {
      key: "thanh",
      label: "Cấp Thành phố"
    },
    {
      key: "trung_uong",
      label: "Cấp Trung ương"
    }
  ];

  return `
    <div class="student-level-progress">
      ${levelList
        .map((level) => {
          const item = levels[level.key] || {};
          const completed = item.isCompleted === true;

          return `
            <div class="student-level-chip ${completed ? "completed" : "missing"}">
              <span class="student-level-name">${escapeHtml(level.label)}</span>
              <span class="student-level-status">
                ${completed ? "Đạt" : "Chưa đạt"}
              </span>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderStudentCategoryDetail(category, detail, selectedLevel = "truong") {
  if (category === "khac") {
  return renderStudentOtherEvidenceDetail(detail, selectedLevel);
}

  const levelData = detail.levels?.[selectedLevel] || {};
  const isCompleted = levelData.isCompleted === true;

  return `
    <div class="student-category-card ${isCompleted ? "completed" : "missing"}">
      <div class="student-category-header">
        <div>
          <h3>${escapeHtml(categoryLabels[category] || category)}</h3>
          <p class="student-category-level-label">
            ${escapeHtml(levelData.label || formatModalAwardLevel(selectedLevel))}
          </p>
        </div>

        <span class="status-pill ${isCompleted ? "success" : "warning"}">
          ${isCompleted ? "Đạt" : "Chưa đạt"}
        </span>
      </div>

      ${renderSingleLevelDetailBlock(levelData, category)}
    </div>
  `;
}

function renderStudentOtherEvidenceDetail(detail, selectedLevel = "truong") {
  const levelData = detail.levels?.[selectedLevel] || {};
  const approvedEvidences = levelData.approvedEvidences || [];
  const otherEvidences = levelData.otherEvidences || [];
  const allEvidences = [...approvedEvidences, ...otherEvidences];

  return `
    <div class="student-category-card other-evidence-card">
      <div class="student-category-header">
        <div>
          <h3>Khác</h3>
          <p class="student-category-level-label">
            Minh chứng SV5T các năm trước
          </p>
        </div>

        <span class="status-pill neutral">
          Hồ sơ bổ sung
        </span>
      </div>

      <div class="student-level-detail-card single-level-card">
        <div class="student-level-detail-content">
          <div class="student-level-section">
            <h6>Giấy chứng nhận / bằng khen SV5T đã nộp</h6>

            ${
              allEvidences.length > 0
                ? allEvidences.map(renderOtherStudentEvidenceItem).join("")
                : `<p class="empty-note">Chưa có minh chứng khác.</p>`
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderOtherStudentEvidenceItem(evidence) {
  const ai = evidence.aiResult || {};

  return `
    <div class="student-detail-item other-evidence-item">
      <strong>${escapeHtml(evidence.fileName || "Minh chứng")}</strong>

      <small>
        <br>
        <strong>Trạng thái:</strong> ${escapeHtml(formatEvidenceStatus(evidence.status))}
        <br>
        <strong>AI xác định:</strong> ${escapeHtml(formatOtherAchievementType(ai.sv5tHistoryType || ai.matchedType))}
        <br>
        <strong>Cấp danh hiệu:</strong> ${escapeHtml(formatOtherAchievementLevel(ai.sv5tHistoryLevel))}
        <br>
        <strong>Số năm liền:</strong>
        ${Number(ai.consecutiveYears || 0) > 0 ? ai.consecutiveYears : "Không xác định"}
        <br>
        <strong>Năm:</strong>
        ${
          Array.isArray(ai.sv5tHistoryYears) && ai.sv5tHistoryYears.length > 0
            ? ai.sv5tHistoryYears.map(escapeHtml).join(", ")
            : "Không xác định"
        }
        <br>
        <strong>Đơn vị cấp/khen thưởng:</strong>
        ${escapeHtml(ai.issuer || "Không xác định")}
        <br>
        <strong>Lý do AI:</strong>
        ${escapeHtml(ai.reason || "Chưa có")}
      </small>

      ${
        evidence.fileUrl
          ? `<br><a href="${escapeHtml(evidence.fileUrl)}" target="_blank">Xem file</a>`
          : ""
      }
    </div>
  `;
}

function formatOtherAchievementType(type) {
  const map = {
    sv5t_khoa: "Đạt Sinh viên 5 tốt cấp Khoa",
    sv5t_truong: "Đạt Sinh viên 5 tốt cấp Trường",
    sv5t_khoa_2_nam_lien: "Đạt Sinh viên 5 tốt cấp Khoa 2 năm liền",
    sv5t_khoa_3_nam_lien: "Đạt Sinh viên 5 tốt cấp Khoa 3 năm liền",
    sv5t_khoa_4_nam_lien: "Đạt Sinh viên 5 tốt cấp Khoa 4 năm liền",
    sv5t_truong_2_nam_lien: "Đạt Sinh viên 5 tốt cấp Trường 2 năm liền",
    sv5t_truong_3_nam_lien: "Đạt Sinh viên 5 tốt cấp Trường 3 năm liền",
    sv5t_truong_4_nam_lien: "Đạt Sinh viên 5 tốt cấp Trường 4 năm liền",
    sv5t_dhqg: "Đạt Sinh viên 5 tốt cấp ĐHQG-HCM",
    sv5t_thanh: "Đạt Sinh viên 5 tốt cấp Thành phố",
    sv5t_trung_uong: "Đạt Sinh viên 5 tốt cấp Trung ương",
    bang_khen_giam_doc_dhqg_sv5t_tieu_bieu:
      "Bằng khen của Giám đốc ĐHQG cho Sinh viên 5 tốt tiêu biểu",
    unknown: "Không xác định"
  };

  return map[type] || type || "Không xác định";
}

function formatOtherAchievementLevel(level) {
  const map = {
    khoa: "Cấp Khoa",
    truong: "Cấp Trường",
    dhqg: "Cấp ĐHQG-HCM",
    thanh: "Cấp Thành phố",
    trung_uong: "Cấp Trung ương",
    unknown: "Không xác định"
  };

  return map[level] || level || "Không xác định";
}

function renderSingleLevelDetailBlock(item = {}, category = "") {
  return `
    <div class="student-level-detail-card single-level-card ${item.isCompleted ? "completed" : "missing"}">
      <div class="student-level-detail-header">
        <div>
          <h5>${escapeHtml(item.label || "Cấp xét")}</h5>
          <p>${renderCompletedByText(item.completedBy)}</p>
        </div>

        <span class="student-level-status-pill ${item.isCompleted ? "success" : "warning"}">
          ${item.isCompleted ? "Đạt" : "Chưa đạt"}
        </span>
      </div>

      <div class="student-level-detail-content">
      ${category === "tinhNguyenTot" ? renderVolunteerSummary(item) : ""}
        <div class="student-level-section">
          <h6>Dữ liệu sinh viên tự khai ở cấp này</h6>
          ${renderDeclarationBlock(item.declaration)}
        </div>

        <div class="student-level-section">
          <h6>Hoạt động được tính ở cấp này</h6>
          ${renderActivityList(item.activities || [])}
        </div>

        <div class="student-level-section">
          <h6>Minh chứng đã được duyệt ở cấp này</h6>
          ${renderEvidenceList(item.approvedEvidences || [])}
        </div>

        <div class="student-level-section">
          <h6>Minh chứng khác ở cấp này</h6>
          ${renderEvidenceList(item.otherEvidences || [])}
        </div>

        <div class="student-level-section">
          <h6>Còn thiếu ở cấp này</h6>
          ${renderMissingList(item.missingItems || [])}
        </div>
      </div>
    </div>
  `;
}

function renderVolunteerSummary(item = {}) {
  const progress = item.progress || {};

  const volunteerDays =
    Number(progress.volunteerDays || item.volunteerDays || 0);

  const hasVolunteerAward =
    progress.hasVolunteerAward === true || item.hasVolunteerAward === true;

  return `
    <div class="student-level-section">
      <h6>Tổng quan tình nguyện</h6>

      <div class="volunteer-summary-grid">
        <div class="volunteer-summary-card">
          <span>Số ngày tình nguyện ghi nhận</span>
          <strong>${volunteerDays}</strong>
        </div>

        <div class="volunteer-summary-card">
          <span>Khen thưởng / xác nhận tình nguyện</span>
          <strong>${hasVolunteerAward ? "Có" : "Chưa có"}</strong>
        </div>
      </div>
    </div>
  `;
}

function formatModalAwardLevel(level) {
  if (level === "truong") return "Cấp Trường";
  if (level === "dhqg") return "Cấp ĐHQG-HCM";
  if (level === "thanh") return "Cấp Thành phố";
  if (level === "trung_uong") return "Cấp Trung ương";
  return "Cấp xét";
}

function renderCompletedByText(value) {
  const map = {
    system: "Hoàn thành từ dữ liệu hệ thống",
    activity: "Hoàn thành từ hoạt động admin upload",
    evidence: "Hoàn thành từ minh chứng",
    activity_and_evidence: "Hoàn thành từ hoạt động và minh chứng",
    reference_school: "Tham chiếu từ cấp Trường",
    reference_lower_level: "Tham chiếu từ cấp trước",
    admin_approved_evidence: "Admin đã duyệt minh chứng",
    admin_approved_mandatory_evidence: "Admin đã duyệt minh chứng bắt buộc",
    reference_and_evidence: "Tham chiếu và minh chứng",
    reference_and_activity_or_evidence: "Tham chiếu và hoạt động/minh chứng",
    none: "Chưa có nguồn hoàn thành"
  };

  return escapeHtml(map[value] || "Chưa có nguồn hoàn thành");
}

function renderActivityList(activities) {
  if (!activities || activities.length === 0) {
    return `<p class="empty-note">Chưa có hoạt động được ghi nhận.</p>`;
  }

  return `
    <div class="student-detail-list">
      ${activities
        .map((activity) => {
          return `
            <div class="student-detail-item">
              <strong>${escapeHtml(activity.title || "Hoạt động")}</strong>
              <br>
              <small>
                Cấp tổ chức: ${escapeHtml(formatOrganizerLevel(activity.organizerLevel))}
                • Ngày: ${formatDateSafe(activity.date)}
              </small>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderEvidenceList(evidences) {
  if (!evidences || evidences.length === 0) {
    return `<p class="empty-note">Chưa có minh chứng.</p>`;
  }

  return `
    <div class="student-detail-list">
      ${evidences
        .map((evidence) => {
          const fileUrl = evidence.fileUrl
            ? evidence.fileUrl
            : evidence.filePath
            ? `/${String(evidence.filePath).replace(/\\/g, "/")}`
            : "";

          return `
            <div class="student-detail-item">
              <strong>${escapeHtml(evidence.fileName || "Minh chứng")}</strong>
              <br>
              <small>
                Trạng thái: ${escapeHtml(formatEvidenceStatus(evidence.status))}
                • Ngày nộp: ${formatDateSafe(evidence.createdAt)}
              </small>
              ${evidence.adminReview?.note ? `<br><small style="color:#92400e;background:#fef3c7;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px">Ghi chú admin: ${escapeHtml(evidence.adminReview.note)}</small>` : ""}
              ${formatQRVerification(evidence)}
              ${
                fileUrl
                  ? `<br><a href="${escapeHtml(fileUrl)}" target="_blank" rel="noopener noreferrer">Xem file</a>`
                  : ""
              }
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderMissingList(items) {
  if (!items || items.length === 0) {
    return `<p class="empty-note">Không còn thiếu mục nào trong tiêu chí này.</p>`;
  }

  return `
    <ul class="missing-list">
      ${items
        .map((item) => {
          return `<li>${escapeHtml(item)}</li>`;
        })
        .join("")}
    </ul>
  `;
}

function renderDeclarationBlock(declaration) {
  if (
    !declaration ||
    !Array.isArray(declaration.groups) ||
    declaration.groups.length === 0
  ) {
    return `<p class="empty-note">Chưa có dữ liệu tự khai.</p>`;
  }

  return `
    <div class="student-declaration-card">
      <div class="student-declaration-title">
        ${escapeHtml(declaration.title || "Dữ liệu tự khai")}
      </div>

      <div class="student-declaration-groups">
        ${declaration.groups
          .map((group) => {
            return `
              <div class="student-declaration-group">
                <div class="student-declaration-group-header">
                  <div>
                    <strong>${escapeHtml(formatDeclarationType(group.title))}</strong>
                    <small>
                      ${group.declaredAt ? `Ngày khai: ${formatDateSafe(group.declaredAt)}` : "Chưa cập nhật ngày khai"}
                    </small>
                  </div>

                  <span class="student-level-status-pill ${group.isCompleted ? "success" : "warning"}">
                    ${group.isCompleted ? "Đạt" : "Chưa đạt"}
                  </span>
                </div>

                ${
                  group.reason
                    ? `<p class="student-declaration-reason">${escapeHtml(group.reason)}</p>`
                    : ""
                }

                ${
                  Array.isArray(group.items) && group.items.length > 0
                    ? `
                      <div class="student-declaration-grid">
                        ${group.items
                          .map((item) => {
                            return `
                              <div class="student-declaration-item">
                                <span>${escapeHtml(formatDeclarationLabel(item.label))}</span>
                                <strong>${escapeHtml(formatDeclarationDisplayValue(item.value))}</strong>
                              </div>
                            `;
                          })
                          .join("")}
                      </div>
                    `
                    : `<p class="empty-note">Không có dữ liệu chi tiết.</p>`
                }
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function formatDeclarationType(type) {
  const map = {
    mandatory: "Điều kiện bắt buộc",
    extra: "Điều kiện bổ sung",

    dao_duc_mandatory: "Đạo đức tốt - Điều kiện bắt buộc",
    hoc_tap_mandatory: "Học tập tốt - Điều kiện bắt buộc",

    foreign_language_course_score: "Điểm học phần tiếng Anh",
    foreign_language_certificate: "Chứng chỉ ngoại ngữ",
    foreign_language_basic: "Ngoại ngữ cơ bản",
    foreign_language_extra: "Điều kiện bổ sung ngoại ngữ",

    ky_nang: "Kỹ năng",
    hoi_nhap: "Hoạt động hội nhập",

    volunteer_days: "Số ngày tình nguyện",
    volunteer_award: "Khen thưởng tình nguyện"
  };

  return map[type] || type || "Tự khai";
}

function formatDeclarationLabel(label) {
  const map = {
    trainingScore: "Điểm rèn luyện",
    noLawViolation: "Không vi phạm pháp luật",
    noRuleViolation: "Không vi phạm quy chế/nội quy",
    excellentUnionMember: "Đoàn viên/Hội viên xuất sắc",

    gpa: "GPA",
    gpaScale: "Thang điểm GPA",
    gpaValue: "Điểm GPA",
    studentType: "Loại sinh viên",
    properLearningAttitude: "Thái độ học tập đúng đắn",
    noFailedSubjects: "Không nợ môn",
    noAcademicViolation: "Không vi phạm học thuật",

    scoreScale: "Thang điểm ngoại ngữ",
    scoreValue: "Điểm ngoại ngữ",
    confirmed: "Đã xác nhận",

    foreignLanguageScore: "Điểm học phần ngoại ngữ",
    foreignLanguageCertificate: "Chứng chỉ ngoại ngữ",

    volunteerDays: "Số ngày tình nguyện",
    hasVolunteerAward: "Có khen thưởng/xác nhận tình nguyện"
  };

  return map[label] || label || "Tự khai";
}

function formatDeclarationDisplayValue(value) {
  if (value === true) return "Có";
  if (value === false) return "Không";
  if (value === null || value === undefined || value === "") return "Chưa khai";

  return String(value);
}

window.openStudentDetail = openStudentDetail;
window.closeStudentDetailModal = closeStudentDetailModal;

// ── Overview charts & stats ──────────────────────────────────────────────────

let statusChartInstance = null;
let criteriaChartInstance = null;

const STATUS_LABELS = {
  not_started: "Chưa đăng ký",
  in_progress: "Đang thực hiện",
  completed: "Hoàn thành",
  submitted: "Đã nộp hồ sơ",
  approved: "Được duyệt",
  rejected: "Bị từ chối"
};

const STATUS_COLORS = {
  not_started: "#9ca3af",
  in_progress: "#1560c8",
  completed: "#059669",
  submitted: "#d97706",
  approved: "#0b3d91",
  rejected: "#dc2626"
};

const CRITERIA_LABELS = {
  daoDucTot: "Đạo đức tốt",
  hocTapTot: "Học tập tốt",
  theLucTot: "Thể lực tốt",
  tinhNguyenTot: "Tình nguyện tốt",
  hoiNhapTot: "Hội nhập tốt"
};

function renderOverviewCharts(stats) {
  const { totalStudents, activatedStudents, statusBreakdown, criteriaBreakdown } = stats;

  document.getElementById("statTotal").textContent = totalStudents;
  document.getElementById("statActivated").textContent = activatedStudents;
  document.getElementById("statInProgress").textContent =
    (statusBreakdown.in_progress || 0) + (statusBreakdown.submitted || 0) + (statusBreakdown.approved || 0) + (statusBreakdown.rejected || 0);
  document.getElementById("statCompleted").textContent = statusBreakdown.completed || 0;

  document.getElementById("overviewStatCards").classList.remove("hidden");
  document.getElementById("overviewCharts").classList.remove("hidden");

  // Donut — trạng thái
  const statusKeys = Object.keys(statusBreakdown).filter(k => statusBreakdown[k] > 0);
  const statusCtx = document.getElementById("statusChart")?.getContext("2d");
  if (statusCtx) {
    if (statusChartInstance) statusChartInstance.destroy();
    statusChartInstance = new Chart(statusCtx, {
      type: "doughnut",
      data: {
        labels: statusKeys.map(k => STATUS_LABELS[k] || k),
        datasets: [{
          data: statusKeys.map(k => statusBreakdown[k]),
          backgroundColor: statusKeys.map(k => STATUS_COLORS[k] || "#ccc"),
          borderWidth: 2,
          borderColor: "#fff"
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { position: "bottom", labels: { font: { family: "Nunito", size: 13 }, padding: 12 } }
        }
      }
    });
  }

  // Bar — tiêu chí
  const criteriaKeys = Object.keys(criteriaBreakdown);
  const criteriaCtx = document.getElementById("criteriaChart")?.getContext("2d");
  if (criteriaCtx) {
    if (criteriaChartInstance) criteriaChartInstance.destroy();
    criteriaChartInstance = new Chart(criteriaCtx, {
      type: "bar",
      data: {
        labels: criteriaKeys.map(k => CRITERIA_LABELS[k] || k),
        datasets: [{
          label: "Số sinh viên hoàn thành",
          data: criteriaKeys.map(k => criteriaBreakdown[k]),
          backgroundColor: "#1560c8cc",
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { stepSize: 1, font: { family: "Nunito" } },
            max: totalStudents || undefined
          },
          x: { ticks: { font: { family: "Nunito", size: 12 } } }
        }
      }
    });
  }
}

async function loadOverviewStats() {
  try {
    let url;
    if (adminRole === "super_admin") {
      url = "/api/admin-dashboard/all-students/status-stats";
    } else {
      url = `/api/admin-dashboard/class/${encodeURIComponent(adminClassName)}/overview-stats`;
    }

    const res = await fetch(url, { credentials: "include" });
    const data = await res.json();
    if (data.success) {
      renderOverviewCharts(data);
    }
  } catch (error) {
    console.error("Load overview stats error:", error);
  }
}

async function fixActivatedStudentsStatus() {
  const btn = document.getElementById("fixActivatedBtn");
  const result = document.getElementById("fixActivatedResult");
  if (!btn || !result) return;

  btn.disabled = true;
  btn.textContent = "Đang cập nhật...";
  result.textContent = "";

  try {
    const res = await fetch("/api/admin-dashboard/fix-activated-status", {
      method: "PATCH",
      credentials: "include"
    });
    const data = await res.json();
    if (data.success) {
      result.textContent = data.message;
      result.className = "fix-result-msg fix-result-msg--success";
      loadOverviewStats();
    } else {
      result.textContent = data.message || "Có lỗi xảy ra.";
      result.className = "fix-result-msg fix-result-msg--error";
    }
  } catch (error) {
    result.textContent = "Lỗi kết nối server.";
    result.className = "fix-result-msg fix-result-msg--error";
  } finally {
    btn.disabled = false;
    btn.textContent = "Cập nhật trạng thái hàng loạt";
  }
}

window.fixActivatedStudentsStatus = fixActivatedStudentsStatus;

// ── Maintenance Mode ──────────────────────────────────────────────────────

async function loadMaintenanceStatus() {
  try {
    const res = await fetch("/api/admin-dashboard/maintenance-mode", { credentials: "include" });
    const data = await res.json();
    if (data.success) {
      const toggle = document.getElementById("maintenanceToggle");
      if (toggle) toggle.checked = data.enabled;
      updateMaintenanceDesc(data.enabled);
    }
  } catch (e) {
    console.error("Load maintenance status error:", e);
  }
}

async function loadMssvRequests() {
  const listEl = document.getElementById("mssvRequestsList");
  const statusFilter = document.getElementById("mssvRequestsStatusFilter")?.value || "pending";

  if (!listEl) return;

  listEl.innerHTML = "Đang tải...";

  try {
    const res = await fetch(`/api/admin-dashboard/mssv-requests?status=${encodeURIComponent(statusFilter)}`, {
      credentials: "include"
    });
    const data = await res.json();

    if (!data.success) {
      listEl.innerHTML = `<p>Không thể tải danh sách yêu cầu.</p>`;
      return;
    }

    renderMssvRequests(data.requests || [], statusFilter);
  } catch (error) {
    console.error("Load MSSV requests error:", error);
    listEl.innerHTML = `<p>Lỗi kết nối server.</p>`;
  }
}

function renderMssvRequests(requests, statusFilter) {
  const listEl = document.getElementById("mssvRequestsList");
  if (!listEl) return;

  if (requests.length === 0) {
    listEl.innerHTML = `<p>Không có yêu cầu nào.</p>`;
    return;
  }

  listEl.innerHTML = requests.map((item) => {
    const createdAt = item.createdAt ? new Date(item.createdAt).toLocaleString("vi-VN") : "";
    const deadlineTime = item.deadlineAt
      ? new Date(item.deadlineAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
      : "";

    const overdueBadge = (statusFilter === "pending" && item.isOverdue)
      ? `<span style="background:var(--red,#dc2626);color:#fff;font-size:0.76rem;font-weight:600;padding:2px 8px;border-radius:999px;margin-left:8px;">Quá hạn xử lý</span>`
      : "";

    const deadlineLabel = (statusFilter === "pending" && deadlineTime)
      ? `<div style="font-size:0.82rem;color:${item.isOverdue ? "var(--red,#dc2626)" : "var(--text-secondary)"};">Hạn xử lý: ${deadlineTime}</div>`
      : "";

    const actionsHtml = statusFilter === "pending"
      ? `
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;">
          <input type="text" id="resolveInput-${item._id}" placeholder="Nhập đúng MSSV"
            style="padding:7px 10px;border:1px solid var(--border);border-radius:8px;font-size:0.9rem;width:160px;" />
          <button onclick="resolveMssvRequest('${item._id}')">Xác nhận MSSV</button>
          <button onclick="dismissMssvRequest('${item._id}')" style="background:var(--surface);color:var(--text-primary);border:1px solid var(--border);">Huỷ</button>
        </div>
      `
      : `
        <p style="margin:10px 0 0;font-size:0.88rem;color:var(--text-secondary);">
          ${item.status === "resolved"
            ? `Đã xác nhận MSSV: <strong>${item.resolvedStudentId}</strong>`
            : `Đã huỷ${item.dismissReason ? ` — lý do: <em>${escapeHtml(item.dismissReason)}</em>` : ""}`}
          ${item.resolvedBy ? ` — bởi ${item.resolvedBy}` : ""}
        </p>
      `;

    return `
      <div class="criterion-card" style="margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <div>
            <div style="font-weight:600;">${item.fullName}${overdueBadge}</div>
            <div style="font-size:0.88rem;color:var(--text-secondary);">
              Lớp/chi Hội: ${item.className}
              ${item.attemptedStudentId ? ` · MSSV đã nhập: ${item.attemptedStudentId}` : ""}
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:0.82rem;color:var(--text-secondary);">${createdAt}</div>
            ${deadlineLabel}
          </div>
        </div>
        ${actionsHtml}
      </div>
    `;
  }).join("");
}

async function resolveMssvRequest(id) {
  const input = document.getElementById(`resolveInput-${id}`);
  const resolvedStudentId = input ? input.value.trim() : "";

  if (!resolvedStudentId) {
    alert("Vui lòng nhập MSSV để xác nhận.");
    return;
  }

  try {
    const res = await fetch(`/api/admin-dashboard/mssv-requests/${id}/resolve`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resolvedStudentId })
    });
    const data = await res.json();

    if (!data.success) {
      alert(data.message || "Không thể xác nhận yêu cầu.");
      return;
    }

    alert(data.message);
    loadMssvRequests();
    fetchPendingBadge();
  } catch (error) {
    console.error("Resolve MSSV request error:", error);
    alert("Lỗi kết nối server.");
  }
}

async function dismissMssvRequest(id) {
  // Bắt buộc nhập lý do để sinh viên tra cứu bằng mã theo dõi hiểu vì sao bị huỷ
  const input = prompt("Nhập lý do huỷ yêu cầu (sinh viên sẽ thấy lý do này khi tra cứu bằng mã theo dõi):");
  if (input === null) return;
  const reason = input.trim();
  if (reason.length < 3) {
    alert("Vui lòng nhập lý do huỷ (ít nhất 3 ký tự).");
    return;
  }

  try {
    const res = await fetch(`/api/admin-dashboard/mssv-requests/${id}/dismiss`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason })
    });
    const data = await res.json();

    if (!data.success) {
      alert(data.message || "Không thể huỷ yêu cầu.");
      return;
    }

    loadMssvRequests();
    fetchPendingBadge();
  } catch (error) {
    console.error("Dismiss MSSV request error:", error);
    alert("Lỗi kết nối server.");
  }
}

function formatRelativeTime(dateStr) {
  if (!dateStr) return "Chưa có dữ liệu";
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Vừa xong";
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} ngày trước`;
}

async function loadAiStatus() {
  const badge = document.getElementById("aiStatusBadge");
  const modelEl = document.getElementById("aiStatusModel");
  const lastActivityEl = document.getElementById("aiStatusLastActivity");
  const last24hEl = document.getElementById("aiStatus24h");

  try {
    const res = await fetch("/api/admin-dashboard/ai-status", { credentials: "include" });
    const data = await res.json();

    if (!data.success) return;

    if (badge) {
      badge.textContent = data.configured ? "Đã cấu hình" : "Chưa cấu hình";
      badge.style.background = data.configured ? "var(--green,#16a34a)" : "var(--red,#dc2626)";
      badge.style.color = "#fff";
    }

    if (modelEl) modelEl.textContent = data.model || "—";
    if (lastActivityEl) lastActivityEl.textContent = formatRelativeTime(data.lastActivityAt);

    if (last24hEl) {
      last24hEl.textContent = data.last24hErrorCount > 0
        ? `${data.last24hCount} lượt (${data.last24hErrorCount} lỗi)`
        : `${data.last24hCount} lượt`;
    }
  } catch (e) {
    console.error("Load AI status error:", e);
    if (badge) {
      badge.textContent = "Lỗi tải trạng thái";
      badge.style.background = "var(--red,#dc2626)";
      badge.style.color = "#fff";
    }
  }
}

// ── Mật khẩu lớp 2 của tab Kỹ thuật ──────────────────────────────────────
function showTechLock(message) {
  stopTechnicalMonitoring();
  const lock = document.getElementById("techLockBox");
  const content = document.getElementById("techContent");
  const err = document.getElementById("techLockError");
  const input = document.getElementById("techPasswordInput");
  if (content) content.style.display = "none";
  if (lock) lock.style.display = "block";
  if (err) {
    err.textContent = message || "";
    err.style.display = message ? "block" : "none";
  }
  if (input) { input.value = ""; input.focus(); }
}

function showTechContent() {
  const lock = document.getElementById("techLockBox");
  const content = document.getElementById("techContent");
  if (lock) lock.style.display = "none";
  if (content) content.style.display = "block";
  startTechnicalMonitoring();
}

async function openTechnicalTab() {
  try {
    const res = await fetch("/api/admin-dashboard/tech/status", { credentials: "include" });
    const data = await res.json();
    if (data.success && data.unlocked) showTechContent();
    else showTechLock("");
  } catch {
    showTechLock("Không kiểm tra được trạng thái khoá.");
  }
}

async function unlockTechnicalTab() {
  const input = document.getElementById("techPasswordInput");
  const password = input ? input.value : "";
  if (!password) { showTechLock("Vui lòng nhập mật khẩu."); return; }
  try {
    const res = await fetch("/api/admin-dashboard/tech/unlock", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password })
    });
    const data = await res.json();
    if (data.success) showTechContent();
    else showTechLock(data.message || "Mật khẩu không đúng.");
  } catch {
    showTechLock("Không thể kết nối server.");
  }
}
window.unlockTechnicalTab = unlockTechnicalTab;

// ── Tab Kỹ thuật: kiểm tra kết nối realtime (tự động, không cần bấm) ──────
const SYSTEM_HEALTH_INTERVAL_MS = 8000;
let systemHealthTimer = null;
let systemHealthBusy = false;

function startTechnicalMonitoring() {
  stopTechnicalMonitoring();
  refreshTechnicalTab();
  systemHealthTimer = setInterval(refreshTechnicalTab, SYSTEM_HEALTH_INTERVAL_MS);
}

function stopTechnicalMonitoring() {
  if (systemHealthTimer) {
    clearInterval(systemHealthTimer);
    systemHealthTimer = null;
  }
}

async function refreshTechnicalTab() {
  if (document.hidden || systemHealthBusy) return;
  systemHealthBusy = true;
  try {
    await Promise.all([loadSystemHealth(), loadAiStatus(), loadPushRequired()]);
  } finally {
    systemHealthBusy = false;
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && systemHealthTimer) refreshTechnicalTab();
});

async function loadPushRequired() {
  const toggle = document.getElementById("pushRequiredToggle");
  const devicesEl = document.getElementById("pushRequiredDevices");
  if (!toggle || document.activeElement === toggle) return;
  try {
    const res = await fetch("/api/admin-dashboard/push-required", { credentials: "include" });
    const data = await res.json();
    if (!data.success) return;
    toggle.checked = data.required;
    if (devicesEl) devicesEl.textContent = `${data.devices} thiết bị đã đăng ký nhận thông báo.`;
  } catch (e) {
    console.error("Load push-required error:", e);
  }
}

async function submitSuperPasswordChange() {
  const resultEl = document.getElementById("superPasswordResult");
  const val = (id) => (document.getElementById(id) || {}).value || "";
  const body = {
    currentPassword: val("spCurrentPassword"),
    newPassword: val("spNewPassword"),
    confirmPassword: val("spConfirmPassword")
  };
  const show = (text, ok) => {
    if (!resultEl) return;
    resultEl.textContent = text;
    resultEl.style.color = ok ? "var(--green,#16a34a)" : "var(--red,#dc2626)";
  };

  if (!body.currentPassword || !body.newPassword || !body.confirmPassword) {
    show("Vui lòng nhập đầy đủ thông tin.", false);
    return;
  }
  if (body.newPassword !== body.confirmPassword) {
    show("Mật khẩu nhập lại không khớp.", false);
    return;
  }
  if (body.newPassword.length < 8) {
    show("Mật khẩu mới phải có ít nhất 8 ký tự.", false);
    return;
  }

  try {
    const res = await fetch("/api/admin-dashboard/super-admin/change-password", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    show(data.message || (data.success ? "Đã đổi mật khẩu." : "Không đổi được mật khẩu."), Boolean(data.success));
    if (data.success) {
      ["spCurrentPassword", "spNewPassword", "spConfirmPassword"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
    }
  } catch (e) {
    console.error("Super password change error:", e);
    show("Không thể kết nối server.", false);
  }
}

async function onPushRequiredToggle(checkbox) {
  const resultEl = document.getElementById("pushRequiredResult");
  const required = checkbox.checked;
  if (required && !confirm("Bật bắt buộc: mọi sinh viên/admin chi Hội chưa bật thông báo sẽ bị chặn cho tới khi bật. Tiếp tục?")) {
    checkbox.checked = false;
    return;
  }
  try {
    const res = await fetch("/api/admin-dashboard/push-required", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ required })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || "Lỗi");
    if (resultEl) {
      resultEl.textContent = required ? "Đã bật bắt buộc Web Push." : "Đã tắt bắt buộc Web Push.";
      resultEl.style.color = "var(--green,#16a34a)";
    }
  } catch (e) {
    checkbox.checked = !required;
    if (resultEl) {
      resultEl.textContent = "Không cập nhật được cài đặt.";
      resultEl.style.color = "var(--red,#dc2626)";
    }
  }
}

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return d > 0 ? `${d} ngày ${h} giờ` : h > 0 ? `${h} giờ ${m} phút` : `${m} phút`;
}

async function loadSystemHealth() {
  const list = document.getElementById("systemHealthList");
  const badge = document.getElementById("systemHealthBadge");
  const serverEl = document.getElementById("systemHealthServer");
  const updatedEl = document.getElementById("systemHealthUpdated");
  if (!list) return;

  const STATUS = {
    ok: { icon: "🟢", text: "Hoạt động", color: "var(--green,#16a34a)" },
    error: { icon: "🔴", text: "Lỗi", color: "var(--red,#dc2626)" },
    unconfigured: { icon: "⚪", text: "Chưa cấu hình", color: "var(--text-secondary,#6b7280)" }
  };

  try {
    const res = await fetch("/api/admin-dashboard/system-health", { credentials: "include" });
    const data = await res.json();
    if (data.code === "TECH_LOCKED") { showTechLock("Phiên mở khoá đã hết hạn, vui lòng nhập lại."); return; }
    if (!data.success) throw new Error(data.message || "Lỗi");

    list.innerHTML = data.checks.map((c) => {
      const st = STATUS[c.status] || STATUS.error;
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 12px;background:var(--surface-alt,#f9fafb);border:1px solid var(--border);border-radius:8px;">
        <div style="min-width:0;">
          <div style="font-weight:600;">${st.icon} ${escapeHtml(c.label)}</div>
          <div style="font-size:0.82rem;color:var(--text-secondary);word-break:break-word;">${escapeHtml(c.detail || "")}</div>
        </div>
        <div style="text-align:right;white-space:nowrap;">
          <div style="font-weight:700;color:${st.color};">${st.text}</div>
          ${c.status === "unconfigured" ? "" : `<div style="font-size:0.78rem;color:var(--text-secondary);">${c.latencyMs}ms</div>`}
        </div>
      </div>`;
    }).join("");

    const errors = data.checks.filter((c) => c.status === "error").length;
    const unconfigured = data.checks.filter((c) => c.status === "unconfigured").length;
    if (badge) {
      badge.textContent = errors > 0 ? `${errors} kết nối lỗi`
        : unconfigured > 0 ? `${unconfigured} chưa cấu hình` : "Tất cả bình thường";
      badge.style.background = errors > 0 ? "var(--red,#dc2626)"
        : unconfigured > 0 ? "var(--amber,#d97706)" : "var(--green,#16a34a)";
      badge.style.color = "#fff";
    }

    if (serverEl && data.server) {
      serverEl.textContent = `Máy chủ: chạy ${formatUptime(data.server.uptimeSeconds)} · RAM ${data.server.memoryMb}MB · Node ${data.server.nodeVersion}`;
    }
    if (updatedEl) {
      updatedEl.textContent = `Cập nhật lúc ${new Date(data.checkedAt).toLocaleTimeString("vi-VN")} (tự động mỗi ${SYSTEM_HEALTH_INTERVAL_MS / 1000}s)`;
    }
  } catch (e) {
    console.error("Load system health error:", e);
    if (badge) {
      badge.textContent = "Mất kết nối máy chủ";
      badge.style.background = "var(--red,#dc2626)";
      badge.style.color = "#fff";
    }
    if (updatedEl) updatedEl.textContent = "Không lấy được trạng thái, đang thử lại...";
  }
}

function onMaintenanceToggle(checkbox) {
  const enabled = checkbox.checked;
  checkbox.checked = !enabled; // chỉ đổi giao diện sau khi server xác nhận
  const msg = enabled
    ? "Bật chế độ bảo trì: sinh viên sẽ không truy cập được hệ thống. Tiếp tục?"
    : "Tắt chế độ bảo trì và cho sinh viên truy cập lại. Tiếp tục?";
  if (!confirm(msg)) return;
  applyMaintenanceChange(enabled);
}

async function applyMaintenanceChange(enabled) {
  const checkbox = document.getElementById("maintenanceToggle");
  const result = document.getElementById("maintenanceResult");
  if (checkbox) checkbox.disabled = true;

  try {
    const res = await fetch("/api/admin-dashboard/maintenance-mode", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled })
    });
    const data = await res.json();
    if (data.success) {
      if (checkbox) checkbox.checked = enabled;
      result.textContent = data.message;
      result.className = "fix-result-msg fix-result-msg--success";
      updateMaintenanceDesc(enabled);
    } else {
      result.textContent = data.message || "Có lỗi xảy ra.";
      result.className = "fix-result-msg fix-result-msg--error";
      if (checkbox) checkbox.checked = !enabled;
    }
  } catch (e) {
    result.textContent = "Lỗi kết nối server.";
    result.className = "fix-result-msg fix-result-msg--error";
    if (checkbox) checkbox.checked = !enabled;
  } finally {
    if (checkbox) checkbox.disabled = false;
    setTimeout(() => { result.textContent = ""; }, 4000);
  }
}

function updateMaintenanceDesc(enabled) {
  const desc = document.getElementById("maintenanceDesc");
  if (!desc) return;
  if (enabled) {
    desc.innerHTML =
      '<strong style="color:var(--red)">Đang bật — sinh viên không thể truy cập hệ thống.</strong> ' +
      'Admin vẫn hoạt động bình thường.';
  } else {
    desc.textContent =
      "Khi bật, sinh viên sẽ thấy trang thông báo bảo trì thay vì truy cập hệ thống. Admin vẫn đăng nhập và quản lý bình thường.";
  }
}

window.onMaintenanceToggle = onMaintenanceToggle;

// ── Broadcast Push Notification ───────────────────────────────────────────

async function sendBroadcastPush() {
  const btn = document.getElementById("broadcastPushBtn");
  const result = document.getElementById("broadcastPushResult");
  const title = document.getElementById("broadcastTitle").value.trim();
  const body = document.getElementById("broadcastBody").value.trim();
  const url = document.getElementById("broadcastUrl").value.trim();
  const target = document.getElementById("broadcastTarget").value;

  if (!title || !body) {
    result.textContent = "Vui lòng nhập tiêu đề và nội dung thông báo.";
    result.className = "fix-result-msg fix-result-msg--error";
    return;
  }

  btn.disabled = true;
  btn.textContent = "Đang gửi...";
  result.textContent = "";

  try {
    const res = await fetch("/api/admin-dashboard/broadcast-push", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, body, url: url || undefined, target })
    });
    const data = await res.json();
    if (data.success) {
      result.textContent = data.message;
      result.className = "fix-result-msg fix-result-msg--success";
      document.getElementById("broadcastTitle").value = "";
      document.getElementById("broadcastBody").value = "";
      document.getElementById("broadcastUrl").value = "";
    } else {
      result.textContent = data.message || "Có lỗi xảy ra.";
      result.className = "fix-result-msg fix-result-msg--error";
    }
  } catch (e) {
    result.textContent = "Lỗi kết nối server.";
    result.className = "fix-result-msg fix-result-msg--error";
  } finally {
    btn.disabled = false;
    btn.textContent = "Gửi thông báo";
    setTimeout(() => { result.textContent = ""; }, 6000);
  }
}

window.sendBroadcastPush = sendBroadcastPush;

// ── Class Support List ────────────────────────────────────────────────────

function renderPersonRow(label, person) {
  if (!person || !person.fullName) return "";
  const phone = person.phone ? `<span style="color:var(--text-secondary);margin-left:8px;">📞 ${escapeHtml(person.phone)}</span>` : "";
  const zalo  = person.zalo  ? `<span style="color:var(--text-secondary);margin-left:8px;">Zalo: ${escapeHtml(person.zalo)}</span>`  : "";
  return `<div style="display:flex;align-items:baseline;gap:6px;margin-bottom:4px;font-size:0.88rem;">
    <span style="min-width:120px;font-weight:600;color:var(--text-secondary);">${label}</span>
    <span>${escapeHtml(person.fullName)}</span>${phone}${zalo}
  </div>`;
}

async function loadClassSupportList() {
  const container = document.getElementById("classSupportListBody");
  if (!container) return;

  try {
    const res = await fetch("/api/admin-dashboard/all-class-support", { credentials: "include" });
    const data = await res.json();

    if (!data.success) {
      container.innerHTML = `<p style="color:var(--red);font-size:0.9rem;">${data.message || "Không thể tải dữ liệu."}</p>`;
      return;
    }

    if (!data.list || data.list.length === 0) {
      container.innerHTML = `<p style="color:var(--text-secondary);font-size:0.9rem;">Chưa có thông tin nào được upload.</p>`;
      return;
    }

    container.innerHTML = data.list.map(item => {
      const uyVienRows = (item.uyVienBCHList || [])
        .map((uv, idx) => renderPersonRow(`Ủy viên BCH ${idx + 1}`, uv))
        .join("");
      const updatedAt = item.updatedAt
        ? new Date(item.updatedAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })
        : "";

      return `<div style="border:1px solid var(--border);border-radius:10px;padding:14px 16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span style="font-weight:700;font-size:1rem;">${escapeHtml(item.className)}</span>
          ${updatedAt ? `<span style="font-size:0.8rem;color:var(--text-secondary);">Cập nhật: ${updatedAt}</span>` : ""}
        </div>
        ${renderPersonRow("Chi Hội trưởng", item.chiHoiTruong)}
        ${renderPersonRow("Chi Hội phó", item.chiHoiPho)}
        ${uyVienRows}
        ${renderPersonRow("CTV BCH", item.ctvBCH)}
        ${(item.extraCtvBCHList || []).map(c => renderPersonRow("CTV BCH", c)).join("")}
      </div>`;
    }).join("");
  } catch (e) {
    container.innerHTML = `<p style="color:var(--red);font-size:0.9rem;">Lỗi kết nối server.</p>`;
  }
}

// ── Activity Participants Modal ───────────────────────────────────────────

function openActivityParticipantsModal(activityId) {
  const modal = document.getElementById("activityParticipantsModal");
  const titleEl = document.getElementById("activityParticipantsTitle");
  const countEl = document.getElementById("activityParticipantsCount");
  const thead = document.getElementById("activityParticipantsHead");
  const tbody = document.getElementById("activityParticipantsBody");

  if (!modal) return;

  const entry = _activityParticipantsMap[activityId] || { title: "Không rõ", participants: [], activity: null };
  const { title, participants, activity: act } = entry;

  titleEl.textContent = title;
  countEl.textContent = `${participants.length} sinh viên tham gia`;

  const TH = (label) => `<th style="padding:8px 10px;border-bottom:2px solid var(--border);border-right:1px solid var(--border);white-space:nowrap;background:var(--surface-alt,#f9fafb);font-size:0.82rem;">${label}</th>`;
  const TD = (val, bold) => `<td style="padding:7px 10px;border-bottom:1px solid var(--border);border-right:1px solid var(--border);white-space:nowrap;${bold ? "font-weight:600;" : "color:var(--text-secondary);"}">${escapeHtml(String(val ?? ""))}</td>`;

  const hasSubCriteria     = participants.some(p => p.subCriteria);
  const hasAcademic        = act?.category === "hocTapTot";
  const hasKyNang          = participants.some(p => p.kyNangEvidenceType);
  const hasHoiNhap         = participants.some(p => p.hoiNhapEvidenceType);
  const hasVolunteerDays   = participants.some(p => p.volunteerDays);

  const actDate = act?.date ? new Date(act.date).toLocaleDateString("vi-VN") : "";
  const actOrg  = formatOrganizerLevel(act?.organizerLevel);
  const actCat  = categoryLabels[act?.category] || act?.category || "";

  thead.innerHTML = `<tr>
    ${TH("#")}${TH("MSSV")}${TH("Họ và tên")}${TH("Chi Hội")}
    ${TH("Tên hoạt động")}${TH("Tiêu chí")}${TH("Cấp tổ chức")}${TH("Ngày")}
    ${hasSubCriteria   ? TH("Phân nhóm")          : ""}
    ${hasAcademic      ? TH("Loại học thuật")      : ""}
    ${hasKyNang        ? TH("Loại kỹ năng")        : ""}
    ${hasHoiNhap       ? TH("Loại hội nhập")       : ""}
    ${hasVolunteerDays ? TH("Số ngày TN")          : ""}
  </tr>`;

  if (participants.length === 0) {
    const cols = 8 + [hasSubCriteria, hasAcademic, hasKyNang, hasHoiNhap, hasVolunteerDays].filter(Boolean).length;
    tbody.innerHTML = `<tr><td colspan="${cols}" style="padding:14px 10px;color:var(--text-secondary);">Không có sinh viên nào.</td></tr>`;
  } else {
    tbody.innerHTML = participants.map((p, i) => {
      const bg = i % 2 === 1 ? "background:var(--surface-alt,#f9fafb);" : "";
      return `<tr style="${bg}">
        ${TD(i + 1)}
        ${TD(p.studentId || "—", true)}
        ${TD(p.fullName || "—", true)}
        ${TD(p.className || "—")}
        ${TD(title)}
        ${TD(actCat)}
        ${TD(actOrg)}
        ${TD(actDate)}
        ${hasSubCriteria   ? TD(formatHoiNhapSubCriteria(p.subCriteria))         : ""}
        ${hasAcademic      ? TD(formatAcademicEvidenceType(p.academicEvidenceType)) : ""}
        ${hasKyNang        ? TD(formatKyNangEvidenceType(p.kyNangEvidenceType))   : ""}
        ${hasHoiNhap       ? TD(formatHoiNhapEvidenceType(p.hoiNhapEvidenceType)) : ""}
        ${hasVolunteerDays ? TD(p.volunteerDays ? `${p.volunteerDays} ngày` : "—") : ""}
      </tr>`;
    }).join("");
  }

  modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeActivityParticipantsModal() {
  const modal = document.getElementById("activityParticipantsModal");
  if (modal) modal.classList.add("hidden");
  document.body.style.overflow = "";
}

window.openActivityParticipantsModal = openActivityParticipantsModal;
window.closeActivityParticipantsModal = closeActivityParticipantsModal;

// ── Edit Activity Modal ────────────────────────────────────────────────────

function openEditActivityModal(activity) {
  document.getElementById("editActivityId").value = activity._id;
  document.getElementById("editActivityTitle").value = activity.title || "";
  document.getElementById("editActivityCategory").value = activity.category || "daoDucTot";
  document.getElementById("editActivityOrganizerLevel").value = activity.organizerLevel || "khac";

  const dateVal = activity.date ? activity.date.slice(0, 10) : "";
  document.getElementById("editActivityDate").value = dateVal;

  document.getElementById("editActivityAcademicType").value = activity.academicEvidenceType || "";
  document.getElementById("editActivityVolunteerDays").value = activity.volunteerDays ?? 0;
  document.getElementById("editActivitySubCriteria").value = activity.subCriteria || "ngoaiNgu";
  document.getElementById("editActivityKyNangType").value = activity.kyNangEvidenceType || "";
  document.getElementById("editActivityHoiNhapType").value = activity.hoiNhapEvidenceType || "";

  document.getElementById("editActivityEligibleInfo").classList.add("hidden");

  const addFile = document.getElementById("editActivityAddParticipantsFile");
  if (addFile) addFile.value = "";
  const addMsg = document.getElementById("editActivityAddParticipantsMsg");
  if (addMsg) addMsg.textContent = "";

  onEditCategoryChange();

  document.getElementById("editActivityModal").classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeEditActivityModal() {
  document.getElementById("editActivityModal").classList.add("hidden");
  document.body.style.overflow = "";
}

function onEditCategoryChange() {
  const cat = document.getElementById("editActivityCategory").value;
  document.getElementById("editAcademicGroup").classList.toggle("hidden", cat !== "hocTapTot");
  document.getElementById("editVolunteerGroup").classList.toggle("hidden", cat !== "tinhNguyenTot");
  document.getElementById("editHoiNhapGroup").classList.toggle("hidden", cat !== "hoiNhapTot");
  onEditSubCriteriaChange();
}

function onEditSubCriteriaChange() {
  const cat = document.getElementById("editActivityCategory").value;
  const sub = document.getElementById("editActivitySubCriteria").value;
  const isHoiNhap = cat === "hoiNhapTot";
  document.getElementById("editKyNangGroup").classList.toggle("hidden", !(isHoiNhap && sub === "kyNang"));
  document.getElementById("editHoiNhapTypeGroup").classList.toggle("hidden", !(isHoiNhap && sub === "hoiNhap"));
}

async function saveEditActivity() {
  const id = document.getElementById("editActivityId").value;
  const cat = document.getElementById("editActivityCategory").value;

  const body = {
    title:            document.getElementById("editActivityTitle").value.trim(),
    category:         cat,
    organizerLevel:   document.getElementById("editActivityOrganizerLevel").value,
    date:             document.getElementById("editActivityDate").value
  };

  if (cat === "hocTapTot") {
    body.academicEvidenceType = document.getElementById("editActivityAcademicType").value;
  }
  if (cat === "tinhNguyenTot") {
    body.volunteerDays = Number(document.getElementById("editActivityVolunteerDays").value) || 0;
  }
  if (cat === "hoiNhapTot") {
    const sub = document.getElementById("editActivitySubCriteria").value;
    body.subCriteria = sub;
    if (sub === "kyNang")   body.kyNangEvidenceType  = document.getElementById("editActivityKyNangType").value;
    if (sub === "hoiNhap")  body.hoiNhapEvidenceType = document.getElementById("editActivityHoiNhapType").value;
  }

  const saveBtn = document.querySelector("#editActivityModal .btn-primary");
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Đang lưu..."; }

  try {
    const res = await fetch(`/api/admin-dashboard/activities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body)
    });

    const data = await res.json();

    if (data.success) {
      const info = document.getElementById("editActivityEligibleInfo");
      const levels = (data.eligibleAwardLevels || []).map(l =>
        l === "truong" ? "Cấp Trường" : l === "dhqg" ? "ĐHQG-HCM" : "Thành phố"
      ).join(", ");
      info.textContent = `Đã lưu. Cấp công nhận: ${levels || "Chưa xác định"}`;
      info.className = "edit-eligible-info edit-eligible-info--ok";

      await loadUploadedActivities();
      closeEditActivityModal();
    } else {
      const info = document.getElementById("editActivityEligibleInfo");
      info.textContent = data.message || "Lưu thất bại.";
      info.className = "edit-eligible-info edit-eligible-info--err";
    }
  } catch (err) {
    console.error("Save edit activity error:", err);
  } finally {
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Lưu thay đổi"; }
  }
}

async function uploadAdditionalParticipants() {
  const activityId = document.getElementById("editActivityId").value;
  const fileInput = document.getElementById("editActivityAddParticipantsFile");
  const msg = document.getElementById("editActivityAddParticipantsMsg");

  msg.textContent = "";
  msg.style.color = "";

  if (!fileInput.files || !fileInput.files[0]) {
    msg.textContent = "Vui lòng chọn file Excel.";
    msg.style.color = "var(--red,#dc2626)";
    return;
  }

  const formData = new FormData();
  formData.append("file", fileInput.files[0]);

  const btn = document.querySelector("#editActivityModal .btn-secondary[onclick*='uploadAdditionalParticipants']") ||
    [...document.querySelectorAll("#editActivityModal button")].find(b => b.textContent.includes("Thêm sinh viên"));
  if (btn) { btn.disabled = true; btn.textContent = "Đang upload..."; }

  try {
    const res = await fetch(`/api/admin-dashboard/activities/${activityId}/add-participants`, {
      method: "POST",
      credentials: "include",
      body: formData
    });
    const data = await res.json();

    if (data.success) {
      msg.style.color = "var(--green,#16a34a)";
      msg.textContent = data.message;
      if (data.errors && data.errors.length > 0) {
        msg.textContent += ` (${data.errors.length} dòng lỗi bị bỏ qua)`;
      }
      fileInput.value = "";
      await loadUploadedActivities();
    } else {
      msg.style.color = "var(--red,#dc2626)";
      msg.textContent = data.message || "Upload thất bại.";
    }
  } catch (err) {
    console.error("Upload additional participants error:", err);
    msg.style.color = "var(--red,#dc2626)";
    msg.textContent = "Lỗi kết nối.";
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Thêm sinh viên"; }
  }
}

async function deleteCheckinSession(id, title) {
  if (!confirm(`Xóa phiên "${title}"? Toàn bộ dữ liệu check-in của phiên này sẽ bị xóa vĩnh viễn.`)) return;

  try {
    const res = await fetch(`/api/admin-dashboard/checkin/sessions/${id}`, {
      method: "DELETE",
      credentials: "include"
    });
    const data = await res.json();

    if (data.success) {
      if (activeCheckinSessionId === id) {
        activeCheckinSessionId = null;
        stopCheckinScanner();
        document.getElementById("checkinActivePanel").classList.add("hidden");
        document.getElementById("checkinNoSession").classList.remove("hidden");
      }
      await loadCheckinSessions();
    } else {
      alert(data.message || "Xóa phiên thất bại.");
    }
  } catch (err) {
    console.error("Delete checkin session error:", err);
    alert("Lỗi kết nối khi xóa phiên.");
  }
}

window.uploadAdditionalParticipants = uploadAdditionalParticipants;
window.deleteCheckinSession = deleteCheckinSession;
window.openEditActivityModal = openEditActivityModal;
window.closeEditActivityModal = closeEditActivityModal;
window.onEditCategoryChange = onEditCategoryChange;
window.onEditSubCriteriaChange = onEditSubCriteriaChange;
window.saveEditActivity = saveEditActivity;

// ===============================
// CHECK-IN HOẠT ĐỘNG
// ===============================

let activeCheckinSessionId = null;
let checkinScannerRunning = false;
let currentFacingMode = "environment";

async function loadCheckinSessions() {
  try {
    const res = await fetch("/api/admin-dashboard/checkin/sessions", { credentials: "include" });
    const data = await res.json();

    const list = document.getElementById("checkinSessionList");
    if (!list) return;

    if (!data.sessions || data.sessions.length === 0) {
      list.innerHTML = '<p style="color:var(--gray-500);font-size:0.85rem;">Chưa có phiên nào.</p>';
      return;
    }

    list.innerHTML = data.sessions.map((s) => `
      <div class="checkin-session-item ${s._id === activeCheckinSessionId ? "active" : ""}" onclick="selectCheckinSession('${s._id}', ${JSON.stringify(s.title).replace(/"/g, '&quot;')}, ${JSON.stringify(s.description || "").replace(/"/g, '&quot;')}, '${s.securityCode || ""}')">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px;">
          <div style="min-width:0;">
            <div style="font-weight:600;font-size:0.9rem;">${s.title}</div>
            ${s.description ? `<div style="font-size:0.8rem;color:var(--gray-500);">${s.description}</div>` : ""}
            <div style="font-size:0.78rem;color:var(--gray-400);margin-top:2px;">${new Date(s.createdAt).toLocaleString("vi-VN")}</div>
            ${s.securityCode ? `<div style="font-family:monospace;font-size:0.82rem;font-weight:700;color:var(--blue-mid);margin-top:3px;letter-spacing:.1em;">🔑 ${s.securityCode}</div>` : ""}
          </div>
          ${(adminRole === "super_admin" || s.createdBy === adminUsername) ? `<button class="danger-btn" style="font-size:0.75rem;padding:3px 8px;flex-shrink:0;" onclick="event.stopPropagation();deleteCheckinSession('${s._id}', ${JSON.stringify(s.title).replace(/"/g, '&quot;')})">Xóa</button>` : ""}
        </div>
      </div>
    `).join("");
  } catch (error) {
    console.error("Load checkin sessions error:", error);
  }
}

async function createCheckinSession() {
  const title = document.getElementById("checkinSessionTitle").value.trim();
  const description = document.getElementById("checkinSessionDesc").value.trim();
  const msg = document.getElementById("createCheckinMsg");

  msg.textContent = "";
  msg.className = "checkin-msg";

  if (!title) {
    msg.textContent = "Vui lòng nhập tên phiên.";
    msg.classList.add("checkin-msg-error");
    return;
  }

  try {
    const res = await fetch("/api/admin-dashboard/checkin/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ title, description })
    });
    const data = await res.json();

    if (!data.success) {
      msg.textContent = data.message || "Tạo phiên thất bại.";
      msg.classList.add("checkin-msg-error");
      return;
    }

    document.getElementById("checkinSessionTitle").value = "";
    document.getElementById("checkinSessionDesc").value = "";
    msg.textContent = "Tạo phiên thành công!";
    msg.classList.add("checkin-msg-success");

    await loadCheckinSessions();
    selectCheckinSession(data.session._id, data.session.title, data.session.description || "", data.session.securityCode || "");
  } catch (error) {
    console.error("Create checkin session error:", error);
    msg.textContent = "Lỗi kết nối.";
    msg.classList.add("checkin-msg-error");
  }
}

async function selectCheckinSession(id, title, description, securityCode) {
  stopCheckinScanner();
  activeCheckinSessionId = id;

  document.getElementById("checkinActiveTitle").textContent = title;
  document.getElementById("checkinActiveDesc").textContent = description;
  document.getElementById("checkinSecurityCode").textContent = securityCode || "------";
  document.getElementById("checkinActivePanel").classList.remove("hidden");
  document.getElementById("checkinNoSession").classList.add("hidden");
  document.getElementById("checkinScanMsg").textContent = "";

  await loadCheckinSessions();
  await loadCheckinRecords();
}

function copySecurityCode() {
  const code = document.getElementById("checkinSecurityCode").textContent;
  if (!code || code === "------") return;
  navigator.clipboard.writeText(code).then(() => {
    const btn = event.target;
    const orig = btn.textContent;
    btn.textContent = "Đã sao chép!";
    setTimeout(() => { btn.textContent = orig; }, 1500);
  });
}

let _volunteerQRInstance = null;

function showVolunteerQRModal() {
  const code = document.getElementById("checkinSecurityCode").textContent;
  if (!code || code === "------") return;

  const url = `${window.location.origin}/checkin-volunteer.html?code=${code}`;
  const canvas = document.getElementById("volunteerQRCanvas");
  canvas.innerHTML = "";

  _volunteerQRInstance = new QRCode(canvas, {
    text: url,
    width: 200,
    height: 200,
    colorDark: "#1a365d",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });

  document.getElementById("volunteerQRCode").textContent = code;
  document.getElementById("volunteerQRModal").classList.remove("hidden");
}

function closeVolunteerQRModal() {
  document.getElementById("volunteerQRModal").classList.add("hidden");
}

async function loadCheckinRecords() {
  if (!activeCheckinSessionId) return;

  try {
    const res = await fetch(`/api/admin-dashboard/checkin/sessions/${activeCheckinSessionId}`, { credentials: "include" });
    const data = await res.json();

    if (!data.success) return;

    const checkins = data.session.checkins || [];
    const badge = document.getElementById("checkinCount");
    badge.textContent = `${checkins.length} sinh viên`;

    const tbody = document.getElementById("checkinRecordBody");
    if (checkins.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="padding:12px;color:var(--gray-500);text-align:center;">Chưa có ai check-in.</td></tr>';
      return;
    }

    const sorted = [...checkins].sort((a, b) => new Date(b.checkinAt) - new Date(a.checkinAt));
    tbody.innerHTML = sorted.map((c, i) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid var(--gray-200);">${checkins.length - i}</td>
        <td style="padding:8px;border-bottom:1px solid var(--gray-200);font-family:monospace;">${c.studentId}</td>
        <td style="padding:8px;border-bottom:1px solid var(--gray-200);font-weight:500;">${c.fullName}</td>
        <td style="padding:8px;border-bottom:1px solid var(--gray-200);">${c.className}</td>
        <td style="padding:8px;border-bottom:1px solid var(--gray-200);color:var(--gray-500);font-size:0.83rem;">${new Date(c.checkinAt).toLocaleString("vi-VN")}</td>
      </tr>
    `).join("");
  } catch (error) {
    console.error("Load checkin records error:", error);
  }
}

async function processCheckin(studentId) {
  if (!activeCheckinSessionId || !studentId?.trim()) return;

  const msg = document.getElementById("checkinScanMsg");

  try {
    const res = await fetch(`/api/admin-dashboard/checkin/sessions/${activeCheckinSessionId}/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ studentId: studentId.trim() })
    });
    const data = await res.json();

    msg.className = "checkin-msg";

    if (!data.success) {
      msg.textContent = data.message || "Check-in thất bại.";
      msg.classList.add("checkin-msg-error");
      return;
    }

    const c = data.checkin;
    msg.textContent = `✓ ${c.fullName} (${c.studentId}) — ${c.className}`;
    msg.classList.add("checkin-msg-success");

    if (navigator.vibrate) navigator.vibrate(150);
    msg.classList.add("checkin-shake");
    setTimeout(() => msg.classList.remove("checkin-shake"), 400);

    await loadCheckinRecords();
  } catch (error) {
    console.error("Checkin scan error:", error);
    msg.textContent = "Lỗi kết nối.";
    msg.className = "checkin-msg checkin-msg-error";
  }
}

function exportCheckinExcel() {
  if (!activeCheckinSessionId) return;
  window.open(`/api/admin-dashboard/checkin/sessions/${activeCheckinSessionId}/export`, "_blank");
}

async function doManualCheckin() {
  const input = document.getElementById("checkinManualInput");
  const studentId = input.value.trim();
  if (!studentId) return;

  await processCheckin(studentId);
  input.value = "";
  input.focus();
}

function startCheckinScanner() {
  if (checkinScannerRunning) return;

  const wrap = document.getElementById("checkinScannerWrap");
  const off = document.getElementById("checkinScannerOff");

  wrap.classList.remove("hidden");
  off.style.display = "none";

  const config = {
    inputStream: {
      type: "LiveStream",
      target: document.getElementById("checkinScannerViewport"),
      constraints: { facingMode: currentFacingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
      // Chỉ xử lý vùng giữa frame, giảm nhiễu từ background
      area: { top: "20%", right: "5%", bottom: "20%", left: "5%" }
    },
    locator: {
      patchSize: "medium",  // "small" nhanh hơn nhưng kém hơn với barcode nhỏ
      halfSample: true
    },
    decoder: {
      readers: ["code_128_reader"]  // JsBarcode dùng Code128 — chỉ cần reader này
    },
    frequency: 12,  // xử lý 12 frame/giây, đủ nhanh mà không tốn CPU
    locate: true
  };

  // Xác nhận đa frame: chỉ commit sau khi cùng 1 mã xuất hiện CONFIRM_NEEDED lần liên tiếp
  const CONFIRM_NEEDED = 3;
  // Sau khi đã check-in thành công, bỏ qua cùng mã trong COOLDOWN ms
  const COOLDOWN_MS = 3000;

  let detectionBuffer = [];
  let lastConfirmed = "";
  let lastConfirmedTime = 0;

  Quagga.init(config, (err) => {
    if (err) {
      console.error("Quagga init error:", err);
      // Ẩn wrap bất kể checkinScannerRunning vì init chưa kịp set flag
      document.getElementById("checkinScannerWrap").classList.add("hidden");
      document.getElementById("checkinScannerOff").style.display = "flex";
      document.getElementById("switchCamBtn")?.classList.add("hidden");
      const msg = document.getElementById("checkinScanMsg");
      msg.textContent = "Không thể bật camera. Vui lòng dùng nhập thủ công.";
      msg.className = "checkin-msg checkin-msg-error";
      return;
    }

    Quagga.start();
    checkinScannerRunning = true;

    // Hiện nút switch nếu thiết bị có nhiều camera
    navigator.mediaDevices?.enumerateDevices().then((devices) => {
      const videoCams = devices.filter((d) => d.kind === "videoinput");
      const btn = document.getElementById("switchCamBtn");
      if (btn) btn.classList.toggle("hidden", videoCams.length < 2);
    }).catch(() => {});

    Quagga.onDetected((result) => {
      const code = result?.codeResult?.code;
      if (!code) return;

      // Lọc theo error rate trung bình từng ký tự — bỏ qua đọc có chất lượng thấp
      const charErrors = (result.codeResult.decodedCodes || [])
        .filter((c) => c.error !== undefined)
        .map((c) => c.error);
      if (charErrors.length > 0) {
        const avgError = charErrors.reduce((a, b) => a + b, 0) / charErrors.length;
        if (avgError > 0.12) return;
      }

      // Rolling buffer xác nhận đa frame
      detectionBuffer.push(code);
      if (detectionBuffer.length > CONFIRM_NEEDED) detectionBuffer.shift();

      const confirmed = detectionBuffer.length === CONFIRM_NEEDED
        && detectionBuffer.every((c) => c === code);

      if (!confirmed) return;

      detectionBuffer = [];

      // Cooldown sau khi đã xử lý mã này gần đây
      const now = Date.now();
      if (code === lastConfirmed && now - lastConfirmedTime < COOLDOWN_MS) return;

      lastConfirmed = code;
      lastConfirmedTime = now;

      processCheckin(code);
    });
  });
}

function stopCheckinScanner() {
  if (!checkinScannerRunning) return;

  Quagga.stop();
  checkinScannerRunning = false;

  document.getElementById("checkinScannerWrap").classList.add("hidden");
  document.getElementById("checkinScannerOff").style.display = "flex";

  const btn = document.getElementById("switchCamBtn");
  if (btn) btn.classList.add("hidden");
}

function switchCheckinCamera() {
  currentFacingMode = currentFacingMode === "environment" ? "user" : "environment";
  Quagga.stop();
  checkinScannerRunning = false;
  startCheckinScanner();
}

async function logoutAdmin() {
  stopCheckinScanner();

  try {
    await fetch("/api/admin/logout", {
      method: "POST",
      credentials: "include"
    });
  } catch (error) {
    console.error("Logout admin error:", error);
  }

  localStorage.removeItem("adminUsername");
  localStorage.removeItem("adminRole");
  localStorage.removeItem("adminClassName");
  localStorage.removeItem("adminLoggedIn");

  window.location.href = "/admin.html";
}