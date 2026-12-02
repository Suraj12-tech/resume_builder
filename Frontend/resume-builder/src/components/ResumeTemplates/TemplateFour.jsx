import React from "react";

const DEFAULT_THEME = ["#F1F5F9", "#DCE7F3", "#C7D7EA", "#4F6F9F", "#243247"];
const values = (value) => (Array.isArray(value) ? value.filter(Boolean) : []);
const text = (value) => (typeof value === "string" ? value.trim() : "");
const dateRange = (start, end) => [text(start), text(end)].filter(Boolean).join(" - ");
const contactHref = (label, value) => {
  const cleanValue = text(value);
  if (label === "Email") return `mailto:${cleanValue}`;
  if (label === "Phone") return `tel:${cleanValue.replace(/[^\d+]/g, "")}`;
  if (!cleanValue) return "";
  return /^https?:\/\//i.test(cleanValue) ? cleanValue : `https://${cleanValue}`;
};

const Section = ({ title, accent, children }) => (
  <section className="mb-6 break-inside-avoid">
    <h2 className="mb-3 border-b border-slate-200 pb-2 text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>
      {title}
    </h2>
    {children}
  </section>
);

const TemplateFour = ({ resumeData = {}, colorPalette = [] }) => {
  const colors = colorPalette?.length ? colorPalette : DEFAULT_THEME;
  const profile = resumeData.profileInfo || {};
  const contact = resumeData.contactInfo || {};
  const skills = values(resumeData.skills).map((skill) => text(skill?.name)).filter(Boolean);
  const work = values(resumeData.workExperience).filter((item) => item?.company || item?.role || item?.description);
  const projects = values(resumeData.projects).filter((item) => item?.title || item?.description);
  const education = values(resumeData.education).filter((item) => item?.degree || item?.institution);
  const certifications = values(resumeData.certifications).filter((item) => item?.title || item?.issuer);
  const languages = values(resumeData.languages).map((item) => text(item?.name)).filter(Boolean);
  const interests = values(resumeData.interests).map(text).filter(Boolean);
  const contactItems = [
    ["Email", contact.email],
    ["Phone", contact.phone],
    ["Location", contact.location],
    ["LinkedIn", contact.linkedin || contact.linkedIn],
    ["GitHub", contact.github],
    ["Website", contact.website],
  ].filter(([, value]) => text(value));

  return (
    <article className="mx-auto w-full max-w-[794px] overflow-hidden bg-white text-slate-800 shadow-xl shadow-slate-900/10 print:shadow-none">
      <header className="flex items-center gap-5 px-7 py-7 sm:px-10" style={{ backgroundColor: colors[0] }}>
        {profile.profilePreviewUrl && (
          <img
            src={profile.profilePreviewUrl}
            alt=""
            className="h-20 w-20 shrink-0 rounded-2xl border-2 border-white/80 object-cover shadow-sm"
          />
        )}
        <div className="min-w-0">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: colors[3] }}>
            {text(profile.designation) || "Professional Resume"}
          </p>
          <h1 className="break-words font-heading text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            {text(profile.fullName) || "Your Name"}
          </h1>
          {resumeData.title && <p className="mt-1 text-xs text-slate-600">{resumeData.title}</p>}
        </div>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-[minmax(190px,0.72fr)_minmax(0,1.8fr)]">
        <aside className="p-6 sm:p-8" style={{ backgroundColor: colors[0] }}>
          {contactItems.length > 0 && (
            <Section title="Contact" accent={colors[3]}>
              <ul className="space-y-2.5 text-xs leading-5 text-slate-700">
                {contactItems.map(([label, value]) => (
                  <li key={label} className="min-w-0">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500">{label}</span>
                    <a
                      className="block break-words underline-offset-2 hover:underline"
                      href={contactHref(label, value)}
                      target={["LinkedIn", "GitHub", "Website"].includes(label) ? "_blank" : undefined}
                      rel={["LinkedIn", "GitHub", "Website"].includes(label) ? "noreferrer" : undefined}
                    >
                      {value}
                    </a>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {skills.length > 0 && (
            <Section title="Technical Skills" accent={colors[3]}>
              <ul className="flex flex-wrap gap-1.5">
                {skills.map((skill, index) => (
                  <li key={`${skill}-${index}`} className="max-w-full break-words rounded-md border border-white/80 bg-white/70 px-2 py-1 text-[10px] font-medium text-slate-700">
                    {skill}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {education.length > 0 && (
            <Section title="Education" accent={colors[3]}>
              <div className="space-y-4">
                {education.map((item, index) => (
                  <div key={`education-${index}`} className="break-words text-xs">
                    <h3 className="font-semibold text-slate-800">{[item.degree, item.specialization].filter(Boolean).join(" - ")}</h3>
                    {item.institution && <p className="mt-1 text-slate-600">{item.institution}</p>}
                    {(item.graduationYear || dateRange(item.startDate || item.startYear, item.endDate || item.graduationYear)) && (
                      <p className="mt-1 text-[10px] text-slate-500">
                        {item.graduationYear || dateRange(item.startDate || item.startYear, item.endDate || item.graduationYear)}
                      </p>
                    )}
                    {item.academicScore && (
                      <p className="mt-1 text-[10px] text-slate-500">
                        {item.gradingScale === "PERCENTAGE" ? `${item.academicScore}%` : `CGPA ${item.academicScore}`}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Section>
          )}

          {certifications.length > 0 && (
            <Section title="Certifications" accent={colors[3]}>
              <ul className="space-y-2 text-xs">
                {certifications.map((item, index) => (
                  <li key={`certification-${index}`} className="break-words">
                    <p className="font-semibold text-slate-800">{item.title}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">{[item.issuer, item.year].filter(Boolean).join(" · ")}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {languages.length > 0 && (
            <Section title="Languages" accent={colors[3]}>
              <p className="break-words text-xs leading-5 text-slate-700">{languages.join(" · ")}</p>
            </Section>
          )}

          {interests.length > 0 && (
            <Section title="Interests" accent={colors[3]}>
              <p className="break-words text-xs leading-5 text-slate-700">{interests.join(" · ")}</p>
            </Section>
          )}
        </aside>

        <main className="min-w-0 p-6 sm:p-8">
          {text(profile.summary) && (
            <Section title="Professional Summary" accent={colors[3]}>
              <p className="whitespace-pre-line break-words text-xs leading-6 text-slate-700">{profile.summary}</p>
            </Section>
          )}

          {work.length > 0 && (
            <Section title="Experience" accent={colors[3]}>
              <div className="space-y-5">
                {work.map((item, index) => (
                  <article key={`experience-${index}`} className="break-inside-avoid">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <h3 className="break-words text-sm font-bold text-slate-900">{text(item.role) || text(item.company)}</h3>
                      <span className="shrink-0 text-[10px] font-medium text-slate-500">{dateRange(item.startDate, item.endDate)}</span>
                    </div>
                    <p className="mt-1 text-xs font-medium" style={{ color: colors[3] }}>
                      {[text(item.company), text(item.employmentType)].filter(Boolean).join(" · ")}
                    </p>
                    {text(item.description) && <p className="mt-2 whitespace-pre-line break-words text-xs leading-5 text-slate-600">{item.description}</p>}
                  </article>
                ))}
              </div>
            </Section>
          )}

          {projects.length > 0 && (
            <Section title="Selected Projects" accent={colors[3]}>
              <div className="space-y-4">
                {projects.map((item, index) => (
                  <article key={`project-${index}`} className="break-inside-avoid">
                    <h3 className="break-words text-sm font-bold text-slate-900">{text(item.title)}</h3>
                    {values(item.technologies).length > 0 && (
                      <p className="mt-1 break-words text-[10px] font-semibold" style={{ color: colors[3] }}>
                        {item.technologies.join(" · ")}
                      </p>
                    )}
                    {text(item.description) && <p className="mt-2 whitespace-pre-line break-words text-xs leading-5 text-slate-600">{item.description}</p>}
                    {(item.github || item.liveDemo) && (
                      <p className="mt-1 break-all text-[10px] text-slate-500">{[item.github, item.liveDemo].filter(Boolean).join(" · ")}</p>
                    )}
                  </article>
                ))}
              </div>
            </Section>
          )}
        </main>
      </div>
    </article>
  );
};

export default TemplateFour;
