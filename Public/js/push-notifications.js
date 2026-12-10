function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);

  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);

  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

// ── Web Push bắt buộc: chặn truy cập nếu thiết bị chưa bật thông báo ─────────

const __nativeFetch = window.fetch.bind(window);
let __pushTargetType = location.pathname.includes("admin") ? "admin" : "student";

function isPushSupported() {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function isIosNotInstalled() {
  const ua = navigator.userAgent || "";
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const standalone =
    window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  return isIos && !standalone;
}

// Đăng ký push và gửi lên server (server cấp cookie xác nhận thiết bị). Trả về true nếu thành công.
async function ensurePushSubscribed(targetType) {
  const keyRes = await __nativeFetch("/api/push/public-key", { credentials: "include" });
  const keyData = await keyRes.json();
  if (!keyData.success || !keyData.publicKey) throw new Error("Thiếu VAPID public key");

  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyData.publicKey)
    });
  }

  const endpoint =
    targetType === "admin" ? "/api/push/admin/subscribe" : "/api/push/student/subscribe";

  const res = await __nativeFetch(endpoint, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription })
  });
  const data = await res.json();
  return Boolean(data.success);
}

function hidePushGate() {
  const el = document.getElementById("pushGateOverlay");
  if (el) el.remove();
  document.documentElement.style.overflow = "";
}

function showPushGate() {
  let state = "prompt";
  let title = "Bật thông báo để tiếp tục";
  let message =
    "Để nhận thông báo quan trọng (kết quả duyệt minh chứng, nhắc hạn, thông báo từ Liên chi Hội), bạn cần bật thông báo trên thiết bị này trước khi sử dụng hệ thống.";
  let hint = "";
  let showButton = true;

  if (!isPushSupported()) {
    state = "unsupported";
    showButton = false;
    if (isIosNotInstalled()) {
      message =
        "Trên iPhone/iPad, thông báo chỉ hoạt động khi thêm trang web vào Màn hình chính.";
      hint =
        "Cách làm: mở trang này bằng Safari → bấm nút Chia sẻ (hình ô vuông có mũi tên) → chọn “Thêm vào Màn hình chính” → mở ứng dụng vừa thêm và đăng nhập lại.";
    } else {
      message = "Trình duyệt này không hỗ trợ thông báo đẩy.";
      hint =
        "Vui lòng dùng Chrome, Edge, Firefox hoặc Safari (iOS 16.4+, đã thêm vào Màn hình chính) phiên bản mới.";
    }
  } else if (Notification.permission === "denied") {
    state = "denied";
    showButton = false;
    message = "Bạn đã chặn thông báo cho trang này.";
    hint =
      "Hãy bấm biểu tượng ổ khóa cạnh thanh địa chỉ → Thông báo → Cho phép, sau đó tải lại trang.";
  }

  let overlay = document.getElementById("pushGateOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "pushGateOverlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483647;background:rgba(10,25,60,0.92);display:flex;align-items:center;justify-content:center;padding:20px;font-family:inherit;";
    document.body.appendChild(overlay);
  }
  document.documentElement.style.overflow = "hidden";

  overlay.innerHTML = `
    <div style="background:#fff;color:#1f2937;max-width:440px;width:100%;border-radius:16px;padding:28px 24px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.4);">
      <div style="font-size:44px;line-height:1;">🔔</div>
      <h2 style="margin:12px 0 8px;font-size:1.25rem;">${title}</h2>
      <p style="margin:0 0 12px;font-size:0.95rem;line-height:1.5;">${message}</p>
      ${hint ? `<p style="margin:0 0 14px;font-size:0.88rem;line-height:1.5;color:#4b5563;background:#f3f4f6;border-radius:10px;padding:10px 12px;text-align:left;">${hint}</p>` : ""}
      ${showButton ? `<button id="pushGateEnableBtn" style="width:100%;padding:12px 16px;border:0;border-radius:10px;background:#1e3a8a;color:#fff;font-weight:700;font-size:1rem;cursor:pointer;">Bật thông báo</button>` : `<button id="pushGateReloadBtn" style="width:100%;padding:12px 16px;border:0;border-radius:10px;background:#1e3a8a;color:#fff;font-weight:700;font-size:1rem;cursor:pointer;">Tôi đã làm xong, tải lại trang</button>`}
      <p id="pushGateError" style="margin:10px 0 0;font-size:0.85rem;color:#dc2626;display:none;"></p>
    </div>`;

  const enableBtn = document.getElementById("pushGateEnableBtn");
  const reloadBtn = document.getElementById("pushGateReloadBtn");
  const errEl = document.getElementById("pushGateError");
  const showErr = (t) => { errEl.textContent = t; errEl.style.display = "block"; };

  if (reloadBtn) reloadBtn.onclick = () => location.reload();
  if (enableBtn) {
    enableBtn.onclick = async () => {
      enableBtn.disabled = true;
      enableBtn.textContent = "Đang bật...";
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          showPushGate(); // hiện lại hướng dẫn (trạng thái denied hoặc vẫn chưa cho phép)
          return;
        }
        if (await ensurePushSubscribed(__pushTargetType)) {
          hidePushGate();
          location.reload();
        } else {
          throw new Error("Server từ chối đăng ký");
        }
      } catch (e) {
        console.error("Enable push error:", e);
        enableBtn.disabled = false;
        enableBtn.textContent = "Bật thông báo";
        showErr("Không bật được thông báo. Vui lòng thử lại.");
      }
    };
  }
}

// Đăng ký push dùng chung cho cả trang: nhiều request có thể cùng bị 403 lúc mới tải,
// chỉ đăng ký 1 lần rồi tất cả cùng thử lại.
let __pushEnsurePromise = null;
function ensurePushOnce() {
  if (!__pushEnsurePromise) {
    __pushEnsurePromise = ensurePushSubscribed(__pushTargetType)
      .catch((e) => {
        console.error("Auto re-subscribe error:", e);
        return false;
      })
      .then((ok) => {
        if (!ok) __pushEnsurePromise = null; // cho phép thử lại lần sau
        return ok;
      });
  }
  return __pushEnsurePromise;
}

async function isPushRequiredResponse(res) {
  if (res.status !== 403) return false;
  try {
    const body = await res.clone().json();
    return Boolean(body && body.code === "PUSH_REQUIRED");
  } catch {
    return false;
  }
}

// Mọi API bị server trả PUSH_REQUIRED → chặn bằng màn hình yêu cầu bật thông báo
window.fetch = async function (...args) {
  const res = await __nativeFetch(...args);
  if (!(await isPushRequiredResponse(res))) return res;

  // Đã cho phép thông báo nhưng chưa có cookie thiết bị (vd. vừa đổi tài khoản, hoặc request
  // chạy trước khi đăng ký xong) → đăng ký rồi thử lại request, chỉ chặn nếu vẫn thất bại.
  if (isPushSupported() && Notification.permission === "granted") {
    if (await ensurePushOnce()) {
      try {
        const retry = await __nativeFetch(...args);
        if (!(await isPushRequiredResponse(retry))) {
          hidePushGate();
          return retry;
        }
      } catch (e) {
        console.error("Retry after push subscribe error:", e);
      }
    }
  }

  showPushGate();
  // Treo request: không trả về cho code gọi, để trang không alert/chuyển về đăng nhập.
  return new Promise(() => {});
};

async function initPushNotifications(targetType, options) {
  // Super admin được server miễn yêu cầu push → không hiện màn hình chặn, chỉ đăng ký nếu đã cho phép
  const exempt = Boolean(options && options.exempt);
  __pushTargetType = targetType === "admin" ? "admin" : "student";

  try {
    const reqRes = await __nativeFetch("/api/push/required", { credentials: "include" });
    const reqData = await reqRes.json();
    const required = reqData.success ? reqData.required : true;

    if (!isPushSupported()) {
      if (required && !exempt) showPushGate();
      return;
    }

    if (Notification.permission === "granted") {
      await ensurePushSubscribed(__pushTargetType); // âm thầm, bảo đảm cookie thiết bị
      return;
    }

    if (required && !exempt) showPushGate();
  } catch (error) {
    console.error("Init push notification error:", error);
  }
}
