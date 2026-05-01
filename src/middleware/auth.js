const { verifyAuthToken } = require('../auth/token');

function wantsHtml(req) {
  return String(req.headers.accept || '').includes('text/html');
}

function createAuthMiddleware({ authService, cookieName }) {
  async function attachCurrentUser(req, res, next) {
    if (req.user !== undefined) {
      return next();
    }

    const token = req.cookies?.[cookieName];
    if (!token) {
      req.user = null;
      return next();
    }

    try {
      const payload = verifyAuthToken(token);
      const user = await authService.getCurrentUser(Number(payload.sub));

      if (!user) {
        res.clearCookie(cookieName);
        req.user = null;
        return next();
      }

      req.user = user;
      return next();
    } catch (error) {
      res.clearCookie(cookieName);
      req.user = null;
      return next();
    }
  }

  async function requireAuth(req, res, next) {
    await attachCurrentUser(req, res, () => {});

    if (!req.user) {
      if (wantsHtml(req)) {
        return res.redirect('/login');
      }
      return res.status(401).json({
        error: 'Authentication is required.'
      });
    }

    return next();
  }

  function requireRole(role) {
    return async (req, res, next) => {
      await requireAuth(req, res, () => {});

      if (!req.user) {
        return;
      }

      if (req.user.role !== role) {
        if (wantsHtml(req)) {
          const destination = req.user.role === 'admin' ? '/dashboard/admin' : '/dashboard/client';
          return res.redirect(destination);
        }

        return res.status(403).json({
          error: 'You do not have access to this resource.'
        });
      }

      return next();
    };
  }

  function getCurrentUser(req) {
    return req.user || null;
  }

  return {
    attachCurrentUser,
    getCurrentUser,
    requireAuth,
    requireClient: requireRole('client'),
    requireAdmin: requireRole('admin')
  };
}

module.exports = {
  createAuthMiddleware
};
