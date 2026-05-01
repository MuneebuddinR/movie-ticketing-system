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

const screeningSearchSchema = z.object({
  title: z.string().trim().max(120).optional().default(''),
  metadata: z.string().trim().max(120).optional().default(''),
  dateFrom: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  timeFrom: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
  timeTo: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
  includePast: z.coerce.boolean().optional().default(false)
});

const anonymousBookingSchema = z
  .object({
    screeningId: z.coerce.number().int().positive(),
    quantity: z.coerce.number().int().min(1).max(25)
  })
  .strict();

function createPublicApiRouter({ clientService }) {
  const router = express.Router();

  router.get(
    '/screenings/search',
    asyncHandler(async (req, res) => {
      const parsed = screeningSearchSchema.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid screening search query.',
          details: parsed.error.flatten()
        });
      }

      const screenings = await clientService.searchScreenings(parsed.data);
      return res.status(200).json({ screenings });
    })
  );

  router.post(
    '/tickets/book',
    asyncHandler(async (req, res) => {
      const parsed = anonymousBookingSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid anonymous booking payload.',
          details: parsed.error.flatten()
        });
      }

      const sale = await clientService.bookAnonymousTickets(parsed.data);
      return res.status(201).json({ sale });
    })
  );

  return router;
}

module.exports = {
  createPublicApiRouter
};
