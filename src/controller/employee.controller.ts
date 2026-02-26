import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { ApiError } from "#utils/apiError.js";
import { searchEmployees, findEmployeeByIdAndExcludeSensitives } from "#repository/employee.repository.js";

/**
 * @desc Search employees by name, email, or designation
 * @route GET /api/v1/employees/search?q=...
 * @access Private
 */
export const searchEmployeesHandler = asyncHandler(async (req: Request, res: Response) => {
    const { q, limit } = req.query;

    if (!q || typeof q !== 'string' || q.trim().length < 1) {
        return res.status(200).json(new ApiResponse(200, [], "No query provided"));
    }

    const results = await searchEmployees(q.trim(), limit ? Number(limit) : 10);
    return res.status(200).json(new ApiResponse(200, results, "Employees fetched successfully"));
});

/**
 * @desc Get employee by ID
 * @route GET /api/v1/employees/:id
 * @access Private
 */
export const getEmployeeByIdHandler = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as { id: string };

    if (!id) throw new ApiError(400, "Employee ID is required");

    const employee = await findEmployeeByIdAndExcludeSensitives(id);
    if (!employee) throw new ApiError(404, "Employee not found");

    return res.status(200).json(new ApiResponse(200, employee, "Employee fetched successfully"));
});
