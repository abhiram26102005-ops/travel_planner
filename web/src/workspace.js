const PROFILE_FIELDS = ["name", "mobile", "gender"];

function placeId(place) {
  return JSON.stringify([place.name, place.destination].map((part) => part.trim().normalize("NFC").toLowerCase()))
    .replaceAll("%", "%25")
    .replaceAll("/", "%2F");
}

export function createWorkspace({ makeElement, showToast }) {
  const discoverForm = document.querySelector("#discover-form");
  const discoverSubmit = discoverForm.querySelector("button");
  const discoverList = document.querySelector("#discover-list");
  const discoverStatus = document.querySelector("#discover-status");
  const savedList = document.querySelector("#saved-places");
  const placesStatus = document.querySelector("#places-status");
  const profileForm = document.querySelector("#profile-form");
  const profileSubmit = profileForm.querySelector("button");
  const profileStatus = document.querySelector("#profile-status");
  let session;

  function updateBookmarkButtons() {
    for (const button of document.querySelectorAll("[data-bookmark]")) {
      const { name, destination } = JSON.parse(button.dataset.bookmark);
      const id = placeId({ name, destination });
      const saved = Boolean(session?.places.has(id));
      button.disabled = !session?.placesReady || session.pending.has(id);
      button.setAttribute("aria-pressed", String(saved));
      button.setAttribute("aria-label", `${saved ? "Remove saved place" : "Save place"}: ${name}, ${destination}`);
      button.textContent = button.classList.contains("bookmark-icon")
        ? (saved ? "♥" : "♡")
        : (saved ? "Remove" : "Save place");
      button.title = saved ? "Remove saved place" : "Save place";
    }
  }

  function bookmark(place, compact = false) {
    const button = makeElement("button", `bookmark-button${compact ? " bookmark-icon" : ""}`);
    button.type = "button";
    button.dataset.bookmark = JSON.stringify(place);
    const saved = Boolean(session?.places.has(placeId(place)));
    button.disabled = !session?.placesReady || session.pending.has(placeId(place));
    button.setAttribute("aria-pressed", String(saved));
    button.setAttribute("aria-label", `${saved ? "Remove saved place" : "Save place"}: ${place.name}, ${place.destination}`);
    button.textContent = compact ? (saved ? "♥" : "♡") : (saved ? "Remove" : "Save place");
    return button;
  }

  function placeCard(place, description, sourceUrl) {
    const card = makeElement("article", "place-card");
    const map = makeElement("a", "place-map", "See on Maps ↗");
    map.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.name} in ${place.destination}`)}`;
    map.target = "_blank";
    map.rel = "noopener noreferrer";
    const actions = makeElement("div", "place-actions");
    actions.append(map);
    if (typeof sourceUrl === "string" && /^https:\/\/en\.wikipedia\.org\/\?curid=\d+$/.test(sourceUrl)) {
      const source = makeElement("a", "place-map", "Wikipedia ?");
      source.href = sourceUrl;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      actions.append(source);
    }
    actions.append(bookmark(place));
    card.append(makeElement("p", "place-category", place.category), makeElement("h3", "", place.name),
      makeElement("p", "place-destination", place.destination));
    if (description) card.append(makeElement("p", "place-description", description));
    card.append(actions);
    return card;
  }

  function renderSaved() {
    savedList.replaceChildren();
    if (!session) return;
    const places = [...session.places.values()];
    for (const place of places) savedList.append(placeCard(place));
    if (session.placesReady) {
      placesStatus.textContent = places.length
        ? `${places.length} saved ${places.length === 1 ? "place" : "places"}`
        : "Save an idea from Discover or an itinerary to see it here.";
    }
    updateBookmarkButtons();
  }

  function connect(user, firestore, db, activities, interests) {
    session?.discoverRequest?.abort();
    for (const unsubscribe of session?.subscriptions ?? []) unsubscribe();
    session = undefined;
    profileForm.reset();
    discoverForm.reset();
    discoverSubmit.disabled = false;
    discoverList.removeAttribute("aria-busy");
    discoverList.replaceChildren();
    savedList.replaceChildren();
    profileSubmit.disabled = true;
    profileStatus.textContent = "";
    placesStatus.textContent = "";
    discoverStatus.textContent = "Enter a destination to get suggestions.";
    if (!user) return;

    const category = discoverForm.elements.category;
    category.length = 1;
    for (const interest of interests) category.add(new Option(interest, interest));
    document.querySelector("#profile-email").value = user.email || "";
    const placesRef = firestore.collection(db, "users", user.uid, "places");
    const profileRef = firestore.doc(db, "users", user.uid);
    const active = {
      user, firestore, placesRef, profileRef, activities, subscriptions: [],
      places: new Map(), pending: new Set(), profile: {}, edited: new Set(),
      placesReady: false, profileReady: false,
    };
    session = active;
    placesStatus.textContent = "Loading saved places…";
    profileStatus.textContent = "Loading profile…";

    active.subscriptions.push(firestore.onSnapshot(placesRef, (snapshot) => {
      if (session !== active) return;
      active.places = new Map(snapshot.docs.map((doc) => [doc.id, doc.data()]));
      active.placesReady = true;
      renderSaved();
    }, () => {
      if (session !== active) return;
      active.placesReady = false;
      placesStatus.textContent = "Couldn't sync saved places. Refresh to try again.";
      updateBookmarkButtons();
    }));

    active.subscriptions.push(firestore.onSnapshot(profileRef, (snapshot) => {
      if (session !== active) return;
      active.profile = snapshot.data() ?? {};
      for (const field of PROFILE_FIELDS) {
        if (!active.edited.has(field)) profileForm.elements[field].value = active.profile[field] ?? "";
      }
      if (!active.profileReady) profileStatus.textContent = "";
      active.profileReady = true;
      profileSubmit.disabled = Boolean(active.profileSaving);
    }, () => {
      if (session !== active) return;
      active.profileReady = false;
      profileSubmit.disabled = true;
      profileStatus.textContent = "Couldn't load your profile. Refresh to try again.";
    }));
  }

  async function requestPlaces(active, destination, category, signal) {
    const token = await active.user.getIdToken();
    const response = await fetch("/api/suggest-places", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ destination, category }),
      signal,
    });
    if (!response.ok) throw new Error("Suggestions unavailable");
    const { places } = await response.json();
    return Array.isArray(places) ? places : [];
  }

  async function showTripPlaces(trip, list, status) {
    const active = session;
    if (!active) return;
    const categories = trip.interests?.length ? trip.interests : [""];
    const responses = await Promise.allSettled(categories.map((category) =>
      requestPlaces(active, trip.destination, category, AbortSignal.timeout(15_000))));
    if (session !== active || !list.isConnected) return;
    const places = new Map();
    for (let index = 0; index < 12; index++) {
      for (const response of responses) {
        const idea = response.status === "fulfilled" && response.value[index];
        if (idea && !places.has(idea.name)) places.set(idea.name, idea);
      }
    }
    const suggestions = [...places.values()].slice(0, 18);
    status.textContent = suggestions.length
      ? `${suggestions.length} named places to explore. Check travel times before combining stops.`
      : "No named places found. Try a nearby city or a different interest.";
    list.replaceChildren(...suggestions.map((idea) => placeCard(
      { name: idea.name, destination: trip.destination, category: idea.category },
      idea.description, idea.sourceUrl,
    )));
  }

  function renderDiscover(ideas, destination) {
    discoverList.replaceChildren(...ideas.map((idea) => placeCard(
      { name: idea.name, destination, category: idea.category }, idea.description, idea.sourceUrl,
    )));
  }

  discoverForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const active = session;
    if (!active || active.discoverRequest) return;
    const destination = discoverForm.elements.destination.value.trim();
    if (!destination) {
      discoverStatus.textContent = "Enter a destination to find places.";
      return;
    }
    const category = discoverForm.elements.category.value;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 16_000);
    active.discoverRequest = controller;
    discoverSubmit.disabled = true;
    discoverList.replaceChildren();
    discoverList.setAttribute("aria-busy", "true");
    discoverStatus.textContent = `Finding places near ${destination}?`;

    try {
      const places = await requestPlaces(active, destination, category, controller.signal);
      if (session !== active) return;
      if (!Array.isArray(places) || !places.length) throw new Error("No suggestions");
      renderDiscover(places, destination);
      discoverStatus.textContent = `${places.length} ${places.length === 1 ? "place" : "places"} near ${destination}.`;
    } catch {
      if (session !== active) return;
      const ideas = active.activities.filter((idea) => !category || idea.category === category);
      renderDiscover(ideas, destination);
      discoverStatus.textContent = "No matching places available. Showing activity ideas from the catalog.";
    } finally {
      clearTimeout(timeout);
      if (session === active) {
        active.discoverRequest = undefined;
        discoverSubmit.disabled = false;
        discoverList.removeAttribute("aria-busy");
      }
    }
  });

  document.querySelector("#app-shell").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-bookmark]");
    const active = session;
    if (!button || !active?.placesReady) return;
    const place = JSON.parse(button.dataset.bookmark);
    const id = placeId(place);
    if (active.pending.has(id)) return;
    const removing = active.places.has(id);
    active.pending.add(id);
    updateBookmarkButtons();
    try {
      const ref = active.firestore.doc(active.placesRef, id);
      if (removing) await active.firestore.deleteDoc(ref);
      else await active.firestore.setDoc(ref, place);
      if (session === active) showToast(removing ? "Place removed." : "Place saved.");
    } catch {
      if (session === active) showToast("Couldn't update your saved places. Try again.");
    } finally {
      active.pending.delete(id);
      if (session === active) updateBookmarkButtons();
    }
  });

  profileForm.addEventListener("input", ({ target }) => {
    if (PROFILE_FIELDS.includes(target.name)) session?.edited.add(target.name);
  });

  profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const active = session;
    if (!active?.profileReady || active.profileSaving) return;
    const updates = Object.fromEntries([...active.edited].map((field) => [field, profileForm.elements[field].value.trim()]));
    if (Object.hasOwn(updates, "mobile") && updates.mobile && !/^\+?[0-9 .()-]{5,24}$/.test(updates.mobile)) {
      profileStatus.textContent = "Enter a valid mobile number, including your country code if needed.";
      profileForm.elements.mobile.focus();
      return;
    }
    if (Object.keys(updates).length === 0) {
      profileStatus.textContent = "Your profile is up to date.";
      return;
    }
    active.profileSaving = true;
    profileSubmit.disabled = true;
    profileStatus.textContent = "Saving profile…";
    try {
      await active.firestore.setDoc(active.profileRef, updates, { merge: true });
      if (session !== active) return;
      for (const field of Object.keys(updates)) {
        if (profileForm.elements[field].value.trim() === updates[field]) {
          active.edited.delete(field);
          profileForm.elements[field].value = active.profile[field] ?? updates[field];
        }
      }
      profileStatus.textContent = active.edited.size ? "Profile saved. You have more changes to save." : "Profile saved.";
    } catch {
      if (session === active) profileStatus.textContent = "Couldn't save your profile. Try again.";
    } finally {
      active.profileSaving = false;
      if (session === active) profileSubmit.disabled = !active.profileReady;
    }
  });

  return { bookmark, connect, showTripPlaces };
}
