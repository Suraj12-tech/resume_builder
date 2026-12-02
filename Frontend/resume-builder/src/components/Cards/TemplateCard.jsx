import React from "react";
import { Check, Lock, FileText } from "lucide-react";

const TemplateCard = ({
  template,
  isSelected,
  isLocked = false,
  onSelect,
  onLockedClick,
}) => {
  const handleClick = () => {
    if (isLocked) onLockedClick?.();
    else onSelect?.();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={isSelected}
      aria-label={`${template.name}, ${isLocked ? "Premium locked" : template.isPremium ? "Premium" : "Free"}`}
      className={`group relative w-full overflow-hidden rounded-xl border bg-white text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-indigo-600 ${
        isSelected ? "border-indigo-500 ring-2 ring-indigo-100" : "border-slate-200 hover:border-indigo-200"
      } ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}
    >
      <div className="relative flex h-28 items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 to-indigo-50 p-2">
        {template.thumbnailImg ? (
          <img
            src={template.thumbnailImg}
            alt=""
            loading="lazy"
            className={`h-full w-full object-contain transition duration-200 group-hover:scale-[1.03] ${isLocked ? "blur-[1.5px]" : ""}`}
          />
        ) : (
          <div className="flex h-full w-4/5 flex-col gap-1.5 rounded-md border border-slate-200 bg-white p-2 shadow-sm">
            <div className={`h-2 w-2/3 rounded-sm ${template.id === "04" ? "bg-indigo-300" : "bg-slate-400"}`} />
            <div className="h-1 w-full rounded-sm bg-slate-200" />
            <div className="h-1 w-4/5 rounded-sm bg-slate-200" />
            <div className="mt-1 grid flex-1 grid-cols-3 gap-1">
              {template.id === "04" && <div className="rounded-sm bg-indigo-50" />}
              <div className={`${template.id === "04" ? "col-span-2" : "col-span-3"} space-y-1`}>
                <div className="h-1 w-2/3 rounded-sm bg-slate-300" />
                <div className="h-1 w-full rounded-sm bg-slate-100" />
                <div className="h-1 w-5/6 rounded-sm bg-slate-100" />
              </div>
            </div>
          </div>
        )}
        {isLocked && (
          <span className="absolute inset-0 flex items-center justify-center bg-slate-900/10">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-700 shadow-md">
              <Lock size={15} />
            </span>
          </span>
        )}
        {isSelected && (
          <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm">
            <Check size={14} />
          </span>
        )}
      </div>
      <div className="p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <FileText size={13} className="shrink-0 text-slate-400" />
            <span className="truncate text-xs font-semibold text-slate-800">{template.name}</span>
          </span>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
            template.isPremium
              ? "bg-amber-50 text-amber-700"
              : "bg-emerald-50 text-emerald-700"
          }`}>
            {template.isPremium ? "Premium" : "Free"}
          </span>
        </div>
        <p className="mt-1.5 line-clamp-2 min-h-8 text-[10px] leading-4 text-slate-500">{template.description}</p>
      </div>
    </button>
  );
};

export default TemplateCard;
