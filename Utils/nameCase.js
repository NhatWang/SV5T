// Họ và tên luôn lưu IN HOA (có dấu). Dùng làm setter cho trường fullName.
function upperName(value) {
  return String(value ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toUpperCase();
}

module.exports = { upperName };
