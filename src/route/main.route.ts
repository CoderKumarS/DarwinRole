import { Router, type Request, type Response } from 'express';

const router: Router = Router();

// Define the home page route
router.get('/', (req: Request, res: Response) => {
    res.status(200).json({
        'message': "Server is running"
    });
});

export default router;
