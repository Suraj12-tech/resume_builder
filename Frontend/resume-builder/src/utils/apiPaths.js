export const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

// utils/apiPaths.js
export const API_PATHS = {
  AUTH: {
    REGISTER: "/api/auth/register",
    LOGIN: "/api/auth/login",
    PROFILE: "/api/auth/profile",
    UPLOAD_IMAGE: "/api/auth/upload-image",
    TEMPLATES: "/api/templates",
    RESEND_VERIFICATION: "/api/auth/resend-verification",
    VERIFY_EMAIL: "/api/auth/verify-email",
  },
  RESUME: {
    CREATE: "/api/resumes",
    IMPORT_EXTRACT: "/api/resumes/import/extract",
    GET_ALL: "/api/resumes",
    GET_BY_ID: (id) => `/api/resumes/${id}`,
    UPDATE: (id) => `/api/resumes/${id}`,
    DELETE: (id) => `/api/resumes/${id}`,
    UPLOAD_IMAGES: (id) => `/api/resumes/${id}/upload-images`,
  },
  PAYMENT: {
    CREATE_ORDER: "/api/payment/create-order",
    VERIFY: "/api/payment/verify",
    HISTORY: "/api/payment/history",
    ORDER_DETAILS: (orderId) => `/api/payment/order/${orderId}`,
  },
  EMAIL: {
    SEND_RESUME: "/api/email/send-resume",
  },
  AI: {
    GENERATE: (id) => `/api/ai/resumes/${id}/generate`,
    ANALYZE: (id) => `/api/ai/resumes/${id}/analyze`,
    LOAD_ANALYSIS_CACHE: (id) => `/api/ai/resumes/${id}/analysis/cache`,
    SAVE_ANALYSIS_HISTORY: (id) => `/api/ai/resumes/${id}/analysis/history`,
  },
  ANALYSIS_HISTORY: {
    LIST: "/api/job-analysis-history",
    STATS: "/api/job-analysis-history/stats",
    GET: (id) => `/api/job-analysis-history/${id}`,
    DELETE: (id) => `/api/job-analysis-history/${id}`,
  },
  INTERVIEW_PREPARATION: {
    GENERATE: (resumeId) => `/api/interview-preparation/resumes/${resumeId}/sessions`,
    SESSIONS: "/api/interview-preparation/sessions",
    SESSION: (id) => `/api/interview-preparation/sessions/${id}`,
    DELETE_SESSION: (id) => `/api/interview-preparation/sessions/${id}`,
    RETRY_BATCH: (id, index) => `/api/interview-preparation/sessions/${id}/batches/${index}/retry`,
    UPDATE_QUESTION: (id, questionId) => `/api/interview-preparation/sessions/${id}/questions/${questionId}`,
    EVALUATE_ANSWER: (id, questionId) => `/api/interview-preparation/sessions/${id}/questions/${questionId}/evaluate`,
  },
  COVER_LETTERS: {
    LIST: "/api/cover-letters",
    GENERATE: (resumeId) => `/api/cover-letters/resumes/${resumeId}/generate`,
    GET: (id) => `/api/cover-letters/${id}`,
    UPDATE: (id) => `/api/cover-letters/${id}`,
    DELETE: (id) => `/api/cover-letters/${id}`,
  },
};
