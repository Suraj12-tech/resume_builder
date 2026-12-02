import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, FileClock, Search, Trash2 } from "lucide-react";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import ResumeInsightsPanel from "../../components/ResumeInsightsPanel";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import { downloadJobAnalysisReport } from "../../utils/jobAnalysisReport";

const EMPTY_STATS = {
  totalAnalyzed: 0,
  averageScore: 0,
  highestScore: 0,
  eligibleJobs: 0,
  mostMissingSkills: [],
};

const formatDate = (date) => (date ? new Date(date).toLocaleString() : "Date unavailable");

const JobAnalysisHistory = () => {
  const { analysisId } = useParams();
  const navigate = useNavigate();
  const [records, setRecords] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [detail, setDetail] = useState(null);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [search, setSearch] = useState("");
  const [resumeId, setResumeId] = useState("");
  const [eligibility, setEligibility] = useState("");
  const [scoreFilter, setScoreFilter] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchRecords = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const params = {
        page,
        size: 10,
        search: search.trim() || undefined,
        resumeId: resumeId || undefined,
        eligibility: eligibility || undefined,
        sortBy,
      };
      if (scoreFilter === "high") params.minScore = 75;
      if (scoreFilter === "low") params.maxScore = 49;
      if (scoreFilter === "mid") {
        params.minScore = 50;
        params.maxScore = 74;
      }
      const [listResponse, statsResponse] = await Promise.all([
        axiosInstance.get(API_PATHS.ANALYSIS_HISTORY.LIST, { params }),
        axiosInstance.get(API_PATHS.ANALYSIS_HISTORY.STATS),
      ]);
      setRecords(listResponse.data.items || []);
      setTotalPages(listResponse.data.totalPages || 0);
      setStats(statsResponse.data || EMPTY_STATS);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load saved job analyses.");
    } finally {
      setIsLoading(false);
    }
  }, [page, search, resumeId, eligibility, scoreFilter, sortBy]);

  const fetchDetail = useCallback(async () => {
    if (!analysisId) return;
    setIsLoading(true);
    setError("");
    try {
      const response = await axiosInstance.get(API_PATHS.ANALYSIS_HISTORY.GET(analysisId));
      setDetail(response.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load this historical report.");
    } finally {
      setIsLoading(false);
    }
  }, [analysisId]);

  useEffect(() => {
    axiosInstance.get(API_PATHS.RESUME.GET_ALL)
      .then((response) => setResumes(Array.isArray(response.data) ? response.data : []))
      .catch(() => setResumes([]));
  }, []);

  useEffect(() => {
    if (analysisId) fetchDetail();
    else fetchRecords();
  }, [analysisId, fetchDetail, fetchRecords]);

  const deleteRecord = async (id) => {
    if (!window.confirm("Delete this saved job analysis?")) return;
    try {
      await axiosInstance.delete(API_PATHS.ANALYSIS_HISTORY.DELETE(id));
      if (analysisId) navigate("/job-analysis-history");
      else fetchRecords();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not delete this analysis.");
    }
  };

  const downloadReport = (record) => {
    downloadJobAnalysisReport({
      companyName: record.companyName,
      jobTitle: record.jobTitle,
      analysis: record.analysis,
      generatedAt: record.createdAt,
    });
  };

  const reanalyze = (record) => {
    try {
      window.sessionStorage.setItem(`job-analysis-inputs:${record.resumeId}`, JSON.stringify({
        companyName: record.companyName || "",
        jobTitle: record.jobTitle || "",
        jobDescription: record.jobDescription || "",
      }));
      navigate(`/resume/${record.resumeId}`);
    } catch {
      setError("Could not prepare the saved job details for reanalysis.");
    }
  };

  if (analysisId) {
    return (
      <DashboardLayout>
        <div className="px-4 pb-8 md:px-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Link to="/job-analysis-history" className="inline-flex items-center gap-2 text-sm font-medium text-purple-700 hover:text-purple-900">
              <ArrowLeft size={16} /> Back to analysis history
            </Link>
            {detail && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-small-light" onClick={() => downloadReport(detail)}>
                  <Download size={15} /> Download PDF
                </button>
                <button type="button" className="btn-small-light" onClick={() => reanalyze(detail)}>
                  Reanalyze with current resume
                </button>
                <button type="button" className="btn-small-light text-rose-700" onClick={() => deleteRecord(detail.id)}>
                  <Trash2 size={15} /> Delete
                </button>
              </div>
            )}
          </div>
          {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {isLoading && <div className="rounded-lg border border-purple-100 bg-white p-8 text-center text-sm text-gray-600">Loading saved report...</div>}
          {detail && !isLoading && (
            <ResumeInsightsPanel
              resume={{}}
              resumeId={detail.resumeId}
              readOnly
              historicalAnalysis={detail.analysis}
              originalGeneratedAt={detail.createdAt}
              resumeChanged={Boolean(detail.analysis?.resumeChanged)}
              initialCompanyName={detail.companyName}
              initialJobTitle={detail.jobTitle}
              initialJobDescription={detail.jobDescription}
            />
          )}
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="px-4 pb-8 md:px-0">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Job Analysis History</h1>
            <p className="mt-1 text-sm text-gray-600">Your saved compatibility reports stay available after the temporary AI cache expires.</p>
          </div>
          <Link to="/dashboard" className="text-sm font-medium text-purple-700 hover:text-purple-900">Back to dashboard</Link>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Jobs analyzed", stats.totalAnalyzed],
            ["Average compatibility", `${stats.averageScore}%`],
            ["Highest compatibility", `${stats.highestScore}%`],
            ["Eligible jobs", stats.eligibleJobs],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-purple-100 bg-white p-4">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
            </div>
          ))}
        </div>

        {stats.mostMissingSkills?.length > 0 && (
          <div className="mb-5 rounded-lg border border-purple-100 bg-white p-4">
            <h2 className="text-sm font-semibold text-gray-800">Most frequently missing skills</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {stats.mostMissingSkills.map(({ skill, count }) => (
                <span key={skill} className="rounded-full bg-rose-50 px-3 py-1 text-xs text-rose-800">{skill} · {count}</span>
              ))}
            </div>
          </div>
        )}

        <div className="mb-4 grid grid-cols-1 gap-3 rounded-lg border border-purple-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="relative">
            <Search size={16} className="absolute left-3 top-3 text-gray-400" />
            <input className="form-input pl-9" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search company or role" aria-label="Search company or job title" />
          </label>
          <select className="form-input" value={resumeId} onChange={(event) => { setResumeId(event.target.value); setPage(0); }} aria-label="Filter by resume">
            <option value="">All resumes</option>
            {resumes.map((resume) => <option key={resume._id} value={resume._id}>{resume.title || "Untitled resume"}</option>)}
          </select>
          <select className="form-input" value={eligibility} onChange={(event) => { setEligibility(event.target.value); setPage(0); }} aria-label="Filter by eligibility">
            <option value="">All eligibility statuses</option>
            <option value="Eligible based on stated requirements">Eligible based on stated requirements</option>
            <option value="Potentially eligible — confirmation required">Potentially eligible</option>
            <option value="Not eligible based on stated requirements">Not eligible based on stated requirements</option>
            <option value="Insufficient information">Insufficient information</option>
            <option value="No confirmed mandatory gap identified">No confirmed gap</option>
            <option value="Mandatory requirement gap identified">Mandatory gap</option>
            <option value="Review required — evidence is incomplete">Evidence incomplete</option>
          </select>
          <select className="form-input" value={scoreFilter} onChange={(event) => { setScoreFilter(event.target.value); setPage(0); }} aria-label="Filter by compatibility score">
            <option value="">All scores</option>
            <option value="high">75–100%</option>
            <option value="mid">50–74%</option>
            <option value="low">0–49%</option>
          </select>
          <select className="form-input" value={sortBy} onChange={(event) => { setSortBy(event.target.value); setPage(0); }} aria-label="Sort history">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest">Highest compatibility</option>
            <option value="lowest">Lowest compatibility</option>
          </select>
        </div>

        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {isLoading ? (
          <div className="rounded-lg border border-purple-100 bg-white p-8 text-center text-sm text-gray-600">Loading saved analyses...</div>
        ) : records.length === 0 ? (
          <div className="rounded-lg border border-dashed border-purple-200 bg-white p-8 text-center">
            <FileClock className="mx-auto h-8 w-8 text-purple-500" />
            <p className="mt-3 font-medium text-gray-800">No saved job analyses match these filters.</p>
            <p className="mt-1 text-sm text-gray-500">Completed four-stage AI analyses will appear here.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-purple-100 bg-white">
            <div className="divide-y divide-gray-100">
              {records.map((record) => {
                const requirements = record.analysis?.requirements || [];
                const technical = requirements.filter((item) => item.isTechnical);
                const matched = technical.filter((item) => item.status === "Matched").length;
                const missing = technical.filter((item) => item.status === "Missing").length;
                return (
                  <article key={record.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <h2 className="truncate font-semibold text-gray-900">{record.jobTitle || "Untitled role"}{record.companyName ? ` · ${record.companyName}` : ""}</h2>
                      <p className="mt-1 text-sm text-gray-600">{record.resumeTitle || "Resume"} · {formatDate(record.createdAt)}</p>
                      <p className="mt-1 text-xs text-gray-500">{record.eligibilityStatus} · {matched} matched · {missing} missing</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mr-1 text-lg font-semibold text-purple-800">{record.overallScore == null ? "N/A" : `${record.overallScore}%`}</span>
                      <button type="button" className="btn-small-light" onClick={() => navigate(`/job-analysis-history/${record.id}`)}>View report</button>
                      <button type="button" className="btn-small-light" aria-label="Download compatibility PDF" onClick={() => downloadReport(record)}><Download size={15} /></button>
                      <button type="button" className="btn-small-light text-rose-700" aria-label="Delete analysis" onClick={() => deleteRecord(record.id)}><Trash2 size={15} /></button>
                    </div>
                  </article>
                );
              })}
            </div>
            <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
              <span>Page {page + 1} of {Math.max(totalPages, 1)}</span>
              <div className="flex gap-2">
                <button type="button" className="btn-small-light" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft size={15} /> Previous</button>
                <button type="button" className="btn-small-light" disabled={page + 1 >= totalPages} onClick={() => setPage((value) => value + 1)}>Next <ChevronRight size={15} /></button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default JobAnalysisHistory;
