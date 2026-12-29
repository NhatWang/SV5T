const express = require("express");
const bcrypt = require("bcryptjs");
const Admin = require("../Models/Admin");
const jwt = require("jsonwebtoken");

const {
  hashResetCode,
  isResetCodeExpired
} = require("../Utils/resetPasswordUtils");

const router = express.Router();

// POST /api/admin/login
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập tài khoản và mật khẩu"
      });
    }

    const admin = await Admin.findOne({
      username: username.trim()
    });

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy tài khoản admin"
      });
    }

    const isMatch = await bcrypt.compare(password, admin.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Sai mật khẩu"
      });
    }

    const token = createAdminToken(admin);
      setAdminCookie(res, token);

    res.json({
      success: true,
      message: "Đăng nhập admin thành công",
      admin: {
        username: admin.username,
        role: admin.role,
        className: admin.className || "",
        mustChangePassword: Boolean(admin.mustChangePassword)
      }
    });
  } catch (error) {
    console.error("Admin login error:", error);

    res.status(500).json({
      success: false,
      message: "Lỗi server khi đăng nhập admin"
    });
  }
});

function createAdminToken(admin) {
  return jwt.sign(
    {
      type: "admin",
      username: admin.username,
      role: admin.role,
      className: admin.className || "",
      mustChangePassword: Boolean(admin.mustChangePassword)
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "1d"
    }
  );
}

function setAdminCookie(res, token) {
  res.cookie("adminToken", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 24 * 60 * 60 * 1000
  });
}

router.get("/me", (req, res) => {
  try {
    const token = req.cookies.adminToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Chưa đăng nhập admin"
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.type !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Token không hợp lệ"
      });
    }

    res.json({
      success: true,
      admin: {
        username: decoded.username,
        role: decoded.role,
        className: decoded.className || "",
        mustChangePassword: Boolean(decoded.mustChangePassword)
      }
    });
  } catch (error) {
    res.status(401).json({
      success: false,
      message: "Phiên đăng nhập admin không hợp lệ hoặc đã hết hạn"
    });
  }
});

// POST /api/admin/change-password — đổi mật khẩu lần đầu (không cần mã). Các lần sau, admin chi Hội phải dùng mã reset do super admin cấp (/reset-password)
router.post("/change-password", async (req, res) => {
  try {
    const token = req.cookies.adminToken;
    if (!token) {
      return res.status(401).json({ success: false, message: "Chưa đăng nhập admin" });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn" });
    }
    if (decoded.type !== "admin") {
      return res.status(403).json({ success: false, message: "Token không hợp lệ" });
    }

    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ success: false, message: "Vui lòng nhập đầy đủ thông tin" });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ success: false, message: "Mật khẩu nhập lại không khớp" });
    }
    if (String(newPassword).length < 8) {
      return res.status(400).json({ success: false, message: "Mật khẩu mới phải có ít nhất 8 ký tự" });
    }
    if (newPassword === currentPassword) {
      return res.status(400).json({ success: false, message: "Mật khẩu mới phải khác mật khẩu hiện tại" });
    }

    const admin = await Admin.findOne({ username: decoded.username });
    if (!admin) {
      return res.status(404).json({ success: false, message: "Không tìm thấy tài khoản admin" });
    }
    // Đọc cờ từ DB (không tin token cũ)
    if (admin.role === "admin" && !admin.mustChangePassword) {
      return res.status(403).json({
        success: false,
        message: "Để đổi mật khẩu, vui lòng liên hệ super admin để lấy mã reset."
      });
    }
    if (!(await bcrypt.compare(currentPassword, admin.password))) {
      return res.status(401).json({ success: false, message: "Mật khẩu hiện tại không đúng" });
    }

    admin.password = await bcrypt.hash(newPassword, 10);
    admin.mustChangePassword = false;
    await admin.save();

    // Cấp lại token mới (không còn cờ bắt buộc đổi mật khẩu)
    setAdminCookie(res, createAdminToken(admin));

    res.json({ success: true, message: "Đổi mật khẩu thành công" });
  } catch (error) {
    console.error("Admin change password error:", error);
    res.status(500).json({ success: false, message: "Lỗi server khi đổi mật khẩu" });
  }
});

router.post("/logout", (req, res) => {
  res.clearCookie("adminToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax"
  });

  res.json({
    success: true,
    message: "Đăng xuất admin thành công"
  });
});

// POST /api/admin/reset-password
router.post("/reset-password", async (req, res) => {
  try {
    const { username, resetCode, newPassword, confirmPassword } = req.body;

    if (!username || !resetCode || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập đầy đủ tài khoản, mã reset và mật khẩu mới"
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Mật khẩu nhập lại không khớp"
      });
    }

    if (String(newPassword).length < 8) {
      return res.status(400).json({
        success: false,
        message: "Mật khẩu mới phải có ít nhất 8 ký tự"
      });
    }

    const admin = await Admin.findOne({ username: String(username).trim() });

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy tài khoản admin"
      });
    }

    if (
      !admin.resetPasswordCodeHash ||
      !admin.resetPasswordExpiresAt ||
      admin.resetPasswordUsed
    ) {
      return res.status(400).json({
        success: false,
        message: "Mã reset không tồn tại hoặc đã được sử dụng. Vui lòng liên hệ super admin để lấy mã mới."
      });
    }

    if (isResetCodeExpired(admin.resetPasswordExpiresAt)) {
      return res.status(400).json({
        success: false,
        message: "Mã reset đã hết hạn. Vui lòng liên hệ super admin để lấy mã mới."
      });
    }

    const inputCodeHash = hashResetCode(String(resetCode).trim());

    if (inputCodeHash !== admin.resetPasswordCodeHash) {
      return res.status(400).json({
        success: false,
        message: "Mã reset không chính xác"
      });
    }

    admin.password = await bcrypt.hash(newPassword, 10);
    admin.resetPasswordCodeHash = "";
    admin.resetPasswordExpiresAt = null;
    admin.resetPasswordUsed = true;
    admin.mustChangePassword = false;

    await admin.save();

    return res.json({
      success: true,
      message: "Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại."
    });
  } catch (error) {
    console.error("Admin reset password error:", error);

    return res.status(500).json({
      success: false,
      message: "Lỗi server khi đặt lại mật khẩu admin"
    });
  }
});

module.exports = router;