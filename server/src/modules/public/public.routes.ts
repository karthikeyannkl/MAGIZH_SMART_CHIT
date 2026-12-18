import { randomBytes } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { publicContactInquirySchema } from '@magizh/shared';
import type { ChitStore } from '../../store/chitStore.js';
import { getPublishedPlanFromStore, listPublishedPlansFromStore } from './publicPlanCatalog.js';

export function createPublicRouter(store: ChitStore): Router {
  const router = Router();

  /**
   * GET /chit/api/v1/public/plans
   * Publicly accessible without login. Returns ONLY PUBLISHED plans from live store; zero member data.
   */
  router.get('/plans', (req: Request, res: Response) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const plans = listPublishedPlansFromStore(store.data.plans, { category, search });

    res.status(200).json({
      plans,
      count: plans.length,
    });
  });

  /**
   * GET /chit/api/v1/public/plans/:slug
   * Publicly accessible without login. Returns full 12-item plan details + active version monthly schedule.
   */
  router.get('/plans/:slug', (req: Request, res: Response) => {
    const rawSlug = req.params.slug;
    const slug = Array.isArray(rawSlug) ? rawSlug[0] : rawSlug;
    const plan = getPublishedPlanFromStore(store.data.plans, slug ?? '');

    if (!plan) {
      res.status(404).json({
        error: 'PLAN_NOT_FOUND',
        message: 'The requested chit plan was not found or is not currently published.',
      });
      return;
    }

    res.status(200).json({ plan });
  });

  /**
   * POST /chit/api/v1/public/contact
   */
  router.post('/contact', (req: Request, res: Response) => {
    const parsed = publicContactInquirySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please correct the highlighted inquiry fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const referenceId = `INQ-${randomBytes(4).toString('hex').toUpperCase()}`;
    res.status(201).json({
      status: 'received',
      referenceId,
      receivedAt: new Date().toISOString(),
      message:
        'Thank you for contacting MAGIZH SMART CHIT. Our support team will respond during office hours.',
    });
  });

  return router;
}
