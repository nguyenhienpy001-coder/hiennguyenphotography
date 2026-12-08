// HN-VUTOKA-V15B — Toi uu anh bia tren trinh duyet, KHONG cham vao anh goc/albums images.
// Thu hep canh dai 1600px, WebP 84% (neu nho hon file ban dau).
// Anh dong (GIF), SVG, HEIC va cac dinh dang khong ho tro se duoc giu nguyen.
export async function optimizeCoverFile(file) {
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  if (typeof document === "undefined" || typeof URL === "undefined") return file;
  const objectUrl = URL.createObjectURL(file);
  let canvas;
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Khong doc duoc file anh bia."));
      image.src = objectUrl;
    });
    const srcWidth = image.naturalWidth;
    const srcHeight = image.naturalHeight;
    if (!srcWidth || !srcHeight) return file;
    const maxEdge = 1600;
    const ratio = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight));
    const width = Math.max(1, Math.round(srcWidth * ratio));
    const height = Math.max(1, Math.round(srcHeight * ratio));
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, width, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.84));
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) return file;
    const stem = file.name.replace(/\.[^.]*$/, "").replace(/[^a-zA-Z0-9_-]/g, "-") || "cover";
    return new File([blob], stem + "-cover.webp", { type: "image/webp", lastModified: Date.now() });
  } finally {
    if (canvas) { canvas.width = 0; canvas.height = 0; }
    URL.revokeObjectURL(objectUrl);
  }
}
