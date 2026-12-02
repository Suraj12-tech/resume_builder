import React from "react";
import Input from "../../../components/Inputs/Input";
import { Plus, Trash2 } from "lucide-react";

const EducationDetailsForm = ({
  educationInfo,
  updateArrayItem,
  addArrayItem,
  removeArrayItem,
}) => {
  return <div className="px-5 pt-5">
      <h2 className="text-lg font-semibold text-gray-900">Education</h2>

      <div className="mt-4 flex flex-col gap-4 mb-3">
        {educationInfo.map((education, index) => (
          <div
            key={index}
            className="border border-gray-200/80 p-4 rounded-lg relative"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Degree"
                placeholder="B.Tech in Computer Science"
                type="text"
                value={education.degree || ""}
                onChange={({ target }) =>
                  updateArrayItem(index, "degree", target.value)
                }
              />

              <Input
                label="Institution"
                placeholder="XYZ University"
                type="text"
                value={education.institution || ""}
                onChange={({ target }) =>
                  updateArrayItem(index, "institution", target.value)
                }
              />

              <Input
                label="Specialization / branch"
                placeholder="Computer Science"
                type="text"
                value={education.specialization || ""}
                onChange={({ target }) =>
                  updateArrayItem(index, "specialization", target.value)
                }
              />

              <Input
                label="Start Date"
                type="month"
                value={education.startDate || ""}
                onChange={({ target }) =>
                  updateArrayItem(index, "startDate", target.value)
                }
              />

              <Input
                label="End Date"
                type="month"
                value={education.endDate || ""}
                onChange={({ target }) =>
                  updateArrayItem(index, "endDate", target.value)
                }
              />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                label="Start year"
                type="number"
                min="1900"
                max="2200"
                value={education.startYear || ""}
                onChange={({ target }) =>
                  updateArrayItem(index, "startYear", target.value)
                }
              />
              <Input
                label="Graduation year"
                type="number"
                min="1900"
                max="2200"
                value={education.graduationYear || ""}
                onChange={({ target }) =>
                  updateArrayItem(index, "graduationYear", target.value)
                }
              />
              <label className="block text-xs font-medium text-slate-600">
                Graduation status
                <select
                  className="form-input mt-1"
                  value={education.graduationStatus || ""}
                  onChange={({ target }) =>
                    updateArrayItem(index, "graduationStatus", target.value)
                  }
                >
                  <option value="">Not specified</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="EXPECTED">Expected</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600">
                Grading system
                <select
                  className="form-input mt-1"
                  value={education.gradingScale || ""}
                  onChange={({ target }) =>
                    updateArrayItem(index, "gradingScale", target.value)
                  }
                >
                  <option value="">Not specified</option>
                  <option value="CGPA_10">CGPA (out of 10)</option>
                  <option value="CGPA_4">CGPA (out of 4)</option>
                  <option value="PERCENTAGE">Percentage</option>
                </select>
              </label>
              <Input
                label={`Academic score${education.gradingScale === "PERCENTAGE" ? " (%)" : education.gradingScale?.startsWith("CGPA") ? ` (${education.gradingScale === "CGPA_4" ? "out of 4" : "out of 10"})` : ""}`}
                placeholder="Optional"
                type="number"
                min="0"
                max={education.gradingScale === "PERCENTAGE" ? "100" : education.gradingScale === "CGPA_4" ? "4" : "10"}
                step="any"
                value={education.academicScore ?? ""}
                onChange={({ target }) =>
                  updateArrayItem(index, "academicScore", target.value)
                }
              />
              <Input
                label="Active backlogs (optional)"
                type="number"
                min="0"
                step="1"
                value={education.activeBacklogs ?? ""}
                onChange={({ target }) =>
                  updateArrayItem(index, "activeBacklogs", target.value)
                }
              />
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Academic score and backlog details are used for eligibility analysis and are not printed on your resume.
            </p>

            {educationInfo.length > 1 && (
              <button
                type="button"
                className="absolute top-3 right-3 text-sm text-red-600 hover:underline cursor-pointer"
                onClick={() => removeArrayItem(index)}
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}

        <button
          type="button"
          className="self-start flex items-center gap-2 px-4 py-2 rounded bg-purple-100 text-purple-800 text-sm font-medium hover:bg-purple-200 cursor-pointer"
          onClick={() =>
            addArrayItem({
              degree: "",
              specialization: "",
              institution: "",
              startDate: "",
              endDate: "",
              startYear: "",
              graduationYear: "",
              graduationStatus: "",
              academicScore: "",
              gradingScale: "",
              activeBacklogs: "",
            })
          }
        >
          <Plus /> Add Education
        </button>
      </div>
    </div>
};

export default EducationDetailsForm;
