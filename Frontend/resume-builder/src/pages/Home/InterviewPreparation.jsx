import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, Bookmark, Check, Download, FileClock, MessageSquareText,
  RotateCw, Sparkles, Trash2,
} from "lucide-react";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import { downloadInterviewPreparationReport } from "../../utils/interviewPreparationReport";

const CATEGORY_OPTIONS = [
  ["TECHNICAL", "Technical"],
  ["PROJECT_BASED", "Project-based"],
  ["DSA_PROBLEM_SOLVING", "DSA and problem-solving"],
  ["WORK_EXPERIENCE", "Work experience"],
  ["HR_BEHAVIORAL", "HR and behavioral"],
  ["JOB_SPECIFIC", "Job-specific"],
  ["MISSING_SKILL", "Missing skills"],
];
const CATEGORY_LABELS = Object.fromEntries(CATEGORY_OPTIONS);
const EMPTY_QUESTIONS = [];
const formatDate = (date) => (date ? new Date(date).toLocaleString() : "Date unavailable");
const errorMessage = (error, fallback) =>
  error.response?.data?.message || error.response?.data?.error || error.message || fallback;

const InterviewPreparation = () => {
  const [resumes, setResumes] = useState([]);
  const [resumeId, setResumeId] = useState("");
  const [history, setHistory] = useState([]);
  const [historySearch, setHistorySearch] = useState("");
  const [historyPage, setHistoryPage] = useState(0);
  const [historyPages, setHistoryPages] = useState(0);
  const [historySource, setHistorySource] = useState("saved");
  const [selectedAnalysisId, setSelectedAnalysisId] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [difficulty, setDifficulty] = useState("BEGINNER");
  const [questionCount, setQuestionCount] = useState(10);
  const [categories, setCategories] = useState(["TECHNICAL", "PROJECT_BASED", "DSA_PROBLEM_SOLVING", "HR_BEHAVIORAL"]);
  const [sessions, setSessions] = useState([]);
  const [session, setSession] = useState(null);
  const [activeQuestionId, setActiveQuestionId] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [answerDraft, setAnswerDraft] = useState("");
  const [showExpectedAnswer, setShowExpectedAnswer] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    axiosInstance.get(API_PATHS.RESUME.GET_ALL)
      .then((response) => {
        const values = Array.isArray(response.data) ? response.data : [];
        setResumes(values);
        if (values.length) setResumeId(values[0]._id);
      })
      .catch((requestError) => setError(errorMessage(requestError, "Could not load resumes.")))
      .finally(() => setIsLoading(false));
  }, []);

  const loadSessions = useCallback(async () => {
    if (!resumeId) {
      setSessions([]);
      return;
    }
    try {
      const response = await axiosInstance.get(API_PATHS.INTERVIEW_PREPARATION.SESSIONS, {
        params: { resumeId },
      });
      setSessions(Array.isArray(response.data) ? response.data : []);
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not load interview preparation history."));
    }
  }, [resumeId]);

  useEffect(() => {
    if (!resumeId) return undefined;
    const timer = window.setTimeout(async () => {
      try {
        const response = await axiosInstance.get(API_PATHS.ANALYSIS_HISTORY.LIST, {
          params: {
            page: historyPage,
            size: 50,
            resumeId,
            search: historySearch.trim() || undefined,
            sortBy: "newest",
          },
        });
        setHistory(Array.isArray(response.data?.items) ? response.data.items : []);
        setHistoryPages(response.data?.totalPages || 0);
      } catch (requestError) {
        setError(errorMessage(requestError, "Could not load analyzed jobs."));
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [resumeId, historyPage, historySearch]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const questions = session?.questions || EMPTY_QUESTIONS;
  const filteredQuestions = useMemo(() => questions.filter((question) =>
    (!categoryFilter || question.category === categoryFilter) &&
    (!difficultyFilter || question.difficulty === difficultyFilter)
  ), [questions, categoryFilter, difficultyFilter]);

  const activeQuestion = filteredQuestions.find((question) => question.questionId === activeQuestionId)
    || filteredQuestions[0]
    || null;
  const activeIndex = activeQuestion
    ? filteredQuestions.findIndex((question) => question.questionId === activeQuestion.questionId)
    : -1;
  const completedCount = questions.filter((question) => question.completed).length;
  const progress = questions.length ? Math.round((completedCount / questions.length) * 100) : 0;
  const selectedResume = resumes.find((resume) => resume._id === resumeId);
  const completedBatches = session?.batches || [];
  const generationDisabled = !resumeId || categories.length === 0 || isGenerating ||
    (historySource === "saved" ? !selectedAnalysisId : !jobDescription.trim());

  useEffect(() => {
    if (!activeQuestionId || !filteredQuestions.some((question) => question.questionId === activeQuestionId)) {
      setActiveQuestionId(filteredQuestions[0]?.questionId || "");
    }
  }, [activeQuestionId, filteredQuestions]);

  useEffect(() => {
    setAnswerDraft(activeQuestion?.userAnswer || "");
    setShowExpectedAnswer(false);
  }, [activeQuestion?.questionId, activeQuestion?.userAnswer]);

  const refreshSessionLists = async (value) => {
    setSession(value);
    setActiveQuestionId(value.questions?.[0]?.questionId || "");
    setAnswerDraft(value.questions?.[0]?.userAnswer || "");
    await loadSessions();
  };

  const openSession = async (id) => {
    setError("");
    setNotice("");
    try {
      const response = await axiosInstance.get(API_PATHS.INTERVIEW_PREPARATION.SESSION(id));
      await refreshSessionLists(response.data);
      setCategoryFilter("");
      setDifficultyFilter("");
    } catch (requestError) {
      setError(errorMessage(requestError, "This saved practice session is unavailable."));
      loadSessions();
    }
  };

  const generateQuestions = async (event) => {
    event.preventDefault();
    if (generationDisabled) return;
    setIsGenerating(true);
    setError("");
    setNotice("");
    try {
      const request = {
        difficulty,
        questionCount: Number(questionCount),
        categories,
        ...(historySource === "saved"
          ? { jobAnalysisId: selectedAnalysisId }
          : { companyName, jobTitle, jobDescription }),
      };
      const response = await axiosInstance.post(
        API_PATHS.INTERVIEW_PREPARATION.GENERATE(resumeId),
        request
      );
      await refreshSessionLists(response.data);
      setNotice("Practice questions are saved. You can resume this session later.");
      setCategoryFilter("");
      setDifficultyFilter("");
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not create interview practice questions."));
    } finally {
      setIsGenerating(false);
    }
  };

  const saveQuestion = useCallback(async (question, changes = {}) => {
    if (!session || !question) return;
    setSaveError("");
    try {
      const response = await axiosInstance.patch(
        API_PATHS.INTERVIEW_PREPARATION.UPDATE_QUESTION(session.id, question.questionId),
        { answer: answerDraft, ...changes }
      );
      setSession(response.data);
      setSessions((current) => current.map((item) => item.id === response.data.id ? response.data : item));
    } catch (requestError) {
      setSaveError(errorMessage(requestError, "Your practice progress could not be saved."));
    }
  }, [answerDraft, session]);

  useEffect(() => {
    if (!activeQuestion || answerDraft === (activeQuestion.userAnswer || "")) return undefined;
    const timer = window.setTimeout(() => saveQuestion(activeQuestion), 700);
    return () => window.clearTimeout(timer);
  }, [activeQuestion, answerDraft, saveQuestion]);

  const changeQuestion = (nextIndex) => {
    if (!filteredQuestions[nextIndex]) return;
    if (activeQuestion) saveQuestion(activeQuestion);
    const next = filteredQuestions[nextIndex];
    setActiveQuestionId(next.questionId);
  };

  const evaluateAnswer = async () => {
    if (!session || !activeQuestion || !answerDraft.trim()) return;
    setIsEvaluating(true);
    setError("");
    try {
      const response = await axiosInstance.post(
        API_PATHS.INTERVIEW_PREPARATION.EVALUATE_ANSWER(session.id, activeQuestion.questionId),
        { answer: answerDraft }
      );
      setSession(response.data);
      setSessions((current) => current.map((item) => item.id === response.data.id ? response.data : item));
      setNotice("AI-generated practice feedback is ready. It is not an official interview result.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not evaluate this practice answer."));
    } finally {
      setIsEvaluating(false);
    }
  };

  const retryBatch = async (index) => {
    if (!session) return;
    setError("");
    try {
      const response = await axiosInstance.post(
        API_PATHS.INTERVIEW_PREPARATION.RETRY_BATCH(session.id, index)
      );
      await refreshSessionLists(response.data);
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not retry this question batch."));
    }
  };

  const deleteSession = async (item) => {
    if (!window.confirm("Delete this interview preparation session and its practice answers?")) return;
    try {
      await axiosInstance.delete(API_PATHS.INTERVIEW_PREPARATION.DELETE_SESSION(item.id));
      setSessions((current) => current.filter((value) => value.id !== item.id));
      if (session?.id === item.id) setSession(null);
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not delete the saved session."));
    }
  };

  const toggleCategory = (category) => {
    setCategories((current) => current.includes(category)
      ? current.filter((item) => item !== category)
      : [...current, category]);
  };

  return (
    <DashboardLayout>
      <main className="px-4 pb-8 md:px-0">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold text-gray-900">
              <MessageSquareText className="text-purple-700" size={24} /> Interview Preparation
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              Practice with personalized, AI-generated prompts grounded in your resume and the target job.
            </p>
          </div>
          <Link to="/job-analysis-history" className="text-sm font-medium text-purple-700 hover:text-purple-900">Job analysis history</Link>
        </div>

        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</p>}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5">
            <form onSubmit={generateQuestions} className="rounded-lg border border-purple-100 bg-white p-4">
              <h2 className="font-semibold text-gray-900">Build a practice set</h2>
              {isLoading ? <p className="py-5 text-sm text-gray-600">Loading your resumes...</p> : (
                <>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="text-sm font-medium text-gray-700">
                      Resume
                      <select className="form-input mt-1" value={resumeId} onChange={(event) => {
                        setResumeId(event.target.value);
                        setSession(null);
                        setSelectedAnalysisId("");
                        setHistoryPage(0);
                      }}>
                        <option value="">Select a resume</option>
                        {resumes.map((resume) => <option key={resume._id} value={resume._id}>{resume.title || "Untitled resume"}</option>)}
                      </select>
                    </label>
                    <label className="text-sm font-medium text-gray-700">
                      Interview difficulty
                      <select className="form-input mt-1" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
                        <option value="BEGINNER">Beginner</option>
                        <option value="INTERMEDIATE">Intermediate</option>
                        <option value="ADVANCED">Advanced</option>
                      </select>
                    </label>
                    <label className="text-sm font-medium text-gray-700">
                      Number of questions
                      <select className="form-input mt-1" value={questionCount} onChange={(event) => setQuestionCount(Number(event.target.value))}>
                        {[10, 15, 25].map((count) => <option key={count} value={count}>{count} questions</option>)}
                      </select>
                    </label>
                    <fieldset className="text-sm text-gray-700 sm:col-span-2">
                      <legend className="font-medium">Interview categories</legend>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {CATEGORY_OPTIONS.map(([value, label]) => (
                          <label key={value} className="flex items-center gap-2">
                            <input type="checkbox" className="accent-purple-700" checked={categories.includes(value)} onChange={() => toggleCategory(value)} />
                            {label}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <input type="radio" name="jobSource" value="saved" checked={historySource === "saved"} onChange={() => setHistorySource("saved")} />
                      Use analyzed job
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="radio" name="jobSource" value="manual" checked={historySource === "manual"} onChange={() => setHistorySource("manual")} />
                      Enter job details
                    </label>
                  </div>

                  {historySource === "saved" ? (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input className="form-input" placeholder="Search company or job title" value={historySearch} onChange={(event) => { setHistorySearch(event.target.value); setHistoryPage(0); }} aria-label="Search analyzed jobs by company or title" />
                      <select className="form-input" value={selectedAnalysisId} onChange={(event) => setSelectedAnalysisId(event.target.value)} aria-label="Select a previously analyzed job">
                        <option value="">Select a completed analysis</option>
                        {history.map((item) => <option key={item.id} value={item.id}>{item.jobTitle || "Untitled role"} · {item.companyName || "Company"} · {item.resumeTitle || "Resume"}</option>)}
                      </select>
                      {historyPages > 1 && <div className="flex items-center gap-2 text-xs text-gray-600 sm:col-span-2">
                        <button type="button" className="btn-small-light" disabled={historyPage === 0} onClick={() => setHistoryPage((current) => Math.max(0, current - 1))}>Previous jobs</button>
                        Page {historyPage + 1} of {historyPages}
                        <button type="button" className="btn-small-light" disabled={historyPage + 1 >= historyPages} onClick={() => setHistoryPage((current) => current + 1)}>More jobs</button>
                      </div>}
                    </div>
                  ) : (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input className="form-input" maxLength={200} placeholder="Company name (optional)" value={companyName} onChange={(event) => setCompanyName(event.target.value)} />
                      <input className="form-input" maxLength={200} placeholder="Job title (optional)" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} />
                      <textarea className="form-input min-h-36 sm:col-span-2" maxLength={20000} placeholder="Paste the job description (up to 20,000 characters)" value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} />
                      <p className="text-right text-xs text-gray-500 sm:col-span-2">{jobDescription.length}/20,000 characters</p>
                    </div>
                  )}
                  <button type="submit" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-purple-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-800 disabled:cursor-not-allowed disabled:opacity-50" disabled={generationDisabled}>
                    <Sparkles size={16} /> {isGenerating ? "Preparing questions..." : "Generate Practice Questions"}
                  </button>
                  <p className="mt-2 text-xs text-gray-500">Identical requests reuse saved questions. New requests use bounded batches; successful batches remain saved if another batch fails.</p>
                </>
              )}
            </form>

            {session && (
              <section className="rounded-lg border border-purple-100 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-gray-900">{session.jobTitle || "Interview practice"}{session.companyName ? ` · ${session.companyName}` : ""}</h2>
                    <p className="mt-1 text-xs text-gray-600">{session.resumeTitle} · {session.difficulty} · Saved {formatDate(session.createdAt)}</p>
                    <p className="mt-1 text-xs text-gray-500">Practice questions, not actual company interview questions.</p>
                  </div>
                  <button type="button" className="btn-small-light" onClick={() => downloadInterviewPreparationReport(session)} disabled={!questions.length}>
                    <Download size={15} /> Download preparation guide
                  </button>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs text-gray-600">
                    <span>Preparation progress</span><span>{completedCount}/{questions.length} completed · {progress}%</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-purple-600 transition-all" style={{ width: `${progress}%` }} />
                  </div>
                </div>

                {completedBatches.some((batch) => batch.status !== "COMPLETE") && (
                  <div className="mt-4 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-sm font-medium text-amber-900">Some question batches need attention.</p>
                    {completedBatches.filter((batch) => batch.status !== "COMPLETE").map((batch) => (
                      <div key={batch.index} className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                        <span>Batch {batch.index + 1} · {batch.status}{batch.error ? ` · ${batch.error}` : ""}</span>
                        {(batch.status === "FAILED" || batch.status === "PENDING") && <button type="button" className="btn-small-light" onClick={() => retryBatch(batch.index)}><RotateCw size={14} /> {batch.status === "PENDING" ? "Resume this batch" : "Retry this batch"}</button>}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-xs font-medium text-gray-700">Filter category
                    <select className="form-input mt-1" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                      <option value="">All categories</option>
                      {CATEGORY_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-gray-700">Filter difficulty
                    <select className="form-input mt-1" value={difficultyFilter} onChange={(event) => setDifficultyFilter(event.target.value)}>
                      <option value="">All difficulties</option>
                      <option value="BEGINNER">Beginner</option>
                      <option value="INTERMEDIATE">Intermediate</option>
                      <option value="ADVANCED">Advanced</option>
                    </select>
                  </label>
                </div>

                {!activeQuestion ? (
                  <p className="mt-5 rounded-lg bg-gray-50 p-5 text-sm text-gray-600">No generated questions match these filters yet.</p>
                ) : (
                  <article className="mt-4 rounded-lg border border-gray-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">
                        Question {activeIndex + 1} of {filteredQuestions.length} · {CATEGORY_LABELS[activeQuestion.category] || activeQuestion.category} · {activeQuestion.difficulty}
                      </p>
                      <button type="button" className={`inline-flex items-center gap-1 text-xs ${activeQuestion.bookmarked ? "text-amber-700" : "text-gray-500"}`} onClick={() => saveQuestion(activeQuestion, { bookmarked: !activeQuestion.bookmarked })}>
                        <Bookmark size={15} fill={activeQuestion.bookmarked ? "currentColor" : "none"} />
                        {activeQuestion.bookmarked ? "Bookmarked" : "Bookmark"}
                      </button>
                    </div>
                    <h3 className="mt-3 text-lg font-semibold leading-7 text-gray-900">{activeQuestion.questionText}</h3>
                    <p className="mt-2 text-sm text-gray-600">{activeQuestion.reasonForAsking}</p>
                    {(activeQuestion.relatedSkillOrProject || activeQuestion.relatedJobRequirement) && (
                      <p className="mt-2 text-xs text-gray-500">
                        {activeQuestion.relatedSkillOrProject && `Resume skill / project: ${activeQuestion.relatedSkillOrProject}`}
                        {activeQuestion.relatedSkillOrProject && activeQuestion.relatedJobRequirement && " · "}
                        {activeQuestion.relatedJobRequirement && `Job requirement: ${activeQuestion.relatedJobRequirement}`}
                      </p>
                    )}
                    <label className="mt-4 block text-sm font-medium text-gray-800" htmlFor="practice-answer">Your practice answer</label>
                    <textarea
                      id="practice-answer"
                      className="form-input mt-1 min-h-32"
                      maxLength={5000}
                      value={answerDraft}
                      onChange={(event) => setAnswerDraft(event.target.value)}
                      placeholder="Write your answer here. It is saved to this private practice session."
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-gray-500">{answerDraft.length}/5,000 characters {saveError && <span className="text-rose-700">{saveError}</span>}</span>
                      <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input type="checkbox" className="accent-purple-700" checked={Boolean(activeQuestion.completed)} onChange={(event) => saveQuestion(activeQuestion, { completed: event.target.checked })} />
                        Mark completed
                      </label>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button type="button" className="btn-small-light" disabled={activeIndex <= 0} onClick={() => changeQuestion(activeIndex - 1)}><ArrowLeft size={15} /> Previous</button>
                      <button type="button" className="btn-small-light" disabled={activeIndex < 0 || activeIndex >= filteredQuestions.length - 1} onClick={() => changeQuestion(activeIndex + 1)}>Next <ArrowRight size={15} /></button>
                      <button type="button" className="btn-small-light" onClick={() => setShowExpectedAnswer((value) => !value)}>
                        {showExpectedAnswer ? "Hide suggested answer" : "Reveal suggested answer"}
                      </button>
                      <button type="button" className="btn-small-light" disabled={!answerDraft.trim() || isEvaluating} onClick={evaluateAnswer}>
                        {isEvaluating ? "Evaluating..." : "Request AI feedback"}
                      </button>
                    </div>
                    {showExpectedAnswer && (
                      <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-4">
                        <h4 className="font-semibold text-green-900">Suggested answer for practice</h4>
                        <p className="mt-2 whitespace-pre-wrap text-sm text-gray-800">{activeQuestion.expectedAnswer}</p>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
                          {(activeQuestion.importantAnswerPoints || []).map((point, index) => <li key={`${point}-${index}`}>{point}</li>)}
                        </ul>
                        {(activeQuestion.commonMistakes || []).length > 0 && <p className="mt-3 text-xs text-rose-800">Avoid: {activeQuestion.commonMistakes.join("; ")}</p>}
                        {activeQuestion.followUpQuestion && <p className="mt-3 text-sm text-gray-700"><strong>Follow-up:</strong> {activeQuestion.followUpQuestion}</p>}
                      </div>
                    )}
                    {activeQuestion.evaluation && (
                      <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
                        <h4 className="font-semibold text-blue-900">AI-generated practice feedback · {activeQuestion.evaluation.score}/10</h4>
                        <p className="mt-1 text-xs text-blue-800">Not an official interview result. Coding feedback does not verify execution or test cases.</p>
                        <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                          <p><strong>Technical correctness:</strong> {activeQuestion.evaluation.technicalCorrectness}</p>
                          <p><strong>Completeness:</strong> {activeQuestion.evaluation.completeness}</p>
                          <p><strong>Clarity:</strong> {activeQuestion.evaluation.clarity}</p>
                        </div>
                        {activeQuestion.evaluation.correctPoints?.length > 0 && <p className="mt-2 text-sm"><strong>Correct points:</strong> {activeQuestion.evaluation.correctPoints.join("; ")}</p>}
                        {activeQuestion.evaluation.missingConcepts?.length > 0 && <p className="mt-2 text-sm"><strong>Missing concepts:</strong> {activeQuestion.evaluation.missingConcepts.join("; ")}</p>}
                        {activeQuestion.evaluation.improvementSuggestions?.length > 0 && <p className="mt-2 text-sm"><strong>Suggestions:</strong> {activeQuestion.evaluation.improvementSuggestions.join("; ")}</p>}
                        <p className="mt-2 text-sm"><strong>Example improved answer:</strong> {activeQuestion.evaluation.exampleImprovedAnswer}</p>
                      </div>
                    )}
                  </article>
                )}
              </section>
            )}
          </div>

          <aside className="h-fit rounded-lg border border-purple-100 bg-white p-4 xl:sticky xl:top-20">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-gray-900">Saved practice sessions</h2>
              <FileClock size={17} className="text-purple-700" />
            </div>
            {!sessions.length ? (
              <p className="mt-3 text-sm text-gray-600">Sessions you generate will be saved here so you can resume later.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {sessions.map((item) => {
                  const done = (item.questions || []).filter((question) => question.completed).length;
                  return (
                    <div key={item.id} className={`rounded-lg border p-3 ${session?.id === item.id ? "border-purple-300 bg-purple-50" : "border-gray-100"}`}>
                      <button type="button" className="block w-full text-left" onClick={() => openSession(item.id)}>
                        <span className="block truncate text-sm font-medium text-gray-900">{item.jobTitle || "Interview practice"}{item.companyName ? ` · ${item.companyName}` : ""}</span>
                        <span className="mt-1 block text-xs text-gray-600">{item.resumeTitle} · {done}/{(item.questions || []).length} completed</span>
                        <span className="mt-1 block text-xs text-gray-500">{formatDate(item.updatedAt)}</span>
                      </button>
                      <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs text-rose-700 hover:underline" onClick={() => deleteSession(item)}><Trash2 size={13} /> Delete session</button>
                    </div>
                  );
                })}
              </div>
            )}
            {selectedResume && <p className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500">Sessions shown for {selectedResume.title || "selected resume"}.</p>}
          </aside>
        </div>
      </main>
    </DashboardLayout>
  );
};

export default InterviewPreparation;
