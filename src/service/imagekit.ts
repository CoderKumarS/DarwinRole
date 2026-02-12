import ImageKit from "imagekit";
import fs from "fs";
import { type IImageKitResponse } from "src/types/types.js";

const imageKitClient = new ImageKit({
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY as string,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY as string,
    urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT as string
});

const uploadOnImagekit = async (localFilePath: string): Promise<IImageKitResponse | null> => {
    try {
        if (!localFilePath) return null;

        // Cast to 'any' during the call to bypass the missing SDK type
        const response = await (imageKitClient.upload({
            file: fs.readFileSync(localFilePath),
            fileName: `file_${Date.now()}`,
            folder: process.env.IMAGEKIT_FOLDER_NAME || "/temp"
        }) as any);

        if (fs.existsSync(localFilePath)) {
            fs.unlinkSync(localFilePath);
        }

        return response as IImageKitResponse;
    } catch (error) {
        if (fs.existsSync(localFilePath)) {
            fs.unlinkSync(localFilePath);
        }
        return null;
    }
};


export { uploadOnImagekit };
