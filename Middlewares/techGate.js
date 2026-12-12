/**
 * Middlewares/techGate.js
 * Lớp mật khẩu thứ 2 cho tab Kỹ thuật (chỉ super admin).
 * Nhập đúng mật khẩu lớp 2 → server cấp cookie "techUnlock" (ký HMAC, gắn với tài khoản, hết hạn sau 30 phút).
 * Các API của tab Kỹ thuật yêu cầu cookie này, nên không thể bỏ qua bằng cách gọi API trực tiếp.
 * Đổi mật khẩu bằng biến môi trường TECH_TAB_PASSWORD.
 */
const crypto = require("crypto");

const COOKIE_NAME = "techUnlock";
const TTL_MS = 30 * 60 * 1000;
const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;

const failures = new Map(); // username -> { count, resetAt }

function techPassword() {
  return process.env.TECH_TAB_PASSWORD || "19062006";
}

function sign(username, exp) {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`tech:${username}:${exp}`)
    .digest("hex");
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function isUnlocked(req) {
  const raw = String(req.cookies?.[COOKIE_NAME] || "");
  const [expStr, sig] = raw.split(".");
  const exp = Number(expStr);
  if (!exp || !sig || exp < Date.now() || !req.admin) return false;
  return safeEqual(sig, sign(req.admin.username, exp));
}

function requireTechUnlock(req, res, next) {
  if (isUnlocked(req)) return next();
  return res.status(403).json({
    success: false,
    code: "TECH_LOCKED",
    message: "Tab Kỹ thuật đang khoá. Vui lòng nhập mật khẩu lớp 2."
  });
}

function unlockHandler(req, res) {
  const username = req.admin.username;
  const now = Date.now();
  const rec = failures.get(username);

  if (rec && rec.resetAt > now && rec.count >= MAX_FAILS) {
    return res.status(429).json({
      success: false,
      message: "Nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút."
    });
  }

  const password = String((req.body || {}).password || "").trim();
  if (!password || !safeEqual(password, techPassword())) {
    if (!rec || rec.resetAt <= now) failures.set(username, { count: 1, resetAt: now + WINDOW_MS });
    else rec.count += 1;
    return res.status(403).json({ success: false, message: "Mật khẩu không đúng." });
  }

  failures.delete(username);
  const exp = now + TTL_MS;
  res.cookie(COOKIE_NAME, `${exp}.${sign(username, exp)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: TTL_MS
  });
  res.json({ success: true });
}

function statusHandler(req, res) {
  res.json({ success: true, unlocked: isUnlocked(req) });
}

module.exports = { requireTechUnlock, unlockHandler, statusHandler };
