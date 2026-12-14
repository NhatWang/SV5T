/**
 * Chuyển toàn bộ họ và tên đã lưu sang IN HOA (Student, StudentIdRequest, Activity.participants, ClassSupport: chi Hội trưởng/phó/ủy viên/CTV).
 * Cách dùng: node scripts/uppercaseNames.js [--dry-run]
 */
require("dotenv").config();
const mongoose = require("mongoose");
const { upperName } = require("../Utils/nameCase");
const Student = require("../Models/Student");
const StudentIdRequest = require("../Models/StudentIdRequest");
const Activity = require("../Models/Activity");
const ClassSupport = require("../Models/ClassSupport");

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

async function fixClassSupport() {
  const docs = await ClassSupport.collection.find({}).toArray();
  const ops = [];
  let people = 0;
  const up = (person) => {
    if (!person || typeof person.fullName !== "string") return person;
    const u = upperName(person.fullName);
    if (u !== person.fullName) { people += 1; return { ...person, fullName: u }; }
    return person;
  };
  for (const d of docs) {
    const $set = {};
    for (const key of ["chiHoiTruong", "chiHoiPho", "ctvBCH"]) {
      if (d[key] && up(d[key]) !== d[key]) $set[key] = up(d[key]);
    }
    for (const key of ["uyVienBCHList", "extraCtvBCHList"]) {
      if (Array.isArray(d[key])) {
        const before = people;
        const list = d[key].map(up);
        if (people !== before) $set[key] = list;
      }
    }
    if (Object.keys($set).length) ops.push({ updateOne: { filter: { _id: d._id }, update: { $set } } });
  }
  console.log(`ClassSupport (BCH): ${people} tên cần đổi ở ${ops.length}/${docs.length} chi Hội${DRY ? " (dry run)" : ""}`);
  if (!DRY && ops.length) await ClassSupport.collection.bulkWrite(ops);
}

(async () => {
  await mongoose.connect(process.env.MONGO_URL);
  await fixSimple(Student, "Student");
  await fixSimple(StudentIdRequest, "StudentIdRequest");
  await fixActivities();
  await fixClassSupport();
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
