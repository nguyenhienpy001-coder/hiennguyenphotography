import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

const BUCKET = "portfolio-images";
const FALLBACK = { desktop: "/hero-banner.webp", mobile: "/hero-banner-mobile.webp" };
const LIMIT = 15 * 1024 * 1024;
const card = { background: "#fff", border: "1px solid #e5e1dc", padding: 16, borderRadius: 10, flex: "1 1 320px" };
const btn = { padding: "10px 16px", background: "#282722", color: "white", border: 0, borderRadius: 7, cursor: "pointer" };

// Only remove files created by this manager, never an arbitrary storage URL.
// Reconstruct the public URL instead of trusting a path embedded in a remote URL.
function managedHeroPath(url, kind) {
  if (!url || typeof url !== "string") return null;
  const match = url.match(new RegExp(`(?:^|/)hero/(${kind}-[0-9a-f]{8}-[0-9a-f-]{27,}\\.webp)(?:\\?.*)?$`, "i"));
  if (!match) return null;
  const path = `hero/${match[1]}`;
  const expected = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  return url === expected ? path : null;
}

// Never remove an old object until a fresh database read confirms it is unused.
async function removePreviousBanners(previous, saved) {
  const { data: live, error: readError } = await supabase.from("hero_banners")
    .select("desktop_url,mobile_url").eq("id", "main").single();
  if (readError) return `Không thể kiểm tra banner cũ: ${readError.message}`;
  // Another editor may have changed a URL while we were saving.
  if (live.desktop_url !== saved.desktop_url || live.mobile_url !== saved.mobile_url) {
    return "Cấu hình đã được thay đổi ở phiên khác; giữ lại các banner cũ để an toàn.";
  }
  const paths = [];
  for (const kind of ["desktop", "mobile"]) {
    const before = previous[kind + "_url"];
    const after = saved[kind + "_url"];
    if (!before || before === after) continue;
    if (before === live.desktop_url || before === live.mobile_url) continue;
    const path = managedHeroPath(before, kind);
    if (path) paths.push(path);
  }
  if (!paths.length) return "";
  const { error: removeError } = await supabase.storage.from(BUCKET).remove(paths);
  return removeError ? `Đã lưu banner mới nhưng chưa dọn được file cũ: ${removeError.message}` : "";
}

function validate(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) throw new Error("Vui lòng chọn tệp hình ảnh.");
  if (file.size > LIMIT) throw new Error("Ảnh gốc không được lớn hơn 15 MB.");
}

function optimize(file, maxWidth) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxWidth / img.naturalWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) { reject(new Error("Trình duyệt không hỗ trợ xử lý ảnh.")); return; }
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Không tạo được ảnh WebP.")), "image/webp", 0.9);
    };
    img.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("Không đọc được ảnh. Hãy thử ảnh JPG/PNG/WebP.")); };
    img.src = objectUrl;
  });
}

export default function HeroBannerManager() {
  const [current, setCurrent] = useState({ desktop_url: "", mobile_url: "" });
  const [files, setFiles] = useState({ desktop: null, mobile: null });
  const [previews, setPreviews] = useState({ desktop: "", mobile: "" });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    supabase.from("hero_banners").select("desktop_url,mobile_url")
      .eq("id", "main").maybeSingle().then(({ data, error: err }) => {
        if (!active) return;
        if (err) setError("Chưa đọc được cấu hình banner. Hãy kiểm tra SQL và quyền truy cập: " + err.message);
        else if (data) setCurrent({ desktop_url: data.desktop_url || "", mobile_url: data.mobile_url || "" });
        setLoading(false);
      }).catch(err => { if (active) { setError(err.message); setLoading(false); } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const next = {};
    for (const kind of ["desktop", "mobile"]) if (files[kind]) next[kind] = URL.createObjectURL(files[kind]);
    setPreviews(next);
    return () => Object.values(next).forEach(URL.revokeObjectURL);
  }, [files]);

  function choose(kind, file) {
    setError(""); setMessage("");
    try { validate(file); setFiles(old => ({ ...old, [kind]: file || null })); }
    catch (err) { setError(err.message); }
  }

  async function save() {
    if (busy || loading) return;
    if (!files.desktop && !files.mobile) { setError("Hãy chọn ít nhất một banner để cập nhật."); return; }
    setBusy(true); setMessage(""); setError("");
    const uploaded = [];
    try {
      // Upload to unique paths first; never overwrite the currently displayed artwork.
      const updates = {};
      for (const kind of ["desktop", "mobile"]) {
        if (!files[kind]) continue;
        const blob = await optimize(files[kind], kind === "desktop" ? 2560 : 1200);
        const path = `hero/${kind}-${crypto.randomUUID()}.webp`;
        const { error: uploadError } = await supabase.storage.from(BUCKET)
          .upload(path, blob, { contentType: "image/webp", upsert: false, cacheControl: "3600" });
        if (uploadError) throw uploadError;
        uploaded.push(path);
        updates[kind + "_url"] = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      }
      // Compare the latest row first to avoid overwriting simultaneous edits unexpectedly.
      const { data: latest, error: readError } = await supabase.from("hero_banners")
        .select("desktop_url,mobile_url").eq("id", "main").single();
      if (readError) throw readError;
      if (latest.desktop_url !== current.desktop_url || latest.mobile_url !== current.mobile_url) {
        throw new Error("Banner đã được sửa ở phiên khác. Tải lại trang Admin rồi thử lại.");
      }
      const { data: saved, error: dbError } = await supabase.from("hero_banners")
        .update(updates).eq("id", "main").eq("desktop_url", current.desktop_url).eq("mobile_url", current.mobile_url)
        .select("desktop_url,mobile_url").single();
      if (dbError) throw dbError;
      // Commit succeeded. Never roll back newly uploaded files after this point.
      uploaded.length = 0;
      setCurrent(saved); setFiles({ desktop: null, mobile: null });
      setMessage("Đã cập nhật Hero Banner. Mở website ở tab mới để kiểm tra.");
      try {
        const warning = await removePreviousBanners(latest, saved);
        if (warning) setMessage(`Đã cập nhật banner. ${warning}`);
      } catch (cleanupError) {
        setMessage(`Đã cập nhật banner. Chưa thể dọn file cũ: ${cleanupError.message}`);
      }
    } catch (err) {
      // Best effort rollback of newly uploaded objects, never delete existing banners.
      if (uploaded.length) {
        const { error: cleanupError } = await supabase.storage.from(BUCKET).remove(uploaded);
        if (cleanupError) setError(`${err.message}. Không dọn được ảnh upload thử: ${cleanupError.message}`);
        else setError(err.message || "Không lưu được Hero Banner.");
      } else setError(err.message || "Không lưu được Hero Banner.");
    } finally { setBusy(false); }
  }

  return (
    <div style={{ background: "#f1f0ed", border: "1px solid #e2dfd9", borderRadius: 12, padding: 20 }}>
      <h2 style={{ margin: "0 0 8px", fontSize: 21 }}>Hero Banner Manager</h2>
      <p style={{ margin: "0 0 16px", color: "#666" }}>Chỉ thay ảnh. Bố cục, nút Portfolio và phần chữ hiện tại được giữ nguyên.</p>
      {loading && <p>Đang tải cấu hình…</p>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        {[["desktop", "Desktop", "Ảnh ngang, tối đa 2560px chiều rộng"], ["mobile", "Mobile", "Ảnh điện thoại, tối đa 1200px chiều rộng"]].map(([kind, title, hint]) => (
          <div key={kind} style={card}>
            <h3 style={{ margin: "0 0 6px" }}>Banner {title}</h3>
            <p style={{ color: "#777", fontSize: 12 }}>{hint}</p>
            <img src={previews[kind] || current[kind + "_url"] || FALLBACK[kind]}
              alt={`Xem trước banner ${title}`} style={{ display: "block", width: "100%", height: 220, objectFit: "contain", background: "#171714", borderRadius: 6 }} />
            <label style={{ display: "block", marginTop: 12, fontSize: 13 }}>Chọn ảnh {title}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy || loading}
                onChange={event => { choose(kind, event.target.files?.[0] || null); event.target.value = ""; }}
                style={{ display: "block", marginTop: 6, maxWidth: "100%" }} />
            </label>
            {files[kind] && <p style={{ fontSize: 12 }}>Đã chọn: {files[kind].name} <button disabled={busy} onClick={() => choose(kind, null)} type="button">Bỏ chọn</button></p>}
          </div>
        ))}
      </div>
      <p style={{ fontSize: 12, color: "#666" }}>Ảnh được chuyển thành WebP trên trình duyệt, không sử dụng AI. Sau khi lưu thành công, hệ thống chỉ dọn file banner cũ do chính trình quản lý này tạo và không còn được cấu hình sử dụng. File cũ từ những lần thử trước cần được kiểm tra riêng.</p>
      {error && <p role="alert" style={{ color: "#a11" }}>{error}</p>}
      {message && <p role="status" style={{ color: "#176339" }}>{message}</p>}
      <button style={{ ...btn, opacity: busy || loading ? .6 : 1 }} type="button" onClick={save} disabled={busy || loading}>
        {busy ? "Đang xử lý và lưu…" : "Lưu banner đã chọn"}
      </button>
    </div>
  );
}
