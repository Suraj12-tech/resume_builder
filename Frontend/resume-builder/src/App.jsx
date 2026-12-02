import React from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import LandingPage from "./pages/LandingPage";
import Dashboard from "./pages/Home/Dashboard";
import EditResume from "./pages/ResumeUpdate/EditResume";
import JobAnalysisHistory from "./pages/Home/JobAnalysisHistory";
import JobComparison from "./pages/Home/JobComparison";
import InterviewPreparation from "./pages/Home/InterviewPreparation";
import ResumeImport from "./pages/Home/ResumeImport";
import CoverLetterGenerator from "./pages/Home/CoverLetterGenerator";
import UserProvider from "./context/userContext";

const App = () => {
  return (
    <UserProvider>
      <div>
        <Router>
          <Routes>
            {/* Default Route */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/job-analysis-history" element={<JobAnalysisHistory />} />
            <Route path="/job-analysis-history/:analysisId" element={<JobAnalysisHistory />} />
            <Route path="/job-comparison" element={<JobComparison />} />
            <Route path="/interview-preparation" element={<InterviewPreparation />} />
            <Route path="/resume/import" element={<ResumeImport />} />
            <Route path="/cover-letters" element={<CoverLetterGenerator />} />
            <Route path="/resume/:resumeId" element={<EditResume />} />
          </Routes>
        </Router>
      </div>

      <Toaster
        toastOptions={{
          className: "",
          style: {
            fontSize: "13px",
          },
        }}
      />
    </UserProvider>
  );
};

export default App;
