import type { IApiResponse } from "src/types/types.js";

class ApiResponse<T> implements IApiResponse<T> {
    public statusCode: number;
    public data: T;
    public message: string;
    public success: boolean;

    constructor(
        statusCode: number,
        data: T,
        message: string = "Success"
    ) {
        this.statusCode = statusCode;
        this.data = data;
        this.message = message;
        // Automatically sets success to true if status is 2xx or 3xx
        this.success = statusCode < 400;
    }
}

export { ApiResponse };
