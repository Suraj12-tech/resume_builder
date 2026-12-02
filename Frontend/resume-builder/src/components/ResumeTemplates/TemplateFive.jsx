import React from "react";
import { normalizeAtsParagraphs } from "../../utils/atsResumeText";

const DEFAULT_THEME = ["#FFFFFF", "#F1F5F9", "#E2E8F0", "#334155", "#172033"];
const values = (value) => (Array.isArray(value) ? value.filter(Boolean) : []);
const text = (value) => (typeof value === "string" ? value.trim() : "");
const dateRange = (start, end) => [text(start), text(end)].filter(Boolean).join(" - ");
const linkHref = (value) => {
  const safe = text(value);
  if (!safe) return "";
  return /^https?:\/\//i.test(safe) ? safe : `https://${safe}`;
};

const Section = ({ title, accent, children }) => (
  <section className="mb-5">
    <h2 className="mb-2 border-b pb-1.5 text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: accent, borderColor: "#CBD5E1" }}>
      {title}
    </h2>
    {children}
  </section>
);

const TemplateFive = ({ resumeData = {}, colorPalette = [] }) => {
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
  const links = [
    ["Email", text(contact.email), contact.email ? `mailto:${contact.email}` : ""],
    ["Phone", text(contact.phone), contact.phone ? `tel:${contact.phone.replace(/[^\d+]/g, "")}` : ""],
    ["LinkedIn", text(contact.linkedin || contact.linkedIn), linkHref(contact.linkedin || contact.linkedIn)],
    ["GitHub", text(contact.github), linkHref(contact.github)],
    ["Website", text(contact.website), linkHref(contact.website)],
  ].filter(([, value]) => value);

  return (
    <article className="mx-auto w-full bg-white px-[6.67%] py-8 text-slate-800 shadow-xl shadow-slate-900/10 sm:py-10 print:shadow-none">
      <header className="border-b-2 pb-4 text-center" style={{ borderColor: colors[3] }}>
        <h1 className="break-words font-heading text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
          {text(profile.fullName) || "Your Name"}
        </h1>
        {text(profile.designation) && <p className="mt-1 text-sm font-semibold text-slate-700">{profile.designation}</p>}
        {text(resumeData.title) && <p className="mt-1 text-xs text-slate-500">{resumeData.title}</p>}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] leading-4 text-slate-600">
          {contact.location && <span>{contact.location}</span>}
          {contact.location && contactItemsSeparator(links.length)}
          {links.map(([label, value, href], index) => (
            <React.Fragment key={label}>
              {index > 0 && <span aria-hidden="true">|</span>}
              <a className="break-all underline-offset-2 hover:underline" href={href} target={href.startsWith("http") ? "_blank" : undefined} rel={href.startsWith("http") ? "noreferrer" : undefined}>
                {value}
              </a>
            </React.Fragment>
          ))}
        </div>
      </header>

      <main className="pt-5">
        {text(profile.summary) && (
          <Section title="Professional Summary" accent={colors[3]}>
            <p className="w-full break-words text-xs leading-5 text-slate-700">
              {normalizeAtsParagraphs(profile.summary)}
            </p>
          </Section>
        )}

        {skills.length > 0 && (
          <Section title="Technical Skills" accent={colors[3]}>
            <p className="break-words text-xs leading-5 text-slate-700">
              <span className="font-semibold text-slate-800">Technologies: </span>{skills.join(", ")}
            </p>
          </Section>
        )}

        {work.length > 0 && (
          <Section title="Experience" accent={colors[3]}>
            <div className="space-y-3">
              {work.map((item, index) => (
                <article key={`experience-${index}`} className="min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="min-w-0 break-words text-xs font-bold text-slate-900">{[text(item.role), text(item.company)].filter(Boolean).join(" | ")}</h3>
                    <span className="shrink-0 text-[10px] text-slate-600">{dateRange(item.startDate, item.endDate)}</span>
                  </div>
                  {item.employmentType && <p className="mt-0.5 text-[10px] italic text-slate-500">{item.employmentType}</p>}
                  {text(item.description) && (
                    <p className="mt-1 w-full break-words text-xs leading-5 text-slate-700">
                      {normalizeAtsParagraphs(item.description)}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </Section>
        )}

        {projects.length > 0 && (
          <Section title="Projects" accent={colors[3]}>
            <div className="space-y-3">
              {projects.map((item, index) => (
                <article key={`project-${index}`} className="min-w-0">
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
                    <h3 className="break-words text-xs font-bold text-slate-900">{text(item.title)}</h3>
                    <span className="min-w-0 max-w-full break-all text-[10px] text-slate-500">{[item.github, item.liveDemo].filter(Boolean).join(" | ")}</span>
                  </div>
                  {values(item.technologies).length > 0 && <p className="mt-0.5 break-words text-[10px] font-medium text-slate-600">Technologies: {item.technologies.join(", ")}</p>}
                  {text(item.description) && (
                    <p className="mt-1 w-full break-words text-xs leading-5 text-slate-700">
                      {normalizeAtsParagraphs(item.description)}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </Section>
        )}

        {education.length > 0 && (
          <Section title="Education" accent={colors[3]}>
            <div className="space-y-2.5">
              {education.map((item, index) => (
                <article key={`education-${index}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <h3 className="break-words text-xs font-bold text-slate-900">{[item.degree, item.specialization].filter(Boolean).join(", ")}</h3>
                    {item.institution && <p className="mt-0.5 text-xs text-slate-700">{item.institution}</p>}
                    {item.academicScore && <p className="mt-0.5 text-[10px] text-slate-600">{item.gradingScale === "PERCENTAGE" ? `${item.academicScore}%` : `CGPA ${item.academicScore}`}{item.activeBacklogs ? ` · Active backlogs: ${item.activeBacklogs}` : ""}</p>}
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-600">{item.graduationYear || dateRange(item.startDate || item.startYear, item.endDate || item.graduationYear)}</span>
                </article>
              ))}
            </div>
          </Section>
        )}

        {certifications.length > 0 && (
          <Section title="Certifications" accent={colors[3]}>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {certifications.map((item, index) => (
                <li key={`certification-${index}`} className="break-words">
                  <span className="font-semibold text-slate-800">{item.title}</span>
                  {[item.issuer, item.year].filter(Boolean).length > 0 && <span> — {[item.issuer, item.year].filter(Boolean).join(", ")}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {languages.length > 0 && (
          <Section title="Languages" accent={colors[3]}>
            <p className="break-words text-xs text-slate-700">{languages.join(", ")}</p>
          </Section>
        )}

        {interests.length > 0 && (
          <Section title="Interests" accent={colors[3]}>
            <p className="break-words text-xs text-slate-700">{interests.join(", ")}</p>
          </Section>
        )}
      </main>
    </article>
  );
};

const contactItemsSeparator = (linkCount) => (linkCount > 0 ? <span aria-hidden="true">|</span> : null);

export default TemplateFive;
