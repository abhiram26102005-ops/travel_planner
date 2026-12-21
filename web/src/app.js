import { createItineraryText, optimizeItinerary } from "../planner.js";

const STORAGE_KEY = "wayfarer.savedTrip";
const INTERESTS = ["Nature", "Food", "Culture", "Adventure", "Shopping", "Relaxation"];
const plannerForm = document.querySelector("#planner-form");
const results = document.querySelector("#results");
const savedSection = document.querySelector("#saved-section");
const savedCard = document.querySelector("#saved-card");
const toast = document.querySelector("#toast");
const selectedInterests = new Set();
let activities = [];
let selectedPace = "Balanced";
let currentTrip = null;
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3400);
}

function makeElement(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
}

function renderInterests() {
  const container = document.querySelector("#interest-options");
  for (const interest of INTERESTS) {
    const button = makeElement("button", "interest-chip", interest);
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      if (selectedInterests.has(interest)) {
        selectedInterests.delete(interest);
      } else {
        selectedInterests.add(interest);
      }
      const selected = selectedInterests.has(interest);
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    container.append(button);
  }
}

function renderSavedTrip() {
  let saved;
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (!value) {
      savedSection.hidden = true;
      return;
    }
    saved = JSON.parse(value);
  } catch (error) {
    showToast("Couldn't read your saved trip. Try clearing this site's saved data.");
    throw new Error("Unable to read the saved trip from local storage", { cause: error });
  }

  if (!saved || typeof saved.destination !== "string" || !Number.isInteger(saved.days)) {
    throw new Error("The saved trip has an unexpected format");
  }

  savedCard.replaceChildren();
  const details = makeElement("div");
  details.append(
    makeElement("h3", "", saved.destination),
    makeElement("p", "", `${saved.days} ${saved.days === 1 ? "day" : "days"} · ${saved.pace} pace · $${saved.estimatedTotal} estimated activities`),
  );
  const openButton = makeElement("button", "action-button", "Open trip");
  openButton.type = "button";
  openButton.addEventListener("click", () => {
    document.querySelector("#destination").value = saved.destination;
    document.querySelector("#days").value = String(saved.days);
    document.querySelector("#budget").value = String(saved.budget);
    setPace(saved.pace);
    selectedInterests.clear();
    for (const interest of saved.interests) selectedInterests.add(interest);
    for (const button of document.querySelectorAll(".interest-chip")) {
      const selected = selectedInterests.has(button.textContent);
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
    plannerForm.requestSubmit();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  savedCard.append(details, openButton);
  savedSection.hidden = false;
}

function setPace(pace) {
  selectedPace = pace;
  for (const button of document.querySelectorAll(".pace-option")) {
    const selected = button.dataset.pace === pace;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
}

function personalizationNote(trip) {
  const match = trip.interests.length ? trip.interests.join(", ") : "a mix of local experiences";
  const budgetNote = trip.estimatedTotal <= trip.budget
    ? `Activity estimates fit within your $${trip.budget} budget.`
    : `A few ideas may stretch your $${trip.budget} activity budget.`;
  return `Balanced around ${match} and your ${trip.pace.toLowerCase()} pace. ${budgetNote} Costs are rough USD estimates; confirm local prices and opening times.`;
}

function renderPlan(trip) {
  results.replaceChildren();

  const heading = makeElement("div", "results-heading");
  heading.append(
    makeElement("p", "eyebrow", "A LITTLE INSPIRATION FOR"),
    makeElement("h2", "", trip.destination),
    makeElement(
      "p",
      "results-summary",
      `${trip.days} ${trip.days === 1 ? "day" : "days"} · ${trip.pace.toLowerCase()} pace · $${trip.estimatedTotal} estimated activity spend`,
    ),
  );

  const note = makeElement("article", "personalized-note");
  note.append(
    makeElement("p", "eyebrow", "PERSONALIZED FOR YOU"),
    makeElement("p", "", personalizationNote(trip)),
  );

  const dayGrid = makeElement("div", "results-layout");
  trip.plan.days.forEach((dayActivities, dayIndex) => {
    const card = makeElement("article", "day-card");
    card.append(makeElement("h3", "", `DAY ${String(dayIndex + 1).padStart(2, "0")}`));
    dayActivities.forEach((activity, slot) => {
      const row = makeElement("div", "activity");
      row.append(makeElement("span", "activity-emoji", activity.emoji));

      const copy = makeElement("div", "activity-copy");
      const time = ["MORNING", "AFTERNOON", "EVENING", "FLEX TIME"][Math.min(slot, 3)];
      copy.append(
        makeElement("h4", "", activity.name),
        makeElement("p", "", activity.description),
        makeElement("span", "activity-meta", `${time} · ${activity.category.toUpperCase()} · ~$${activity.cost}`),
      );

      const mapLink = makeElement("a", "map-link", "↗");
      mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${activity.name} in ${trip.destination}`)}`;
      mapLink.target = "_blank";
      mapLink.rel = "noopener noreferrer";
      mapLink.setAttribute("aria-label", `Find ${activity.name} in ${trip.destination} on Google Maps`);
      row.append(copy, mapLink);
      card.append(row);
    });
    dayGrid.append(card);
  });

  const actions = makeElement("div", "action-row");
  const saveButton = makeElement("button", "action-button", "♡  Save trip");
  saveButton.type = "button";
  saveButton.addEventListener("click", saveTrip);
  const shareButton = makeElement("button", "action-button", "↗  Share itinerary");
  shareButton.type = "button";
  shareButton.addEventListener("click", shareTrip);
  actions.append(saveButton, shareButton);

  results.append(heading, note, dayGrid, actions);
  results.hidden = false;
}

function saveTrip() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      destination: currentTrip.destination,
      days: currentTrip.days,
      budget: currentTrip.budget,
      pace: currentTrip.pace,
      interests: currentTrip.interests,
      estimatedTotal: currentTrip.estimatedTotal,
      itinerary: createItineraryText(currentTrip.destination, currentTrip.plan),
    }));
    renderSavedTrip();
    showToast("Trip saved on this device.");
  } catch (error) {
    showToast("Couldn't save this trip. Check your browser storage settings.");
    console.error("Unable to save itinerary", error);
  }
}

async function shareTrip() {
  const text = createItineraryText(currentTrip.destination, currentTrip.plan);
  try {
    if (navigator.share) {
      await navigator.share({ title: `My trip to ${currentTrip.destination}`, text });
      return;
    }
    if (!navigator.clipboard) throw new Error("Clipboard access is unavailable in this browser");
    await navigator.clipboard.writeText(text);
    showToast("Itinerary copied to your clipboard.");
  } catch (error) {
    if (error.name === "AbortError") return;
    showToast("Couldn't share the itinerary. Try copying it from your browser.");
    console.error("Unable to share itinerary", error);
  }
}

function buildTrip(form) {
  const destination = String(form.get("destination")).trim();
  const days = Number(form.get("days"));
  const budget = Number(form.get("budget"));
  if (!destination) throw new Error("Enter a destination to build an itinerary.");
  if (!Number.isInteger(days) || days < 1 || days > 14) throw new Error("Choose a trip length from 1 to 14 days.");
  if (!Number.isInteger(budget) || budget < 25 || budget > 100000) throw new Error("Enter an activity budget from $25 to $100,000.");

  const interests = [...selectedInterests];
  const plan = optimizeItinerary(activities, { days, budget, pace: selectedPace, interests });
  return { destination, days, budget, pace: selectedPace, interests, plan, estimatedTotal: plan.estimatedTotal };
}

for (const button of document.querySelectorAll(".pace-option")) {
  button.addEventListener("click", () => setPace(button.dataset.pace));
}

plannerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!plannerForm.reportValidity()) return;
  try {
    currentTrip = buildTrip(new FormData(plannerForm));
    renderPlan(currentTrip);
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    showToast(error.message || "Couldn't build this itinerary.");
    console.error("Unable to generate itinerary", error);
  }
});

document.querySelector("#clear-saved").addEventListener("click", () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    renderSavedTrip();
    showToast("Saved trip removed from this device.");
  } catch (error) {
    showToast("Couldn't clear your saved trip.");
    console.error("Unable to clear saved itinerary", error);
  }
});

async function start() {
  renderInterests();
  try {
    const response = await fetch("/shared/activities.json");
    if (!response.ok) throw new Error(`Activity catalog request failed (${response.status})`);
    activities = await response.json();
    if (!Array.isArray(activities) || activities.length === 0) {
      throw new Error("The shared activity catalog is empty or invalid");
    }
  } catch (error) {
    plannerForm.querySelector('button[type="submit"]').disabled = true;
    showToast("Couldn't load trip ideas. Refresh the page to try again.");
    console.error("Unable to load the shared activity catalog", error);
    return;
  }
  try {
    renderSavedTrip();
  } catch (error) {
    showToast("Couldn't restore your saved trip. Your new trip ideas are still available.");
    console.error("Unable to restore the saved trip", error);
  }
}

start();
