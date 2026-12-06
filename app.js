
const $ = (id) => document.getElementById(id);

let originalFile = null;
let originalURL = null;
let enhancedURL = null;
let toastTimer = null;

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function refreshIcons() {
  if (window.lucide) lucide.createIcons();
}

// Theme
$("themeButton").addEventListener("click", () => {
  document.body.classList.toggle("light");
});

// Navigation
const titles = {
  tiktok: "TikTok Tools",
  youtube: "YouTube Tools",
  photo: "HD Photo",
  compare: "Before / After"
};

function openTool(tool) {
  $("workspaceTitle").textContent = titles[tool] || "Media Studio";

  const photoMode = tool === "photo" || tool === "compare";
  $("mediaPanel").hidden = photoMode;
  $("photoPanel").hidden = !photoMode;

  if (tool === "youtube") {
    $("mediaUrl").placeholder = "https://www.youtube.com/watch?v=...";
  } else if (tool === "tiktok") {
    $("mediaUrl").placeholder = "https://www.tiktok.com/@user/video/...";
  }

  document.querySelectorAll(".bottom-nav a").forEach(a => {
    a.classList.toggle("selected", a.dataset.tool === tool);
  });

  $("workspace").scrollIntoView({ behavior: "smooth" });
  refreshIcons();
}

document.querySelectorAll("[data-tool]").forEach(button => {
  button.addEventListener("click", () => openTool(button.dataset.tool));
});

// MP4 banner
$("addBanner").addEventListener("click", () => {
  const url = $("bannerUrl").value.trim();

  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) throw Error();
  } catch {
    toast("Masukkan URL MP4 yang valid.");
    return;
  }

  const video = $("bannerVideo");
  video.src = url;
  video.hidden = false;
  $("bannerEmpty").hidden = true;
  $("removeBanner").hidden = false;

  video.load();
  video.onerror = () => toast("Video gagal dimuat. Periksa URL dan izin server.");
  video.onloadeddata = () => toast("Banner video berhasil dimuat.");

  refreshIcons();
});

$("removeBanner").addEventListener("click", () => {
  const video = $("bannerVideo");
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.hidden = true;
  $("bannerEmpty").hidden = false;
  $("removeBanner").hidden = true;
  $("bannerUrl").value = "";
  toast("Banner dihapus.");
});

// Official platform embeds
function getEmbed(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();

  if (
    host === "youtube.com" ||
    host === "www.youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtu.be"
  ) {
    let id = "";

    if (host === "youtu.be") {
      id = parsed.pathname.slice(1).split("/")[0];
    } else if (parsed.pathname === "/watch") {
      id = parsed.searchParams.get("v") || "";
    } else {
      const match = parsed.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/);
      if (match) id = match[1];
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;

    return {
      platform: "YouTube",
      src: "https://www.youtube-nocookie.com/embed/" + id
    };
  }

  if (
    host === "tiktok.com" ||
    host === "www.tiktok.com" ||
    host === "m.tiktok.com"
  ) {
    const match = parsed.pathname.match(/\/video\/(\d+)/);
    if (!match) return null;

    return {
      platform: "TikTok",
      src: "https://www.tiktok.com/player/v1/" + match[1]
    };
  }

  return null;
}

$("previewLink").addEventListener("click", () => {
  const url = $("mediaUrl").value.trim();
  const embed = getEmbed(url);
  const preview = $("mediaPreview");

  if (!embed) {
    toast("Link tidak dikenali. Gunakan URL video TikTok atau YouTube.");
    return;
  }

  const frame = document.createElement("iframe");
  frame.src = embed.src;
  frame.title = embed.platform + " video preview";
  frame.loading = "lazy";
  frame.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";

  preview.replaceChildren(frame);
  toast("Preview " + embed.platform + " dimuat.");
});

// Photo upload
$("photoFile").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    toast("File harus berupa gambar.");
    return;
  }

  if (file.size > 20 * 1024 * 1024) {
    toast("Ukuran foto maksimal 20 MB.");
    return;
  }

  if (originalURL) URL.revokeObjectURL(originalURL);
  if (enhancedURL) URL.revokeObjectURL(enhancedURL);

  originalFile = file;
  originalURL = URL.createObjectURL(file);
  enhancedURL = null;

  $("beforeImage").src = originalURL;
  $("beforeImage").hidden = false;
  $("afterImage").removeAttribute("src");
  $("afterImage").hidden = true;
  $("afterLayer").style.width = "50%";
  $("compareLine").style.left = "50%";
  $("compareSlider").value = 50;
  $("downloadPhoto").disabled = true;
  $("compareStage").querySelector(".compare-placeholder").hidden = true;

  toast("Foto berhasil dimuat. Tekan Enhance Photo.");
});

// Sharpen and upscale using canvas
async function processPhoto(file, scale) {
  const image = new Image();
  const source = URL.createObjectURL(file);

  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = source;
    });

    const factor = Number(scale);
    const maxSide = 4000;
    const ratio = Math.min(
      factor,
      maxSide / image.naturalWidth,
      maxSide / image.naturalHeight
    );

    const width = Math.max(1, Math.round(image.naturalWidth * ratio));
    const height = Math.max(1, Math.round(image.naturalHeight * ratio));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, width, height);

    // Mild sharpening convolution
    const pixels = ctx.getImageData(0, 0, width, height);
    const input = pixels.data;
    const output = new Uint8ClampedArray(input);
    const strength = 0.35;

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = (y * width + x) * 4;

        for (let c = 0; c < 3; c++) {
          const center = input[i + c] * (1 + 4 * strength);
          const neighbors = (
            input[i - 4 + c] +
            input[i + 4 + c] +
            input[i - width * 4 + c] +
            input[i + width * 4 + c]
          ) * strength;

          output[i + c] = Math.max(
            0, Math.min(255, center - neighbors)
          );
        }
      }
    }

    pixels.data.set(output);
    ctx.putImageData(pixels, 0, 0);

    return await new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("Gagal membuat gambar."));
      }, "image/png");
    });
  } finally {
    URL.revokeObjectURL(source);
  }
}

$("enhancePhoto").addEventListener("click", async () => {
  if (!originalFile) {
    toast("Pilih foto terlebih dahulu.");
    return;
  }

  const button = $("enhancePhoto");
  button.disabled = true;
  button.textContent = "Processing...";

  try {
    const blob = await processPhoto(
      originalFile,
      $("scaleSelect").value
    );

    if (enhancedURL) URL.revokeObjectURL(enhancedURL);
    enhancedURL = URL.createObjectURL(blob);

    $("afterImage").src = enhancedURL;
    $("afterImage").hidden = false;
    $("downloadPhoto").disabled = false;

    const layer = $("afterLayer");
    const afterImage = $("afterImage");

    function fitComparison() {
      afterImage.style.width =
        $("compareStage").clientWidth + "px";
      afterImage.style.height =
        $("compareStage").clientHeight + "px";
    }

    fitComparison();
    window.addEventListener("resize", fitComparison);

    toast("Pemrosesan foto selesai.");
  } catch (error) {
    console.error(error);
    toast("Foto gagal diproses. Coba ukuran lebih kecil.");
  } finally {
    button.disabled = false;
    button.innerHTML = '<i data-lucide="sparkles"></i> Enhance Photo';
    refreshIcons();
  }
});

// Before / After slider
$("compareSlider").addEventListener("input", (event) => {
  const value = event.target.value;
  $("afterLayer").style.width = value + "%";
  $("compareLine").style.left = value + "%";
});

// Download enhanced photo
$("downloadPhoto").addEventListener("click", () => {
  if (!enhancedURL) return;

  const link = document.createElement("a");
  link.href = enhancedURL;
  link.download = "ndull-tools-enhanced.png";
  document.body.appendChild(link);
  link.click();
  link.remove();
  toast("Hasil foto disimpan.");
});

// Home navigation
document.querySelectorAll('.bottom-nav a[href="#"]').forEach(link => {
  link.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

// PWA service worker
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
