# Focus Buddy Architecture, UI Flow, Component Status, and Payment Plan

Last updated: 2026-05-25

## 1. Product Summary

Focus Buddy is a student productivity web app for structured study sessions. It combines subject/task planning, configurable focus timers, local webcam focus monitoring, flashcards, study insights, a file vault, an AI-style doubt solver, settings, and a subscription/payment upgrade area.

The app currently runs as:

- Frontend: React 19 + Vite + TypeScript + Tailwind CSS
- Backend: Express + TypeScript
- Database: PostgreSQL in production, `pg-mem` in local `DATABASE_URL=memory` mode
- Auth: email/password with JWT access token and HTTP-only refresh cookie
- Payments: Razorpay-ready API endpoints added, with demo checkout fallback when keys are not configured

## 2. High-Level Architecture

```text
Browser
  |
  | React SPA on Vite
  | - App.tsx owns global state
  | - useApi.ts owns API calls and access token
  |
  v
Vite dev server / public tunnel
  |
  | /api proxy
  v
Express API
  |
  | auth, sessions, focus events, insights, payments
  v
PostgreSQL or in-memory pg-mem database
```

### Frontend Entry Points

- `src/App.tsx`: global router/state coordinator.
- `src/hooks/useApi.ts`: API client, token handling, payment calls.
- `src/components/*`: feature screens and reusable UI modules.
- `vite.config.ts`: Vite config, public tunnel allowed hosts, `/api` proxy to backend.

### Backend Entry Points

- `server/src/index.ts`: Express app, middleware, route mounting, CSP, CORS.
- `server/src/env.ts`: environment validation.
- `server/src/db/client.ts`: PostgreSQL or `pg-mem` adapter.
- `server/src/db/schema.sql`: database schema.
- `server/src/routes/*.ts`: API route modules.

## 3. Data Model

### Core Tables

- `users`: account profile, email, password hash, daily goal, streak, Buddy Points.
- `sessions`: completed or abandoned focus sessions.
- `focus_events`: camera-based focus events, such as eyes closed or rapid blink.
- `badges`: unlocked achievement records.
- `payments`: Razorpay/demo payment order records.

### Frontend Local Models

The frontend still keeps several product objects in React state:

- `subjects`
- `tasks`
- `decks`
- `badges`
- `sessionLogs`
- vault files/folders inside `VaultHub`

Backend persistence currently exists for auth, sessions, focus events, insights, user profile, and payments. Subjects, tasks, decks, and vault files are still local-only and should be persisted later.

## 4. App Process Flow

### Authentication Flow

```text
WelcomeScreen
  -> register/login through useApi
  -> Express /api/auth/register or /api/auth/login
  -> password hashed with bcrypt
  -> access JWT returned to frontend
  -> refresh token stored as HTTP-only cookie
  -> App profile state is populated
  -> Dashboard opens
```

Refresh flow:

```text
App loads
  -> useApi.refresh()
  -> /api/auth/refresh reads refresh cookie
  -> new access token returned
  -> profile restored
```

### Focus Session Flow

```text
FocusTimer
  -> user selects subject
  -> user configures duration
  -> user selects ambient sound
  -> Start button calls handleStartSession()
  -> App creates activeSession
  -> FocusMode overlay opens
  -> AIFocusMonitor enabled=true
  -> camera starts
  -> countdown runs
```

Completion flow:

```text
FocusMode reaches 00:00
  -> handleSessionEnd(true)
  -> App.handleFinishSession()
  -> session log added locally
  -> /api/sessions stores session if authenticated
  -> points and stats update
  -> activeSession=null
  -> AIFocusMonitor enabled=false
  -> camera stream is stopped
  -> user goes to Insights
```

Cancel/stop flow:

```text
Stop or Abandon Session
  -> activeSession=null
  -> camera stops
  -> timer overlay closes
```

### Camera Focus Monitoring Flow

```text
AIFocusMonitor enabled
  -> load MediaPipe FaceMesh
  -> request browser camera permission
  -> start front camera
  -> compute eye aspect ratio
  -> detect eyes closed / rapid blink
  -> trigger alarm, vibration, notification when needed
  -> send focus event to /api/focus/event if authenticated
```

Important current behavior:

- Camera starts only when a focus timer is active.
- Camera stops when the timer ends, is cancelled, or the session is reset.
- Browser permission is still required.

### Insights Flow

```text
Completed session
  -> local sessionLogs update
  -> profile totalFocusMinutes and buddyPoints update
  -> Insights charts update
  -> backend session sync happens if authenticated
```

Current limitation:

- Some chart data still uses default sample values mixed with real local session data.
- Backend insights endpoints exist, but the current Insights component mostly renders local/sample data.

### Vault to AI Doubt Solver Flow

```text
VaultHub file selected
  -> user clicks Ask AI
  -> file text content is sent to App
  -> App passes presetContext to AIDoubtSolver
  -> AIDoubtSolver opens with the file context
```

Current limitation:

- Vault file storage and extracted text are local mock data.
- Real PDF/text extraction and backend file persistence are not implemented yet.

## 5. UI and User Flow by Screen

### Welcome Screen

File: `src/components/WelcomeScreen.tsx`

Purpose:

- Email/password sign in and sign up.
- Daily goal capture on sign up.

Working:

- Email/password auth is connected to backend.
- Auth errors display in the form.

Not fully working:

- Google, Apple, GitHub, and Microsoft buttons are placeholders.
- Forgot password is demo-only and does not send real email.

Recommended next step:

- Add OAuth provider configuration or remove social buttons from production.
- Add real password reset endpoint and email provider.

### Dashboard

File: `src/components/Dashboard.tsx`

Purpose:

- Home overview for daily progress, tasks, subjects, quick focus, and motivation.

Working:

- Add subject.
- Add task.
- Filter tasks.
- Toggle task completion.
- Delete task.
- Quick focus by subject.

Not fully working:

- Subjects/tasks are local React state only.
- Some overview cards use static copy or sample metrics.

Fix made:

- Removed duplicate payment section from Dashboard because it was disconnected from the real Buddy Points redemption flow.

### Focus Timer

File: `src/components/FocusTimer.tsx`

Purpose:

- Select subject, timer mode, custom duration, and ambient sound.

Working:

- Subject selection.
- Pomodoro, short break, long break, and custom durations.
- Independent Start and Stop buttons.
- Sound selection.
- Prevents starting zero-second sessions.

Not fully working:

- Break modes are stored as `pomodoro` or `custom` in the backend API today. Backend schema should be expanded if you want exact break-mode analytics.

### Focus Mode

File: `src/components/FocusMode.tsx`

Purpose:

- Full-screen timer overlay with countdown, sound, focus score, breathing support, and task checklist.

Working:

- Countdown.
- Pause/resume.
- Stop/reset.
- Complete session.
- Edit duration inside active session.
- Procedural ambient sound.
- Task checklist for the active subject.
- Session completion callback.

Recent fix:

- Timer lifecycle now controls the camera through `activeSession`.

Not fully working:

- Focus score is a local heuristic and is not yet directly driven by camera focus events.

### KameraShield AI Focus Cam

File: `src/components/AIFocusMonitor.tsx`

Purpose:

- Webcam-based focus monitoring using MediaPipe FaceMesh.

Working:

- Loads FaceMesh.
- Requests camera permission.
- Starts only during focus sessions.
- Stops when the focus session ends.
- Detects eyes closed and rapid blinking.
- Alarm sound, vibration, and notification hooks.
- Sends focus events to backend when authenticated.

Not fully working:

- Browser notification requires user permission.
- Detection thresholds may need real user calibration.
- The UI is fixed as a floating widget and may need compact mode on small screens.

### AI Doubt Solver

File: `src/components/AIDoubtSolver.tsx`

Purpose:

- Floating assistant-style doubt solver with personas and file/photo context.

Working:

- Opens as floating panel.
- Persona switching.
- File context from Vault.
- Camera/photo input flow.
- Polished generated responses.

Not fully working:

- Responses are generated from local templates, not live ChatGPT/Gemini/Claude/Perplexity APIs.
- Speech/photo flows contain simulated fallback behavior.
- Real AI API integration is still needed.

Recommendation:

- Replace template generator with backend AI routes.
- Keep API keys server-side.
- Add rate limits per user/plan.

### Flashcards

File: `src/components/Flashcards.tsx`

Purpose:

- Study decks and flashcard review.

Working:

- Deck/card UI.
- Add cards.
- Review flow.
- Difficulty-like state exists in types.

Not fully working:

- Decks/cards are local React state only.
- No spaced repetition algorithm is persisted yet.

### Insights

File: `src/components/Insights.tsx`

Purpose:

- Progress analytics, badges, subject allocation, weekly chart, subscription section.

Working:

- Daily goal progress.
- Subject allocation visualization.
- Badge display.
- Payment section receives real Buddy Points state.

Not fully working:

- Weekly data is partly sample/static.
- Backend insights endpoints are not fully consumed by this component.

### College Vault

File: `src/components/VaultHub.tsx`

Purpose:

- Study file/folder organization and sending file content to AI solver.

Working:

- Add folder.
- Add file metadata/text.
- Drag/drop file input.
- Search/filter.
- Preview file text.
- Send file content to AI solver.

Not fully working:

- Files are not uploaded to backend storage.
- OCR/PDF extraction is simulated.
- Download action is a placeholder alert.

### Settings

File: `src/components/Settings.tsx`

Purpose:

- Profile and app preference controls.

Working:

- Local profile preference updates.
- Daily goal/profile edits in App state.

Not fully working:

- Some settings do not persist to backend.
- Notification/alarm preferences are not fully connected to camera monitor.

### Subscription / Payment

File: `src/components/SubscriptionHub.tsx`

Purpose:

- Paid upgrade plans with Buddy Points discount.

Working now:

- Plan UI is project-aligned.
- Uses real `buddyPoints` when shown in Insights.
- Calls backend payment endpoints.
- Loads Razorpay checkout if server keys are configured.
- Verifies Razorpay signature through backend.
- Uses clearly labeled demo checkout when Razorpay keys are missing.

Not fully complete:

- No long-term subscription entitlement table yet.
- No webhook endpoint yet.
- No invoice/receipt page yet.
- No plan gating across app features yet.

## 6. Backend API Map

### Auth

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`

### Users

- `GET /api/users/me`
- `PATCH /api/users/me`

### Sessions

- `GET /api/sessions`
- `POST /api/sessions`
- `GET /api/sessions/:id`
- `PATCH /api/sessions/:id`
- `DELETE /api/sessions/:id`

### Focus Events

- `POST /api/focus/event`

### Insights

- `GET /api/insights/weekly`
- `GET /api/insights/heatmap`

### Payments

- `GET /api/payments/plans`
- `POST /api/payments/create-order`
- `POST /api/payments/verify`

Payment routes are mounted behind authentication in `server/src/index.ts`.

## 7. Component Status Summary

| Component | Status | Notes |
| --- | --- | --- |
| `WelcomeScreen` | Partially working | Email/password works. OAuth and forgot password are placeholders. |
| `Dashboard` | Working with local data | Task/subject actions work locally. Persistence is needed. |
| `FocusTimer` | Working | Starts/stops sessions and passes mode/duration. |
| `FocusMode` | Working | Timer, sound, scoring, and completion flow work. |
| `AIFocusMonitor` | Working | Camera now follows timer lifecycle. |
| `AIDoubtSolver` | Partially working | Strong UI, but AI responses are template/simulated. |
| `Flashcards` | Working with local data | Persistence and spaced repetition needed. |
| `Insights` | Partially working | Uses local/sample chart data. Payment is connected here. |
| `VaultHub` | Partially working | Local files only, OCR/download simulated. |
| `Settings` | Partially working | Local preference updates; persistence incomplete. |
| `SubscriptionHub` | Payment-ready | Razorpay-ready, demo fallback when keys missing. |

## 8. Irrelevant or Misleading Pieces Found and Fixed

### Fixed: Duplicate Payment Placement

Payment UI appeared in both Dashboard and Insights. Dashboard did not receive `buddyPoints` or `onRedeemBuddyPoints`, so discounts there were disconnected from real user state.

Fix:

- Removed `SubscriptionHub` from Dashboard.
- Kept it in Insights where it receives real Buddy Points and redemption callback.

### Fixed: Fake Payment Language

The old payment UI claimed Razorpay gateways were initialized, but no backend payment API existed.

Fix:

- Added backend Razorpay-ready endpoints.
- Updated UI copy to say whether live Razorpay is configured or demo mode is active.

### Still Needs Cleanup Before Production

- Replace placeholder AI claims with actual provider integrations.
- Either implement OAuth or hide social auth buttons.
- Replace sample insight data with backend-driven data.
- Persist subjects/tasks/decks/vault files.

## 9. Payment Architecture

Payment support now has a real foundation.

### Environment Variables

Set these in `server/.env` for live Razorpay:

```env
RAZORPAY_KEY_ID=rzp_live_or_test_key
RAZORPAY_KEY_SECRET=your_razorpay_secret
```

If these are empty:

- The backend creates a demo order.
- The frontend labels checkout as demo.
- No real money is collected.

### Payment Flow

```text
User opens Insights
  -> SubscriptionHub loads plans from /api/payments/plans
  -> user chooses monthly/yearly
  -> user optionally applies Buddy Points
  -> user clicks checkout
  -> /api/payments/create-order creates Razorpay order
  -> frontend opens Razorpay Checkout
  -> Razorpay returns payment id + signature
  -> /api/payments/verify validates signature
  -> payment row becomes paid
  -> user plan is shown active in UI
```

### Demo Payment Flow

```text
Razorpay keys missing
  -> /api/payments/create-order returns demo=true
  -> frontend activates plan locally as demo
  -> message tells developer to configure Razorpay keys for live payments
```

### Payment Data Stored

The `payments` table stores:

- `user_id`
- `plan_id`
- `billing_cycle`
- `provider_order_id`
- `provider_payment_id`
- `amount_in_paise`
- `buddy_points_redeemed`
- `status`
- timestamps

### Payment Work Still Needed

Before production launch, add:

- Razorpay webhook endpoint for payment confirmation outside the browser.
- Subscription entitlement table, for example `subscriptions`.
- Plan gating in frontend and backend.
- Invoice/receipt screen.
- Refund/cancel flow.
- Admin view for payment records.

## 10. Recommended Production Roadmap

### Phase 1: Stabilize Core Study Product

- Persist subjects and tasks in backend.
- Persist decks and flashcards.
- Replace sample insights with backend data.
- Add exact modes to backend sessions: `pomodoro`, `short_break`, `long_break`, `custom`.

### Phase 2: Make AI Real

- Add backend AI route.
- Keep all provider keys server-side.
- Add per-user request limits.
- Store AI query history if needed.
- Replace template responses in `AIDoubtSolver`.

### Phase 3: Finish Payments

- Configure Razorpay keys.
- Add webhooks.
- Add subscription entitlements.
- Gate premium features.
- Add billing management.

### Phase 4: Deploy Publicly

- Frontend: Vercel, Netlify, or static hosting.
- Backend: Render, Railway, Fly.io, or AWS.
- Database: managed PostgreSQL.
- File storage: S3/R2/Supabase Storage.
- Secrets: platform environment variables.
- Domain: custom HTTPS domain.

## 11. Current Verification Status

Commands run successfully:

```bash
npm.cmd run lint
npm.cmd run lint:server
```

Previous public tunnel setup:

- Frontend and API were reachable through a temporary localtunnel URL.
- Vite is configured to proxy `/api` to `localhost:8080`.
- Temporary tunnel URLs require the local machine and tunnel process to stay running.

