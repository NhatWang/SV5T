/**
 * Utils/classScope.js
 * Một số tài khoản BCH quản lý nhiều lớp. Tên lớp của tài khoản (admin.className)
 * có thể là "nhóm" gồm nhiều lớp thật trong dữ liệu sinh viên.
 * VD: tài khoản 25HOH2 quản lý cả 25HOH2A và 25HOH2B.
 */
const CLASS_GROUPS = {
  "25HOH2": ["25HOH2A", "25HOH2B"]
};

// Các lớp thật mà một tên lớp (hoặc nhóm) bao phủ. Luôn gồm cả chính tên đó.
function scopeOf(className) {
  const name = String(className || "").trim();
  if (!name) return [];
  return Array.from(new Set([name, ...(CLASS_GROUPS[name] || [])]));
}

// Tài khoản admin (role "admin") có được quản lý lớp này không
function adminOwns(admin, className) {
  if (!admin) return false;
  return scopeOf(admin.className).includes(String(className || "").trim());
}

module.exports = { CLASS_GROUPS, scopeOf, adminOwns };
