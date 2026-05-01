const express = require('express');

function wantsJson(req) {
  return String(req.headers.accept || '').includes('application/json');
}

function createPagesRouter({ authMiddleware, clientService }) {
  const router = express.Router();

  router.get('/', (req, res) => {
    if (!req.user) {
      return res.redirect('/login');
    }

    const destination = req.user.role === 'admin' ? '/dashboard/admin' : '/dashboard/client';
    return res.redirect(destination);
  });

  router.get('/login', (req, res) => {
    if (req.user) {
      const destination = req.user.role === 'admin' ? '/dashboard/admin' : '/dashboard/client';
      return res.redirect(destination);
    }

    return res.render('login', {
      title: 'Login'
    });
  });

  router.get('/register', (req, res) => {
    if (req.user) {
      const destination = req.user.role === 'admin' ? '/dashboard/admin' : '/dashboard/client';
      return res.redirect(destination);
    }

    return res.render('register', {
      title: 'Register'
    });
  });

  router.get('/dashboard/client', authMiddleware.requireClient, (req, res) => {
    return res.render('dashboard-client', {
      title: 'Client Dashboard'
    });
  });

  router.get('/dashboard/admin', authMiddleware.requireAdmin, (req, res) => {
    return res.render('dashboard-admin', {
      title: 'Admin Dashboard'
    });
  });

  router.get('/admin/catalog', authMiddleware.requireAdmin, (req, res) => {
    return res.render('admin-catalog', {
      title: 'Admin Catalog Management'
    });
  });

  router.get('/movies/search', authMiddleware.requireClient, async (req, res, next) => {
    if (wantsJson(req)) {
      try {
        const screenings = await clientService.searchScreenings({
          title: req.query.title ? String(req.query.title).trim() : '',
          metadata: req.query.metadata ? String(req.query.metadata).trim() : '',
          dateFrom: req.query.dateFrom || undefined,
          dateTo: req.query.dateTo || undefined,
          timeFrom: req.query.timeFrom || undefined,
          timeTo: req.query.timeTo || undefined,
          includePast: req.query.includePast === 'true'
        });
        return res.status(200).json({ screenings });
      } catch (error) {
        return next(error);
      }
    }

    return res.render('movies-search', {
      title: 'Movie Search and Booking'
    });
  });

  router.get('/payments/methods', authMiddleware.requireClient, (req, res) => {
    return res.render('payments-methods', {
      title: 'Payment Methods and Rewards'
    });
  });

  router.get('/recommendations', authMiddleware.requireClient, (req, res) => {
    return res.render('recommendations', {
      title: 'Movie Recommendations'
    });
  });

  return router;
}

module.exports = {
  createPagesRouter
};
