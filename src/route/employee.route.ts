import { Router } from "express";
import { searchEmployeesHandler, getEmployeeByIdHandler } from "#controller/employee.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

router.use(verifyJWT);

// GET /api/v1/employees/search?q=...
router.get("/search", searchEmployeesHandler);

// GET /api/v1/employees/:id
router.get("/:id", getEmployeeByIdHandler);

export default router;
