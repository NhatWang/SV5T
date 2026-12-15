const PROMPT_VERSION = "sv5t_evidence_ai_v2.0";

// Khoảng thời gian hợp lệ của minh chứng (năm học 2026–2027: 31/08/2026 – 15/09/2027)
const EVIDENCE_PERIOD_START = new Date("2026-08-31T00:00:00+07:00");
const EVIDENCE_PERIOD_END   = new Date("2027-09-15T23:59:59+07:00");
const EVIDENCE_PERIOD_LABEL = "năm học 2026–2027 (31/08/2026 – 15/09/2027)";

// Chứng chỉ ngoại ngữ (vd. IELTS) có hạn 2 năm tính từ ngày cấp: chỉ cần còn hạn tại thời điểm
// bắt đầu năm học xét và đã được cấp trước khi kết thúc năm học xét.
const LANGUAGE_CERT_VALID_YEARS = 2;

function addYears(date, years) {
  const d = new Date(date.getTime());
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d;
}

/**
 * Parse ngày từ chuỗi linh hoạt (dd/mm/yyyy, yyyy-mm-dd, tháng chữ, v.v.)
 * Trả về Date hoặc null nếu không parse được.
 */
function parseIssueDateFlexible(str) {
  if (!str || typeof str !== "string") return null;
  const s = str.trim();

  // dd/mm/yyyy hoặc d/m/yyyy
  const dmy = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (dmy) return new Date(`${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`);

  // yyyy-mm-dd hoặc yyyy/mm/dd
  const ymd = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (ymd) return new Date(`${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`);

  // "tháng 9 năm 2025" hoặc "tháng 09/2025"
  const viMonth = s.match(/tháng\s*(\d{1,2})[\s\/,]*năm\s*(\d{4})/i);
  if (viMonth) return new Date(`${viMonth[2]}-${viMonth[1].padStart(2, "0")}-01`);

  // mm/yyyy hoặc mm-yyyy (chỉ tháng/năm)
  const my = s.match(/^(\d{1,2})[\/\-](\d{4})$/);
  if (my) return new Date(`${my[2]}-${my[1].padStart(2, "0")}-01`);

  // yyyy (chỉ năm)
  const yearOnly = s.match(/^(\d{4})$/);
  if (yearOnly) return new Date(`${yearOnly[1]}-01-01`);

  // Thử Date.parse làm fallback (handles "September 15, 2025" etc.)
  const fallback = new Date(s);
  return isNaN(fallback.getTime()) ? null : fallback;
}

const AI_CONFIDENCE_RULES = {
  hocTapTot: {
    autoValid: 88,
    manualReview: 55
  },

  theLucTot: {
    autoValid: 85,
    manualReview: 50
  },

  tinhNguyenTot: {
    autoValid: 90,
    manualReview: 60
  },

  hoiNhapTot: {
    autoValid: 88,
    manualReview: 55
  },

  khac: {
    autoValid: 85,
    manualReview: 55
  },

  default: {
    autoValid: 85,
    manualReview: 50
  }
};

function toPercentConfidence(value) {
  const num = Number(value || 0);

  if (Number.isNaN(num)) return 0;

  // Nếu AI trả 0.85 thì đổi thành 85
  if (num > 0 && num <= 1) {
    return Math.round(num * 100);
  }

  // Nếu AI trả 85 thì giữ nguyên
  return Math.max(0, Math.min(100, Math.round(num)));
}

function buildStudentContext(student) {
  return {
    studentId: student?.studentId || "",
    fullName: student?.fullName || "",
    className: student?.className || "",
    faculty: "Khoa Hóa học",
    university: "Trường Đại học Khoa học tự nhiên, ĐHQG-HCM"
  };
}

function normalizeMatchValue(value) {
  if (value === true || value === "true") return "true";
  if (value === false || value === "false") return "false";
  return "unknown";
}

function normalizeAiV2Result(aiResult, category, awardLevel, studentContext) {
  const confidence = toPercentConfidence(aiResult?.confidence);

  const extractedInfo = {
    studentName: aiResult?.extractedInfo?.studentName || "",
    studentId: aiResult?.extractedInfo?.studentId || "",
    className: aiResult?.extractedInfo?.className || "",
    faculty: aiResult?.extractedInfo?.faculty || "",
    university: aiResult?.extractedInfo?.university || "",
    activityName: aiResult?.extractedInfo?.activityName || "",
    organizer: aiResult?.extractedInfo?.organizer || "",
    issueDate: aiResult?.extractedInfo?.issueDate || "",
    expiryDate: aiResult?.extractedInfo?.expiryDate || "",
    semester: aiResult?.extractedInfo?.semester || "",
    academicYear: aiResult?.extractedInfo?.academicYear || "",
    score: aiResult?.extractedInfo?.score || "",
    volunteerDays: Number(aiResult?.extractedInfo?.volunteerDays || aiResult?.volunteerDays || 0),
    achievement: aiResult?.extractedInfo?.achievement || ""
  };

  const verification = {
    hasStudentIdentity: aiResult?.verification?.hasStudentIdentity === true,
    hasOrganizer: aiResult?.verification?.hasOrganizer === true,
    hasDate: aiResult?.verification?.hasDate === true,
    hasAchievement: aiResult?.verification?.hasAchievement === true,
    matchesCurrentStudent: normalizeMatchValue(
      aiResult?.verification?.matchesCurrentStudent
    )
  };

  const warningFlags = Array.isArray(aiResult?.warningFlags)
    ? aiResult.warningFlags
    : [];

  const missingInfo = Array.isArray(aiResult?.missingInfo)
    ? aiResult.missingInfo
    : [];

  const matchedSubCriteria = Array.isArray(aiResult?.matchedSubCriteria)
    ? aiResult.matchedSubCriteria
    : aiResult?.subCriteria
    ? [aiResult.subCriteria]
    : [];

  return {
    ...aiResult,

    promptVersion: aiResult?.promptVersion || PROMPT_VERSION,

    confidence,

    evidenceType: aiResult?.evidenceType || aiResult?.matchedType || "",
    matchedCategory: aiResult?.matchedCategory || category || "",
    matchedSubCriteria,

    extractedInfo,
    verification,

    decision: aiResult?.decision || "",
    warningFlags,
    missingInfo,

    reason:
      aiResult?.reason ||
      "AI đã xử lý nhưng không trả lý do cụ thể. Cần admin kiểm tra thủ công.",

    _studentContext: studentContext || null,
    _awardLevel: awardLevel || "truong"
  };
}

function applyAiSafetyRules(aiResult, category) {
  const result = {
    ...aiResult,
    confidence: toPercentConfidence(aiResult?.confidence),
    missingInfo: Array.isArray(aiResult?.missingInfo) ? [...aiResult.missingInfo] : [],
    warningFlags: Array.isArray(aiResult?.warningFlags) ? [...aiResult.warningFlags] : []
  };

  const rules = AI_CONFIDENCE_RULES[category] || AI_CONFIDENCE_RULES.default;
  const match = result?.verification?.matchesCurrentStudent || "unknown";

  // Rule quan trọng nhất:
  // Nếu AI xác định minh chứng thuộc về sinh viên khác thì không auto valid.
  if (match === "false") {
    result.isValid = null;
    result.decision = "manual_review";

    result.warningFlags.push("student_identity_mismatch");

    result.missingInfo.push(
      "AI phát hiện tên/MSSV trên minh chứng không khớp với sinh viên đang upload. Cần admin kiểm tra thủ công."
    );

    result.reason =
      `${result.reason || ""} Minh chứng có dấu hiệu không thuộc về sinh viên hiện tại nên không được tự động công nhận.`;

    return result;
  }

  // Nếu không thấy tên/MSSV, không reject nhưng cũng không nên quá tự tin.
  if (match === "unknown") {
    result.warningFlags.push("student_identity_unknown");

    if (!result.missingInfo.includes("Minh chứng chưa thể hiện rõ tên hoặc MSSV của sinh viên.")) {
      result.missingInfo.push("Minh chứng chưa thể hiện rõ tên hoặc MSSV của sinh viên.");
    }

    if (result.confidence >= rules.autoValid) {
      result.confidence = Math.min(result.confidence, rules.autoValid - 1);
    }

    if (result.isValid === true) {
      result.decision = "manual_review";
    }
  }

  // Kiểm tra thời gian hợp lệ (mọi loại minh chứng): hợp lệ nếu ngày cấp nằm trong năm học xét,
  // HOẶC còn hạn (hạn ghi trên minh chứng; chứng chỉ ngoại ngữ không ghi hạn thì tính 2 năm từ ngày cấp).
  const issueDateStr = result?.extractedInfo?.issueDate;
  const expiryDateStr = result?.extractedInfo?.expiryDate;
  const parseOrNull = (v) => {
    const d = v ? parseIssueDateFlexible(v) : null;
    return d && !isNaN(d.getTime()) ? d : null;
  };
  const issueDate = parseOrNull(issueDateStr);
  const explicitExpiry = parseOrNull(expiryDateStr);

  if (issueDate || explicitExpiry) {
    const isLanguageCert = result.foreignLanguageEvidenceType === "language_certificate";
    const expiry =
      explicitExpiry ||
      (isLanguageCert && issueDate ? addYears(issueDate, LANGUAGE_CERT_VALID_YEARS) : null);

    const issuedInPeriod =
      issueDate && issueDate >= EVIDENCE_PERIOD_START && issueDate <= EVIDENCE_PERIOD_END;
    const issuedNotAfterPeriod = !issueDate || issueDate <= EVIDENCE_PERIOD_END;
    const stillValid = expiry && expiry >= EVIDENCE_PERIOD_START && issuedNotAfterPeriod;

    if (!issuedInPeriod && !stillValid) {
      let detail;
      if (issueDate && issueDate > EVIDENCE_PERIOD_END) {
        detail = `Ngày cấp minh chứng (${issueDateStr}) sau thời gian của ${EVIDENCE_PERIOD_LABEL}.`;
      } else if (expiry) {
        detail = `Minh chứng cấp ngày ${issueDateStr || "không rõ"} đã hết hạn${explicitExpiry ? ` (hạn ${expiryDateStr})` : ` (hiệu lực ${LANGUAGE_CERT_VALID_YEARS} năm kể từ ngày cấp)`} trước khi bắt đầu ${EVIDENCE_PERIOD_LABEL}.`;
      } else {
        detail = `Ngày cấp minh chứng (${issueDateStr}) nằm ngoài khoảng thời gian hợp lệ của ${EVIDENCE_PERIOD_LABEL} và minh chứng không có thông tin còn hạn.`;
      }

      if (!result.warningFlags.includes("date_out_of_period")) {
        result.warningFlags.push("date_out_of_period");
      }
      result.missingInfo.push(detail);
      result.isValid = null;
      result.decision = "manual_review";
      result.reason = `${result.reason ? result.reason + " " : ""}${detail} Không được tự động công nhận.`;
      return result;
    }
  }

  if (result.isValid === true && result.confidence >= rules.autoValid) {
    result.decision = result.decision || "auto_valid";
    return result;
  }

  if (result.isValid === false && result.confidence >= 80) {
    result.decision = result.decision || "reject_suggested";
    return result;
  }

  result.decision = result.decision || "manual_review";
  return result;
}

module.exports = {
  PROMPT_VERSION,
  AI_CONFIDENCE_RULES,
  EVIDENCE_PERIOD_START,
  EVIDENCE_PERIOD_END,
  toPercentConfidence,
  buildStudentContext,
  normalizeAiV2Result,
  applyAiSafetyRules,
  parseIssueDateFlexible
};