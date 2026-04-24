# QA Summary

## Static Evidence

- `npm test` passed
- `npm run build` passed
- Shared scoring rules compile into both frontend and backend paths

## Dynamic Evidence

Executed local smoke flow against `http://localhost:8787` in mock mode:

1. `GET /api/health` returned `{ "ok": true }`
2. `POST /api/jobs/search` created job `job_1ddba9ab-890b-4173-8c9a-18f376f57024`
3. `GET /api/dashboard` showed the job reach `ready` with 15 deduped channel results
4. `POST /api/jobs/:id/shortlist` persisted 4 shortlisted rows
5. `POST /api/jobs/:id/export` produced XLSX file:
   `data/exports/job_1ddba9ab-890b-4173-8c9a-18f376f57024_shortlisted_1777006452486.xlsx`
6. Serial dashboard re-check confirmed:
   - `shortlistedCount = 4`
   - export record present
   - job events present for shortlist and export

## Pass / Fail

- `PASS`

## Residual Risks

- Real YouTube mode was implemented but not exercised because no API key was provided.
- Full browser-level UI automation was not run; the user-visible layer is validated indirectly through build success and live API-backed smoke flow.
