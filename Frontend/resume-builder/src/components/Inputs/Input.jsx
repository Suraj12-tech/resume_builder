import React, { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

const Input = ({ value, onChange, label, placeholder, type }) => {
  const [showPassword, setShowPassword] = useState(false);
  const inputId = useId();

  const toggleShowPassword = () => {
    setShowPassword(!showPassword);
  };

  return <div>
      <label htmlFor={inputId} className="text-[13px] font-medium text-slate-700">{label}</label>

      <div className="input-box">
        <input
          id={inputId}
          type={type === "password" ? (showPassword ? "text" : "password") : type}
          placeholder={placeholder}
          className="w-full bg-transparent outline-none"
          value={value}
          onChange={(e) => onChange(e)}
        />

        {type === "password" && (
          <button
            type="button"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={toggleShowPassword}
          >
            {showPassword ? <Eye size={19} /> : <EyeOff size={19} />}
          </button>
        )}
      </div>
    </div>
};

export default Input;
