import app from '#app'
import DBConnection from "#config/db.js"
import { PORT} from '#utils/constants.js'
import dotenv from 'dotenv'

dotenv.config({
    path:"./.env"
});

const port = PORT || 3000;

DBConnection()
    .then(() => {
        const server = app.listen(port, () => {
            console.log(`[${new Date().toLocaleString()}] Server running on port ${port}`);
        });
        server.on("error", (error : Error)=>{
            console.error("Error: ", error)
        })
    })
    .catch((err : Error) => {
        console.error('Failed to connect to database:', err);
        process.exit(1);
    });

// Optional: Handle unexpected errors
process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Rejection:', reason);
    process.exit(1);
});
process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
    process.exit(1);
});