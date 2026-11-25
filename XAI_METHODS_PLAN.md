# Policy advisor scoring and explanation plan

## Findings from the current implementation

- The quiz recommendation is calculated on-device in `mobile/src/screens/PolicyAdvisorScreen.js`; there is no backend recommendation call in this flow.
- `getPolicyType()` currently selects **Third-Party Only** whenever priority is `budget`, and **Comprehensive** for every other priority. Vehicle age, usage, and parking affect the add-ons and estimated premium, but not the policy winner.
- `getRecommendation()` builds the policy reason, add-ons, premium range, a short priority-based explanation, and a one-answer counterfactual. The counterfactual re-runs the existing priority rule, but the card always describes the changed answer as a priority answer, even though it searches every quiz question.
- The “Why this fits you” card is rendered in the result header in `PolicyAdvisorScreen.js`. It currently shows that short rule explanation, the counterfactual if one exists, and a note that vehicle use and parking do not affect policy type.
- Navigation is registered in `mobile/src/navigation/AppNavigator.js`; the quiz can be reached through both home and policy navigation. No policy advisor test file or test runner is currently configured in `mobile/package.json`.

## Proposed files

1. **Add `mobile/src/data/policyAdvisorScoring.js`** with the single clearly named, hand-set `POLICY_ADVISOR_WEIGHTS` table and a pure scoring function. The function will calculate each policy's score and per-answer contributions, choose the highest score, explain the winner's largest positive contributions and each alternative's point gap and winner-favoring answers, then search valid one-answer changes by re-running the same scorer. It will return the result data for the existing result screen. A source comment will state that these weights are manually set product rules, not learned or trained data.
2. **Update `mobile/src/screens/PolicyAdvisorScreen.js`** to call the scoring function and render its exact-point explanation and computed counterfactual in the existing “Why this fits you” card. Keep the current visual styling, navigation, add-on behavior, and premium estimates. Remove the obsolete claim that usage and parking only affect add-ons, since the new scoring table uses them.
3. **Add `mobile/src/data/__tests__/policyAdvisorScoring.test.mjs`** using Node’s built-in test/assert modules, avoiding package installation, package type changes, or new dependencies.

No backend, auth, `ml/`, or navigation files need changes.

## Proposed hand-set weight table

Scores are additive. For each answer, its listed value is added to the named policy's score. Priority carries a 100-point preference signal; all non-priority answers together can add at most 10 points to Comprehensive and 5 points to Third-Party Only, so age, usage, and parking can shape the explanation and alter the margin without overturning the existing priority-based winner. Thus all existing answer combinations keep the same winner: budget → Third-Party Only; protection, balanced, or repairs → Comprehensive.

| Question | Answer option | Comprehensive points | Comprehensive rationale | Third-Party Only points | Third-Party Only rationale |
|---|---|---:|---|---:|---|
| Priority | Full protection | 100 | Own-damage and liability cover fits a request for broad protection. | 0 | Liability-only cover does not meet the requested broad cover. |
| Priority | Budget friendly | 0 | A strict cost preference favors the legal-minimum option. | 100 | Liability-only cover is the lower-cost legal-minimum option. |
| Priority | Balanced | 100 | Comprehensive combines own-damage and third-party cover. | 0 | Liability-only omits own-damage cover requested by a balanced choice. |
| Priority | Worry-free repairs | 100 | Own-damage cover and repair add-ons fit repair support. | 0 | Liability-only does not cover repairs to the insured vehicle. |
| Vehicle age | Brand new | 4 | Own-damage cover can protect a newer vehicle's value. | 0 | Liability-only leaves the newer vehicle's own damage uncovered. |
| Vehicle age | 1 to 3 years | 3 | Own-damage cover can protect a relatively new vehicle's value. | 0 | Liability-only leaves the vehicle's own damage uncovered. |
| Vehicle age | 3 to 5 years | 1 | Some own-damage value may still merit cover. | 1 | An owner may weigh liability cover as the vehicle ages. |
| Vehicle age | Over 5 years | 0 | Lower vehicle value may reduce the relative appeal of own-damage cover. | 3 | An owner may prioritize liability cover for an older vehicle. |
| Usage | Daily commute | 2 | Frequent driving creates more opportunities for own damage. | 1 | Frequent road use creates more liability exposure. |
| Usage | Occasional drives | 0 | Less road exposure gives no additional own-damage points. | 0 | Less road exposure gives no additional liability points. |
| Usage | Long highway trips | 3 | Frequent long-distance driving increases own-damage exposure. | 2 | Frequent long-distance driving increases liability exposure. |
| Usage | Mostly parked | 0 | Limited driving gives no additional own-damage points. | 0 | Limited driving gives no additional liability points. |
| Parking | Private garage | 0 | Secure covered parking adds no extra exposure points. | 0 | Parking location does not change liability protection. |
| Parking | Apartment basement | 1 | Shared parking can add some exposure to the insured vehicle. | 0 | Parking location does not change liability protection. |
| Parking | Open street | 3 | Exposed parking can increase risk to the insured vehicle. | 0 | Parking location does not change liability protection. |
| Parking | Office parking | 2 | Work parking can leave the insured vehicle exposed. | 0 | Parking location does not change liability protection. |

Every individual option/policy weight has an adjacent one-line rationale. The function will expose the exact numeric contribution for every answer, including zero-point contributions. These are hand-set rules, not learned weights or empirical pricing data.

## Explanation and counterfactual behavior

- Show the winner's largest 2–3 positive answer contributions, with answer labels and exact points. If fewer than two contributions are positive, show only the positive ones and explain that zero-point answers added no points.
- For each non-winning policy, show its score, the point gap to the winner, and the answer labels whose points favored the winner, with their exact point differences. These differences must reconcile to the displayed score gap.
- Enumerate every valid one-answer alternative from the quiz options, substitute it into the answers, and invoke the same pure scorer. Show the first smallest flip as: **“If your [question] were [option], [policy] would be recommended.”** With the proposed weights, budget → balanced is a valid one-answer flip to Comprehensive, and any non-budget priority → budget flips to Third-Party Only. Report “No single answer change flips the recommendation” only if the search finds none.
- Deterministic tie handling will be specified in the scorer, although the 100-point priority margin means valid quiz answers do not tie under this table.

## Tests to add

1. Enumerate all 256 valid answer combinations (4 vehicle ages × 4 usage choices × 4 parking choices × 4 priorities) and compare the new winner with the current rule: budget always recommends Third-Party Only; each other priority always recommends Comprehensive.
2. For every combination, assert that each policy's answer contributions sum exactly to its displayed score.
3. For every combination, assert the reported gap equals winner score minus alternative score, and the listed answer-level point advantages reconcile to that gap.
4. For every combination, assert any reported counterfactual changes exactly one valid answer and that re-running the scorer on the changed answers selects the reported different winner. Also cover the “no single change” result if one can occur under valid answers.
5. Assert explanation contribution ordering and labels/values, plus representative searched counterfactuals for budget → full protection and balanced → budget (following quiz option order).

These are planned tests only; no implementation or test execution will happen before approval.
