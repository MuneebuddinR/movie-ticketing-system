const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { env } = require('./config/env');
const { PostgresUserRepository } = require('./db/userRepository');
const { AuthService } = require('./services/authService');
const { createAuthMiddleware } = require('./middleware/auth');
const { createAuthRouter } = require('./routes/authApi');
const { createPagesRouter } = require('./routes/pages');
const { createClientApiRouter } = require('./routes/clientApi');
const { createPublicApiRouter } = require('./routes/publicApi');
const { ClientService } = require('./services/clientService');
const { createAdminApiRouter } = require('./routes/adminApi');
const { AdminService } = require('./services/adminService');
const { RecommendationService } = require('./services/recommendationService');

function wantsHtml(req) {
  return String(req.headers.accept || '').includes('text/html');
}

function getDatabaseSetupMessage(error) {
  if (error?.code === 'ECONNREFUSED') {
    return 'Database connection failed. Make sure PostgreSQL is running and your .env database host and port are correct.';
  }

  if (error?.code === '28P01') {
    return 'Database login failed. Set DB_USER and DB_PASSWORD in .env to match your local PostgreSQL account.';
  }

  if (error?.code === '3D000') {
    return 'Database does not exist. Create the movie_ticketing database, then apply movie_ticketing_schema.sql.';
  }

  if (error?.code === '42P01') {
    return 'Database tables are missing. Apply movie_ticketing_schema.sql before using login or registration.';
  }

  return null;
}

function getSafeDatabaseRuleError(error) {
  if (error?.code !== 'P0001') {
    return null;
  }

  const message = String(error.message || '').toLowerCase();

  if (message.includes('exceed capacity')) {
    return {
      statusCode: 409,
      error: 'Not enough seats remain for that screening.'
    };
  }

  if (message.includes('payment_method_id')) {
    return {
      statusCode: 400,
      error: 'Selected payment method cannot be used for this purchase.'
    };
  }

  if (message.includes('reward_tickets_applied')) {
    return {
      statusCode: 400,
      error: 'Reward tickets require an enrolled client with available rewards.'
    };
  }

  if (message.includes('opening hours') || message.includes('outside opening hours')) {
    return {
      statusCode: 400,
      error: 'Screening time must be within configured cinema opening hours.'
    };
  }

  if (message.includes('award must reference')) {
    return {
      statusCode: 400,
      error: 'Award must reference an existing movie role.'
    };
  }

  return {
    statusCode: 400,
    error: 'Request violates a database rule.'
  };
}

function createApp(options = {}) {
  const userRepository = options.userRepository || new PostgresUserRepository();
  const authService = options.authService || new AuthService(userRepository);
  const clientService = options.clientService || new ClientService();
  const adminService = options.adminService || new AdminService();
  const recommendationService = options.recommendationService || new RecommendationService();

  const authMiddleware = createAuthMiddleware({
    authService,
    cookieName: env.auth.cookieName
  });

  const app = express();

  app.set('view engine', 'ejs');
  app.set('views', path.resolve(__dirname, '..', 'views'));

  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  app.use(cookieParser());
  app.use(express.static(path.resolve(__dirname, '..', 'public')));

  app.use(authMiddleware.attachCurrentUser);

  app.use((req, res, next) => {
    res.locals.currentUser = req.user || null;
    next();
  });

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use(
    '/auth',
    createAuthRouter({
      authService,
      authMiddleware,
      cookieName: env.auth.cookieName,
      isProduction: env.nodeEnv === 'production'
    })
  );

  app.use(
    '/public',
    createPublicApiRouter({
      clientService
    })
  );

  app.use(
    '/client',
    createClientApiRouter({
      authMiddleware,
      clientService,
      recommendationService
    })
  );

  app.use(
    '/admin',
    createAdminApiRouter({
      authMiddleware,
      adminService,
      recommendationService
    })
  );

  app.use(createPagesRouter({ authMiddleware, clientService }));

  app.use((req, res) => {
    if (wantsHtml(req)) {
      return res.status(404).render('error', {
        title: 'Not Found',
        heading: 'Page Not Found',
        message: 'The requested page does not exist.'
      });
    }

    return res.status(404).json({
      error: 'Not found.'
    });
  });

  app.use((error, req, res, _next) => {
    const statusCode = Number(error.statusCode || error.status || 500);
    const safeMessage = statusCode >= 500 ? 'Internal server error.' : error.message;
    const databaseSetupMessage = getDatabaseSetupMessage(error);

    if (databaseSetupMessage) {
      if (wantsHtml(req)) {
        return res.status(503).render('error', {
          title: 'Database Setup Needed',
          heading: 'Database Setup Needed',
          message: databaseSetupMessage
        });
      }

      return res.status(503).json({
        error: databaseSetupMessage
      });
    }

    const safeDatabaseRuleError = getSafeDatabaseRuleError(error);
    if (safeDatabaseRuleError) {
      return res.status(safeDatabaseRuleError.statusCode).json({
        error: safeDatabaseRuleError.error
      });
    }

    if (error?.code === '23514' || error?.code === '22P02' || error?.code === '22007' || error?.code === '23502') {
      return res.status(400).json({
        error: 'Validation failed for the submitted data.'
      });
    }

    if (error?.code === '23505') {
      return res.status(409).json({
        error: 'Duplicate record already exists.'
      });
    }

    if (error?.code === '23503') {
      return res.status(409).json({
        error: 'Cannot delete or update this record because other data depends on it.'
      });
    }

    if (error?.code === '23P01') {
      return res.status(409).json({
        error:
          'Warning: this screening overlaps with another screening at the same theater. Please choose a different time.'
      });
    }

    if (statusCode >= 500) {
      console.error(error);
    }

    if (wantsHtml(req)) {
      return res.status(statusCode).render('error', {
        title: 'Error',
        heading: 'Request Failed',
        message: safeMessage
      });
    }

    return res.status(statusCode).json({
      error: safeMessage
    });
  });

  return app;
}

module.exports = {
  createApp
};
