import React, { useContext, useState } from "react";
import {
  BarChart3,
  BriefcaseBusiness,
  ChevronRight,
  Crown,
  FileClock,
  FilePlus2,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessagesSquare,
  PenLine,
  UserRound,
  X,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { UserContext } from "../../context/userContext";

const navigation = [
  {
    label: "Workspace",
    items: [
      { label: "Dashboard", to: "/dashboard", icon: <LayoutDashboard size={17} strokeWidth={1.8} /> },
      { label: "My Resumes", to: "/dashboard", icon: <FileText size={17} strokeWidth={1.8} /> },
      { label: "Import Resume", to: "/resume/import", icon: <FilePlus2 size={17} strokeWidth={1.8} /> },
    ],
  },
  {
    label: "AI Career Tools",
    items: [
      { label: "Job Compatibility", to: "/dashboard#resumes", icon: <BriefcaseBusiness size={17} strokeWidth={1.8} /> },
      { label: "Analysis History", to: "/job-analysis-history", icon: <FileClock size={17} strokeWidth={1.8} /> },
      { label: "Compare Jobs", to: "/job-comparison", icon: <BarChart3 size={17} strokeWidth={1.8} /> },
      { label: "Interview Preparation", to: "/interview-preparation", icon: <MessagesSquare size={17} strokeWidth={1.8} /> },
      { label: "Cover Letter Generator", to: "/cover-letters", icon: <PenLine size={17} strokeWidth={1.8} /> },
    ],
  },
];

const Navbar = () => {
  const { user, clearUser } = useContext(UserContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const isActive = (path, label) => {
    if (label === "Import Resume") return location.pathname === path;
    if (label === "Analysis History") return location.pathname.startsWith(path);
    if (label === "Compare Jobs") return location.pathname === path;
    if (label === "Interview Preparation") return location.pathname === path;
    if (label === "Cover Letter Generator") return location.pathname === path;
    if (label === "My Resumes") return location.pathname === "/dashboard" && location.hash === "#resumes";
    if (label === "Job Compatibility") return location.pathname.startsWith("/resume/");
    return location.pathname === path && !location.hash;
  };

  const logout = () => {
    clearUser();
    setMobileOpen(false);
    navigate("/");
  };

  const renderNavigation = () => (
    <>
      {navigation.map((group) => (
        <div key={group.label} className="mb-7">
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            {group.label}
          </p>
          <div className="space-y-1">
            {group.items.map(({ label, to, icon }) => {
              const active = isActive(to, label);
              const target = label === "My Resumes" ? "/dashboard#resumes" : to;
              return (
                <Link
                  key={label}
                  to={target}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`group flex min-h-10 items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition-colors duration-150 ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {icon}
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {active && <ChevronRight size={15} className="text-indigo-500" />}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
      <div>
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          Account
        </p>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setProfileOpen(true);
              setMobileOpen(false);
            }}
            className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <UserRound size={17} strokeWidth={1.8} />
            <span>Profile</span>
          </button>
          <Link
            to="/#plans"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <Crown size={17} strokeWidth={1.8} />
            <span>Upgrade Plan</span>
          </Link>
          <button
            type="button"
            onClick={logout}
            className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut size={17} strokeWidth={1.8} />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
        <Link to="/dashboard" className="flex items-center gap-2.5 font-semibold tracking-tight text-slate-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-200">
            <FileText size={19} />
          </span>
          <span>Resume Builder</span>
        </Link>
        <button
          type="button"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((open) => !open)}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation overlay"
          className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(84vw,280px)] flex-col border-r border-slate-200 bg-white px-4 pb-4 pt-5 shadow-xl transition-transform duration-200 lg:z-30 lg:w-64 lg:translate-x-0 lg:shadow-none ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="mb-8 hidden items-center gap-3 px-2 lg:flex">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-200">
            <FileText size={20} />
          </span>
          <span>
            <span className="block text-[15px] font-bold tracking-tight text-slate-900">Resume Builder</span>
            <span className="block text-[11px] text-slate-500">Career workspace</span>
          </span>
        </Link>
        <div className="mb-6 flex items-center justify-between px-2 lg:hidden">
          <span className="text-sm font-semibold text-slate-900">Navigation</span>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>
        <nav aria-label="Main navigation" className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
          {renderNavigation()}
        </nav>
        {user && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              {user.profileImageUrl ? (
                <img
                  src={user.profileImageUrl}
                  alt=""
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">
                  {(user.name || user.email || "U").slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-800">{user.name || "Your account"}</span>
                <span className="block truncate text-xs text-slate-500">{user.subscriptionPlan === "premium" ? "Premium plan" : "Basic plan"}</span>
              </span>
              <button
                type="button"
                aria-label="View profile"
                onClick={() => setProfileOpen(true)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-indigo-700"
              >
                <UserRound size={16} />
              </button>
            </div>
          </div>
        )}
      </aside>

      {profileOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setProfileOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-dialog-title"
            className="w-full max-w-sm animate-modal-in rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Account</p>
                <h2 id="profile-dialog-title" className="mt-1 text-xl font-semibold text-slate-900">Your profile</h2>
              </div>
              <button
                type="button"
                aria-label="Close profile dialog"
                onClick={() => setProfileOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4 text-sm">
              <div><p className="text-xs text-slate-500">Name</p><p className="mt-0.5 font-medium text-slate-800">{user?.name || "Not provided"}</p></div>
              <div><p className="text-xs text-slate-500">Email</p><p className="mt-0.5 break-all font-medium text-slate-800">{user?.email || "Not provided"}</p></div>
              <div><p className="text-xs text-slate-500">Plan</p><p className="mt-0.5 font-medium capitalize text-slate-800">{user?.subscriptionPlan || "Basic"}</p></div>
            </div>
            <button type="button" onClick={() => setProfileOpen(false)} className="mt-5 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
              Done
            </button>
          </section>
        </div>
      )}
    </>
  );
};

export default Navbar;
