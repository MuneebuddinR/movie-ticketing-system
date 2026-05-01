const express = require('express');
const { z } = require('zod');

function asyncHandler(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

function parsePositiveId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

const movieSchema = z.object({
  title: z.string().trim().min(1).max(255),
  majorStudio: z.coerce.boolean(),
  releaseDate: z.string().date(),
  lengthMinutes: z.coerce.number().int().positive(),
  originalLanguage: z.string().trim().min(1).max(64)
});

const theaterSchema = z.object({
  maxOccupancy: z.coerce.number().int().positive(),
  is3d: z.coerce.boolean(),
  hasFancySound: z.coerce.boolean()
});

const localTimestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const timestampSchema = z.string().trim().refine(
  (value) =>
    localTimestampPattern.test(value) ||
    z.string().datetime({ offset: true }).safeParse(value).success,
  {
    message: 'Invalid timestamp.'
  }
);

const screeningSchema = z
  .object({
    movieId: z.coerce.number().int().positive(),
    theaterId: z.coerce.number().int().positive(),
    startTime: timestampSchema,
    endTime: timestampSchema
  })
  .refine((value) => new Date(value.endTime) > new Date(value.startTime), {
    message: 'endTime must be after startTime.',
    path: ['endTime']
  });

function parsePayload(schema, payload) {
  const parsed = schema.safeParse(payload);
  if (parsed.success) {
    return { data: parsed.data, error: null };
  }

  return {
    data: null,
    error: parsed.error.issues[0]?.message || 'Invalid payload.'
  };
}

function createAdminApiRouter({ authMiddleware, adminService, recommendationService }) {
  const router = express.Router();
  router.use(authMiddleware.requireAdmin);

  router.get(
    '/movies',
    asyncHandler(async (_req, res) => {
      const movies = await adminService.listMovies();
      return res.status(200).json({ movies });
    })
  );

  router.post(
    '/movies',
    asyncHandler(async (req, res) => {
      const { data, error } = parsePayload(movieSchema, req.body);
      if (error) {
        return res.status(400).json({ error });
      }

      const movie = await adminService.createMovie(data);
      return res.status(201).json({ movie });
    })
  );

  router.put(
    '/movies/:id',
    asyncHandler(async (req, res) => {
      const movieId = parsePositiveId(req.params.id);
      if (!movieId) {
        return res.status(400).json({ error: 'Invalid movie id.' });
      }

      const { data, error } = parsePayload(movieSchema, req.body);
      if (error) {
        return res.status(400).json({ error });
      }

      const movie = await adminService.updateMovie(movieId, data);
      if (!movie) {
        return res.status(404).json({ error: 'Movie not found.' });
      }
      return res.status(200).json({ movie });
    })
  );

  router.delete(
    '/movies/:id',
    asyncHandler(async (req, res) => {
      const movieId = parsePositiveId(req.params.id);
      if (!movieId) {
        return res.status(400).json({ error: 'Invalid movie id.' });
      }

      const deleted = await adminService.deleteMovie(movieId);
      if (!deleted) {
        return res.status(404).json({ error: 'Movie not found.' });
      }

      return res.status(200).json({ message: 'Movie deleted.' });
    })
  );

  router.get(
    '/theaters',
    asyncHandler(async (_req, res) => {
      const theaters = await adminService.listTheaters();
      return res.status(200).json({ theaters });
    })
  );

  router.post(
    '/theaters',
    asyncHandler(async (req, res) => {
      const { data, error } = parsePayload(theaterSchema, req.body);
      if (error) {
        return res.status(400).json({ error });
      }

      const theater = await adminService.createTheater(data);
      return res.status(201).json({ theater });
    })
  );

  router.put(
    '/theaters/:id',
    asyncHandler(async (req, res) => {
      const theaterId = parsePositiveId(req.params.id);
      if (!theaterId) {
        return res.status(400).json({ error: 'Invalid theater id.' });
      }

      const { data, error } = parsePayload(theaterSchema, req.body);
      if (error) {
        return res.status(400).json({ error });
      }

      const theater = await adminService.updateTheater(theaterId, data);
      if (!theater) {
        return res.status(404).json({ error: 'Theater not found.' });
      }
      return res.status(200).json({ theater });
    })
  );

  router.delete(
    '/theaters/:id',
    asyncHandler(async (req, res) => {
      const theaterId = parsePositiveId(req.params.id);
      if (!theaterId) {
        return res.status(400).json({ error: 'Invalid theater id.' });
      }

      const deleted = await adminService.deleteTheater(theaterId);
      if (!deleted) {
        return res.status(404).json({ error: 'Theater not found.' });
      }

      return res.status(200).json({ message: 'Theater deleted.' });
    })
  );

  router.get(
    '/screenings',
    asyncHandler(async (_req, res) => {
      const screenings = await adminService.listScreenings();
      return res.status(200).json({ screenings });
    })
  );

  router.get(
    '/analytics/movies',
    asyncHandler(async (_req, res) => {
      const movieAnalytics = await adminService.getMovieAnalytics();
      return res.status(200).json({ movieAnalytics });
    })
  );

  router.post(
    '/recommendations/rebuild-embeddings',
    asyncHandler(async (_req, res) => {
      const result = await recommendationService.rebuildMovieEmbeddings();
      return res.status(200).json({ result });
    })
  );

  router.post(
    '/screenings',
    asyncHandler(async (req, res) => {
      const { data, error } = parsePayload(screeningSchema, req.body);
      if (error) {
        return res.status(400).json({ error });
      }

      const screening = await adminService.createScreening(data);
      return res.status(201).json({ screening });
    })
  );

  router.put(
    '/screenings/:id',
    asyncHandler(async (req, res) => {
      const screeningId = parsePositiveId(req.params.id);
      if (!screeningId) {
        return res.status(400).json({ error: 'Invalid screening id.' });
      }

      const { data, error } = parsePayload(screeningSchema, req.body);
      if (error) {
        return res.status(400).json({ error });
      }

      const screening = await adminService.updateScreening(screeningId, data);
      if (!screening) {
        return res.status(404).json({ error: 'Screening not found.' });
      }
      return res.status(200).json({ screening });
    })
  );

  router.delete(
    '/screenings/:id',
    asyncHandler(async (req, res) => {
      const screeningId = parsePositiveId(req.params.id);
      if (!screeningId) {
        return res.status(400).json({ error: 'Invalid screening id.' });
      }

      const deleted = await adminService.deleteScreening(screeningId);
      if (!deleted) {
        return res.status(404).json({ error: 'Screening not found.' });
      }

      return res.status(200).json({ message: 'Screening deleted.' });
    })
  );

  return router;
}

module.exports = {
  createAdminApiRouter
};
