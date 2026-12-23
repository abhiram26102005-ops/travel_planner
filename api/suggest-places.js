import { wikipediaPlaces } from "../server/wikipedia-places.js";
import { firebaseConfig } from "../web/src/firebase-config.js";
import { INTERESTS } from "../web/src/interests.js";

const FIREBASE_LOOKUP = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`;
const requests = new Map();
let rateWindow = 0;

function respond(status, data, headers = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function takeRequest(uid) {
  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== rateWindow) {
    rateWindow = minute;
    requests.clear();
  }
  const used = requests.get(uid) ?? 0;
  if (used >= 6 || (!used && requests.size >= 300)) return false;
  requests.set(uid, used + 1);
  return true;
}

async function lookupUser(token) {
  const response = await fetch(FIREBASE_LOOKUP, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: token }),
    signal: AbortSignal.timeout(4_000),
  });
  if ([400, 401, 403].includes(response.status)) return null;
  if (!response.ok) throw new Error("Firebase account lookup unavailable");
  const { users } = await response.json();
  const user = users?.[0];
  return user?.disabled ? null : user?.localId;
}

export default {
  async fetch(request) {
    if (request.method !== "POST") return respond(405, { error: "Method not allowed" }, { Allow: "POST" });
    const auth = request.headers.get("authorization") ?? "";
    const token = auth.match(/^Bearer ([A-Za-z0-9_.-]{1,4096})$/i)?.[1];
    if (!token) return respond(401, { error: "Sign in to get suggestions" });

    let input;
    try {
      const text = await request.text();
      if (text.length > 1040) return respond(413, { error: "Request too large" });
      input = JSON.parse(text);
    } catch {
      return respond(400, { error: "Invalid request" });
    }
    const destination = typeof input?.destination === "string" ? input.destination.trim() : "";
    const category = input?.category ?? "";
    if (!destination || destination.length > 80 || /[\u0000-\u001f\u007f]/u.test(destination) ||
        (category !== "" && !INTERESTS.includes(category))) {
      return respond(400, { error: "Enter a valid destination and interest" });
    }

    try {
      const uid = await lookupUser(token);
      if (!uid) return respond(401, { error: "Sign in to get suggestions" });
      if (!takeRequest(uid)) return respond(429, { error: "Try again in a minute" }, { "Retry-After": "60" });

      const places = await wikipediaPlaces(destination, category);
      return respond(200, { places });
    } catch (error) {
      console.warn("Wayfarer suggestion request failed", error.name);
      return respond(503, { error: "Suggestions temporarily unavailable" });
    }
  },
};
