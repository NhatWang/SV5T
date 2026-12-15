const mongoose = require("mongoose");
const { upperName } = require("../Utils/nameCase");

const studentIdRequestSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      set: upperName
    },

    className: {
      type: String,
      required: true,
      trim: true
    },

    attemptedStudentId: {
      type: String,
      default: "",
      trim: true
    },

    trackingCode: {
      type: String,
      required: true,
      unique: true
    },

    deadlineAt: {
      type: Date,
      required: true
    },

    status: {
      type: String,
      enum: ["pending", "resolved", "dismissed"],
      default: "pending"
    },

    resolvedStudentId: {
      type: String,
      default: ""
    },

    // Lý do admin huỷ yêu cầu (hiển thị cho sinh viên khi tra cứu bằng mã theo dõi)
    dismissReason: {
      type: String,
      default: "",
      trim: true
    },

    resolvedBy: {
      type: String,
      default: ""
    },

    resolvedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

module.exports =
  mongoose.models.StudentIdRequest ||
  mongoose.model("StudentIdRequest", studentIdRequestSchema);
