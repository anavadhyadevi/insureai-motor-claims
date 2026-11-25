import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { POLICY_ADVISOR_WEIGHTS, scorePolicyAdvisor } = require('../policyAdvisorScoring.js');

const steps = [
  {
    question: 'How old is your vehicle?',
    key: 'vehicleAge',
    options: [
      { label: 'Brand new', value: 'new' },
      { label: '1 to 3 years', value: '1-3' },
      { label: '3 to 5 years', value: '3-5' },
      { label: 'Over 5 years', value: '5+' },
    ],
  },
  {
    question: 'How do you use your car?',
    key: 'usage',
    options: [
      { label: 'Daily commute', value: 'daily' },
      { label: 'Occasional drives', value: 'occasional' },
      { label: 'Long highway trips', value: 'highway' },
      { label: 'Mostly parked', value: 'parked' },
    ],
  },
  {
    question: 'Where is your car usually parked?',
    key: 'parking',
    options: [
      { label: 'Private garage', value: 'garage' },
      { label: 'Apartment basement', value: 'basement' },
      { label: 'Open street', value: 'street' },
      { label: 'Office parking', value: 'office' },
    ],
  },
  {
    question: 'What matters most to you?',
    key: 'priority',
    options: [
      { label: 'Full protection', value: 'protection' },
      { label: 'Budget friendly', value: 'budget' },
      { label: 'Balanced', value: 'balanced' },
      { label: 'Worry-free repairs', value: 'repairs' },
    ],
  },
];

function allAnswers() {
  return steps.reduce((combinations, step) => combinations.flatMap((answers) => (
    step.options.map((option) => ({ ...answers, [step.key]: option.value }))
  )), [{}]);
}

function winnerFor(answers) {
  const scores = Object.fromEntries(Object.keys(POLICY_ADVISOR_WEIGHTS).map((policy) => [
    policy,
    steps.reduce((sum, step) => sum + POLICY_ADVISOR_WEIGHTS[policy][step.key][answers[step.key]].points, 0),
  ]));
  return scores.Comprehensive >= scores['Third-Party Only']
    ? 'Comprehensive'
    : 'Third-Party Only';
}

test('all valid answer combinations retain the current priority-based winner', () => {
  for (const answers of allAnswers()) {
    const expected = answers.priority === 'budget' ? 'Third-Party Only' : 'Comprehensive';
    assert.equal(scorePolicyAdvisor(answers, steps).winner, expected);
  }
});

test('contributions sum to each score and answer advantages reconcile to the gap', () => {
  for (const answers of allAnswers()) {
    const result = scorePolicyAdvisor(answers, steps);
    for (const policy of Object.keys(POLICY_ADVISOR_WEIGHTS)) {
      const sum = result.contributions[policy].reduce((total, item) => total + item.points, 0);
      assert.equal(sum, result.scores[policy]);
    }
    const winnerSum = result.contributions[result.winner].reduce((total, item) => total + item.points, 0);
    const alternativeSum = result.contributions[result.alternative].reduce((total, item) => total + item.points, 0);
    assert.equal(winnerSum - alternativeSum, result.pointGap);
    assert.equal(result.answerEffects.reduce((total, item) => total + item.points, 0), result.pointGap);
    assert.ok(result.topContributions.length <= 3);
    assert.deepEqual(
      result.topContributions.map((item) => item.points),
      [...result.topContributions.map((item) => item.points)].sort((a, b) => b - a),
    );
  }
});

test('every reported counterfactual changes one valid answer and really flips the winner', () => {
  for (const answers of allAnswers()) {
    const result = scorePolicyAdvisor(answers, steps);
    assert.ok(result.counterfactual, 'each valid answer set has a one-answer flip');
    const changed = { ...answers, [result.counterfactual.key]: steps
      .find((step) => step.key === result.counterfactual.key).options
      .find((option) => option.label === result.counterfactual.answer).value };
    const changedKeys = Object.keys(answers).filter((key) => answers[key] !== changed[key]);
    assert.deepEqual(changedKeys, [result.counterfactual.key]);
    assert.equal(winnerFor(changed), result.counterfactual.policy);
    assert.notEqual(result.counterfactual.policy, result.winner);
  }
});

test('counterfactual searches produce readable budget and balanced flips', () => {
  const base = { vehicleAge: '3-5', usage: 'occasional', parking: 'garage' };
  const budgetResult = scorePolicyAdvisor({ ...base, priority: 'budget' }, steps);
  assert.deepEqual(budgetResult.counterfactual, {
    key: 'priority', label: 'priority', answer: 'Full protection', policy: 'Comprehensive',
  });
  const balancedResult = scorePolicyAdvisor({ ...base, priority: 'balanced' }, steps);
  assert.deepEqual(balancedResult.counterfactual, {
    key: 'priority', label: 'priority', answer: 'Budget friendly', policy: 'Third-Party Only',
  });
});

test('contribution explanations use short question labels', () => {
  const result = scorePolicyAdvisor({ vehicleAge: '1-3', usage: 'daily', parking: 'street', priority: 'balanced' }, steps);
  assert.deepEqual(result.contributions.Comprehensive.map((item) => item.label), [
    'vehicle age', 'usage', 'parking', 'priority',
  ]);
});

test('answers with equal points for both policies are not listed as helping the winner', () => {
  const result = scorePolicyAdvisor({ vehicleAge: '3-5', usage: 'occasional', parking: 'basement', priority: 'balanced' }, steps);
  const ageContributions = result.contributions[result.winner].find((item) => item.key === 'vehicleAge');
  const runnerUpAge = result.contributions[result.alternative].find((item) => item.key === 'vehicleAge');

  assert.equal(ageContributions.points, runnerUpAge.points);
  assert.ok(result.answerEffects.some((item) => item.key === 'vehicleAge' && item.points === 0) === false);
  assert.equal(result.winnerAdvantages.some((item) => item.key === 'vehicleAge'), false);
});
