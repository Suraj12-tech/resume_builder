import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, BarChart3, Search, X } from "lucide-react";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import { compareJobs, isAvailableJobAnalysis, isSameComparisonGroup } from "../../utils/jobComparison";
import { downloadJobComparisonReport } from "../../utils/jobComparisonReport";

const formatDate = (date) => (date ? new Date(date).toLocaleString() : "Date unavailable");
const scoreLabel = (value) => (typeof value === "number" ? `${value}%` : "Not scored");
const scoreWidth = (value) => (typeof value === "number" ? `${Math.max(0, Math.min(100, value))}%` : "0%");
const scoreClass = (value) => (typeof value === "number" ? "bg-purple-600" : "bg-gray-300");
const isPreferredSkill = (item) => /preferred|nice|bonus|desired/i.test(item.classification || "");
const isRequiredSkill = (item) => /^(required|mandatory)$/i.test((item.classification || "").trim());

const getScore = (record, field, section) =>
  typeof record[field] === "number" ? record[field] : record.analysis?.sections?.[section]?.score;

const JobComparison = () => {
  const [records, setRecords] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [selected, setSelected] = useState([]);
  const [pendingIds, setPendingIds] = useState([]);
  const [search, setSearch] = useState("");
  const [resumeId, setResumeId] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [includeDifferentVersions, setIncludeDifferentVersions] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchRecords = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await axiosInstance.get(API_PATHS.ANALYSIS_HISTORY.LIST, {
        params: {
          page,
          size: 50,
          search: search.trim() || undefined,
          resumeId: resumeId || undefined,
          sortBy: "newest",
        },
      });
      setRecords(Array.isArray(response.data?.items) ? response.data.items : []);
      setTotalPages(response.data?.totalPages || 0);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load saved job analyses.");
    } finally {
      setIsLoading(false);
    }
  }, [page, resumeId, search]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  useEffect(() => {
    axiosInstance.get(API_PATHS.RESUME.GET_ALL)
      .then((response) => setResumes(Array.isArray(response.data) ? response.data : []))
      .catch(() => setResumes([]));
  }, []);

  const firstSelected = selected[0];
  const visibleRecords = useMemo(() => {
    if (includeDifferentVersions || !firstSelected) return records;
    return records.filter((record) => isSameComparisonGroup(firstSelected, record));
  }, [firstSelected, includeDifferentVersions, records]);

  const { rankedJobs, skillGaps, limitations } = useMemo(
    () => compareJobs(selected),
    [selected]
  );

  const toggleSelection = async (record) => {
    const id = record.id;
    if (selected.some((item) => item.id === id)) {
      setSelected((current) => current.filter((item) => item.id !== id));
      return;
    }
    if (selected.length >= 5 || pendingIds.length > 0) return;
    setPendingIds((current) => [...current, id]);
    setError("");
    try {
      // Re-read through the owner-scoped detail endpoint so deleted or unavailable rows are not compared.
      const response = await axiosInstance.get(API_PATHS.ANALYSIS_HISTORY.GET(id));
      const detail = response.data;
      if (!isAvailableJobAnalysis(detail)) {
        throw new Error("This saved analysis is unavailable and was not added.");
      }
      setSelected((current) =>
        current.length >= 5 || current.some((item) => item.id === detail.id)
          ? current
          : [...current, detail]
      );
    } catch (requestError) {
      setError(requestError.response?.status === 404
        ? "A selected history record was deleted or is no longer available. Refresh the list and try again."
        : requestError.response?.data?.message || requestError.message || "Could not load this saved analysis.");
      fetchRecords();
    } finally {
      setPendingIds((current) => current.filter((item) => item !== id));
    }
  };

  const addDisabledReason = (record) => {
    if (selected.some((item) => item.id === record.id)) return "Selected";
    if (selected.length + pendingIds.length >= 5) return "Maximum of five jobs selected";
    if (pendingIds.length > 0) return "Loading saved report";
    if (selected.length && !includeDifferentVersions) {
      const base = selected[0];
      if (base.resumeId !== record.resumeId) return "Choose the same resume or allow different versions";
      if ((base.resumeContentFingerprint || "unknown") !== (record.resumeContentFingerprint || "unknown")) {
        return "Choose the same resume version or allow different versions";
      }
      if ((base.analyzerSchemaVersion || "unknown") !== (record.analyzerSchemaVersion || "unknown")) {
        return "Choose the same analyzer version or allow different versions";
      }
    }
    return "";
  };

  const skillListFor = (record, type) =>
    record.analysis?.sections?.technicalSkills?.[type] || [];
  const metricRows = [
    ["Overall compatibility", "overallScore", null],
    ["Technical skills", "technicalSkillsScore", "technicalSkills"],
    ["Project relevance", "projectRelevanceScore", "projects"],
    ["Work experience relevance", "workExperienceScore", "workExperience"],
    ["Education compatibility", "educationCompatibilityScore", "education"],
  ];

  return (
    <DashboardLayout>
      <main className="px-4 pb-8 md:px-0">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold text-gray-900">
              <BarChart3 className="text-purple-700" size={24} /> Job Comparison
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              Compare two to five completed saved reports. This page reads history only; it does not regenerate analyses.
            </p>
          </div>
          <Link to="/job-analysis-history" className="text-sm font-medium text-purple-700 hover:text-purple-900">
            Analysis history
          </Link>
        </div>

        <section className="mb-5 rounded-lg border border-purple-100 bg-white p-4">
          <h2 className="font-semibold text-gray-900">Select completed analyses</h2>
          <p className="mt-1 text-sm text-gray-600">
            Start with reports for the same resume, content version, and analyzer version. Compare other versions only when you understand the limitation.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="relative">
              <Search size={16} className="absolute left-3 top-3 text-gray-400" />
              <input
                className="form-input pl-9"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(0); }}
                placeholder="Search company or job title"
                aria-label="Search company or job title"
              />
            </label>
            <select
              className="form-input"
              value={resumeId}
              onChange={(event) => { setResumeId(event.target.value); setPage(0); }}
              aria-label="Filter by resume"
            >
              <option value="">All resumes</option>
              {resumes.map((resume) => (
                <option key={resume._id} value={resume._id}>{resume.title || "Untitled resume"}</option>
              ))}
            </select>
          </div>
          <label className="mt-3 flex items-start gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              className="mt-1 accent-purple-700"
              checked={includeDifferentVersions}
              onChange={(event) => setIncludeDifferentVersions(event.target.checked)}
            />
            Allow different resumes, resume-content versions, and analyzer versions
          </label>
          {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

          {selected.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {selected.map((record) => (
                <div key={record.id} className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-purple-50 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900">{record.jobTitle || "Untitled role"}</p>
                    <p className="truncate text-xs text-gray-600">{record.companyName || "Company not provided"}</p>
                  </div>
                  <button type="button" className="shrink-0 rounded p-1 text-gray-500 hover:bg-white hover:text-rose-700" aria-label={`Remove ${record.jobTitle || "job"}`} onClick={() => toggleSelection(record)}>
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-gray-600">Loading saved analyses...</p>
          ) : visibleRecords.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-600">
              {records.length ? "No reports match the default resume/version comparison group. Enable different versions to include them." : "No saved reports match these filters."}
            </p>
          ) : (
            <div className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-100">
              {visibleRecords.map((record) => {
                const disabledReason = addDisabledReason(record);
                const selectedRecord = selected.some((item) => item.id === record.id);
                return (
                  <div key={record.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">{record.jobTitle || "Untitled role"} · {record.companyName || "Company not provided"}</p>
                      <p className="mt-1 text-xs text-gray-600">{record.resumeTitle || "Resume"} · {formatDate(record.createdAt)}</p>
                      <p className="mt-1 text-xs text-gray-500">{record.eligibilityStatus || "Eligibility not recorded"} · Compatibility {scoreLabel(record.overallScore)}</p>
                    </div>
                    <button
                      type="button"
                      className={`btn-small-light shrink-0 ${selectedRecord ? "border-purple-300 bg-purple-50 text-purple-800" : ""}`}
                      disabled={Boolean(disabledReason && !selectedRecord)}
                      title={disabledReason}
                      onClick={() => toggleSelection(record)}
                    >
                      {pendingIds.includes(record.id) ? "Loading..." : selectedRecord ? "Selected" : disabledReason || "Add to comparison"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-3 flex items-center justify-between text-sm text-gray-600">
            <span>Page {page + 1} of {Math.max(totalPages, 1)}</span>
            <div className="flex gap-2">
              <button type="button" className="btn-small-light" disabled={page === 0 || isLoading} onClick={() => setPage((current) => Math.max(0, current - 1))}><ArrowUp size={14} /> Newer</button>
              <button type="button" className="btn-small-light" disabled={page + 1 >= totalPages || isLoading} onClick={() => setPage((current) => current + 1)}>Older <ArrowDown size={14} /></button>
            </div>
          </div>
        </section>

        {selected.length > 0 && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Comparison results</h2>
                <p className="text-sm text-gray-600">{selected.length} of 5 jobs selected · scores are advisory, not hiring probabilities</p>
              </div>
              <button type="button" className="btn-small-light" disabled={selected.length < 2} onClick={() => downloadJobComparisonReport(selected)}>
                Download Comparison Report
              </button>
            </div>

            {limitations.map((limitation) => (
              <p key={limitation} role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{limitation}</p>
            ))}

            {selected.length < 2 && (
              <p className="rounded-lg border border-purple-100 bg-white p-4 text-sm text-gray-700">Select at least one more saved analysis to compare jobs.</p>
            )}

            <div className={`grid grid-cols-1 gap-4 ${rankedJobs.length >= 3 ? "xl:grid-cols-3" : "lg:grid-cols-2"}`}>
              {rankedJobs.map((record) => (
                <article key={record.id} className="rounded-lg border border-purple-100 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">Priority #{record.rank}</p>
                      <h3 className="mt-1 truncate font-semibold text-gray-900">{record.jobTitle || "Untitled role"}</h3>
                      <p className="truncate text-sm text-gray-600">{record.companyName || "Company not provided"}</p>
                    </div>
                    <Link className="shrink-0 text-xs font-medium text-purple-700 hover:underline" to={`/job-analysis-history/${record.id}`}>Open report</Link>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-gray-900">Compatibility: {scoreLabel(record.overallScore)}</p>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`Compatibility ${scoreLabel(record.overallScore)}`}>
                    <div className={`h-full rounded-full ${scoreClass(record.overallScore)}`} style={{ width: scoreWidth(record.overallScore) }} />
                  </div>
                  <p className="mt-3 text-xs font-medium text-gray-700">{record.eligibilityStatus || "Insufficient information"}</p>
                  <p className="mt-2 text-xs leading-5 text-gray-600">{record.rankingReason}</p>
                  <p className="mt-2 text-xs text-gray-500">Analyzed {formatDate(record.createdAt)} · {record.resumeTitle || "Resume"}</p>
                </article>
              ))}
            </div>

            {selected.length >= 2 && (
              <>
                <div className="overflow-x-auto rounded-lg border border-purple-100 bg-white">
                  <table className="min-w-[760px] w-full border-collapse text-left text-sm">
                    <thead className="bg-purple-50 text-gray-700">
                      <tr><th className="p-3">Measure</th>{rankedJobs.map((record) => <th className="p-3" key={record.id}>{record.companyName || record.jobTitle}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {metricRows.map(([label, field, section]) => (
                        <tr key={label}>
                          <th className="p-3 font-medium text-gray-800">{label}</th>
                          {rankedJobs.map((record) => {
                            const value = field === "overallScore" ? record.overallScore : getScore(record, field, section);
                            const details = section ? record.analysis?.sections?.[section] : null;
                            return <td className="p-3 align-top" key={record.id}>
                              <span className="font-semibold">{scoreLabel(value)}</span>
                              {value === null && <span className="block max-w-56 text-xs text-gray-500">{details?.explanation || "This score was not recorded; it is not treated as zero."}</span>}
                            </td>;
                          })}
                        </tr>
                      ))}
                      <tr>
                        <th className="p-3 font-medium text-gray-800">Academic / fresher eligibility</th>
                        {rankedJobs.map((record) => <td className="p-3 align-top" key={record.id}>
                          <span className="font-medium">{record.eligibilityStatus || record.analysis?.eligibilityAssessment?.status || "Insufficient information"}</span>
                          {(record.analysis?.eligibilityAssessment?.requirements || []).map((item, index) => <span className="mt-1 block text-xs text-gray-600" key={`${item.requirement}-${index}`}>{item.requirement}: {item.status}</span>)}
                        </td>)}
                      </tr>
                      {[
                        ["Matched skills", "matched"],
                        ["Partially matched skills", "partial"],
                        ["Missing required skills", "missingRequired"],
                        ["Missing preferred skills", "missingPreferred"],
                        ["Missing unclassified skills", "missingUnclassified"],
                      ].map(([label, type]) => (
                        <tr key={type}>
                          <th className="p-3 font-medium text-gray-800">{label}</th>
                          {rankedJobs.map((record) => {
                            const all = skillListFor(record, type.startsWith("missing") ? "missing" : type);
                            const skills = type === "missingRequired" ? all.filter(isRequiredSkill)
                              : type === "missingPreferred" ? all.filter(isPreferredSkill)
                                : type === "missingUnclassified" ? all.filter((item) => !isRequiredSkill(item) && !isPreferredSkill(item))
                                  : all;
                            return <td className="p-3 align-top text-xs text-gray-700" key={record.id}>
                              {skills.map((item) => item.name).join(", ") || "None recorded"}
                            </td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <article className="rounded-lg border border-purple-100 bg-white p-4">
                    <h3 className="font-semibold text-gray-900">Combined skill gap analysis</h3>
                    <h4 className="mt-3 text-sm font-medium text-gray-800">Missing across multiple jobs</h4>
                    <p className="mt-1 text-sm text-gray-600">{skillGaps.commonMissingSkills.map((item) => `${item.skill} (${item.jobCount})`).join(", ") || "No common missing skills identified."}</p>
                    <h4 className="mt-3 text-sm font-medium text-gray-800">Job-specific missing skills</h4>
                    <p className="mt-1 text-sm text-gray-600">{skillGaps.jobSpecificMissingSkills.map((item) => `${item.skill} — ${item.companies.join(", ")}`).join("; ") || "No job-specific gaps identified."}</p>
                    <h4 className="mt-3 text-sm font-medium text-gray-800">Existing skills useful across roles</h4>
                    <p className="mt-1 text-sm text-gray-600">{skillGaps.crossJobStrengths.map((item) => `${item.skill} (${item.jobCount} jobs)`).join(", ") || "No cross-job strengths recorded."}</p>
                  </article>
                  <article className="rounded-lg border border-purple-100 bg-white p-4">
                    <h3 className="font-semibold text-gray-900">Preparation priorities</h3>
                    <ol className="mt-3 space-y-3">
                      {skillGaps.recommendations.length ? skillGaps.recommendations.map((item, index) => (
                        <li key={item.key} className="text-sm text-gray-700">
                          <span className="font-semibold">{index + 1}. {item.skill} — {item.priority} priority</span>
                          <span className="block text-xs text-gray-500">Required by {item.requiredCount} job(s); also requested by {item.companies.join(", ")}.</span>
                          {item.details[0]?.practicalTask && <span className="mt-1 block text-xs text-gray-600">Saved recommendation: {item.details[0].practicalTask}</span>}
                        </li>
                      )) : <li className="text-sm text-gray-600">No missing technical skills were recorded in the selected reports.</li>}
                    </ol>
                  </article>
                </div>
              </>
            )}
          </section>
        )}
      </main>
    </DashboardLayout>
  );
};

export default JobComparison;
