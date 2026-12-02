import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BarChart3,
  BriefcaseBusiness,
  CircleAlert,
  CircleCheck,
  FileClock,
  FileText,
  FileUp,
  MessageSquareText,
  PenLine,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import moment from "moment";
import toast from "react-hot-toast";
import { UserContext } from "../../context/userContext";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import ResumeSummaryCard from "../../components/Cards/ResumeSummaryCard";
import CreateResumeForm from "./CreateResumeForm";
import Modal from "../../components/Modal";
import { getResumeInsights } from "../../utils/resumeInsights";

const Dashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useContext(UserContext);
  const [openCreateModal, setOpenCreateModal] = useState(false);
  const [allResumes, setAllResumes] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const fetchAllResumes = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await axiosInstance.get(API_PATHS.RESUME.GET_ALL);
      if (!Array.isArray(response.data)) {
        throw new Error("The resume list response was invalid.");
      }
      setAllResumes(response.data);
    } catch (error) {
      console.error("Error fetching resumes:", error);
      setLoadError("We couldn't load your resumes. Check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllResumes();
  }, [fetchAllResumes]);

  useEffect(() => {
    if (location.hash === "#resumes") {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth";
      document.getElementById("resumes")?.scrollIntoView({ behavior, block: "start" });
    }
  }, [location.hash]);

  const resumes = useMemo(() => (Array.isArray(allResumes) ? allResumes : []), [allResumes]);
  const resumeMetrics = useMemo(() => resumes.map((resume) => getResumeInsights(resume)), [resumes]);
  const completedResumes = resumeMetrics.filter(
    (metrics) => metrics.completionPercentage === 100
  ).length;
  const incompleteResumes = resumes.length - completedResumes;
  const averageScore = resumes.length
    ? Math.round(resumeMetrics.reduce((total, metrics) => total + metrics.score, 0) / resumes.length)
    : 0;
  const firstResumeRoute = resumes[0]?._id ? `/resume/${resumes[0]._id}` : "/dashboard#resumes";

  const metrics = [
    { label: "Total Resumes", value: resumes.length, icon: <FileText size={20} />, color: "text-indigo-700", bg: "bg-indigo-50" },
    { label: "Completed Resumes", value: completedResumes, icon: <CircleCheck size={20} />, color: "text-emerald-700", bg: "bg-emerald-50" },
    { label: "Incomplete Resumes", value: incompleteResumes, icon: <CircleAlert size={20} />, color: "text-amber-700", bg: "bg-amber-50" },
    { label: "Average Resume Score", value: `${averageScore}/100`, icon: <Award size={20} />, color: "text-violet-700", bg: "bg-violet-50" },
  ];

  const careerTools = [
    {
      title: "Job Compatibility Analyzer",
      description: "Compare a resume with a role, review evidence, and identify areas to improve.",
      icon: <BriefcaseBusiness size={19} />,
      to: firstResumeRoute,
      color: "bg-indigo-50 text-indigo-700",
      action: "Open analyzer",
    },
    {
      title: "Skill Gap Analysis",
      description: "Explore skill matches, missing requirements, and a practical learning roadmap.",
      icon: <Sparkles size={19} />,
      to: firstResumeRoute,
      color: "bg-violet-50 text-violet-700",
      action: "Analyze a resume",
    },
    {
      title: "Job Comparison",
      description: "Compare saved job analyses and see how their requirements differ.",
      icon: <BarChart3 size={19} />,
      to: "/job-comparison",
      color: "bg-sky-50 text-sky-700",
      action: "Compare jobs",
    },
    {
      title: "AI Interview Preparation",
      description: "Practice role-specific questions and keep your preparation progress in one place.",
      icon: <MessageSquareText size={19} />,
      to: "/interview-preparation",
      color: "bg-emerald-50 text-emerald-700",
      action: "Start practicing",
    },
    {
      title: "AI Cover Letter Generator",
      description: "Draft a tailored cover letter from your resume and the job details you provide.",
      icon: <PenLine size={19} />,
      to: "/cover-letters",
      color: "bg-rose-50 text-rose-700",
      action: "Create a letter",
    },
  ];

  const handleResumeCreated = () => fetchAllResumes();
  const handleDeleteResume = async (resumeId) => {
    try {
      await axiosInstance.delete(API_PATHS.RESUME.DELETE(resumeId));
      setAllResumes((current) => current.filter((resume) => resume._id !== resumeId));
      toast.success("Resume deleted.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not delete this resume. Please try again.");
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-9">
        <section className="relative overflow-hidden rounded-3xl border border-indigo-100 bg-white px-6 py-7 shadow-sm shadow-slate-200/50 sm:px-8 sm:py-9 lg:px-10">
          <div className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-indigo-100/70 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-36 right-40 h-64 w-64 rounded-full bg-violet-100/60 blur-3xl" />
          <div className="relative max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50/80 px-3 py-1.5 text-xs font-semibold text-indigo-700">
              <Sparkles size={14} /> Your career workspace
            </span>
            <h1 className="mt-5 font-heading text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Welcome back{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
              Build a clear picture of your experience, tailor your resume, and prepare for the next opportunity.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setOpenCreateModal(true)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-200 transition duration-200 hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow-md"
              >
                <FileText size={17} /> Create Resume
              </button>
              <Link
                to="/resume/import"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:bg-indigo-50/60 hover:text-indigo-700"
              >
                <FileUp size={17} /> Import Resume
              </Link>
            </div>
          </div>
        </section>

        <section aria-label="Resume statistics">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">At a glance</p>
              <h2 className="mt-1 font-heading text-xl font-bold tracking-tight text-slate-900">Your resume overview</h2>
            </div>
            <span className="hidden text-xs text-slate-500 sm:block">Scores are rule-based estimates</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map(({ label, value, icon, color, bg }) => (
              <article key={label} className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-200/40 transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-5">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${bg} ${color}`}>
                  {icon}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
                  <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                    {allResumes === null ? (isLoading ? "—" : "0") : value}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="career-tools-title">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Career toolkit</p>
              <h2 id="career-tools-title" className="mt-1 font-heading text-xl font-bold tracking-tight text-slate-900">Tools for your next move</h2>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {careerTools.map(({ title, description, icon, to, color, action }) => (
              <Link
                key={title}
                to={to}
                className="group flex min-h-44 flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-200/30 transition duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg hover:shadow-indigo-100/60"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${color}`}>
                    {icon}
                  </span>
                  <ArrowRight size={17} className="mt-1 text-slate-300 transition group-hover:translate-x-1 group-hover:text-indigo-600" />
                </div>
                <h3 className="mt-4 text-[15px] font-semibold text-slate-900">{title}</h3>
                <p className="mt-1.5 flex-1 text-sm leading-5 text-slate-500">{description}</p>
                <span className="mt-4 text-xs font-semibold text-indigo-700">{action}</span>
              </Link>
            ))}
          </div>
        </section>

        <section id="resumes" className="scroll-mt-6" aria-labelledby="resume-list-title">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Workspace</p>
              <h2 id="resume-list-title" className="mt-1 font-heading text-xl font-bold tracking-tight text-slate-900">My Resumes</h2>
            </div>
            {resumes.length > 0 && (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                {resumes.length} {resumes.length === 1 ? "resume" : "resumes"}
              </span>
            )}
          </div>

          {loadError && (
            <div role="alert" className="mb-5 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between">
              <span>{loadError}</span>
              <button type="button" className="inline-flex items-center gap-2 self-start rounded-lg border border-rose-200 bg-white px-3 py-2 font-medium hover:bg-rose-100 sm:self-auto" onClick={fetchAllResumes} disabled={isLoading}>
                <RefreshCw size={15} className={isLoading ? "animate-spin" : ""} />
                {isLoading ? "Retrying..." : "Try again"}
              </button>
            </div>
          )}

          {isLoading && allResumes === null && !loadError && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((item) => <div key={item} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white p-4"><div className="h-40 rounded-xl bg-slate-100" /><div className="mt-4 h-4 w-2/3 rounded bg-slate-100" /><div className="mt-3 h-3 w-1/2 rounded bg-slate-100" /></div>)}
            </div>
          )}

          {!isLoading && !loadError && resumes.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <FileText size={22} />
              </span>
              <h3 className="mt-4 font-heading text-lg font-bold text-slate-900">Your resume workspace is ready</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                Create a resume or import an existing PDF to start organizing your experience.
              </p>
            </div>
          )}

          {!isLoading && resumes.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {resumes.map((resume, index) => (
                <ResumeSummaryCard
                  key={resume?._id || `resume-${index}`}
                  imgUrl={resume?.thumbnailLink || null}
                  title={resume?.title || "Untitled Resume"}
                  completionPercentage={resumeMetrics[index]?.completionPercentage || 0}
                  lastUpdated={resume?.updatedAt ? moment(resume.updatedAt).format("Do MMM YYYY") : "Not updated yet"}
                  onSelect={() => navigate(`/resume/${resume?._id}`)}
                  onDelete={() => handleDeleteResume(resume?._id)}
                />
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><FileClock size={18} /></span>
            <div>
              <p className="text-sm font-semibold text-slate-800">Pick up where you left off</p>
              <p className="mt-0.5 text-xs text-slate-500">Review saved results from your previous job analyses.</p>
            </div>
          </div>
          <Link to="/job-analysis-history" className="inline-flex items-center gap-2 self-start rounded-lg px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 sm:self-auto">
            Analysis history <ArrowRight size={16} />
          </Link>
        </section>
      </div>

      <Modal isOpen={openCreateModal} onClose={() => setOpenCreateModal(false)} hideHeader>
        <CreateResumeForm onResumeCreated={handleResumeCreated} onClose={() => setOpenCreateModal(false)} />
      </Modal>
    </DashboardLayout>
  );
};

export default Dashboard;
