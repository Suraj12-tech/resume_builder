import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Crown,
  Minus,
  Palette,
  Plus,
  Search,
  X,
} from "lucide-react";
import { DUMMY_RESUME_DATA, resumeTemplates, themeColorPalette } from "../../utils/data";
import TemplateCard from "../../components/Cards/TemplateCard";
import RenderResume from "../../components/ResumeTemplates/RenderResume";
import { UserContext } from "../../context/userContext";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import toast from "react-hot-toast";
import paymentService from "../../services/paymentService";

const FREE_TEMPLATE_IDS = ["01", "04", "05"];
const initialRestrictions = {
  availableTemplates: FREE_TEMPLATE_IDS,
  allTemplates: resumeTemplates.map((template) => template.id),
  subscriptionPlan: "basic",
  isPremium: false,
};

const ThemeSelector = ({ selectedTheme, setSelectedTheme, resumeData, onClose }) => {
  const { user, refreshUser } = useContext(UserContext);
  const previewRef = useRef(null);
  const [previewWidth, setPreviewWidth] = useState(600);
  const [zoom, setZoom] = useState(1);
  const [search, setSearch] = useState("");
  const [templateRestrictions, setTemplateRestrictions] = useState(initialRestrictions);

  const initialTemplateId = resumeTemplates.some((template) => template.id === selectedTheme?.theme)
    ? selectedTheme.theme
    : "01";
  const [selectedTemplateId, setSelectedTemplateId] = useState(initialTemplateId);
  const initialTemplate = resumeTemplates.find((template) => template.id === initialTemplateId);
  const initialPalettes = themeColorPalette[initialTemplate?.colorPaletteCode] || themeColorPalette.themeOne;
  const initialPaletteIndex = initialPalettes.findIndex(
    (palette) => palette.join("|") === (selectedTheme?.colorPalette || []).join("|")
  );
  const [selectedPaletteIndex, setSelectedPaletteIndex] = useState(
    initialPaletteIndex >= 0 ? initialPaletteIndex : 0
  );

  const selectedTemplate = resumeTemplates.find((template) => template.id === selectedTemplateId) || resumeTemplates[0];
  const palettes = themeColorPalette[selectedTemplate.colorPaletteCode] || themeColorPalette.themeOne;
  const selectedPalette = palettes[selectedPaletteIndex] || palettes[0];
  const visibleTemplates = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return resumeTemplates;
    return resumeTemplates.filter((template) =>
      `${template.name} ${template.description} ${template.isPremium ? "premium" : "free"}`
        .toLowerCase()
        .includes(query)
    );
  }, [search]);

  const isTemplateLocked = useCallback((templateId) => (
    !templateRestrictions.availableTemplates.includes(templateId)
  ), [templateRestrictions.availableTemplates]);

  useEffect(() => {
    let active = true;
    const fetchTemplateRestrictions = async () => {
      try {
        const response = await axiosInstance.get(API_PATHS.AUTH.TEMPLATES);
        if (active && Array.isArray(response.data?.availableTemplates)) {
          setTemplateRestrictions(response.data);
        }
      } catch (error) {
        if (active) {
          console.error("Error fetching template restrictions:", error);
          toast.error("Could not verify template access. Premium choices remain locked.");
        }
      }
    };

    if (user) fetchTemplateRestrictions();
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    const element = previewRef.current;
    if (!element) return undefined;
    const updateWidth = () => setPreviewWidth(Math.max(280, element.clientWidth));
    updateWidth();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const chooseTemplate = (templateId) => {
    const nextTemplate = resumeTemplates.find((template) => template.id === templateId);
    if (!nextTemplate || isTemplateLocked(templateId)) return;
    setSelectedTemplateId(templateId);
    setSelectedPaletteIndex(0);
  };

  const applySelection = () => {
    if (isTemplateLocked(selectedTemplateId)) {
      toast.error("This template is not available on your current plan.");
      return;
    }
    setSelectedTheme({ theme: selectedTemplateId, colorPalette: selectedPalette });
    onClose?.();
  };

  const handleUpgradeToPremium = async () => {
    try {
      toast.loading("Creating order...", { id: "payment" });
      const orderData = await paymentService.createOrder("premium");
      toast.loading("Opening payment gateway...", { id: "payment" });
      await paymentService.initiatePayment(orderData, user);
      toast.success("Payment successful! Welcome to Premium!", { id: "payment" });
      await refreshUser();
      const response = await axiosInstance.get(API_PATHS.AUTH.TEMPLATES);
      setTemplateRestrictions(response.data);
    } catch (error) {
      console.error("Payment error:", error);
      toast.error(error.message || "Payment failed. Please try again.", { id: "payment" });
    }
  };

  const handleZoom = (change) => {
    setZoom((current) => Math.min(1.25, Math.max(0.65, Math.round((current + change) * 100) / 100)));
  };

  return (
    <div className="flex h-[min(82vh,900px)] w-[min(96vw,1280px)] min-w-0 flex-col overflow-hidden bg-slate-50 sm:w-[min(92vw,1280px)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <Palette size={19} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-heading text-base font-bold text-slate-900">Choose your resume design</h2>
            <p className="text-xs text-slate-500">Preview and customize before applying</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${templateRestrictions.isPremium ? "bg-violet-50 text-violet-700" : "bg-slate-100 text-slate-600"}`}>
            {templateRestrictions.subscriptionPlan || "Basic"} plan
          </span>
          {onClose && (
            <button type="button" aria-label="Close template selector" onClick={onClose} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100">
              <X size={18} />
            </button>
          )}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(180px,36%)_minmax(0,1fr)] lg:grid-cols-[330px_minmax(0,1fr)] lg:grid-rows-1">
        <aside className="flex min-h-0 flex-col border-b border-slate-200 bg-white lg:border-b-0 lg:border-r">
          <div className="border-b border-slate-100 p-4">
            <label className="relative block">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <span className="sr-only">Search templates</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search templates"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
              />
            </label>
            <div className="mt-3 flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">All templates</p>
              <p className="text-[11px] text-slate-500">{visibleTemplates.length} designs</p>
            </div>
          </div>

          <div className="custom-scrollbar grid min-h-0 flex-1 grid-cols-2 content-start gap-3 overflow-y-auto p-4">
            {visibleTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                isSelected={selectedTemplateId === template.id}
                isLocked={isTemplateLocked(template.id)}
                onSelect={() => chooseTemplate(template.id)}
                onLockedClick={() => toast("Upgrade to Premium to access this template.", { icon: "🔒" })}
              />
            ))}
            {visibleTemplates.length === 0 && (
              <p className="col-span-2 rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">
                No templates match that search.
              </p>
            )}
          </div>

          {!templateRestrictions.isPremium && (
            <div className="m-4 mt-0 rounded-xl border border-amber-100 bg-amber-50/70 p-3">
              <div className="flex items-start gap-2">
                <Crown size={16} className="mt-0.5 shrink-0 text-amber-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-amber-900">Unlock premium designs</p>
                  <p className="mt-0.5 text-[10px] leading-4 text-amber-800">Get access to all five templates with Premium.</p>
                  <button type="button" onClick={handleUpgradeToPremium} className="mt-2 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-amber-700">
                    Upgrade to Premium · ₹999
                  </button>
                </div>
              </div>
            </div>
          )}
        </aside>

        <section className="flex min-h-0 min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-slate-900">{selectedTemplate.name}</h3>
              <p className="mt-0.5 text-xs text-slate-500">Live preview using your resume details</p>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1">
              <button type="button" aria-label="Zoom out" onClick={() => handleZoom(-0.1)} disabled={zoom <= 0.65} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><Minus size={15} /></button>
              <span className="min-w-10 text-center text-[11px] font-medium tabular-nums text-slate-600">{Math.round(zoom * 100)}%</span>
              <button type="button" aria-label="Zoom in" onClick={() => handleZoom(0.1)} disabled={zoom >= 1.25} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><Plus size={15} /></button>
            </div>
          </div>

          <div ref={previewRef} className="custom-scrollbar min-h-0 flex-1 overflow-auto p-3 sm:p-6">
            <div
              className="mx-auto overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg shadow-slate-900/10"
              style={{ width: `${Math.max(280, previewWidth * zoom)}px`, maxWidth: "none" }}
            >
            <div>
                <RenderResume
                  templateId={selectedTemplateId}
                  resumeData={resumeData || DUMMY_RESUME_DATA}
                  containerWidth={previewWidth * zoom}
                  colorPalette={selectedPalette || []}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="shrink-0 text-xs font-semibold text-slate-700">Accent</span>
                <div className="custom-scrollbar flex min-w-0 items-center gap-2 overflow-x-auto py-1">
                  {palettes.map((palette, index) => (
                    <button
                      key={`${selectedTemplateId}-${palette.join("-")}`}
                      type="button"
                      aria-label={`Select accent palette ${index + 1}`}
                      aria-pressed={selectedPaletteIndex === index}
                      onClick={() => setSelectedPaletteIndex(index)}
                      className={`relative flex h-8 w-12 shrink-0 overflow-hidden rounded-lg border transition hover:scale-105 ${
                        selectedPaletteIndex === index ? "border-indigo-600 ring-2 ring-indigo-100" : "border-slate-200"
                      }`}
                    >
                      {palette.slice(0, 4).map((color, colorIndex) => (
                        <span key={colorIndex} className="h-full flex-1" style={{ backgroundColor: color }} />
                      ))}
                      {selectedPaletteIndex === index && <Check size={13} className="absolute right-0.5 top-0.5 rounded-full bg-white p-0.5 text-indigo-700" />}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                <button type="button" onClick={onClose} className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applySelection}
                  disabled={isTemplateLocked(selectedTemplateId)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check size={16} /> Apply Template
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default ThemeSelector;
