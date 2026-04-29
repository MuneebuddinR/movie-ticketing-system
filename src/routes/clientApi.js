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

const bookingSchema = z.object({
  screeningId: z.coerce.number().int().positive(),
  paymentMethodId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(25),
  rewardTicketsApplied: z.coerce.number().int().min(0).optional().default(0)
});

function validatePaymentPayload(payload) {
  if (!payload) {
    return 'Missing payment payload.';
  }

  if (!['credit_card', 'debit_card'].includes(payload.paymentType)) {
    return 'paymentType must be credit_card or debit_card.';
  }

  if (!/^\d{12,19}$/.test(String(payload.cardNumber || '').trim())) {
    return 'Card number must be 12-19 digits.';
  }

  const hasBillingAddress = Boolean(String(payload.billingAddress || '').trim());
  if (payload.paymentType === 'credit_card' && !hasBillingAddress) {
    return 'Billing address is required for credit cards.';
  }

  if (payload.paymentType === 'debit_card' && hasBillingAddress) {
    return 'Billing address should be empty for debit cards.';
  }

  return null;
}

function createClientApiRouter({ authMiddleware, clientService }) {
  const router = express.Router();
  router.use(authMiddleware.requireClient);

  router.get(
    '/payments',
    asyncHandler(async (req, res) => {
      const paymentMethods = await clientService.listPaymentMethods(req.user.id);
      return res.status(200).json({ paymentMethods });
    })
  );

  router.post(
    '/payments',
    asyncHandler(async (req, res) => {
      const validationError = validatePaymentPayload(req.body);
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      const payload = req.body;
      const paymentMethod = await clientService.createPaymentMethod(req.user.id, {
        paymentType: payload.paymentType,
        cardNumber: payload.cardNumber.trim(),
        billingAddress: payload.paymentType === 'credit_card' ? payload.billingAddress.trim() : null
      });

      return res.status(201).json({ paymentMethod });
    })
  );

  router.put(
    '/payments/:id',
    asyncHandler(async (req, res) => {
      const paymentMethodId = Number(req.params.id);
      if (!Number.isInteger(paymentMethodId) || paymentMethodId <= 0) {
        return res.status(400).json({ error: 'Invalid payment method id.' });
      }

      const validationError = validatePaymentPayload(req.body);
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      const payload = req.body;
      const paymentMethod = await clientService.updatePaymentMethod(req.user.id, paymentMethodId, {
        paymentType: payload.paymentType,
        cardNumber: payload.cardNumber.trim(),
        billingAddress: payload.paymentType === 'credit_card' ? payload.billingAddress.trim() : null
      });

      if (!paymentMethod) {
        return res.status(404).json({ error: 'Payment method not found.' });
      }

      return res.status(200).json({ paymentMethod });
    })
  );

  router.delete(
    '/payments/:id',
    asyncHandler(async (req, res) => {
      const paymentMethodId = Number(req.params.id);
      if (!Number.isInteger(paymentMethodId) || paymentMethodId <= 0) {
        return res.status(400).json({ error: 'Invalid payment method id.' });
      }

      const deleted = await clientService.deletePaymentMethod(req.user.id, paymentMethodId);
      if (!deleted) {
        return res.status(404).json({ error: 'Payment method not found.' });
      }

      return res.status(200).json({ message: 'Payment method deleted.' });
    })
  );

  router.get(
    '/rewards/status',
    asyncHandler(async (req, res) => {
      const rewardStatus = await clientService.getRewardStatus(req.user.id);
      if (!rewardStatus) {
        return res.status(404).json({ error: 'Client reward status not found.' });
      }
      return res.status(200).json({ rewardStatus });
    })
  );

  router.post(
    '/tickets/book',
    asyncHandler(async (req, res) => {
      const parsed = bookingSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid ticket booking payload.',
          details: parsed.error.flatten()
        });
      }

      const payload = parsed.data;
      if (payload.rewardTicketsApplied > payload.quantity) {
        return res.status(400).json({
          error: 'rewardTicketsApplied cannot exceed quantity.'
        });
      }

      const sale = await clientService.bookTickets(req.user.id, payload);
      return res.status(201).json({ sale });
    })
  );

  return router;
}

module.exports = {
  createClientApiRouter
};
