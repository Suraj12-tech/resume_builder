import React, { useState } from "react";
import Input from "../../components/Inputs/Input";
import { validateEmail } from "../../utils/helper";
import ProfilePhotoSelector from "../../components/Inputs/ProfilePhotoSelector";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import uploadImage from "../../utils/uploadImage";

const SignUp = ({setCurrentPage}) => {
  const [profilePic, setProfilePic] = useState(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState(null);
  const [info, setInfo] = useState("");
  const [verificationSent, setVerificationSent] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Handle SignUp Form Submit
  const handleSignUp = async (e) => {
    e.preventDefault();

    let profileImageUrl = "";
    const normalizedEmail = email.trim();

    if (!fullName) {
      setError("Please enter full name.");
      return;
    }

    if (!validateEmail(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!password) {
      setError("Please enter the password");
      return;
    }

    setError("");
    setInfo("");
    setIsSubmitting(true);

    //SignUp API Call
    try {
      // Upload image if present
      if (profilePic) {
        const imgUploadRes = await uploadImage(profilePic);
        profileImageUrl = imgUploadRes.imageUrl || "";
      }

      const response = await axiosInstance.post(API_PATHS.AUTH.REGISTER, {
        name: fullName,
        email: normalizedEmail,
        password,
        profileImageUrl,
      });

      const emailVerified = response?.data?.emailVerified;

      if (emailVerified) {
        setVerificationSent(false);
        setInfo("Account created successfully. You can log in now.");
        setRegisteredEmail("");
        return;
      }

      setVerificationSent(true);
      setRegisteredEmail(normalizedEmail);
      setInfo("We've sent a verification link to your email. Please verify to log in.");
    } catch (error) {
      if (error.response && error.response.data.message) {
        setError(error.response.data.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setError("");
    setInfo("");
    try {
      await axiosInstance.post(API_PATHS.AUTH.RESEND_VERIFICATION, {
        email: (registeredEmail || email).trim(),
      });
      setInfo("Verification email resent. Please check your inbox.");
    } catch (error) {
      if (error.response && error.response.data.message) {
        setError(error.response.data.message);
      } else {
        setError("Failed to resend verification email. Please try again.");
      }
    }
  };

  return (
    <div className="flex w-[min(90vw,440px)] flex-col justify-center p-7 sm:p-8">
      <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
        <span className="text-lg font-bold">R</span>
      </span>
      <h3 className="font-heading text-2xl font-bold tracking-tight text-slate-950">Create your account</h3>
      <p className="mb-6 mt-2 text-sm text-slate-500">
        Join us today by entering your details below.
      </p>

      {!verificationSent ? (
        <form onSubmit={handleSignUp}>

          <ProfilePhotoSelector image={profilePic} setImage={setProfilePic} />

          <div className="grid grid-cols-1 md:grid-cols-1 gap-2">
            <Input
              value={fullName}
              onChange={({ target }) => setFullName(target.value)}
              label="Full Name"
              placeholder="John"
              type="text"
            />

            <Input
              value={email}
              onChange={({ target }) => setEmail(target.value)}
              label="Email Address"
              placeholder="john@example.com"
              type="text"
            />

            <Input
              value={password}
              onChange={({ target }) => setPassword(target.value)}
              label="Password"
              placeholder="Min 8 Characters"
              type="password"
            />
          </div>

          {error && <p className="text-red-500 text-xs pb-2.5">{error}</p>}
          {info && <p className="text-green-600 text-xs pb-2.5">{info}</p>}

          <button type="submit" className="btn-primary" disabled={isSubmitting}>
            {isSubmitting ? "PLEASE WAIT..." : "SIGN UP"}
          </button>

          <p className="text-[13px] text-slate-800 mt-3">
            Already an account?{" "}
            <button
              type="button"
              className="font-medium text-primary underline cursor-pointer"
              onClick={() => {
                setCurrentPage("login");
              }}
            >
              Login
            </button>
          </p>
        </form>
      ) : (
        <div>
          <div className="bg-purple-50 border border-purple-200 text-purple-800 text-sm p-3 rounded mb-3">
            {info || "We've sent a verification link to your email. Please verify to log in."}
          </div>
          <button
            type="button"
            className="btn-small"
            onClick={handleResendVerification}
          >
            Resend Verification Email
          </button>
          <p className="text-[13px] text-slate-800 mt-3">
            Back to {" "}
            <button
              type="button"
              className="font-medium text-primary underline cursor-pointer"
              onClick={() => setCurrentPage("login")}
            >
              Login
            </button>
          </p>
        </div>
      )}
    </div>
  )
}

export default SignUp