const API = "https://en.wikipedia.org/w/api.php";
const USER_AGENT = "Wayfarer/1.0 (https://github.com/abhiram26102005-ops/travel_planner)";
const MATCHES = {
  Nature: /\b(?:botanic(?:al)? garden|garden|forest|mountain|lake|waterfall|coast|nature reserve|national park|wildlife sanctuary|seaside resort|beach)\b/i,
  Food: /\b(?:restaurants?|food market|caf[eé]|brewery|food hall|winery|street food)\b/i,
  Culture: /\b(?:museums?|galler(?:y|ies)|temples?|shrines?|historical|historic|archaeological|castles?|monuments?|memorials?|palaces?|cathedrals?|churches?|basilicas?|mosques?|theat(?:er|re)s?|ruins|heritage|fortress|acropolis|ancient)\b/i,
  Adventure: /\b(?:hiking|trails?|climbing|kayaking|canoeing|ski resort|amusement park|theme park)\b/i,
  Shopping: /\b(?:shopping|department store|retail market|bazaar|marketplace|market hall|shopping mall)\b/i,
  Relaxation: /\b(?:spas?|public baths?|thermal baths?|hot springs?|gardens?|public park|city park|waterfront|promenade)\b/i,
};

const SEARCH_TERMS = {
  Nature: "beach OR waterfall OR garden OR lake OR forest OR wildlife",
  Food: "restaurant OR caf? OR food market OR brewery",
  Culture: "museum OR temple OR shrine OR gallery OR monument OR landmark OR cathedral",
  Adventure: "hiking OR trail OR climbing OR kayak OR amusement park",
  Shopping: "bazaar OR market OR shopping mall OR department store",
  Relaxation: "park OR garden OR spa OR hot springs OR beach",
};

async function query(parameters) {
  const url = new URL(API);
  url.search = new URLSearchParams({ action: "query", format: "json", formatversion: 2, ...parameters });
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(3_500),
  });
  if (!response.ok) throw new Error("Place directory unavailable");
  const result = await response.json();
  return result.query?.pages ?? [];
}

const INDIA_PLACES = {
  Nature: ["Kovalam", "Periyar National Park", "Valley of Flowers National Park", "Jog Falls", "Dal Lake", "Sundarbans National Park", "Kaziranga National Park", "Chilika Lake", "Yumthang Valley", "Athirappilly Falls", "Eravikulam National Park", "Radhanagar Beach"],
  Culture: ["Taj Mahal", "Hampi", "Ajanta Caves", "Ellora Caves", "Konark Sun Temple", "Amber Fort", "Brihadisvara Temple, Thanjavur", "Red Fort", "Sanchi", "Golden Temple"],
  Food: ["Chandni Chowk", "Manek Chowk, Ahmedabad", "Sardar Market", "Russell Market"],
  Adventure: ["Chadar Trek", "Sandakphu", "Auli, India", "Roopkund", "Kedarkantha", "Dzukou Valley"],
  Shopping: ["Laad Bazaar", "Dilli Haat", "Colaba Causeway", "Johari Bazaar", "New Market, Kolkata"],
  Relaxation: ["Varkala Beach", "Marari Beach", "Palolem Beach", "Kumarakom", "Bekal Beach", "Alappuzha"],
};

async function indiaPlaces(category) {
  const groups = category ? [[category, INDIA_PLACES[category]]] : Object.entries(INDIA_PLACES);
  const entries = groups.flatMap(([interest, titles]) => titles.slice(0, category ? 12 : 3)
    .map((title) => ({ title, interest })));
  const pages = await query({
    titles: entries.map(({ title }) => title).join("|"),
    redirects: 1,
    prop: "pageterms",
    wbptterms: "description",
  });
  const byTitle = new Map(pages.map((page) => [page.title, page]));
  return entries.flatMap(({ title, interest }) => {
    const page = byTitle.get(title);
    return Number.isInteger(page?.pageid) ? [{
      name: page.title,
      category: interest,
      description: (page.terms?.description?.[0] ?? "").slice(0, 240),
      sourceUrl: `https://en.wikipedia.org/?curid=${page.pageid}`,
    }] : [];
  });
}

export async function wikipediaPlaces(destination, category) {
  if (/^(india|bharat|republic of india)$/i.test(destination)) return indiaPlaces(category);
  const cities = await query({
    generator: "search",
    gsrsearch: destination,
    gsrnamespace: 0,
    gsrlimit: 5,
    prop: "coordinates",
  });
  const city = cities.sort((a, b) => a.index - b.index).find((page) => page.coordinates?.[0]);
  if (!city) return [];
  const { lat, lon } = city.coordinates[0];
  const terms = SEARCH_TERMS[category] ?? "temple OR museum OR park OR beach OR garden OR landmark OR market";
  const nearby = await query({
    generator: "search",
    gsrsearch: `nearcoord:30km,${lat},${lon} ${terms}`,
    gsrlimit: 20,
    gsrnamespace: 0,
    prop: "pageterms|extracts",
    wbptterms: "description",
    exlimit: 20,
    exintro: 1,
    explaintext: 1,
    exchars: 220,
  });

  const places = [];
  for (const page of nearby.sort((a, b) => a.index - b.index)) {
    if (page.pageid === city.pageid || !Number.isInteger(page.pageid) ||
        !page.title || page.title.length > 100 || /^(list of|history of)\b/i.test(page.title)) continue;
    const description = page.terms?.description?.[0] ?? "";
    if (/\b(?:airport|railway station|railroad|bus station)\b/i.test(page.title)) continue;
    const text = `${page.title} ${description} ${page.extract ?? ""}`;
    const placeCategory = category
      ? (MATCHES[category]?.test(text) ? category : undefined)
      : Object.keys(MATCHES).find((interest) => MATCHES[interest].test(text));
    if (!placeCategory) continue;
    places.push({
      name: page.title,
      category: placeCategory,
      description: description.slice(0, 240),
      sourceUrl: `https://en.wikipedia.org/?curid=${page.pageid}`,
    });
    if (places.length === 12) break;
  }
  return places;
}
