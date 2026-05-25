import { useCallback, useMemo } from 'react';

const API_URL = import.meta.env.VITE_API_URL ?? '/api';

let accessToken: string | null = null;

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  dailyGoalMinutes: number;
  streak: number;
  buddyPoints: number;
  createdAt: string;
}

export interface AuthResult {
  accessToken: string;
  user: AuthUser;
}

export interface SessionDto {
  id: string;
  userId: string;
  subjectId: string | null;
  durationMinutes: number;
  mode: 'pomodoro' | 'custom';
  completed: boolean;
  startedAt: string;
  endedAt: string | null;
}

export interface FocusEventInput {
  sessionId?: string | null;
  eventType: 'eyes_closed' | 'rapid_blink' | 'sleep_detected';
  durationMs: number;
  earValue?: number | null;
}

export interface PaymentPlan {
  id: 'pro' | 'mentor';
  name: string;
  description: string;
  monthlyInPaise: number;
  yearlyInPaise: number;
  features: string[];
  razorpayEnabled: boolean;
}

export interface PaymentOrder {
  orderId: string;
  amountInPaise: number;
  currency: 'INR';
  plan: PaymentPlan;
  billingCycle: 'monthly' | 'yearly';
  buddyPointsRedeemed: number;
  razorpayKeyId: string | null;
  demo: boolean;
}

export function setApiAccessToken(token: string | null) {
  accessToken = token;
}

async function parseEnvelope<T>(response: Response): Promise<ApiEnvelope<T>> {
  const envelope = await response.json() as ApiEnvelope<T>;
  if (!response.ok || !envelope.success) {
    throw new Error(envelope.error || `Request failed with status ${response.status}`);
  }
  return envelope;
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && retry) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return request<T>(path, init, false);
    }
  }

  const envelope = await parseEnvelope<T>(response);
  return envelope.data;
}

async function refreshAccessToken() {
  try {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    const envelope = await parseEnvelope<AuthResult>(response);
    accessToken = envelope.data.accessToken;
    return envelope.data;
  } catch {
    accessToken = null;
    return null;
  }
}

export function useApi() {
  const register = useCallback(async (payload: {
    email: string;
    fullName: string;
    password: string;
    dailyGoalMinutes: number;
  }) => {
    const result = await request<AuthResult>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false);
    accessToken = result.accessToken;
    return result;
  }, []);

  const login = useCallback(async (payload: { email: string; password: string }) => {
    const result = await request<AuthResult>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false);
    accessToken = result.accessToken;
    return result;
  }, []);

  const logout = useCallback(async () => {
    await request<{ loggedOut: boolean }>('/auth/logout', { method: 'POST' }, false);
    accessToken = null;
  }, []);

  const refresh = useCallback(refreshAccessToken, []);

  const getMe = useCallback(() => request<AuthUser>('/users/me'), []);

  const updateMe = useCallback((payload: Partial<Pick<AuthUser, 'fullName' | 'dailyGoalMinutes'>>) => (
    request<AuthUser>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  ), []);

  const createSession = useCallback((payload: {
    subjectId?: string | null;
    durationMinutes: number;
    mode: 'pomodoro' | 'custom';
    completed: boolean;
    startedAt?: string;
    endedAt?: string | null;
  }) => (
    request<SessionDto>('/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  ), []);

  const listSessions = useCallback(() => request<SessionDto[]>('/sessions'), []);

  const createFocusEvent = useCallback((payload: FocusEventInput) => (
    request('/focus/event', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  ), []);

  const weeklyInsights = useCallback(() => request<Array<{ day: string; focusMinutes: number }>>('/insights/weekly'), []);

  const heatmapInsights = useCallback(() => request<Array<{ date: string; focusMinutes: number }>>('/insights/heatmap'), []);

  const listPaymentPlans = useCallback(() => request<PaymentPlan[]>('/payments/plans'), []);

  const createPaymentOrder = useCallback((payload: {
    planId: 'pro' | 'mentor';
    billingCycle: 'monthly' | 'yearly';
    buddyPointsToRedeem: number;
  }) => (
    request<PaymentOrder>('/payments/create-order', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  ), []);

  const verifyPayment = useCallback((payload: {
    orderId: string;
    paymentId: string;
    signature: string;
  }) => (
    request('/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  ), []);

  return useMemo(() => ({
    register,
    login,
    logout,
    refresh,
    getMe,
    updateMe,
    createSession,
    listSessions,
    createFocusEvent,
    weeklyInsights,
    heatmapInsights,
    listPaymentPlans,
    createPaymentOrder,
    verifyPayment,
  }), [
    createFocusEvent,
    createPaymentOrder,
    createSession,
    getMe,
    heatmapInsights,
    listPaymentPlans,
    listSessions,
    login,
    logout,
    refresh,
    register,
    updateMe,
    verifyPayment,
    weeklyInsights,
  ]);
}
