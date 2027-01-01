// Works out how far apart two US cities are, for the miles box on Find a specialist.
// City locations are in cities.json (from GeoNames, CC BY 4.0). Nothing typed here leaves the browser.
window.PLACES = (() => {
  const names = "Alabama AL,Alaska AK,Arizona AZ,Arkansas AR,California CA,Colorado CO,Connecticut CT,Delaware DE,District of Columbia DC,Florida FL,Georgia GA,Hawaii HI,Idaho ID,Illinois IL,Indiana IN,Iowa IA,Kansas KS,Kentucky KY,Louisiana LA,Maine ME,Maryland MD,Massachusetts MA,Michigan MI,Minnesota MN,Mississippi MS,Missouri MO,Montana MT,Nebraska NE,Nevada NV,New Hampshire NH,New Jersey NJ,New Mexico NM,New York NY,North Carolina NC,North Dakota ND,Ohio OH,Oklahoma OK,Oregon OR,Pennsylvania PA,Rhode Island RI,South Carolina SC,South Dakota SD,Tennessee TN,Texas TX,Utah UT,Vermont VT,Virginia VA,Washington WA,West Virginia WV,Wisconsin WI,Wyoming WY";
  // "Saint George", "St. George" and "st george" all count as the same place
  const clean = text => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f.'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/\bsaint\b/g, "st").replace(/\bfort\b/g, "ft").replace(/\bmount\b/g, "mt");
  const states = {};
  names.split(",").forEach(s => { const code = s.slice(-2); states[clean(s.slice(0, -3))] = states[code.toLowerCase()] = code; });
  const stateOf = text => states[clean(text)] || "";

  // "Las Vegas, NV", "las vegas nevada" and "Las Vegas" all work
  const read = text => {
    const words = clean(text).split(" ");
    for (const n of [3, 2, 1]) if (words.length > n) {
      const state = states[words.slice(-n).join(" ")];
      if (state) return { city: words.slice(0, -n).join(" "), state };
    }
    return { city: words.join(" "), state: "" };
  };

  let atlas = null;
  const load = async () => {
    if (atlas) return;
    const r = await fetch("js/cities.json"); if (!r.ok) throw Error("The city list didn't load. Try again.");
    const list = await r.json(), map = new Map();
    for (const state in list) for (const [name, lat, lng] of list[state]) {
      const key = clean(name); if (!map.has(key)) map.set(key, []);
      if (!map.get(key).some(c => c.state === state)) map.get(key).push({ name, state, lat, lng });
    }
    atlas = map;
  };
  const find = ({ city, state }) => {
    const hits = atlas.get(city) || atlas.get(city + " city") || [];
    return state ? hits.filter(c => c.state === state) : hits;
  };
  const miles = (a, b) => {
    const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
    return 3959 * 2 * Math.asin(Math.sqrt(h));
  };
  return { clean, stateOf, read, load, find, miles };
})();
