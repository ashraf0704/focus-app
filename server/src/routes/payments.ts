import { createHmac } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/client.js';
import { env } from '../env.js';
import { asyncHandler, HttpError, sendSuccess } from '../http.js';
import { authReq } from '../middleware/auth.js';

const router = Router();

const plans = [
  {
    id: 'pro',
    name: 'Focus Pro',
    description: 'For students who want unlimited study tools and focus monitoring.',
    monthlyInPaise: 19900,
    yearlyInPaise: 159900,
    features: [
      'KameraShield focus monitoring during timers',
      'Unlimited flashcard decks and vault folders',
      'Advanced weekly insights and heatmap history',
      'Expanded AI doubt solver usage',
    ],
  },
  {
    id: 'mentor',
    name: 'Focus Mentor',
    description: 'For power users who want deeper analytics and future collaboration tools.',
    monthlyInPaise: 39900,
    yearlyInPaise: 299900,
    features: [
      'Everything in Focus Pro',
      'Priority AI study summaries',
      'Exportable study reports',
      'Reserved access for future study rooms',
    ],
  },
] as const;

type PlanId = typeof plans[number]['id'];

const createOrderSchema = z.object({
  planId: z.enum(['pro', 'mentor']),
  billingCycle: z.enum(['monthly', 'yearly']),
  buddyPointsToRedeem: z.number().int().min(0).default(0),
});

const verifyPaymentSchema = z.object({
  orderId: z.string().min(1),
  paymentId: z.string().min(1),
  signature: z.string().min(1),
});

function getPlan(planId: PlanId) {
  const plan = plans.find((item) => item.id === planId);
  if (!plan) {
    throw new HttpError(404, 'Payment plan not found.');
  }
  return plan;
}

function getPlanPriceInPaise(planId: PlanId, billingCycle: 'monthly' | 'yearly') {
  const plan = getPlan(planId);
  return billingCycle === 'monthly' ? plan.monthlyInPaise : plan.yearlyInPaise;
}

function publicPlans() {
  return plans.map((plan) => ({
    ...plan,
    razorpayEnabled: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
  }));
}

async function createRazorpayOrder(amountInPaise: number, receipt: string) {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    return {
      id: `demo_order_${Date.now()}`,
      demo: true,
    };
  }

  const credentials = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountInPaise,
      currency: 'INR',
      receipt,
      payment_capture: 1,
    }),
  });

  const body = await response.json() as { id?: string; error?: { description?: string } };
  if (!response.ok || !body.id) {
    throw new HttpError(response.status, body.error?.description ?? 'Unable to create Razorpay order.');
  }

  return {
    id: body.id,
    demo: false,
  };
}

router.get('/plans', (_req, res) => {
  sendSuccess(res, publicPlans());
});

router.post('/create-order', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const body = createOrderSchema.parse(req.body);
  const originalAmountInPaise = getPlanPriceInPaise(body.planId, body.billingCycle);
  const userResult = await pool.query<{ buddy_points: number }>(
    `SELECT buddy_points
     FROM users
     WHERE id = $1`,
    [user.id],
  );
  const availableBuddyPoints = userResult.rows[0]?.buddy_points ?? 0;
  const requestedDiscountInPaise = body.buddyPointsToRedeem * 100;
  const availableDiscountInPaise = availableBuddyPoints * 100;
  const discountInPaise = Math.min(originalAmountInPaise, requestedDiscountInPaise, availableDiscountInPaise);
  const amountInPaise = originalAmountInPaise - discountInPaise;
  const pointsRedeemed = discountInPaise / 100;
  const receipt = `focus_${user.id.slice(0, 8)}_${Date.now()}`;

  const order = await createRazorpayOrder(amountInPaise, receipt);

  await pool.query(
    `INSERT INTO payments (
       user_id, plan_id, billing_cycle, provider_order_id, amount_in_paise,
       buddy_points_redeemed, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      user.id,
      body.planId,
      body.billingCycle,
      order.id,
      amountInPaise,
      pointsRedeemed,
      order.demo ? 'demo' : 'created',
    ],
  );

  if (order.demo && pointsRedeemed > 0) {
    await pool.query(
      `UPDATE users
       SET buddy_points = GREATEST(0, buddy_points - $2)
       WHERE id = $1`,
      [user.id, pointsRedeemed],
    );
  }

  sendSuccess(res, {
    orderId: order.id,
    amountInPaise,
    currency: 'INR',
    plan: getPlan(body.planId),
    billingCycle: body.billingCycle,
    buddyPointsRedeemed: pointsRedeemed,
    razorpayKeyId: env.RAZORPAY_KEY_ID ?? null,
    demo: order.demo,
  }, 201);
}));

router.post('/verify', asyncHandler(async (req, res) => {
  if (!env.RAZORPAY_KEY_SECRET) {
    throw new HttpError(400, 'Razorpay verification is not configured on this server.');
  }

  const { user } = authReq(req);
  const body = verifyPaymentSchema.parse(req.body);
  const expectedSignature = createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${body.orderId}|${body.paymentId}`)
    .digest('hex');

  if (expectedSignature !== body.signature) {
    await pool.query(
      `UPDATE payments
       SET status = 'failed'
       WHERE user_id = $1 AND provider_order_id = $2`,
      [user.id, body.orderId],
    );
    throw new HttpError(400, 'Invalid Razorpay payment signature.');
  }

  const result = await pool.query(
    `UPDATE payments
     SET status = 'paid', provider_payment_id = $3, paid_at = now()
     WHERE user_id = $1 AND provider_order_id = $2
       AND status = 'created'
     RETURNING id, plan_id, billing_cycle, amount_in_paise, buddy_points_redeemed, status, paid_at`,
    [user.id, body.orderId, body.paymentId],
  );

  if (!result.rows[0]) {
    throw new HttpError(404, 'Payment order not found.');
  }

  const pointsRedeemed = Number(result.rows[0].buddy_points_redeemed ?? 0);
  if (pointsRedeemed > 0) {
    await pool.query(
      `UPDATE users
       SET buddy_points = GREATEST(0, buddy_points - $2)
       WHERE id = $1`,
      [user.id, pointsRedeemed],
    );
  }

  sendSuccess(res, result.rows[0]);
}));

export default router;
