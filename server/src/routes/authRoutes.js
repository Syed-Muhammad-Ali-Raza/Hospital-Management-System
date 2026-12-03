import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { login, me, updateProfile, getActivity, changePassword, logout } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, profileUpdateSchema, changePasswordSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please try again in 15 minutes.' },
});

router.post('/login', loginLimiter, validate({ body: loginSchema }), asyncHandler(login));
router.get('/me', authenticate, asyncHandler(me));
router.put('/profile', authenticate, validate({ body: profileUpdateSchema }), asyncHandler(updateProfile));
router.get('/activity', authenticate, asyncHandler(getActivity));
router.post('/change-password', authenticate, validate({ body: changePasswordSchema }), asyncHandler(changePassword));
router.post('/logout', authenticate, asyncHandler(logout));

export default router;
