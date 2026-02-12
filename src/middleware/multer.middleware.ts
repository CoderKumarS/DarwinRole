import multer, { type StorageEngine } from 'multer';
import type { Request } from 'express';

// Define the storage configuration
const storage: StorageEngine = multer.diskStorage({
    destination: function (
        _req: Request,
        _file: Express.Multer.File,
        callback: (error: Error | null, destination: string) => void
    ) {
        // You are responsible for creating this directory if it doesn't exist
        callback(null, './public/temp');
    },
    filename: function (
        _req: Request,
        file: Express.Multer.File,
        callback: (error: Error | null, filename: string) => void
    ) {
        // Generate a unique name to prevent overwriting files
        const uniqueSuffix = Date.now() + '_' + Math.round(Math.random() * 1E9);

        // Corrected: Use 'file.originalname' instead of 'file.filename' 
        // as 'filename' is only available AFTER the file is saved
        callback(null, file.originalname + "_" + uniqueSuffix);
    }
});

const upload = multer({ storage: storage });

export default upload;
