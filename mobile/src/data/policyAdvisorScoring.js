// Hand-set product rules, not learned or trained weights.
// Priority intentionally dominates the small contextual adjustments.
const POLICY_ADVISOR_WEIGHTS = {
  'Comprehensive': {
    priority: {
      protection: { points: 100, rationale: 'Own-damage and liability cover fits a request for broad protection.' },
      budget: { points: 0, rationale: 'A strict cost preference favors the legal-minimum option.' },
      balanced: { points: 100, rationale: 'Comprehensive combines own-damage and third-party cover.' },
      repairs: { points: 100, rationale: 'Own-damage cover and repair add-ons fit a request for repair support.' },
    },
    vehicleAge: {
      new: { points: 4, rationale: "Own-damage cover can protect a newer vehicle's value." },
      '1-3': { points: 3, rationale: 'Own-damage cover can protect a relatively new vehicle.' },
      '3-5': { points: 1, rationale: 'Some own-damage value may still merit cover.' },
      '5+': { points: 0, rationale: 'Lower vehicle value may reduce the relative appeal of own-damage cover.' },
    },
    usage: {
      daily: { points: 2, rationale: 'Frequent driving creates more opportunities for own damage.' },
      occasional: { points: 0, rationale: 'Less road exposure gives no additional own-damage points.' },
      highway: { points: 3, rationale: 'Frequent long-distance driving increases own-damage exposure.' },
      parked: { points: 0, rationale: 'Limited driving gives no additional own-damage points.' },
    },
    parking: {
      garage: { points: 0, rationale: 'Secure covered parking adds no extra exposure points.' },
      basement: { points: 1, rationale: 'Shared parking can add some exposure to the insured vehicle.' },
      street: { points: 3, rationale: 'Exposed parking can increase risk to the insured vehicle.' },
      office: { points: 2, rationale: 'Work parking can leave the insured vehicle exposed.' },
    },
  },
  'Third-Party Only': {
    priority: {
      protection: { points: 0, rationale: 'Liability-only cover does not meet a request for broad protection.' },
      budget: { points: 100, rationale: 'Liability-only cover is the lower-cost legal-minimum option.' },
      balanced: { points: 0, rationale: 'Liability-only omits own-damage cover requested by a balanced choice.' },
      repairs: { points: 0, rationale: 'Liability-only does not cover repairs to the insured vehicle.' },
    },
    vehicleAge: {
      new: { points: 0, rationale: "Liability-only leaves the newer vehicle's own damage uncovered." },
      '1-3': { points: 0, rationale: "Liability-only leaves the vehicle's own damage uncovered." },
      '3-5': { points: 1, rationale: 'An owner may weigh liability cover as the vehicle ages.' },
      '5+': { points: 3, rationale: 'An owner may prioritize liability cover for an older vehicle.' },
    },
    usage: {
      daily: { points: 1, rationale: 'Frequent road use creates more liability exposure.' },
      occasional: { points: 0, rationale: 'Less road exposure gives no additional liability points.' },
      highway: { points: 2, rationale: 'Frequent long-distance driving increases liability exposure.' },
      parked: { points: 0, rationale: 'Limited driving gives no additional liability points.' },
    },
    parking: {
      garage: { points: 0, rationale: 'Parking location does not change liability protection.' },
      basement: { points: 0, rationale: 'Parking location does not change liability protection.' },
      street: { points: 0, rationale: 'Parking location does not change liability protection.' },
      office: { points: 0, rationale: 'Parking location does not change liability protection.' },
    },
  },
};

const POLICIES = ['Comprehensive', 'Third-Party Only'];
const QUESTION_LABELS = {
  priority: 'priority',
  vehicleAge: 'vehicle age',
  usage: 'usage',
  parking: 'parking',
};

function scorePolicyAdvisor(answers, steps) {
  const scores = {};
  const contributions = {};

  POLICIES.forEach((policy) => {
    contributions[policy] = steps.map((step) => {
      const value = answers[step.key];
      const points = POLICY_ADVISOR_WEIGHTS[policy][step.key][value].points;
      const option = step.options.find((item) => item.value === value);
      return {
        key: step.key,
        label: QUESTION_LABELS[step.key] || step.question.replace('?', ''),
        answer: option ? option.label : value,
        points,
      };
    });
    scores[policy] = contributions[policy].reduce((total, item) => total + item.points, 0);
  });

  // A tie favors Comprehensive; valid quiz answers do not tie with these weights.
  const winner = scores.Comprehensive >= scores['Third-Party Only']
    ? 'Comprehensive'
    : 'Third-Party Only';
  const alternative = POLICIES.find((policy) => policy !== winner);
  const topContributions = contributions[winner]
    .filter((item) => item.points > 0)
    .sort((left, right) => right.points - left.points)
    .slice(0, 3);
  const pointGap = scores[winner] - scores[alternative];
  const answerEffects = contributions[winner].map((item, index) => ({
    key: item.key,
    answer: item.answer,
    label: item.label,
    points: item.points - contributions[alternative][index].points,
  })).filter((item) => item.points !== 0);
  const winnerAdvantages = answerEffects.filter((item) => item.points > 0);

  let counterfactual = null;
  for (const step of steps) {
    for (const option of step.options) {
      if (option.value === answers[step.key]) continue;
      const changedAnswers = { ...answers, [step.key]: option.value };
      const changedWinner = scorePolicyAdvisorWinner(changedAnswers, steps);
      if (changedWinner !== winner) {
        counterfactual = {
          key: step.key,
          label: QUESTION_LABELS[step.key] || step.question.replace('?', ''),
          answer: option.label,
          policy: changedWinner,
        };
        break;
      }
    }
    if (counterfactual) break;
  }

  return {
    winner,
    scores,
    contributions,
    topContributions,
    alternative,
    pointGap,
    answerEffects,
    winnerAdvantages,
    counterfactual,
  };
}

function scorePolicyAdvisorWinner(answers, steps) {
  const scores = Object.fromEntries(POLICIES.map((policy) => [
    policy,
    steps.reduce((total, step) => (
      total + POLICY_ADVISOR_WEIGHTS[policy][step.key][answers[step.key]].points
    ), 0),
  ]));
  return scores.Comprehensive >= scores['Third-Party Only']
    ? 'Comprehensive'
    : 'Third-Party Only';
}

module.exports = { POLICY_ADVISOR_WEIGHTS, scorePolicyAdvisor };
