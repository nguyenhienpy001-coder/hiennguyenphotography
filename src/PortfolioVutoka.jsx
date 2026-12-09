import React, { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./lib/supabase";
import "./PortfolioVutoka.css";
import "./PortfolioVutokaV15.css"; // HN-VUTOKA-V15A
import "./PortfolioVutokaV13.css";
import "./PortfolioHeroV110.css"; // Hero-only styling, no Admin changes
import "./PortfolioOptimizationV110.css";

// HN Photography — Vu Toka inspired portfolio, V1.
// Public portfolio reads albums, album_images and hero_banners.
// Standard does not display services or album prices.

const CONTACT = {
  phone: "0972708097",
  zalo: "https://zalo.me/0972708097",
  facebook: "https://www.facebook.com/hien.nguyenngoc.37266136/",
  messenger: "https://m.me/hien.nguyenngoc.37266136",
};

const STUDIO_NAME = "HIEN NGUYEN PHOTOGRAPHY";

const DEFAULT_CATEGORIES = [
  "Beauty",
  "Portrait",
  "Concept",
  "Áo Dài",
  "Pre-Wedding",
  "Event",
];

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function categoryLabel(value) {
  const key = normalizeText(value);
  if (!key) return "Khác";
  if (key.includes("beauty")) return "Beauty";
  if (key.includes("portrait") || key.includes("chan dung")) return "Portrait";
  if (key.includes("concept")) return "Concept";
  if (key.includes("ao dai")) return "Áo Dài";
  if (key.includes("wedding") || key.includes("couple") || key.includes("cuoi")) return "Pre-Wedding";
  if (key.includes("event") || key.includes("su kien") || key.includes("tiec")) return "Event";
  return String(value).trim();
}

// HN-VUTOKA-V15B: giai ma anh async, giu nguyen URL goc va lazy loading.

async function contactAboutAlbum(album) {
  const albumUrl = new URL(window.location.href);
  albumUrl.search = "";
  albumUrl.hash = "";
  albumUrl.searchParams.set("album", album.id);

  const message = [
    `Xin chào ${STUDIO_NAME}!`,
    "",
    `Mình đang quan tâm đến bộ ảnh "${album.title}".`,
    "Nhờ studio tư vấn dịch vụ, lịch chụp và báo giá giúp mình nhé.",
    "",
    `Album tham khảo: ${albumUrl.toString()}`,
  ].join("\n");

  // Mở Messenger ngay khi khách nhấn nút.
  window.open(CONTACT.messenger, "_blank", "noopener,noreferrer");

  try {
    await navigator.clipboard.writeText(message);
    window.alert(
      "Đã sao chép nội dung tư vấn!\n\n" +
      "Chuyển sang Messenger, nhấn Ctrl + V rồi GỬI."
    );
  } catch (error) {
    console.error("Không sao chép được:", error);
    window.prompt(
      "Hãy sao chép nội dung bên dưới rồi dán vào Messenger:",
      message
    );
  }
}


function AlbumCard({ album, onOpen, index }) {
  return (
    <div className="hnv-card-wrapper" style={{ minWidth: 0 }}>
      <button
        type="button"
        className="hnv-card"
        style={{ width: "100%" }}
        onClick={() => onOpen(album)}
        aria-label={`Mở album ${album.title}`}
      >
        <div className="hnv-card-photo">
          {album.cover_url ? (
            <img
              src={album.cover_url}
              alt={album.title || "Ảnh portfolio"}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className="hnv-card-empty">
              HIEN NGUYEN<br />PHOTOGRAPHY
            </div>
          )}
          {album.is_featured && <span className="hnv-hot">HOT</span>}
          <span className="hnv-card-overlay">
            XEM BỘ ẢNH <span aria-hidden="true">↗</span>
          </span>
        </div>

        <div className="hnv-card-info">
          <div className="hnv-card-copy">
            <span className="hnv-card-category">{album.category_name}</span>
            <h3>{album.title}</h3>
          </div>
          <span className="hnv-card-index">
            {String(index + 1).padStart(2, "0")}
          </span>
        </div>
      </button>

      <a
className="hnv-card-booking"
        href={CONTACT.messenger}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          const isMobile =
            /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
            (navigator.maxTouchPoints > 1 &&
              window.matchMedia("(max-width: 767px)").matches);

          if (isMobile) return;

          event.preventDefault();
          contactAboutAlbum(album);
        }}
        aria-label={`Liên hệ và đặt lịch qua Messenger cho album ${album.title}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          marginTop: 10,
          padding: "9px 12px",
          border: "1px solid #806d55",
          color: "#e0c49d",
          borderRadius: 2,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: ".08em",
          textDecoration: "none",
        }}
      >
        LIÊN HỆ & ĐẶT LỊCH <span aria-hidden="true">↗</span>
      </a>
    </div>
  );
}


export default function Portfolio() {
  const [albums, setAlbums] = useState([]);
  const [heroBanner, setHeroBanner] = useState({ desktop_url: "", mobile_url: "" });
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [category, setCategory] = useState("Tất cả");
  const [showExtraCategories, setShowExtraCategories] = useState(false);
  const [page, setPage] = useState(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedAlbum, setSelectedAlbum] = useState(null);
  const deepLinkHandledRef = useRef(false);
  const [albumImages, setAlbumImages] = useState([]);
  const [imagesLoading, setImagesLoading] = useState(false);
  const [imageError, setImageError] = useState("");
  const [previewIndex, setPreviewIndex] = useState(null);
  const lightboxCloseRef = useRef(null); // HN-VUTOKA-V15A focus
  const touchStartX = useRef(null);
  const requestSeq = useRef(0);
  const PAGE_SIZE = 9;

  useEffect(() => {
    let active = true;
    async function loadAlbums() {
      try {
        const { data, error } = await supabase
          .from("albums")
          .select("*")
          .eq("is_published", true)
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: false });
        if (error) throw error;
        if (!active) return;
        setAlbums((data || []).map((item) => ({
          ...item,
          category_name: categoryLabel(item.category),
        })));
      } catch (error) {
        if (active) {
          setFetchError(error.message || "Không thể tải dữ liệu album.");
          console.error("Lỗi tải album:", error);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAlbums();
    return () => { active = false; };
  }, []);

  // Public banner from Supabase; built-in artwork remains the fail-safe fallback.
  useEffect(() => {
    let active = true;
    supabase.from("hero_banners").select("desktop_url,mobile_url")
      .eq("id", "main").maybeSingle()
      .then(({ data, error }) => {
        if (error) { console.warn("Hero banner fallback:", error.message); return; }
        if (active && data) setHeroBanner({
          desktop_url: data.desktop_url || "", mobile_url: data.mobile_url || ""
        });
      }).catch(err => console.warn("Hero banner fallback:", err));
    return () => { active = false; };
  }, []);

  // Hiển thị danh mục chính có album; các thể loại khác xếp vào menu mở rộng.
  // Dữ liệu danh mục vẫn được lấy trực tiếp từ Supabase, không sửa bảng hay album.
  const primaryCategories = useMemo(() => {
    const actual = new Set(albums.map((album) => album.category_name));
    return DEFAULT_CATEGORIES.filter((name) => actual.has(name));
  }, [albums]);
  const extraCategories = useMemo(() => {
    const actual = [...new Set(albums.map((album) => album.category_name))];
    return actual
      .filter((name) => !DEFAULT_CATEGORIES.includes(name))
      .sort((a, b) => a.localeCompare(b, "vi"));
  }, [albums]);

  const featured = useMemo(() => albums.filter((album) => album.is_featured), [albums]);
  const filtered = useMemo(
    () => category === "Tất cả" ? albums : albums.filter((album) => album.category_name === category),
    [albums, category]
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function selectCategory(next) {
    setCategory(next);
    setPage(1);
    setMobileMenuOpen(false);
    // Giữ menu mở khi đang xem một thể loại phụ; đóng khi trở về nhóm chính.
    setShowExtraCategories(!["Tất cả", ...DEFAULT_CATEGORIES].includes(next));
    document.getElementById("hnv-works")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function openAlbum(album) {
    const currentRequest = ++requestSeq.current;
    setSelectedAlbum(album);
    setAlbumImages([]);
    setImageError("");
    setPreviewIndex(null);
    setImagesLoading(true);
    try {
      const { data, error } = await supabase
        .from("album_images")
        .select("*")
        .eq("album_id", album.id)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      if (currentRequest === requestSeq.current) setAlbumImages(data || []);
    } catch (error) {
      if (currentRequest === requestSeq.current) {
        setImageError(error.message || "Không tải được ảnh trong album.");
        console.error("Lỗi tải ảnh:", error);
      }
    } finally {
      if (currentRequest === requestSeq.current) setImagesLoading(false);
    }
  }

  function closeAlbum() {
    requestSeq.current += 1;
    setPreviewIndex(null);
    setSelectedAlbum(null);
    setAlbumImages([]);
    setImageError("");
    setImagesLoading(false);
  }

useEffect(() => {
  if (loading || deepLinkHandledRef.current) return;

  deepLinkHandledRef.current = true;

  const params = new URLSearchParams(window.location.search);
  const albumId = params.get("album");

  if (!albumId) return;

  const targetAlbum = albums.find(
    (album) => String(album.id) === albumId
  );

  if (targetAlbum) {
    openAlbum(targetAlbum);
  }
}, [loading, albums]);

  function previousImage() {
    if (!albumImages.length) return;
    setPreviewIndex((index) => ((index ?? 0) - 1 + albumImages.length) % albumImages.length);
  }
  function nextImage() {
    if (!albumImages.length) return;
    setPreviewIndex((index) => ((index ?? 0) + 1) % albumImages.length);
  }

  useEffect(() => {
    if (!selectedAlbum) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = originalOverflow; };
  }, [selectedAlbum]);

  useEffect(() => {
    if (!selectedAlbum) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        if (previewIndex !== null) setPreviewIndex(null);
        else closeAlbum();
      } else if (previewIndex !== null && event.key === "ArrowLeft") {
        event.preventDefault();
        previousImage();
      } else if (previewIndex !== null && event.key === "ArrowRight") {
        event.preventDefault();
        nextImage();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedAlbum, previewIndex, albumImages.length]);

  // HN-VUTOKA-V15A: chi tai truoc toi da 2 anh ke ben, khong tai ca album.
  useEffect(() => {
    if (previewIndex === null || albumImages.length < 2 || typeof Image === "undefined") return;
    if (typeof navigator !== "undefined" && navigator.connection?.saveData) return;
    const next = (previewIndex + 1) % albumImages.length;
    const previous = (previewIndex - 1 + albumImages.length) % albumImages.length;
    const urls = [...new Set([albumImages[next]?.image_url, albumImages[previous]?.image_url])];
    for (const url of urls) {
      if (!url || typeof url !== "string") continue;
      const preload = new Image();
      preload.decoding = "async";
      preload.src = url;
    }
  }, [previewIndex, albumImages]);

  // HN-VUTOKA-V15A: dua focus vao nut dong khi mo; tra lai focus cho thumbnail khi dong.
  const lightboxIsOpen = previewIndex !== null;
  useEffect(() => {
    if (!lightboxIsOpen) return;
    const previouslyFocused = document.activeElement;
    lightboxCloseRef.current?.focus();
    return () => {
      if (previouslyFocused?.isConnected && typeof previouslyFocused.focus === "function") {
        previouslyFocused.focus();
      }
    };
  }, [lightboxIsOpen]);

  return (
    <div className="hnv-site">
      <div className="hnv-topline">CHÂN DUNG · BEAUTY · CONCEPT · ÁO DÀI · SỰ KIỆN</div>
      <header className="hnv-header">
        <a className="hnv-brand" href="/" aria-label="HIEN NGUYEN PHOTOGRAPHY — Trang chủ">
          <span className="hnv-monogram">HN</span>
          <span className="hnv-brand-text"><strong>HIEN NGUYEN</strong><small>PHOTOGRAPHY</small></span>
        </a>
        <button
          className="hnv-menu-button"
          aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu"}
          aria-expanded={mobileMenuOpen}
          type="button"
          onClick={() => setMobileMenuOpen((value) => !value)}
        >
          {mobileMenuOpen ? "✕" : "☰"}
        </button>
        <nav className={`hnv-nav ${mobileMenuOpen ? "is-open" : ""}`} aria-label="Menu chính">
          <button type="button" onClick={() => selectCategory("Tất cả")}>PORTFOLIO</button>
          {DEFAULT_CATEGORIES.map((name) => (
            <button key={name} type="button" onClick={() => selectCategory(name)}>{name.toUpperCase()}</button>
          ))}
          <a href="#hnv-contact" onClick={() => setMobileMenuOpen(false)}>LIÊN HỆ</a>
        </nav>
      </header>

      <section className="hnv-hero hnv-hero--artwork" aria-label="Giới thiệu HIEN NGUYEN PHOTOGRAPHY">
        {/* Desktop art unchanged. Mobile uses a pixel-preserving crop of the EXACT desktop artwork, not AI regeneration. */}
        <picture className="hnv-hero-artwork-picture">
          <source media="(max-width: 767px)" srcSet={heroBanner.mobile_url || "/hero-banner-mobile.webp"} type="image/webp" />
          <img
            className="hnv-hero-artwork"
            src={heroBanner.desktop_url || "/hero-banner.webp"}
            alt="Người mẫu Việt phục đỏ trong ảnh banner HIEN NGUYEN PHOTOGRAPHY"
            loading="eager"
          />
        </picture>
        <div className="hnv-hero-mobile-copy">
          <span>THE ART OF PORTRAITURE</span>
          <h1>HIEN NGUYEN <em>PHOTOGRAPHY</em></h1>
          <p>BEAUTY · ÁO DÀI · VIỆT PHỤC · EVENT</p>
        </div>
        <div className="hnv-hero-artwork-actions">
          <a href="#hnv-works" className="hnv-hero-button">KHÁM PHÁ PORTFOLIO <span aria-hidden="true">↗</span></a>
        </div>
      </section>

      {featured.length > 0 && (
        <section className="hnv-section hnv-trending" aria-label="Album nổi bật">
          <div className="hnv-section-heading">
            <div><span className="hnv-kicker hnv-dark-kicker">EDITOR'S SELECTION</span><h2>Top Trending</h2><p>Những bộ ảnh nổi bật của HIEN NGUYEN PHOTOGRAPHY</p></div>
            <button type="button" className="hnv-all-link" onClick={() => selectCategory("Tất cả")}>XEM TẤT CẢ <span aria-hidden="true">↗</span></button>
          </div>
          {/* HN-VUTOKA-V14A-MOBILE-SWIPE */}
          {featured.length > 1 && (
            <p className="hnv-trending-swipe-hint" aria-hidden="true">
              VUỐT NGANG ĐỂ XEM TIẾP <span>→</span>
            </p>
          )}
          <div
            className={`hnv-grid hnv-trending-grid hnv-trending-grid--${Math.min(featured.length, 3)}`}
            tabIndex={featured.length > 1 ? 0 : undefined}
            aria-label="Album nổi bật, vuốt ngang trên điện thoại để xem album tiếp theo"
          >
            {featured.slice(0, 3).map((album, index) => (
              <AlbumCard key={album.id} album={album} index={index} onOpen={openAlbum} />
            ))}
          </div>
        </section>
      )}

      <main id="hnv-works" className="hnv-section hnv-works">
        <div className="hnv-section-heading">
          <div><span className="hnv-kicker hnv-dark-kicker">OUR COLLECTIONS</span><h2>Portfolio</h2><p>Khám phá các bộ ảnh theo từng phong cách</p></div>
          <span className="hnv-count">{String(filtered.length).padStart(2, "0")} ALBUMS</span>
        </div>
        <div className="hnv-filter-panel">
          <div className="hnv-filters" aria-label="Lọc album theo thể loại">
            {["Tất cả", ...primaryCategories].map((name) => (
              <button
                key={name}
                type="button"
                className={category === name ? "is-active" : ""}
                aria-pressed={category === name}
                onClick={() => selectCategory(name)}
              >{name}</button>
            ))}
            {extraCategories.length > 0 && (
              <button
                type="button"
                className={`hnv-more-filter ${extraCategories.includes(category) ? "is-selected" : ""}`}
                aria-controls="hnv-extra-categories"
                aria-expanded={showExtraCategories}
                onClick={() => setShowExtraCategories((open) => !open)}
              >Danh mục khác ({extraCategories.length}) <span aria-hidden="true">{showExtraCategories ? "⌃" : "⌄"}</span></button>
            )}
          </div>
          {extraCategories.length > 0 && showExtraCategories && (
            <div id="hnv-extra-categories" className="hnv-filters hnv-filters-extra" aria-label="Danh mục khác">
              {extraCategories.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={category === name ? "is-active" : ""}
                  aria-pressed={category === name}
                  onClick={() => selectCategory(name)}
                >{name}</button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <p className="hnv-empty" role="status">Đang tải danh sách album...</p>
        ) : fetchError ? (
          <p className="hnv-empty" role="alert">Không thể tải album: {fetchError}</p>
        ) : visible.length === 0 ? (
          <p className="hnv-empty">Chưa có album được xuất bản trong danh mục này.</p>
        ) : (
          <div className="hnv-grid">
            {visible.map((album, index) => (
              <AlbumCard key={album.id} album={album} index={(page - 1) * PAGE_SIZE + index} onOpen={openAlbum} />
            ))}
          </div>
        )}
        {totalPages > 1 && !fetchError && (
          <nav className="hnv-pagination" aria-label="Phân trang album">
            <button disabled={page === 1} onClick={() => { setPage((v) => v - 1); document.getElementById("hnv-works")?.scrollIntoView(); }}>‹</button>
            {Array.from({ length: totalPages }, (_, index) => (
              <button key={index} className={page === index + 1 ? "is-active" : ""} aria-current={page === index + 1 ? "page" : undefined} onClick={() => { setPage(index + 1); document.getElementById("hnv-works")?.scrollIntoView(); }}>{index + 1}</button>
            ))}
            <button disabled={page === totalPages} onClick={() => { setPage((v) => v + 1); document.getElementById("hnv-works")?.scrollIntoView(); }}>›</button>
          </nav>
        )}
      </main>

      <section className="hnv-about" id="hnv-about">
        <span className="hnv-kicker">BEHIND THE LENS</span>
        <h2>Photography is the art<br />of remembering.</h2>
        <p>HIEN NGUYEN PHOTOGRAPHY — lưu giữ vẻ đẹp, cảm xúc và những câu chuyện qua từng khung hình.</p>
      </section>

      <footer className="hnv-footer" id="hnv-contact">
        <div className="hnv-footer-main">
          <div><strong>HIEN NGUYEN<br />PHOTOGRAPHY</strong><p>Let’s create something beautiful.</p></div>
          <div className="hnv-footer-contact"><span>LIÊN HỆ & ĐẶT LỊCH</span><a href={`tel:${CONTACT.phone}`}>{CONTACT.phone}</a><a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">NHẮN ZALO ↗</a><a href={CONTACT.facebook} target="_blank" rel="noopener noreferrer">FACEBOOK ↗</a></div>
        </div>
        <div className="hnv-footer-bottom"><span>© {new Date().getFullYear()} HIEN NGUYEN PHOTOGRAPHY</span><a href="/admin">QUẢN TRỊ</a></div>
      </footer>

      {selectedAlbum && (
        <div className="hnv-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAlbum(); }}>
          <section className="hnv-album-modal" role="dialog" aria-modal="true" aria-label={`Bộ ảnh ${selectedAlbum.title}`}>
            <div className="hnv-modal-header">
              <div><span className="hnv-kicker hnv-dark-kicker">{selectedAlbum.category_name}</span><h2>{selectedAlbum.title}</h2>{selectedAlbum.description && <p>{selectedAlbum.description}</p>}</div>
              <button type="button" className="hnv-close" onClick={closeAlbum} aria-label="Đóng album">✕</button>
            </div>
            {imagesLoading ? (
              <p className="hnv-empty">Đang tải bộ ảnh...</p>
            ) : imageError ? (
              <p className="hnv-empty" role="alert">Không thể tải ảnh: {imageError}</p>
            ) : albumImages.length === 0 ? (
              <p className="hnv-empty">Album này hiện chưa có ảnh.</p>
            ) : (
              <div className="hnv-album-grid">
                {albumImages.map((photo, index) => (
                  <button type="button" key={photo.id} className="hnv-album-photo" onClick={() => setPreviewIndex(index)} aria-label={`Phóng to ảnh số ${index + 1}`}>
                    <img src={photo.image_url} alt={`${selectedAlbum.title} — ${index + 1}`} loading="lazy" decoding="async" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {selectedAlbum && previewIndex !== null && albumImages[previewIndex] && (
        <div className="hnv-lightbox" role="dialog" aria-modal="true" aria-label="Xem ảnh lớn" onClick={() => setPreviewIndex(null)}>
          <button className="hnv-lightbox-close" ref={lightboxCloseRef} type="button" aria-label="Đóng ảnh" onClick={(event) => { event.stopPropagation(); setPreviewIndex(null); }}>✕</button>
          <button className="hnv-lightbox-prev" type="button" aria-label="Ảnh trước" onClick={(event) => { event.stopPropagation(); previousImage(); }}>‹</button>
          <img
            src={albumImages[previewIndex].image_url}
            alt={`${selectedAlbum.title} — ảnh ${previewIndex + 1}`}
            onClick={(event) => event.stopPropagation()}
            onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
            onTouchEnd={(event) => {
              if (touchStartX.current === null) return;
              const distance = (event.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
              if (distance < -50) nextImage();
              if (distance > 50) previousImage();
              touchStartX.current = null;
            }}
          />
          <button className="hnv-lightbox-next" type="button" aria-label="Ảnh sau" onClick={(event) => { event.stopPropagation(); nextImage(); }}>›</button>
          <span className="hnv-lightbox-counter">{previewIndex + 1} / {albumImages.length}</span>
        </div>
      )}
    </div>
  );
}
