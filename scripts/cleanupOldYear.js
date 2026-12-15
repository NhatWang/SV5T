/**
 * Dọn dẹp dữ liệu năm học cũ: xoá minh chứng nộp trước ngày cắt + file (R2/local),
 * và đặt lại tiến độ SV5T của sinh viên về 0. Luôn sao lưu ra JSON trước khi xoá.
 *
 * node scripts/cleanupOldYear.js [--cutoff=2026-08-31] [--apply]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Evidence = require("../Models/Evidence");
const Student = require("../Models/Student");
const { deleteEvidenceFile } = require("../services/storageService");

const APPLY = process.argv.includes("--apply");
const cutoffArg = (process.argv.find((a) => a.startsWith("--cutoff=")) || "--cutoff=2026-08-31").split("=")[1];
const CUTOFF = new Date(`${cutoffArg}T00:00:00+07:00`);

const RESET_KEYS = [
  "sv5tProgress", "totalCompletedCriteria", "progressPercent", "sv5tStatus",
  "dhqgProgress", "thanhProgress", "centralProgress", "centralSummary", "higherLevelStatus"
];

(async () => {
  await mongoose.connect(process.env.MONGO_URL);

  const oldEvidence = await Evidence.find({ createdAt: { $lt: CUTOFF } });
  const students = await Student.find({
    $or: [
      { totalCompletedCriteria: { $gt: 0 } },
      { progressPercent: { $gt: 0 } },
      { sv5tStatus: { $in: ["completed", "submitted", "approved", "rejected"] } },
      { "sv5tProgress.tinhNguyenTot.volunteerDays": { $gt: 0 } },
      { "sv5tProgress.hoiNhapTot.subProgress.kyNang": true },
      { "sv5tProgress.hoiNhapTot.subProgress.ngoaiNgu": true },
      { "sv5tProgress.hoiNhapTot.subProgress.hoiNhap": true },
      { "sv5tProgress.hocTapTot.academicActivityCount": { $gt: 0 } }
    ]
  });

  console.log(`Cutoff: ${CUTOFF.toISOString()}`);
  console.log(`Minh chứng cũ: ${oldEvidence.length} | Sinh viên cần reset tiến độ: ${students.length}`);
  oldEvidence.forEach((e) => console.log(`  - evidence ${e._id} ${e.studentId} ${e.category} ${e.status} ${e.storageStatus}`));
  students.forEach((s) => console.log(`  - student ${s.studentId} ${s.fullName} status=${s.sv5tStatus} done=${s.totalCompletedCriteria}`));

  if (!APPLY) { console.log("\n(Dry run — thêm --apply để thực hiện.)"); await mongoose.disconnect(); return; }

  // 1. Sao lưu
  const dir = path.join(__dirname, "..", "backups");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, `cleanup-old-year-${Date.now()}.json`);
  fs.writeFileSync(
    file,
    JSON.stringify({
      cutoff: CUTOFF,
      evidences: oldEvidence.map((e) => e.toObject()),
      studentProgress: students.map((s) => ({ studentId: s.studentId, ...Object.fromEntries(RESET_KEYS.map((k) => [k, s.get(k)])) }))
    }, null, 2),
    { mode: 0o600 }
  );
  console.log(`Đã sao lưu: ${file}`);

  // 2. Xoá file + bản ghi minh chứng
  for (const e of oldEvidence) {
    try { await deleteEvidenceFile(e); } catch (err) { console.error(`  ! xoá file ${e._id} lỗi: ${err.message}`); }
  }
  const del = await Evidence.deleteMany({ _id: { $in: oldEvidence.map((e) => e._id) } });
  console.log(`Đã xoá ${del.deletedCount} bản ghi minh chứng`);

  // 3. Reset tiến độ về mặc định
  // Giữ trạng thái kích hoạt: đã kích hoạt → "in_progress", chưa → "not_started"
  const defaults = new Student({}).toObject();
  const $set = Object.fromEntries(RESET_KEYS.map((k) => [k, defaults[k]]));
  let modified = 0;
  for (const st of students) {
    const r = await Student.updateOne(
      { _id: st._id },
      { $set: { ...$set, sv5tStatus: st.isActivated ? "in_progress" : "not_started" } }
    );
    modified += r.modifiedCount;
  }
  console.log(`Đã reset tiến độ ${modified} sinh viên`);

  await mongoose.disconnect();
})().catch((e) => { console.error("Lỗi:", e); process.exit(1); });
