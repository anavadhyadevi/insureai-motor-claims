# Claimant view safety plan

- Keep investigator/admin payloads unchanged. For claimant responses, replace raw recommendation routes and internal/stub wording with plain guidance, preserve the frontend's existing keys, and omit numeric damage confidence while retaining finding labels/status/review flags.
- Normalize claimant timeline actions to plain labels, collapse older duplicate recommendation entries, and stop rendering actor types such as `ai`; keep timeline dates and the fields the app reads.
- Check repeat submission behavior. The mobile submit button has a `submitting` guard and disables itself after render, but the backend currently creates a new fraud assessment, recommendation, and audit entries on every call. Make the backend return the existing recommendation response on subsequent submits without inserting new rows.
- Update backend tests for claimant-safe responses, unchanged investigator details, and submit idempotency. Do not change authentication, ownership, `ml/`, or dependencies.

## Implemented

- Claimant responses now use plain recommendation/coverage text, omit numeric damage/recommendation confidence, and return only the requested finding fields. Upload responses are sanitized too. Investigator/admin response data remains unchanged.
- Claimant timelines use plain labels, suppress internal fraud-assessment events, and collapse duplicate historical recommendation events.
- Repeated submit calls return the stored recommendation without creating new fraud results or audit/recommendation rows.
- Backend test suite: 16 passed. No installs, lint, or TypeScript checks were run.
