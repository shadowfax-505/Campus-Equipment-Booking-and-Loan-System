# Campus Equipment Booking and Loan System

A full-stack web application for university lab equipment management: students reserve and borrow campus equipment, lab staff handle approvals, collections, returns, and payment verification, and admins manage inventory, borrowing policies, credit scoring, disputes, and reports.

- **Backend:** Spring Boot 3.4 (Java 21), PostgreSQL 16, Spring Data JPA, Flyway, Spring Security (BCrypt + JWT access/refresh tokens + RBAC), Spring Scheduling, Swagger/OpenAPI.
- **Frontend:** React 18 + Vite, role-based portals for `STUDENT`, `STAFF`, and `ADMIN`.
- **Ops & Observability:** Docker & Docker Compose, GitHub Actions CI/CD, Render + Vercel deployment, Spring Boot Actuator, Prometheus, and Grafana.

## Live Deployments & Links

| Resource | Link |
|---|---|
| **GitHub Repository** | https://github.com/shadowfax-505/Campus-Equipment-Booking-and-Loan-System |
| **Primary Deployment (Render — Web App)** | `https://campus-equipment-frontend.onrender.com` *(update with live URL)* |
| **Primary Deployment (Render — API & Swagger)** | `https://campus-equipment-backend.onrender.com/swagger-ui.html` *(update with live URL)* |
| **Bonus Deployment (Vercel — Web App)** | https://campus-equipment-frontend.vercel.app |

## Team

See [TEAM.md](TEAM.md) for the 3-member ownership breakdown and Git branching workflow (`main`, `develop`, `feature/*`).

---

## Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Client Layer"]
        Browser["Browser (Student / Staff / Admin)"]
    end

    subgraph Frontend["Frontend Container (Nginx + React 18 SPA)"]
        SPA["React + Vite Role Portals"]
        Nginx["Nginx Reverse Proxy (/api, /swagger-ui)"]
    end

    subgraph Backend["Backend Container (Spring Boot 3.4 / Java 21)"]
        Security["Spring Security (JWT Filter + BCrypt + RBAC)"]
        Web["REST Controllers (6 Controllers + GlobalExceptionHandler)"]
        Service["Service Layer (State, Strategy, Adapter, Domain Events)"]
        Repo["Spring Data JPA Repositories + Flyway"]
        Actuator["Spring Boot Actuator (/actuator/health, /actuator/prometheus)"]
    end

    subgraph Data["Database Container"]
        PG[("PostgreSQL 16 (28 Tables + btree_gist EXCLUDE)")]
    end

    subgraph Observability["Monitoring & Observability Stack"]
        Prom["Prometheus (:9090)"]
        Graf["Grafana Dashboard (:3001)"]
    end

    subgraph CICD["GitHub Actions CI/CD"]
        GH["Push / PR (feature/* -> develop -> main)"]
        Tests["Maven Tests (JUnit + Mockito + MockMvc) & Vite Build"]
        Render["Render Auto-Deploy (main)"]
    end

    Browser --> Nginx
    Nginx --> SPA
    Nginx --> Security
    Security --> Web --> Service --> Repo --> PG
    Actuator --> Prom --> Graf
    GH --> Tests --> Render
```

### Package Layout & Design Patterns

```
backend/src/main/java/edu/campus/equipment
├── common/      ApiException and GlobalExceptionHandler
├── config/      AppProperties, Clock bean, DataSeeder
├── security/    JwtService, JwtAuthFilter, CurrentUser, SecurityConfig (BCrypt + RBAC)
├── domain/      JPA entities (1:1, 1:M, M:1, M:M) and state enums
├── repo/        Spring Data JPA repositories
├── service/     business logic: auth, reservations, loans, fines, payments, credit, reports…
│   ├── policy/  Strategy implementations (fines, scoring, allocation, limits)
│   ├── payment/ PaymentGateway Adapter and PaymentService
│   └── notify/  NotificationService and EmailSender Adapters
└── web/         6 REST controllers, DTOs, ViewMapper, OpenAPI config
```

- **State Pattern:** `ReservationStatus` and `LoanStatus` enforce valid state transitions via `transitionTo`; illegal transitions return HTTP `409 Conflict`.
- **Strategy Pattern:** Swappable interfaces for fine calculation (`DailyOverdueFineStrategy`), credit scoring (`WeightedCreditScoreStrategy`), allocation ranking (`CreditPriorityAllocationStrategy`), and borrowing limits (`BorrowingLimitStrategy`).
- **Adapter Pattern:** `EmailSender` (`LoggingEmailSender`, `SmtpEmailSender`) and `PaymentGateway` (`MockPaymentGateway`).
- **Observer / Domain Events Pattern:** `StudentActivityEvent` listeners recalculate student credit scores and append history entries on returns, fines, payments, cancellations, and missed collections.

---

## Data Flow Diagrams

### Level 1 Data Flow Diagram (DFD)

Shows how data moves between external actors, core backend processes, and PostgreSQL data stores:

```mermaid
flowchart LR
    %% External Entities
    Student["Student"]
    Staff["Lab Staff"]
    Admin["Administrator"]
    Gateway["Payment Gateway / Webhook"]
    SMTP["Email Server (SMTP / Log)"]

    %% Core Processes
    P1(["1.0 Auth & Role Access (JWT + BCrypt)"])
    P2(["2.0 Reservation & Credit-Ranked Allocation"])
    P3(["3.0 Loan Issuance, Extensions & Returns"])
    P4(["4.0 Fine Assessment & Payment Settlement"])
    P5(["5.0 Credit Scoring, Notifications & Reports"])

    %% Data Stores
    D1[("D1: Users & Refresh Tokens")]
    D2[("D2: Equipment, Categories, Locations & Policies")]
    D3[("D3: Reservations & Loans")]
    D4[("D4: Fines & Payments")]
    D5[("D5: Credit Profiles, Notifications & Audit Logs")]

    %% Flows
    Student -->|"Register / Login / Refresh"| P1
    Staff -->|"Login"| P1
    Admin -->|"Login & User/Inventory CRUD"| P1
    P1 <-->|"Verify / Store Credentials & Tokens"| D1
    P1 -->|"JWT Access & Refresh Tokens"| Student
    P1 -->|"JWT Access & Refresh Tokens"| Staff
    P1 -->|"JWT Access & Refresh Tokens"| Admin

    Admin -->|"Manage Inventory, Policies & Score Config"| D2
    Student -->|"Browse Catalog & Submit Booking Request"| P2
    D2 -->|"Availability & Policy Rules"| P2
    D5 -->|"Student Credit Score"| P2
    D4 -->|"Unpaid Fine Block Check"| P2
    P2 <-->|"Create / Rank / Approve / Waitlist"| D3
    Staff -->|"Approve / Reject / Override Queue"| P2

    Staff -->|"Issue Item, Process Return & Condition Report"| P3
    Student -->|"Request Extension"| P3
    P3 <-->|"Update Loan State & Policy Snapshot"| D3
    P3 -->|"Late Return / Damage Details"| P4
    P3 -->|"StudentActivityEvent"| P5

    Student -->|"Online Checkout / External Payment Proof"| P4
    Gateway -->|"Signed Webhook Settlement"| P4
    Staff -->|"Verify External Payment / Assess Charges"| P4
    Admin -->|"Waive / Correct Fine & Resolve Disputes"| P4
    P4 <-->|"Record Fines & Payment Allocations"| D4
    P4 -->|"StudentActivityEvent"| P5

    P5 <-->|"Recalculate Score, Queue Notifications & Audit"| D5
    P5 -->|"Queued Emails"| SMTP
    P5 -->|"In-App Alerts & Credit Breakdown"| Student
    P5 -->|"Analytics Reports & Audit Trail"| Admin
```

### Runtime Request & Domain Event Data Flow

End-to-end flow of an authenticated request, database update, and asynchronous domain event recalculation:

```mermaid
sequenceDiagram
    actor Student
    participant UI as React Frontend (Nginx)
    participant Sec as Spring Security (JwtAuthFilter)
    participant Ctrl as REST Controller
    participant Svc as Service + Strategy Layer
    participant DB as PostgreSQL 16
    participant Evt as Event Listener (Credit + Notify)

    Student->>UI: Submit reservation / return / payment action
    UI->>Sec: HTTP Request + Bearer JWT
    Sec->>Sec: Validate JWT signature, expiry & role (RBAC)
    Sec->>Ctrl: Forward authenticated principal
    Ctrl->>Svc: Validate DTO & invoke business logic
    Svc->>DB: Check eligibility, acquire row lock & persist state
    DB-->>Svc: Committed entity + audit log
    Svc->>Evt: Publish StudentActivityEvent
    Evt->>DB: Recalculate weighted credit score & save notification
    Svc-->>Ctrl: Domain result
    Ctrl-->>UI: JSON View DTO (200 / 201 / 204)
    UI-->>Student: Render updated status, score & alerts
```

---

## Entity-Relationship (ER) Diagram

The Flyway migration (`V1__initial_schema.sql`) defines **28 PostgreSQL tables** with `1:1`, `1:M`, `M:1`, and `M:M` relationships (`users` ↔ `locations` via `staff_locations`). The core domain relationships are shown below:

```mermaid
erDiagram
    USERS ||--o| CREDIT_PROFILES : "1:1 has"
    USERS ||--o{ REFRESH_TOKENS : "1:M holds"
    USERS ||--o{ RESERVATIONS : "1:M requests"
    USERS ||--o{ LOANS : "1:M borrows"
    USERS ||--o{ FINES : "1:M owes"
    USERS ||--o{ PAYMENTS : "1:M submits"
    USERS ||--o{ DISPUTES : "1:M files"
    USERS ||--o{ NOTIFICATIONS : "1:M receives"
    USERS ||--o{ AUDIT_LOGS : "1:M performs"
    USERS }o--o{ LOCATIONS : "M:M manages (staff_locations)"

    CATEGORIES ||--o{ EQUIPMENT : "1:M classifies"
    LOCATIONS ||--o{ EQUIPMENT : "1:M houses"
    BORROWING_POLICIES ||--o{ EQUIPMENT : "1:M governs"

    EQUIPMENT ||--o{ RESERVATIONS : "1:M booked_by"
    EQUIPMENT ||--o{ LOANS : "1:M loaned_in"
    EQUIPMENT ||--o{ MAINTENANCE_RECORDS : "1:M serviced_by"

    RESERVATIONS ||--o| LOANS : "1:1 fulfills"
    RESERVATIONS ||--o{ ALLOCATION_DECISIONS : "1:M ranked_in"

    LOANS ||--o{ EXTENSION_REQUESTS : "1:M extends"
    LOANS ||--o{ CONDITION_REPORTS : "1:M inspects"
    LOANS ||--o{ FINES : "1:M generates"

    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : "1:M allocates"
    FINES ||--o{ PAYMENT_ALLOCATIONS : "1:M settled_by"
    USERS ||--o{ CREDIT_SCORE_HISTORY : "1:M tracks"
```

---

## Quick Start (Docker Compose)

Docker Compose starts the complete stack: PostgreSQL 16, Spring Boot backend, React/Nginx frontend, Prometheus, and Grafana.

```bash
cp .env.example .env        # review or customize environment variables
docker compose up --build
```

| Service | URL | Credentials / Notes |
|---|---|---|
| **Web App (Frontend)** | http://localhost:3000 | Demo buttons available on login page |
| **REST API** | http://localhost:8080/api | Proxied at `http://localhost:3000/api` |
| **Swagger UI** | http://localhost:8080/swagger-ui.html | Interactive OpenAPI documentation |
| **Actuator Health** | http://localhost:8080/actuator/health | Spring Boot liveness/readiness health |
| **Prometheus Metrics** | http://localhost:8080/actuator/prometheus | Scraped automatically by Prometheus |
| **Prometheus UI** | http://localhost:9090 | Targets & PromQL explorer |
| **Grafana Dashboard** | http://localhost:3001 | Default `admin` / `admin` (pre-provisioned dashboard) |

On first boot against an empty database, Flyway applies `V1__initial_schema.sql` and `DataSeeder` loads demo data (`SEED_DEMO_DATA=false` starts with only the admin account, default policy, and scoring config).

## Local Development (Without Docker)

Prerequisites: **Java 21**, **Maven 3.9+**, **Node.js 20+**, and **PostgreSQL 16**.

```bash
# 1. Database
createuser -P campus            # password: campus
createdb -O campus campus_equipment

# 2. Backend (port 8080)
cd backend
mvn spring-boot:run

# 3. Frontend (port 5173, proxies /api to :8080)
cd frontend
npm ci
npm run dev
```

---

## Testing

Run the full test suite:

```bash
cd backend
mvn clean test
```

The backend suite contains **79 automated tests**:
- **35 Unit Tests (JUnit 5 + Mockito):**
  - Service-layer Mockito tests: `AuthServiceTest`, `EligibilityServiceTest`, `FineServiceTest`, `AdminServiceTest`
  - Strategy & State Machine tests: `StateMachineTest`, `DailyOverdueFineStrategyTest`, `WeightedCreditScoreStrategyTest`, `CreditPriorityAllocationStrategyTest`
- **44 Integration Tests (`@SpringBootTest` + `MockMvc` on H2 PostgreSQL mode with `MutableClock`):**
  - **16 Controller-layer `MockMvc` tests:** `SecurityAndPrivacyIT` (9) and `ControllerCrudAndAuthIT` (7 — Auth flow, full CRUD `POST/GET/PUT/DELETE` on Categories, Locations, Policies, Equipment search, RBAC denial, Actuator health & Prometheus)
  - **28 End-to-End Service Integration tests:** `ReservationAllocationIT`, `FinesAndPaymentsIT`, `ExtensionsScoresDisputesIT`

---

## REST API Endpoints

Full interactive documentation is available at `/swagger-ui.html`. Every error returns a consistent shape from `GlobalExceptionHandler`: `{timestamp, status, code, message, fields}`.

### 1. Authentication (`/api/auth`) — `AuthController`
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register a new student account (BCrypt password hash) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT access + refresh tokens |
| `POST` | `/api/auth/refresh` | Public | Rotate refresh token (reuse revokes all user sessions) |
| `POST` | `/api/auth/logout` | Public | Revoke current refresh token |
| `GET` | `/api/auth/me` | Authenticated | Return current signed-in user profile |

### 2. Catalog (`/api`) — `CatalogController`
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/equipment` | Authenticated | Search/filter equipment catalog |
| `GET` | `/api/equipment/{id}` | Authenticated | View equipment details |
| `GET` | `/api/equipment/{id}/availability` | Authenticated | View booked/maintenance blocks (privacy-filtered for students) |
| `GET` | `/api/categories` | Authenticated | List equipment categories |
| `GET` | `/api/locations` | Authenticated | List campus labs/locations |

### 3. Student Portal (`/api`) — `StudentController`
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `PATCH` | `/api/me` | Authenticated | Update own profile |
| `POST` | `/api/me/password` | Authenticated | Change password (revokes active refresh tokens) |
| `GET` | `/api/me/eligibility` | Authenticated | Check borrowing eligibility & blocking balance |
| `POST` / `GET` | `/api/reservations`, `/api/reservations/{id}` | Authenticated | Create or inspect own reservations |
| `POST` | `/api/reservations/{id}/cancel` | Authenticated | Cancel own reservation |
| `GET` | `/api/reservations/{id}/allocation` | Authenticated | View own rank/outcome in competing allocation group |
| `GET` | `/api/loans`, `/api/loans/{id}` | Authenticated | View own loans |
| `POST` / `GET` | `/api/loans/{id}/extensions`, `/api/extensions` | Authenticated | Request or list loan extensions |
| `GET` | `/api/fines` | Authenticated | View own fines and remaining balances |
| `GET` / `POST` | `/api/payments`, `/api/payments/online`, `/api/payments/external` | Authenticated | View or submit online/external payments |
| `GET` | `/api/credit` | Authenticated | View credit score breakdown & history |
| `POST` / `GET` | `/api/disputes` | Authenticated | File or list own disputes |
| `GET` / `POST` | `/api/notifications`, `/api/notifications/{id}/read`, `/api/notifications/read-all` | Authenticated | View or mark notifications read |
| `GET` | `/api/dashboard/student` | Authenticated | Student dashboard summary |

### 4. Staff Operations (`/api/staff`) — `StaffController`
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/staff/requests`, `/api/staff/reservations` | `STAFF`, `ADMIN` | View lab queue and reservations |
| `POST` | `/api/staff/reservations/{id}/{approve\|reject\|cancel\|clear-flag\|issue}` | `STAFF`, `ADMIN` | Manage reservation approval, overrides, and item handover |
| `GET` | `/api/staff/loans`, `/api/staff/loans/{id}` | `STAFF`, `ADMIN` | List/inspect lab loans |
| `POST` | `/api/staff/loans/{id}/{return\|charges\|lost}` | `STAFF`, `ADMIN` | Process returns, assess damage/accessory charges, mark lost |
| `GET` / `POST` | `/api/staff/extensions`, `/api/staff/extensions/{id}/{approve\|reject}` | `STAFF`, `ADMIN` | Review loan extension requests |
| `GET` / `POST` | `/api/staff/payments/pending`, `/api/staff/payments/{id}/verify` | `STAFF`, `ADMIN` | Verify external payments (`VERIFY_PAYMENTS`) |
| `GET` / `POST` | `/api/staff/maintenance`, `/api/staff/equipment/{id}/maintenance`, `/api/staff/maintenance/{id}/complete` | `STAFF`, `ADMIN` | Schedule and complete maintenance |
| `GET` | `/api/staff/students/{id}`, `/api/staff/dashboard` | `STAFF`, `ADMIN` | Student summary and staff dashboard |

### 5. Administration (`/api/admin`) — `AdminController`
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` / `POST` / `PUT` | `/api/admin/users`, `/api/admin/users/{id}` | `ADMIN` | Manage user accounts, roles, permissions, and lab assignments |
| `GET` / `POST` | `/api/admin/users/{id}/credit`, `/api/admin/users/{id}/credit/adjust` | `ADMIN` | Inspect or manually adjust student credit scores |
| `POST` / `PUT` | `/api/admin/equipment`, `/api/admin/equipment/{id}`, `/api/admin/equipment/{id}/status` | `ADMIN` | Create, update, or retire equipment |
| `POST` / `PUT` / `DELETE` | `/api/admin/categories`, `/api/admin/categories/{id}` | `ADMIN` | Full CRUD on categories (409 if referenced) |
| `POST` / `PUT` / `DELETE` | `/api/admin/locations`, `/api/admin/locations/{id}` | `ADMIN` | Full CRUD on locations (409 if referenced) |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/admin/policies`, `/api/admin/policies/{id}` | `ADMIN` | Full CRUD on borrowing policies (default/in-use protected) |
| `GET` / `PUT` | `/api/admin/credit-config` | `ADMIN` | Read/update credit score weights and parameters |
| `GET` / `POST` | `/api/admin/fines`, `/api/admin/fines/{id}/{waive\|correct}` | `ADMIN` | Manage, waive, or correct fines |
| `GET` / `POST` | `/api/admin/disputes`, `/api/admin/disputes/{id}/{review\|resolve}` | `ADMIN` | Review and resolve student disputes |
| `GET` | `/api/admin/reports/{name}` | `ADMIN` | Reports (`utilization`, `activity`, `most-requested`, `overdue`, `finances`, `incidents`, `maintenance`, `overrides`) |
| `GET` | `/api/admin/audit` | `ADMIN` | Search immutable audit logs |

### 6. Webhooks (`/api/payments/webhook`) — `PaymentWebhookController`
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/payments/webhook/{provider}` | `X-Webhook-Secret` header | Idempotent payment settlement callback |

---

## CI/CD Pipeline & Git Workflow

The GitHub Actions workflow in [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml) runs automatically on pushes and pull requests to `develop` and `main`:

```mermaid
flowchart LR
    PR["Push / PR to develop or main"] --> BT["backend-test (Java 21 + mvn clean test)"]
    PR --> FB["frontend-build (Node 22 + npm run build)"]
    BT --> DV["docker-verify (compose config + Docker builds)"]
    FB --> DV
    DV -->|"Push to main only"| DR["deploy-render (Render Deploy Hooks)"]
```

1. **`backend-test`:** Compiles the Spring Boot project with Java 21, executes all unit and integration tests (`mvn -B clean test`), packages the JAR, and uploads Surefire test reports as a workflow artifact.
2. **`frontend-build`:** Installs packages cleanly (`npm ci`) and verifies the React/Vite production bundle builds with zero errors.
3. **`docker-verify`:** Validates `docker-compose.yml` syntax and builds both `backend/Dockerfile` and `frontend/Dockerfile`.
4. **`deploy-render`:** Runs **only on `push` to `main`** after all test and build jobs succeed. It invokes the Render Deploy Hooks stored as GitHub Actions Secrets:
   - `RENDER_BACKEND_DEPLOY_HOOK_URL` *(required)*
   - `RENDER_FRONTEND_DEPLOY_HOOK_URL` *(optional, if frontend auto-deploy is disabled on Render)*

### GitHub Branch Protection Setup
- **`main`:** Protected branch. Require pull requests before merging, require at least **1 approving review**, require status checks (`backend-test`, `frontend-build`, `docker-verify`), and disallow direct pushes.
- **`develop`:** Integration branch for feature PRs (`feature/*` → `develop` → `main`).

---

## Monitoring & Observability (Bonus)

1. **Spring Boot Actuator:** Configured in `backend/src/main/resources/application.yml` exposing `/actuator/health`, `/actuator/info`, `/actuator/metrics`, and `/actuator/prometheus` with `application=campus-equipment` tags.
2. **Prometheus (`monitoring/prometheus/prometheus.yml`):** Scrapes `http://backend:8080/actuator/prometheus` every 15 seconds. Inspect live targets at `http://localhost:9090/targets`.
3. **Grafana (`monitoring/grafana/provisioning/`):** Auto-provisions the Prometheus datasource and the **Campus Equipment Backend — Overview** dashboard at `http://localhost:3001` (`admin` / `admin`), tracking:
   - Application uptime & HTTP requests/sec
   - HTTP request rate grouped by status code (`2xx`/`4xx`/`5xx`)
   - HTTP average and max response latency
   - JVM heap memory used vs. max
   - Process/system CPU usage and HikariCP active DB connections

---

## Deployment Guides

### Primary Deployment: Render (`render.yaml`)

1. Push the repository to GitHub (with `main` and `develop` branches).
2. In the **Render Dashboard**, click **New → Blueprint** and select your repository. Render reads [render.yaml](render.yaml) and provisions:
   - `campus-equipment-db` (managed PostgreSQL database)
   - `campus-equipment-backend` (Docker web service wired automatically to `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, generated `JWT_SECRET`, and `/actuator/health` health check)
   - `campus-equipment-frontend` (Static site serving `frontend/dist` with SPA rewrite `/* → /index.html`)
3. Set the two synced URL variables in Render once service URLs are assigned:
   - On **backend**: `CORS_ORIGINS=https://<your-frontend>.onrender.com`
   - On **frontend**: `VITE_API_BASE_URL=https://<your-backend>.onrender.com`
4. Copy the **Deploy Hook URL** from Render Service Settings → Deploy Hook into GitHub Repository Settings → Secrets and variables → Actions as `RENDER_BACKEND_DEPLOY_HOOK_URL` (and `RENDER_FRONTEND_DEPLOY_HOOK_URL`).

### Bonus Secondary Deployment: Vercel (`frontend/vercel.json`)

The React/Vite frontend is also deployed on **Vercel** at https://campus-equipment-frontend.vercel.app using [frontend/vercel.json](frontend/vercel.json) (configured with `framework: vite`, `outputDirectory: dist`, and SPA fallback rewrite `/(.*) → /index.html`).

1. Deploy from the `frontend/` directory with the Vercel CLI (or connect the GitHub repo in Vercel Dashboard with **Root Directory** = `frontend`):
   ```bash
   cd frontend
   vercel login
   vercel deploy --prod
   ```
2. Point the Vercel frontend to your deployed backend API by setting `VITE_API_BASE_URL` in **Vercel Project Settings → Environment Variables** (e.g. `https://<your-backend>.onrender.com`), then redeploy (`vercel deploy --prod`).
3. Add `https://campus-equipment-frontend.vercel.app` to `CORS_ORIGINS` on your backend service so cross-origin API requests succeed.

---

## Demo Accounts

| Role | Email | Password | Notes |
|---|---|---|---|
| Admin | `admin@campus.edu` | `Admin12345` | Configurable via `ADMIN_EMAIL` / `ADMIN_PASSWORD` |
| Lab staff | `staff.lab@campus.edu` | `Staff12345` | CSE and EEE labs, all staff permissions |
| Lab staff | `staff.media@campus.edu` | `Staff12345` | Media Lab, can verify payments and assess charges |
| Student | `alice@student.campus.edu` | `Student123` | Clean borrowing history |
| Student | `bilal@student.campus.edu` | `Student123` | One late return with a paid fine |
| Student | `chen@student.campus.edu` | `Student123` | New student, neutral score |
| Student | `daniela@student.campus.edu` | `Student123` | New student, neutral score |

## Configuration Reference

All settings are injected via environment variables (see [.env.example](.env.example) and `backend/src/main/resources/application.yml`).

| Variable | Default | Purpose |
|---|---|---|
| `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` | `campus_equipment`, `campus`, `campus` | PostgreSQL database & credentials |
| `DB_URL` (or `DB_HOST`, `DB_PORT`, `DB_NAME`) | local Postgres | JDBC connection string |
| `JWT_SECRET` | dev value | HMAC key (≥ 32 bytes; **change in production**) |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL` | `PT15M`, `P7D` | Access & refresh token lifetimes |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed frontend origins |
| `VITE_API_BASE_URL` | *(empty)* | Optional frontend API origin for split-origin deployments |
| `CAMPUS_TIMEZONE` | `UTC` | Time zone used in notifications and reports |
| `MAIL_PROVIDER` | `log` | `log` prints emails to logs; `smtp` uses `SMTP_*` |
| `PAYMENT_PROVIDER`, `PAYMENT_WEBHOOK_SECRET`, `PAYMENT_CURRENCY` | `mock`, dev secret, `USD` | Online payment adapter config |
| `JOBS_ENABLED`, `SEED_DEMO_DATA` | `true`, `true` | Toggle scheduled jobs and demo seeder |
| `GRAFANA_ADMIN_USER`, `GRAFANA_ADMIN_PASSWORD` | `admin`, `admin` | Grafana login credentials |
