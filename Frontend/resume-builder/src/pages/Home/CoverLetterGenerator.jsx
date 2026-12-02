import React, { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Download, FilePlus2, RefreshCw, Save, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import { downloadCoverLetterPdf } from "../../utils/coverLetterReport";

const initialForm = {
  jobTitle: "",
  companyName: "",
  jobDescription: "",
  tone: "PROFESSIONAL",
  length: "STANDARD",
};

const errorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.response?.data?.error || fallback;

const CoverLetterGenerator = () => {
  const [resumes, setResumes] = useState([]);
  const [letters, setLetters] = useState([]);
  const [resumeId, setResumeId] = useState("");
  const [form, setForm] = useState(initialForm);
  const [activeLetter, setActiveLetter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const generationInFlight = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [resumeResponse, letterResponse] = await Promise.all([
        axiosInstance.get(API_PATHS.RESUME.GET_ALL),
        axiosInstance.get(API_PATHS.COVER_LETTERS.LIST),
      ]);
      const resumeList = Array.isArray(resumeResponse.data) ? resumeResponse.data : [];
      setResumes(resumeList);
      setLetters(Array.isArray(letterResponse.data) ? letterResponse.data : []);
      setResumeId((current) => current || resumeList[0]?._id || "");
    } catch (error) {
      toast.error(errorMessage(error, "Unable to load your resumes and cover letters."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateForm = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const generate = async (event) => {
    event.preventDefault();
    if (generationInFlight.current || !resumeId) return;
    generationInFlight.current = true;
    setGenerating(true);
    try {
      const response = await axiosInstance.post(
        API_PATHS.COVER_LETTERS.GENERATE(resumeId),
        form,
      );
      setActiveLetter(response.data);
      setLetters((current) => [response.data, ...current]);
      toast.success("Cover letter generated and saved.");
    } catch (error) {
      toast.error(errorMessage(error, "Cover letter generation failed. Please try again."));
    } finally {
      generationInFlight.current = false;
      setGenerating(false);
    }
  };

  const saveLetter = async () => {
    if (!activeLetter?._id || saving) return;
    setSaving(true);
    try {
      const response = await axiosInstance.put(
        API_PATHS.COVER_LETTERS.UPDATE(activeLetter._id),
        { subject: activeLetter.subject, body: activeLetter.body },
      );
      setActiveLetter(response.data);
      setLetters((current) => current.map((letter) =>
        letter._id === response.data._id ? response.data : letter
      ));
      toast.success("Your edits have been saved.");
    } catch (error) {
      toast.error(errorMessage(error, "Unable to save your edits."));
    } finally {
      setSaving(false);
    }
  };

  const openLetter = async (id) => {
    try {
      const response = await axiosInstance.get(API_PATHS.COVER_LETTERS.GET(id));
      setActiveLetter(response.data);
    } catch (error) {
      toast.error(errorMessage(error, "Unable to open this cover letter."));
      await loadData();
    }
  };

  const deleteLetter = async (id) => {
    try {
      await axiosInstance.delete(API_PATHS.COVER_LETTERS.DELETE(id));
      setLetters((current) => current.filter((letter) => letter._id !== id));
      if (activeLetter?._id === id) setActiveLetter(null);
      toast.success("Cover letter deleted.");
    } catch (error) {
      toast.error(errorMessage(error, "Unable to delete this cover letter."));
    }
  };

  const copyLetter = async () => {
    if (!activeLetter) return;
    try {
      await navigator.clipboard.writeText(`${activeLetter.subject}\n\n${activeLetter.body}`);
      toast.success("Cover letter copied.");
    } catch {
      toast.error("Clipboard access is unavailable in this browser.");
    }
  };

  return (
    <DashboardLayout>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-gray-900">AI Cover Letter Generator</h1>
          <p className="mt-1 text-sm text-gray-600">
            Create a tailored draft using facts from your saved resume. Review it carefully before sending.
          </p>
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)]">
          <form onSubmit={generate} className="space-y-4 rounded-xl border border-purple-100 bg-white p-5 shadow-sm">
            <label className="block text-sm font-medium text-gray-700">
              Resume
              <select required value={resumeId} onChange={(event) => setResumeId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 p-2.5">
                <option value="">Select a resume</option>
                {resumes.map((resume) => (
                  <option key={resume._id} value={resume._id}>{resume.title || "Untitled Resume"}</option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-gray-700">
                Job title
                <input required maxLength={120} name="jobTitle" value={form.jobTitle} onChange={updateForm}
                  className="mt-1 w-full rounded-lg border border-gray-300 p-2.5" />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Company
                <input required maxLength={120} name="companyName" value={form.companyName} onChange={updateForm}
                  className="mt-1 w-full rounded-lg border border-gray-300 p-2.5" />
              </label>
            </div>
            <label className="block text-sm font-medium text-gray-700">
              Job description
              <textarea required minLength={40} maxLength={12000} rows={7} name="jobDescription"
                value={form.jobDescription} onChange={updateForm}
                className="mt-1 w-full rounded-lg border border-gray-300 p-2.5"
                placeholder="Paste the role responsibilities and requirements..." />
            </label>
            <p className="-mt-2 text-xs text-gray-500">The job description is sent to Gemini with resume details to generate your draft.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-gray-700">
                Tone
                <select name="tone" value={form.tone} onChange={updateForm}
                  className="mt-1 w-full rounded-lg border border-gray-300 p-2.5">
                  <option value="PROFESSIONAL">Professional</option>
                  <option value="ENTHUSIASTIC">Enthusiastic</option>
                  <option value="CONCISE">Concise</option>
                </select>
              </label>
              <label className="text-sm font-medium text-gray-700">
                Length
                <select name="length" value={form.length} onChange={updateForm}
                  className="mt-1 w-full rounded-lg border border-gray-300 p-2.5">
                  <option value="SHORT">Short</option>
                  <option value="STANDARD">Standard</option>
                  <option value="DETAILED">Detailed</option>
                </select>
              </label>
            </div>
            <button type="submit" disabled={generating || loading || !resumeId}
              className="inline-flex items-center gap-2 rounded-lg bg-purple-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-800 disabled:cursor-not-allowed disabled:opacity-60">
              {generating ? <RefreshCw size={16} className="animate-spin" /> : <FilePlus2 size={16} />}
              {generating ? "Generating..." : "Generate Cover Letter"}
            </button>
          </form>

          <section className="rounded-xl border border-purple-100 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Saved cover letters</h2>
            {loading ? <p className="text-sm text-gray-500">Loading...</p> : letters.length === 0 ? (
              <p className="text-sm text-gray-500">Generated letters will appear here.</p>
            ) : (
              <ul className="max-h-[560px] space-y-2 overflow-y-auto">
                {letters.map((letter) => (
                  <li key={letter._id} className="flex items-center gap-2 rounded-lg border border-gray-100 p-3">
                    <button type="button" onClick={() => openLetter(letter._id)}
                      className="min-w-0 flex-1 text-left hover:text-purple-700">
                      <span className="block truncate text-sm font-medium">{letter.jobTitle} · {letter.companyName}</span>
                      <span className="block text-xs text-gray-500">
                        {letter.resumeTitle} · {letter.createdAt ? new Date(letter.createdAt).toLocaleDateString() : "Saved"}
                      </span>
                    </button>
                    <button type="button" aria-label="Delete cover letter" onClick={() => deleteLetter(letter._id)}
                      className="rounded p-2 text-gray-400 hover:bg-red-50 hover:text-red-600">
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {activeLetter && (
          <section className="mt-6 rounded-xl border border-purple-100 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Review and edit your draft</h2>
                <p className="text-sm text-gray-500">{activeLetter.jobTitle} · {activeLetter.companyName}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={saveLetter} disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-60">
                  <Save size={15} />{saving ? "Saving..." : "Save edits"}
                </button>
                <button type="button" onClick={copyLetter}
                  className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-gray-50">
                  <Copy size={15} />Copy
                </button>
                <button type="button" onClick={() => downloadCoverLetterPdf(activeLetter)}
                  className="inline-flex items-center gap-2 rounded-lg bg-purple-700 px-3 py-2 text-sm text-white hover:bg-purple-800">
                  <Download size={15} />Download PDF
                </button>
              </div>
            </div>
            <label className="mb-3 block text-sm font-medium text-gray-700">
              Subject
              <input maxLength={160} value={activeLetter.subject || ""}
                onChange={(event) => setActiveLetter((current) => ({ ...current, subject: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-gray-300 p-2.5" />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Letter
              <textarea maxLength={8000} rows={16} value={activeLetter.body || ""}
                onChange={(event) => setActiveLetter((current) => ({ ...current, body: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-gray-300 p-3 leading-6" />
            </label>
            <p className="mt-2 text-xs text-amber-700">AI-generated draft: verify every statement for accuracy before using it.</p>
          </section>
        )}
      </main>
    </DashboardLayout>
  );
};

export default CoverLetterGenerator;
