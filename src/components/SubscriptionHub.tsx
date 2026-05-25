import React, { useEffect, useMemo, useState } from 'react';
import { Award, Check, Coins, CreditCard, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import type { PaymentPlan } from '../hooks/useApi';

interface SubscriptionHubProps {
  buddyPoints?: number;
  onRedeemBuddyPoints?: (amount: number) => void;
}

type BillingCycle = 'monthly' | 'yearly';
type RazorpayResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const fallbackPlans: PaymentPlan[] = [
  {
    id: 'pro',
    name: 'Focus Pro',
    description: 'For students who want stronger focus tools and study tracking.',
    monthlyInPaise: 19900,
    yearlyInPaise: 159900,
    razorpayEnabled: false,
    features: [
      'KameraShield monitoring during focus timers',
      'Unlimited flashcards and college vault folders',
      'Weekly focus insights and heatmap history',
      'Expanded AI doubt solver workflow',
    ],
  },
  {
    id: 'mentor',
    name: 'Focus Mentor',
    description: 'For power users who want deeper analytics and future collaboration tools.',
    monthlyInPaise: 39900,
    yearlyInPaise: 299900,
    razorpayEnabled: false,
    features: [
      'Everything in Focus Pro',
      'Priority AI study summaries',
      'Exportable study reports',
      'Reserved access for future study rooms',
    ],
  },
];

function formatRupees(amountInPaise: number) {
  return `Rs ${Math.round(amountInPaise / 100).toLocaleString('en-IN')}`;
}

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function SubscriptionHub({
  buddyPoints = 250,
  onRedeemBuddyPoints,
}: SubscriptionHubProps) {
  const api = useApi();
  const [plans, setPlans] = useState<PaymentPlan[]>(fallbackPlans);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [applyPoints, setApplyPoints] = useState(true);
  const [processingPlanId, setProcessingPlanId] = useState<string | null>(null);
  const [activePlanName, setActivePlanName] = useState<string | null>(null);
  const [lastPaymentInfo, setLastPaymentInfo] = useState<{
    planName: string;
    pointsDeducted: number;
    amountPaidInPaise: number;
    mode: 'demo' | 'live';
  } | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.listPaymentPlans().then((serverPlans) => {
      if (!cancelled) {
        setPlans(serverPlans);
      }
    }).catch(() => {
      if (!cancelled) {
        setPaymentMessage('Payment API is unavailable or you are using demo sign-in. Checkout will run in local demo mode.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [api]);

  const razorpayEnabled = useMemo(() => plans.some((plan) => plan.razorpayEnabled), [plans]);

  const activatePlan = (
    planName: string,
    pointsDeducted: number,
    amountPaidInPaise: number,
    mode: 'demo' | 'live',
  ) => {
    if (pointsDeducted > 0) {
      onRedeemBuddyPoints?.(pointsDeducted);
    }

    setActivePlanName(planName);
    setLastPaymentInfo({
      planName,
      pointsDeducted,
      amountPaidInPaise,
      mode,
    });
  };

  const handleCheckout = async (plan: PaymentPlan) => {
    setProcessingPlanId(plan.id);
    setPaymentMessage(null);

    const priceInPaise = billingCycle === 'monthly' ? plan.monthlyInPaise : plan.yearlyInPaise;
    const pointsToRedeem = applyPoints ? Math.min(Math.round(priceInPaise / 100), buddyPoints) : 0;

    try {
      const order = await api.createPaymentOrder({
        planId: plan.id,
        billingCycle,
        buddyPointsToRedeem: pointsToRedeem,
      });

      if (order.demo || !order.razorpayKeyId) {
        activatePlan(plan.name, order.buddyPointsRedeemed, order.amountInPaise, 'demo');
        setPaymentMessage('Demo checkout completed. Add Razorpay keys on the server to collect live UPI/card payments.');
        return;
      }

      const loaded = await loadRazorpayCheckout();
      if (!loaded || !window.Razorpay) {
        throw new Error('Razorpay checkout could not be loaded.');
      }

      const checkout = new window.Razorpay({
        key: order.razorpayKeyId,
        amount: order.amountInPaise,
        currency: order.currency,
        name: 'Focus Buddy',
        description: `${order.plan.name} - ${billingCycle}`,
        order_id: order.orderId,
        handler: async (response: RazorpayResponse) => {
          await api.verifyPayment({
            orderId: response.razorpay_order_id,
            paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
          });
          activatePlan(plan.name, order.buddyPointsRedeemed, order.amountInPaise, 'live');
          setPaymentMessage('Payment verified successfully. Your plan is active.');
        },
        modal: {
          ondismiss: () => {
            setPaymentMessage('Checkout was closed before payment was completed.');
          },
        },
        theme: {
          color: '#5A5A40',
        },
      });

      checkout.open();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Payment failed.';
      setPaymentMessage(`${message} You can still preview the upgrade flow in demo mode.`);
      activatePlan(plan.name, pointsToRedeem, Math.max(0, priceInPaise - pointsToRedeem * 100), 'demo');
    } finally {
      setProcessingPlanId(null);
    }
  };

  return (
    <div className="p-6 bg-white border border-brand-outline rounded-3xl shadow-sm space-y-6" id="indian-subscription-hub">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-brand-outline pb-5">
        <div>
          <div className="flex items-center gap-1.5 text-brand-vibrant font-extrabold text-xs tracking-wider uppercase mb-1">
            <Zap size={14} className="fill-current" />
            Premium Focus Buddy Access
          </div>
          <h3 className="font-sans font-black text-lg text-brand-dark">Upgrade Plans</h3>
          <p className="text-xs text-brand-muted mt-0.5">
            {razorpayEnabled
              ? 'Razorpay checkout is configured for UPI, cards, and net banking.'
              : 'Live payments are not configured yet. This environment uses demo checkout.'}
          </p>
        </div>

        <div className="flex items-center p-1 bg-brand-bg border border-brand-outline rounded-xl self-start">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-150 ${
              billingCycle === 'monthly'
                ? 'bg-brand-primary text-white font-black shadow-xs'
                : 'text-brand-muted hover:text-brand-dark'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('yearly')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-150 ${
              billingCycle === 'yearly'
                ? 'bg-brand-primary text-white font-black shadow-xs'
                : 'text-brand-muted hover:text-brand-dark'
            }`}
          >
            Yearly
          </button>
        </div>
      </div>

      <div className="p-4 bg-brand-vibrant/5 border border-brand-vibrant/20 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 select-none">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-vibrant/20 flex items-center justify-center text-brand-vibrant">
            <Coins size={20} />
          </div>
          <div>
            <span className="text-xs font-extrabold text-[#7C5A38] block">Buddy Points: {buddyPoints} Pts</span>
            <span className="text-[11px] text-brand-muted block">Redeem points for discounts. 1 point = Rs 1.</span>
          </div>
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer bg-white px-4 py-2 border border-brand-outline rounded-xl shadow-xs hover:border-brand-primary/40 transition">
          <input
            type="checkbox"
            checked={applyPoints}
            onChange={(event) => setApplyPoints(event.target.checked)}
            className="w-4 h-4 rounded text-brand-primary focus:ring-brand-primary border-brand-outline accent-brand-vibrant cursor-pointer"
          />
          <span className="text-xs font-bold text-brand-dark">Apply point discount</span>
        </label>
      </div>

      {paymentMessage && (
        <div className="p-3 bg-[#FEFAE0] border border-[#D4A373]/30 text-brand-primary rounded-xl text-[11px] leading-relaxed">
          {paymentMessage}
        </div>
      )}

      {activePlanName && lastPaymentInfo ? (
        <div className="p-8 bg-[#CCD5AE]/20 border border-brand-primary/20 rounded-2xl text-center space-y-4">
          <div className="w-16 h-16 bg-[#CCD5AE]/40 rounded-full flex items-center justify-center text-brand-primary mx-auto">
            <Award size={32} />
          </div>
          <h4 className="font-sans font-black text-brand-dark text-lg uppercase">{activePlanName} Active</h4>
          <p className="text-xs text-brand-muted max-w-md mx-auto">
            {lastPaymentInfo.mode === 'live'
              ? 'Your payment was verified by Razorpay.'
              : 'This is a local demo activation. Configure Razorpay keys for live payments.'}
          </p>
          <div className="p-3 bg-white/80 border border-brand-outline max-w-sm mx-auto rounded-xl text-left text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-brand-muted font-bold">Points Redeemed:</span>
              <span className="font-extrabold text-brand-vibrant">-{lastPaymentInfo.pointsDeducted} Pts</span>
            </div>
            <div className="flex justify-between border-t border-brand-outline/65 pt-1 mt-1 font-bold">
              <span className="text-brand-dark">Amount:</span>
              <span className="text-brand-primary">{formatRupees(lastPaymentInfo.amountPaidInPaise)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePlanName(null)}
            className="px-5 py-2.5 bg-brand-primary text-white text-xs font-bold rounded-xl hover:opacity-95 transition cursor-pointer"
          >
            Manage Plans
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {plans.map((plan) => {
            const priceInPaise = billingCycle === 'monthly' ? plan.monthlyInPaise : plan.yearlyInPaise;
            const discountInRupees = applyPoints ? Math.min(Math.round(priceInPaise / 100), buddyPoints) : 0;
            const discountedPriceInPaise = Math.max(0, priceInPaise - discountInRupees * 100);
            const isProcessing = processingPlanId === plan.id;

            return (
              <div
                key={plan.id}
                className={`p-5 rounded-3xl border flex flex-col justify-between space-y-5 transition-all duration-300 relative ${
                  plan.id === 'pro'
                    ? 'border-brand-vibrant bg-[#FEFAE0]/10 ring-2 ring-brand-vibrant'
                    : 'border-brand-outline bg-white'
                }`}
              >
                {plan.id === 'pro' && (
                  <span className="absolute -top-3 left-1/2 transform -translate-x-1/2 bg-brand-vibrant text-white text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full shadow-sm">
                    Best Fit
                  </span>
                )}

                <div className="space-y-4">
                  <div>
                    <h4 className="font-sans font-black text-brand-dark text-sm tracking-tight">{plan.name}</h4>
                    <p className="text-[10px] text-brand-muted font-sans mt-1 leading-relaxed">{plan.description}</p>
                  </div>

                  <div className="space-y-1">
                    {discountInRupees > 0 ? (
                      <div className="space-y-0.5">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-brand-muted text-xs line-through">{formatRupees(priceInPaise)}</span>
                          <span className="text-3xl font-black text-brand-vibrant">{formatRupees(discountedPriceInPaise)}</span>
                          <span className="text-xs text-brand-muted">/{billingCycle === 'monthly' ? 'mo' : 'yr'}</span>
                        </div>
                        <span className="text-[10px] font-bold text-[#7C5A38] block">
                          Saved Rs {discountInRupees} using {discountInRupees} points
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-black text-brand-dark">{formatRupees(priceInPaise)}</span>
                        <span className="text-xs text-brand-muted">/{billingCycle === 'monthly' ? 'mo' : 'yr'}</span>
                      </div>
                    )}
                  </div>

                  <ul className="space-y-2 border-t border-brand-outline pt-4">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex gap-2 text-xs text-brand-dark leading-relaxed">
                        <Check size={13} className="text-brand-primary shrink-0 mt-0.5" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => void handleCheckout(plan)}
                  className={`w-full py-3 rounded-xl font-sans font-bold text-xs shadow-xs transition-all duration-200 pointer-events-auto active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2 ${
                    plan.id === 'pro'
                      ? 'bg-brand-vibrant text-white hover:opacity-95'
                      : 'bg-brand-primary text-white hover:opacity-95'
                  } disabled:opacity-60 disabled:cursor-wait`}
                >
                  {isProcessing ? (
                    <>
                      <Sparkles size={13} className="animate-spin" />
                      Preparing Checkout
                    </>
                  ) : (
                    <>
                      <CreditCard size={13} />
                      {razorpayEnabled ? 'Pay with Razorpay' : 'Run Demo Checkout'}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="p-4 bg-brand-bg/50 border border-brand-outline rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck size={18} className="text-brand-primary" />
          <span className="font-bold text-brand-dark">Payment path: Razorpay Orders API + verified signature</span>
        </div>
        <p className="text-[11px] text-brand-muted leading-tight text-center sm:text-right max-w-sm">
          Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the API server before collecting real payments.
        </p>
      </div>
    </div>
  );
}
