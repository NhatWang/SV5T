const mongoose = require("mongoose");

const adminSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },

    password: {
      type: String,
      required: true
    },

    role: {
      type: String,
      enum: ["admin", "super_admin"],
      default: "admin"
    },

    // Admin thường chỉ quản lý 1 chi Hội
    // Super admin có thể để trống className
    className: {
      type: String,
      default: "",
      trim: true
    },

    // true = phải đổi mật khẩu ngay sau lần đăng nhập đầu bằng mật khẩu được cấp
    mustChangePassword: {
      type: Boolean,
      default: false
    },

    resetPasswordCodeHash: {
      type: String,
      default: ""
    },

    resetPasswordExpiresAt: {
      type: Date,
      default: null
    },

    resetPasswordUsed: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Admin", adminSchema);