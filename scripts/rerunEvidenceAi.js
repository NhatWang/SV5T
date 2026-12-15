/**
 * Chạy lại phân tích AI cho một minh chứng (dùng khi sửa AI, vd. PDF scan).
 * Chỉ cập nhật aiResult + ghi AIReviewLog; KHÔNG đổi trạng thái duyệt, để admin quyết định.
 *
 * node scripts/rerunEvidenceAi.js <evidenceId>           # chỉ in kết quả (dry run)
 * node scripts/rerunEvidenceAi.js <evidenceId> --apply   # lưu vào DB
 */
require("dotenv").config();
const path = require("path");
const mongoose = require("mongoose");
const Evidence = require("../Models/Evidence");
const Student = require("../Models/Student");
const { buildStudentContext, normalizeAiV2Result, applyAiSafetyRules } = require("../Utils/aiDecisionEngine");
const { normalizeAiResult, createAIReviewLog, analyzeEvidenceWithAI } = require("../services/aiService");

const [, , evidenceId] = process.argv;
const APPLY = process.argv.includes("--apply");

(async () => {
  if (!evidenceId) throw new Error("Thiếu evidenceId");
  await mongoose.connect(process.env.MONGO_URL);

  const evidence = await Evidence.findById(evidenceId);
  if (!evidence) throw new Error("Không tìm thấy minh chứng");
  if (!evidence.filePath) throw new Error("Minh chứng không còn file cục bộ để phân tích (đã chuyển sang lưu trữ khác)");

  const student = await Student.findOne({ studentId: evidence.studentId }).select("studentId fullName className");
  const studentContext = buildStudentContext(student);
  const category = evidence.category;
  const awardLevel = evidence.awardLevel || "truong";
  const filePath = path.resolve(evidence.filePath);

  const raw = await analyzeEvidenceWithAI(filePath, evidence.fileType, category, awardLevel, studentContext);
  const rawResponse = raw?.rawResponse || "";

  let aiResult = normalizeAiResult(raw);
  aiResult = normalizeAiV2Result(aiResult, category, awardLevel, studentContext);
  aiResult = applyAiSafetyRules(aiResult, category);
  delete aiResult.rawResponse;
  delete aiResult._studentContext;
  delete aiResult._awardLevel;

  const { extractedText, ...summary } = aiResult;
  console.log(JSON.stringify({ student: student?.fullName, category, awardLevel, currentStatus: evidence.status, ...summary, extractedTextPreview: String(extractedText || "").slice(0, 300) }, null, 2));

  if (!APPLY) {
    console.log("\n(Dry run — chưa lưu. Thêm --apply để lưu.)");
  } else {
    evidence.aiResult = aiResult;
    await evidence.save();
    await createAIReviewLog({
      studentId: evidence.studentId,
      evidenceId: evidence._id,
      category,
      awardLevel,
      inputType: evidence.fileType,
      extractedTextLength: String(aiResult.extractedText || "").length,
      statusBefore: evidence.status,
      statusAfter: evidence.status,
      rawResponse,
      parsedResult: aiResult
    });
    console.log("\nĐã lưu kết quả AI mới (trạng thái duyệt giữ nguyên).");
  }
  await mongoose.disconnect();
})().catch((e) => { console.error("Lỗi:", e.message); process.exit(1); });
