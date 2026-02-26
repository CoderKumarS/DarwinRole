import express, { type Application } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';

// Functions and constants using your # aliases
// Note: NodeNext requires the .js extension in the path
import logs from '#middleware/logger.middleware.js';
import main from '#route/main.route.js';
import authRoute from '#route/auth.route.js';
import projectRoute from '#route/project.route.js';
import teamRoute from '#route/team.route.js';
import roleRoute from '#route/role.route.js';
import invitationRoute from '#route/invitation.route.js';
import notificationRoute from '#route/notification.route.js';
import usageRoute from '#route/usage.route.js';
import employeeRoute from '#route/employee.route.js';

import { LIMIT } from '#utils/constants.js';
import { errorHandler } from '#middleware/error.middleware.js';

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
app.use('/api/v1/projects', projectRoute);
app.use('/api/v1/teams', teamRoute);
app.use('/api/v1/roles', roleRoute);
app.use('/api/v1/invitations', invitationRoute);
app.use('/api/v1/notifications', notificationRoute);
app.use('/api/v1/usage', usageRoute);
app.use('/api/v1/employees', employeeRoute);


// Error handling middleware
app.use(errorHandler);

export default app;
