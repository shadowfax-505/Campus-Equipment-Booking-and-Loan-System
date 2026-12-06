# Team and Ownership

| Member | GitHub | Owns |
|---|---|---|
| Team lead | [@shadowfax-505](https://github.com/shadowfax-505) | Backend: domain model, database schema, security, business services and REST API. Frontend shell: login, layout, shared UI, routing. Docker, CI/CD, monitoring, and docs. Reviews and merges pull requests. |
| Member | [@Fatehkabir](https://github.com/Fatehkabir) | Student portal and staff portal (`frontend/src/pages/student`, `frontend/src/pages/staff`, `frontend/src/routes/student.jsx`, `frontend/src/routes/staff.jsx`) |
| Member | [@britto007](https://github.com/britto007) | Admin portal (`frontend/src/pages/admin`, `frontend/src/routes/admin.jsx`) and the backend test suite (`backend/src/test`) |

The frontend is split so that each area plugs in without touching the others. A portal module in `frontend/src/routes/` exports its pages, routes and sidebar entries. `App.jsx` and `Layout.jsx` read those modules, so adding a page means editing only your own module.

## Git Branching Strategy & Workflow

We follow a three-tier Git branching model (`main`, `develop`, `feature/*`):

- **`main` (Protected):** Production-ready code only. Direct pushes are blocked by GitHub branch protection rules. Changes reach `main` exclusively via Pull Request from `develop` with **at least 1 approving review** and all GitHub Actions CI checks passing. Merging to `main` automatically deploys to Render.
- **`develop`:** Shared integration branch for tested features ready for the next release.
- **`feature/*`:** Short-lived branches created from `develop` for each task (e.g., `feature/student-portal`, `feature/mockito-tests`, `feature/monitoring`).

### Day-to-Day Steps

1. Pull the latest `develop` and create a feature branch:
   ```bash
   git checkout develop && git pull origin develop
   git checkout -b feature/<short-name>
   ```
2. Commit in small steps with clear messages, and push your branch.
3. Open a pull request into **`develop`** and request a review from at least one teammate.
4. Ensure GitHub Actions (`backend-test`, `frontend-build`, `docker-verify`) pass, address review feedback, and merge into `develop`.
5. When ready to release, open a pull request from **`develop` → `main`**, obtain ≥ 1 review approval + green CI checks, and merge to trigger automatic Render deployment.

**Nobody pushes directly to `main`.**

## Before Opening a Pull Request

- Frontend: `cd frontend && npm ci && npm run build` must succeed.
- Backend: `cd backend && mvn clean test` must pass.
- Run the stack (`docker compose up --build`) and verify the pages/endpoints you changed.
