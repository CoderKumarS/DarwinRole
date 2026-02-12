import mongoose from 'mongoose'
import { DATABASE } from '#utils/constants.js'

const connectDB = async (): Promise<void> => {
    try {
        const connectionInstance = await mongoose.connect(`${process.env.CLUSTER}/${DATABASE}`)
        console.log(`Connected to Database \nDB Host: ${connectionInstance.connection.host}`);
    } catch (err: unknown) {
        if (err instanceof Error) {
            console.error('MongoDB connection Failed:', err.message);
        } else {
            console.error('MongoDB connection Failed:', err);
        }
        process.exit(1);
    }
}

export default connectDB;