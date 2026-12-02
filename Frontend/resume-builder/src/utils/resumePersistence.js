export const normalizeResumeData = (resume, defaults) => {
  const savedResume = resume && typeof resume === "object" ? resume : {};
  const savedProfile = savedResume.profileInfo || {};
  const savedContact = savedResume.contactInfo || {};
  const savedTemplate = savedResume.template || {};
  const defaultTemplate = defaults.template || {};

  return {
    ...defaults,
    title: savedResume.title || "",
    thumbnailLink: savedResume.thumbnailLink || "",
    template: {
      ...defaultTemplate,
      ...savedTemplate,
      colorPalette: Array.isArray(savedTemplate.colorPalette)
        ? savedTemplate.colorPalette
        : Array.isArray(defaultTemplate.colorPalette)
          ? defaultTemplate.colorPalette
          : [],
    },
    profileInfo: {
      ...defaults.profileInfo,
      ...savedProfile,
      fullName: savedProfile.fullName || "",
      designation: savedProfile.designation || "",
      summary: savedProfile.summary || "",
      profileImg: null,
      profilePreviewUrl:
        savedProfile.profilePreviewUrl || savedProfile.profileImg || "",
    },
    contactInfo: {
      ...defaults.contactInfo,
      ...savedContact,
      email: savedContact.email || "",
      phone: savedContact.phone || "",
      location: savedContact.location || "",
      linkedin: savedContact.linkedin || savedContact.linkedIn || "",
      github: savedContact.github || "",
      website: savedContact.website || "",
    },
    workExperience: Array.isArray(savedResume.workExperience)
      ? savedResume.workExperience.filter((item) => item && typeof item === "object")
      : [],
    education: Array.isArray(savedResume.education)
      ? savedResume.education.filter((item) => item && typeof item === "object")
      : [],
    skills: Array.isArray(savedResume.skills)
      ? savedResume.skills.filter((item) => item && typeof item === "object")
      : [],
    projects: Array.isArray(savedResume.projects)
      ? savedResume.projects.filter((item) => item && typeof item === "object")
      : [],
    certifications: Array.isArray(savedResume.certifications)
      ? savedResume.certifications.filter((item) => item && typeof item === "object")
      : [],
    languages: Array.isArray(savedResume.languages)
      ? savedResume.languages.filter((item) => item && typeof item === "object")
      : [],
    interests: Array.isArray(savedResume.interests)
      ? savedResume.interests.filter((item) => typeof item === "string")
      : [],
  };
};

export const createResumePayload = (resume) => {
  const profileInfo = { ...(resume.profileInfo || {}) };
  const contactInfo = { ...(resume.contactInfo || {}) };
  const template = { ...(resume.template || {}) };

  delete profileInfo.profileImg;
  contactInfo.linkedIn = contactInfo.linkedin || contactInfo.linkedIn || "";
  delete contactInfo.linkedin;
  template.colorPalette = Array.isArray(template.colorPalette)
    ? template.colorPalette
    : [];

  return {
    ...resume,
    template,
    profileInfo,
    contactInfo,
    workExperience: Array.isArray(resume.workExperience) ? resume.workExperience : [],
    education: Array.isArray(resume.education) ? resume.education : [],
    skills: Array.isArray(resume.skills) ? resume.skills : [],
    projects: Array.isArray(resume.projects) ? resume.projects : [],
    certifications: Array.isArray(resume.certifications) ? resume.certifications : [],
    languages: Array.isArray(resume.languages) ? resume.languages : [],
    interests: Array.isArray(resume.interests) ? resume.interests : [],
  };
};
