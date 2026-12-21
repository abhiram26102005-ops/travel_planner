export function toTripDocument(trip) {
  if (!trip || typeof trip.destination !== "string" || !trip.destination.trim()) {
    throw new Error("A destination is required to save a trip.");
  }
  if (!Number.isInteger(trip.days) || trip.days < 1 || trip.days > 14) {
    throw new Error("Trip length must be between 1 and 14 days.");
  }
  if (!Number.isInteger(trip.budget) || trip.budget < 25 || trip.budget > 100000) {
    throw new Error("Enter a budget from $25 to $100,000.");
  }
  if (!["Relaxed", "Balanced", "Packed"].includes(trip.pace)) {
    throw new Error("Choose a valid travel pace.");
  }
  if (!Number.isInteger(trip.estimatedTotal) || trip.estimatedTotal < 0) {
    throw new Error("The itinerary has an invalid estimated cost.");
  }
  if (!Array.isArray(trip.interests) || trip.interests.length > 6) {
    throw new Error("The itinerary has invalid interests.");
  }
  if (!Array.isArray(trip.plan?.days) || trip.plan.days.length !== trip.days) {
    throw new Error("The itinerary does not match the trip length.");
  }

  return {
    destination: trip.destination.trim(),
    days: trip.days,
    budget: trip.budget,
    pace: trip.pace,
    interests: [...trip.interests],
    estimatedTotal: trip.estimatedTotal,
    itinerary: trip.plan.days.map((day) => day.map((activity) => ({ ...activity }))),
    tripDate: trip.tripDate || "",
    status: "planned",
  };
}

export function isPastTrip(trip, now = new Date()) {
  if (trip.status === "completed") return true;
  if (!trip.tripDate || !Number.isInteger(trip.days)) return false;

  const endDate = new Date(`${trip.tripDate}T00:00:00`);
  if (Number.isNaN(endDate.getTime())) return false;
  endDate.setDate(endDate.getDate() + trip.days);

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return endDate <= today;
}

export function formatTripDate(tripDate) {
  if (!tripDate) return "Dates flexible";
  const date = new Date(`${tripDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Dates flexible";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

export function legacySavedTripToDocument(saved, activities) {
  const days = Number(saved?.days);
  if (!Number.isInteger(days) || days < 1 || days > 14) {
    throw new Error("The previous saved trip has an invalid trip length.");
  }

  const dayPlans = Array.from({ length: days }, () => []);
  let restoredCount = 0;
  for (const line of String(saved.itinerary || "").split(/\r?\n/)) {
    const match = line.match(/^Day (\d+) · (.+) \(\$(\d+)\)$/);
    if (!match) continue;
    const dayIndex = Number(match[1]) - 1;
    const activity = activities.find((idea) => idea.name === match[2] && idea.cost === Number(match[3]));
    if (!activity || !dayPlans[dayIndex]) {
      throw new Error("A saved activity could not be matched to the catalog.");
    }
    dayPlans[dayIndex].push(activity);
    restoredCount += 1;
  }
  if (!restoredCount) throw new Error("The previous itinerary has no activities to import.");

  const estimatedTotal = Number(saved.estimatedTotal);
  const plan = {
    days: dayPlans,
    activities: dayPlans.flat(),
    estimatedTotal,
  };
  return toTripDocument({
    destination: saved.destination,
    days,
    budget: Number(saved.budget),
    pace: saved.pace,
    interests: Array.isArray(saved.interests) ? saved.interests : [],
    estimatedTotal,
    tripDate: "",
    plan,
  });
}
