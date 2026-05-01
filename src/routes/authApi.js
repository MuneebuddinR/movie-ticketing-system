const express = require('express');
const { z } = require('zod');
const { signAuthToken } = require('../auth/token');

function wantsHtml(req) {
  return String(req.headers.accept || '').includes('text/html');
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function asyncHandler(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

const emailSchema = z.string().trim().email();
const passwordSchema = z.string().min(8, 'Password must be at least 8 characters long.');

const registerClientSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: z.string().trim().min(1, 'Full name is required.'),
  address: z.string().trim().min(1, 'Address is required.'),
  interests: z.string().trim().optional(),
  rewardProgramEnrolled: z.boolean().optional().default(false)
});

const registerAdminSchema = z.object({
  email: emailSchema,
  password: passwordSchema
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.')
});

function createAuthRouter({ authService, authMiddleware, cookieName, isProduction }) {
  const router = express.Router();

  const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/'
  };

  router.post(
    '/register/client',
    asyncHandler(async (req, res) => {
      const parsed = registerClientSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid registration payload.',
          details: parsed.error.flatten()
        });
      }

      const payload = parsed.data;
      const user = await authService.registerClient({
        email: normalizeEmail(payload.email),
        password: payload.password,
        fullName: payload.fullName,
        address: payload.address,
        interests: payload.interests,
        rewardProgramEnrolled: payload.rewardProgramEnrolled
      });

      const token = signAuthToken(user);
      res.cookie(cookieName, token, cookieOptions);

      if (wantsHtml(req)) {
        return res.redirect('/dashboard/client');
      }

      return res.status(201).json({
        user
      });
    })
  );

  router.post(
    '/register/admin',
    asyncHandler(async (req, res) => {
      const parsed = registerAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid registration payload.',
          details: parsed.error.flatten()
        });
      }

      const payload = parsed.data;
      const user = await authService.registerAdmin({
        email: normalizeEmail(payload.email),
        password: payload.password
      });

      const token = signAuthToken(user);
      res.cookie(cookieName, token, cookieOptions);

      if (wantsHtml(req)) {
        return res.redirect('/dashboard/admin');
      }

      return res.status(201).json({
        user
      });
    })
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid login payload.',
          details: parsed.error.flatten()
        });
      }

      const payload = parsed.data;
      const user = await authService.login({
        email: normalizeEmail(payload.email),
        password: payload.password
      });

      const token = signAuthToken(user);
      res.cookie(cookieName, token, cookieOptions);

      if (wantsHtml(req)) {
        const destination = user.role === 'admin' ? '/dashboard/admin' : '/dashboard/client';
        return res.redirect(destination);
      }

      return res.status(200).json({
        user
      });
    })
  );

  router.post('/logout', (req, res) => {
    res.clearCookie(cookieName, cookieOptions);

    if (wantsHtml(req)) {
      return res.redirect('/login');
    }

    return res.status(200).json({
      message: 'Logged out successfully.'
    });
  });

  router.get(
    '/me',
    authMiddleware.requireAuth,
    asyncHandler(async (req, res) => {
      return res.status(200).json({
        user: authMiddleware.getCurrentUser(req)
      });
    })
  );

  return router;
}

module.exports = {
  createAuthRouter
};
