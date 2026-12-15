const { buildHocTapPrompt } = require("./hocTapPrompt");
const { buildTheLucPrompt } = require("./theLucPrompt");
const { buildTinhNguyenPrompt } = require("./tinhNguyenPrompt");
const { buildHoiNhapPrompt } = require("./hoiNhapPrompt");
const { buildKhacPrompt } = require("./khacPrompt");

const { PROMPT_VERSION } = require("../aiDecisionEngine");

function buildStudentContextBlock(studentContext = {}) {
  return `
THÔNG TIN SINH VIÊN ĐANG UPLOAD:
- Họ tên: ${studentContext.fullName || "Không rõ"}
- MSSV: ${studentContext.studentId || "Không rõ"}
- chi Hội: ${studentContext.className || "Không rõ"}
- Khoa: ${studentContext.faculty || "Khoa Hóa học"}
- Trường: ${studentContext.university || "Trường Đại học Khoa học tự nhiên, ĐHQG-HCM"}

YÊU CẦU KIỂM TRA DANH TÍNH:
- Nếu minh chứng có tên hoặc MSSV, hãy so sánh với sinh viên đang upload.
- Nếu tên/MSSV khớp, verification.matchesCurrentStudent = "true".
- Nếu tên/MSSV không khớp, verification.matchesCurrentStudent = "false".
- Nếu minh chứng không có đủ tên/MSSV để kết luận, verification.matchesCurrentStudent = "unknown".
- Không được tự suy đoán danh tính nếu tài liệu không thể hiện rõ.
`;
}

function buildUniversalEvidenceSchema({
  category,
  awardLevel,
  studentContext = {}
}) {
  return `
${buildStudentContextBlock(studentContext)}

PHIÊN BẢN PROMPT:
${PROMPT_VERSION}

TIÊU CHÍ ĐANG XÉT:
- category: ${category}
- awardLevel: ${awardLevel}

NHIỆM VỤ:
Bạn đang kiểm tra một minh chứng Sinh viên 5 tốt.
Hãy đọc nội dung minh chứng, xác định loại minh chứng, kiểm tra mức độ phù hợp với tiêu chí đang xét, kiểm tra danh tính sinh viên, và đề xuất hướng xử lý an toàn.

BẮT BUỘC:
- Chỉ trả về JSON hợp lệ.
- Không thêm giải thích ngoài JSON.
- Không dùng markdown.
- Không bịa thông tin không có trong tài liệu.
- Nếu không đủ dữ liệu, dùng isValid = null và decision = "manual_review".

JSON schema bắt buộc:
{
  "promptVersion": "${PROMPT_VERSION}",
  "isValid": true | false | null,
  "confidence": 0-100,
  "decision": "auto_valid" | "manual_review" | "reject_suggested" | "partial_valid",

  "evidenceType": "",
  "matchedType": "",
  "matchedCategory": "${category}",
  "matchedSubCriteria": [],

  "subCriteria": "",
  "academicEvidenceType": "",
  "academicActivityCount": 0,

  "volunteerDays": 0,
  "volunteerActivityName": "",
  "hasVolunteerAward": false,

  "foreignLanguageEvidenceType": "",
  "kyNangEvidenceType": "",
  "hoiNhapEvidenceType": "",
  "awardRank": "",
  "organizerLevel": "",

  "sv5tHistoryType": "",
  "sv5tHistoryLevel": "",
  "sv5tHistoryYears": [],
  "consecutiveYears": 0,
  "issuer": "",
  "awardTitle": "",

  "extractedInfo": {
    "studentName": "",
    "studentId": "",
    "className": "",
    "faculty": "",
    "university": "",
    "activityName": "",
    "organizer": "",
    "issueDate": "",
    "expiryDate": "",
    "semester": "",
    "academicYear": "",
    "score": "",
    "volunteerDays": 0,
    "achievement": ""
  },

  "verification": {
    "hasStudentIdentity": true | false,
    "hasOrganizer": true | false,
    "hasDate": true | false,
    "hasAchievement": true | false,
    "matchesCurrentStudent": "true" | "false" | "unknown"
  },

  "matchedEvidence": [],
  "missingInfo": [],
  "warningFlags": [],
  "reason": ""
}

THỜI GIAN HỢP LỆ CỦA MINH CHỨNG (áp dụng cho mọi loại: chứng nhận, chứng chỉ, giấy khen, ...):
- Ghi ngày cấp vào extractedInfo.issueDate. Nếu tài liệu có ghi hạn/ngày hết hiệu lực thì ghi vào extractedInfo.expiryDate (nếu không có thì để chuỗi rỗng).
- Năm học xét là 2026–2027, từ 31/08/2026 đến 15/09/2027.
- Minh chứng HỢP LỆ về thời gian nếu thỏa MỘT trong các điều kiện: (1) ngày cấp nằm trong khoảng 31/08/2026 – 15/09/2027; hoặc (2) minh chứng vẫn còn hạn (expiryDate từ 31/08/2026 trở đi) và đã được cấp không muộn hơn 15/09/2027; hoặc (3) là chứng chỉ ngoại ngữ (IELTS, TOEIC, TOEFL, ...) không ghi hạn: coi hạn là 2 năm kể từ ngày cấp, nên còn hạn nếu ngày cấp từ 31/08/2024 trở đi và không muộn hơn 15/09/2027.
- Nếu xác định được ngày cấp hoặc hạn mà KHÔNG thỏa điều kiện nào ở trên, thêm "date_out_of_period" vào warningFlags và ghi rõ vào reason.
- Nếu không xác định được ngày cấp lẫn hạn, hasDate = false, KHÔNG thêm "date_out_of_period".

QUY TẮC RA QUYẾT ĐỊNH:
- Nếu minh chứng rõ ràng hợp lệ, đúng sinh viên, đủ thông tin, confidence cao: decision = "auto_valid".
- Nếu minh chứng có vẻ hợp lệ nhưng thiếu tên, MSSV, ngày, đơn vị cấp, hoặc thông tin quan trọng: decision = "manual_review".
- Nếu minh chứng không liên quan tiêu chí đang xét: isValid = false, decision = "reject_suggested".
- Nếu tên/MSSV không khớp sinh viên đang upload: isValid = null, decision = "manual_review", warningFlags thêm "student_identity_mismatch".
- Nếu không xác định được danh tính sinh viên: verification.matchesCurrentStudent = "unknown", warningFlags thêm "student_identity_unknown".
- Nếu ngày cấp/hạn không thỏa thời gian hợp lệ nêu trên: isValid = null, decision = "manual_review", warningFlags thêm "date_out_of_period".
- confidence phải là số từ 0 đến 100.
`;
}

function buildEvidencePrompt({
  category,
  awardLevel = "truong",
  studentContext = {}
}) {
  let basePrompt = null;

  switch (category) {
    case "hocTapTot":
      basePrompt = buildHocTapPrompt(awardLevel);
      break;

    case "theLucTot":
      basePrompt = buildTheLucPrompt(awardLevel);
      break;

    case "tinhNguyenTot":
      basePrompt = buildTinhNguyenPrompt(awardLevel);
      break;

    case "hoiNhapTot":
      basePrompt = buildHoiNhapPrompt(awardLevel);
      break;

    case "khac":
      basePrompt = buildKhacPrompt();
      break;

    default:
      return null;
  }

  return `
${basePrompt}

${buildUniversalEvidenceSchema({
  category,
  awardLevel,
  studentContext
})}
`;
}

module.exports = {
  buildEvidencePrompt,
  buildUniversalEvidenceSchema
};