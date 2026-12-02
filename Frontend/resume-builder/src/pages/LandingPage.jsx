import React, { useContext, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BriefcaseBusiness,
  Check,
  ClipboardCheck,
  Download,
  FileText,
  LayoutTemplate,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import HERO_IMG from "../assets/hero-img.png";
import Modal from "../components/Modal";
import ProfileInfoCard from "../components/Cards/ProfileInfoCard";
import { UserContext } from "../context/userContext";
import Login from "./Auth/Login";
import SignUp from "./Auth/SignUp";
import { resumeTemplates } from "../utils/data";

const LandingPage = () => {
  const { user } = useContext(UserContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [openAuthModal, setOpenAuthModal] = useState(false);
  const [currentPage, setCurrentPage] = useState("login");

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const verified = params.get("emailVerified");
    if (!verified) return;

    const handledKey = "emailVerifiedToastHandled";
    if (sessionStorage.getItem(handledKey) === "true") {
      navigate(location.pathname, { replace: true });
      return;
    }

    if (verified === "success") {
      toast.success("Email verified successfully. You can now log in.");
      setCurrentPage("login");
      setOpenAuthModal(true);
    } else if (verified === "failed") {
      toast.error(params.get("reason") || "Email verification failed. Please request a new link.");
      setCurrentPage("login");
      setOpenAuthModal(true);
    }

    sessionStorage.setItem(handledKey, "true");
    navigate(location.pathname, { replace: true });
  }, [location.pathname, location.search, navigate]);

  const handleCTA = () => {
    if (user) {
      navigate("/dashboard");
    } else {
      setCurrentPage("login");
      setOpenAuthModal(true);
    }
  };

  const features = [
    {
      icon: <FileText className="h-7 w-7 text-purple-700" />,
      title: "Guided resume editor",
      description: "Create dedicated sections for your profile, contact details, work, education, skills, projects, and more.",
    },
    {
      icon: <Save className="h-7 w-7 text-purple-700" />,
      title: "Automatic saving",
      description: "Resume edits save after a short pause. A manual save button and visible save status are also available.",
    },
    {
      icon: <LayoutTemplate className="h-7 w-7 text-purple-700" />,
      title: "Five resume templates",
      description: "Choose from three free and two premium layouts, with customizable accent colors.",
    },
    {
      icon: <Download className="h-7 w-7 text-purple-700" />,
      title: "PDF export and email",
      description: "Preview and download your formatted resume as a PDF, or send a generated PDF attachment by email.",
    },
    {
      icon: <Sparkles className="h-7 w-7 text-purple-700" />,
      title: "Resume guidance",
      description: "Review a rule-based quality estimate, section completion progress, and missing-information suggestions.",
    },
    {
      icon: <BriefcaseBusiness className="h-7 w-7 text-purple-700" />,
      title: "Job description analysis",
      description: "Compare required and preferred technical skills, section relevance, and overall compatibility using transparent rules.",
    },
    {
      icon: <Award className="h-7 w-7 text-purple-700" />,
      title: "Resume dashboard",
      description: "See your resume collection, completion status, and average rule-based score in one place.",
    },
  ];

  return (
    <div className="min-h-full w-full bg-white text-gray-900">
      <header className="sticky top-0 z-50 border-b border-purple-100 bg-white/90 backdrop-blur-md">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <a href="#" className="flex items-center gap-2 text-xl font-bold text-purple-800">
            <FileText className="h-6 w-6 text-purple-600" />
            Resume Builder
          </a>
          <nav className="hidden items-center gap-7 text-sm font-medium text-gray-600 md:flex">
            <a href="#features" className="hover:text-purple-700">Features</a>
            <a href="#templates" className="hover:text-purple-700">Templates</a>
            <a href="#plans" className="hover:text-purple-700">Plans</a>
          </nav>
          {user ? (
            <ProfileInfoCard />
          ) : (
            <button
              className="rounded-lg bg-purple-700 px-5 py-2.5 font-semibold text-white transition hover:bg-purple-800"
              onClick={handleCTA}
            >
              Sign in
            </button>
          )}
        </div>
      </header>

      <main>
        <section className="overflow-hidden bg-gradient-to-br from-purple-50 via-white to-indigo-50">
          <div className="container mx-auto grid items-center gap-10 px-4 py-16 md:py-24 lg:grid-cols-2">
            <div className="relative z-10">
              <span className="inline-flex items-center gap-2 rounded-full border border-purple-100 bg-white px-4 py-2 text-sm font-medium text-purple-700 shadow-sm">
                <ShieldCheck className="h-4 w-4" />
                A practical workspace for your next application
              </span>
              <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                Build a resume that reflects{" "}
                <span className="text-purple-700">your experience.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-gray-600">
                Create and save a polished resume, explore templates, export a PDF, and compare your experience with a job description using transparent, rule-based guidance.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <button
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-purple-700 px-6 py-3.5 font-semibold text-white shadow-lg shadow-purple-200 transition hover:bg-purple-800"
                  onClick={handleCTA}
                >
                  Create your resume <ArrowRight className="h-5 w-5" />
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center justify-center rounded-lg border border-purple-200 bg-white px-6 py-3.5 font-semibold text-purple-800 transition hover:bg-purple-50"
                >
                  Explore features
                </a>
              </div>
              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-gray-600">
                <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-purple-600" />Progress tracking</span>
                <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-purple-600" />Manual and automatic save</span>
                <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-purple-600" />PDF download</span>
              </div>
            </div>
            <div className="relative mx-auto w-full max-w-xl">
              <div className="absolute -inset-5 rounded-[2rem] bg-purple-200/50 blur-2xl" />
              <img
                src={HERO_IMG}
                alt="Preview of a resume created with the resume builder"
                className="relative w-full rounded-2xl border border-white shadow-2xl"
              />
              <div className="absolute -bottom-5 left-3 flex items-center gap-3 rounded-xl border border-purple-100 bg-white p-4 shadow-xl sm:left-[-1rem]">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-100 text-purple-700">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Job compatibility</p>
                  <p className="text-xs text-gray-500">Rule-based estimate</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="scroll-mt-20 py-16 md:py-20">
          <div className="container mx-auto px-4">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <p className="text-sm font-semibold uppercase tracking-wider text-purple-700">Built around your workflow</p>
              <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Useful tools, clearly explained</h2>
              <p className="mt-4 text-gray-600">
                Practical resume editing and matching features. Scores are estimates based on visible rules, not AI or hiring predictions.
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => (
                <article key={feature.title} className="rounded-2xl border border-purple-100 bg-white p-6 transition hover:-translate-y-1 hover:shadow-lg hover:shadow-purple-100/70">
                  <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50">
                    {feature.icon}
                  </div>
                  <h3 className="text-lg font-semibold">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{feature.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="templates" className="scroll-mt-20 bg-purple-50/60 py-16 md:py-20">
          <div className="container mx-auto grid items-center gap-10 px-4 lg:grid-cols-2">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-purple-700">Resume design</p>
              <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Five layouts. Your choice of color.</h2>
              <p className="mt-4 leading-relaxed text-gray-600">
                Preview your saved content in the available templates, choose from the built-in color palettes, then download a PDF.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-gray-700">
                <li className="flex gap-3"><Check className="h-5 w-5 shrink-0 text-purple-700" />Three templates are included with the Basic plan.</li>
                <li className="flex gap-3"><Check className="h-5 w-5 shrink-0 text-purple-700" />Two additional designs remain available with Premium access.</li>
                <li className="flex gap-3"><Check className="h-5 w-5 shrink-0 text-purple-700" />ATS-Friendly Tech exports selectable, searchable PDF text.</li>
              </ul>
              <button className="mt-7 inline-flex items-center gap-2 font-semibold text-purple-800 hover:text-purple-950" onClick={handleCTA}>
                Open the resume builder <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm sm:p-8">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {resumeTemplates.map((template, index) => (
                  <div key={template.id} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-center sm:p-4">
                    <div className={`mx-auto flex h-24 items-center justify-center rounded-lg ${template.isPremium ? "bg-indigo-100" : index === 0 ? "bg-cyan-100" : "bg-emerald-100"}`}>
                      <FileText className="h-9 w-9 text-purple-700" />
                    </div>
                    <p className="mt-3 text-xs font-semibold">{template.name}</p>
                    <p className={`mt-1 text-[10px] ${template.isPremium ? "text-amber-700" : "text-emerald-700"}`}>
                      {template.isPremium ? "Premium" : "Free"}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex items-center gap-3 rounded-xl bg-purple-50 p-4">
                <Award className="h-5 w-5 text-purple-700" />
                <p className="text-sm text-gray-700">Get a rule-based quality score and missing-section suggestions while editing.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="plans" className="scroll-mt-20 py-16 md:py-20">
          <div className="container mx-auto px-4">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <p className="text-sm font-semibold uppercase tracking-wider text-purple-700">Plans</p>
              <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Choose your template access</h2>
              <p className="mt-3 text-gray-600">Premium template checkout uses Razorpay and requires valid deployment configuration.</p>
            </div>
            <div className="mx-auto grid max-w-3xl gap-5 md:grid-cols-2">
              <article className="rounded-2xl border border-gray-200 bg-white p-7">
                <h3 className="text-xl font-semibold">Basic</h3>
                <p className="mt-3 text-3xl font-bold">Free</p>
                <p className="mt-2 text-sm text-gray-600">Choose from three free templates, editing tools, and PDF export.</p>
                <button className="mt-6 w-full rounded-lg bg-purple-50 px-5 py-3 font-semibold text-purple-800 hover:bg-purple-100" onClick={handleCTA}>
                  Get started
                </button>
              </article>
              <article className="rounded-2xl border border-purple-300 bg-gradient-to-br from-purple-800 to-indigo-800 p-7 text-white shadow-lg shadow-purple-100">
                <h3 className="text-xl font-semibold">Premium</h3>
                <p className="mt-3 text-3xl font-bold">₹999</p>
                <p className="mt-2 text-sm text-purple-100">Unlock the two additional resume templates through the integrated payment flow.</p>
                <button className="mt-6 w-full rounded-lg bg-white px-5 py-3 font-semibold text-purple-800 hover:bg-purple-50" onClick={handleCTA}>
                  View plans in the app
                </button>
              </article>
            </div>
          </div>
        </section>

        <section className="bg-purple-800 py-14 text-white">
          <div className="container mx-auto flex flex-col items-center justify-between gap-6 px-4 text-center sm:flex-row sm:text-left">
            <div>
              <h2 className="text-2xl font-bold">Ready to organize your next application?</h2>
              <p className="mt-2 text-purple-100">Create a resume, save your progress, and tailor it to a role.</p>
            </div>
            <button className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-white px-6 py-3 font-semibold text-purple-800 hover:bg-purple-50" onClick={handleCTA}>
              Open builder <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-100 bg-white py-6">
        <div className="container mx-auto flex flex-col items-center justify-between gap-3 px-4 text-sm text-gray-500 sm:flex-row">
          <span className="font-semibold text-purple-800">Resume Builder</span>
          <span>Resume tools with transparent, rule-based guidance.</span>
        </div>
      </footer>

      <Modal
        isOpen={openAuthModal}
        onClose={() => {
          setOpenAuthModal(false);
          setCurrentPage("login");
        }}
        hideHeader
      >
        <div>
          {currentPage === "login" && <Login setCurrentPage={setCurrentPage} />}
          {currentPage === "signup" && <SignUp setCurrentPage={setCurrentPage} />}
        </div>
      </Modal>
    </div>
  );
};

export default LandingPage;
