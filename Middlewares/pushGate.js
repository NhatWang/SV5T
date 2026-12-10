/**
 * Middlewares/pushGate.js
 * Chặn truy cập dữ liệu nếu thiết bị chưa bật Web Push.
 *
 * Cơ chế: khi thiết bị đăng ký push thành công, server cấp cookie "pushDevice"
 * (ký HMAC, gắn với tài khoản + endpoint). Mỗi request kiểm tra cookie hợp lệ
 * VÀ subscription tương ứng vẫn còn trong DB (bị thu hồi/hết hạn thì bị chặn lại).
 *
 * - Áp dụng cho sinh viên và admin chi Hội. Super admin được miễn (lối thoát khẩn cấp).
 * - Có công tắc bật/tắt trong tab Kỹ thuật (SystemSettings key "pushRequired", mặc định BẬT).
 */
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const SystemSettings = require("../Models/SystemSettings");
const PushSubscription = require("../Models/PushSubscription");

const COOKIE_NAME = "pushDevice";
const COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const SETTING_KEY = "pushRequired";
const CACHE_TTL = 10_000;

let _cached = true;
let _cacheExpiry = 0;

function hashEndpoint(endpoint) {
  return crypto.createHash("sha256").update(String(endpoint)).digest("hex");
}

function sign(targetType, targetId, endpointHash) {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`${targetType}:${targetId}:${endpointHash}`)
    .digest("hex");
}

function setPushDeviceCookie(res, targetType, targetId, endpoint) {
  const endpointHash = hashEndpoint(endpoint);
  res.cookie(COOKIE_NAME, `${endpointHash}.${sign(targetType, targetId, endpointHash)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: COOKIE_MAX_AGE_MS
  });
  return endpointHash;
}

async function isPushRequired() {
  const now = Date.now();
  if (now < _cacheExpiry) return _cached;
  try {
    const doc = await SystemSettings.findOne({ key: SETTING_KEY }).lean();
    _cached = doc ? doc.value !== false : true;
    _cacheExpiry = now + CACHE_TTL;
  } catch {
    // giữ giá trị cũ khi lỗi DB
  }
  return _cached;
}

function invalidatePushRequiredCache() {
  _cacheExpiry = 0;
}

// Một thiết bị có thể đồng thời giữ cả studentToken lẫn adminToken (đổi tài khoản không xoá token cũ),
// nên trả về tất cả danh tính hợp lệ thay vì chỉ cái đầu tiên.
function identify(req) {
  const list = [];
  const adminOnly = String(req.baseUrl || "").startsWith("/api/admin");
  try {
    if (!adminOnly && req.cookies?.studentToken) {
      const d = jwt.verify(req.cookies.studentToken, process.env.JWT_SECRET);
      if (d.type === "student") list.push({ targetType: "student", targetId: d.studentId });
    }
  } catch {
    // token hỏng/hết hạn: bỏ qua
  }
  try {
    if (req.cookies?.adminToken) {
      const d = jwt.verify(req.cookies.adminToken, process.env.JWT_SECRET);
      if (d.type === "admin") {
        // Super admin được miễn hoàn toàn, dù thiết bị còn giữ token sinh viên cũ
        if (d.role === "super_admin") return null;
        list.push({ targetType: "admin", targetId: d.username });
      }
    }
  } catch {
    // token hỏng/hết hạn: bỏ qua
  }
  return list;
}

// Trả về true nếu thiết bị đã bật push hợp lệ
async function deviceHasPush(req, who) {
  const raw = String(req.cookies?.[COOKIE_NAME] || "");
  const [endpointHash, sig] = raw.split(".");
  if (!endpointHash || !sig) return false;

  const expected = sign(who.targetType, who.targetId, endpointHash);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  return Boolean(
    await PushSubscription.exists({
      endpointHash,
      targetType: who.targetType,
      targetId: who.targetId
    })
  );
}

async function requirePushDevice(req, res, next) {
  try {
    const whoList = identify(req);
    if (!whoList || !whoList.length) return next(); // chưa đăng nhập / super admin → route tự xử lý

    if (!(await isPushRequired())) return next();
    // Cookie thiết bị được ký riêng cho từng tài khoản → khớp với bất kỳ danh tính nào là hợp lệ
    for (const who of whoList) {
      if (await deviceHasPush(req, who)) return next();
    }

    return res.status(403).json({
      success: false,
      code: "PUSH_REQUIRED",
      message: "Vui lòng bật thông báo trên thiết bị này để tiếp tục sử dụng hệ thống."
    });
  } catch (error) {
    console.error("Push gate error:", error);
    return next(); // lỗi hạ tầng không được khoá cả hệ thống
  }
}

module.exports = {
  requirePushDevice,
  setPushDeviceCookie,
  hashEndpoint,
  isPushRequired,
  invalidatePushRequiredCache,
  PUSH_REQUIRED_SETTING_KEY: SETTING_KEY
};
