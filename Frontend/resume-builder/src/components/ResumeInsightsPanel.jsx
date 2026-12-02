import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  BriefcaseBusiness,
  Download,
  Lightbulb,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  Target,
} from "lucide-react";
import AiContentAssistant from "./AiContentAssistant";
import {
  analyzeDetailedJobDescription,
  mergeJobAnalysisSection,
} from "../utils/advancedJobAnalysis";
import { getResumeInsights } from "../utils/resumeInsights";
import { downloadJobAnalysisReport } from "../utils/jobAnalysisReport";

const scoreLabel = (score) =>
  typeof score === "number" ? `${score}%` : "Not scored";
const statusClass = {
  Matched: "bg-emerald-50 text-emerald-800",
  "Partial Match": "bg-amber-50 text-amber-800",
  Missing: "bg-rose-50 text-rose-800",
  "Insufficient Evidence": "bg-gray-100 text-gray-700",
};
const priorityClass = {
  High: "bg-rose-50 text-rose-700",
  Medium: "bg-amber-50 text-amber-700",
  Low: "bg-blue-50 text-blue-700",
};
const ANALYSIS_STAGES = [
  { key: "REQUIREMENTS", label: "Understanding job requirements" },
  { key: "SKILL_EVIDENCE", label: "Matching technical skills" },
  { key: "CANDIDATE_ANALYSIS", label: "Analyzing projects and experience" },
  { key: "RECOMMENDATIONS", label: "Generating personalized recommendations" },
];
const getSavedAnalysisInputs = (resumeId) => {
  if (!resumeId || typeof window === "undefined") return {};
  try {
    return JSON.parse(window.sessionStorage.getItem(`job-analysis-inputs:${resumeId}`) || "{}");
  } catch {
    return {};
  }
};

const Disclosure = ({ title, count, children, defaultOpen = false }) => (
  <details className="group rounded-xl border border-gray-200 bg-white" open={defaultOpen}>
    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 p-4 font-semibold text-gray-800">
      <span>{title}</span>
      {count !== undefined && (
        <span className="rounded-full bg-purple-50 px-2.5 py-1 text-xs font-medium text-purple-700">
          {count}
        </span>
      )}
    </summary>
    <div className="border-t border-gray-100 p-4">{children}</div>
  </details>
);

const RequirementCard = ({ requirement }) => (
  <article className="rounded-lg border border-gray-100 bg-gray-50/70 p-3">
    <div className="flex flex-wrap items-center gap-2">
      <h5 className="font-semibold text-gray-900">{requirement.name}</h5>
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass[requirement.status]}`}>
        {requirement.status}
      </span>
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${priorityClass[requirement.priority]}`}>
        {requirement.priority} priority
      </span>
      <span className="text-xs capitalize text-gray-500">
        {requirement.classification} · {requirement.category}
      </span>
    </div>
    <p className="mt-2 text-sm text-gray-700">
      <span className="font-medium">JD requirement:</span> {requirement.exactRequirement}
    </p>
    {requirement.alternativeGroup && (
      <p className="mt-2 rounded-md bg-blue-50 px-3 py-2 text-xs text-blue-800">
        Alternative requirement group: meeting any one of these alternatives satisfies this requirement.
      </p>
    )}
    {requirement.evidence.length > 0 ? (
      <div className="mt-2 space-y-1">
        {requirement.evidence.map((entry, index) => (
          <p key={`${entry.section}-${entry.label}-${index}`} className="text-sm text-emerald-800">
            <span className="font-medium">{entry.section}:</span> {entry.text}
          </p>
        ))}
      </div>
    ) : (
      <p className="mt-2 text-sm text-gray-600">
        <span className="font-medium">Resume evidence:</span>{" "}
        {requirement.status === "Insufficient Evidence"
          ? "Relevant resume sections are not documented enough to judge this requirement."
          : "No matching evidence was found in the supplied resume sections."}
      </p>
    )}
    <p className="mt-2 text-sm text-gray-700">{requirement.explanation}</p>
    <p className="mt-2 text-sm text-purple-800">
      <span className="font-medium">Next step:</span> {requirement.recommendation}
    </p>
  </article>
);

const RequirementGroup = ({ label, requirements }) => {
  const counts = {
    matched: requirements.filter((item) => item.status === "Matched").length,
    partial: requirements.filter((item) => item.status === "Partial Match").length,
    missing: requirements.filter((item) => item.status === "Missing").length,
    insufficient: requirements.filter((item) => item.status === "Insufficient Evidence").length,
  };
  return (
    <Disclosure
      title={label}
      count={`${requirements.length} · ${counts.matched} matched · ${counts.partial} partial · ${counts.missing} missing · ${counts.insufficient} need evidence`}
    >
      {requirements.length ? (
        <div className="space-y-3">
          {requirements.map((item, index) => (
            <RequirementCard key={`${item.name}-${index}`} requirement={item} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-600">
          No {label.toLowerCase()} were extracted. Review the JD for a clearer requirements section.
        </p>
      )}
    </Disclosure>
  );
};

const ScoreCard = ({ title, section }) => (
  <Disclosure title={title} count={scoreLabel(section.score)}>
    <p className="text-sm leading-6 text-gray-700">{section.explanation}</p>
    {section.candidateProfessionalExperience && (
      <div className="mt-3 space-y-1 text-sm text-gray-700">
        <p><span className="font-medium">JD experience requirement:</span> {section.requiredExperience}</p>
        <p><span className="font-medium">Candidate experience:</span> {section.candidateProfessionalExperience}</p>
        <p><span className="font-medium">Fresher eligibility:</span> {section.fresherEligible ? "No mandatory experience barrier identified" : "Check the stated experience requirement"}</p>
      </div>
    )}
    {section.requirements?.length > 0 && (
      <div className="mt-3 space-y-2">
        <h4 className="text-sm font-semibold text-gray-800">Education requirements</h4>
        {section.requirements.map((requirement, index) => (
          <div key={`${requirement.requirement}-${index}`} className="rounded-lg bg-gray-50 p-3 text-sm">
            <p className="font-medium text-gray-800">
              {requirement.requirement}
              {requirement.mandatory ? " · Mandatory" : ""}
              <span className="ml-2 font-normal text-gray-600">— {requirement.status}</span>
            </p>
            {requirement.evidence && <p className="mt-1 text-emerald-800">Evidence: {requirement.evidence}</p>}
          </div>
        ))}
        {section.mandatoryGaps?.length > 0 && (
          <p className="text-sm text-rose-800">
            <span className="font-semibold">Mandatory education gaps:</span> {section.mandatoryGaps.join(", ")}
          </p>
        )}
      </div>
    )}
    {section.requiredCoverage && (
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          ["Required", section.requiredCoverage],
          ["Preferred", section.preferredCoverage],
          ["Unclassified", section.unclassifiedCoverage],
        ].map(([label, coverage]) => (
          <div key={label} className="rounded-lg bg-purple-50/70 p-3">
            <p className="text-sm font-semibold text-purple-900">{label}</p>
            <p className="mt-1 text-xs text-gray-700">
              {coverage.matched} matched · {coverage.partial} partial · {coverage.missing} missing
            </p>
            <p className="text-xs text-gray-600">
              {coverage.insufficient} insufficient evidence of {coverage.total}
            </p>
            <p className="mt-1 text-sm font-medium text-purple-800">{scoreLabel(coverage.score)}</p>
          </div>
        ))}
      </div>
    )}
    {section.importantGaps?.length > 0 && (
      <div className="mt-3">
        <h4 className="text-sm font-semibold text-gray-800">Highest-priority gaps</h4>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-700">
          {section.importantGaps.map((gap, index) => <li key={`${gap}-${index}`}>{gap}</li>)}
        </ul>
      </div>
    )}
    {section.improvementSuggestions?.length > 0 && (
      <div className="mt-3">
        <h4 className="text-sm font-semibold text-gray-800">Improvement actions</h4>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-700">
          {section.improvementSuggestions.map((action, index) => <li key={`${action}-${index}`}>{action}</li>)}
        </ul>
      </div>
    )}
    {[
      ["Internship relevance", section.internships],
      ["Transferable skills", section.transferableSkills],
      ["Experience gaps", section.experienceGaps],
      ["Practical exposure actions", section.practicalExposureRecommendations],
    ].map(([label, items]) => items?.length > 0 && (
      <div key={label} className="mt-3">
        <h4 className="text-sm font-semibold text-gray-800">{label}</h4>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-700">
          {items.map((item, index) => <li key={`${label}-${index}`}>{item}</li>)}
        </ul>
      </div>
    ))}
  </Disclosure>
);

const ResumeInsightsPanel = ({
  resume,
  resumeId,
  onAiGenerate,
  onAnalyzeJob,
  onLoadJobAnalysis,
  onSaveJobAnalysis,
  readOnly = false,
  historicalAnalysis = null,
  originalGeneratedAt = "",
  resumeChanged = false,
  initialCompanyName = "",
  initialJobTitle = "",
  initialJobDescription = "",
  isAiBusy,
}) => {
  const initialInputs = getSavedAnalysisInputs(resumeId);
  const [companyName, setCompanyName] = useState(initialCompanyName || initialInputs.companyName || "");
  const [jobTitle, setJobTitle] = useState(initialJobTitle || initialInputs.jobTitle || "");
  const [jobDescription, setJobDescription] = useState(initialJobDescription || initialInputs.jobDescription || "");
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [hasAttemptedAnalysis, setHasAttemptedAnalysis] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [reportError, setReportError] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isLoadingSavedAnalysis, setIsLoadingSavedAnalysis] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [activeAnalysisSection, setActiveAnalysisSection] = useState("");
  const [failedAnalysisSection, setFailedAnalysisSection] = useState("");
  const [completedAnalysisSections, setCompletedAnalysisSections] = useState([]);
  const [historySaveError, setHistorySaveError] = useState("");
  const historySaveLockRef = React.useRef(false);
  const analysisLockRef = React.useRef(false);
  const analysisDataRef = React.useRef({});
  const loadAnalysisRef = React.useRef(onLoadJobAnalysis);
  loadAnalysisRef.current = onLoadJobAnalysis;
  const saveAnalysisRef = React.useRef(onSaveJobAnalysis);
  saveAnalysisRef.current = onSaveJobAnalysis;
  const insights = useMemo(() => getResumeInsights(resume), [resume]);
  const analysis = useMemo(
    () => historicalAnalysis || analyzeDetailedJobDescription(resume, jobDescription, aiAnalysis, jobTitle),
    [resume, jobDescription, aiAnalysis, jobTitle, historicalAnalysis]
  );
  useEffect(() => {
    setAiAnalysis(null);
    analysisDataRef.current = {};
    setAnalysisError("");
    setFailedAnalysisSection("");
    setCompletedAnalysisSections([]);
    setHasAttemptedAnalysis(false);
  }, [resume]);
  useEffect(() => {
    const savedInputs = getSavedAnalysisInputs(resumeId);
    setCompanyName(savedInputs.companyName || "");
    setJobTitle(savedInputs.jobTitle || "");
    setJobDescription(savedInputs.jobDescription || "");
    setAiAnalysis(null);
    analysisDataRef.current = {};
    setCompletedAnalysisSections([]);
    setHasAttemptedAnalysis(false);
    if (!savedInputs.jobDescription?.trim() || !loadAnalysisRef.current) return undefined;

    let active = true;
    analysisLockRef.current = true;
    setIsLoadingSavedAnalysis(true);
    loadAnalysisRef.current(savedInputs).then(async (saved) => {
      if (!active || !saved?.found) return;
      let restored = {};
      for (const stage of ANALYSIS_STAGES) {
        const section = saved.sections?.[stage.key];
        if (section) {
          restored = mergeJobAnalysisSection(restored, stage.key, {
            ...section,
            _cache: {
              cached: true,
              generatedAt: saved.generatedAt,
              cacheKey: saved.cacheKey,
              regenerationId: saved.regenerationId,
            },
          });
        }
      }
      analysisDataRef.current = restored;
      setAiAnalysis(restored);
      setCompletedAnalysisSections(restored.completedSections || []);
      setHasAttemptedAnalysis(true);
      if (
        restored.completedSections?.length === ANALYSIS_STAGES.length &&
        saveAnalysisRef.current &&
        !historySaveLockRef.current
      ) {
        historySaveLockRef.current = true;
        try {
          const completeAnalysis = analyzeDetailedJobDescription(
            resume,
            savedInputs.jobDescription,
            restored,
            savedInputs.jobTitle
          );
          completeAnalysis.completedSections = restored.completedSections;
          await saveAnalysisRef.current({
            companyName: savedInputs.companyName || "",
            jobTitle: savedInputs.jobTitle || "",
            jobDescription: savedInputs.jobDescription,
            analysis: completeAnalysis,
            cacheKey: saved.cacheKey,
            regenerationId: saved.regenerationId,
          });
        } catch (error) {
          if (active) setHistorySaveError(error.message || "Could not save this completed analysis to history.");
        } finally {
          historySaveLockRef.current = false;
        }
      }
    }).catch((error) => {
      if (active) {
        setAnalysisError(error.message || "Saved analysis could not be loaded. You can still start a new analysis.");
      }
    }).finally(() => {
      if (active) {
        analysisLockRef.current = false;
        setIsLoadingSavedAnalysis(false);
      }
    });
    return () => {
      active = false;
      analysisLockRef.current = false;
    };
  }, [resume, resumeId]);
  const saveAnalysisInputs = (next) => {
    try {
      window.sessionStorage.setItem(
        `job-analysis-inputs:${resumeId}`,
        JSON.stringify(next)
      );
    } catch (error) {
      console.warn("Could not persist job analysis inputs for this session.", error);
    }
  };
  const hasDescription = jobDescription.trim().length > 0;
  const technicalRequirements = analysis.requirements.filter((item) => item.isTechnical);
  const softRequirements = analysis.requirements.filter((item) => !item.isTechnical);
  const groups = [
    ["Matched requirements", technicalRequirements.filter((item) => item.status === "Matched")],
    ["Partial matches", technicalRequirements.filter((item) => item.status === "Partial Match")],
    ["Missing requirements", technicalRequirements.filter((item) => item.status === "Missing")],
    ["Insufficient evidence", technicalRequirements.filter((item) => item.status === "Insufficient Evidence")],
  ];

  const runAnalysis = async (retrySection = "", bypassCache = false) => {
    if (!hasDescription || !resumeId || !onAnalyzeJob || analysisLockRef.current) return;
    analysisLockRef.current = true;
    if (bypassCache) {
      analysisDataRef.current = {};
      setAiAnalysis(null);
      setCompletedAnalysisSections([]);
    } else if (
      !retrySection &&
      analysisDataRef.current.completedSections?.length === ANALYSIS_STAGES.length
    ) {
      analysisLockRef.current = false;
      return;
    }
    setAnalysisError("");
    setReportError("");
    setIsAnalyzing(true);
    setHasAttemptedAnalysis(true);
    setFailedAnalysisSection("");
    let currentSection = "";
    const regenerationId = bypassCache ? window.crypto.randomUUID() : "";
    try {
      const completed = new Set(analysisDataRef.current.completedSections || []);
      const stages = ANALYSIS_STAGES.filter(
        (stage) => !completed.has(stage.key) &&
          (!retrySection || ANALYSIS_STAGES.findIndex((item) => item.key === stage.key) >=
            ANALYSIS_STAGES.findIndex((item) => item.key === retrySection))
      );
      for (const stage of stages) {
        currentSection = stage.key;
        setActiveAnalysisSection(stage.key);
        const analysisContext = {
          requirements: analysisDataRef.current.requirements || [],
          skillEvidence: analysisDataRef.current.skillEvidence || [],
        };
        const result = await onAnalyzeJob({
          companyName,
          jobTitle,
          jobDescription,
          analysisSection: stage.key,
          bypassCache,
          regenerationId,
          analysisContext: stage.key === "REQUIREMENTS"
            ? ""
            : JSON.stringify(analysisContext),
        });
        const hasExpectedData =
          stage.key === "REQUIREMENTS"
            ? Array.isArray(result?.requirements) && result?.jobProfile
            : stage.key === "SKILL_EVIDENCE"
              ? Array.isArray(result?.skillEvidence)
              : stage.key === "CANDIDATE_ANALYSIS"
                ? Array.isArray(result?.projectAnalyses) && result?.experienceAnalysis
                : Array.isArray(result?.recommendations) && result?.roadmap;
        if (!hasExpectedData) {
          throw new Error(`${stage.label} returned incomplete data. Retry this section.`);
        }
        const merged = mergeJobAnalysisSection(analysisDataRef.current, stage.key, result);
        analysisDataRef.current = merged;
        setAiAnalysis(merged);
        setCompletedAnalysisSections(merged.completedSections);
      }
      if (
        analysisDataRef.current.completedSections?.length === ANALYSIS_STAGES.length &&
        onSaveJobAnalysis &&
        !historySaveLockRef.current
      ) {
        historySaveLockRef.current = true;
        setHistorySaveError("");
        const completeAnalysis = analyzeDetailedJobDescription(
          resume,
          jobDescription,
          analysisDataRef.current,
          jobTitle
        );
        completeAnalysis.completedSections = analysisDataRef.current.completedSections;
        try {
          await onSaveJobAnalysis({
            companyName,
            jobTitle,
            jobDescription,
            analysis: completeAnalysis,
            cacheKey: analysisDataRef.current.analysisCache?.cacheKey,
            regenerationId: analysisDataRef.current.analysisCache?.regenerationId,
          });
        } catch (error) {
          setHistorySaveError(error.message || "Analysis completed, but could not be saved to history.");
        } finally {
          historySaveLockRef.current = false;
        }
      }
      setActiveAnalysisSection("");
    } catch (error) {
      const failedSection = currentSection ||
        ANALYSIS_STAGES.find((stage) => !analysisDataRef.current.completedSections?.includes(stage.key))?.key ||
        "REQUIREMENTS";
      setFailedAnalysisSection(failedSection);
      setAnalysisError(error.message || "Analysis failed. Retry the failed section.");
    } finally {
      setActiveAnalysisSection("");
      setIsAnalyzing(false);
      analysisLockRef.current = false;
    }
  };

  const clearAiAnalysis = (setter) => (value) => {
    setter(value);
    setAiAnalysis(null);
    analysisDataRef.current = {};
    setCompletedAnalysisSections([]);
    setHasAttemptedAnalysis(false);
    setFailedAnalysisSection("");
    setAnalysisError("");
  };

  const handleDownloadReport = async () => {
    if (!hasDescription) return;
    setReportError("");
    setIsDownloading(true);
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    try {
      downloadJobAnalysisReport({ companyName, jobTitle, analysis });
    } catch (error) {
      console.error("Could not create job compatibility report:", error);
      setReportError("The PDF report could not be created. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <section className="mb-5 space-y-4">
      {!readOnly && <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-purple-100 bg-white p-5">
          <div className="flex items-center gap-2 text-purple-700">
            <Award size={18} />
            <h2 className="font-semibold">Resume Quality</h2>
          </div>
          <p className="mt-4 text-3xl font-semibold text-gray-900">
            {insights.score}<span className="text-lg text-gray-500"> / 100</span>
          </p>
          <p className="mt-1 text-xs text-gray-500">Rule-based estimate</p>
          <div className="mt-5 flex items-center justify-between text-sm">
            <span className="font-medium text-gray-700">Resume completion</span>
            <span className="font-semibold text-purple-700">{insights.completionPercentage}%</span>
          </div>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-purple-50"
            role="progressbar"
            aria-label="Resume completion"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={insights.completionPercentage}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-purple-500 to-purple-700 transition-all"
              style={{ width: `${insights.completionPercentage}%` }}
            />
          </div>
        </div>
        <div className="rounded-lg border border-purple-100 bg-white p-5">
          <div className="flex items-center gap-2 text-purple-700">
            <Lightbulb size={18} />
            <h2 className="font-semibold">Resume Improvement Suggestions</h2>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-gray-600">
            {insights.suggestions.map((suggestion) => (
              <li key={suggestion} className="flex gap-2">
                <span className="text-purple-500">•</span><span>{suggestion}</span>
              </li>
            ))}
          </ul>
          <AiContentAssistant
            buttonLabel="Generate personalized AI suggestions"
            isBusy={isAiBusy}
            onGenerate={() =>
              onAiGenerate("SUGGESTIONS", { section: "overall resume", jobDescription })
            }
          />
        </div>
      </div>}

      <div className="rounded-lg border border-purple-100 bg-white p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-purple-700">
              <BriefcaseBusiness size={19} />
              <h2 className="text-lg font-semibold">AI Job Compatibility Analyzer</h2>
            </div>
            <p className="mt-1 max-w-3xl text-sm text-gray-600">
              Understand the complete posting, compare requirements with documented resume evidence, and create a practical preparation plan.
            </p>
          </div>
          <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-700">
            Evidence-based advisory estimate
          </span>
        </div>

        {!readOnly && <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="analysis-company" className="mb-1 block text-sm font-medium text-gray-700">
              Company name <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <input
              id="analysis-company"
              type="text"
              maxLength={120}
              className="form-input"
              value={companyName}
              disabled={isAnalyzing}
              onChange={(event) => {
                const value = event.target.value;
                clearAiAnalysis(setCompanyName)(value);
                saveAnalysisInputs({ companyName: value, jobTitle, jobDescription });
              }}
              placeholder="e.g. Acme"
            />
          </div>
          <div>
            <label htmlFor="analysis-job-title" className="mb-1 block text-sm font-medium text-gray-700">
              Job title <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <input
              id="analysis-job-title"
              type="text"
              maxLength={120}
              className="form-input"
              value={jobTitle}
              disabled={isAnalyzing}
              onChange={(event) => {
                const value = event.target.value;
                clearAiAnalysis(setJobTitle)(value);
                saveAnalysisInputs({ companyName, jobTitle: value, jobDescription });
              }}
              placeholder="e.g. Backend Developer"
            />
          </div>
        </div>}

        {!readOnly && <div className="mt-4">
          <label htmlFor="job-description" className="mb-1 block text-sm font-medium text-gray-700">
            Complete job description
          </label>
          <textarea
            id="job-description"
            className="form-input min-h-36 resize-y"
            rows={7}
            maxLength={20000}
            value={jobDescription}
            disabled={isAnalyzing}
            onChange={(event) => {
              const value = event.target.value;
              clearAiAnalysis(setJobDescription)(value);
              saveAnalysisInputs({ companyName, jobTitle, jobDescription: value });
            }}
            placeholder={"Paste the complete job posting, including qualifications, preferred skills, responsibilities, and education/experience requirements."}
          />
          <p className="mt-1 text-right text-xs text-gray-400">
            {jobDescription.length.toLocaleString()} / 20,000
          </p>
        </div>}

        {!readOnly && <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-small"
            onClick={() => runAnalysis()}
            disabled={!hasDescription || isAnalyzing || isLoadingSavedAnalysis || isAiBusy || !resumeId ||
              completedAnalysisSections.length === ANALYSIS_STAGES.length}
          >
            {isAnalyzing || isLoadingSavedAnalysis
              ? <LoaderCircle size={16} className="animate-spin" />
              : <Sparkles size={16} />}
            {isAnalyzing
              ? "Analyzing..."
              : isLoadingSavedAnalysis
                ? "Loading saved analysis..."
              : failedAnalysisSection
                ? "Continue analysis"
                : completedAnalysisSections.length === ANALYSIS_STAGES.length
                  ? "Analysis complete"
                  : hasAttemptedAnalysis
                    ? "Continue analysis"
                    : "Analyze job compatibility"}
          </button>
          {!readOnly && hasAttemptedAnalysis && (
            <button
              type="button"
              className="btn-small-light"
              onClick={() => runAnalysis("", true)}
              disabled={!hasDescription || isAnalyzing || isLoadingSavedAnalysis || isAiBusy || !resumeId}
            >
              <RefreshCw size={15} /> Regenerate Analysis
            </button>
          )}
          {hasAttemptedAnalysis && (
            <span className="text-xs text-gray-500">
              {analysis.source}
            </span>
          )}
        </div>}
        {!readOnly && aiAnalysis?.analysisCache?.generatedAt && (
          <div className="mt-2 text-xs text-gray-500" role="status">
            {aiAnalysis.analysisCache.cachedSections?.length > 0 ? (
              <span className="font-medium text-emerald-700">Loaded from saved analysis</span>
            ) : (
              <span className="font-medium text-gray-600">Analysis generated</span>
            )}
            <span> · {aiAnalysis.analysisCache.cachedSections?.length > 0 ? "Originally generated" : "Generated"} {new Date(aiAnalysis.analysisCache.generatedAt).toLocaleString()}</span>
          </div>
        )}

        {historySaveError && (
          <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {historySaveError}
          </p>
        )}
        {readOnly && resumeChanged && (
          <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            This report represents an older version of the resume. The saved analysis is unchanged; reanalyze to use current resume content.
          </p>
        )}
        {readOnly && originalGeneratedAt && (
          <p className="mt-2 text-xs text-gray-500">Originally generated {new Date(originalGeneratedAt).toLocaleString()}</p>
        )}
        {!readOnly && isAnalyzing && (
          <div className="mt-4 rounded-lg border border-purple-100 bg-purple-50/60 p-4" aria-live="polite">
            <p className="mb-3 text-sm font-semibold text-purple-900">
              {ANALYSIS_STAGES.find((stage) => stage.key === activeAnalysisSection)?.label || "Preparing analysis"}…
            </p>
            <ol className="grid gap-2 text-xs text-gray-700 sm:grid-cols-2">
              {ANALYSIS_STAGES.map((stage, index) => {
                const done = completedAnalysisSections.includes(stage.key);
                const active = activeAnalysisSection === stage.key;
                return (
                  <li key={stage.key} className={`flex items-center gap-2 ${active ? "font-semibold text-purple-800" : ""}`}>
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-purple-700">
                      {done ? "✓" : active ? <LoaderCircle size={13} className="animate-spin" /> : index + 1}
                    </span>
                    {stage.label}
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {!readOnly && analysisError && (
          <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p>
              <span className="font-semibold">{failedAnalysisSection ? "One analysis section needs retry." : "AI analysis unavailable."}</span>{" "}
              {analysisError} Completed sections are retained; unfinished sections use the clearly labeled rule-based fallback.
            </p>
            <button type="button" className="btn-small-light shrink-0" onClick={() => runAnalysis(failedAnalysisSection)} disabled={isAnalyzing}>
              <RefreshCw size={15} /> Retry {ANALYSIS_STAGES.find((stage) => stage.key === failedAnalysisSection)?.label || "AI analysis"}
            </button>
          </div>
        )}

        {!readOnly && !hasDescription ? (
          <div className="mt-4 rounded-lg bg-purple-50/70 p-4 text-sm text-purple-800">
            Add the complete posting to extract role expectations and compare them with resume evidence.
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl bg-gradient-to-br from-purple-700 to-indigo-700 p-5 text-white">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-purple-100">Overall JD compatibility</p>
                  <p className="mt-1 text-4xl font-bold">
                    {analysis.overallScore === null ? "N/A" : `${analysis.overallScore}%`}
                  </p>
                  <p className="mt-2 max-w-3xl text-sm text-purple-100">{analysis.readiness}</p>
                </div>
                <Target size={32} className="text-purple-200" aria-hidden="true" />
              </div>
              <p className="mt-3 text-xs text-purple-100">{analysis.note}</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-purple-100 p-4 sm:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">Role understanding</p>
                <h3 className="mt-1 text-lg font-semibold text-gray-900">{analysis.jobProfile.title}</h3>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  {[analysis.jobProfile.roleType, analysis.jobProfile.seniority, analysis.jobProfile.fresherEligibility].filter(Boolean).map((value) => (
                    <span key={value} className="rounded-full bg-purple-50 px-2.5 py-1 text-purple-800">{value}</span>
                  ))}
                </div>
                <p className="mt-2 text-sm text-gray-700"><span className="font-medium">Experience:</span> {analysis.jobProfile.experienceRequirement}</p>
                {analysis.responsibilities.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
                    {analysis.responsibilities.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
                  </ul>
                )}
              </div>
              <div className="rounded-xl border border-purple-100 p-4 sm:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">Eligibility assessment</p>
                <p className="mt-1 font-semibold text-gray-900">{analysis.eligibilityStatus}</p>
                <p className="mt-1 text-sm text-gray-600">{analysis.eligibilityAssessment?.explanation || analysis.sections.workExperience.eligibilityExplanation}</p>
                {analysis.eligibilityAssessment && (
                  <p className="mt-2 text-sm text-gray-700">
                    Candidate experience: {analysis.eligibilityAssessment.candidateExperience} ·
                    {" "}{analysis.eligibilityAssessment.fullTimeExperienceMonths} full-time months ·
                    {" "}{analysis.eligibilityAssessment.internshipExperienceMonths} internship months
                  </p>
                )}
                {analysis.rejectionReasons.length > 0 && (
                  <ul className="mt-2 list-disc pl-5 text-sm text-rose-800">
                    {analysis.rejectionReasons.map((reason, index) => <li key={`${reason}-${index}`}>{reason}</li>)}
                  </ul>
                )}
                {analysis.eligibilityConditions.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {analysis.eligibilityConditions.map((condition, index) => (
                      <p key={`${condition.requirement}-${index}`} className="text-sm text-gray-700">
                        <span className="font-medium">{condition.mandatory ? "Mandatory" : "Condition"}:</span> {condition.requirement} — {condition.status}
                        {condition.evidence ? ` (resume evidence: ${condition.evidence})` : ""}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {analysis.eligibilityAssessment?.requirements?.length > 0 && (
              <div>
                <h3 className="mb-2 font-semibold text-gray-900">Education and Eligibility Analysis</h3>
                <p className="mb-3 text-sm text-gray-600">
                  Requirements are evaluated against recorded candidate details. No score conversions or unstated requirements are assumed.
                </p>
                <div className="space-y-3">
                  {analysis.eligibilityAssessment.requirements.map((item, index) => (
                    <article key={`${item.requirement}-${index}`} className="rounded-xl border border-purple-100 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold text-gray-900">{item.requirement}</h4>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          item.status === "Matched" ? "bg-emerald-50 text-emerald-800"
                            : item.status === "Not matched" ? "bg-rose-50 text-rose-800"
                              : item.status === "Partially matched" ? "bg-amber-50 text-amber-800"
                                : "bg-gray-100 text-gray-700"
                        }`}>
                          {item.status}{item.mandatory ? " · Required" : " · Preferred"}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-gray-700">
                        <span className="font-medium">Candidate qualification:</span> {item.candidateQualification}
                      </p>
                      <p className="mt-1 text-sm text-gray-600">{item.explanation}</p>
                      {item.missingInformation && (
                        <p className="mt-1 text-sm text-amber-800">
                          <span className="font-medium">Missing information:</span> {item.missingInformation}
                        </p>
                      )}
                      <p className="mt-2 text-sm text-purple-800">
                        <span className="font-medium">Recommendation:</span> {item.recommendation}
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="mb-2 font-semibold text-gray-900">Compatibility breakdown</h3>
              <div className="space-y-2">
                <ScoreCard title="Technical skills" section={analysis.sections.technicalSkills} />
                <ScoreCard title="Project relevance" section={analysis.sections.projects} />
                <ScoreCard title="Work experience relevance" section={analysis.sections.workExperience} />
                <ScoreCard title="Education requirements" section={analysis.sections.education} />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-gray-500">
                Deterministic weights: technical 45%, projects 25%, work experience 20%, education 10%. Non-applicable or insufficient-evidence sections are excluded and remaining weights normalized. Missing qualifications are shown separately from insufficient evidence.
              </p>
            </div>

            <div>
              <h3 className="mb-2 font-semibold text-gray-900">Technical skills match breakdown</h3>
              <p className="mb-3 text-sm text-gray-600">{analysis.sections.technicalSkills.explanation}</p>
              <div className="space-y-2">
                {groups.map(([label, items]) => <RequirementGroup key={label} label={label} requirements={items} />)}
              </div>
              {softRequirements.length > 0 && (
                <div className="mt-3">
                  <h4 className="mb-2 text-sm font-semibold text-gray-800">Soft-skill and other requirements</h4>
                  <div className="space-y-2">
                    {softRequirements.map((item, index) => <RequirementCard key={`${item.name}-${index}`} requirement={item} />)}
                  </div>
                </div>
              )}
              {analysis.softSkills.length > 0 && (
                <p className="mt-3 text-sm text-gray-700"><span className="font-medium">Soft skills identified:</span> {analysis.softSkills.join(", ")}</p>
              )}
            </div>

            {analysis.sections.projects.items.length > 0 && (
              <div>
                <h3 className="mb-2 font-semibold text-gray-900">Project-by-project relevance</h3>
                <div className="space-y-2">
                  {analysis.sections.projects.items.map((project, index) => (
                    <Disclosure
                      key={`${project.name}-${index}`}
                      title={project.name}
                      count={typeof project.relevance === "number" ? `${project.relevance}% relevance` : "Insufficient evidence"}
                    >
                      <p className="text-sm text-gray-700">{project.explanation}</p>
                      {project.relevantTechnologies.length > 0 && <p className="mt-2 text-sm"><span className="font-medium">JD technologies evidenced:</span> {project.relevantTechnologies.join(", ")}</p>}
                      {project.evidence.length > 0 && <div className="mt-2 text-sm text-emerald-800"><p className="font-medium">Description evidence</p>{project.evidence.map((item, i) => <p key={`${item}-${i}`}>“{item}”</p>)}</div>}
                      {[
                        ["Relevant implemented features", project.relevantFeatures],
                        ["Strengths", project.strengths],
                        ["Gaps / weaknesses", [...project.weaknesses, ...project.missingCapabilities]],
                        ["Features to implement next", project.suggestedFeatures],
                        ["Accurate description improvements", project.descriptionImprovements],
                      ].map(([label, values]) => values.length > 0 && (
                        <div key={label} className="mt-3">
                          <h4 className="text-sm font-semibold text-gray-800">{label}</h4>
                          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-700">{values.map((value, i) => <li key={`${value}-${i}`}>{value}</li>)}</ul>
                        </div>
                      ))}
                    </Disclosure>
                  ))}
                </div>
                {analysis.sections.projects.portfolioProjects.length > 0 && (
                  <div className="mt-4 rounded-xl border border-dashed border-purple-200 p-4">
                    <h4 className="font-semibold text-purple-900">Portfolio projects to fill meaningful gaps</h4>
                    <div className="mt-2 space-y-3">
                      {analysis.sections.projects.portfolioProjects.map((project, index) => (
                        <article key={`${project.objective}-${index}`} className="rounded-lg bg-purple-50/60 p-3">
                          <h5 className="font-medium text-gray-900">{project.objective}</h5>
                          <p className="mt-1 text-sm text-gray-700"><span className="font-medium">Stack:</span> {project.technologyStack.join(", ") || "Not specified"}</p>
                          <p className="mt-1 text-sm text-gray-700"><span className="font-medium">Features:</span> {project.importantFeatures.join(", ") || "Not specified"}</p>
                          <p className="mt-1 text-sm text-gray-700"><span className="font-medium">Demonstrates:</span> {project.requirementsDemonstrated.join(", ") || "Not specified"}</p>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <h3 className="mb-2 font-semibold text-gray-900">Personalized learning recommendations</h3>
              {analysis.recommendations.length ? (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {analysis.recommendations.map((item, index) => (
                    <article key={`${item.skillName}-${index}`} className="rounded-xl border border-purple-100 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold text-gray-900">{item.skillName}</h4>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${priorityClass[item.priority]}`}>{item.priority} priority</span>
                      </div>
                      <p className="mt-2 text-sm text-gray-700">{item.whyRelevant}</p>
                      {item.resumeEvidence && <p className="mt-2 text-sm text-emerald-800"><span className="font-medium">Current evidence:</span> {item.resumeEvidence}</p>}
                      {item.subtopics.length > 0 && <p className="mt-2 text-sm text-gray-700"><span className="font-medium">Learn:</span> {item.subtopics.join(", ")}</p>}
                      {item.tools.length > 0 && <p className="mt-2 text-sm text-gray-700"><span className="font-medium">Tools:</span> {item.tools.join(", ")}</p>}
                      {item.practicalTask && <p className="mt-2 text-sm text-gray-700"><span className="font-medium">Practice:</span> {item.practicalTask}</p>}
                      {item.projectIdea && <p className="mt-2 text-sm text-gray-700"><span className="font-medium">Project idea:</span> {item.projectIdea}</p>}
                      {item.estimatedDuration && <p className="mt-2 text-xs text-purple-800"><span className="font-medium">Estimated duration:</span> {item.estimatedDuration}</p>}
                      {item.expectedOutcome && <p className="mt-1 text-sm text-gray-700"><span className="font-medium">Outcome:</span> {item.expectedOutcome}</p>}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg bg-purple-50/70 p-3 text-sm text-gray-700">
                  {technicalRequirements.length
                    ? "No evidence-based skill learning gaps were generated. Review the requirement breakdown and verify each skill yourself."
                    : "No technical skills were extracted. Use the complete posting and retry Gemini analysis."}
                </p>
              )}
              <p className="mt-2 text-xs text-gray-500">
                Learning durations are estimates, not guarantees. Suggestions never add skills or experience to your resume.
              </p>
            </div>

            <Disclosure title="Personalized preparation roadmap">
              <p className="text-sm text-purple-800"><span className="font-semibold">Overall duration (estimate):</span> {analysis.roadmap.estimatedPreparationDuration}</p>
              {[
                ["Immediate resume improvements", analysis.roadmap.immediateImprovements],
                ["Recommended learning sequence", analysis.roadmap.learningSequence],
                ["Practical implementation tasks", analysis.roadmap.implementationTasks],
                ["Existing project improvements", analysis.roadmap.existingProjectImprovements],
                ["Portfolio project plan", analysis.roadmap.portfolioProjects],
                ["Interview preparation topics", analysis.roadmap.interviewTopics],
              ].map(([label, items]) => items.length > 0 && (
                <div key={label} className="mt-3">
                  <h4 className="text-sm font-semibold text-gray-800">{label}</h4>
                  <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-gray-700">{items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ol>
                </div>
              ))}
            </Disclosure>

            <div className="rounded-xl bg-gray-50 p-4">
              <h3 className="font-semibold text-gray-900">Strong areas and gaps</h3>
              <p className="mt-2 text-sm text-gray-700"><span className="font-medium">Strongest assessed areas:</span> {analysis.strongestAreas.join(", ") || "No area has sufficient evidence for a strong match."}</p>
              <p className="mt-2 text-sm text-gray-700"><span className="font-medium">Important gaps:</span> {analysis.biggestGaps.join(", ") || "No clear gap identified; verify every requirement manually."}</p>
            </div>

            {reportError && <p role="alert" className="text-sm text-red-600">{reportError}</p>}
            <button
              type="button"
              className="btn-small"
              onClick={handleDownloadReport}
              disabled={isDownloading}
            >
              <Download size={16} />{isDownloading ? "Preparing report..." : "Download detailed compatibility PDF"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

export default ResumeInsightsPanel;
