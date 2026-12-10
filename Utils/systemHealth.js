/**
 * Utils/systemHealth.js
 * Kiểm tra nhanh (nhẹ, không tốn token/phí) các kết nối mà hệ thống phụ thuộc.
 */
const mongoose = require("mongoose");
const { S3Client, HeadBucketCommand } = require("@aws-sdk/client-s3");
const PushSubscription = require("../Models/PushSubscription");

const TIMEOUT_MS = 6000;

function withTimeout(promise, ms = TIMEOUT_MS) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Quá thời gian chờ ${ms / 1000}s`)), ms)
    )
  ]);
}

// status: ok | error | unconfigured
async function timed(name, label, fn) {
  const startedAt = Date.now();
  try {
    const result = (await withTimeout(fn())) || {};
    return {
      name,
      label,
      status: result.status || "ok",
      latencyMs: Date.now() - startedAt,
      detail: result.detail || ""
    };
  } catch (error) {
    return {
      name,
      label,
      status: "error",
      latencyMs: Date.now() - startedAt,
      detail: error.message || "Lỗi không xác định"
    };
  }
}

function missingEnv(keys) {
  return keys.filter((k) => !process.env[k]);
}

let s3 = null;
function getS3() {
  if (!s3) {
    s3 = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY
      }
    });
  }
  return s3;
}

async function checkSystemHealth() {
  const checks = await Promise.all([
    timed("mongodb", "MongoDB Atlas (database)", async () => {
      if (mongoose.connection.readyState !== 1) {
        throw new Error("Chưa kết nối database");
      }
      await mongoose.connection.db.admin().ping();
      return { detail: "Ping thành công" };
    }),

    timed("r2", "Cloudflare R2 (lưu file minh chứng)", async () => {
      const missing = missingEnv([
        "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"
      ]);
      if (missing.length) {
        return { status: "unconfigured", detail: `Thiếu ${missing.join(", ")}` };
      }
      await getS3().send(new HeadBucketCommand({ Bucket: process.env.R2_BUCKET_NAME }));
      return { detail: `Bucket ${process.env.R2_BUCKET_NAME} truy cập được` };
    }),

    timed("azureAi", "Azure OpenAI (phân tích minh chứng)", async () => {
      const missing = missingEnv(["AZURE_FOUNDRY_ENDPOINT", "AZURE_FOUNDRY_KEY"]);
      if (missing.length) {
        return { status: "unconfigured", detail: `Thiếu ${missing.join(", ")}` };
      }
      const endpoint = process.env.AZURE_FOUNDRY_ENDPOINT.replace(/\/$/, "");
      const res = await fetch(`${endpoint}/openai/models?api-version=2024-10-21`, {
        headers: { "api-key": process.env.AZURE_FOUNDRY_KEY },
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (!res.ok) throw new Error(`Azure trả về HTTP ${res.status}`);
      return { detail: `Model: ${process.env.AZURE_FOUNDRY_MODEL || "—"}` };
    }),

    timed("googleDrive", "Google Drive API (đọc minh chứng Drive)", async () => {
      if (!process.env.GOOGLE_API_KEY) {
        return { status: "unconfigured", detail: "Thiếu GOOGLE_API_KEY" };
      }
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/about?fields=kind&key=${encodeURIComponent(process.env.GOOGLE_API_KEY)}`,
        { signal: AbortSignal.timeout(TIMEOUT_MS) }
      );
      // API key không có quyền "about" (401/403) vẫn chứng tỏ Google truy cập được;
      // chỉ coi là lỗi khi key bị từ chối là không hợp lệ (400) hoặc lỗi server.
      if (res.status === 400) throw new Error("GOOGLE_API_KEY không hợp lệ");
      if (res.status >= 500) throw new Error(`Google trả về HTTP ${res.status}`);
      return { detail: "Kết nối tới Google API thành công" };
    }),

    timed("webPush", "Web Push (thông báo đẩy)", async () => {
      const missing = missingEnv(["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]);
      if (missing.length) {
        return { status: "unconfigured", detail: `Thiếu ${missing.join(", ")}` };
      }
      const count = await PushSubscription.countDocuments();
      return { detail: `${count} thiết bị đã đăng ký` };
    }),

    timed("integration", "API tích hợp & OAuth (site ngoài)", async () => {
      const missing = missingEnv(["INTEGRATION_SECRET", "OAUTH_ALLOWED_REDIRECTS"]);
      if (missing.length) {
        return { status: "unconfigured", detail: `Thiếu ${missing.join(", ")}` };
      }
      return { detail: "Đã cấu hình" };
    })
  ]);

  const mem = process.memoryUsage();
  return {
    checkedAt: new Date().toISOString(),
    checks,
    server: {
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: Math.round(mem.rss / 1024 / 1024),
      nodeVersion: process.version,
      env: process.env.NODE_ENV || ""
    }
  };
}

module.exports = { checkSystemHealth };
