const express = require('express');

<<<<<<< HEAD
function createPagesRouter({ authMiddleware }) {
=======
function wantsJson(req) {
  return String(req.headers.accept || '').includes('application/json');
}

function createPagesRouter({ authMiddleware, clientService }) {
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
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

<<<<<<< HEAD
  router.get('/admin/catalog', authMiddleware.requireAdmin, (req, res) => {
    return res.render('admin-catalog', {
      title: 'Admin Catalog Management'
    });
  });

  router.get('/movies/search', authMiddleware.requireClient, (req, res) => {
    return res.render('placeholder', {
      title: 'Movie Search (Person 2 Area)',
      heading: 'Movie Search Placeholder',
      message:
        'Person 2 will implement movie search, seat availability, and ticket-booking logic here.'
=======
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
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
    });
  });

  router.get('/payments/methods', authMiddleware.requireClient, (req, res) => {
    return res.render('payments-methods', {
      title: 'Payment Methods and Rewards'
    });
  });

  return router;
}

module.exports = {
  createPagesRouter
};
