const mongoose = require("mongoose");
const { upperName } = require("../Utils/nameCase");

function buildPersonSchema(uppercaseName) {
  return new mongoose.Schema(
    {
      fullName: {
        type: String,
        default: "",
        trim: true,
        ...(uppercaseName ? { set: upperName } : {})
      },

      phone: {
        type: String,
        default: "",
        trim: true
      },

      zalo: {
        type: String,
        default: "",
        trim: true
      }
    },
    { _id: false }
  );
}

// Họ tên mọi thành viên BCH (chi Hội trưởng, phó, ủy viên, CTV) luôn IN HOA
const personSchema = buildPersonSchema(true);
const leaderSchema = personSchema;

const classSupportSchema = new mongoose.Schema(
  {
    className: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },

    chiHoiTruong: {
      type: leaderSchema,
      default: () => ({})
    },

    // 0 hoặc 1 Chi Hội phó
    chiHoiPho: {
      type: leaderSchema,
      default: () => ({})
    },

    // 2 hoặc 3 Ủy viên BCH
    uyVienBCHList: {
      type: [personSchema],
      default: []
    },

    // 0 hoặc 1 CTV BCH
    ctvBCH: {
      type: personSchema,
      default: () => ({})
    },

    // CTV BCH thứ 2 trở đi (nếu chi Hội có nhiều hơn 1 CTV)
    extraCtvBCHList: {
      type: [personSchema],
      default: []
    },

    updatedBy: {
      type: String,
      default: "",
      trim: true
    }
  },
  {
    timestamps: true
  }
);

module.exports =
  mongoose.models.ClassSupport ||
  mongoose.model("ClassSupport", classSupportSchema);