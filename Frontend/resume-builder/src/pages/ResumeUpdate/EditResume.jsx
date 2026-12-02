import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CircleAlert,
  Download,
  Palette,
  Save,
  Trash2,
  Mail,
} from "lucide-react";
import toast from "react-hot-toast";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import TitleInput from "../../components/Inputs/TitleInput";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import StepProgress from "../../components/StepProgress";
import ProfileInfoForm from "./Forms/ProfileInfoForm";
import ContactInfoForm from "./Forms/ContactInfoForm";
import WorkExperienceForm from "./Forms/WorkExperienceForm";
import EducationDetailsForm from "./Forms/EducationDetailsForm";
import SkillsInfoForm from "./Forms/SkillsInfoForm";
import ProjectsDetailFrom from "./Forms/ProjectsDetailFrom";
import CertificationInfoFrom from "./Forms/CertificationInfoFrom";
import AdditionalInfoFrom from "./Forms/AdditionalInfoFrom";
import RenderResume from "../../components/ResumeTemplates/RenderResume";
import { captureElementAsImage, dataURLtoFile } from "../../utils/helper";
import ThemeSelector from "./ThemeSelector";
import Modal from "../../components/Modal";
import EmailPopup from "../../components/EmailPopup";
import { downloadPDF } from "../../utils/pdfGenerator";
import { createAtsResumePdf, downloadAtsResumePdf } from "../../utils/atsResumePdf";
import ResumeInsightsPanel from "../../components/ResumeInsightsPanel";
import { createResumePayload, normalizeResumeData } from "../../utils/resumePersistence";

const createAiResumeContext = (data) => ({
  profileInfo: {
    designation: data.profileInfo?.designation || "",
    summary: data.profileInfo?.summary || "",
  },
  skills: (data.skills || []).filter(Boolean).map((item) => item.name || ""),
  workExperience: (data.workExperience || []).filter(Boolean).map((item) => ({
    company: item?.company || "",
    role: item?.role || "",
    employmentType: item?.employmentType || "",
    startDate: item?.startDate || "",
    endDate: item?.endDate || "",
    description: item?.description || "",
  })),
  projects: (data.projects || []).filter(Boolean).map((item) => ({
    title: item?.title || "",
    description: item?.description || "",
    technologies: Array.isArray(item?.technologies) ? item.technologies : [],
  })),
  education: (data.education || []).filter(Boolean).map((item) => ({
    degree: item?.degree || "",
    specialization: item?.specialization || "",
    institution: item?.institution || "",
    startDate: item?.startDate || "",
    endDate: item?.endDate || "",
    startYear: item?.startYear || "",
    graduationYear: item?.graduationYear || "",
    graduationStatus: item?.graduationStatus || "",
    academicScore: item?.academicScore ?? "",
    gradingScale: item?.gradingScale || "",
    activeBacklogs: item?.activeBacklogs ?? "",
  })),
  certifications: (data.certifications || []).filter(Boolean).map((item) => ({
    title: item?.title || "",
    issuer: item?.issuer || "",
    year: item?.year || "",
  })),
});

const EditResume = () => {
  const { resumeId } = useParams();
  const navigate = useNavigate();

  const resumeRef = useRef(null);
  const resumeDownloadRef = useRef(null);

  const [baseWidth, setBaseWidth] = useState(800);

  const [openThemeSelector, setOpenThemeSelector] = useState(false);

  const [openPreviewModal, setOpenPreviewModal] = useState(false);

  const [openEmailPopup, setOpenEmailPopup] = useState(false);

  const [currentPage, setCurrentPage] = useState("profile-info");
  const [progress, setProgress] = useState(0);
  const [isResumeLoaded, setIsResumeLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveStatus, setSaveStatus] = useState("All changes saved");
  const [isSaving, setIsSaving] = useState(false);
  const [aiBusyAction, setAiBusyAction] = useState("");
  const [resumeData, setResumeData] = useState({
    title: "",
    thumbnailLink: "",
    profileInfo: {
      profileImg: null,
      profilePreviewUrl: "",
      fullName: "",
      designation: "",
      summary: "",
    },
    template: {
      theme: "",
      colorPalette: [],
    },
    contactInfo: {
      email: "",
      phone: "",
      location: "",
      linkedin: "",
      github: "",
      website: "",
    },
    workExperience: [],
    education: [],
    skills: [],
    projects: [],
    certifications: [],
    languages: [],
    interests: [],
  });
  const [errorMsg, setErrorMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const resumeDataRef = useRef(resumeData);
  const isDirtyRef = useRef(false);
  const revisionRef = useRef(0);
  const saveTimerRef = useRef(null);
  const savePromiseRef = useRef(null);
  const saveRequestedRef = useRef(false);
  const needsImageUploadRef = useRef(false);

  resumeDataRef.current = resumeData;

  const markResumeChanged = (update) => {
    revisionRef.current += 1;
    isDirtyRef.current = true;
    setSaveStatus("Unsaved changes");
    setResumeData(update);
  };

  const handleAiGenerate = async (type, options = {}) => {
    setAiBusyAction(type);
    try {
      const resumeContext = createAiResumeContext(resumeData);
      const response = await axiosInstance.post(
        API_PATHS.AI.GENERATE(resumeId),
        { type, ...options, resumeContext: JSON.stringify(resumeContext) },
        { timeout: 60000 }
      );
      return response.data.generatedText;
    } catch (error) {
      const message =
        error.response?.data?.message ||
        (error.code === "ECONNABORTED"
          ? "AI generation timed out. Please try again."
          : "AI generation failed. Check your connection and try again.");
      throw new Error(message);
    } finally {
      setAiBusyAction("");
    }
  };

  const handleJobAnalysis = async ({
    companyName,
    jobTitle,
    jobDescription,
    analysisSection,
    analysisContext,
    bypassCache,
    regenerationId,
  }) => {
    setAiBusyAction(analysisSection || "JOB_ANALYSIS");
    try {
      const response = await axiosInstance.post(
        API_PATHS.AI.ANALYZE(resumeId),
        {
          type: "JOB_ANALYSIS",
          companyName,
          jobTitle,
          jobDescription,
          analysisSection,
          analysisContext,
          bypassCache,
          regenerationId,
          resumeContext: JSON.stringify(createAiResumeContext(resumeData)),
        },
        { timeout: 110000 }
      );
      return response.data;
    } catch (error) {
      const message =
        error.response?.data?.message ||
        (error.code === "ECONNABORTED"
          ? "This analysis section timed out. Retry this section; completed sections are preserved."
          : "This analysis section failed. Completed sections are preserved, and you can retry the failed section.");
      throw new Error(message);
    } finally {
      setAiBusyAction("");
    }
  };

  const handleLoadJobAnalysis = async ({ companyName, jobTitle, jobDescription }) => {
    const response = await axiosInstance.post(
      API_PATHS.AI.LOAD_ANALYSIS_CACHE(resumeId),
      {
        type: "JOB_ANALYSIS",
        companyName,
        jobTitle,
        jobDescription,
        resumeContext: JSON.stringify(createAiResumeContext(resumeData)),
      },
      { timeout: 15000 }
    );
    return response.data;
  };

  const handleSaveJobAnalysis = async ({
    companyName,
    jobTitle,
    jobDescription,
    analysis,
    cacheKey,
    regenerationId,
  }) => {
    await axiosInstance.post(
      API_PATHS.AI.SAVE_ANALYSIS_HISTORY(resumeId),
      { companyName, jobTitle, jobDescription, analysis, cacheKey, regenerationId },
      { timeout: 20000 }
    );
  };

  // Validate Inputs
  const validateAndNext = () => {
    const errors = [];

    switch (currentPage) {
      case "profile-info":
      {
        const { fullName, designation, summary } = resumeData.profileInfo;
        if (!fullName.trim()) errors.push("Full Name is required");
        if (!designation.trim()) errors.push("Designation is required");
        if (!summary.trim()) errors.push("Summary is required");
        break;
      }

      case "contact-info":
      {
        const { email, phone, location } = resumeData.contactInfo;
        if (!location || !location.trim()) errors.push("Address is required");
        if (!email || !email.trim() || !/^\S+@\S+\.\S+$/.test(email))
          errors.push("Valid email is required.");
        if (!phone || !phone.trim())
          errors.push("Valid phone number is required");
        break;
      }

      case "work-experience":
        resumeData.workExperience.forEach(
          ({ company, role, startDate, endDate }, index) => {
            if (!company.trim())
              errors.push(`Company is required in experience ${index + 1}`);
            if (!role.trim())
              errors.push(`Role is required in experience ${index + 1}`);
            if (!startDate || !endDate)
              errors.push(
                `Start and End dates are required in experience ${index + 1}`
              );
          }
        );
        break;

      case "education-info":
        resumeData.education.forEach(
          ({ degree, institution, startDate, endDate, academicScore, gradingScale, activeBacklogs }, index) => {
            if (!degree.trim())
              errors.push(`Degree is required in education ${index + 1}`);
            if (!institution.trim())
              errors.push(`Institution is required in education ${index + 1}`);
            if (!startDate || !endDate)
              errors.push(
                `Start and End dates are required in education ${index + 1}`
              );
            if (academicScore !== "" && academicScore != null) {
              const score = Number(academicScore);
              const maximum = gradingScale === "PERCENTAGE"
                ? 100
                : gradingScale === "CGPA_4" ? 4 : gradingScale === "CGPA_10" ? 10 : null;
              if (!maximum || !Number.isFinite(score) || score < 0 || score > maximum)
                errors.push(`Enter a valid academic score for the selected grading scale in education ${index + 1}`);
            }
            if (activeBacklogs !== "" && activeBacklogs != null &&
                (!Number.isInteger(Number(activeBacklogs)) || Number(activeBacklogs) < 0))
              errors.push(`Active backlogs must be a non-negative whole number in education ${index + 1}`);
          }
        );
        break;

      case "skills":
        resumeData.skills.forEach(({ name, progress }, index) => {
          if (!name.trim())
            errors.push(`Skill name is required in skill ${index + 1}`);
          if (progress < 1 || progress > 100)
            errors.push(
              `Skill progress must be between 1 and 100 in skill ${index + 1}`
            );
        });
        break;

      case "projects":
        resumeData.projects.forEach(({ title, description }, index) => {
          if (!title.trim())
            errors.push(`Project title is required in project ${index + 1}`);
          if (!description.trim())
            errors.push(
              `Project description is required in project ${index + 1}`
            );
        });
        break;

      case "certifications":
        resumeData.certifications.forEach(({ title, issuer }, index) => {
          if (!title.trim())
            errors.push(
              `Certification title is required in certification ${index + 1}`
            );
          if (!issuer.trim())
            errors.push(`Issuer is required in certification ${index + 1}`);
        });
        break;

      case "additionalInfo":
        if (
          resumeData.languages.length === 0 ||
          !resumeData.languages[0].name?.trim()
        ) {
          errors.push("At least one language is required");
        }

        if (
          resumeData.interests.length === 0 ||
          !resumeData.interests[0]?.trim()
        ) {
          errors.push("At least one interest is required");
        }
        break;

      default:
        break;
    }

    if (errors.length > 0) {
      setErrorMsg(errors.join(", "));
      return;
    }

    // Move to next step
    setErrorMsg("");
    goToNextStep();
  };

  // Function to navigate to the next page
  const goToNextStep = () => {
    const pages = [
      "profile-info",
      "contact-info",
      "work-experience",
      "education-info",
      "skills",
      "projects",
      "certifications",
      "additionalInfo",
    ];

    if (currentPage === "additionalInfo") setOpenPreviewModal(true);

    const currentIndex = pages.indexOf(currentPage);
    if (currentIndex !== -1 && currentIndex < pages.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentPage(pages[nextIndex]);

      // Set progress as percentage
      const percent = Math.round((nextIndex / (pages.length - 1)) * 100);
      setProgress(percent);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Function to navigate to the previous page
  const goBack = () => {
     const pages = [
      "profile-info",
      "contact-info",
      "work-experience",
      "education-info",
      "skills",
      "projects",
      "certifications",
      "additionalInfo",
    ];

    if (currentPage === "profile-info") {
      handleSaveAndExit();
      return;
    }

    const currentIndex = pages.indexOf(currentPage);
    if (currentIndex > 0) {
      const prevIndex = currentIndex - 1;
      setCurrentPage(pages[prevIndex]);

      // Update progress
      const percent = Math.round((prevIndex / (pages.length - 1)) * 100);
      setProgress(percent);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const renderForm = () => {
    switch (currentPage) {
      case "profile-info":
        return (
          <ProfileInfoForm
            profileData={resumeData?.profileInfo}
            updateSection={(key, value) => {
              updateSection("profileInfo", key, value);
            }}
            onAiGenerate={handleAiGenerate}
            isAiBusy={Boolean(aiBusyAction)}
            onNext={validateAndNext}
          />
        );

      case "contact-info":
        return (
          <ContactInfoForm
            contactInfo={resumeData?.contactInfo}
            updateSection={(key, value) => {
              updateSection("contactInfo", key, value);
            }}
          />
        );

      case "work-experience":
        return (
          <WorkExperienceForm
            workExperience={resumeData?.workExperience}
            updateArrayItem={(index, key, value) => {
              updateArrayItem("workExperience", index, key, value);
            }}
            addArrayItem={(newItem) => addArrayItem("workExperience", newItem)}
            removeArrayItem={(index) =>
              removeArrayItem("workExperience", index)
            }
            onAiGenerate={handleAiGenerate}
            isAiBusy={Boolean(aiBusyAction)}
          />
        );

      case "education-info":
        return (
          <EducationDetailsForm
            educationInfo={resumeData?.education}
            updateArrayItem={(index, key, value) => {
              updateArrayItem("education", index, key, value);
            }}
            addArrayItem={(newItem) => addArrayItem("education", newItem)}
            removeArrayItem={(index) => removeArrayItem("education", index)}
          />
        );

      case "skills":
        return (
          <SkillsInfoForm
            skillsInfo={resumeData?.skills}
            updateArrayItem={(index, key, value) => {
              updateArrayItem("skills", index, key, value);
            }}
            addArrayItem={(newItem) => addArrayItem("skills", newItem)}
            removeArrayItem={(index) => removeArrayItem("skills", index)}
          />
        );

      case "projects":
        return (
          <ProjectsDetailFrom
            projectInfo={resumeData?.projects}
            updateArrayItem={(index, key, value) => {
              updateArrayItem("projects", index, key, value);
            }}
            addArrayItem={(newItem) => addArrayItem("projects", newItem)}
            removeArrayItem={(index) => removeArrayItem("projects", index)}
            onAiGenerate={handleAiGenerate}
            isAiBusy={Boolean(aiBusyAction)}
          />
        );

      case "certifications":
        return (
          <CertificationInfoFrom
            certifications={resumeData?.certifications}
            updateArrayItem={(index, key, value) => {
              updateArrayItem("certifications", index, key, value);
            }}
            addArrayItem={(newItem) => addArrayItem("certifications", newItem)}
            removeArrayItem={(index) =>
              removeArrayItem("certifications", index)
            }
          />
        );

        case "additionalInfo":
        return (
          <AdditionalInfoFrom
            languages={resumeData.languages}
            interests={resumeData.interests}
            updateArrayItem={(section, index, key, value) =>
              updateArrayItem(section, index, key, value)
            }
            addArrayItem={(section, newItem) => addArrayItem(section, newItem)}
            removeArrayItem={(section, index) =>
              removeArrayItem(section, index)
            }
          />
        );

      default:
        return null;
    }
  };

  // Update simple nested object (like profileInfo, contactInfo, etc.)
  const updateSection = (section, key, value) => {
    markResumeChanged((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [key]: value,
      },
    }));
  };

  // Update array item (like workExperience[0], skills[1], etc.)
  const updateArrayItem = (section, index, key, value) => {
    markResumeChanged((prev) => {
      const updatedArray = [...prev[section]];

      if (key === null) {
        updatedArray[index] = value; // for simple strings like in `interests`
      } else {
        updatedArray[index] = {
          ...updatedArray[index],
          [key]: value,
        };
      }

      return {
        ...prev,
        [section]: updatedArray,
      };
    });
  };

  // Add item to array
  const addArrayItem = (section, newItem) => {
    markResumeChanged((prev) => ({
      ...prev,
      [section]: [...prev[section], newItem],
    }));
  };

  // Remove item from array
  const removeArrayItem = (section, index) => {
    markResumeChanged((prev) => {
      const updatedArray = [...prev[section]];
      updatedArray.splice(index, 1);
      return {
        ...prev,
        [section]: updatedArray,
      };
    });
  };

  const fetchResumeDetailsById = useCallback(async () => {
    setIsResumeLoaded(false);
    setLoadError("");
    try {
      const response = await axiosInstance.get(
        API_PATHS.RESUME.GET_BY_ID(resumeId)
      );

      if (!response.data?._id || response.data._id !== resumeId) {
        throw new Error("Resume not found or access denied.");
      }

      const loadedResume = normalizeResumeData(response.data, resumeDataRef.current);
      const needsThumbnail = !loadedResume.thumbnailLink;
      isDirtyRef.current = needsThumbnail;
      needsImageUploadRef.current = needsThumbnail;
      revisionRef.current = needsThumbnail ? 1 : 0;
      resumeDataRef.current = loadedResume;
      setResumeData(loadedResume);
      setSaveStatus(needsThumbnail ? "Unsaved changes" : "All changes saved");
      setIsResumeLoaded(true);
    } catch (error) {
      console.error("Error fetching resume:", error);
      const message =
        error.response?.data?.message ||
        error.message ||
        "Could not load this resume. Please try again.";
      setLoadError(message);
      setSaveStatus("Save failed");
    }
  }, [resumeId]);

  const saveResume = useCallback(async () => {
    if (!isResumeLoaded) return false;
    if (savePromiseRef.current) {
      saveRequestedRef.current = true;
      return savePromiseRef.current;
    }
    if (!isDirtyRef.current && !needsImageUploadRef.current) return true;

    const revisionBeingSaved = revisionRef.current;
    const resumeBeingSaved = resumeDataRef.current;
    let resumeDataSaved = false;
    setSaveStatus("Saving...");
    setIsSaving(true);

    const savePromise = (async () => {
      try {
        await axiosInstance.put(
          API_PATHS.RESUME.UPDATE(resumeId),
          createResumePayload(resumeBeingSaved)
        );
        resumeDataSaved = true;
        if (revisionRef.current === revisionBeingSaved) {
          isDirtyRef.current = false;
        }
        needsImageUploadRef.current = true;
        setSaveStatus("Resume details saved; updating preview...");

        if (!resumeRef.current) {
          throw new Error("Resume details saved, but the preview is not ready to update.");
        }

        const imageDataUrl = await captureElementAsImage(resumeRef.current);
        const thumbnailFile = dataURLtoFile(imageDataUrl, `resume-${resumeId}.png`);
        const formData = new FormData();
        formData.append("thumbnail", thumbnailFile);

        const profileImage = resumeBeingSaved.profileInfo?.profileImg;
        if (profileImage instanceof File) {
          formData.append("profileImage", profileImage);
        }

        const uploadResponse = await axiosInstance.put(
          API_PATHS.RESUME.UPLOAD_IMAGES(resumeId),
          formData
        );
        const { thumbnailLink, profilePreviewUrl } = uploadResponse.data || {};
        if (!thumbnailLink) {
          throw new Error("Resume details saved, but the preview could not be updated.");
        }
        needsImageUploadRef.current = false;

        setResumeData((current) => ({
          ...current,
          thumbnailLink,
          profileInfo: {
            ...current.profileInfo,
            ...(profilePreviewUrl ? { profilePreviewUrl } : {}),
            profileImg:
              current.profileInfo?.profileImg === profileImage
                ? null
                : current.profileInfo?.profileImg,
          },
        }));

        if (revisionRef.current === revisionBeingSaved) {
          isDirtyRef.current = false;
          setSaveStatus("All changes saved");
        } else {
          setSaveStatus("Unsaved changes");
        }
        return true;
      } catch (error) {
        console.error("Error saving resume:", error);
        if (resumeDataSaved) {
          setSaveStatus("Resume saved; preview update failed");
          toast.error(
            error.response?.data?.message ||
              error.message ||
              "Your resume details were saved, but the preview image could not be updated. Retry Save Resume."
          );
        } else {
          setSaveStatus("Save failed");
          toast.error(
            error.response?.data?.message ||
              error.message ||
              "Resume could not be saved. Your entered details are still available to retry."
          );
        }
        return false;
      } finally {
        setIsSaving(false);
      }
    })();

    savePromiseRef.current = savePromise;
    try {
      return await savePromise;
    } finally {
      savePromiseRef.current = null;
      if (saveRequestedRef.current) {
        saveRequestedRef.current = false;
        if (isDirtyRef.current || needsImageUploadRef.current) {
          window.setTimeout(() => saveResumeRef.current?.(), 0);
        }
      }
    }
  }, [isResumeLoaded, resumeId]);

  const saveResumeRef = useRef(saveResume);
  saveResumeRef.current = saveResume;

  useEffect(() => {
    if (!isResumeLoaded || (!isDirtyRef.current && !needsImageUploadRef.current)) return undefined;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveResumeRef.current();
    }, 2000);

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [resumeData, isResumeLoaded]);

  useEffect(() => {
    if (!isResumeLoaded || !isDirtyRef.current) return undefined;

    const warnBeforeLeaving = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [resumeData, isResumeLoaded, saveStatus]);

  const handleManualSave = async () => {
    const saved = await saveResume();
    if (saved && !isDirtyRef.current) toast.success("Resume saved successfully.");
  };

  const handleSaveAndExit = async () => {
    const saved = await saveResume();
    if (saved && !isDirtyRef.current && !needsImageUploadRef.current) {
      toast.success("Resume saved successfully.");
      navigate("/dashboard");
    }
  };

  // Delete Resume
  const handleDeleteResume = async () => {
     try {
      setIsLoading(true);
      await axiosInstance.delete(API_PATHS.RESUME.DELETE(resumeId));
      toast.success('Resume Deleted Successfully')
      navigate('/dashboard')
    } catch (err) {
      console.error("Error capturing image:", err);
    } finally {
      setIsLoading(false);
    }
  };

  // download resume
  const downloadResume = async () => {
    const filename = (resumeData.title || "resume").replace(/[<>:"/\\|?*]+/g, "-");
    if (resumeData?.template?.theme === "05") {
      downloadAtsResumePdf(resumeData, filename);
      return;
    }
    await downloadPDF(resumeDownloadRef.current, filename);
  };

  // Function to update baseWidth based on the resume container size
  const updateBaseWidth = () => {
    if (resumeRef.current) {
      setBaseWidth(resumeRef.current.offsetWidth);
    }
  };

  useEffect(() => {
    updateBaseWidth();
    window.addEventListener("resize", updateBaseWidth);

    if (resumeId) {
      fetchResumeDetailsById();
    }

    return () => {
      window.removeEventListener("resize", updateBaseWidth);
    };
  }, [fetchResumeDetailsById, resumeId]);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1500px]">
        {!isResumeLoaded && (
          <div className="rounded-lg border border-purple-100 bg-white p-8 text-center">
            {loadError ? (
              <>
                <p className="text-sm text-red-600">{loadError}</p>
                <button
                  type="button"
                  className="btn-small-light mx-auto mt-4"
                  onClick={fetchResumeDetailsById}
                >
                  Retry loading resume
                </button>
              </>
            ) : (
              <p className="text-sm text-gray-600">Loading resume...</p>
            )}
          </div>
        )}
        {isResumeLoaded && (
          <>
        <div className="mb-4 flex flex-col items-stretch justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:flex-row sm:items-center">
          <TitleInput
            title={resumeData.title}
            setTitle={(value) =>
              markResumeChanged((prevState) => ({
                ...prevState,
                title: value,
              }))
            }
          />

          <div className="flex flex-wrap items-center justify-end gap-3">
            <span className="text-xs font-medium text-gray-600" role="status">
              {saveStatus}
            </span>
            <button
              type="button"
              className="btn-small"
              onClick={handleManualSave}
              disabled={isSaving}
            >
              <Save className="text-[16px]" />
              {isSaving ? "Saving..." : "Save Resume"}
            </button>
            <button
              className="btn-small-light"
              onClick={() => setOpenThemeSelector(true)}
            >
              <Palette className="text-[16px]" />
              <span className="hidden md:block">Change Theme</span>
            </button>

            <button className="btn-small-light" onClick={handleDeleteResume}>
              <Trash2 className="text-[16px]" />
              <span className="hidden md:block">Delete</span>
            </button>

            <button
              className="btn-small-light"
              onClick={() => setOpenPreviewModal(true)}
            >
              <Download className="text-[16px]" />
              <span className="hidden md:block">Preview & Download</span>
            </button>
          </div>
        </div>

        <ResumeInsightsPanel
          resume={resumeData}
          resumeId={resumeId}
          onAiGenerate={handleAiGenerate}
          onAnalyzeJob={handleJobAnalysis}
          onLoadJobAnalysis={handleLoadJobAnalysis}
          onSaveJobAnalysis={handleSaveJobAnalysis}
          isAiBusy={Boolean(aiBusyAction)}
        />

        <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="bg-white rounded-lg border border-purple-100 overflow-hidden">
            <StepProgress progress={progress} />

            {renderForm()}

            <div className="mx-5">
              {errorMsg && (
                <div className="flex items-center gap-2 text-[11px] font-medium text-amber-600 bg-amber-100 px-2 py-0.5 my-1 rounded">
                  <CircleAlert className="text-md" /> {errorMsg}
                </div>
              )}

              <div className="flex items-end justify-end gap-3 mt-3 mb-5">
                <button
                  className="btn-small-light"
                  onClick={goBack}
                  disabled={isLoading || isSaving}
                >
                  <ArrowLeft className="text-[16px]" />
                  Back
                </button>
                <button
                  className="btn-small-light"
                  onClick={handleSaveAndExit}
                  disabled={isLoading || isSaving}
                >
                  <Save className="text-[16px]" />
                  {isSaving ? "Saving..." : "Save & Exit"}
                </button>
                <button
                  className="btn-small"
                  onClick={validateAndNext}
                  disabled={isLoading || isSaving}
                >
                  {currentPage === "additionalInfo" && (
                    <Download className="text-[16px]" />
                  )}

                  {currentPage === "additionalInfo"
                    ? "Preview & Download"
                    : "Next"}
                  {currentPage !== "additionalInfo" && (
                    <ArrowLeft className="text-[16px] rotate-180" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div ref={resumeRef} className="min-h-[620px] min-w-0 overflow-auto rounded-2xl xl:h-[calc(100vh-3rem)]">
            {/* Resume Template */}
            <RenderResume
              templateId={resumeData?.template?.theme || ""}
              resumeData={resumeData}
              colorPalette={resumeData?.template?.colorPalette || []}
              containerWidth={baseWidth}
            />
          </div>
        </div>
          </>
        )}
      </div>

      <Modal
          isOpen={openThemeSelector}
          onClose={() => setOpenThemeSelector(false)}
          title="Change Theme"
        >
          <div className="w-[90vw] h-[80vh]">
            <ThemeSelector
              selectedTheme={resumeData?.template}
              setSelectedTheme={(value) => {
                markResumeChanged((prevState) => ({
                  ...prevState,
                  template: value || prevState.template,
                }));
              }}
              resumeData={resumeData}
              onClose={() => setOpenThemeSelector(false)}
            />
          </div>
        </Modal>

        <Modal
          isOpen={openPreviewModal}
          onClose={() => setOpenPreviewModal(false)}
          title={resumeData.title}
          showActionBtn
          actionBtnText="Download"
          actionBtnIcon={<Download className="text-[16px]" />}
          onActionClick={downloadResume}
          showSecondaryActionBtn
          secondaryActionBtnText="Send Email"
          secondaryActionBtnIcon={<Mail className="text-[16px]" />}
          onSecondaryActionClick={() => setOpenEmailPopup(true)}
        >
          <div ref={resumeDownloadRef} className="h-[min(84vh,1000px)] w-[min(94vw,1100px)] overflow-auto">
            <div className="mx-auto w-full max-w-[794px]">
              <RenderResume
                templateId={resumeData?.template?.theme || ""}
                resumeData={resumeData}
                colorPalette={resumeData?.template?.colorPalette || []}
              />
            </div>
          </div>
        </Modal>

        <EmailPopup
          isOpen={openEmailPopup}
          onClose={() => setOpenEmailPopup(false)}
          resumeTitle={resumeData.title}
          resumePreviewRef={resumeDownloadRef}
          createPdfBlob={
            resumeData?.template?.theme === "05"
              ? () => createAtsResumePdf(resumeData).output("blob")
              : undefined
          }
        />
    </DashboardLayout>
  );
};

export default EditResume;
