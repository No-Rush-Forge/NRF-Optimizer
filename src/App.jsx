import { useState, useEffect } from "react";
import { FileImage, Store, Sun, Moon } from "lucide-react";
import ImageConverter from "./imageConverter";
import CartGalaxyTab from "./CartGalaxyTab";

const BASE_PATH = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");

const TAB_ROUTES = {
  optimizer: {
    path: `${BASE_PATH}/`,
    title: "NRF-Compressor — Free Client-Side Image Compressor, Converter & Social Resizer",
  },
  cartgalaxy: {
    path: `${BASE_PATH}/cartgalaxy`,
    title: "CartGalaxy Store — NRF-Compressor",
  },
};

function getTabFromPath(pathname) {
  const relative = BASE_PATH && pathname.startsWith(BASE_PATH)
    ? pathname.slice(BASE_PATH.length)
    : pathname;
  const normalized = relative.replace(/\/+$/, "").toLowerCase();
  return normalized === "/cartgalaxy" ? "cartgalaxy" : "optimizer";
}

function App() {
  const [activeTab, setActiveTab] = useState(() =>
    getTabFromPath(window.location.pathname)
  );
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("optimizer-theme") || "dark";
    } catch {
      return "dark";
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "light") {
      root.classList.add("light");
    } else {
      root.classList.remove("light");
    }
    try {
      localStorage.setItem("optimizer-theme", theme);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [theme]);

  useEffect(() => {
    const handlePopState = () => {
      setActiveTab(getTabFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    document.title = TAB_ROUTES[activeTab].title;
  }, [activeTab]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    const targetPath = TAB_ROUTES[tab].path;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ tab }, "", targetPath);
    }
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-950 text-slate-100 optimizer-shell font-sans antialiased">
      <div className="max-w-6xl mx-auto space-y-6 sm:space-y-8">
        {/* Header & Tab Navigation */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-5 sm:pb-6">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <img
                src="/favicon.svg"
                alt="NRF-Compressor logo"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex-shrink-0 shadow-sm"
              />
              <span className="truncate">NRF-Compressor</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Zero backend round-trips. Local multi-format canvas compression,
              conversion &amp; CartGalaxy store asset prep.
            </p>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto self-start lg:self-auto flex-shrink-0">
            <nav
              className="flex-1 sm:flex-initial flex bg-slate-900 border border-slate-800 p-1 rounded-xl"
              aria-label="Optimizer modes"
            >
              <button
                type="button"
                onClick={() => handleTabChange("optimizer")}
                className={`flex-1 sm:flex-initial justify-center px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition flex items-center gap-2 whitespace-nowrap ${
                  activeTab === "optimizer"
                    ? "bg-cyan-500 text-slate-950 shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <FileImage className="w-4 h-4 flex-shrink-0" />
                <span>Image Optimizer</span>
              </button>
              <button
                type="button"
                onClick={() => handleTabChange("cartgalaxy")}
                className={`flex-1 sm:flex-initial justify-center px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition flex items-center gap-2 whitespace-nowrap ${
                  activeTab === "cartgalaxy"
                    ? "bg-violet-500 text-slate-950 shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Store className="w-4 h-4 flex-shrink-0" />
                <span>CartGalaxy Store</span>
              </button>
            </nav>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition flex items-center gap-1.5 text-xs sm:text-sm font-medium flex-shrink-0"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-slate-700" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Active Tab Content */}
        {activeTab === "optimizer" ? <ImageConverter /> : <CartGalaxyTab />}
      </div>
    </div>
  );
}

export default App;
