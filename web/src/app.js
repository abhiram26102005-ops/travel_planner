import { INTERESTS } from "./interests.js";
import { createWorkspace } from "./workspace.js";
import { createItineraryText, optimizeItinerary } from "../planner.js";
import {
  formatTripDate,
  isPastTrip,
  legacySavedTripToDocument,
  toTripDocument,
} from "./trip-utils.js";

const LEGACY_TRIP_KEY = "wayfarer.savedTrip";
const plannerForm = document.querySelector("#planner-form");
const plannerSection = document.querySelector("#planner-section");
const results = document.querySelector("#results");
const authForm = document.querySelector("#auth-form");
const authMessage = document.querySelector("#auth-message");
const tripList = document.querySelector("#trip-list");
const tripsSection = document.querySelector("#trips-section");
const toast = document.querySelector("#toast");
const selectedInterests = new Set();
let activities = [];
let selectedPace = "Balanced";
let selectedTripFilter = "upcoming";
let currentTrip = null;
let currentUser = null;
let userTrips = [];
let authMode = "sign-in";
let toastTimer;
let firebaseAuth;
let firebaseFirestore;
let firebaseServices;
let tripsUnsubscribe;
const workspace = createWorkspace({ makeElement, showToast });

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3600);
}

function makeElement(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
}

function setAuthMessage(message, isError = false) {
  authMessage.textContent = message;
  authMessage.classList.toggle("is-error", isError);
}

function authErrorMessage(error) {
  const messages = {
    "auth/email-already-in-use": "That email already has an account. Sign in instead.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/network-request-failed": "Couldn't reach Firebase. Check your internet connection and try again.",
    "auth/operation-not-allowed": "Email/password sign-in is disabled. Enable it in Firebase Authentication settings.",
    "auth/too-many-requests": "Too many attempts. Wait a little and try again.",
    "auth/weak-password": "Choose a stronger password with at least 6 characters.",
    "auth/user-disabled": "This account is disabled. Contact the project administrator.",
    "auth/user-not-found": "No account uses that email. Create an account first.",
    "permission-denied": "Firestore denied access. Check that the Firestore database and user-scoped rules are deployed.",
    "unavailable": "Firestore is temporarily unavailable. Check your internet connection and try again.",
  };
  return messages[error.code] || "Couldn't complete that request. Please try again.";
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignUp = mode === "sign-up";
  document.querySelector("#auth-title").textContent = isSignUp ? "Create your travel account" : "Sign in to use Wayfarer";
  document.querySelector("#auth-description").textContent = isSignUp
    ? "Create one account to open Wayfarer on the website and Android app."
    : "Sign in to open the planner and travel journal on both platforms.";
  document.querySelector("#auth-submit").textContent = isSignUp ? "Create account" : "Sign in";
  document.querySelector("#auth-mode-toggle").textContent = isSignUp ? "Already have an account? Sign in" : "Create account";
  document.querySelector("#password").autocomplete = isSignUp ? "new-password" : "current-password";
  document.querySelector("#password-reset").hidden = isSignUp;
  setAuthMessage("");
}

async function submitAuth(event) {
  event.preventDefault();
  if (!authForm.reportValidity()) return;

  const email = document.querySelector("#email").value.trim();
  const password = document.querySelector("#password").value;
  document.querySelector("#auth-submit").disabled = true;
  setAuthMessage(authMode === "sign-up" ? "Creating your account…" : "Signing in…");

  try {
    if (authMode === "sign-up") {
      await firebaseAuth.createUserWithEmailAndPassword(firebaseServices.auth, email, password);
    } else {
      await firebaseAuth.signInWithEmailAndPassword(firebaseServices.auth, email, password);
    }
    authForm.reset();
    setAuthMode("sign-in");
    setAuthMessage("You're signed in. Your trips will sync to this account.");
  } catch (error) {
    setAuthMessage(authErrorMessage(error), true);
    console.error("Firebase authentication failed", error);
  } finally {
    document.querySelector("#auth-submit").disabled = false;
  }
}

async function sendPasswordReset() {
  const email = document.querySelector("#email").value.trim();
  if (!email || !document.querySelector("#email").reportValidity()) {
    document.querySelector("#email").focus();
    return;
  }
  try {
    await firebaseAuth.sendPasswordResetEmail(firebaseServices.auth, email);
    setAuthMessage("If an account exists for that email, a password reset link is on its way.");
  } catch (error) {
    setAuthMessage(authErrorMessage(error), true);
    console.error("Firebase password reset failed", error);
  }
}

function updateAuthUi(user) {
  currentUser = user;
  const signedIn = Boolean(user);
  document.querySelector("#app-shell").classList.toggle("auth-required", !signedIn);
  authForm.hidden = signedIn;
  document.querySelector("#signed-in-panel").hidden = !signedIn;
  selectPage("home");
  workspace.connect(user, firebaseFirestore, firebaseServices.db, activities, INTERESTS);
  if (!signedIn) {
    results.hidden = true;
    results.replaceChildren();
    currentTrip = null;
  }
  const saveButton = results.querySelector(".action-row .action-button");
  if (saveButton) {
    saveButton.textContent = signedIn ? "♡  Save trip" : "♡  Sign in to save";
    saveButton.title = signedIn ? "Save this trip to your account" : "Sign in to save and sync trips";
  }

  if (signedIn) {
    document.querySelector("#account-email").textContent = user.email || "Signed in";
    setAuthMessage("");
    refreshTrips();
    migrateLegacyTrip(user);
  } else {
    if (tripsUnsubscribe) tripsUnsubscribe();
    tripsUnsubscribe = undefined;
    userTrips = [];
    tripList.replaceChildren();
    plannerForm.reset();
    setPace("Balanced");
    setInterests([]);
    setAuthMessage("Sign in to open the planner and your saved trips.");
  }
}

async function migrateLegacyTrip(user) {
  let saved;
  try {
    const value = localStorage.getItem(LEGACY_TRIP_KEY);
    if (!value) return;
    saved = JSON.parse(value);
  } catch (error) {
    showToast("Couldn't read your previous saved trip. It remains on this device.");
    console.error("Unable to read the legacy saved trip", error);
    return;
  }

  try {
    const trip = legacySavedTripToDocument(saved, activities);
    const tripRef = firebaseFirestore.doc(firebaseServices.db, "users", user.uid, "trips", "legacy-import");
    const existing = await firebaseFirestore.getDoc(tripRef);
    if (!existing.exists()) {
      await firebaseFirestore.setDoc(tripRef, {
        ...trip,
        createdAt: firebaseFirestore.serverTimestamp(),
        updatedAt: firebaseFirestore.serverTimestamp(),
      });
    }
    localStorage.removeItem(LEGACY_TRIP_KEY);
    showToast("Your previous saved trip is now in your synced travel journal.");
  } catch (error) {
    showToast("Couldn't import your previous trip. It remains saved on this device.");
    console.error("Unable to migrate the legacy saved trip", error);
  }
}

function refreshTrips() {
  if (!currentUser || !firebaseFirestore || !firebaseServices) return;
  if (tripsUnsubscribe) tripsUnsubscribe();
  const requestedUid = currentUser.uid;
  tripList.replaceChildren(makeElement("p", "trip-loading", "Loading your travel journal…"));

  const tripsQuery = firebaseFirestore.query(
    firebaseFirestore.collection(firebaseServices.db, "users", requestedUid, "trips"),
    firebaseFirestore.orderBy("updatedAt", "desc"),
  );
  tripsUnsubscribe = firebaseFirestore.onSnapshot(
    tripsQuery,
    (snapshot) => {
      if (currentUser?.uid !== requestedUid) return;
      userTrips = snapshot.docs.map((tripDocument) => ({
        id: tripDocument.id,
        ...tripDocument.data(),
      }));
      renderTrips();
    },
    (error) => {
      if (currentUser?.uid !== requestedUid) return;
      tripList.replaceChildren(makeElement("p", "trip-loading", authErrorMessage(error)));
      setAuthMessage(authErrorMessage(error), true);
      console.error("Couldn't load Firebase trips", error);
    },
  );
}

function renderTrips() {
  const pastTab = document.querySelector("#past-tab");
  const upcomingTab = document.querySelector("#upcoming-tab");
  const showPast = selectedTripFilter === "past";
  pastTab.classList.toggle("is-selected", showPast);
  pastTab.setAttribute("aria-selected", String(showPast));
  upcomingTab.classList.toggle("is-selected", !showPast);
  upcomingTab.setAttribute("aria-selected", String(!showPast));

  tripList.replaceChildren();
  const filteredTrips = userTrips.filter((trip) => isPastTrip(trip) === showPast);

  for (const trip of filteredTrips) {
    const card = makeElement("article", "trip-card");
    const heading = makeElement("div", "trip-card-heading");
    const details = makeElement("div");
    details.append(
      makeElement("h3", "", trip.destination),
      makeElement("p", "", `${trip.days} ${trip.days === 1 ? "day" : "days"} · ${formatTripDate(trip.tripDate)}`),
    );
    const status = makeElement("span", `trip-status${showPast ? " is-past" : ""}`, showPast ? "PAST" : "SAVED");
    heading.append(details, status);

    const activityNames = (trip.itinerary || [])
      .flat()
      .slice(0, 3)
      .map((activity) => activity.name);
    const summary = makeElement(
      "p",
      "trip-card-summary",
      `${trip.pace} pace · $${trip.estimatedTotal} estimated${activityNames.length ? ` · ${activityNames.join(" · ")}` : ""}`,
    );
    const actions = makeElement("div", "trip-card-actions");

    const openButton = makeElement("button", "action-button", "View itinerary");
    openButton.type = "button";
    openButton.addEventListener("click", () => openTrip(trip));
    actions.append(openButton);

    if (!showPast) {
      const completeButton = makeElement("button", "action-button", "Mark completed");
      completeButton.type = "button";
      completeButton.addEventListener("click", () => updateTrip(trip.id, { status: "completed" }));
      actions.append(completeButton);
    }

    const deleteButton = makeElement("button", "action-button", "Delete");
    deleteButton.type = "button";
    deleteButton.addEventListener("click", () => deleteTrip(trip));
    actions.append(deleteButton);
    card.append(heading, summary, actions);
    tripList.append(card);
  }
}

function openTrip(trip) {
  selectPage("home");
  const storedDays = Array.isArray(trip.itinerary) ? trip.itinerary : [];
  currentTrip = {
    destination: trip.destination,
    days: trip.days,
    budget: trip.budget,
    pace: trip.pace,
    tripDate: trip.tripDate || "",
    interests: trip.interests || [],
    plan: { days: storedDays, activities: storedDays.flat(), estimatedTotal: trip.estimatedTotal },
    estimatedTotal: trip.estimatedTotal,
  };
  document.querySelector("#destination").value = trip.destination;
  document.querySelector("#days").value = String(trip.days);
  document.querySelector("#budget").value = String(trip.budget);
  document.querySelector("#trip-date").value = trip.tripDate || "";
  setPace(trip.pace);
  setInterests(trip.interests || []);
  renderPlan(currentTrip);
  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

function setInterests(interests) {
  selectedInterests.clear();
  interests.forEach((interest) => selectedInterests.add(interest));
  for (const button of document.querySelectorAll(".interest-chip")) {
    const selected = selectedInterests.has(button.textContent);
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
}

async function updateTrip(tripId, updates) {
  if (!currentUser) return;
  try {
    await firebaseFirestore.updateDoc(
      firebaseFirestore.doc(firebaseServices.db, "users", currentUser.uid, "trips", tripId),
      {
      ...updates,
        updatedAt: firebaseFirestore.serverTimestamp(),
      },
    );
    showToast(updates.status === "completed" ? "Trip moved to your past trips." : "Trip updated.");
  } catch (error) {
    setAuthMessage(authErrorMessage(error), true);
    showToast(authErrorMessage(error));
    console.error("Couldn't update the saved trip", error);
  }
}

async function deleteTrip(trip) {
  if (!currentUser || !window.confirm(`Delete your trip to ${trip.destination}? This cannot be undone.`)) return;
  try {
    await firebaseFirestore.deleteDoc(
      firebaseFirestore.doc(firebaseServices.db, "users", currentUser.uid, "trips", trip.id),
    );
    showToast("Trip deleted from your travel journal.");
  } catch (error) {
    setAuthMessage(authErrorMessage(error), true);
    showToast(authErrorMessage(error));
    console.error("Couldn't delete the saved trip", error);
  }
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
      if (!navigator.userAgent.includes("; wv")) {
        mapLink.target = "_blank";
        mapLink.rel = "noopener noreferrer";
      }
      mapLink.setAttribute("aria-label", `Find ${activity.name} in ${trip.destination} on Google Maps`);
      const place = { name: activity.name, destination: trip.destination, category: activity.category };
      const placeActions = makeElement("div", "itinerary-place-actions");
      placeActions.append(mapLink, workspace.bookmark(place, true));
      row.append(copy, placeActions);
      card.append(row);
    });
    dayGrid.append(card);
  });

  const actions = makeElement("div", "action-row");
  const saveButton = makeElement("button", "action-button", "♡  Save trip");
  saveButton.type = "button";
  saveButton.title = currentUser ? "Save this trip to your account" : "Sign in to save and sync trips";
  saveButton.addEventListener("click", saveTrip);
  const shareButton = makeElement("button", "action-button", "↗  Share itinerary");
  shareButton.type = "button";
  shareButton.addEventListener("click", shareTrip);
  actions.append(saveButton, shareButton);

  const placesSection = makeElement("section", "workspace-panel");
  const placesHeading = makeElement("div", "workspace-heading");
  placesHeading.append(makeElement("h2", "", `Places to visit in ${trip.destination}`));
  const placesStatus = makeElement("p", "workspace-status", "Finding named places?");
  placesStatus.setAttribute("role", "status");
  const placesList = makeElement("div", "places-grid");
  placesSection.append(placesHeading, placesStatus, placesList);
  results.append(heading, placesSection, note, dayGrid, actions);
  workspace.showTripPlaces(trip, placesList, placesStatus);
  results.hidden = false;
}

async function saveTrip() {
  if (!currentUser) {
    showToast("Sign in above to save and sync trips across the website and app.");
    document.querySelector("#email").focus();
    return;
  }

  try {
    const collectionRef = firebaseFirestore.collection(
      firebaseServices.db,
      "users",
      currentUser.uid,
      "trips",
    );
    const trip = toTripDocument(currentTrip);
    await firebaseFirestore.addDoc(collectionRef, {
      ...trip,
      createdAt: firebaseFirestore.serverTimestamp(),
      updatedAt: firebaseFirestore.serverTimestamp(),
    });
    showToast("Trip saved to your Wayfarer account and ready on your other devices.");
  } catch (error) {
    setAuthMessage(authErrorMessage(error), true);
    showToast(authErrorMessage(error));
    console.error("Couldn't save the trip to Firestore", error);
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
  const tripDate = String(form.get("tripDate") || "");
  if (!destination) throw new Error("Enter a destination to build an itinerary.");
  if (!Number.isInteger(days) || days < 1 || days > 14) throw new Error("Choose a trip length from 1 to 14 days.");
  if (!Number.isInteger(budget) || budget < 25 || budget > 100000) throw new Error("Enter an activity budget from $25 to $100,000.");

  const interests = [...selectedInterests];
  const plan = optimizeItinerary(activities, { days, budget, pace: selectedPace, interests });
  return { destination, days, budget, pace: selectedPace, interests, plan, tripDate, estimatedTotal: plan.estimatedTotal };
}

for (const button of document.querySelectorAll(".pace-option")) {
  button.addEventListener("click", () => setPace(button.dataset.pace));
}

function selectPage(page, focus = false) {
  const signedIn = Boolean(currentUser);
  document.querySelector("#bottom-nav").hidden = !signedIn;
  document.querySelector("#auth-panel").hidden = signedIn;
  document.querySelector(".hero").hidden = signedIn && page !== "home";
  document.querySelector(".footer").hidden = signedIn && page !== "home";
  plannerSection.hidden = !signedIn || page !== "home";
  results.hidden = !signedIn || page !== "home" || !currentTrip;
  tripsSection.hidden = !signedIn || page !== "saved";
  for (const view of ["discover", "saved", "profile"]) {
    document.querySelector(`#${view}-section`).hidden = !signedIn || page !== view;
  }
  for (const button of document.querySelectorAll("#bottom-nav [data-page]")) {
    if (button.dataset.page === page) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (focus) {
    const heading = page === "home" ? "#planner-heading" : `#${page}-heading`;
    document.querySelector(heading).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

document.querySelector("#bottom-nav").addEventListener("click", (event) => {
  const button = event.target.closest("[data-page]");
  if (button && currentUser) selectPage(button.dataset.page, true);
});

plannerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!currentUser) {
    setAuthMessage("Sign in to use the Wayfarer planner.", true);
    return;
  }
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

authForm.addEventListener("submit", submitAuth);
document.querySelector("#auth-mode-toggle").addEventListener("click", () => {
  setAuthMode(authMode === "sign-in" ? "sign-up" : "sign-in");
});
document.querySelector("#password-reset").addEventListener("click", sendPasswordReset);
document.querySelector("#sign-out").addEventListener("click", async () => {
  try {
    await firebaseAuth.signOut(firebaseServices.auth);
  } catch (error) {
    showToast(authErrorMessage(error));
    console.error("Firebase sign-out failed", error);
  }
});
document.querySelector("#refresh-trips").addEventListener("click", refreshTrips);
document.querySelector("#upcoming-tab").addEventListener("click", () => {
  selectedTripFilter = "upcoming";
  renderTrips();
});
document.querySelector("#past-tab").addEventListener("click", () => {
  selectedTripFilter = "past";
  renderTrips();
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
    [firebaseAuth, firebaseFirestore, firebaseServices] = await Promise.all([
      import("firebase/auth"),
      import("firebase/firestore"),
      import("./firebase.js"),
    ]);
    document.querySelector("#auth-submit").disabled = false;
    document.querySelector("#password-reset").disabled = false;
  } catch (error) {
    document.querySelector("#auth-submit").disabled = true;
    setAuthMessage("Firebase couldn't initialize. Check the Firebase web app configuration and try again.", true);
    console.error("Firebase initialization failed", error);
    return;
  }

  try {
    firebaseAuth.onAuthStateChanged(firebaseServices.auth, updateAuthUi, (error) => {
      setAuthMessage(authErrorMessage(error), true);
      console.error("Firebase auth state could not be restored", error);
    });
  } catch (error) {
    document.querySelector("#auth-submit").disabled = true;
    setAuthMessage("Firebase couldn't initialize. Check the Firebase web app configuration and try again.", true);
    console.error("Firebase initialization failed", error);
  }
}

start();
