# FixIt: Functionality and Workflow

## Purpose

FixIt is a home-repair platform. A customer can describe or photograph a household issue, receive an AI-assisted diagnosis and estimate, choose a technician, track the visit, and leave a review. The application also includes a Home Health area for appliance records and simulated IoT readings.

The repository currently contains **two backend API tracks**:

- **Active web-app flow (`/api/*`)** — used by the React pages in `frontend/src`. It is a demo/sandbox implementation with mock sign-in, seeded technicians, simulated tracking, and simulated IoT data.
- **Marketplace API (`/auth`, `/diagnose`, `/worker`, `/bids`, `/bookings`, `/payments`)** — a more production-oriented JWT API with separate customer and worker accounts, bid selection, Socket.io notifications, and optional Razorpay support. The current React application does not call these routes.

Keeping this distinction in mind is important when testing or extending the system.

## Main User Experience

```mermaid
flowchart LR
    A[Open FixIt] --> B[Mock customer session]
    B --> C[Describe or upload a repair issue]
    C --> D[AI diagnosis + DIY guidance + estimate]
    D --> E{DIY or book a pro?}
    E -->|DIY| F[Follow guidance / ask AI follow-up]
    E -->|Book a pro| G[Browse or auto-match technicians]
    G --> H[Create booking]
    H --> I[Track simulated arrival]
    I --> J[Rate and review]
```

### 1. Entry, location, and session

- The landing page introduces the product and can obtain the browser location. Reverse geocoding uses OpenStreetMap's Nominatim service to turn coordinates into an address.
- The front end starts with a default customer profile and stores the session-like profile in browser `localStorage`.
- `loginMock()` calls `POST /api/auth/register-or-login`. It creates or reuses an email-based sandbox user and creates a default property for a customer on first sign-in.
- Profile and property management is available through `/api/auth/profile` and `/api/auth/properties`.

This is a convenience/demo sign-in flow, not password or token authentication.

### 2. AI diagnosis

The Diagnose page and the public Diagnosis Tool call `POST /api/diagnose` with an optional image and/or problem description.

1. The server accepts a multipart image up to 5 MB and optional text.
2. If an image is supplied, it is resized and Gemini produces an image description.
3. The server searches iFixit for relevant repair guides and retrieves details for the top guide when available.
4. Gemini's description (or the text-only description), iFixit context, and the requested language are sent to Groq.
5. Groq returns structured JSON containing the issue, severity, confidence, root cause, parts, DIY feasibility and steps, safety guidance, and an estimated professional quote.
6. The client displays the diagnosis and can use `POST /api/ai-chat` for follow-up questions with the diagnosis as context.

The diagnosis is advice and an estimate, not a confirmed on-site inspection.

### 3. Technician discovery and booking

The booking page retrieves suitable professionals from `GET /api/bookings/technicians?category=...`.

- The backend seeds four sample technicians if the technician table is empty.
- Filtering is a simple text comparison between the requested category and each technician's comma-separated skills.
- A customer may select a technician, or the backend automatically selects the first available matching technician.
- `POST /api/bookings/create` creates the booking. It marks an assigned technician as `busy`; the booking is `accepted` when a technician was found, otherwise `pending`.
- Payment amount and method are recorded as booking fields. In the active sandbox flow, an amount greater than zero is recorded as `paid`; no payment gateway is charged.

### 4. Tracking, cancellation, and review

- `GET /api/bookings/:id/tracking` calculates a technician position over five minutes from seeded coordinates toward a fixed Bengaluru target. It transitions the booking through `accepted`, `en_route`, `arrived`, and `in_progress` based on elapsed time.
- `POST /api/bookings/:id/cancel` marks the booking cancelled and returns the assigned technician to `available`.
- `POST /api/bookings/:id/review` marks the job completed, updates the technician's weighted average rating, and returns the technician to `available`.
- The customer dashboard, technician dashboard, and admin page currently read the same unscoped `GET /api/bookings` list; these are operational/demo views rather than role-isolated portals.

### 5. Home Health and IoT

The Home Health page supports household maintenance data:

- Appliance inventory: list, add, and delete appliances through `/api/appliances`.
- Health score: the UI averages stored appliance health scores.
- Sensor telemetry: `/api/iot-telemetry` creates default leak, water-flow, and energy sensors if needed, then changes their values on each request.
- The browser polls telemetry every four seconds and renders a short trend chart.
- A leak detector has a 5% simulated chance of reporting `leak_detected`, which displays an emergency plumber link.

The sensors and readings are simulated; there is no physical IoT device connection in the current code.

## Marketplace API Workflow (Available, Not Wired to the Current UI)

This API is a separate, more complete marketplace model.

```mermaid
sequenceDiagram
    participant C as Customer
    participant API as JWT API
    participant W as Worker
    C->>API: Register/login and receive JWT
    C->>API: POST /diagnose with repair photo
    API-->>W: Socket event: new_job by category
    W->>API: GET /worker/jobs and POST /bids
    API-->>C: Socket event: new_bid
    C->>API: POST /bookings with selected bid
    API-->>W: Socket event: job_assigned
    W->>API: Update job status
    C->>API: Create and verify payment
```

Key capabilities in this track:

- Customer and worker registration/login with password hashing and signed JWTs.
- A vision diagnosis service that tries local Ollama, then Claude when configured, then a deterministic fallback result.
- Uploaded diagnosis images stored under `backend/uploads` and diagnosis records stored in PostgreSQL.
- Jobs matched to available workers by category and distance radius.
- Workers submit one bid per diagnosis; customers can accept one bid to create a booking.
- Socket.io signals new jobs, bids, and assignments to authenticated users/workers.
- Payment orders support Razorpay credentials when configured, otherwise a mock payment path.

## Data and Runtime Components

| Component | Responsibility |
| --- | --- |
| React + Vite frontend | Customer, professional, admin, diagnostics, and Home Health screens |
| Express + TypeScript backend | REST endpoints, input validation, AI integrations, booking logic, and static uploads |
| PostgreSQL | Marketplace tables plus `fx2_*` sandbox tables |
| Gemini | Image-to-description stage for the active diagnosis route |
| Groq | Structured diagnosis and diagnosis chat in the active UI flow |
| iFixit API | Relevant DIY guide search and detail lookup |
| Socket.io | Real-time events for the JWT marketplace API |
| Razorpay | Optional payment provider for the JWT marketplace API |

## Local Configuration Notes

- The frontend defaults to `http://127.0.0.1:5000` unless `VITE_API_URL` is set.
- The Express server defaults to port `4000` unless `API_PORT` is set. Align `VITE_API_URL`, `API_PORT`, and `CORS_ORIGIN` before running both apps.
- The backend requires `DATABASE_URL` and `JWT_SECRET`. Gemini/Groq keys are needed for the active AI diagnosis flow; Ollama or an Anthropic key affects the separate JWT diagnosis route.
- Run the database migration before using the backend: `npm run db:migrate` from `backend`.

