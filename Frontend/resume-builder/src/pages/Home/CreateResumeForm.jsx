import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom';
import Input from "../../components/Inputs/Input";
import axiosInstance from '../../utils/axiosInstance';
import { API_PATHS } from '../../utils/apiPaths';

const CreateResumeForm = ({ onResumeCreated, onClose }) => {
  const [title, setTitle] = useState("");
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();

  // Handle Create Resume
  const handleCreateResume = async (e) => {
    e.preventDefault();

    if (!title) {
      setError("Please enter resume title");
      return;
    }

    setError("");
    setIsLoading(true);

    //Create Resume API Call
    try {
      const response = await axiosInstance.post(API_PATHS.RESUME.CREATE, {
        title,
      });

      if (response.data?._id) {
        // Close modal first
        onClose && onClose();
        
        // Refresh the resume list in parent component
        onResumeCreated && onResumeCreated();
        
        // Navigate to the new resume
        navigate(`/resume/${response.data?._id}`);
      }
    } catch (error) {
      if (error.response && error.response.data.message) {
        setError(error.response.data.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };
  
  return (
    <div className="flex w-[min(90vw,460px)] flex-col justify-center p-7 sm:p-8">
      <h3 className="font-heading text-2xl font-bold tracking-tight text-slate-950">Create a new resume</h3>
      <p className="mb-3 mt-2 text-sm leading-5 text-slate-500">
      Give your resume a title to get started. You can edit all details later.
      </p>

      <form onSubmit={handleCreateResume}>
        <Input
          value={title}
          onChange={({ target }) => setTitle(target.value)}
          label="Resume Title"
          placeholder="Eg: Mike's Resume"
          type="text"
          disabled={isLoading}
        />

        {error && <p className="text-red-500 text-xs pb-2.5">{error}</p>}

        <button 
          type="submit" 
          className="btn-primary"
          disabled={isLoading}
        >
          {isLoading ? "Creating..." : "Create Resume"}
        </button>
      </form>
    </div>
  )
}

export default CreateResumeForm