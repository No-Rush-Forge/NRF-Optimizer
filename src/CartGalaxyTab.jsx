import { useState, useRef, useCallback, useEffect } from "react";
import {
  Store,
  UserCircle2,
  Image as ImageIcon,
  ShoppingBag,
  UploadCloud,
  Download,
  Trash2,
  RefreshCw,
  Archive,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Monitor,
  Crop,
  Maximize,
  ZoomIn,
  RotateCcw,
} from "lucide-react";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import {
  OUTPUT_FORMATS,
  MIME_TO_EXT,
  SIZE_LIMIT_PRESETS,
  convertAndOptimizeImage,
  formatBytes,
} from "./imageProcessor";
import CustomSelect from "./CustomSelect";

const CARTGALAXY_CATEGORIES = {
  avatar: {
    id: "avatar",
    label: "Avatar / Profile",
    icon: UserCircle2,
    aspectLabel: "1:1 Square",
    aspectRatio: 1,
    sizes: [
      { label: "512 × 512 px (Recommended)", width: 512, height: 512 },
      { label: "256 × 256 px (Minimum)", width: 256, height: 256 },
    ],
    defaultFitMode: "cover",
    note: "Best for store logos and seller profile avatars.",
  },
  banner: {
    id: "banner",
    label: "Store Banner",
    icon: ImageIcon,
    aspectLabel: "3:1 Landscape",
    aspectRatio: 3,
    sizes: [
      { label: "1920 × 640 px (Recommended)", width: 1920, height: 640 },
      { label: "1500 × 500 px (Alternative)", width: 1500, height: 500 },
    ],
    defaultFitMode: "cover",
    note: "Keep key text & logos inside the center safe zone so mobile screens don't clip them.",
  },
  product: {
    id: "product",
    label: "Product Image",
    icon: ShoppingBag,
    aspectLabel: "1:1 Square",
    aspectRatio: 1,
    sizes: [
      { label: "1200 × 1200 px (Recommended)", width: 1200, height: 1200 },
      { label: "600 × 600 px (Minimum)", width: 600, height: 600 },
    ],
    defaultFitMode: "contain",
    note: "Use Fit & Pad to show the entire product without cropping, or Crop to Fill for uniform cards.",
  },
};

export default function CartGalaxyTab() {
  const [categoryId, setCategoryId] = useState("product");
  const [sizeIndex, setSizeIndex] = useState(0);
  const [outputMime, setOutputMime] = useState("image/webp");
  const [quality, setQuality] = useState(0.85);
  const [fitMode, setFitMode] = useState("contain");
  const [padBackground, setPadBackground] = useState("#FFFFFF");
  const [focalX, setFocalX] = useState(0.5);
  const [focalY, setFocalY] = useState(0.5);
  const [zoom, setZoom] = useState(1);
  const [sizeLimitPreset, setSizeLimitPreset] = useState("2");
  const [customLimitMb, setCustomLimitMb] = useState("2");

  const getMaxFileSizeBytes = () => {
    if (sizeLimitPreset === "none") return null;
    if (sizeLimitPreset === "custom") {
      const mb = parseFloat(customLimitMb);
      return Number.isFinite(mb) && mb > 0 ? Math.floor(mb * 1024 * 1024) : null;
    }
    const preset = SIZE_LIMIT_PRESETS.find((p) => p.value === sizeLimitPreset);
    return preset?.bytes || null;
  };

  const activeLimitBytes = getMaxFileSizeBytes();

  const [queue, setQueue] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [previewMode, setPreviewMode] = useState("desktop"); // 'desktop' | 'mobile'
  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);
  const queueRef = useRef(queue);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    return () => {
      queueRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        if (item.convertedUrl) URL.revokeObjectURL(item.convertedUrl);
      });
    };
  }, []);

  const category = CARTGALAXY_CATEGORIES[categoryId];
  const targetSize = category.sizes[sizeIndex] || category.sizes[0];

  const handleCategoryChange = (nextCategoryId) => {
    const nextCat = CARTGALAXY_CATEGORIES[nextCategoryId];
    setCategoryId(nextCategoryId);
    setSizeIndex(0);
    setFitMode(nextCat.defaultFitMode);
    setFocalX(0.5);
    setFocalY(0.5);
    setZoom(1);
    setPreviewMode("desktop");
  };

  const addFilesToQueue = useCallback((files) => {
    const validFiles = Array.from(files).filter(
      (file) =>
        file.type.startsWith("image/") ||
        file.name.toLowerCase().endsWith(".heic") ||
        file.name.toLowerCase().endsWith(".heif"),
    );

    const newItems = validFiles.map((file) => ({
      id: `cg-${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      file,
      name: file.name,
      originalSize: file.size,
      previewUrl: URL.createObjectURL(file),
      convertedBlob: null,
      convertedUrl: null,
      convertedSize: null,
      reductionPercent: null,
      outputMime: null,
      usedQuality: null,
      dimensions: null,
      underLimit: null,
      status: "idle",
      errorMessage: null,
    }));

    setQueue((prev) => {
      const updated = [...prev, ...newItems];
      return updated;
    });

    if (newItems.length > 0) {
      setSelectedId((prev) => prev || newItems[0].id);
    }
  }, []);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addFilesToQueue(e.dataTransfer.files);
    }
  };

  const processItem = async (itemId) => {
    const targetItem = queueRef.current.find((i) => i.id === itemId);
    if (!targetItem) return;

    setQueue((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, status: "converting", errorMessage: null }
          : item,
      ),
    );

    try {
      const limitBytes = getMaxFileSizeBytes();
      const result = await convertAndOptimizeImage(targetItem.file, {
        outputMime,
        quality: parseFloat(quality),
        customWidth: targetSize.width,
        customHeight: targetSize.height,
        fitMode,
        focalX,
        focalY,
        zoom,
        padBackground,
        preventSizeIncrease: false, // Allow format/dimension normalization while enforcing size limit
        maxFileSizeBytes: limitBytes ? Math.floor(limitBytes * 0.975) : null,
      });

      const convertedUrl = URL.createObjectURL(result.blob);
      const reduction =
        ((targetItem.originalSize - result.blob.size) /
          targetItem.originalSize) *
        100;

      setQueue((prev) =>
        prev.map((item) => {
          if (item.id !== itemId) return item;
          if (item.convertedUrl) URL.revokeObjectURL(item.convertedUrl);
          return {
            ...item,
            status: "completed",
            convertedBlob: result.blob,
            convertedUrl,
            convertedSize: result.blob.size,
            reductionPercent: Math.round(reduction * 10) / 10,
            outputMime: result.outputMime,
            usedQuality: result.usedQuality,
            dimensions: { width: result.width, height: result.height },
            limitBytes,
            underLimit: limitBytes ? result.blob.size <= limitBytes : true,
          };
        }),
      );
    } catch (err) {
      setQueue((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                status: "error",
                errorMessage: err.message || "Optimization failed.",
              }
            : item,
        ),
      );
    }
  };

  const processAll = async () => {
    setIsProcessingAll(true);
    for (const item of queueRef.current) {
      await processItem(item.id);
    }
    setIsProcessingAll(false);
  };

  const buildDownloadName = (item) => {
    const ext = MIME_TO_EXT[item.outputMime || outputMime] || "webp";
    const baseName =
      item.name.substring(0, item.name.lastIndexOf(".")) || item.name;
    const dims = item.dimensions
      ? `${item.dimensions.width}x${item.dimensions.height}`
      : `${targetSize.width}x${targetSize.height}`;
    return `cartgalaxy-${categoryId}-${dims}-${baseName}.${ext}`;
  };

  const downloadSingle = (item) => {
    if (!item.convertedBlob) return;
    saveAs(item.convertedBlob, buildDownloadName(item));
  };

  const downloadZip = async () => {
    const completed = queue.filter(
      (i) => i.status === "completed" && i.convertedBlob,
    );
    if (!completed.length) return;

    const zip = new JSZip();
    completed.forEach((item) => {
      zip.file(buildDownloadName(item), item.convertedBlob);
    });
    const content = await zip.generateAsync({ type: "blob" });
    saveAs(content, `cartgalaxy_${categoryId}_assets_${Date.now()}.zip`);
  };

  const removeItem = (id) => {
    setQueue((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      if (target?.convertedUrl) URL.revokeObjectURL(target.convertedUrl);
      const next = prev.filter((i) => i.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id || null);
      }
      return next;
    });
  };

  const clearQueue = () => {
    queue.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      if (item.convertedUrl) URL.revokeObjectURL(item.convertedUrl);
    });
    setQueue([]);
    setSelectedId(null);
  };

  const resetAll = () => {
    clearQueue();
    setCategoryId("product");
    setSizeIndex(0);
    setOutputMime("image/webp");
    setQuality(0.85);
    setFitMode("contain");
    setPadBackground("#FFFFFF");
    setFocalX(0.5);
    setFocalY(0.5);
    setZoom(1);
    setSizeLimitPreset("2");
    setCustomLimitMb("2");
    setPreviewMode("desktop");
  };

  const selectedItem = queue.find((i) => i.id === selectedId) || queue[0] || null;

  return (
    <div className="space-y-8">
      {/* Category Selector Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Object.values(CARTGALAXY_CATEGORIES).map((cat) => {
          const Icon = cat.icon;
          const active = categoryId === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryChange(cat.id)}
              className={`text-left p-4 sm:p-5 rounded-2xl border transition flex flex-col gap-2 min-w-0 ${
                active
                  ? "bg-violet-950/40 border-violet-500 ring-1 ring-violet-500/50 shadow-lg"
                  : "bg-slate-900 border-slate-800 hover:border-slate-700"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold text-white">
                  <Icon
                    className={`w-5 h-5 ${active ? "text-violet-400" : "text-slate-400"}`}
                  />
                  {cat.label}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    active
                      ? "bg-violet-500/20 text-violet-300 border border-violet-500/40"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {cat.aspectLabel}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Recommended:{" "}
                <span className="text-slate-200 font-medium">
                  {cat.sizes[0].width} × {cat.sizes[0].height} px
                </span>
              </p>
              <p className="text-[11px] text-slate-500">{cat.note}</p>
            </button>
          );
        })}
      </section>

      {/* Settings & Crop Controls */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-900 border border-slate-800 optimizer-card rounded-2xl shadow-xl">
        {/* Left: Output & Fit Options */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 min-w-0 truncate">
              <Store className="w-4 h-4 text-violet-400 flex-shrink-0" />
              <span className="truncate">{category.label} Settings</span>
            </h2>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="text-[11px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded-full whitespace-nowrap">
                {activeLimitBytes ? `Limit: < ${formatBytes(activeLimitBytes)}` : "No Size Limit"}
              </span>
              <button
                type="button"
                onClick={resetAll}
                className="text-xs text-slate-400 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 px-2.5 py-1 rounded-lg transition flex items-center gap-1 whitespace-nowrap"
                title="Reset all CartGalaxy settings and clear queue"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Target Dimensions */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Target Dimensions ({category.aspectLabel})
            </label>
            <CustomSelect
              value={sizeIndex}
              onChange={(val) => setSizeIndex(parseInt(val, 10))}
              options={category.sizes.map((s, idx) => ({
                value: idx,
                label: s.label,
              }))}
              accent="violet"
              ariaLabel="Target Dimensions"
            />
          </div>

          {/* Output Format */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Output Format
            </label>
            <CustomSelect
              value={outputMime}
              onChange={(val) => setOutputMime(val)}
              options={OUTPUT_FORMATS.map((f) => ({
                value: f.mime,
                label: f.label,
              }))}
              accent="violet"
              ariaLabel="Output Format"
            />
          </div>

          {/* Proportion Mode (No Stretching) */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Proportion Handling (No Stretching)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFitMode("cover")}
                className={`px-3 py-2 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition ${
                  fitMode === "cover"
                    ? "bg-violet-500/20 border-violet-500 text-violet-200"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                <Crop className="w-3.5 h-3.5" /> Crop to Fill
              </button>
              <button
                type="button"
                onClick={() => setFitMode("contain")}
                className={`px-3 py-2 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition ${
                  fitMode === "contain"
                    ? "bg-violet-500/20 border-violet-500 text-violet-200"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                <Maximize className="w-3.5 h-3.5" /> Fit &amp; Pad
              </button>
            </div>
          </div>

          {/* Focal Point / Pad Controls */}
          {fitMode === "cover" ? (
            <div className="space-y-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
              <div className="flex justify-between items-center text-xs text-slate-400">
                <span>Horizontal Focal Point</span>
                <span>{Math.round(focalX * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={focalX}
                onChange={(e) => setFocalX(parseFloat(e.target.value))}
                className="w-full accent-violet-400"
              />
              <div className="flex justify-between items-center text-xs text-slate-400">
                <span>Vertical Focal Point</span>
                <span>{Math.round(focalY * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={focalY}
                onChange={(e) => setFocalY(parseFloat(e.target.value))}
                className="w-full accent-violet-400"
              />
              <div className="flex justify-between items-center text-xs text-slate-400">
                <span className="flex items-center gap-1">
                  <ZoomIn className="w-3.5 h-3.5" /> Crop Zoom
                </span>
                <span>{zoom.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min="1"
                max="2.5"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-full accent-violet-400"
              />
            </div>
          ) : (
            <div className="space-y-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
              <label className="text-xs font-medium text-slate-400 block">
                Padding Background
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { label: "Pure White", value: "#FFFFFF" },
                  { label: "Slate Dark", value: "#0F172A" },
                  ...(outputMime === "image/webp" ||
                  outputMime === "image/png" ||
                  outputMime === "image/avif"
                    ? [{ label: "Transparent", value: "transparent" }]
                    : []),
                ].map((bg) => (
                  <button
                    key={bg.value}
                    type="button"
                    onClick={() => setPadBackground(bg.value)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs border transition ${
                      padBackground === bg.value
                        ? "border-violet-500 bg-violet-500/20 text-violet-200"
                        : "border-slate-800 bg-slate-900 text-slate-400"
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quality Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Target Quality: {Math.round(quality * 100)}%
              </label>
              <span className="text-[11px] text-slate-500">
                {outputMime === "image/png" || outputMime === "image/bmp"
                  ? "N/A (Lossless)"
                  : activeLimitBytes
                    ? `Auto-scales down if > ${formatBytes(activeLimitBytes)}`
                    : "Fixed target quality"}
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="0.95"
              step="0.01"
              disabled={outputMime === "image/png" || outputMime === "image/bmp"}
              value={quality}
              onChange={(e) => setQuality(parseFloat(e.target.value))}
              className="w-full accent-violet-400 disabled:opacity-40"
            />
          </div>

          {/* Max File Size Limit */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Max File Size Limit (Default &lt; 2 MB)
            </label>
            <div className="flex gap-2 min-w-0">
              <CustomSelect
                value={sizeLimitPreset}
                onChange={(val) => setSizeLimitPreset(val)}
                options={SIZE_LIMIT_PRESETS.map((p) => ({
                  value: p.value,
                  label:
                    p.value === "2" ? "< 2 MB (CartGalaxy Default)" : p.label,
                }))}
                accent="violet"
                ariaLabel="Max File Size Limit"
              />
              {sizeLimitPreset === "custom" && (
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  placeholder="MB"
                  value={customLimitMb}
                  onChange={(e) => setCustomLimitMb(e.target.value)}
                  className="w-24 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              )}
            </div>
          </div>
        </div>

        {/* Right: Live Aspect & Banner Mobile Safe-Zone Crop Preview */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">
                Live Crop &amp; Proportion Preview
              </h3>
              <p className="text-xs text-slate-500">
                {categoryId === "banner"
                  ? "Preview how your 3:1 banner appears on Desktop vs. Mobile screens."
                  : `Previewing ${category.aspectLabel} (${targetSize.width}×${targetSize.height} px)`}
              </p>
            </div>

            {categoryId === "banner" && (
              <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewMode("desktop")}
                  className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 transition ${
                    previewMode === "desktop"
                      ? "bg-violet-600 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" /> Desktop (3:1)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("mobile")}
                  className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 transition ${
                    previewMode === "mobile"
                      ? "bg-violet-600 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" /> Mobile Crop
                </button>
              </div>
            )}
          </div>

          {/* Preview Frame */}
          <div className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-4 flex items-center justify-center min-h-[240px]">
            {selectedItem ? (
              <div className="w-full flex flex-col items-center gap-3">
                <div
                  className={`relative overflow-hidden border border-slate-700 shadow-inner ${
                    categoryId === "avatar" ? "rounded-full" : "rounded-xl"
                  }`}
                  style={{
                    width:
                      categoryId === "banner"
                        ? previewMode === "mobile"
                          ? "min(280px, 75%)"
                          : "100%"
                        : "min(240px, 100%)",
                    aspectRatio:
                      categoryId === "banner"
                        ? previewMode === "mobile"
                          ? "16 / 9"
                          : "3 / 1"
                        : "1 / 1",
                    backgroundColor:
                      fitMode === "contain" && padBackground !== "transparent"
                        ? padBackground
                        : "#020617",
                  }}
                >
                  <img
                    src={selectedItem.previewUrl}
                    alt={selectedItem.name}
                    className="w-full h-full"
                    style={{
                      objectFit: fitMode === "cover" ? "cover" : "contain",
                      objectPosition: `${focalX * 100}% ${focalY * 100}%`,
                      transform:
                        fitMode === "cover" ? `scale(${zoom})` : undefined,
                      transformOrigin: `${focalX * 100}% ${focalY * 100}%`,
                    }}
                  />

                  {/* Mobile Safe-Zone Overlay on Desktop Banner */}
                  {categoryId === "banner" && previewMode === "desktop" && (
                    <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[55%] border-2 border-dashed border-amber-400/80 bg-amber-400/5 pointer-events-none flex items-end justify-center pb-1.5">
                      <span className="text-[10px] font-medium bg-slate-950/80 text-amber-300 px-2 py-0.5 rounded">
                        Mobile Safe Zone
                      </span>
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-400 truncate max-w-full">
                  Previewing: <span className="text-slate-200">{selectedItem.name}</span>
                  {selectedItem.convertedSize !== null && (
                    <span
                      className={`ml-2 ${
                        selectedItem.limitBytes && !selectedItem.underLimit
                          ? "text-amber-400"
                          : "text-emerald-400"
                      }`}
                    >
                      (Optimized: {formatBytes(selectedItem.convertedSize)})
                    </span>
                  )}
                </p>
              </div>
            ) : (
              <div className="text-center text-slate-500 text-xs space-y-1">
                <p>Upload an image below to preview proportions &amp; safe zones.</p>
                <p className="text-slate-600">
                  Target: {targetSize.width} × {targetSize.height} px •{" "}
                  {category.aspectLabel}
                </p>
              </div>
            )}
          </div>

          {/* Action Bar */}
          {queue.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={clearQueue}
                className="px-3 py-2 text-xs text-slate-400 hover:text-white transition flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" /> Clear Queue
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={downloadZip}
                  disabled={!queue.some((i) => i.status === "completed")}
                  className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-xs font-medium transition flex items-center gap-2 border border-slate-700"
                >
                  <Archive className="w-4 h-4 text-violet-400" /> Download ZIP
                </button>
                <button
                  type="button"
                  onClick={processAll}
                  disabled={isProcessingAll}
                  className="bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-slate-950 px-5 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-2"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isProcessingAll ? "animate-spin" : ""}`}
                  />
                  Optimize for CartGalaxy
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Upload Dropzone */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer transition ${
          isDragging
            ? "border-violet-400 bg-violet-950/20"
            : "border-slate-800 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-900"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.heic,.heif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              addFilesToQueue(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <UploadCloud className="w-10 h-10 text-violet-400 mb-2.5" />
        <p className="text-sm font-medium text-slate-200">
          Upload {category.label} images for CartGalaxy
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Auto-resizes to {targetSize.width}×{targetSize.height} ({category.aspectLabel})
          {activeLimitBytes ? ` & keeps size under ${formatBytes(activeLimitBytes)}` : ""}
        </p>
      </section>

      {/* CartGalaxy Queue */}
      {queue.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            CartGalaxy Queue ({queue.length}) — Click any row to preview crop
          </h3>

          <div className="space-y-2">
            {queue.map((item) => {
              const isSelected = selectedItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`cursor-pointer bg-slate-900 border rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition ${
                    isSelected
                      ? "border-violet-500/70 bg-violet-950/10"
                      : "border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0 w-full sm:flex-1">
                    <img
                      src={item.convertedUrl || item.previewUrl}
                      alt={item.name}
                      className="w-12 h-12 rounded-lg object-cover bg-slate-950 flex-shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-200 truncate">
                        {item.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
                        <span>Original: {formatBytes(item.originalSize)}</span>
                        {item.convertedSize !== null && (
                          <>
                            <span>•</span>
                            <span className="text-slate-200 font-medium">
                              Optimized: {formatBytes(item.convertedSize)}
                            </span>
                          </>
                        )}
                        {item.dimensions && (
                          <>
                            <span>•</span>
                            <span>
                              {item.dimensions.width}×{item.dimensions.height} px
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto justify-end flex-shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {item.status === "completed" && (
                      <>
                        {item.limitBytes && (
                          <span
                            className={`text-xs px-2.5 py-1 rounded-full font-medium flex items-center gap-1 ${
                              item.underLimit
                                ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                                : "bg-amber-950 text-amber-400 border border-amber-800"
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {item.underLimit
                              ? `< ${formatBytes(item.limitBytes)} Ready`
                              : `> ${formatBytes(item.limitBytes)}`}
                          </span>
                        )}
                        <span
                          className={`text-xs px-2 py-1 rounded-full font-medium ${
                            item.reductionPercent >= 0
                              ? "bg-slate-800 text-emerald-400"
                              : "bg-slate-800 text-amber-400"
                          }`}
                        >
                          {item.reductionPercent >= 0
                            ? `-${item.reductionPercent}%`
                            : `+${Math.abs(item.reductionPercent)}%`}
                        </span>
                      </>
                    )}

                    {item.status === "error" && (
                      <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-rose-950 text-rose-400 border border-rose-800 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Failed
                      </span>
                    )}

                    {item.status === "completed" ? (
                      <button
                        type="button"
                        onClick={() => downloadSingle(item)}
                        className="bg-violet-500 hover:bg-violet-400 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 shadow-sm"
                        title="Download CartGalaxy asset"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => processItem(item.id)}
                        disabled={item.status === "converting"}
                        className="bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 border border-violet-500/40 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 disabled:opacity-50"
                        title="Optimize for CartGalaxy"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${item.status === "converting" ? "animate-spin" : ""}`}
                        />
                        <span>
                          {item.status === "converting" ? "Optimizing..." : "Optimize"}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 border border-slate-800 hover:border-rose-800/60 px-2.5 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5"
                      title="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
