export function scoreIdea(idea, { budget, days, pace, interests }) {
  let score = interests.size === 0 ? 1 : interests.has(idea.category) ? 8 : 0;
  const dailyBudget = budget / days;
  score += idea.cost <= dailyBudget * 0.3
    ? 2.5
    : idea.cost <= dailyBudget * 0.55
      ? 1.1
      : -idea.cost / Math.max(25, dailyBudget);

  if (pace === "Relaxed") score += idea.effort <= 2 ? 2 : -1;
  else if (pace === "Packed") score += idea.effort >= 3 ? 1.6 : 0;
  else score += idea.effort === 3 ? 1 : 0;

  return score;
}

export function optimizeItinerary(ideas, { days, budget, pace, interests = [] }) {
  const activitiesPerDay = pace === "Relaxed" ? 2 : pace === "Packed" ? 4 : 3;
  const count = Math.min(days * activitiesPerDay, 42);
  const spendCeiling = Math.max(25, budget);
  const preferences = { budget: spendCeiling, days, pace, interests: new Set(interests) };
  const ranked = ideas
    .map((idea, order) => ({ idea, order }))
    .sort((first, second) =>
      scoreIdea(second.idea, preferences) - scoreIdea(first.idea, preferences) || first.order - second.order)
    .map(({ idea }) => idea);

  const picks = [];
  const used = new Set();
  let spent = 0;
  for (let slot = 0; slot < count; slot += 1) {
    let best;
    let bestScore = -Infinity;
    for (const idea of ranked) {
      if (used.has(idea.name)) continue;
      const remainingSlots = count - slot - 1;
      const remainingBudget = spendCeiling - spent;
      const reserve = remainingSlots * 5;
      if (idea.cost > remainingBudget - reserve && remainingBudget >= 25) continue;

      let candidateScore = scoreIdea(idea, preferences);
      if (slot > 0 && idea.category === picks[slot - 1].category) candidateScore -= 2.8;
      if (slot > 1 && idea.category === picks[slot - 2].category) candidateScore -= 1.4;
      if (candidateScore > bestScore) {
        best = idea;
        bestScore = candidateScore;
      }
    }

    if (!best) best = ranked.find((idea) => !used.has(idea.name));
    if (!best) break;
    picks.push(best);
    used.add(best.name);
    spent += best.cost;
  }

  const perDay = Math.floor(picks.length / days);
  const remainder = picks.length % days;
  let nextActivity = 0;
  const dayPlans = Array.from({ length: days }, (_, dayIndex) => {
    const countForDay = perDay + (dayIndex < remainder ? 1 : 0);
    const day = picks.slice(nextActivity, nextActivity + countForDay);
    nextActivity += countForDay;
    return day;
  });

  return { activities: picks, estimatedTotal: spent, days: dayPlans };
}

export function createItineraryText(destination, plan) {
  const lines = [
    `My ${plan.days.length}-day trip to ${destination}`,
    `Estimated activity spend: $${plan.estimatedTotal}`,
  ];

  plan.days.forEach((activities, dayIndex) => {
    activities.forEach((activity) => {
      lines.push(`Day ${dayIndex + 1} · ${activity.name} ($${activity.cost})`);
    });
  });

  return lines.join("\n");
}
