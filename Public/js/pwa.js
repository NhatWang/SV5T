(() => {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  const isStandalone =
    window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);

  if (isStandalone) return;

  const DISMISS_KEY = "sv5tPwaBannerDismissedAt";
  const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
  if (dismissedAt && Date.now() - dismissedAt < 7 * 24 * 60 * 60 * 1000) {
    return;
  }

  const ua = navigator.userAgent || "";
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isMobileViewport = () => window.matchMedia("(max-width: 920px)").matches;

  let deferredPrompt = null;

  function ensureBanner(mode) {
    if (!isMobileViewport()) return;
    if (document.getElementById("pwaInstallBanner")) return;

    const banner = document.createElement("div");
    banner.id = "pwaInstallBanner";
    banner.className = "pwa-install-banner";
    banner.innerHTML = `
      <img src="/images/icon-192.png" alt="SV5T HCMUS" class="pwa-install-icon" />
      <div class="pwa-install-text">
        <strong>Cài đặt ứng dụng SV5T HCMUS</strong>
        <span>${mode === "ios" ? "Thêm vào Màn hình chính để nhận thông báo" : "Mở nhanh như app & nhận thông báo tức thì"}</span>
      </div>
      <button type="button" class="pwa-install-btn" id="pwaInstallActionBtn">${mode === "ios" ? "Hướng dẫn" : "Cài đặt"}</button>
      <button type="button" class="pwa-install-close" id="pwaInstallCloseBtn" aria-label="Đóng">✕</button>
    `;

    document.body.appendChild(banner);

    document.getElementById("pwaInstallCloseBtn")?.addEventListener("click", () => {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
      banner.remove();
    });

    document.getElementById("pwaInstallActionBtn")?.addEventListener("click", async () => {
      if (mode === "ios") {
        showIosGuideModal();
        return;
      }

      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice.catch(() => null);
        deferredPrompt = null;
        if (choice && choice.outcome === "accepted") {
          banner.remove();
        }
      }
    });
  }

  function showIosGuideModal() {
    if (document.getElementById("pwaIosModal")) return;

    const modal = document.createElement("div");
    modal.id = "pwaIosModal";
    modal.className = "pwa-ios-modal";
    modal.innerHTML = `
      <div class="pwa-ios-sheet" onclick="event.stopPropagation()">
        <h3>Cài đặt SV5T trên iPhone / iPad</h3>
        <ol>
          <li>Nhấn nút <strong>Chia sẻ (Share)</strong> <span aria-hidden="true">⬆️</span> ở thanh công cụ Safari.</li>
          <li>Cuộn xuống và chọn <strong>“Thêm vào Màn hình chính”</strong> (Add to Home Screen).</li>
          <li>Nhấn <strong>Thêm (Add)</strong>, sau đó mở app từ màn hình chính.</li>
        </ol>
        <button type="button" id="pwaIosModalCloseBtn">Đã hiểu</button>
      </div>
    `;

    modal.addEventListener("click", () => modal.remove());
    document.body.appendChild(modal);
    document.getElementById("pwaIosModalCloseBtn")?.addEventListener("click", () => modal.remove());
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    ensureBanner("android");
  });

  if (isIos) {
    window.addEventListener("load", () => {
      setTimeout(() => ensureBanner("ios"), 800);
    });
  }
})();
