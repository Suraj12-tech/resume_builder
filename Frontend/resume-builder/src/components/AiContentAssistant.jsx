import React, { useState } from "react";
import { Sparkles } from "lucide-react";

const AiContentAssistant = ({
  buttonLabel,
  onGenerate,
  onApply,
  isBusy = false,
  disabled = false,
  reviewNote = "Review this suggestion and use only details you can verify.",
}) => {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const generateDraft = async () => {
    setError("");
    setDraft("");
    setIsLoading(true);
    try {
      setDraft(await onGenerate());
    } catch (requestError) {
      setError(requestError.message || "AI generation failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mt-3">
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-md bg-purple-50 px-3 py-2 text-sm font-medium text-purple-700 hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-60"
        onClick={generateDraft}
        disabled={disabled || isLoading || (isBusy && !isLoading)}
      >
        <Sparkles size={16} />
        {isLoading ? "Generating..." : buttonLabel}
      </button>

      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}

      {draft && (
        <div className="mt-3 rounded-lg border border-purple-100 bg-purple-50/40 p-3">
          <label className="mb-1 block text-xs font-medium text-gray-700">
            AI draft — review and edit before using
          </label>
          <textarea
            className="form-input w-full resize-y"
            rows={4}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-label="Review generated AI draft"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {onApply && (
              <button
                type="button"
                className="btn-small"
                onClick={() => {
                  onApply(draft);
                  setDraft("");
                }}
              >
                Apply draft
              </button>
            )}
            <button
              type="button"
              className="btn-small-light"
              onClick={() => setDraft("")}
            >
              Dismiss
            </button>
          </div>
          {!onApply && (
            <p className="mt-2 text-xs text-gray-600">
              {reviewNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default AiContentAssistant;
