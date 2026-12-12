/**
 * Tạo mới / cấp lại mật khẩu cho tài khoản admin chi Hội, bắt buộc đổi mật khẩu ở lần đăng nhập đầu.
 * - Chi Hội đã có tài khoản: đặt lại mật khẩu ngẫu nhiên mới.
 * - Chi Hội chưa có tài khoản: tạo mới (admin_<tên lớp thường>).
 * In CSV (className,username,password,status) ra stdout; log tiến trình ra stderr.
 *
 * Chạy: node scripts/provisionClassAdmins.js > out.csv
 */
require("dotenv").config();
const crypto = require("crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Admin = require("../Models/Admin");
const Student = require("../Models/Student");
const { CLASS_GROUPS } = require("../Utils/classScope");

const MIN_STUDENTS = 5; // bỏ qua các "lớp" lẻ (gõ nhầm tên lớp, tài khoản test)
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

function randomPassword(len = 10) {
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}

function toGroup(className) {
  for (const [group, members] of Object.entries(CLASS_GROUPS)) {
    if (members.includes(className)) return group;
  }
  return className;
}

async function main() {
  await mongoose.connect(process.env.MONGO_URL);

  const counts = await Student.aggregate([{ $group: { _id: "$className", n: { $sum: 1 } } }]);
  const classes = new Set();
  for (const c of counts) if (c._id && c.n >= MIN_STUDENTS) classes.add(toGroup(c._id));
  const existing = await Admin.find({ role: "admin" }).lean();
  for (const a of existing) if (a.className) classes.add(a.className);

  console.log("className,username,password,status");
  for (const className of [...classes].sort()) {
    const password = randomPassword();
    const hash = await bcrypt.hash(password, 10);
    const found = existing.find((a) => a.className === className);

    if (found) {
      await Admin.updateOne(
        { _id: found._id },
        { $set: { password: hash, mustChangePassword: true, resetPasswordCodeHash: "", resetPasswordExpiresAt: null, resetPasswordUsed: false } }
      );
      console.log(`${className},${found.username},${password},reset`);
    } else {
      const username = `admin_${className.toLowerCase()}`;
      await Admin.create({ username, password: hash, role: "admin", className, mustChangePassword: true });
      console.log(`${className},${username},${password},created`);
    }
  }
  console.error(`Done: ${classes.size} classes`);
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await mongoose.disconnect();
  process.exit(1);
});
