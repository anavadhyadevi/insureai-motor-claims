# XAI implementation plan

## Policy advisor
- The quiz is scored locally in `mobile/src/screens/PolicyAdvisorScreen.js`. Its policy branch is binary: `priority === 'budget'` recommends Third-Party Only; every other priority recommends Comprehensive. Vehicle age only changes the reason/premium when budget is selected. Usage and parking affect add-ons, not policy type.
- Extend that same rule evaluation to return answer-linked policy rationale, the reason the other policy was not selected, and a counterfactual found by changing an answer and re-running the rule. The explanation must reflect actual answers and branch conditions; avoid presenting the current rule as a numeric score or broader ranking.

## Claim decision explanation
- Extend the existing owned-claim explanation response with final outcome, investigator/claim attribution and decision date, written investigator reason, claimant-safe evidence, document types received/missing, and status-appropriate next steps. Source the human decision from `Decision`; source document inventory from claim documents and expected document types; expose only claimant-safe damage fields with Confirmed/Possible labels.
- Require a non-empty reason for every investigator rejection in `backend/routers/review.py`, including decisions that do not override the recommendation. Return that stored reason through the claimant explanation response. Preserve existing ownership/auth checks and omit all fraud scores, risk labels, duplicate data, and suspicion language.

## Mobile files
- `mobile/src/screens/PolicyAdvisorScreen.js`
- `mobile/src/screens/ClaimDetailsScreen.js`
- `mobile/src/data/apiClient.js` (only if the response/API integration needs adjustment)
