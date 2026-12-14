/**
 * Chuyển toàn bộ họ và tên đã lưu sang IN HOA (Student, StudentIdRequest, Activity.participants).
 * Cách dùng: node scripts/uppercaseNames.js [--dry-run]
 */
require("dotenv").config();
const mongoose = require("mongoose");
const { upperName } = require("../Utils/nameCase");
const Student = require("../Models/Student");
const StudentIdRequest = require("../Models/StudentIdRequest");
const Activity = require("../Models/Activity");

const DRY = process.argv.includes("--dry-run");

async function fixSimple(Model, label) {
  const docs = await Model.collection.find({}, { projection: { fullName: 1 } }).toArray();
  const ops = [];
  for (const d of docs) {
    if (typeof d.fullName !== "string") continue;
    const up = upperName(d.fullName);
    if (up !== d.fullName) ops.push({ updateOne: { filter: { _id: d._id }, update: { $set: { fullName: up } } } });
  }
  console.log(`${label}: ${ops.length}/${docs.length} cần đổi${DRY ? " (dry run)" : ""}`);
  if (!DRY && ops.length) await Model.collection.bulkWrite(ops);
}

async function fixActivities() {
  const docs = await Activity.collection.find({}, { projection: { participants: 1 } }).toArray();
  const ops = [];
  let people = 0;
  for (const d of docs) {
    let changed = false;
    const participants = (d.participants || []).map((p) => {
      if (typeof p.fullName !== "string") return p;
      const up = upperName(p.fullName);
      if (up !== p.fullName) { changed = true; people += 1; return { ...p, fullName: up }; }
      return p;
    });
    if (changed) ops.push({ updateOne: { filter: { _id: d._id }, update: { $set: { participants } } } });
  }
  console.log(`Activity: ${ops.length}/${docs.length} hoạt động, ${people} người cần đổi${DRY ? " (dry run)" : ""}`);
  if (!DRY && ops.length) await Activity.collection.bulkWrite(ops);
}

(async () => {
  await mongoose.connect(process.env.MONGO_URL);
  await fixSimple(Student, "Student");
  await fixSimple(StudentIdRequest, "StudentIdRequest");
  await fixActivities();
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
