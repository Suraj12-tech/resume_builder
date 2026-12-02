import React from "react";
import { ArrowUpRight, FileText, Trash2 } from "lucide-react";

const ResumeSummaryCard = ({
  imgUrl,
  title,
  lastUpdated,
  completionPercentage = 0,
  onSelect,
  onDelete,
}) => (
  <article
    className="group flex min-h-[310px] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/40 transition duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg hover:shadow-indigo-100/60"
  >
    <div className="relative flex h-44 items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 via-indigo-50/60 to-violet-50 p-4">
      {imgUrl ? (
        <img
          src={imgUrl}
          alt={`${title} preview`}
          loading="lazy"
          className="h-full w-full rounded-lg object-contain drop-shadow-sm"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center rounded-xl border border-dashed border-indigo-200 bg-white/70 text-indigo-400">
          <FileText size={31} strokeWidth={1.5} />
          <span className="mt-2 text-xs font-medium text-slate-500">Resume preview</span>
        </div>
      )}
      <span className="absolute right-3 top-3 rounded-full border border-white/80 bg-white/90 px-2.5 py-1 text-[10px] font-semibold text-slate-600 shadow-sm">
        {completionPercentage}% complete
      </span>
    </div>

    <div className="flex flex-1 flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-900" title={title}>{title}</h3>
          <p className="mt-1 text-xs text-slate-500">Updated {lastUpdated || "date unavailable"}</p>
        </div>
        <ArrowUpRight size={17} className="mt-0.5 shrink-0 text-slate-300 transition group-hover:text-indigo-600" />
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-500">Completion</span>
          <span className="font-semibold text-indigo-700">{completionPercentage}%</span>
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-label={`${title} completion`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completionPercentage}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-600 transition-[width] duration-500"
            style={{ width: `${completionPercentage}%` }}
          />
        </div>
      </div>

      <div className="mt-auto flex items-center gap-2 pt-4">
        <button
          type="button"
          onClick={() => onSelect?.()}
          className="inline-flex min-h-9 flex-1 items-center justify-center rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
        >
          Edit resume
        </button>
        <button
          type="button"
          aria-label={`Delete ${title}`}
          onClick={(event) => {
            event.stopPropagation();
            if (window.confirm(`Delete "${title}"? This action cannot be undone.`)) onDelete?.();
          }}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  </article>
);

export default ResumeSummaryCard;
