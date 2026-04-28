const express = require('express');

function createPagesRouter({ authMiddleware }) {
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

  router.get('/movies/search', authMiddleware.requireClient, (req, res) => {
    return res.render('placeholder', {
      title: 'Movie Search (Person 2 Area)',
      heading: 'Movie Search Placeholder',
      message:
        'Person 2 will implement movie search, seat availability, and ticket-booking logic here.'
    });
  });

  router.get('/payments/methods', authMiddleware.requireClient, (req, res) => {
    return res.render('placeholder', {
      title: 'Payments (Person 3 Area)',
      heading: 'Payment Methods Placeholder',
      message:
        'Person 3 will implement payment-method management and rewards logic in this section.'
    });
  });

  router.get('/admin/screenings', authMiddleware.requireAdmin, (req, res) => {
    return res.render('placeholder', {
      title: 'Scheduling (Person 4 Area)',
      heading: 'Admin Scheduling Placeholder',
      message:
        'Person 4 will implement screening scheduling, monitoring, and analytics on this page.'
    });
  });

  return router;
}

module.exports = {
  createPagesRouter
};
