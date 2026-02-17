import type { CreateProjectInput, ValidationResponse } from "#types/project.types.js";
import mongoose from "mongoose";
import { ApiError } from "./apiError.js";
export const validateCreateProject = (
  data: CreateProjectInput
): ValidationResponse => {
  const { name, keywords, description, duration, budget } = data;

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return {
      valid: false,
      statusCode: 400,
      message: "Project name is required",
    };
  }

  if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
    return {
      valid: false,
      statusCode: 400,
      message: "Keywords must be a non-empty array",
    };
  }

  for (const keyword of keywords) {
    if (typeof keyword !== "string" || keyword.trim().length === 0) {
      return {
        valid: false,
        statusCode: 400,
        message: "Each keyword must be a valid string",
      };
    }
  }

  if (
    duration === undefined ||
    typeof duration !== "string" ||
    duration.trim().length === 0
  ) {
    return {
      valid: false,
      statusCode: 400,
      message: "Duration must be a valid string",
    };
  }

  // Optional field: description
  if (
    description !== undefined &&
    typeof description !== "string"
  ) {
    return {
      valid: false,
      statusCode: 400,
      message: "Description must be a string",
    };
  }

  // Optional field: budget
  if (
    budget !== undefined &&
    (typeof budget !== "number" || budget < 0)
  ) {
    return {
      valid: false,
      statusCode: 400,
      message: "Budget must be a positive number",
    };
  }

  return {
    valid: true,
    statusCode: 200,
    message: "Validation successful",
  };
};

export const validateObjectId = (id: string, fieldName: string) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${fieldName}`);
  }
  return new mongoose.Types.ObjectId(id);
};

