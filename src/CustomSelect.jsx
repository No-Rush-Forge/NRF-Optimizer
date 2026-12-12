import { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";

/**
 * Custom accessible dark-themed dropdown that renders consistently across all OS/browsers
 * without native white-background option popups or clipping.
 */
export default function CustomSelect({
  value,
  onChange,
  options,
  accent = "cyan", // 'cyan' | 'violet'
  className = "",
  ariaLabel,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const selectedOption =
    options.find((opt) => String(opt.value) === String(value)) || options[0];

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const ringClass =
    accent === "violet"
      ? "focus:ring-violet-500 border-violet-500/70"
      : "focus:ring-cyan-500 border-cyan-500/70";

  const activeItemClass =
    accent === "violet"
      ? "bg-violet-500/15 text-violet-300"
      : "bg-cyan-500/15 text-cyan-300";

  const checkClass = accent === "violet" ? "text-violet-400" : "text-cyan-400";

  return (
    <div ref={containerRef} className={`relative min-w-0 w-full ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full bg-slate-950 border rounded-lg px-3 py-2 text-sm text-slate-200 flex items-center justify-between gap-2 transition focus:outline-none focus:ring-2 ${
          isOpen
            ? ringClass
            : `border-slate-800 hover:border-slate-700 ${accent === "violet" ? "focus:ring-violet-500" : "focus:ring-cyan-500"}`
        }`}
      >
        <span className="truncate text-left">{selectedOption?.label}</span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 z-50 bg-slate-950 border border-slate-700 rounded-xl shadow-2xl py-1 max-h-60 overflow-y-auto"
        >
          {options.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 transition ${
                    isSelected
                      ? activeItemClass
                      : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check className={`w-4 h-4 flex-shrink-0 ${checkClass}`} />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
