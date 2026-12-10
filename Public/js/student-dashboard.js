let currentStudent = null;
let studentId = "";

// Dashboard hiện tại đang xử lý cấp Trường.
// Sau này khi làm trang ĐHQG / Thành, chỉ cần đổi currentAwardLevel.
let currentAwardLevel = "truong";

async function checkStudentSession() {
  try {
    const res = await fetch("/api/student/me", {
      method: "GET",
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) {
      window.location.href = "/student.html";
      return;
    }

    currentStudent = data.student;
    studentId = data.student.studentId;
    if (typeof initPushNotifications === "function") {
      // Phải đăng ký push (cấp cookie thiết bị) xong trước khi gọi API dữ liệu
      await initPushNotifications("student");
    }

    await loadDashboard();
  } catch (error) {
    console.error("Check student session error:", error);
    window.location.href = "/student.html";
  }
}

checkStudentSession();

const categories = [
  "daoDucTot",
  "hocTapTot",
  "theLucTot",
  "tinhNguyenTot",
  "hoiNhapTot",
  "khac"
];

const uploadCategories = [
  "hocTapTot",
  "theLucTot",
  "tinhNguyenTot",
  "hoiNhapTot",
  "khac"
];

const categoryLabels = {
  daoDucTot: "Đạo đức tốt",
  hocTapTot: "Học tập tốt",
  theLucTot: "Thể lực tốt",
  tinhNguyenTot: "Tình nguyện tốt",
  hoiNhapTot: "Hội nhập tốt",
  khac: "Khác"
};

function showTab(tabId, button) {
  document.querySelectorAll(".tab-content").forEach((tab) => {
    tab.classList.remove("active");
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.remove("active");
  });

  const selectedTab = document.getElementById(tabId);

  if (selectedTab) {
    selectedTab.classList.add("active");
  }

  if (button) {
    button.classList.add("active");
  } else {
    const matchingBtn = document.querySelector(`.tab-btn[onclick*="'${tabId}'"]`);
    if (matchingBtn) {
      matchingBtn.classList.add("active");
    }
  }

  window.scrollTo({ top: 0, behavior: "smooth" });

  if (window.innerWidth <= 768) closeSidebar();
}

async function loadDashboard() {
  try {
    const res = await fetch("/api/student-dashboard/me/dashboard", {
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) {
      // Thiết bị chưa bật thông báo: để màn hình chặn của push-notifications.js xử lý
      if (data.code === "PUSH_REQUIRED") return;
      alert(data.message || "Không thể tải dashboard");
      window.location.href = "/student.html";
      return;
    }

    renderOverview(data);
    renderCriterionTabs(data);
    renderStorage(data.evidences || []);
    loadSupportContact();
  } catch (error) {
    console.error("Load dashboard error:", error);
    alert("Không thể kết nối server");
  }
}

function renderOverview(data) {
  const student = data.student;

  document.getElementById("studentName").textContent = student.fullName;
  document.getElementById("studentIdText").textContent = student.studentId;
  document.getElementById("classNameText").textContent =
    student.className || "Chưa cập nhật";

  // Avatar Initials
  const avatarBox = document.getElementById("avatarBox");
  if (avatarBox && student.fullName) {
    const parts = student.fullName.trim().split(/\s+/);
    const initials = parts.length > 1
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : student.fullName.slice(0, 2).toUpperCase();
    avatarBox.textContent = initials;
  }

  if (student.studentId && typeof JsBarcode !== "undefined") {
    JsBarcode("#studentBarcode", student.studentId, {
      format: "CODE128",
      lineColor: "#002855",
      width: 1.8,
      height: 48,
      displayValue: true,
      fontOptions: "bold",
      fontSize: 12,
      margin: 4,
      background: "transparent"
    });

    const barcodeWrap = document.querySelector(".id-card-barcode-wrap") || document.querySelector(".profile-barcode");
    if (barcodeWrap) {
      barcodeWrap.style.cursor = "pointer";
      barcodeWrap.title = "Nhấn để phóng to toàn màn hình";
      barcodeWrap.onclick = () => openBarcodeModal(student.studentId);
    }
  }

  // Progress Bar & KPI Counters
  const completed = Number(data.completedCount || 0);
  const percent = Number(data.progressPercent || 0);
  const missing = Math.max(0, 5 - completed);

  const progressFill = document.getElementById("progressFill");
  if (progressFill) progressFill.style.width = `${percent}%`;

  const progressText = document.getElementById("progressText");
  if (progressText) {
    progressText.textContent = `${completed}/5 tiêu chí đã đạt (${percent}%)`;
  }

  const statCompleted = document.getElementById("statCompletedCount");
  if (statCompleted) statCompleted.textContent = `${completed}/5`;

  const statMissing = document.getElementById("statMissingCount");
  if (statMissing) statMissing.textContent = `${missing}`;

  const statusChip = document.getElementById("progressStatusChip");
  if (statusChip) {
    if (completed >= 5) {
      statusChip.textContent = "Đã hoàn thành 5/5 ⭐";
      statusChip.className = "progress-status-chip done";
    } else if (completed > 0) {
      statusChip.textContent = `Đang thực hiện (${completed}/5)`;
      statusChip.className = "progress-status-chip in_progress";
    } else {
      statusChip.textContent = "Chưa hoàn thành";
      statusChip.className = "progress-status-chip";
    }
  }

  // Update Overview Criteria Preview Pills
  if (data.progress) {
    const list = ["daoDucTot", "hocTapTot", "theLucTot", "tinhNguyenTot", "hoiNhapTot"];
    list.forEach((cat) => {
      const pill = document.getElementById(`pill-${cat}`);
      const item = data.progress[cat];
      if (pill && item) {
        if (item.isCompleted) {
          pill.textContent = "Đã đạt ✅";
          pill.className = "preview-status-pill done";
        } else {
          pill.textContent = "Chưa đạt";
          pill.className = "preview-status-pill missing";
        }
      }
    });
  }

  const higherLevelCard = document.getElementById("higherLevelCard");
  if (higherLevelCard) {
    const isCompletedSchoolLevel = completed >= 5 || percent >= 100;
    if (isCompletedSchoolLevel) {
      higherLevelCard.classList.remove("hidden");
    } else {
      higherLevelCard.classList.add("hidden");
    }
  }

  const aiSuggestions = document.getElementById("aiSuggestions");
  if (!aiSuggestions) return;

  aiSuggestions.innerHTML = "";

  if (!data.aiSuggestions || data.aiSuggestions.length === 0) {
    aiSuggestions.innerHTML = "<li>Hồ sơ của bạn đang được cập nhật. AI sẽ đưa ra gợi ý khi có thêm dữ liệu.</li>";
    return;
  }

  data.aiSuggestions.forEach((item) => {
    const li = document.createElement("li");
    li.innerHTML = parseAISuggestionMarkdown(item.message);
    aiSuggestions.appendChild(li);
  });
}

function parseAISuggestionMarkdown(text) {
  if (!text) return "";
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/\n/g, "<br>");
}

function getSelfDeclaration(data, category) {
  const declarations = data.selfDeclarations || [];

  return declarations.find((item) => {
    return (
      item.awardLevel === currentAwardLevel &&
      item.category === category
    );
  });
}

function renderSelfDeclarationInfo(data, category) {
  const declaration = getSelfDeclaration(data, category);

  if (!declaration || !declaration.data) {
    return "";
  }

  const declaredAt = declaration.declaredAt
    ? formatDate(declaration.declaredAt)
    : "Chưa cập nhật";

  if (category === "daoDucTot") {
    const trainingScore = declaration.data.trainingScore;

    return `
      <div class="self-declare-info">
        <p>
          <strong>Thông tin sinh viên đã khai:</strong>
        </p>

        <ul>
          <li>Điểm rèn luyện: <strong>${trainingScore ?? "Chưa khai"}/100</strong></li>
          <li>
            Không vi phạm pháp luật:
            <strong>${declaration.data.noLawViolation ? "Có" : "Chưa xác nhận"}</strong>
          </li>

          <li>
            Không vi phạm quy chế/nội quy:
            <strong>${declaration.data.noRuleViolation ? "Có" : "Chưa xác nhận"}</strong>
          </li>
          <li>Đoàn viên/Hội viên hoàn thành xuất sắc: <strong>${declaration.data.excellentUnionMember ? "Có" : "Chưa đạt"}</strong></li>
          <li>Ngày khai: <strong>${declaredAt}</strong></li>
        </ul>

        <p class="${declaration.isCompleted ? "status-text-success" : "status-text-warning"}">
          ${declaration.reason || ""}
        </p>
      </div>
    `;
  }

  if (category === "hocTapTot") {
    const gpaScale = declaration.data.gpaScale || "";
    const gpaValue = declaration.data.gpaValue;

    return `
      <div class="self-declare-info">
        <p>
          <strong>Thông tin sinh viên đã khai:</strong>
        </p>

        <ul>
          <li>GPA: <strong>${gpaValue ?? "Chưa khai"}/${gpaScale === "10" ? "10" : "4.0"}</strong></li>
          <li>Không nợ môn/học phần/tín chỉ: <strong>${declaration.data.noFailedSubjects ? "Có" : "Chưa xác nhận"}</strong></li>
          <li>Không gian lận trong thi cử: <strong>${declaration.data.noAcademicViolation ? "Có" : "Chưa xác nhận"}</strong></li>
          <li>Thái độ học tập đúng đắn: <strong>${declaration.data.properLearningAttitude ? "Có" : "Chưa xác nhận"}</strong></li>
          <li>Ngày khai: <strong>${declaredAt}</strong></li>
        </ul>

        <p class="${declaration.isCompleted ? "status-text-success" : "status-text-warning"}">
          ${declaration.reason || ""}
        </p>
      </div>
    `;
  }

  return "";
}

function renderNgoaiNguCourseScoreInfo(progressItem) {
  const declaration = progressItem.ngoaiNguCourseScoreDeclaration || null;
  const result = progressItem.ngoaiNguCourseScoreResult || null;

  if (!declaration || !declaration.data) {
    return "";
  }

  const scoreScale = declaration.data.scoreScale || "4";
  const scoreValue = declaration.data.scoreValue;
  const declaredAt = declaration.declaredAt
    ? formatDate(declaration.declaredAt)
    : "Chưa cập nhật";

  return `
    <div class="self-declare-info">
      <p>
        <strong>Thông tin sinh viên đã khai:</strong>
      </p>

      <ul>
        <li>Hệ điểm: <strong>${scoreScale === "10" ? "Hệ 10" : "Hệ 4.0"}</strong></li>
        <li>Điểm học phần ngoại ngữ: <strong>${scoreValue ?? "Chưa khai"}/${scoreScale === "10" ? "10" : "4.0"}</strong></li>
        <li>Ngày khai: <strong>${declaredAt}</strong></li>
      </ul>

      <p class="${result?.isCompleted ? "status-text-success" : "status-text-warning"}">
        ${result?.reason || ""}
      </p>
    </div>
  `;
}

function renderCriterionTabs(data) {
  categories.forEach((category) => {
    const container = document.getElementById(`${category}Content`);

    if (!container) return;

    if (category === "khac") {
  renderOtherEvidenceTab(container, data.evidences || []);
  return;
}

    const progressItem = data.progress[category];

    if (!progressItem) {
      container.innerHTML = "<p>Chưa có dữ liệu tiêu chí này.</p>";
      return;
    }

    let subProgressHtml = "";

    if (category === "hocTapTot") {
      subProgressHtml = `
        <hr>
        <h3>Tiến độ Học tập tốt</h3>

        <div class="activity-item">
          ${progressItem.mandatoryPassed ? "✅" : "❌"}
          <strong>Tiêu chuẩn bắt buộc:</strong>
          GPA, không nợ môn, không gian lận và thái độ học tập đúng đắn
        </div>

        <div class="activity-item">
          ${progressItem.extraPassed ? "✅" : "❌"}
          <strong>Tiêu chuẩn khác:</strong>
          ${
            progressItem.academicDirectPassed
              ? "Đã ghi nhận ít nhất 01 minh chứng học thuật đạt trực tiếp."
              : `Cần đạt ít nhất 01 minh chứng học thuật hợp lệ. Riêng nhóm hoạt động học thuật cần ghi nhận đủ 3 hoạt động. Hiện đã ghi nhận: ${progressItem.academicActivityCount || 0}/3 hoạt động.`
          }
        </div>
      `;
    }

    if (category === "tinhNguyenTot") {
      subProgressHtml = `
        <hr>
        <h3>Tiến độ Tình nguyện tốt</h3>

        <div class="activity-item">
          ${
            progressItem.hasVolunteerAward || progressItem.volunteerDays >= 5
              ? "✅"
              : "❌"
          }
          <strong>Tiêu chuẩn đạt:</strong>
          Sinh viên cần đạt ít nhất 01 trong 02 hướng: đủ 05 ngày tình nguyện trong năm học hoặc có khen thưởng tình nguyện từ cấp Trường trở lên.
        </div>

        <div class="activity-item">
          ${progressItem.volunteerDays >= 5 ? "✅" : "❌"}
          <strong>Số ngày tình nguyện đã ghi nhận:</strong>
          ${progressItem.volunteerDays || 0}/5 ngày
        </div>

        <div class="activity-item">
          ${progressItem.hasVolunteerAward ? "✅" : "❌"}
          <strong>Khen thưởng tình nguyện:</strong>
          ${
            progressItem.hasVolunteerAward
              ? "Đã ghi nhận khen thưởng từ cấp Trường trở lên."
              : "Chưa ghi nhận khen thưởng từ cấp Trường trở lên."
          }
        </div>
      `;
    }

    if (category === "hoiNhapTot") {
  const sub = progressItem.subProgress || {};
  const ngoaiNguCourseScoreResult =
    progressItem.ngoaiNguCourseScoreResult || null;

  const ngoaiNguCourseScoreDeclaration =
    progressItem.ngoaiNguCourseScoreDeclaration || null;

  const ngoaiNguCourseScoreInfoHtml =
    renderNgoaiNguCourseScoreInfo(progressItem);

  subProgressHtml = `
    <hr>
    <h3>Tiến độ Hội nhập tốt</h3>

    <div class="activity-item">
      ${sub.ngoaiNgu ? "✅" : "❌"}
      <strong>Ngoại ngữ:</strong> Đạt ít nhất 01 tiêu chuẩn
    </div>

    <div class="activity-item">
      ${sub.kyNang ? "✅" : "❌"}
      <strong>Kỹ năng:</strong> Đạt ít nhất 01 tiêu chuẩn
    </div>

    <div class="activity-item">
      ${sub.hoiNhap ? "✅" : "❌"}
      <strong>Hoạt động hội nhập:</strong> Đạt ít nhất 01 tiêu chuẩn
    </div>

    ${ngoaiNguCourseScoreInfoHtml}

    <div class="self-declare-card" id="ngoaiNguForm">
      <h3>Khai điểm học phần ngoại ngữ</h3>

      <div class="declare-note">
        Hệ thống sẽ lưu điểm học phần ngoại ngữ ở cấp Trường.
        Khi xét cấp ĐHQG-HCM hoặc cấp Thành phố, hệ thống sẽ tự lấy dữ liệu này
        và so sánh với điều kiện của từng cấp.
      </div>

      <div class="form-group">
        <label for="ngoaiNguScoreScale">
          Hệ điểm <span class="required">*</span>
        </label>

        <select id="ngoaiNguScoreScale" onchange="updateNgoaiNguScoreHint()">
          <option value="4" ${
            ngoaiNguCourseScoreDeclaration?.data?.scoreScale === "4"
              ? "selected"
              : ""
          }>Hệ 4.0</option>

          <option value="10" ${
            ngoaiNguCourseScoreDeclaration?.data?.scoreScale === "10"
              ? "selected"
              : ""
          }>Hệ 10</option>
        </select>

        <small id="ngoaiNguScoreHint">
          ${
            ngoaiNguCourseScoreDeclaration?.data?.scoreScale === "10"
              ? "Cấp Trường và cấp ĐHQG-HCM cần từ 8.5/10 trở lên. Cấp Thành phố cần từ 8.0/10 trở lên."
              : "Cấp Trường và cấp ĐHQG-HCM cần từ 3.4/4.0 trở lên. Cấp Thành phố cần từ 3.2/4.0 trở lên."
          }
        </small>
      </div>

      <div class="form-group">
        <label for="ngoaiNguScoreValue">
          Điểm học phần ngoại ngữ <span class="required">*</span>
        </label>

        <input
          type="number"
          id="ngoaiNguScoreValue"
          step="0.01"
          min="0"
          placeholder="${
            ngoaiNguCourseScoreDeclaration?.data?.scoreScale === "10"
              ? "Ví dụ: 8.7"
              : "Ví dụ: 3.5"
          }"
          value="${ngoaiNguCourseScoreDeclaration?.data?.scoreValue || ""}"
        />

        <small>
          Điểm này dùng cho phần Ngoại ngữ của tiêu chí Hội nhập tốt.
        </small>
      </div>

      <button onclick="submitNgoaiNguCourseScore()">
        Kiểm tra & Xác nhận
      </button>

      <div
        id="ngoaiNguScoreMessage"
        class="declare-result ${
          ngoaiNguCourseScoreResult ? "" : "hidden"
        } ${
          ngoaiNguCourseScoreResult?.isCompleted
            ? "result-success"
            : ngoaiNguCourseScoreResult
            ? "result-error"
            : ""
        }"
      >
        ${
          ngoaiNguCourseScoreResult
            ? `
              <p class="result-title">
                ${
                  ngoaiNguCourseScoreResult.isCompleted
                    ? "Đạt yêu cầu điểm ngoại ngữ"
                    : "Chưa đạt yêu cầu điểm ngoại ngữ"
                }
              </p>
              <p>${ngoaiNguCourseScoreResult.reason || ""}</p>
            `
            : ""
        }
      </div>
    </div>
  `;
}

    const activities = progressItem.activities || [];
    const evidences = progressItem.evidences || [];
    const criteria = progressItem.criteria || null;
    const shouldShowUpload = uploadCategories.includes(category);
    const selfDeclarationInfoHtml = renderSelfDeclarationInfo(data, category);

    container.innerHTML = `
      <div class="criterion-card">
        <div class="criterion-header">
          <h2>${categoryLabels[category]}</h2>
          <span class="${progressItem.isCompleted ? "status-done" : "status-missing"}">
            ${progressItem.isCompleted ? "Đã đạt" : "Chưa đạt"}
          </span>
        </div>

                <p>
          Nguồn hoàn thành:
          <strong>${formatCompletedBy(progressItem.completedBy)}</strong>
        </p>

        ${selfDeclarationInfoHtml}

        ${subProgressHtml}

        ${
          criteria
            ? `
              <hr>

              <h3>Tiêu chuẩn cần đạt</h3>
              <ul>
                ${(criteria.batBuoc || []).map((item) => `<li>${item}</li>`).join("")}
              </ul>

              <h3>Minh chứng gợi ý</h3>
              <div class="evidence-suggestion-groups">
                ${renderGroupedEvidenceSuggestions(criteria.minhChung || [])}
              </div>
            `
            : ""
        }

        <hr>

        <h3>Hoạt động được ghi nhận</h3>
        <div>
          ${
            activities.length > 0
              ? activities
                  .map(
                    (activity) => `
                      <div class="activity-item">
                        ✅ ${activity.title}
                        ${activity.date ? `<small> - ${formatDate(activity.date)}</small>` : ""}
                      </div>
                    `
                  )
                  .join("")
              : "<p>Chưa có hoạt động nào được ghi nhận từ danh sách admin upload.</p>"
          }
        </div>

        ${
          evidences.length > 0
            ? `
              <hr>

              <h3>Minh chứng đã ghi nhận</h3>
              <div>
                ${evidences
                  .map(
                    (evidence) => `
                      <div class="evidence-item">
                        📄 ${evidence.fileName}
                        <br>
                        <small>Trạng thái: ${formatStatus(evidence.status)}</small>
                        ${
                          evidence.aiResult && evidence.aiResult.reason
                            ? `<br><small>Ghi chú AI: ${evidence.aiResult.reason}</small>`
                            : ""
                        }
                        ${
                          evidence.adminReview && evidence.adminReview.note
                            ? `<br><small style="color:#92400e;background:#fef3c7;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px">Ghi chú admin: ${evidence.adminReview.note}</small>`
                            : ""
                        }
                      </div>
                    `
                  )
                  .join("")}
              </div>
            `
            : ""
        }

        ${
          shouldShowUpload
            ? `
              <hr>

              <h3 style="margin-bottom: 6px;">Upload minh chứng ngoài danh sách</h3>
              <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 14px;">
                Tải lên tài liệu chứng minh cho tiêu chuẩn này để AI thẩm định và Ban Chấp hành đối chiếu.
              </p>

              <div
                class="dropzone-box"
                id="dropzone-${category}"
                onclick="document.getElementById('file-${category}').click()"
                ondragover="handleDragOver(event, '${category}')"
                ondragleave="handleDragLeave(event, '${category}')"
                ondrop="handleDrop(event, '${category}')"
              >
                <div class="dropzone-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                </div>
                <div class="dropzone-text">
                  <h4>Kéo thả file minh chứng vào đây hoặc click để chọn</h4>
                  <p>Hỗ trợ định dạng PDF, JPG, PNG, DOCX (Dung lượng tối đa 2MB)</p>
                </div>
                <div id="dropzone-file-info-${category}" class="dropzone-file-info"></div>
                <input
                  type="file"
                  id="file-${category}"
                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                  style="display: none;"
                  onchange="handleFileSelected('${category}')"
                />
              </div>

              <button class="btn-primary" onclick="uploadEvidence('${category}')">
                🚀 Tải lên & Phân tích bằng AI
              </button>

              <p id="upload-message-${category}" class="upload-message"></p>
            `
            : ""
        }
      </div>
    `;
  });
}

// ─────────────────────────────────────────
// DRAG & DROP AND FILE SELECTION HELPERS
// ─────────────────────────────────────────
function handleDragOver(e, category) {
  e.preventDefault();
  e.stopPropagation();
  const dropzone = document.getElementById(`dropzone-${category}`);
  if (dropzone) dropzone.classList.add("dragover");
}

function handleDragLeave(e, category) {
  e.preventDefault();
  e.stopPropagation();
  const dropzone = document.getElementById(`dropzone-${category}`);
  if (dropzone) dropzone.classList.remove("dragover");
}

function handleDrop(e, category) {
  e.preventDefault();
  e.stopPropagation();
  const dropzone = document.getElementById(`dropzone-${category}`);
  if (dropzone) dropzone.classList.remove("dragover");

  const files = e.dataTransfer.files;
  if (!files || files.length === 0) return;

  const fileInput = document.getElementById(`file-${category}`);
  if (fileInput) {
    fileInput.files = files;
    handleFileSelected(category);
  }
}

function handleFileSelected(category) {
  const fileInput = document.getElementById(`file-${category}`);
  const info = document.getElementById(`dropzone-file-info-${category}`);
  if (!fileInput || !info) return;

  const file = fileInput.files[0];
  if (file) {
    info.innerHTML = `📄 <strong>${escapeHtml(file.name)}</strong> (${formatFileSize(file.size)})`;
    info.classList.add("active");
  } else {
    info.innerHTML = "";
    info.classList.remove("active");
  }
}

function formatFileSize(bytes) {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

// ─────────────────────────────────────────
// FILTERABLE EVIDENCE STORAGE (KHO MINH CHỨNG)
// ─────────────────────────────────────────
let allStorageEvidences = [];

function renderStorage(evidences) {
  allStorageEvidences = evidences || [];
  handleStorageFilter();
}

function handleStorageFilter() {
  const table = document.getElementById("storageTable");
  if (!table) return;

  const searchInput = document.getElementById("storageSearchInput");
  const catFilter = document.getElementById("storageCategoryFilter");
  const statusFilter = document.getElementById("storageStatusFilter");

  const keyword = (searchInput ? searchInput.value : "").trim().toLowerCase();
  const selectedCat = catFilter ? catFilter.value : "all";
  const selectedStatus = statusFilter ? statusFilter.value : "all";

  let filtered = allStorageEvidences.filter((item) => {
    // Search by file name or admin note
    if (keyword) {
      const matchName = String(item.fileName || "").toLowerCase().includes(keyword);
      const matchNote = String(item.adminReview?.note || "").toLowerCase().includes(keyword);
      if (!matchName && !matchNote) return false;
    }

    // Category filter
    if (selectedCat !== "all" && item.category !== selectedCat) {
      return false;
    }

    // Status filter
    if (selectedStatus !== "all") {
      if (selectedStatus === "approved") {
        if (!["ai_valid", "approved_by_admin"].includes(item.status)) return false;
      } else if (selectedStatus === "pending") {
        if (!["pending", "manual_review", "need_more_info"].includes(item.status)) return false;
      } else if (selectedStatus === "rejected") {
        if (!["ai_invalid", "rejected_by_admin"].includes(item.status)) return false;
      }
    }

    return true;
  });

  table.innerHTML = "";

  if (filtered.length === 0) {
    table.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 32px 18px;">
          ${allStorageEvidences.length === 0 ? "Chưa có file minh chứng nào được nộp." : "Không tìm thấy minh chứng phù hợp với bộ lọc."}
        </td>
      </tr>
    `;
    return;
  }

  filtered.forEach((evidence) => {
    const row = document.createElement("tr");

    const fileUrl = evidence.fileUrl
      ? evidence.fileUrl
      : evidence.filePath
      ? `/${evidence.filePath.replace(/\\/g, "/")}`
      : "";

    row.innerHTML = `
      <td>
        <strong style="color: var(--hcmus-navy);">${escapeHtml(evidence.fileName)}</strong>
        ${evidence.fileSize ? `<br><small style="color: var(--text-muted);">${formatFileSize(evidence.fileSize)}</small>` : ""}
      </td>
      <td>
        <span style="font-weight: 600;">${categoryLabels[evidence.category] || evidence.category}</span>
      </td>
      <td>
        ${formatStatus(evidence.status)}
        ${evidence.adminReview && evidence.adminReview.note ? `<br><small style="color:#92400e;background:#fef3c7;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px">Ghi chú: ${escapeHtml(evidence.adminReview.note)}</small>` : ""}
        ${evidence.aiResult && evidence.aiResult.reason ? `<br><small style="color: var(--text-muted);">${escapeHtml(evidence.aiResult.reason)}</small>` : ""}
      </td>
      <td>${formatDate(evidence.createdAt)}</td>
      <td style="text-align: right;">
        ${
          fileUrl && !fileUrl.includes("self-declare")
            ? `
              <a href="${fileUrl}" target="_blank" class="download-btn">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                Xem file
              </a>
            `
            : `
              <span class="no-file-text">Không có file</span>
            `
        }
      </td>
    `;

    table.appendChild(row);
  });
}

// ===============================
// Form tự khai Đạo đức tốt
// ===============================
async function submitDaoDuc() {
 const diemRenLuyen = document.getElementById("diemRenLuyen").value;
const danhGiaDoanVien = document.getElementById("danhGiaDoanVien").value;

const khongViPhamPhapLuat =
  document.getElementById("khongViPhamPhapLuat")?.checked || false;

const khongViPhamNoiQuy =
  document.getElementById("khongViPhamNoiQuy")?.checked || false;

const result = document.getElementById("daoDucResult");

  result.className = "declare-result";
  result.innerHTML = "Đang kiểm tra...";
  result.classList.remove("hidden");

  if (!diemRenLuyen || !danhGiaDoanVien) {
    result.className = "declare-result result-error";
    result.innerHTML = "Vui lòng điền đầy đủ thông tin bắt buộc.";
    return;
  }
  if (!khongViPhamPhapLuat || !khongViPhamNoiQuy) {
  result.className = "declare-result result-error";
  result.innerHTML =
    "Vui lòng xác nhận đầy đủ điều kiện không vi phạm pháp luật và không vi phạm quy chế, nội quy.";
  return;
}
  
  try {
    const res = await fetch("/api/student/declare/dao-duc", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "include",
      body: JSON.stringify({
        awardLevel: currentAwardLevel,
        trainingScore: Number(diemRenLuyen),
        noLawViolation: khongViPhamPhapLuat,
        noRuleViolation: khongViPhamNoiQuy,
        khongViPhamPhapLuat,
        khongViPhamNoiQuy,
        excellentUnionMember: danhGiaDoanVien === "hoan_thanh_xuat_sac"
      })
    });

    const data = await res.json();

    renderDeclareResult(result, data);

    if (data.success && data.isCompleted) {
      setTimeout(() => {
        const form = document.getElementById("daoDucForm");
        if (form) form.style.display = "none";
        loadDashboard();
      }, 1200);
    }
  } catch (error) {
    console.error("Submit dao duc error:", error);
    result.className = "declare-result result-error";
    result.innerHTML = "Không thể kết nối server.";
  }
}

function updateGPAHint() {
  const thang = document.getElementById("thangDiem").value;
  const hint = document.getElementById("gpaHint");
  const input = document.getElementById("gpaInput");

  if (!hint || !input) return;

  if (thang === "4") {
    hint.textContent = "Cấp Trường cần đạt từ 2.8/4.0 trở lên";
    input.max = 4;
    input.placeholder = "Ví dụ: 3.2";
  } else {
    hint.textContent = "Cấp Trường cần đạt từ 7.0/10 trở lên";
    input.max = 10;
    input.placeholder = "Ví dụ: 8.5";
  }
}

function updateNgoaiNguScoreHint() {
  const scoreScale = document.getElementById("ngoaiNguScoreScale")?.value;
  const hint = document.getElementById("ngoaiNguScoreHint");
  const input = document.getElementById("ngoaiNguScoreValue");

  if (!hint || !input) return;

  if (scoreScale === "10") {
    hint.textContent =
      "Cấp Trường và cấp ĐHQG-HCM cần từ 8.5/10 trở lên. Cấp Thành phố cần từ 8.0/10 trở lên.";
    input.max = 10;
    input.placeholder = "Ví dụ: 8.7";
  } else {
    hint.textContent =
      "Cấp Trường và cấp ĐHQG-HCM cần từ 3.4/4.0 trở lên. Cấp Thành phố cần từ 3.2/4.0 trở lên.";
    input.max = 4;
    input.placeholder = "Ví dụ: 3.5";
  }
}

// ===============================
// Form tự khai Học tập tốt
// ===============================
async function submitHocTap() {
  const gpa = document.getElementById("gpaInput").value;
  const thangDiem = document.getElementById("thangDiem").value;
  const khongNoMon = document.getElementById("khongNoMon").checked;

  const noAcademicViolationEl = document.getElementById("noAcademicViolation");
  const properLearningAttitudeEl = document.getElementById("properLearningAttitude");

  const noAcademicViolation = noAcademicViolationEl
    ? noAcademicViolationEl.checked
    : true;

  const properLearningAttitude = properLearningAttitudeEl
    ? properLearningAttitudeEl.checked
    : true;

  const result = document.getElementById("hocTapResult");

  result.className = "declare-result";
  result.innerHTML = "Đang kiểm tra...";
  result.classList.remove("hidden");

  if (!gpa) {
    result.className = "declare-result result-error";
    result.innerHTML = "Vui lòng nhập GPA.";
    return;
  }

  try {
    const res = await fetch("/api/student/declare/hoc-tap", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "include",
      body: JSON.stringify({
        awardLevel: currentAwardLevel,
        gpaScale: thangDiem,
        gpaValue: Number(gpa),
        studentType: "university",
        noFailedSubjects: khongNoMon,
        noAcademicViolation,
        properLearningAttitude
      })
    });

    const data = await res.json();

    renderDeclareResult(result, data);

    if (data.success && data.isCompleted) {
      setTimeout(() => {
        const form = document.getElementById("hocTapForm");
        if (form) form.style.display = "none";
        loadDashboard();
      }, 1200);
    }
  } catch (error) {
    console.error("Submit hoc tap error:", error);
    result.className = "declare-result result-error";
    result.innerHTML = "Không thể kết nối server.";
  }
}

function renderDeclareResult(el, data) {
  if (!data.success) {
    el.className = "declare-result result-error";
    el.innerHTML = data.message || "Không thể xử lý tự khai.";
    return;
  }

  const isCompleted = data.isCompleted === true;

  if (isCompleted) {
    el.className = "declare-result result-success";
    el.innerHTML = `
      <p class="result-title">${data.message || "Đạt yêu cầu"}</p>
      ${
        data.requiredText
          ? `<p>Yêu cầu tối thiểu: <strong>${data.requiredText}</strong></p>`
          : ""
      }
    `;
  } else {
    el.className = "declare-result result-error";
    el.innerHTML = `
      <p class="result-title">Chưa đạt yêu cầu</p>
      <p>${data.reason || data.message || "Bạn chưa đáp ứng đủ điều kiện."}</p>
      ${
        data.requiredText
          ? `<p>Yêu cầu tối thiểu: <strong>${data.requiredText}</strong></p>`
          : ""
      }
    `;
  }
}

async function uploadEvidence(category) {
  const fileInput = document.getElementById(`file-${category}`);
  const message = document.getElementById(`upload-message-${category}`);

  message.textContent = "";

  if (!fileInput || !fileInput.files[0]) {
    message.textContent = "Vui lòng chọn file minh chứng.";
    return;
  }

  const formData = new FormData();
  formData.append("studentId", studentId);
  formData.append("category", category);
  formData.append("awardLevel", currentAwardLevel);
  formData.append("evidence", fileInput.files[0]);

  try {
    const res = await fetch("/api/evidence/upload", {
      method: "POST",
      body: formData,
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) {
      message.textContent = data.message || "Upload thất bại.";
      return;
    }

    fileInput.value = "";
    const dropzoneInfo = document.getElementById(`dropzone-file-info-${category}`);
    if (dropzoneInfo) {
      dropzoneInfo.innerHTML = "";
      dropzoneInfo.classList.remove("active");
    }

    message.textContent = "Upload thành công. AI đang kiểm tra minh chứng...";

    if (data.evidence && data.evidence._id && data.aiProcessed) {
      pollEvidenceStatus(data.evidence._id, category);
    } else {
      loadDashboard();
    }
  } catch (error) {
    console.error("Upload evidence error:", error);
    message.textContent = "Không thể upload minh chứng.";
  }
}

function pollEvidenceStatus(evidenceId, category) {
  const message = document.getElementById(`upload-message-${category}`);

  let attempts = 0;
  const maxAttempts = 30;

  const intervalId = setInterval(async () => {
    attempts++;

    if (attempts >= maxAttempts) {
      clearInterval(intervalId);
      message.textContent =
        "AI xử lý lâu hơn dự kiến. Bạn có thể xem lại trong Kho lưu trữ.";
      loadDashboard();
      return;
    }

    try {
      const res = await fetch(`/api/evidence/${evidenceId}/status`, {
        credentials: "include"
      });

      const data = await res.json();

      if (!data.success) {
        message.textContent = data.message || "Không thể kiểm tra trạng thái AI.";
        clearInterval(intervalId);
        return;
      }

      const evidence = data.evidence;

      if (evidence.status === "pending") {
        message.textContent = `AI đang kiểm tra minh chứng... (${attempts}/${maxAttempts})`;
        return;
      }

      clearInterval(intervalId);

      if (evidence.status === "ai_valid") {
        message.textContent =
          evidence.aiResult?.reason ||
          "AI đã xác nhận minh chứng hợp lệ.";
      } else if (evidence.status === "ai_invalid") {
        message.textContent =
          evidence.aiResult?.reason ||
          "AI đánh giá minh chứng chưa hợp lệ.";
      } else if (evidence.status === "manual_review") {
        message.textContent =
          evidence.aiResult?.reason ||
          "Minh chứng cần admin kiểm tra thủ công.";
      } else {
        message.textContent = `Trạng thái minh chứng: ${formatStatus(evidence.status)}`;
      }

      loadDashboard();
    } catch (error) {
      console.error("Poll evidence status error:", error);
      clearInterval(intervalId);
      message.textContent = "Không thể kiểm tra kết quả AI.";
    }
  }, 2000);
}

function formatCompletedBy(value) {
  if (value === "activity") return "Hoạt động admin upload";
  if (value === "evidence") return "Minh chứng sinh viên upload";
  if (value === "admin") return "Admin xác nhận";
  if (value === "system") return "Hệ thống tự đánh giá";
  if (value === "student_declare") return "Sinh viên tự khai báo";
  if (value === "student_declare_and_evidence") {
    return "Tự khai bắt buộc + minh chứng học thuật";
  }
  if (value === "activity_and_evidence") {
    return "Hoạt động admin upload + minh chứng sinh viên";
  }
  return "Chưa hoàn thành";
}

function formatStatus(status) {
  if (status === "pending") return "Đang chờ xử lý";
  if (status === "ai_valid") return "AI đánh giá hợp lệ";
  if (status === "ai_invalid") return "AI đánh giá không hợp lệ";
  if (status === "manual_review") return "Cần admin kiểm tra";
  if (status === "approved_by_admin") return "Admin đã duyệt";
  if (status === "rejected_by_admin") return "Admin từ chối";
  if (status === "need_more_info") return "Cần bổ sung minh chứng";
  return status || "Chưa cập nhật";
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

function openBarcodeModal(studentId) {
  const modal = document.getElementById("barcodeModal");
  if (!modal) return;

  JsBarcode("#studentBarcodeZoom", studentId, {
    format: "CODE128",
    lineColor: "#0b3d91",
    width: 3.5,
    height: 130,
    displayValue: true,
    fontOptions: "bold",
    fontSize: 20,
    margin: 14,
    background: "transparent"
  });

  modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeBarcodeModal() {
  const modal = document.getElementById("barcodeModal");
  if (modal) modal.classList.add("hidden");
  document.body.style.overflow = "";
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeBarcodeModal();
});

async function logoutStudent() {
  try {
    await fetch("/api/student/logout", {
      method: "POST",
      credentials: "include"
    });
  } catch (error) {
    console.error("Logout student error:", error);
  }

  window.location.href = "/student.html";
}

function formatDate(dateString) {
  if (!dateString) return "Chưa cập nhật";

  const date = new Date(dateString);

  if (isNaN(date.getTime())) {
    return "Không hợp lệ";
  }

  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function goToHigherLevel(level) {
  if (level === "dhqg") {
    window.location.href = "/student-higher-level.html?level=dhqg";
    return;
  }

  if (level === "thanh") {
    window.location.href = "/student-higher-level.html?level=thanh";
    return;
  }

  alert("Cấp xét không hợp lệ.");
}

async function submitNgoaiNguCourseScore() {
  const scoreScaleInput = document.getElementById("ngoaiNguScoreScale");
  const scoreValueInput = document.getElementById("ngoaiNguScoreValue");
  const result = document.getElementById("ngoaiNguScoreMessage");

  if (!scoreScaleInput || !scoreValueInput || !result) return;

  const scoreScale = scoreScaleInput.value;
  const scoreValue = scoreValueInput.value;

  result.className = "declare-result";
  result.innerHTML = "Đang kiểm tra...";
  result.classList.remove("hidden");

  if (!scoreValue) {
    result.className = "declare-result result-error";
    result.innerHTML = "Vui lòng nhập điểm học phần ngoại ngữ.";
    return;
  }

  try {
    const res = await fetch("/api/student-dashboard/declare/ngoai-ngu", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "include",
      body: JSON.stringify({
        scoreScale,
        scoreValue
      })
    });

    const data = await res.json();

    if (!data.success) {
      result.className = "declare-result result-error";
      result.innerHTML = data.message || "Không thể lưu điểm ngoại ngữ.";
      return;
    }

    const isCompleted = data.result?.isCompleted === true;

    result.className = isCompleted
      ? "declare-result result-success"
      : "declare-result result-error";

    result.innerHTML = `
      <p class="result-title">
        ${
          isCompleted
            ? "Đạt yêu cầu điểm ngoại ngữ cấp Trường"
            : "Chưa đạt yêu cầu điểm ngoại ngữ cấp Trường"
        }
      </p>
      <p>${data.result?.reason || data.message || ""}</p>
    `;

    setTimeout(() => {
      loadDashboard();
    }, 1000);
  } catch (error) {
    console.error("Submit ngoai ngu score error:", error);
    result.className = "declare-result result-error";
    result.innerHTML = "Không thể kết nối server.";
  }
}

function renderGroupedEvidenceSuggestions(minhChung = []) {
  const groups = {
    "Nhóm Ngoại ngữ": [],
    "Nhóm Kỹ năng": [],
    "Nhóm Hoạt động hội nhập": []
  };

  const ungroupedItems = [];

  minhChung.forEach((item) => {
    const text = String(item || "").trim();

    if (text.startsWith("Nhóm Ngoại ngữ:")) {
      groups["Nhóm Ngoại ngữ"].push(
        text.replace("Nhóm Ngoại ngữ:", "").trim()
      );
      return;
    }

    if (text.startsWith("Nhóm Kỹ năng:")) {
      groups["Nhóm Kỹ năng"].push(
        text.replace("Nhóm Kỹ năng:", "").trim()
      );
      return;
    }

    if (text.startsWith("Nhóm Hoạt động hội nhập:")) {
      groups["Nhóm Hoạt động hội nhập"].push(
        text.replace("Nhóm Hoạt động hội nhập:", "").trim()
      );
      return;
    }

    ungroupedItems.push(text);
  });

  const groupedHtml = Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([groupName, items]) => {
      return `
        <div class="evidence-group-card">
          <h4>${groupName}</h4>
          <ul>
            ${items.map((item) => `<li>${item}</li>`).join("")}
          </ul>
        </div>
      `;
    })
    .join("");

  const ungroupedHtml =
    ungroupedItems.length > 0
      ? `
        <div class="evidence-group-card evidence-group-card-no-title">
          <ul>
            ${ungroupedItems.map((item) => `<li>${item}</li>`).join("")}
          </ul>
        </div>
      `
      : "";

  return groupedHtml + ungroupedHtml;
}

async function loadSupportContact() {
  const classBox = document.getElementById("classSupportInfo");
  const globalBox = document.getElementById("globalSupportInfo");

  if (!classBox || !globalBox) return;

  try {
    const res = await fetch("/api/student/support-contact", {
      credentials: "include"
    });

    const data = await res.json();

    if (!data.success) {
      classBox.innerHTML = `<p>${data.message || "Không thể tải thông tin hỗ trợ."}</p>`;
      globalBox.innerHTML = "";
      return;
    }

    const classSupport = data.support?.classSupport;
    const global = data.support?.global;

    const supportClassNameText = document.getElementById("supportClassNameText");

if (supportClassNameText) {
  supportClassNameText.textContent =
    data.student?.className || currentStudent?.className || "Chưa cập nhật";
}

    if (classSupport) {
      const uyVienBCHList = Array.isArray(classSupport.uyVienBCHList)
        ? classSupport.uyVienBCHList
        : [];

      const renderPerson = (role, person) => {
        const fullName = person?.fullName || "Chưa cập nhật";
        const rawContact = String(person?.zalo || person?.phone || "").trim();
        const digits = rawContact.replace(/\D/g, "");
        const isUrl = /^https?:\/\//i.test(rawContact);

        let contactHtml = `<span class="support-contact-empty">Chưa cập nhật</span>`;
        if (isUrl) {
          contactHtml = `
            <a class="support-contact-pill support-pill-zalo" href="${rawContact}" target="_blank" rel="noopener">
              💬 Nhắn Zalo
            </a>
          `;
        } else if (digits.length >= 9) {
          contactHtml = `
            <a class="support-contact-pill support-pill-phone" href="tel:${digits}" title="Gọi ${rawContact}">
              📞 ${rawContact}
            </a>
            <a class="support-contact-pill support-pill-zalo" href="https://zalo.me/${digits}" target="_blank" rel="noopener" title="Mở Zalo ${rawContact}">
              Zalo ↗
            </a>
          `;
        } else if (rawContact) {
          contactHtml = `<span class="support-contact-pill">${rawContact}</span>`;
        }

        return `
          <div class="support-person">
            <div class="support-person-info">
              <span class="support-role">${role}</span>
              <p class="support-name">${fullName}</p>
            </div>
            <div class="support-contact-actions">
              ${contactHtml}
            </div>
          </div>
        `;
      };

      classBox.innerHTML = `
        <div class="support-person-list">
          ${renderPerson("Chi Hội trưởng", classSupport.chiHoiTruong)}

          ${
            classSupport.chiHoiPho?.fullName ||
            classSupport.chiHoiPho?.phone ||
            classSupport.chiHoiPho?.zalo
              ? renderPerson("Chi Hội phó", classSupport.chiHoiPho)
              : ""
          }

          ${
            uyVienBCHList.length > 0
              ? uyVienBCHList
                  .map((person, index) => renderPerson(`Ủy viên BCH ${index + 1}`, person))
                  .join("")
              : ""
          }

          ${
            classSupport.ctvBCH?.fullName ||
            classSupport.ctvBCH?.phone ||
            classSupport.ctvBCH?.zalo
              ? renderPerson("CTV BCH", classSupport.ctvBCH)
              : ""
          }

          ${(classSupport.extraCtvBCHList || [])
            .map((person) => renderPerson("CTV BCH", person))
            .join("")}
        </div>
      `;
    } else {
      classBox.innerHTML = `
        <p class="status-text-warning">
          Chưa có thông tin hỗ trợ cho chi Hội ${data.student?.className || ""}.
        </p>
      `;
    }

    const fanpageUrl = global?.fanpageUrl || "#";
    const fanpageName = global?.fanpageName || "Liên Chi hội Khoa Hóa học";
    const supportEmail = global?.supportEmail || "";
    const zaloGroupUrl = global?.zaloGroupUrl || "#";
    const zaloGroupName = global?.zaloGroupName || "Hành trình cùng nhau 5 Tốt";

    globalBox.innerHTML = `
      <div class="support-link-list">
        <a class="support-link-item" href="${fanpageUrl}" target="_blank" rel="noopener">
          <span class="support-link-icon icon-fb" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>
          </span>
          <span class="support-link-text">
            <strong>Fanpage chính thức</strong>
            <span>${fanpageName}</span>
          </span>
          <span class="support-link-arrow" aria-hidden="true">↗</span>
        </a>

        <a class="support-link-item" href="${supportEmail ? `mailto:${supportEmail}` : "#"}">
          <span class="support-link-icon icon-mail" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
          </span>
          <span class="support-link-text">
            <strong>Email tiếp nhận phản hồi</strong>
            <span>${supportEmail || "Chưa cập nhật"}</span>
          </span>
          <span class="support-link-arrow" aria-hidden="true">↗</span>
        </a>

        <a class="support-link-item" href="${zaloGroupUrl}" target="_blank" rel="noopener">
          <span class="support-link-icon icon-zalo" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
          </span>
          <span class="support-link-text">
            <strong>Group Zalo hỗ trợ SV5T</strong>
            <span>${zaloGroupName}</span>
          </span>
          <span class="support-link-arrow" aria-hidden="true">↗</span>
        </a>
      </div>
    `;
  } catch (error) {
    console.error("Load support contact error:", error);
    classBox.innerHTML = `<p>Không thể kết nối server.</p>`;
    globalBox.innerHTML = "";
  }
}

function renderOtherEvidenceTab(container, evidences = []) {
  const otherEvidences = evidences.filter((item) => {
    return item.category === "khac";
  });

  container.innerHTML = `
    <div class="criterion-card">
      <div class="criterion-header">
        <h2>Minh chứng khác về danh hiệu Sinh viên 5 tốt</h2>
        <span class="status-missing">Không tính vào 5 tiêu chí chính</span>
      </div>

      <p>
        Chỉ nộp giấy chứng nhận hoặc bằng khen thể hiện bạn đã đạt danh hiệu
        Sinh viên 5 tốt các cấp ở những năm trước.
      </p>

      <div class="evidence-suggestion-groups">
        <div class="evidence-group-card">
          <h4>AI sẽ kiểm tra các nội dung như:</h4>
          <ul>
            <li>Sinh viên đạt SV5T cấp Khoa/Cấp Trường 2 năm liền.</li>
            <li>Sinh viên đạt SV5T cấp Khoa/Cấp Trường 3 năm liền.</li>
            <li>Bằng khen của Giám đốc ĐHQG cho Sinh viên 5 tốt tiêu biểu.</li>
            <li>Danh hiệu SV5T cấp ĐHQG-HCM, cấp Thành phố hoặc cấp Trung ương ở năm trước.</li>
          </ul>
        </div>
      </div>

      <hr>

      <h3 style="margin-bottom: 6px;">Nộp minh chứng khác</h3>

      <div class="upload-file-note">
        <div>
          <strong>Lưu ý khi đặt tên file:</strong>
          Vui lòng đặt tên file theo thành tích thể hiện trong chứng nhận.
          Ví dụ: <code>SV5T_cap_Truong_2_nam_lien</code>,
          <code>Bang_khen_Giam_doc_DHQG_SV5T_tieu_bieu_2025</code>.
        </div>
      </div>

      <div
        class="dropzone-box"
        id="dropzone-khac"
        onclick="document.getElementById('file-khac').click()"
        ondragover="handleDragOver(event, 'khac')"
        ondragleave="handleDragLeave(event, 'khac')"
        ondrop="handleDrop(event, 'khac')"
      >
        <div class="dropzone-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
        </div>
        <div class="dropzone-text">
          <h4>Kéo thả file minh chứng vào đây hoặc click để chọn</h4>
          <p>Hỗ trợ định dạng PDF, JPG, PNG, DOCX (Dung lượng tối đa 2MB)</p>
        </div>
        <div id="dropzone-file-info-khac" class="dropzone-file-info"></div>
        <input
          type="file"
          id="file-khac"
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
          style="display: none;"
          onchange="handleFileSelected('khac')"
        />
      </div>

      <button class="btn-primary" onclick="uploadEvidence('khac')">
        🚀 Tải lên & Phân tích bằng AI
      </button>

      <p id="upload-message-khac" class="upload-message"></p>

      <hr>

      <h3>Minh chứng đã nộp</h3>

      ${
        otherEvidences.length > 0
          ? otherEvidences.map(renderOtherEvidenceItem).join("")
          : `<p>Chưa có minh chứng khác.</p>`
      }
    </div>
  `;
}

function renderOtherEvidenceItem(evidence) {
  const ai = evidence.aiResult || {};

  return `
    <div class="evidence-item">
      <strong>${escapeHtml(evidence.fileName || "Minh chứng")}</strong>
      <br>

      <small>
        <strong>Trạng thái:</strong> ${formatEvidenceStatus(evidence.status)}
        <br>

        <strong>AI xác định:</strong>
        ${escapeHtml(formatOtherAchievementType(ai.sv5tHistoryType || ai.matchedType))}
        <br>

        <strong>Cấp:</strong>
        ${escapeHtml(formatOtherAchievementLevel(ai.sv5tHistoryLevel))}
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
        evidence.adminReview && evidence.adminReview.note
          ? `<br><small style="color:#92400e;background:#fef3c7;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:4px">Ghi chú admin: ${escapeHtml(evidence.adminReview.note)}</small>`
          : ""
      }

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