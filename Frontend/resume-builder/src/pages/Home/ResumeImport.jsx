import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, FileUp, LoaderCircle, Plus, Trash2, Upload, X } from "lucide-react";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import { createResumePayload, normalizeResumeData } from "../../utils/resumePersistence";
import { resumeTemplates, themeColorPalette } from "../../utils/data";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const getTemplatePalettes = (templateId) => {
  const definition = resumeTemplates.find((item) => item.id === templateId);
  return themeColorPalette[definition?.colorPaletteCode] || themeColorPalette.themeOne;
};
const DEFAULT_RESUME = {
  title: "",
  thumbnailLink: "",
  template: { theme: "01", colorPalette: themeColorPalette.themeOne[0] },
  profileInfo: { profilePreviewUrl: "", fullName: "", designation: "", summary: "" },
  contactInfo: { email: "", phone: "", location: "", linkedin: "", github: "", website: "" },
  workExperience: [],
  education: [],
  skills: [],
  projects: [],
  certifications: [],
  languages: [],
  interests: [],
};

const ResumeImport = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const requestRef = useRef(null);
  const busyRef = useRef(false);
  const creatingRef = useRef(false);
  const [file, setFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [stage, setStage] = useState("select");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState("");
  const [resume, setResume] = useState(null);
  const [missingFields, setMissingFields] = useState([]);
  const [uncertainFields, setUncertainFields] = useState([]);
  const [title, setTitle] = useState("");
  const [templateOptions, setTemplateOptions] = useState(["01"]);
  const [template, setTemplate] = useState("01");
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    let active = true;
    axiosInstance.get(API_PATHS.AUTH.TEMPLATES)
      .then(({ data }) => {
        if (active && Array.isArray(data?.availableTemplates)) {
          setTemplateOptions(data.availableTemplates.length ? data.availableTemplates : ["01"]);
        }
      })
      .catch(() => {
        if (active) setTemplateOptions(["01", "04", "05"]);
      });
    return () => { active = false; };
  }, []);

  const selectFile = (selected) => {
    setError("");
    setResume(null);
    setStage("select");
    if (!selected) {
      setFile(null);
      return;
    }
    if (!selected.name.toLowerCase().endsWith(".pdf")
        || (selected.type && !["application/pdf", "application/octet-stream"].includes(selected.type))) {
      setFile(null);
      setError("Choose a PDF file.");
      return;
    }
    if (selected.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("The PDF must be 5 MB or smaller.");
      return;
    }
    setFile(selected);
  };

  const extractResume = async () => {
    if (!file || busyRef.current) return;
    busyRef.current = true;
    setStage("uploading");
    setError("");
    setUploadProgress(0);
    const controller = new AbortController();
    requestRef.current = controller;
    const formData = new FormData();
    formData.append("file", file);
    try {
      const response = await axiosInstance.post(API_PATHS.RESUME.IMPORT_EXTRACT, formData, {
        signal: controller.signal,
        timeout: 120000,
        onUploadProgress: (event) => {
          if (event.total) {
            const progress = Math.round((event.loaded / event.total) * 100);
            setUploadProgress(progress);
            if (progress >= 100) setStage("extracting");
          }
        },
      });
      const result = response.data || {};
      if (!result.resume || typeof result.resume !== "object") {
        throw new Error("Resume extraction returned an invalid response. Please retry.");
      }
      const normalized = normalizeResumeData(result.resume, DEFAULT_RESUME);
      setResume(normalized);
      setTitle(file.name.replace(/\.pdf$/i, "").slice(0, 100));
      setMissingFields(Array.isArray(result.missingFields) ? result.missingFields : []);
      setUncertainFields(Array.isArray(result.uncertainFields) ? result.uncertainFields : []);
      setTemplate(normalized.template.theme || "01");
      setStage("review");
    } catch (requestError) {
      if (requestError.code === "ERR_CANCELED") {
        setStage("select");
      } else {
        setStage("select");
        setError(
          requestError.response?.data?.message
          || requestError.message
          || "Resume extraction failed. Check the PDF and try again."
        );
      }
    } finally {
      busyRef.current = false;
      requestRef.current = null;
    }
  };

  const cancelImport = () => {
    requestRef.current?.abort();
    setStage("select");
    setResume(null);
    setUploadProgress(0);
    setError("");
  };

  const updateSection = (section, field, value) => {
    setResume((current) => ({
      ...current,
      [section]: { ...current[section], [field]: value },
    }));
  };

  const updateItem = (section, index, field, value) => {
    setResume((current) => ({
      ...current,
      [section]: current[section].map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const addItem = (section, item) => {
    setResume((current) => ({ ...current, [section]: [...current[section], item] }));
  };

  const removeItem = (section, index) => {
    setResume((current) => ({
      ...current,
      [section]: current[section].filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const handleCreateResume = async (event) => {
    event.preventDefault();
    if (creatingRef.current) return;
    if (!title.trim()) {
      setError("Enter a title for this resume.");
      return;
    }
    if (resume.profileInfo.fullName.length > 200) {
      setError("Full name must be 200 characters or fewer.");
      return;
    }
    creatingRef.current = true;
    setIsCreating(true);
    setError("");
    try {
      const payload = createResumePayload({
        ...resume,
        title: title.trim(),
        template: {
          theme: template,
          colorPalette: getTemplatePalettes(template)[paletteIndex] || getTemplatePalettes(template)[0],
        },
      });
      const response = await axiosInstance.post(API_PATHS.RESUME.CREATE, payload);
      const createdResumeId = response.data?._id;
      if (!createdResumeId) throw new Error("The new resume was not returned by the server.");
      navigate(`/resume/${createdResumeId}`);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message
        || requestError.message
        || "We couldn't create your resume. Please review the information and retry."
      );
      creatingRef.current = false;
      setIsCreating(false);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files?.[0]);
  };

  const Field = ({ label, value, onChange, multiline = false, type = "text" }) => (
    <label className="block text-xs font-medium text-slate-600">
      {label}
      {multiline ? (
        <textarea className="form-input mt-1 w-full" rows={3} value={value || ""} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input className="form-input mt-1 w-full" type={type} value={value || ""} onChange={(event) => onChange(event.target.value)} />
      )}
    </label>
  );

  const Section = ({ title: sectionTitle, children }) => (
    <section className="rounded-xl border border-purple-100 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-base font-semibold text-slate-900">{sectionTitle}</h2>
      {children}
    </section>
  );

  const AddButton = ({ children, onClick }) => (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 rounded-lg bg-purple-50 px-3 py-2 text-sm font-medium text-purple-700 hover:bg-purple-100">
      <Plus size={16} /> {children}
    </button>
  );

  const RemoveButton = ({ onClick }) => (
    <button type="button" onClick={onClick} aria-label="Remove item" className="rounded p-2 text-red-600 hover:bg-red-50">
      <Trash2 size={17} />
    </button>
  );

  return (
    <DashboardLayout activeMenu="Dashboard">
      <section className="mx-auto max-w-5xl pb-10">
        <button type="button" onClick={() => navigate("/dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-purple-700 hover:text-purple-900">
          <ArrowLeft size={17} /> Back to dashboard
        </button>

        <header className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">Import an existing resume</h1>
          <p className="mt-2 text-sm text-slate-600">
            Upload a text-readable PDF. Its extracted text is sent securely to Gemini to prepare editable draft fields.
            The PDF itself is processed temporarily and is not saved.
          </p>
        </header>

        {stage !== "review" && (
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") fileInputRef.current?.click(); }}
            onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${isDragging ? "border-purple-600 bg-purple-50" : "border-purple-200 bg-white hover:bg-purple-50/50"}`}
          >
            <Upload className="mx-auto text-purple-600" size={32} />
            <p className="mt-3 font-semibold text-slate-900">Drag and drop your resume PDF here</p>
            <p className="mt-1 text-sm text-slate-600">or select a file · PDF only · up to 5 MB and 10 pages</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(event) => {
                selectFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </div>
        )}

        {file && stage !== "review" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-3">
              <FileUp className="text-purple-600" />
              <div>
                <p className="text-sm font-medium text-slate-900">{file.name}</p>
                <p className="text-xs text-slate-500">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
              </div>
            </div>
            <button type="button" disabled={stage === "uploading" || stage === "extracting"} onClick={() => selectFile(null)} className="rounded p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50" aria-label="Remove selected PDF">
              <X size={18} />
            </button>
          </div>
        )}

        {(stage === "uploading" || stage === "extracting") && (
          <div className="mt-4 rounded-lg border border-purple-100 bg-white p-4" role="status">
            <div className="flex items-center gap-2 text-sm font-medium text-purple-800">
              <LoaderCircle size={17} className="animate-spin" />
              {stage === "uploading" ? `Uploading PDF (${uploadProgress}%)` : "Extracting and structuring resume details..."}
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-purple-100">
              <div className={`h-full rounded-full bg-purple-600 transition-all ${stage === "extracting" ? "w-full animate-pulse" : ""}`} style={stage === "uploading" ? { width: `${uploadProgress}%` } : undefined} />
            </div>
            <button type="button" onClick={cancelImport} className="mt-3 text-sm font-medium text-slate-600 underline">Cancel</button>
          </div>
        )}

        {error && <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

        {stage === "select" && (
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" disabled={!file} onClick={extractResume} className="rounded-lg bg-purple-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-800 disabled:cursor-not-allowed disabled:opacity-50">
              {error ? "Retry extraction" : "Upload and extract"}
            </button>
            {file && <button type="button" onClick={cancelImport} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700">Cancel</button>}
          </div>
        )}

        {stage === "review" && resume && (
          <form onSubmit={handleCreateResume} className="space-y-5">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              Review and correct every section before creating a new resume. Blank values mean the importer did not identify that information; no existing resume will be overwritten.
              {missingFields.length > 0 && <p className="mt-2"><strong>Not identified:</strong> {missingFields.join(", ")}</p>}
              {uncertainFields.length > 0 && <p className="mt-2"><strong>Please verify:</strong> {uncertainFields.join(", ")}</p>}
            </div>

            <Section title="Resume title and template">
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="Resume title" value={title} onChange={setTitle} />
                <label className="block text-xs font-medium text-slate-600">
                  Template
                  <select className="form-input mt-1 w-full" value={template} onChange={(event) => { setTemplate(event.target.value); setPaletteIndex(0); }}>
                    {resumeTemplates.filter((item) => templateOptions.includes(item.id)).map((item) => <option key={item.id} value={item.id}>{item.name}{item.isPremium ? " · Premium" : " · Free"}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  Color palette
                  <select className="form-input mt-1 w-full" value={paletteIndex} onChange={(event) => setPaletteIndex(Number(event.target.value))}>
                    {getTemplatePalettes(template).map((colors, index) => <option key={colors.join("-")} value={index}>Palette {index + 1}</option>)}
                  </select>
                </label>
              </div>
            </Section>

            <Section title="Personal and contact information">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Full name" value={resume.profileInfo.fullName} onChange={(value) => updateSection("profileInfo", "fullName", value)} />
                <Field label="Professional title" value={resume.profileInfo.designation} onChange={(value) => updateSection("profileInfo", "designation", value)} />
                <Field label="Professional summary" multiline value={resume.profileInfo.summary} onChange={(value) => updateSection("profileInfo", "summary", value)} />
                <Field label="Email" type="email" value={resume.contactInfo.email} onChange={(value) => updateSection("contactInfo", "email", value)} />
                <Field label="Phone" value={resume.contactInfo.phone} onChange={(value) => updateSection("contactInfo", "phone", value)} />
                <Field label="Location" value={resume.contactInfo.location} onChange={(value) => updateSection("contactInfo", "location", value)} />
                <Field label="LinkedIn URL" value={resume.contactInfo.linkedin} onChange={(value) => updateSection("contactInfo", "linkedin", value)} />
                <Field label="GitHub URL" value={resume.contactInfo.github} onChange={(value) => updateSection("contactInfo", "github", value)} />
                <Field label="Website" value={resume.contactInfo.website} onChange={(value) => updateSection("contactInfo", "website", value)} />
              </div>
            </Section>

            <Section title="Technical skills">
              <Field
                label="One skill per line"
                multiline
                value={resume.skills.map((skill) => skill.name || "").join("\n")}
                onChange={(value) => setResume((current) => ({ ...current, skills: value.split("\n").map((name) => name.trim()).filter(Boolean).map((name) => ({ name })) }))}
              />
            </Section>

            <Section title="Education">
              <div className="space-y-4">
                {resume.education.map((item, index) => (
                  <div key={`education-${index}`} className="rounded-lg border border-slate-200 p-4">
                    <div className="mb-3 flex justify-end"><RemoveButton onClick={() => removeItem("education", index)} /></div>
                    <div className="grid gap-3 md:grid-cols-2">
                      {["degree", "specialization", "institution", "startYear", "graduationYear", "graduationStatus", "academicScore", "gradingScale"].map((field) => (
                        <Field key={field} label={field.replace(/([A-Z])/g, " $1")} value={item[field]} onChange={(value) => updateItem("education", index, field, value)} />
                      ))}
                        <Field label="Active backlogs (optional)" value={item.activeBacklogs} onChange={(value) => updateItem("education", index, "activeBacklogs", value)} />
                    </div>
                  </div>
                ))}
                <AddButton onClick={() => addItem("education", { degree: "", specialization: "", institution: "", startYear: "", graduationYear: "", graduationStatus: "", academicScore: "", gradingScale: "" })}>Add education</AddButton>
              </div>
            </Section>

            <Section title="Projects">
              <div className="space-y-4">
                {resume.projects.map((item, index) => (
                  <div key={`project-${index}`} className="rounded-lg border border-slate-200 p-4">
                    <div className="mb-3 flex justify-end"><RemoveButton onClick={() => removeItem("projects", index)} /></div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field label="Project name" value={item.title} onChange={(value) => updateItem("projects", index, "title", value)} />
                      <Field label="Technologies (comma separated)" value={(item.technologies || []).join(", ")} onChange={(value) => updateItem("projects", index, "technologies", value.split(",").map((name) => name.trim()).filter(Boolean))} />
                      <Field label="Description" multiline value={item.description} onChange={(value) => updateItem("projects", index, "description", value)} />
                      <Field label="GitHub URL" value={item.github} onChange={(value) => updateItem("projects", index, "github", value)} />
                      <Field label="Live demo URL" value={item.liveDemo} onChange={(value) => updateItem("projects", index, "liveDemo", value)} />
                    </div>
                  </div>
                ))}
                <AddButton onClick={() => addItem("projects", { title: "", description: "", technologies: [], github: "", liveDemo: "" })}>Add project</AddButton>
              </div>
            </Section>

            <Section title="Work and internship experience">
              <div className="space-y-4">
                {resume.workExperience.map((item, index) => (
                  <div key={`work-${index}`} className="rounded-lg border border-slate-200 p-4">
                    <div className="mb-3 flex justify-end"><RemoveButton onClick={() => removeItem("workExperience", index)} /></div>
                    <div className="grid gap-3 md:grid-cols-2">
                      {["company", "role", "employmentType", "startDate", "endDate"].map((field) => (
                        <Field key={field} label={field.replace(/([A-Z])/g, " $1")} value={item[field]} onChange={(value) => updateItem("workExperience", index, field, value)} />
                      ))}
                      <Field label="Description" multiline value={item.description} onChange={(value) => updateItem("workExperience", index, "description", value)} />
                    </div>
                  </div>
                ))}
                <AddButton onClick={() => addItem("workExperience", { company: "", role: "", employmentType: "", startDate: "", endDate: "", description: "" })}>Add experience</AddButton>
              </div>
            </Section>

            <Section title="Certifications">
              <div className="space-y-3">
                {resume.certifications.map((item, index) => (
                  <div key={`certification-${index}`} className="grid gap-3 rounded-lg border border-slate-200 p-4 md:grid-cols-3">
                    <Field label="Certification" value={item.title} onChange={(value) => updateItem("certifications", index, "title", value)} />
                    <Field label="Issuer" value={item.issuer} onChange={(value) => updateItem("certifications", index, "issuer", value)} />
                    <div className="flex items-end gap-2">
                      <Field label="Year" value={item.year} onChange={(value) => updateItem("certifications", index, "year", value)} />
                      <RemoveButton onClick={() => removeItem("certifications", index)} />
                    </div>
                  </div>
                ))}
                <AddButton onClick={() => addItem("certifications", { title: "", issuer: "", year: "" })}>Add certification</AddButton>
              </div>
            </Section>

            <Section title="Languages and interests">
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Languages (one per line)"
                  multiline
                  value={resume.languages.map((item) => item.name || "").join("\n")}
                  onChange={(value) => setResume((current) => ({ ...current, languages: value.split("\n").map((name) => name.trim()).filter(Boolean).map((name) => ({ name })) }))}
                />
                <Field
                  label="Interests (one per line)"
                  multiline
                  value={resume.interests.join("\n")}
                  onChange={(value) => setResume((current) => ({ ...current, interests: value.split("\n").map((interest) => interest.trim()).filter(Boolean) }))}
                />
              </div>
            </Section>

            {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={isCreating} className="rounded-lg bg-purple-700 px-5 py-3 text-sm font-semibold text-white hover:bg-purple-800 disabled:opacity-50">
                {isCreating ? "Creating resume..." : "Confirm and create new resume"}
              </button>
              <button type="button" disabled={isCreating} onClick={() => { setResume(null); setFile(null); setStage("select"); setError(""); }} className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 disabled:opacity-50">
                Choose another PDF
              </button>
            </div>
          </form>
        )}
      </section>
    </DashboardLayout>
  );
};

export default ResumeImport;
