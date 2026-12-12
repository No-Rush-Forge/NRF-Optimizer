import { useState, useRef, useCallback, useEffect } from "react";
import {
  UploadCloud,
  Download,
  Trash2,
  RefreshCw,
  Archive,
  Sliders,
  AlertCircle,
  Maximize2,
  ShieldCheck,
  RotateCcw,
  Crop,
  Maximize,
  ZoomIn,
  Sparkles,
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

const PLATFORM_PRESETS = [
  {
    id: "custom",
    label: "Original / Custom",
    sizes: [
      { id: "original", label: "Keep Original / Custom Dimensions", width: null, height: null, aspect: "Original" },
    ],
  },
  {
    id: "youtube",
    label: "YouTube",
    sizes: [
      { id: "yt-thumb", label: "Thumbnail — 1280 × 720 px (16:9)", width: 1280, height: 720, aspect: "16:9" },
      { id: "yt-banner", label: "Channel Banner — 2560 × 1440 px (16:9)", width: 2560, height: 1440, aspect: "16:9" },
      { id: "yt-shorts", label: "Shorts / Vertical — 1080 × 1920 px (9:16)", width: 1080, height: 1920, aspect: "9:16" },
      { id: "yt-avatar", label: "Profile Avatar — 800 × 800 px (1:1)", width: 800, height: 800, aspect: "1:1" },
    ],
  },
  {
    id: "instagram",
    label: "Instagram",
    sizes: [
      { id: "ig-square", label: "Square Post — 1080 × 1080 px (1:1)", width: 1080, height: 1080, aspect: "1:1" },
      { id: "ig-portrait", label: "Portrait Post — 1080 × 1350 px (4:5)", width: 1080, height: 1350, aspect: "4:5" },
      { id: "ig-story", label: "Story / Reel — 1080 × 1920 px (9:16)", width: 1080, height: 1920, aspect: "9:16" },
      { id: "ig-landscape", label: "Landscape Post — 1080 × 566 px (1.91:1)", width: 1080, height: 566, aspect: "1.91:1" },
    ],
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    sizes: [
      { id: "li-post", label: "Feed Post — 1200 × 627 px (1.91:1)", width: 1200, height: 627, aspect: "1.91:1" },
      { id: "li-cover", label: "Personal Cover — 1584 × 396 px (4:1)", width: 1584, height: 396, aspect: "4:1" },
      { id: "li-company", label: "Company Banner — 1128 × 191 px (5.9:1)", width: 1128, height: 191, aspect: "5.9:1" },
      { id: "li-avatar", label: "Profile Photo — 400 × 400 px (1:1)", width: 400, height: 400, aspect: "1:1" },
    ],
  },
  {
    id: "picsart",
    label: "Picsart / Art",
    sizes: [
      { id: "pa-square", label: "Square Canvas — 2048 × 2048 px (1:1)", width: 2048, height: 2048, aspect: "1:1" },
      { id: "pa-portrait", label: "Portrait Edit — 1080 × 1350 px (4:5)", width: 1080, height: 1350, aspect: "4:5" },
      { id: "pa-hd", label: "HD Wallpaper — 1920 × 1080 px (16:9)", width: 1920, height: 1080, aspect: "16:9" },
      { id: "pa-4k", label: "4K UHD — 3840 × 2160 px (16:9)", width: 3840, height: 2160, aspect: "16:9" },
    ],
  },
  {
    id: "twitter",
    label: "X / Twitter",
    sizes: [
      { id: "x-post", label: "Post Image — 1600 × 900 px (16:9)", width: 1600, height: 900, aspect: "16:9" },
      { id: "x-header", label: "Header Banner — 1500 × 500 px (3:1)", width: 1500, height: 500, aspect: "3:1" },
      { id: "x-avatar", label: "Profile Avatar — 400 × 400 px (1:1)", width: 400, height: 400, aspect: "1:1" },
    ],
  },
  {
    id: "facebook",
    label: "Facebook",
    sizes: [
      { id: "fb-post", label: "Feed Post — 1200 × 630 px (1.91:1)", width: 1200, height: 630, aspect: "1.91:1" },
      { id: "fb-cover", label: "Page Cover — 820 × 312 px (2.63:1)", width: 820, height: 312, aspect: "2.63:1" },
      { id: "fb-story", label: "Story — 1080 × 1920 px (9:16)", width: 1080, height: 1920, aspect: "9:16" },
    ],
  },
  {
    id: "pinterest",
    label: "Pinterest",
    sizes: [
      { id: "pin-std", label: "Standard Pin — 1000 × 1500 px (2:3)", width: 1000, height: 1500, aspect: "2:3" },
      { id: "pin-square", label: "Square Pin — 1000 × 1000 px (1:1)", width: 1000, height: 1000, aspect: "1:1" },
    ],
  },
];

export default function ImageConverter() {
  const [queue, setQueue] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [platformId, setPlatformId] = useState("custom");
  const [presetSizeIndex, setPresetSizeIndex] = useState(0);

  const [globalFormat, setGlobalFormat] = useState("image/webp");
  const [quality, setQuality] = useState(0.82);
  const [maintainAspect, setMaintainAspect] = useState(true);
  const [targetWidth, setTargetWidth] = useState("");
  const [targetHeight, setTargetHeight] = useState("");

  const [fitMode, setFitMode] = useState("cover");
  const [padBackground, setPadBackground] = useState("#FFFFFF");
  const [focalX, setFocalX] = useState(0.5);
  const [focalY, setFocalY] = useState(0.5);
  const [zoom, setZoom] = useState(1);

  const [sizeLimitPreset, setSizeLimitPreset] = useState("none");
  const [customLimitMb, setCustomLimitMb] = useState("2");
  const [preventSizeIncrease, setPreventSizeIncrease] = useState(true);
  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);
  const queueRef = useRef(queue);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  // Revoke object URLs only on unmount to avoid revoking active previews during state updates
  useEffect(() => {
    return () => {
      queueRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        if (item.convertedUrl) URL.revokeObjectURL(item.convertedUrl);
      });
    };
  }, []);

  const currentPlatform =
    PLATFORM_PRESETS.find((p) => p.id === platformId) || PLATFORM_PRESETS[0];
  const activePresetSize =
    currentPlatform.sizes[presetSizeIndex] || currentPlatform.sizes[0];
  const isPresetMode = platformId !== "custom";

  const handlePlatformChange = (nextPlatformId) => {
    setPlatformId(nextPlatformId);
    setPresetSizeIndex(0);
    setFocalX(0.5);
    setFocalY(0.5);
    setZoom(1);
  };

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

  const addFilesToQueue = useCallback((files) => {
    const validFiles = Array.from(files).filter(
      (file) =>
        file.type.startsWith("image/") ||
        file.name.toLowerCase().endsWith(".heic") ||
        file.name.toLowerCase().endsWith(".heif"),
    );

    const newQueueItems = validFiles.map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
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
      keptOriginal: false,
      limitBytes: null,
      underLimit: null,
      dimensions: null,
      status: "idle",
      errorMessage: null,
    }));

    setQueue((prev) => [...prev, ...newQueueItems]);
    if (newQueueItems.length > 0) {
      setSelectedId((prev) => prev || newQueueItems[0].id);
    }
  }, []);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addFilesToQueue(e.dataTransfer.files);
    }
  };

  const processQueueItem = async (itemId) => {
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
        outputMime: globalFormat,
        quality: parseFloat(quality),
        customWidth: isPresetMode
          ? activePresetSize.width
          : targetWidth
            ? parseInt(targetWidth, 10)
            : null,
        customHeight: isPresetMode
          ? activePresetSize.height
          : targetHeight
            ? parseInt(targetHeight, 10)
            : null,
        maintainAspectRatio: maintainAspect,
        fitMode: isPresetMode ? fitMode : "default",
        focalX,
        focalY,
        zoom,
        padBackground,
        preventSizeIncrease: isPresetMode ? false : preventSizeIncrease,
        maxFileSizeBytes: limitBytes ? Math.floor(limitBytes * 0.98) : null,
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
            keptOriginal: result.keptOriginal,
            limitBytes,
            underLimit: limitBytes ? result.blob.size <= limitBytes : null,
            dimensions: { width: result.width, height: result.height },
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
                errorMessage: err.message || "Conversion failed.",
              }
            : item,
        ),
      );
    }
  };

  const processAll = async () => {
    setIsProcessingAll(true);
    const itemsToProcess = queueRef.current.some((i) => i.status !== "completed")
      ? queueRef.current.filter((i) => i.status !== "completed")
      : queueRef.current;

    for (const item of itemsToProcess) {
      await processQueueItem(item.id);
    }
    setIsProcessingAll(false);
  };

  const getFileExtension = (item) => {
    const mime = item.outputMime || globalFormat;
    if (MIME_TO_EXT[mime]) return MIME_TO_EXT[mime];
    const parts = item.name.split(".");
    return parts.length > 1 ? parts.pop().toLowerCase() : "img";
  };

  const downloadSingle = (item) => {
    if (!item.convertedBlob) return;
    const ext = getFileExtension(item);
    const baseName =
      item.name.substring(0, item.name.lastIndexOf(".")) || item.name;
    const suffix = isPresetMode ? `-${activePresetSize.id}` : "";
    saveAs(item.convertedBlob, `${baseName}${suffix}.${ext}`);
  };

  const downloadZip = async () => {
    const completedItems = queue.filter(
      (i) => i.status === "completed" && i.convertedBlob,
    );
    if (!completedItems.length) return;

    const zip = new JSZip();
    completedItems.forEach((item) => {
      const ext = getFileExtension(item);
      const baseName =
        item.name.substring(0, item.name.lastIndexOf(".")) || item.name;
      const suffix = isPresetMode ? `-${activePresetSize.id}` : "";
      zip.file(`${baseName}${suffix}.${ext}`, item.convertedBlob);
    });

    const content = await zip.generateAsync({ type: "blob" });
    saveAs(content, `optimized_images_${Date.now()}.zip`);
  };

  const removeItem = (id) => {
    setQueue((prev) => {
      const item = prev.find((i) => i.id === id);
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      if (item?.convertedUrl) URL.revokeObjectURL(item.convertedUrl);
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
    setPlatformId("custom");
    setPresetSizeIndex(0);
    setGlobalFormat("image/webp");
    setQuality(0.82);
    setMaintainAspect(true);
    setTargetWidth("");
    setTargetHeight("");
    setFitMode("cover");
    setPadBackground("#FFFFFF");
    setFocalX(0.5);
    setFocalY(0.5);
    setZoom(1);
    setSizeLimitPreset("none");
    setCustomLimitMb("2");
    setPreventSizeIncrease(true);
  };

  const allCompleted =
    queue.length > 0 && queue.every((i) => i.status === "completed");
  const selectedItem = queue.find((i) => i.id === selectedId) || queue[0] || null;

  const previewAspectRatio = isPresetMode
    ? `${activePresetSize.width} / ${activePresetSize.height}`
    : targetWidth && targetHeight && !maintainAspect
      ? `${targetWidth} / ${targetHeight}`
      : undefined;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Social Media & Platform Size Presets */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            Platform &amp; Social Media Size Presets
          </span>
          {isPresetMode && (
            <span className="text-xs text-cyan-400 font-medium">
              {currentPlatform.label}: {activePresetSize.width} × {activePresetSize.height} px ({activePresetSize.aspect})
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {PLATFORM_PRESETS.map((p) => {
            const active = platformId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePlatformChange(p.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition ${
                  active
                    ? "bg-cyan-500/20 border-cyan-500 text-cyan-300 shadow-sm"
                    : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2-Column Settings & Live Preview Card (Matching CartGalaxy Layout) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-900 border border-slate-800 optimizer-card rounded-2xl shadow-xl">
        {/* Left: Controls */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 min-w-0 truncate">
              <Sliders className="w-4 h-4 text-cyan-400 flex-shrink-0" />
              <span className="truncate">{currentPlatform.label} Settings</span>
            </h2>
            <div className="flex items-center gap-2 flex-shrink-0">
              {activeLimitBytes && (
                <span className="text-[11px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded-full whitespace-nowrap">
                  Limit: &lt; {formatBytes(activeLimitBytes)}
                </span>
              )}
              <button
                type="button"
                onClick={resetAll}
                className="text-xs text-slate-400 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 px-2.5 py-1 rounded-lg transition flex items-center gap-1 whitespace-nowrap"
                title="Reset all settings and clear queue"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Dimensions / Platform Size */}
          {isPresetMode ? (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {currentPlatform.label} Size Preset
              </label>
              <CustomSelect
                value={presetSizeIndex}
                onChange={(val) => setPresetSizeIndex(parseInt(val, 10))}
                options={currentPlatform.sizes.map((s, idx) => ({
                  value: idx,
                  label: s.label,
                }))}
                accent="cyan"
                ariaLabel={`${currentPlatform.label} Size Preset`}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Maximize2 className="w-3.5 h-3.5" /> Max Dimensions (px)
                </label>
                <label className="text-xs text-slate-400 flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintainAspect}
                    onChange={(e) => setMaintainAspect(e.target.checked)}
                    className="rounded bg-slate-950 border-slate-800 text-cyan-500 focus:ring-0"
                  />
                  Keep Aspect
                </label>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  placeholder="Width"
                  value={targetWidth}
                  onChange={(e) => setTargetWidth(e.target.value)}
                  className="w-1/2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <input
                  type="number"
                  placeholder="Height"
                  value={targetHeight}
                  onChange={(e) => setTargetHeight(e.target.value)}
                  className="w-1/2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
            </div>
          )}

          {/* Output Format */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Output Format
            </label>
            <CustomSelect
              value={globalFormat}
              onChange={(val) => setGlobalFormat(val)}
              options={OUTPUT_FORMATS.map((f) => ({
                value: f.mime,
                label: f.label,
              }))}
              accent="cyan"
              ariaLabel="Output Format"
            />
            {!isPresetMode && (
              <label className="flex items-center gap-2 text-xs text-slate-400 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preventSizeIncrease}
                  onChange={(e) => setPreventSizeIncrease(e.target.checked)}
                  className="rounded bg-slate-950 border-slate-700 text-cyan-500 focus:ring-0"
                />
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                <span>Smart size guard (prevent file inflation)</span>
              </label>
            )}
          </div>

          {/* Proportion Handling when a Platform Preset is active */}
          {isPresetMode && (
            <>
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
                        ? "bg-cyan-500/20 border-cyan-500 text-cyan-300"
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
                        ? "bg-cyan-500/20 border-cyan-500 text-cyan-300"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Maximize className="w-3.5 h-3.5" /> Fit &amp; Pad
                  </button>
                </div>
              </div>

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
                    className="w-full accent-cyan-400"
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
                    className="w-full accent-cyan-400"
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
                    className="w-full accent-cyan-400"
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
                      ...(globalFormat === "image/webp" ||
                      globalFormat === "image/png" ||
                      globalFormat === "image/avif"
                        ? [{ label: "Transparent", value: "transparent" }]
                        : []),
                    ].map((bg) => (
                      <button
                        key={bg.value}
                        type="button"
                        onClick={() => setPadBackground(bg.value)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs border transition ${
                          padBackground === bg.value
                            ? "border-cyan-500 bg-cyan-500/20 text-cyan-300"
                            : "border-slate-800 bg-slate-900 text-slate-400"
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Target Quality */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap justify-between items-center gap-1">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Target Quality: {Math.round(quality * 100)}%
              </label>
              <span className="text-[11px] text-slate-500">
                {globalFormat === "image/png" || globalFormat === "image/bmp"
                  ? "N/A (Lossless)"
                  : activeLimitBytes
                    ? `Auto-scales down if > ${formatBytes(activeLimitBytes)}`
                    : quality >= 0.88
                      ? "Near Lossless"
                      : quality >= 0.78
                        ? "Visual Lossless"
                        : "High Compression"}
              </span>
            </div>
            <input
              type="range"
              min="0.4"
              max="1.0"
              step="0.01"
              disabled={
                globalFormat === "image/png" || globalFormat === "image/bmp"
              }
              value={quality}
              onChange={(e) => setQuality(parseFloat(e.target.value))}
              className="w-full accent-cyan-400 disabled:opacity-40 cursor-pointer"
            />
          </div>

          {/* Max File Size Limit */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Max File Size Limit
            </label>
            <div className="flex gap-2 min-w-0">
              <CustomSelect
                value={sizeLimitPreset}
                onChange={(val) => setSizeLimitPreset(val)}
                options={SIZE_LIMIT_PRESETS.map((p) => ({
                  value: p.value,
                  label: p.label,
                }))}
                accent="cyan"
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
                  className="w-24 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              )}
            </div>
          </div>
        </div>

        {/* Right: Live Preview & Action Bar */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-4 min-w-0">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">
              Live Output &amp; Proportion Preview
            </h3>
            <p className="text-xs text-slate-500">
              {isPresetMode
                ? `Previewing ${currentPlatform.label}: ${activePresetSize.width} × ${activePresetSize.height} px (${activePresetSize.aspect})`
                : "Previewing original proportions (or custom max dimensions)."}
            </p>
          </div>

          {/* Preview Frame */}
          <div className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-4 flex items-center justify-center min-h-[260px]">
            {selectedItem ? (
              <div className="w-full flex flex-col items-center gap-3">
                <div
                  className="relative overflow-hidden border border-slate-700 rounded-xl shadow-inner max-h-[300px] flex items-center justify-center"
                  style={{
                    width: isPresetMode
                      ? activePresetSize.width >= activePresetSize.height
                        ? "100%"
                        : "min(220px, 100%)"
                      : "100%",
                    aspectRatio: previewAspectRatio,
                    backgroundColor:
                      isPresetMode &&
                      fitMode === "contain" &&
                      padBackground !== "transparent"
                        ? padBackground
                        : "#020617",
                  }}
                >
                  <img
                    src={
                      isPresetMode
                        ? selectedItem.previewUrl
                        : selectedItem.convertedUrl || selectedItem.previewUrl
                    }
                    alt={selectedItem.name}
                    className={
                      isPresetMode
                        ? "w-full h-full"
                        : "max-h-[280px] max-w-full object-contain"
                    }
                    style={
                      isPresetMode
                        ? {
                            objectFit: fitMode === "cover" ? "cover" : "contain",
                            objectPosition: `${focalX * 100}% ${focalY * 100}%`,
                            transform:
                              fitMode === "cover" ? `scale(${zoom})` : undefined,
                            transformOrigin: `${focalX * 100}% ${focalY * 100}%`,
                          }
                        : undefined
                    }
                  />
                </div>

                <p className="text-xs text-slate-400 truncate max-w-full">
                  Previewing:{" "}
                  <span className="text-slate-200">{selectedItem.name}</span>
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
                <p>Upload an image below to preview output &amp; dimensions.</p>
                <p className="text-slate-600">
                  {isPresetMode
                    ? `Target: ${activePresetSize.width} × ${activePresetSize.height} px • ${activePresetSize.aspect}`
                    : "Supports WEBP, AVIF, JPEG, PNG, BMP"}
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

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={downloadZip}
                  disabled={!queue.some((i) => i.status === "completed")}
                  className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-xs font-medium transition flex items-center gap-2 border border-slate-700"
                >
                  <Archive className="w-4 h-4 text-cyan-400" /> Download ZIP
                </button>
                <button
                  type="button"
                  onClick={processAll}
                  disabled={isProcessingAll}
                  className="bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 px-5 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-2"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isProcessingAll ? "animate-spin" : ""}`}
                  />
                  {allCompleted ? "Re-process All" : "Process All"}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Upload Zone */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 flex flex-col items-center justify-center cursor-pointer transition ${
          isDragging
            ? "border-cyan-400 bg-cyan-950/20"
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
        <UploadCloud className="w-10 h-10 text-cyan-400 mb-2.5" />
        <p className="text-sm sm:text-base font-medium text-slate-200 text-center">
          Click to upload or drag &amp; drop images
        </p>
        <p className="text-xs text-slate-500 mt-1 text-center">
          PNG, JPEG, WEBP, SVG, BMP, GIF, AVIF, HEIC
        </p>
      </section>

      {/* Queue List */}
      {queue.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Conversion Queue ({queue.length}) — Click any row to preview
          </h2>

          <div className="space-y-2">
            {queue.map((item) => {
              const isSelected = selectedItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`cursor-pointer bg-slate-900 border rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition ${
                    isSelected
                      ? "border-cyan-500/70 bg-cyan-950/10"
                      : "border-slate-800 hover:border-slate-700"
                  }`}
                >
                  {/* File Metadata */}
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
                            <span className="text-slate-300 font-medium">
                              New: {formatBytes(item.convertedSize)}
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
                        {item.keptOriginal && (
                          <span className="text-cyan-400">
                            (Original already optimal)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions & Status */}
                  <div
                    className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto justify-end flex-shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {item.status === "completed" && item.limitBytes && (
                      <span
                        className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                          item.underLimit
                            ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                            : "bg-amber-950 text-amber-400 border border-amber-800"
                        }`}
                      >
                        {item.underLimit
                          ? `< ${formatBytes(item.limitBytes)}`
                          : `> ${formatBytes(item.limitBytes)}`}
                      </span>
                    )}

                    {item.status === "completed" && (
                      <span
                        className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                          item.reductionPercent >= 0
                            ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                            : "bg-amber-950 text-amber-400 border border-amber-800"
                        }`}
                      >
                        {item.reductionPercent >= 0
                          ? `-${item.reductionPercent}%`
                          : `+${Math.abs(item.reductionPercent)}%`}
                      </span>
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
                        className="bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 shadow-sm"
                        title="Download optimized image"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => processQueueItem(item.id)}
                        disabled={item.status === "converting"}
                        className="bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 disabled:opacity-50"
                        title="Convert & optimize this image"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${item.status === "converting" ? "animate-spin" : ""}`}
                        />
                        <span>
                          {item.status === "converting" ? "Converting..." : "Convert"}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 border border-slate-800 hover:border-rose-800/60 px-2.5 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5"
                      title="Remove file"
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
