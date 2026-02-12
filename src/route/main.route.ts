import { Router, type Request, type Response } from 'express';

const router: Router = Router();

// Define the home page route
router.get('/', (req: Request, res: Response) => {
    res.status(200).json({
        'message': "Server is running"
    });
});

// Define the about route
router.get('/about', (req: Request, res: Response) => {
    res.send('About page');
});

router.get('/contact', (req: Request, res: Response) => {
    res.send('Contact page');
});

router.get('/gallery', (req: Request, res: Response) => {
    res.send('Gallery page');
});

router.get('/login', (req: Request, res: Response) => {
    res.send('Login page');
});

export default router;
