import express, { type Application } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';

// Functions and constants using your # aliases
// Note: NodeNext requires the .js extension in the path
import logs from '#middleware/logger.middleware.js';
import main from '#route/main.route.js';
import authRoute from '#route/auth.route.js';
import { LIMIT } from '#utils/constants.js';

const app: Application = express();

// 1. Middleware
app.use(logs);

app.use(cors({
    origin: process.env.CORS_ORIGIN,
    credentials: true
}));

app.use(express.json({
    limit: LIMIT
}));

app.use(express.urlencoded({
    extended: true,
    limit: LIMIT
}));

app.use(express.static("public"));

// Cookie parser middleware
app.use(cookieParser());

// 2. Routes
app.use('/', main);
app.use('/api/v1/auth', authRoute);

export default app;
