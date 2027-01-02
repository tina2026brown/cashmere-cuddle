{
const cfg = window.CASHMERE, live = !!(cfg.supabaseUrl && cfg.supabaseKey);
const store = live ? liveStore(cfg) : previewStore();
const $ = s => document.querySelector(s), view = $("#view");
let me = null, admin = false, timer = 0, turn = 0;

/* ---------- Helpers ---------- */
// Everything members type goes through esc() before it reaches the page.
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const when = iso => new Date(iso).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const month = iso => new Date(iso).toLocaleDateString([], { month: "long", year: "numeric" });
const place = p => [p.city, p.state].filter(Boolean).map(esc).join(", ");
const hrs = h => `${+h} ${+h === 1 ? "hour" : "hours"}`;
const toast = text => { $("#toast").textContent = text; clearTimeout(toast.t); toast.t = setTimeout(() => $("#toast").textContent = "", 5000); };
const go = name => location.hash === "#" + name ? render() : location.hash = name;
const gem = on => `<svg class="${on ? "gem-on" : ""}" aria-hidden="true"><use href="#gem"/></svg>`;
const gems = (score, size = 20) => `<span class="gems" style="--g:${size}px" role="img" aria-label="${(+score).toFixed(1)} out of 5 diamonds">${gem().repeat(5)}<span class="on" style="width:${score * 20}%">${gem(1).repeat(5)}</span></span>`;
const scoreLine = p => p.score == null ? "No impressions yet" : `${gems(p.score)} <strong>${(+p.score).toFixed(1)}</strong> (${p.impressions_count})`;
const face = (p, cls = "face") => p.photo ? `<img class="${cls}" src="${esc(p.photo)}" alt="${esc(p.display_name)}">` :
  `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="url(#knit-${(p.display_name || "").length % 2 ? "amber" : "blue"})"/><circle cx="50" cy="50" r="27" fill="#f8f1e7"/><text x="50" y="61" text-anchor="middle" font-family="Georgia,serif" font-size="32" font-weight="700" fill="#1f3084">${esc((p.display_name || "?")[0].toUpperCase())}</text></svg>`;
const field = (label, id, html, hint = "") => `<div class="field"><label for="${id}">${label}</label>${html}${hint ? `<small>${hint}</small>` : ""}</div>`;
const input = (id, more = "") => `<input id="${id}" name="${id}" ${more}>`;
const options = (list, chosen) => list.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(chosen) ? "selected" : ""}>${esc(t)}</option>`).join("");
// A specialist's photo carries a small label with a diamond and how many impressions they have
const specTag = p => { const n = p.impressions_count || 0; return p.role !== "connoisseur" || p.status === "pending" ? "" : `<span class="spec-tag">Specialist ${gem(1)}<span aria-hidden="true">${n}</span><span class="sr">, ${n} ${n === 1 ? "impression" : "impressions"}</span></span>`; };
const card = p => `<a class="person" href="#c-${esc(p.id)}"><span class="pic">${face(p)}${specTag(p)}</span><h3>${esc(p.display_name)}</h3><p>${place(p)}${p.away >= 1 ? `, about ${Math.round(p.away)} ${Math.round(p.away) === 1 ? "mile" : "miles"} away` : ""}</p>${p.role === "connoisseur" ? `<p>${scoreLine(p)}</p><p><strong>$${+p.rate}/hour</strong></p>` : "<p>Member</p>"}</a>`;
const sampleNote = () => store.preview ? `<p class="small">These members and impressions are samples.</p>` : "";
const byScore = (a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.impressions_count || 0) - (a.impressions_count || 0);
const pct = +(cfg.commission * 100).toFixed(2) + "%";
const money = n => "$" + (+n).toLocaleString("en-US", { minimumFractionDigits: +n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const keeps = rate => rate > 0 ? `You keep ${money(rate * (1 - cfg.commission))} per hour after our ${pct} commission.` : "";
const longDay = d => new Date(d).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
// What a specialist is told about the commission on one session
const payLink = b => `https://cash.app/$Cashmerecuddle/${(+b.commission).toFixed(2)}`;
const commissionLine = b => {
  const c = money(b.commission), s = b.commission_status, btn = (act, text, sure = "") => `<button class="quiet" data-act="${act}" data-id="${b.id}" ${sure ? `data-sure="${sure}"` : ""}>${text}</button>`;
  if (["declined", "cancelled"].includes(b.status) || (b.status === "requested" && ended(b))) return "";
  const cash = `<p>Collect ${money(b.rate * b.hours)} in cash and keep <strong>${money(b.rate * b.hours - b.commission)}</strong>.`;
  if (!ended(b) || b.status !== "accepted") return `${cash} We email you a request for the ${c} commission 4 hours after the session.</p>`;
  if (s === "paid") return `<p>The ${c} commission is paid. Thank you.</p>`;
  if (s === "waived") return "<p>No commission for this session.</p>";
  if (s === "review") return `<p>We're checking whether the ${c} commission applies.</p>`;
  if (s === "claimed") return `<p>You told us you paid the ${c} commission. We'll confirm it soon.</p>`;
  return `<p><strong>${b.overdue ? `The ${c} commission is overdue. Your account is suspended until it's paid.` : b.due_by ? `Pay the ${c} commission by ${when(b.due_by)}.` : `The commission is ${c}. You can pay it now.`}</strong></p>
    <div class="row" style="margin-bottom:12px"><a class="btn" href="${payLink(b)}" target="_blank" rel="noopener">Pay ${c} on Cash App</a>${btn("claimpaid", "I've paid", "Yes, I paid it")}${b.overdue || (b.due_by && new Date(b.due_by) < Date.now()) ? "" : btn("nosession", "Session didn't happen", "Yes, it didn't happen")}</div>`;
};
const bankBox = bank => !bank?.required ? "" : `<section class="rope" style="margin-bottom:32px"><h2>Bank account for commission</h2>${bank.linked ? `<p><strong>${esc(bank.bank_name || "Bank account")} ending in ${esc(bank.last4)}</strong></p>` : "<p><strong>Link an account to start accepting sessions.</strong></p>"}
  <p>You collect the full amount in cash at each session. Two days after it ends, we debit our ${pct} commission from this account.</p>
  <p class="small">Stripe collects your bank details. Cashmere Cuddle never sees your full account number.</p><button data-act="linkbank" ${bank.linked ? 'class="quiet"' : ""}>${bank.linked ? "Change bank account" : "Link bank account"}</button></section>`;
const ORIENTATIONS = ["Straight", "Gay", "Lesbian", "Bisexual", "Asexual", "Other"];
const ETHNICITIES = ["Black", "Asian", "White", "Indian", "Hispanic/Latino", "Middle Eastern", "Native American", "Pacific Islander", "Interracial"];
// The facts on a profile, in order: name, label, and the choices (none means a text box)
const HEIGHTS = Array.from({ length: 31 }, (_, i) => `${Math.floor((54 + i) / 12)}' ${(54 + i) % 12}"`);
const FACTS = [
  ["gender", "Gender", ["Male", "Female", "Other"]], ["status", "Status", ["Single", "In a relationship", "Married", "Divorced", "Widowed"]],
  ["city2", "Second location"], ["music", "Favorite music genre"], ["height", "Height", HEIGHTS],
  ["body", "Body type", ["Slim", "Average", "Athletic", "Muscular", "Curvy", "Plus size"]], ["pets", "Pets"],
  ["drinks", "Drinks", ["No", "Socially", "Regularly"]], ["smokes", "Smokes", ["No", "Sometimes", "Yes"]], ["job", "Profession"],
  ["horoscope", "Horoscope sign", ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]]];
// Answers saved before the choices were renamed
const genderOf = f => ({ Woman: "Female", Man: "Male" })[f?.gender] || f?.gender || "";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], TIMES = ["Morning", "Afternoon", "Evening", "Night"];
const ageOf = born => { if (!born) return null; const [y, m, d] = born.split("-").map(Number), n = new Date(); return n.getFullYear() - y - (n.getMonth() + 1 < m || (n.getMonth() + 1 === m && n.getDate() < d) ? 1 : 0); };
const ago = iso => { const m = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 6e4)), say = (n, w) => `${n} ${w}${n === 1 ? "" : "s"} ago`; return m < 1 ? "Just now" : m < 60 ? say(m, "minute") : m < 1440 ? say(Math.floor(m / 60), "hour") : m < 43200 ? say(Math.floor(m / 1440), "day") : month(iso); };
const lastOnline = n => n == null ? "" : n < 1 ? "Today" : n < 2 ? "Yesterday" : n < 31 ? `${n} days ago` : n < 366 ? `${Math.floor(n / 30.5)} ${n < 61 ? "month" : "months"} ago` : "Over a year ago";
const canBe = p => [p.can_host && "Host", p.can_travel && "Guest"].filter(Boolean).join(" or ");
// Empty answers are left out. Visitors only get the first few.
const factList = p => {
  const f = (me && p.facts) || {}, label = Object.fromEntries(FACTS), row = k => [label[k], f[k]];
  return `<dl class="facts-grid">${[["Last online", lastOnline(p.seen_days)], ["Joined", p.created_at && month(p.created_at)], ["Location", [p.city, p.state].filter(Boolean).join(", ")], ["Second location", p.city2],
    ["Can be", canBe(p)], ["Days available", f.days], ["Times available", f.times], ["Schedule notes", p.hours], ["Ethnicity", me && p.ethnicity],
    row("status"), row("height"), row("body"), row("music"), row("pets"), row("drinks"), row("smokes"), row("job"), row("horoscope")]
    .filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>${me ? "" : `<p class="small"><a href="#login">Sign in</a> to see more facts.</p>`}`;
};

const START_WHO = "specialists"; // Find a specialist starts with specialists only. Signed-in members can change it in the search.
// Who fits a search. v holds the values from the form on Find a specialist.
async function match(all, v) {
  const who = v.who || START_WHO, ages = [v.age_min, v.age_max].map(Number);
  if (ages[0] && ages[1]) ages.sort((a, b) => a - b); // in case min and max are swapped
  const top = ages[1] === 80 ? 0 : ages[1]; // 80 means 80 and over
  let note = "", list = all.filter(p => (who === "all" || (who === "specialists") === (p.role === "connoisseur"))
    && (!v.site || p[v.site]) && (!v.rate || p.rate <= +v.rate) && (!v.score || (p.score ?? 0) >= +v.score)
    && (!v.seen || (p.seen_days != null && p.seen_days <= +v.seen))
    && (!ages[0] || p.age >= ages[0]) && (!ages[1] || (p.age != null && (!top || p.age <= top)))
    && (!v.orientation || p.orientation === v.orientation));

  if (v.city?.trim()) {
    const { clean, stateOf, read, load, find, miles } = window.PLACES, want = read(v.city), state = stateOf(v.city);
    const homes = p => [{ city: clean(p.city), state: stateOf(p.state) }, p.city2 && read(p.city2)].filter(Boolean); // a second location counts too
    const named = p => homes(p).some(h => (state && h.state === state) || (h.city.includes(want.city) && (!want.state || h.state === want.state)));
    if (!v.miles) list = list.filter(named);
    else {
      await load();
      const near = (c, p) => Math.min(...homes(p).map(h => { const s = find(h)[0]; return s ? miles(c, s) : h.city === clean(c.name) ? 0 : Infinity; })), spots = find(want);
      // Several states can share a city name. Without a state, use the one closest to a member.
      const gap = c => Math.min(...all.map(p => near(c, p)));
      const from = spots.length > 1 ? spots.map(c => [gap(c), c]).sort((a, b) => a[0] - b[0])[0][1] : spots[0];
      if (!from) { list = list.filter(named); note = `We couldn't find “${v.city.trim()}” on the map, so these match by name only. Check the spelling, or try a larger city nearby.`; }
      else {
        list = list.map(p => ({ ...p, away: near(from, p) })).filter(p => p.away <= +v.miles);
        note = `Within ${+v.miles} ${+v.miles === 1 ? "mile" : "miles"} of ${from.name}, ${from.state}.${spots.length > 1 ? " Looking for another state? Add it after the city." : ""}`;
      }
    }
  }
  return { list: list.sort(byScore), note };
}
const ended = b => +new Date(b.starts_at) + b.hours * 36e5 < Date.now();

/* ---------- Pages ---------- */
// A name that links to the member's page, when it can be opened
const nameLink = p => p.can_open ? `<a href="#c-${esc(p.author || p.id)}">${esc(p.display_name)}</a>` : `<strong>${esc(p.display_name)}</strong>`;
const topicRow = t => `<li><div><a href="#topic-${esc(t.id)}">${esc(t.title)}</a> <span>by ${nameLink(t)}</span></div><small>${t.replies} ${t.replies === 1 ? "reply" : "replies"}, ${ago(t.last_at)}</small></li>`;
const personRow = (p, when, open = true) => { const inside = `${face(p, "tiny")}<div><strong>${esc(p.display_name)}</strong><p>${[p.age, place(p)].filter(Boolean).join(", ")}</p></div><small>${when}</small>`; return open ? `<a class="thread" href="#c-${esc(p.id)}">${inside}</a>` : `<div class="thread">${inside}</div>`; };
const miniCard = p => `<a class="mini" href="#c-${esc(p.id)}"><span class="mini-photo">${face(p)}${specTag(p)}${p.role === "connoisseur" ? `<b>$${+p.rate}/hr</b>` : ""}</span><strong>${esc(p.display_name)}${p.age ? ` · ${p.age}` : ""}</strong><small>${place(p)}</small></a>`;

const pages = {
  // What members see first after signing in
  async dashboard() {
    const [everyone, topics, visitors] = await Promise.all([store.members(), store.topics(8), store.visitors()]), all = everyone.filter(p => p.id !== me.id);
    const online = all.filter(p => p.seen_days != null).sort((a, b) => a.seen_days - b.seen_days);
    const groups = { Specialists: all.filter(p => p.role === "connoisseur").sort(byScore), Latest: [...all].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))), "Online today": online.filter(p => p.seen_days < 1), Nearby: null };
    after = () => {
      const box = $("#people"), tabs = [...document.querySelectorAll("[data-group]")]; let list = [], page = 0;
      const draw = () => {
        const pages = Math.max(1, Math.ceil(list.length / 6));
        box.innerHTML = `<div class="minis">${list.slice(page * 6, page * 6 + 6).map(miniCard).join("")}</div>${list.length ? "" : "<p>No one to show here yet.</p>"}${pages > 1 ? `<div class="pager"><button type="button" class="quiet" data-turn="-1" aria-label="Previous members" ${page ? "" : "disabled"}>‹</button><span>${page + 1} of ${pages}</span><button type="button" class="quiet" data-turn="1" aria-label="More members" ${page < pages - 1 ? "" : "disabled"}>›</button></div>` : ""}`;
      };
      const open = async t => {
        tabs.forEach(x => x.setAttribute("aria-pressed", x === t)); const g = t.dataset.group;
        try { groups[g] ||= me.city ? (await match(all, { who: "all", city: [me.city, me.state].filter(Boolean).join(", "), miles: 100 })).list.sort((a, b) => (a.away || 0) - (b.away || 0)) : []; } catch (err) { return toast(err.message); }
        if (t.getAttribute("aria-pressed") === "true" && box.isConnected) { list = groups[g].slice(0, 24); page = 0; draw(); }
      };
      tabs.forEach(t => t.addEventListener("click", () => open(t)));
      box.addEventListener("click", e => { const b = e.target.closest("[data-turn]"); if (b) { page += +b.dataset.turn; draw(); } });
      open(tabs[0]);
    };
    return `<div class="wrap"><h1>Welcome, ${esc(me.display_name)}</h1>
      <section class="panel"><h2 class="sr">Members</h2><div class="panel-bar">${Object.keys(groups).map(g => `<button type="button" data-group="${g}" aria-pressed="false">${g}</button>`).join("")}</div><div class="panel-body" id="people"></div></section>
      ${topics ? `<section class="panel"><h2 class="panel-bar">Forum</h2><div class="panel-body social"><ul class="topics">${topics.map(topicRow).join("") || "<li>No discussions yet. Start the first one.</li>"}</ul><div><a class="btn quiet" href="#newtopic">Start a discussion</a><a href="#forum">View all discussions</a></div></div></section>` : ""}
      <div class="panel-pair"><section class="panel"><h2 class="panel-bar">Visited you</h2><div class="panel-body">${visitors?.length ? `${visitors.slice(0, 4).map(v => personRow(all.find(p => p.id === v.id) || v, ago(v.visited_at), v.can_open)).join("")}<p class="more"><a href="#visitors">See all visitors</a></p>` : "<p>No visitors yet.</p>"}</div></section>
      <section class="panel"><h2 class="panel-bar">Recently online</h2><div class="panel-body">${online.slice(0, 4).map(p => personRow(p, lastOnline(p.seen_days))).join("") || "<p>No one to show here yet.</p>"}</div></section></div></div>`;
  },

  async contact() {
    return `<div class="wrap narrow"><h1>Contact us</h1><p>Leave a message and we'll reply by email.</p><form data-form="contact">
      ${field("Name or username", "name", input("name", `required maxlength="80" autocomplete="name" value="${esc(me?.display_name)}"`))}${field("Your email", "email", input("email", `type="email" required maxlength="200" autocomplete="email"`), "So we can write back to you.")}
      ${field("Message", "message", `<textarea id="message" name="message" rows="7" maxlength="3000" required></textarea>`)}<p hidden><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></p><button>Send message</button></form></div>`;
  },

  async forum() {
    if (!me) return pages.login();
    const list = await store.topics();
    return `<div class="wrap narrow"><h1>Forum</h1>${!list ? "<p>The forum isn't open yet. Please check back soon.</p>" : `<p>A place for members to talk. Keep it kind and platonic. Your username shows on everything you post.</p><p><a class="btn" href="#newtopic">Start a discussion</a></p><ul class="topics">${list.map(topicRow).join("") || "<li>No discussions yet. Start the first one.</li>"}</ul>`}</div>`;
  },
  async newtopic() {
    if (!me) return pages.login();
    return `<div class="wrap narrow"><p><a href="#forum">All discussions</a></p><h1>Start a discussion</h1><form data-form="topic">${field("Title", "title", input("title", `required minlength="3" maxlength="120"`))}${field("Your message", "body", `<textarea id="body" name="body" rows="7" maxlength="5000" required></textarea>`, `All signed-in members can read this, with your username. The <button type="button" class="link rules-link" data-rules>rules</button> apply here too.`)}<button>Post discussion</button></form></div>`;
  },
  async topic(id) {
    if (!me) return pages.login();
    const t = await store.topic(id);
    if (!t) return `<div class="wrap"><h1>Discussion not found</h1><p>It may have been deleted. <a href="#forum">See all discussions</a></p></div>`;
    const post = (p, act) => `<article class="post">${face(p, "tiny")}<div><p class="small">${nameLink(p)}, ${ago(p.created_at)}</p><p class="post-text">${esc(p.body)}</p>${p.author === me.id || admin ? `<button class="link" data-act="${act}" data-id="${esc(p.id)}" data-sure="${act === "deltopic" ? "Yes, delete it and every reply" : "Yes, delete"}">Delete</button>` : ""}</div></article>`;
    const others = [...new Map([t, ...t.posts].filter(p => p.author !== me.id).map(p => [p.author, p.display_name]))];
    return `<div class="wrap narrow"><p><a href="#forum">All discussions</a></p><h1>${esc(t.title)}</h1>${post(t, "deltopic")}<h2 style="margin-top:28px">${t.posts.length} ${t.posts.length === 1 ? "reply" : "replies"}</h2>${t.posts.map(p => post(p, "delreply")).join("")}
      <form data-form="reply" data-id="${esc(t.id)}" style="margin-top:28px">${field("Your reply", "body", `<textarea id="body" name="body" rows="4" maxlength="3000" required></textarea>`)}<button>Post reply</button></form>
      ${others.length ? `<details style="margin-top:28px"><summary>Report a post</summary><form data-form="reportpost" style="margin-top:14px"><input type="hidden" name="title" value="${esc(t.title)}">${field("Who posted it?", "who", `<select id="who" name="who">${options(others)}</select>`)}${field("What's wrong?", "details", `<textarea id="details" name="details" rows="3" maxlength="1200" required></textarea>`)}<button>Send report</button></form></details>` : ""}</div>`;
  },

  async home() {
    if (me) return pages.dashboard();
    const top = (await store.list()).sort(byScore).slice(0, 4);
    return `<section class="wrap hero"><div>
      <h1>Comfort without pressure</h1>
      <p>Book a caring, strictly platonic cuddle with a specialist near you, or become a specialist and get paid for your warmth.</p>
      <form data-form="search" class="search">${field("Where are you?", "where", input("where", `placeholder="City or state" autocomplete="address-level2"`))}<button>Find a specialist</button></form>
      ${me ? "" : `<p style="margin-top:20px"><a href="#join">Sign up to be cuddled</a> or <a href="#join-connoisseur">become a specialist</a></p>`}
    </div>
    <svg viewBox="0 26 200 148" role="img" aria-label="Two knitted letter Cs that form a heart"><g fill="none" stroke-width="30" stroke-linecap="round"><path stroke="url(#knit-blue)" d="M80 68C70 48 54 42 40 48 20 57 13 84 24 109 35 134 58 148 82 153"/><path stroke="url(#knit-amber)" d="M120 68C130 48 146 42 160 48 180 57 187 84 176 109 165 134 142 148 118 153"/></g></svg></section>
    <section class="navy"><div class="wrap"><h2>How it works</h2><ol class="steps">
      <li><h3>Choose</h3><p>Browse specialists by city, rate and impression score. Message them before you decide.</p></li>
      <li><h3>Request</h3><p>Pick a day, a time and how long. Your specialist accepts or declines.</p></li>
      <li><h3>Cuddle</h3><p>Agree on what feels comfortable first. Either of you can pause or stop at any time.</p></li></ol></div></section>
    <section class="wrap"><h2>Meet the specialists</h2>${sampleNote()}
      ${top.length ? `<div class="grid">${top.map(card).join("")}</div><p style="margin-top:28px"><a class="btn" href="#find">See all specialists</a></p>` : `<p>The first specialists are joining now. <a href="#join-connoisseur">Become one of them.</a></p>`}</section>
    <section class="wrap split" style="padding-top:0"><div><h2>Impressions, in diamonds</h2><p>After a session, cuddlees leave an impression of one to five diamonds. Only someone who had the session can leave one. Signed-in members see the username of the person who left it.</p></div>
      <ul class="scale">${words.map((w, i) => `<li>${gems(i + 1, 26)} ${w}</li>`).reverse().join("")}</ul></section>`;
  },

  // Specialists, and the members who chose to be visible. Visitors see those who chose Everyone.
  async members() {
    const all = (await store.members()).filter(p => p.id !== me?.id).sort((a, b) => a.display_name.localeCompare(b.display_name));
    const groups = { Everyone: all, Cuddlees: all.filter(p => p.role !== "connoisseur"), Specialists: all.filter(p => p.role === "connoisseur") };
    after = () => {
      const tabs = [...document.querySelectorAll("[data-show]")], box = $("#everyone"), search = $("#member-name"); let group = "Everyone", shown = 48;
      const draw = () => {
        const q = search.value.trim().toLowerCase(), list = groups[group].filter(p => p.display_name.toLowerCase().includes(q));
        tabs.forEach(t => t.setAttribute("aria-pressed", t.dataset.show === group));
        $("#member-count").textContent = list.length ? `${list.length} ${list.length === 1 ? "member" : "members"}` : "No members to show.";
        box.innerHTML = `<div class="grid">${list.slice(0, shown).map(card).join("")}</div>${list.length > shown ? `<p style="margin-top:28px"><button type="button" class="quiet" id="more-members">Show more</button></p>` : ""}`;
      };
      tabs.forEach(t => t.addEventListener("click", () => { group = t.dataset.show; shown = 48; draw(); }));
      search.addEventListener("input", () => { shown = 48; draw(); });
      box.addEventListener("click", e => { if (e.target.id === "more-members") { const next = shown; shown += 48; draw(); box.querySelectorAll(".person")[next]?.focus(); } });
      draw();
    };
    return `<div class="wrap"><h1>Members</h1>${sampleNote()}${me ? "" : `<p><a href="#login">Sign in</a> to see members who only share their profile with other members.</p>`}<div class="panel-bar" role="group" aria-label="Which members to show">${Object.keys(groups).map(g => `<button type="button" data-show="${g}" aria-pressed="false">${g}</button>`).join("")}</div>
      <div style="max-width:360px;margin-top:20px">${field("Search by username", "member-name", input("member-name", `type="search" maxlength="20" autocomplete="off"`))}</div><p id="member-count" role="status"></p><div id="everyone"></div></div>`;
  },

  async find(_, start = {}) {
    if (start.where != null) lastSearch = { city: start.where };
    const all = await store.members(), full = store.full;
    after = () => {
      const f = $("#filters"), change = $("#change"), used = () => Object.entries(lastSearch).some(([k, v]) => v && !(k === "who" && v === START_WHO));
      const fill = () => { f.reset(); for (const [k, v] of Object.entries(lastSearch)) if (f.elements[k]) f.elements[k].value = v; };
      const panel = open => { f.hidden = !open; change.hidden = open; };
      const draw = async () => {
        const { list, note } = await match(all, lastSearch);
        if (!f.isConnected) return;
        const what = (lastSearch.who || START_WHO) === "specialists" ? ["specialist", "specialists"] : ["member", "members"];
        $("#results").innerHTML = `<p class="row"><span>${list.length ? `${list.length} ${what[list.length === 1 ? 0 : 1]}` : `No ${what[1]} match. Try fewer filters${lastSearch.miles ? " or more miles" : ""}.`}</span>${used() ? `<button type="button" class="link" id="clear">Clear filters</button>` : ""}</p>${note ? `<p>${esc(note)}</p>` : ""}<div class="grid">${list.map(card).join("")}</div>`;
      };
      const run = () => draw().catch(err => toast(err.message));
      f.addEventListener("submit", async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        if (v.miles && !v.city.trim()) { f.elements.city.focus(); return toast("Enter a city to search by miles."); }
        lastSearch = v; await run(); panel(false); change.focus({ preventScroll: true }); change.scrollIntoView({ block: "nearest" });
      });
      // Cancel puts the boxes back to the last search
      $("#cancel").addEventListener("click", () => { fill(); panel(false); change.focus(); });
      change.addEventListener("click", () => { panel(true); f.elements.city.focus(); });
      $("#results").addEventListener("click", e => { if (e.target.id === "clear") { lastSearch = {}; fill(); run(); change.hidden ? f.elements.city.focus() : change.focus(); } });
      fill(); panel(!used() || start.where != null); run();
    };
    const pick = (id, list, more = "", chosen = "") => `<select id="${id}" name="${id}" ${more}>${options(list, chosen)}</select>`, any = [["", "Any"]], same = list => any.concat(list.map(x => [x, x]));
    const ages = Array.from({ length: 32 }, (_, i) => 18 + i * 2).map(n => [n, n === 80 ? "80+" : n]), lock = me ? "" : "disabled", locked = me ? "" : "Sign in to use this filter.";
    return `<div class="wrap"><h1>Find a specialist</h1>${sampleNote()}<button type="button" class="quiet" id="change" hidden>Change search</button>
    <form id="filters" class="finder"><h2>New search</h2><div class="finder-rows">
      ${field("City", "city", input("city", `maxlength="80" placeholder="City, state" autocomplete="address-level2"`))}
      ${field("Miles willing to travel", "miles", input("miles", `type="number" min="1" max="3000" step="1" inputmode="numeric" placeholder="25"`))}
      ${field("Cuddle site", "site", pick("site", [...any, ["can_host", "Host"], ["can_travel", "Guest"]]), "Host: at their place. Guest: they come to you.")}
      ${full ? `${field("Last online", "seen", pick("seen", [...any, [0, "Today"], [7, "A week ago"], [31, "A month ago"], [366, "A year ago"]]))}
      ${field("Specialist", "who", pick("who", [["specialists", "Specialists only"], ["others", "No specialists"], ["all", "All cuddlers"]], lock, START_WHO), locked)}
      <div class="field" role="group" aria-labelledby="age-label"><span class="label" id="age-label">Age range</span><div class="ages">${pick("age_min", [["", "Min"], ...ages], `aria-label="Minimum age"`)}<span>to</span>${pick("age_max", [["", "Max"], ...ages], `aria-label="Maximum age"`)}</div></div>
      ${field("Orientation", "orientation", pick("orientation", same(ORIENTATIONS), lock), locked)}` : ""}
      ${field("Hourly rate", "rate", pick("rate", [...any, [90, "Up to $90"], [120, "Up to $120"], [150, "Up to $150"], [200, "Up to $200"]]))}
      ${field("Diamonds", "score", pick("score", [...any, [3, "3 and up"], [4, "4 and up"], [4.5, "4.5 and up"]]))}
    </div><div class="finder-end"><button>Search</button><button type="button" class="quiet" id="cancel">Cancel</button></div></form>
    <div id="results" aria-live="polite"></div><p class="small" style="margin-top:36px">City locations from <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a>.</p></div>`;
  },

  async connoisseur(id) {
    const p = await store.get(id);
    if (!p || (p.role !== "connoisseur" && !p.listed && me?.id !== id)) return missing();
    if (me?.id === id && me.details) Object.assign(p, { ...me.details, id, city2: me.details.facts?.city2, age: ageOf(me.details.birth_date), seen_days: 0 });
    const spec = p.role === "connoisseur";
    const list = spec ? await store.impressions(id) : [], mine = me?.id === id;
    const saved = me && !mine && spec ? await store.favorites() : null;
    const photos = await store.photos(p) || [];
    if (me && !mine) store.visit(id);
    after = () => {
      document.querySelectorAll("[data-photo]").forEach(b => b.addEventListener("click", () => openPhotos(photos, +b.dataset.photo, p.display_name)));
      const tabs = [...document.querySelectorAll("[role=tab]")];
      const open = t => tabs.forEach(x => { const on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; $("#" + x.getAttribute("aria-controls")).hidden = !on; });
      tabs.forEach((t, i) => { t.addEventListener("click", () => open(t)); t.addEventListener("keydown", e => { if (["ArrowLeft", "ArrowRight"].includes(e.key)) { const next = tabs[1 - i]; open(next); next.focus(); } }); });
      const f = $("[data-form=book]"); if (!f) return;
      const total = () => $("#total").textContent = `$${(p.rate * f.hours.value).toLocaleString()} total, paid in cash at the session`;
      f.addEventListener("change", total); total();
    };
    const times = Array.from({ length: 32 }, (_, i) => { const m = 420 + i * 30, h = Math.floor(m / 60), v = String(h).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); return [v, `${h % 12 || 12}:${v.slice(3)} ${h < 12 ? "AM" : "PM"}`]; });
    const d = new Date(Date.now() + 864e5), min = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");
    const places = [p.can_host && ["host", `${p.display_name}'s place`], p.can_travel && ["travel", "Your place"]].filter(Boolean);
    const badge = !spec ? "Member" : p.status === "pending" ? "Waiting for approval" : "Specialist";
    const notice = mine && { suspended: "<strong>Your account is suspended.</strong> Email us if you think this is a mistake.", paused: `<strong>Your account is suspended until your commission is paid.</strong> <a href="#sessions">Pay on your Sessions page.</a>` }[p.status];
    return `<div class="wrap">${notice ? `<p class="rope">${notice}</p>` : ""}<section class="sheet"><div class="sheet-top"><div class="pic">${photos.length ? `<button type="button" class="photo-main" data-photo="0" aria-label="Open photos of ${esc(p.display_name)}">${face(p)}</button>` : face(p)}${specTag(p)}</div><div>
        <h1>${esc(p.display_name)} <span class="badge ${p.status === "pending" ? "requested" : "accepted"}">${badge}</span></h1>
        <p class="tagline">${[p.age, me && esc(genderOf(p.facts)), place(p)].filter(Boolean).join(" · ")}</p>
        ${lastOnline(p.seen_days) ? `<p class="seen">Last online: <strong>${lastOnline(p.seen_days)}</strong></p>` : ""}
        ${spec ? `<p>${scoreLine(p)}</p><p class="total">$${+p.rate}/hour</p>` : ""}
        <div class="row">${mine ? `<a class="btn" href="#edit">Edit profile</a>` : `<a class="btn" href="#${me ? "chat-" + esc(id) : "login"}">${me ? "Message me" : "Sign in to message me"}</a>${spec && me && p.status === "approved" && places.length ? `<button type="button" class="quiet" onclick="document.querySelector('#book').scrollIntoView({behavior:'smooth'})">Request a session</button>` : ""}${spec && saved ? favButton(id, saved.includes(id)) : ""}`}</div></div></div>
      ${photos.length > 1 ? `<div class="gallery" role="group" aria-label="Photos">${photos.map((x, i) => `<button type="button" data-photo="${i}" aria-label="Open photo ${i + 1} of ${photos.length}"><img src="${esc(x.url)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
      ${spec ? `<div class="tabs" role="tablist" aria-label="Profile"><button type="button" role="tab" id="tab-about" aria-controls="panel-about" aria-selected="true">About</button><button type="button" role="tab" id="tab-reviews" aria-controls="panel-reviews" aria-selected="false" tabindex="-1">Reviews (${list.length})</button></div>` : ""}
      <div class="sheet-body" id="panel-about" ${spec ? 'role="tabpanel" aria-labelledby="tab-about"' : ""}><div><h2>About me</h2><p style="white-space:pre-line">${esc(p.about) || "No introduction yet."}</p>${me && p.facts?.hobbies ? `<h2>Hobbies and interests</h2><p style="white-space:pre-line;overflow-wrap:anywhere">${esc(p.facts.hobbies)}</p>` : ""}</div><div><h2>Facts</h2>${factList(p)}</div></div>
      ${spec ? `<div id="panel-reviews" role="tabpanel" aria-labelledby="tab-reviews" hidden><h2>Reviews</h2>${list.length ? `<p class="total">${gems(p.score, 26)} ${(+p.score).toFixed(1)} out of 5</p>` : ""}${list.map(i => `<div class="item">${gems(i.diamonds)}${i.words ? `<p>${esc(i.words)}</p>` : ""}<p class="small">${i.username ? `<strong>${esc(i.username)}</strong>, ` : "From a booked session, "}${month(i.created_at)}</p></div>`).join("") || "<p>No reviews yet. They appear here after a session.</p>"}</div>` : ""}</section>
      ${!spec ? `${mine ? `<p>${!p.listed ? "Your profile is hidden. To let people find you, choose “Edit profile” and change “Who can see my profile.”" : p.public ? "Everyone can see your profile. This is how signed-in members see it. Visitors see fewer facts." : "This is how signed-in members see your profile. Visitors can't see it."}</p>` : me ? safety(p) : ""}</div>` : `<div class="booking">
      <aside class="rope" id="book">${mine ? `<h2>This is you</h2><p>${p.status === "pending" ? "Your profile is waiting for review, so only you can see it." : "This is how cuddlees see your profile."}</p><a class="btn" href="#edit">Edit profile</a>` :
      p.status !== "approved" ? "<p>This specialist isn't taking bookings.</p>" :
      !me ? `<h2>Book ${esc(p.display_name)}</h2><p>Sign up free to send a message or request a session.</p><div class="row"><a class="btn" href="#join">Sign up</a><a class="btn quiet" href="#login">Sign in</a></div>` :
      !places.length ? `<h2>Book ${esc(p.display_name)}</h2><p>Send a message to agree on where to meet.</p><a class="btn" href="#chat-${esc(p.id)}">Message</a>` :
      `<h2>Book ${esc(p.display_name)}</h2><form data-form="book" data-id="${esc(p.id)}">
        ${field("Day", "date", input("date", `type="date" min="${min}" required`))}
        <div class="two">${field("Start", "time", `<select id="time" name="time">${options(times, "18:00")}</select>`)}${field("Length", "hours", `<select id="hours" name="hours">${options([1, 1.5, 2, 3, 4].map(h => [h, hrs(h)]))}</select>`)}</div>
        ${field("Where", "where", `<select id="where" name="where">${options(places)}</select>`)}
        ${field("Note (optional)", "note", `<textarea id="note" name="note" rows="3" maxlength="500"></textarea>`)}
        <p class="total" id="total"></p><button>Request session</button> <a class="btn quiet" href="#chat-${esc(p.id)}">Message</a></form>`}</aside>
      ${me && !mine ? safety(p) : ""}
      </div></div>`}`;
  },

  async join(role = "cuddlee") {
    if (me) return signedIn();
    after = () => { const f = $("[data-form=join]"), show = () => { f.querySelectorAll("[data-for]").forEach(x => { x.hidden = x.dataset.for !== f.elements.role.value; x.querySelectorAll("input,select").forEach(i => i.disabled = x.hidden); }); f.elements.about.required = f.elements.role.value === "connoisseur"; }; f.addEventListener("change", show); show(); };
    return `<div class="wrap narrow"><h1>Join Cashmere Cuddle</h1><form data-form="join">
      <fieldset class="roles"><legend class="hint" style="padding-bottom:8px">I want to</legend>
        <label><input type="radio" name="role" value="cuddlee" ${role === "cuddlee" ? "checked" : ""}><span>Be cuddled<small>Find and book specialists. Free to join.</small></span></label>
        <label><input type="radio" name="role" value="connoisseur" ${role !== "cuddlee" ? "checked" : ""}><span>Be a specialist<small>Set your rate and keep ${100 - parseFloat(pct)}% of every session.</small></span></label></fieldset>
      ${field("Username", "display_name", input("display_name", `required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" title="Letters, numbers and underscores only" autocomplete="username" autocapitalize="none"`), "3 to 20 letters, numbers or underscores. Other members see this, so leave out your last name.")}
      <div class="two">${field("City", "city", input("city", `required maxlength="60" autocomplete="address-level2"`))}${field("State", "state", input("state", `required maxlength="30" autocomplete="address-level1"`))}</div>
      <div data-for="connoisseur">${field("Hourly rate in dollars", "rate", input("rate", `type="number" min="20" max="500" value="100" required`), `<span data-keeps>${keeps(100)}</span> You collect cash at each session. We email you a request for the commission 4 hours later, and you pay it on Cash App within 48 hours. We review each specialist before the profile goes live.`)}</div>
      ${field("Email", "email", input("email", `type="email" required autocomplete="email"`), "Other members never see your email.")}
      ${field("Password", "password", input("password", `type="password" required minlength="8" autocomplete="new-password"`), store.preview ? "This is a preview, so make one up. It isn't saved." : "At least 8 characters.")}
      <h2 style="margin-top:36px">Your profile</h2><p>${store.preview ? "" : "It goes live after you confirm your email. "}You can add photos then, and change anything later.</p>
      ${field("About you", "about", `<textarea id="about" name="about" rows="5" maxlength="1500"></textarea>`, `<span data-for="cuddlee">Optional. Anyone who can see your profile can read this.</span><span data-for="connoisseur">What is a session with you like?</span>`)}
      <div data-for="connoisseur">${field("Schedule notes (optional)", "hours", input("hours", `maxlength="120" placeholder="Evenings start at 6 PM"`))}</div>
      <label class="check"><input type="checkbox" name="can_host"><span>I can host at my place</span></label><label class="check"><input type="checkbox" name="can_travel"><span>I can travel to others</span></label>
      <div data-for="cuddlee">${visibleField({})}</div>
      <details style="margin:22px 0"><summary>Add more about you (optional)</summary>${moreDetails({})}</details>
      <div data-for="connoisseur"><label class="check"><input type="checkbox" name="terms" required><span>I agree to the <button type="button" class="link rules-link" data-terms>commission terms</button>: ${pct} of each session, paid on Cash App within 48 hours of our request.</span></label></div>
      <label class="check"><input type="checkbox" name="adult" required><span>I am 18 or older.</span></label>
      <label class="check"><input type="checkbox" name="agreed" required><span>I agree to the <button type="button" class="link rules-link" data-rules>rules</button> and the <a href="../terms.html" target="_blank" rel="noopener">Terms &amp; Conditions</a>. Every session is strictly platonic.</span></label>
      <p class="small">See how we use your information in our <a href="../privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>
      <p><button>Create account</button></p></form><p>Already a member? <a href="#login">Sign in</a></p></div>`;
  },

  async login() {
    if (me) return signedIn();
    return `<div class="wrap narrow"><h1>Sign in</h1>${store.badLink ? "<p>That email link has expired or was already used. If you've already confirmed your email, sign in below.</p>" : ""}${store.preview ? "<p>In this preview, any email and password signs you in as Sam, a sample cuddlee. Don't use a real password.</p>" : ""}<form data-form="login">
      ${field("Username or email", "email", input("email", `required autocomplete="username" autocapitalize="none"`))}${field("Password", "password", input("password", `type="password" required autocomplete="current-password"`))}
      <button>Sign in</button></form><p style="margin-top:20px"><a href="#forgot">Forgot your password?</a></p><p>New here? <a href="#join">Sign up</a></p></div>`;
  },
  async forgot() { return `<div class="wrap narrow"><h1>Reset your password</h1>${store.badLink ? "<p><strong>That link has expired or was already used.</strong> Enter your email and we'll send a new one.</p>" : ""}<form data-form="forgot">${field("Email", "email", input("email", `type="email" required autocomplete="email"`))}<button>Email me a link</button></form></div>`; },
  async newpass() { return `<div class="wrap narrow"><h1>Choose a new password</h1><form data-form="newpass">${field("New password", "password", input("password", `type="password" required minlength="8" autocomplete="new-password"`))}<button>Save password</button></form></div>`; },

  async sessions() {
    if (!me) return pages.login();
    const all = (await store.bookings()).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const bank = me.role === "connoisseur" ? await store.bank() : null;
    const past = b => ended(b) || ["declined", "cancelled"].includes(b.status);
    const row = b => { const host = b.connoisseur === me.id; return `<div class="item"><div class="row"><h3 style="margin:0">${host ? "" : "Cuddle with "}${esc(b.other.display_name)}</h3><span class="badge ${b.status}">${{ requested: ended(b) ? "Expired" : host ? "Wants to book you" : "Waiting for a reply", accepted: ended(b) ? "Finished" : "Accepted", declined: "Declined", cancelled: "Cancelled" }[b.status]}</span></div>
      <p>${when(b.starts_at)}, ${hrs(b.hours)}, ${money(b.rate * b.hours)} at ${(b.place === "host") === host ? "your place" : "their place"}</p>${host ? commissionLine(b) : ""}${b.note ? `<p>“${esc(b.note)}”</p>` : ""}
      <div class="row">${!past(b) && b.status === "requested" && host ? `<button data-act="accepted" data-id="${b.id}">Accept</button><button class="quiet" data-act="declined" data-id="${b.id}">Decline</button>` : !past(b) ? `<button class="quiet" data-act="cancelled" data-id="${b.id}" data-sure="Yes, cancel it">Cancel session</button>` : ""}
      ${b.other.id ? `<a href="#chat-${esc(b.other.id)}">Message ${esc(b.other.display_name)}</a>` : ""}</div>
      ${!host && b.status === "accepted" && ended(b) ? b.rated ? "<p>You left an impression. Thank you.</p>" : `<form data-form="impression" data-id="${b.id}" class="rope" style="margin-top:16px"><fieldset><legend>Your impression of ${esc(b.other.display_name)}</legend><div class="pick">${words.map((w, i) => `<label title="${w}"><input type="radio" name="diamonds" value="${i + 1}" required aria-label="${i + 1} ${i ? "diamonds" : "diamond"}: ${w}">${gem()}</label>`).join("")}</div><p class="hint" data-word>Choose one to five diamonds</p></fieldset>${field("A few words (optional)", "w-" + b.id, `<textarea id="w-${b.id}" name="words" rows="2" maxlength="500"></textarea>`, "Shown on their profile with your username.")}<button>Leave impression</button></form>` : ""}</div>`; };
    const next = all.filter(b => !past(b)), old = all.filter(past).reverse();
    return `<div class="wrap narrow"><h1>Sessions</h1>${me.status === "paused" ? `<p class="rope"><strong>Your account is suspended until your commission is paid.</strong> You're hidden from search and can't accept new sessions. Sessions you already accepted are still on.</p>` : ""}${bank?.required && !bank.linked ? bankBox(bank) : ""}<h2>Coming up</h2>${next.map(row).join("") || `<p>Nothing booked. ${me.role === "connoisseur" ? "Requests from cuddlees will appear here." : `<a href="#find">Find a specialist</a>`}</p>`}${old.length ? `<h2 style="margin-top:36px">Past</h2>${old.map(row).join("")}` : ""}</div>`;
  },

  async favorites() {
    if (!me) return pages.login();
    const ids = await store.favorites() || [], list = (await store.members()).filter(p => ids.includes(p.id));
    return `<div class="wrap"><h1>Favorites</h1>${list.length ? `<p>Only you can see this list.</p><div class="grid">${list.map(p => `<div>${card(p)}<p style="margin-top:8px"><button class="link" data-act="unfavorite" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.display_name)} from favorites">Remove</button></p></div>`).join("")}</div>` : `<p>No favorites to show. When you find a specialist you like, choose “Save to favorites” on their profile.</p><p><a class="btn" href="#find">Find a specialist</a></p>`}</div>`;
  },

  async visitors() {
    if (!me) return pages.login();
    const list = await store.visitors();
    const row = v => `${face(v, "tiny")}<div><strong>${esc(v.display_name)}</strong><p>${when(v.visited_at)}</p></div>`;
    return `<div class="wrap narrow"><h1>Visitors</h1>${!list ? "<p>Visitors aren't available yet. Please check back soon.</p>" : list.length ? `<p>The last 20 members who opened your page. Only you can see this list.</p>${list.map(v => v.can_open ? `<a class="thread" href="#c-${esc(v.id)}">${row(v)}</a>` : `<div class="thread">${row(v)}</div>`).join("")}` : "<p>No visitors yet. Members who open your page will appear here.</p>"}</div>`;
  },

  async messages() {
    if (!me) return pages.login();
    const last = new Map(); for (const m of await store.messages()) { last.delete(m.other.id); last.set(m.other.id, m); }
    return `<div class="wrap narrow"><h1>Messages</h1>${[...last.values()].reverse().map(m => `<a class="thread" href="#chat-${esc(m.other.id)}">${face(m.other, "tiny")}<div><strong>${esc(m.other.display_name)}</strong><p>${esc(m.body)}</p></div>${m.recipient === me.id && !m.read_at ? `<span class="count">New</span>` : ""}</a>`).join("") || `<p>No messages yet. Start a chat from a <a href="#find">specialist's profile</a>.</p>`}</div>`;
  },
  async chat(id) {
    if (!me) return pages.login();
    const p = await store.get(id); if (!p || id === me.id) return missing();
    const log = async () => (await store.messages()).filter(m => m.other.id === id).map(m => `<div class="msg ${m.sender === me.id ? "mine" : ""}">${esc(m.body)}<small>${when(m.created_at)}</small></div>`).join("") || `<p>Say hello and share what you're looking for.</p>`;
    const first = await log(); await store.markRead(id);
    after = () => { const l = $("#log"); l.scrollTop = l.scrollHeight; timer = setInterval(async () => { try { const h = await log(); if (l.isConnected && l.innerHTML !== h && l.dataset.h !== h) { l.innerHTML = l.dataset.h = h; l.scrollTop = l.scrollHeight; store.markRead(id); } } catch {} }, live ? 12000 : 3000); l.dataset.h = first; };
    return `<div class="wrap narrow"><p><a href="#messages">All messages</a></p><div class="row" style="margin-bottom:14px">${face(p, "tiny")}<h1 style="margin:0">${esc(p.display_name)}</h1>${p.role === "connoisseur" || p.listed ? `<a href="#c-${esc(id)}">View profile</a>` : ""}</div>
      <div id="log" tabindex="0" aria-label="Conversation">${first}</div><form data-form="chat" data-id="${esc(id)}">${field("Message", "body", `<textarea id="body" name="body" rows="3" maxlength="2000" required></textarea>`)}<button>Send</button></form>${safety(p)}</div>`;
  },

  // Your own page as others see it. Until it's finished, the form shows instead.
  async profile() { return !me ? pages.login() : profileDone(me) && !undecided() ? pages.connoisseur(me.id) : pages.edit(); },

  async edit() {
    if (!me) return pages.login();
    const c = me.role === "connoisseur", bank = c ? await store.bank() : null;
    return `<div class="wrap narrow"><h1>Edit your profile</h1>${profileDone(me) ? "" : `<p class="rope"><strong>Your profile isn't active yet.</strong> Fill in your ${c ? "city, state and introduction, and agree to the commission terms" : "city and state"} below, then choose Save profile.</p>`}${c && me.status === "pending" ? "<p><strong>Waiting for review.</strong> Add a photo and an introduction now. Cuddlees will see you once you're approved.</p>" : ""}${me.status === "suspended" ? "<p><strong>Your account is suspended.</strong> Email us if you think this is a mistake.</p>" : ""}${me.status === "paused" ? `<p class="rope"><strong>Your account is suspended until your commission is paid.</strong> <a href="#sessions">Pay on your Sessions page.</a> You're hidden from search and can't accept new sessions. Sessions you already accepted are still on.</p>` : ""}
      <div id="photos">${photoBox(await store.photos(me))}</div>
      ${bankBox(bank)}
      <form data-form="profile">${field("Username", "display_name", input("display_name", `required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" title="Letters, numbers and underscores only" value="${esc(me.display_name)}"`))}
      <div class="two">${field("City", "city", input("city", `required maxlength="60" value="${esc(me.city)}"`))}${field("State", "state", input("state", `required maxlength="30" value="${esc(me.state)}"`))}</div>
      ${field(c ? "Introduction" : "About you (optional)", "about", `<textarea id="about" name="about" rows="5" maxlength="1500" ${c ? "required" : ""}>${esc(me.about)}</textarea>`, c ? "What is a session with you like?" : "Anyone who can see your profile can read this. If you hide your profile, only people you contact can.")}
      ${c ? `<div class="two">${field("Hourly rate in dollars", "rate", input("rate", `type="number" min="20" max="500" required value="${+me.rate}"`), `<span data-keeps>${keeps(me.rate)}</span>`)}${field("Schedule notes", "hours", input("hours", `maxlength="120" value="${esc(me.hours)}" placeholder="Evenings start at 6 PM"`))}</div>` : ""}
      <label class="check"><input type="checkbox" name="can_host" ${me.can_host ? "checked" : ""}><span>I can host at my place</span></label><label class="check"><input type="checkbox" name="can_travel" ${me.can_travel ? "checked" : ""}><span>I can travel to ${c ? "cuddlees" : "others"}</span></label>
      ${me.details ? searchDetails(c) : ""}
      ${c ? me.terms_agreed_at ? `<p class="small">You agreed to the <button type="button" class="link rules-link" data-terms>commission terms</button> on ${longDay(me.terms_agreed_at)}.</p>` : `<label class="check"><input type="checkbox" name="terms" required><span>I agree to the <button type="button" class="link rules-link" data-terms>commission terms</button>: ${pct} of each session, paid on Cash App within 48 hours of our request.</span></label>` : ""}
      <p class="row"><button>Save profile</button><a href="#c-${esc(me.id)}">View your profile</a></p></form>
      <div class="item"><button class="link" data-act="delete" data-sure="Yes, delete everything">Delete my account</button><p class="small">This removes your profile, messages and sessions for good.</p></div></div>`;
  },

  async rules() {
    return `<div class="wrap"><h1>Rules and safety</h1>${window.CASHMERE_RULES}</div>`;
  },

  async terms() { return `<div class="wrap narrow"><h1>Commission terms</h1>${window.CASHMERE_TERMS}</div>`; },

  async admin() {
    if (!admin) return missing();
    const { pending, reports, due } = await store.adminData();
    return `<div class="wrap narrow"><h1>Review desk</h1><h2>New specialists</h2>${pending.map(p => `<div class="item"><div class="row">${face(p, "tiny")}<h3 style="margin:0">${esc(p.display_name)}</h3><span>${place(p)}, $${+p.rate}/hour</span></div><p>${esc(p.about) || "No introduction yet."}</p><div class="row"><button data-act="approve" data-id="${esc(p.id)}">Approve</button><button class="quiet" data-act="suspend" data-id="${esc(p.id)}" data-sure="Yes, turn down">Turn down</button><a href="#c-${esc(p.id)}">See full profile</a><a href="#chat-${esc(p.id)}">Message</a></div></div>`).join("") || "<p>No one is waiting.</p>"}
      <h2 style="margin-top:36px">Commission due</h2>${due.length ? `<p class="total">${money(due.reduce((t, b) => t + +b.commission, 0))} from ${due.length} finished ${due.length === 1 ? "session" : "sessions"}</p>` : ""}${due.map(dueRow).join("") || "<p>Nothing is owed right now.</p>"}
      <h2 style="margin-top:36px">Reports</h2>${reports.map(r => `<div class="item"><h3>${esc(r.reason)}: ${esc(r.member?.display_name || "Former member")}</h3><p>${esc(r.details)}</p><p class="small">${when(r.created_at)}</p><div class="row">${r.member ? `<button data-act="suspend" data-id="${esc(r.member.id)}" data-sure="Yes, suspend">Suspend member</button>` : ""}<button class="quiet" data-act="resolve" data-id="${esc(r.id)}">Mark resolved</button></div></div>`).join("") || "<p>No open reports.</p>"}</div>`;
  }
};
const words = ["Not for me", "Fell short", "Pleasant", "Warm and caring", "Pure cashmere"];
const dueRow = b => {
  const btn = (act, text, sure) => `<button class="quiet" data-act="${act}" data-id="${esc(b.id)}" ${sure ? `data-sure="${sure}"` : ""}>${text}</button>`;
  const name = esc(b.display_name), stuck = !b.requested_at && b.mail_tries >= 5;
  const state = { claimed: `${name} says this is paid. Check Cash App for ${money(b.commission)}.`,
    review: `${name} says this session didn't happen.${b.rated ? " The cuddlee left an impression, so it may have." : ""}`,
    due: b.overdue ? "Not paid in time. Their account is suspended until you mark this as received." : b.due_by ? `Request sent. Due by ${when(b.due_by)}.` : stuck ? "The request email couldn't be sent. Message them, then send it again." : "The request goes out 4 hours after the session." }[b.status];
  const got = btn("received", "Mark as received"), waive = btn("waive", "Waive", "Yes, waive it");
  const does = { claimed: got + btn("charge", "Not received", "Yes, ask again"), review: btn("waive", "Waive commission") + btn("charge", "Charge it", "Yes, charge it"), due: got + waive + (stuck ? btn("charge", "Send it again") : "") }[b.status];
  return `<div class="item"><h3>${name}: ${money(b.commission)}</h3><p>${when(b.starts_at)}, ${money(b.total)} session</p><p><strong>${state}</strong></p><div class="row">${does}<a href="#chat-${esc(b.connoisseur)}">Message</a></div></div>`;
};
const ticks = (label, id, list, chosen = "") => `<fieldset><legend>${label}</legend><div class="row">${list.map(x => `<label class="check"><input type="checkbox" name="${id}_${x}" ${chosen.split(", ").includes(x) ? "checked" : ""}><span>${x}</span></label>`).join("")}</div></fieldset>`;
// The optional profile answers that the search filters use
const searchDetails = (c, d = me.details) => (c ? "" : visibleField(d)) + moreDetails(d);
const visibleField = d => {
  // Members who were visible before "Everyone" existed stay members-only until they choose it
  const seen = !d.listed_chosen || (d.listed && d.public) ? "everyone" : d.listed ? "members" : "hidden";
  return field("Who can see my profile", "visible", `<select id="visible" name="visible">${options([["everyone", "Everyone, even without an account"], ["members", "Signed-in members only"], ["hidden", "Hide my profile"]], seen)}</select>`, "Everyone: anyone on the internet can see your username, main photo, introduction, city, age and when you were last online. Someone you blocked could still see it while signed out. You can change this at any time.");
};
const moreDetails = d => {
  const facts = { ...d.facts, gender: genderOf(d.facts) }, pick = (id, list) => `<select id="${id}" name="${id}">${options([["", "Prefer not to say"], ...list.map(x => [x, x])], d[id] || "")}</select>`;
  return `<fieldset style="margin-top:22px"><legend>More about you (optional)</legend><p class="hint">Signed-in members see these on your profile. Visitors only see your age and second location. Blank answers are left out.</p>
      ${field("Date of birth", "birth_date", input("birth_date", `type="date" value="${esc(d.birth_date)}" autocomplete="bday"`), "Your profile shows your age, never your birthday.")}
      <div class="two">${field("Orientation", "orientation", pick("orientation", ORIENTATIONS), "Used for search only. It isn't shown on your profile, but signed-in members can search by it.")}${field("Ethnicity", "ethnicity", pick("ethnicity", ETHNICITIES))}</div>
      <div class="two">${FACTS.map(([id, label, list]) => field(label, "f_" + id, list ? `<select id="f_${id}" name="f_${id}">${options([["", "Prefer not to say"], ...list.map(x => [x, x])], facts[id] || "")}</select>` : input("f_" + id, `maxlength="80" value="${esc(facts[id])}" ${id === "city2" ? 'placeholder="Los Angeles, CA"' : ""}`))).join("")}</div>
      ${field("Hobbies and interests", "f_hobbies", `<textarea id="f_hobbies" name="f_hobbies" rows="4" maxlength="500" placeholder="Hiking, cooking, old movies, board games">${esc(facts.hobbies)}</textarea>`)}
      ${ticks("Days available", "day", DAYS, facts.days)}${ticks("Times available", "time", TIMES, facts.times)}
      <p class="small">When you open someone's page, your username appears in their Visitors list.</p></fieldset>`;
};
const favButton = (id, on) => `<button type="button" class="quiet" data-act="favorite" data-id="${esc(id)}" aria-pressed="${on}">${on ? "♥ Saved" : "♡ Save to favorites"}</button>`;
const MAX_PHOTOS = 20; // the limit itself is in supabase/photos.sql
// The photo part of the Profile page. It redraws by itself, so the form below keeps what was typed.
const photoBox = list => `<div class="top">${face(me)}<div>${!list ? field("Photo", "photo", `<input id="photo" type="file" accept="image/jpeg,image/png,image/webp">`, "JPG, PNG or WebP. A clear, clothed photo of you.") :
  field(`Photos (${list.length} of ${MAX_PHOTOS})`, "photo", `<input id="photo" type="file" multiple accept="image/jpeg,image/png,image/webp" ${list.length >= MAX_PHOTOS ? "disabled" : ""}>`,
    list.length >= MAX_PHOTOS ? "You've reached 20 photos. Remove one to add another." : "Choose one or several JPG, PNG or WebP pictures. Clear, clothed photos only.")}</div></div>
  ${list?.length ? `<ul class="my-photos">${list.map((x, i) => `<li><img src="${esc(x.url)}" alt="Your photo ${i + 1}" loading="lazy">${x.main ? `<strong>Main photo</strong>` : `<button type="button" class="link" data-act="mainphoto" data-id="${esc(x.id)}" aria-label="Make photo ${i + 1} the main photo">Make main</button>`}<button type="button" class="link" data-act="removephoto" data-id="${esc(x.id)}" data-sure="Yes, remove" aria-label="Remove photo ${i + 1}">Remove</button></li>`).join("")}</ul>` : ""}`;
const redrawPhotos = async () => { me = await store.me(); const list = await store.photos(me), box = $("#photos"); if (box) box.innerHTML = photoBox(list); };

// Makes a picture web-sized before it's uploaded. This also drops hidden data, such as where it was taken.
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error(`${file.name} isn't a JPG, PNG or WebP picture.`);
  let pic; try { pic = await createImageBitmap(file); } catch { throw Error(`${file.name} couldn't be opened.`); }
  const scale = Math.min(1, 1600 / Math.max(pic.width, pic.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(pic.width * scale)); c.height = Math.max(1, Math.round(pic.height * scale));
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height); pic.close();
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(Error(`${file.name} couldn't be saved.`)), "image/jpeg", .85));
}
async function addPhotos(picker) {
  const have = await store.photos(me), chosen = [...picker.files], files = have ? chosen.slice(0, MAX_PHOTOS - have.length) : chosen.slice(0, 1);
  let added = 0, problem = ""; picker.disabled = true;
  for (const file of files) {
    toast(`Uploading ${added + 1} of ${files.length}…`);
    try { const small = await shrink(file); await (have ? store.addPhoto(small) : store.savePhoto(small)); added++; } catch (err) { problem = err.message; }
  }
  await redrawPhotos();
  const skipped = chosen.length - files.length;
  toast([`${added} ${added === 1 ? "photo" : "photos"} added.`, problem, skipped > 0 && have ? `${skipped} didn't fit in the ${MAX_PHOTOS}-photo limit.` : ""].filter(Boolean).join(" "));
}

// Full-size viewer on a member's page
function openPhotos(list, start, name) {
  let i = start; const d = document.createElement("dialog"); d.className = "viewer"; d.setAttribute("aria-label", `Photos of ${name}`);
  d.innerHTML = `<img><div class="row"><button type="button" data-step="-1">Previous</button><span aria-live="polite"></span><button type="button" data-step="1">Next</button><button type="button" data-close>Close</button></div>`;
  const show = step => { i = (i + step + list.length) % list.length; const img = d.querySelector("img"); img.src = list[i].url; img.alt = `${name}, photo ${i + 1} of ${list.length}`; d.querySelector("span").textContent = `${i + 1} of ${list.length}`; };
  d.querySelectorAll("[data-step]").forEach(b => { b.hidden = list.length < 2; b.addEventListener("click", () => show(+b.dataset.step)); });
  d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
  d.addEventListener("keydown", e => { if (e.key === "ArrowLeft") show(-1); if (e.key === "ArrowRight") show(1); });
  addEventListener("hashchange", () => d.close(), { once: true });
  d.addEventListener("close", () => d.remove()); document.body.append(d); show(0); d.showModal();
}
const missing = () => `<div class="wrap"><h1>Page not found</h1><p>This member may have left. <a href="#find">Find a specialist</a></p></div>`;
const signedIn = () => `<div class="wrap"><h1>You're signed in as ${esc(me.display_name)}</h1><p><a class="btn" href="#find">Find a specialist</a></p></div>`;
const safety = p => `<details style="margin-top:28px"><summary>Report or block ${esc(p.display_name)}</summary><form data-form="report" data-id="${esc(p.id)}" style="margin-top:14px">${field("What happened?", "reason", `<select id="reason" name="reason">${options(["Sexual request or behavior", "Made me feel unsafe", "Fake profile", "Didn't show up", "Something else"].map(x => [x, x]))}</select>`)}${field("Details", "details", `<textarea id="details" name="details" rows="3" maxlength="1500" required></textarea>`)}<div class="row"><button>Send report</button><button type="button" class="quiet" data-act="block" data-id="${esc(p.id)}" data-sure="Yes, block">Block member</button></div></form></details>`;

/* ---------- Emails the owner ---------- */
// Sends the hidden "new-connoisseur" form in members/index.html. Netlify emails it to the owner.
const tellOwner = p => { if (live) fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ "form-name": "new-connoisseur", username: p.display_name, city: p.city, state: p.state, rate: p.rate, introduction: p.about }) }).catch(() => {}); };

/* ---------- What forms do ---------- */
// The optional answers, and who can see the profile
const detailsFrom = f => ({ birth_date: f.birth_date || null, orientation: f.orientation || null, ethnicity: f.ethnicity || null, listed: ["everyone", "members"].includes(f.visible), public: f.visible === "everyone",
  facts: { ...Object.fromEntries(FACTS.map(([k]) => [k, (f["f_" + k] || "").trim()])), hobbies: (f.f_hobbies || "").trim(), days: DAYS.filter(x => f["day_" + x]).join(", "), times: TIMES.filter(x => f["time_" + x]).join(", ") } });
const forms = {
  async search(f) { searchFor = f; go("find"); },
  // The account and the profile are filled in together. The profile waits until the email is confirmed.
  async join(f) {
    const c = f.role === "connoisseur", details = detailsFrom(f);
    if (details.birth_date && ageOf(details.birth_date) < 18) throw Error("Members must be 18 or older. Check your date of birth.");
    const about = { about: f.about.trim(), hours: (f.hours || "").trim(), can_host: !!f.can_host, can_travel: !!f.can_travel };
    const r = await store.signUp(f);
    if (r.ready) { // no email to confirm, so save it now
      me = await store.me();
      if (me.details) await store.saveDetails(details);
      await store.saveProfile({ ...about, city: f.city, state: f.state, ...(c ? { rate: +f.rate } : {}) }); if (f.terms) await store.agreeTerms();
      if (c) tellOwner({ ...f, ...about });
      toast(c ? "Welcome. We'll review your profile before it goes live." : "Welcome. Your profile is live."); return go("profile");
    }
    const kept = await store.keepProfile(r.id, { ...about, terms: !!f.terms, details });
    const next = !kept ? "Open it to confirm your email, then complete your profile." : c ? "Open it to confirm your email. We'll then review your profile before it goes live." : details.listed ? "Open it to confirm your email, and your profile goes live." : "Open it to confirm your email and start using your account. Your profile stays hidden, as you chose.";
    view.innerHTML = `<div class="wrap narrow"><h1>Check your email</h1><p>We sent a link to <strong>${esc(f.email)}</strong>. ${next}</p>${kept ? "<p>You can add photos after that.</p>" : ""}<p class="small">Can't find it? Look in your spam folder.</p></div>`; scrollTo(0, 0);
  },
  async login(f) { await store.logIn(f.email, f.password); go("home"); },
  async topic(f) { needProfile(); const id = await store.addTopic(f.title.trim(), f.body.trim()); toast("Discussion posted."); go("topic-" + id); },
  // Sends the hidden "contact" form in members/index.html. Netlify emails it to the owner.
  async contact(f) {
    const sorry = "Your message couldn't be sent. Please try again, or email cashmere.2026.cuddle@gmail.com.";
    if (live) {
      if (/^(localhost|127\.)/.test(location.hostname)) throw Error("Messages can only be sent from the published site, not from a test page on your computer.");
      const r = await fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ "form-name": "contact", subject: "Message from cashmerecuddle.com", ...f }) }).catch(() => null);
      if (!r?.ok) throw Error(sorry);
    }
    view.innerHTML = `<div class="wrap narrow"><h1>Message sent</h1><p>Thank you. We'll reply to ${esc(f.email)}.</p><p><a class="btn" href="#home">Back to home</a></p></div>`;
  },
  async reply(f, id) { needProfile(); await store.addReply(id, f.body.trim()); toast("Reply posted."); await render(); },
  async reportpost(f) { await store.report(f.who, "Forum post", `In “${f.title}”: ${f.details}`); toast("Report sent. We'll look into it."); await render(); },
  async forgot(f) { await store.forgot(f.email); toast(store.preview ? "Preview only: no email was sent." : "If that email has an account, a link is on its way."); },
  async newpass(f) { await store.newPassword(f.password); toast("Password saved."); go("find"); },
  async book(f, id) { needProfile(); const t = new Date(`${f.date}T${f.time}`); if (t < Date.now()) throw Error("Choose a time in the future."); await store.book({ connoisseur: id, starts_at: t.toISOString(), hours: +f.hours, place: f.where, note: f.note.trim() }); toast("Session requested."); go("sessions"); },
  async chat(f, id) { needProfile(); const b = f.body.trim(); if (!b) return; await store.send(id, b); await render(); $("#body").focus(); },
  async impression(f, id) { const b = (await store.bookings()).find(x => x.id === id); await store.leaveImpression(b, +f.diamonds, f.words.trim()); toast("Impression left. Thank you."); render(); },
  async profile(f) {
    const out = { display_name: f.display_name, city: f.city, state: f.state, about: f.about, can_host: !!f.can_host, can_travel: !!f.can_travel };
    if (me.role === "connoisseur") Object.assign(out, { rate: +f.rate, hours: f.hours });
    const newlyDone = me.role === "connoisseur" && me.status === "pending" && !profileDone(me);
    if (me.details) await store.saveDetails(detailsFrom(f));
    await store.saveProfile(out); if (f.terms) await store.agreeTerms(); if (newlyDone) tellOwner(out);
    toast(me.role === "cuddlee" ? "Profile saved. Your profile is active." : me.status === "pending" ? "Profile saved. We'll review it before it goes live." : "Profile saved."); go("profile");
  },
  async report(f, id) { await store.report(id, f.reason, f.details); toast("Report sent. We'll look into it."); render(); }
};
/* ---------- What buttons do ---------- */
const acts = {
  accepted: id => store.setBooking(id, "accepted"), declined: id => store.setBooking(id, "declined"), cancelled: id => store.setBooking(id, "cancelled"),
  approve: id => store.setStatus(id, "approved"), suspend: id => store.setStatus(id, "suspended"), resolve: id => store.resolve(id), received: id => store.settle(id, "paid"), waive: id => store.settle(id, "waived"), charge: id => store.settle(id, "due"),
  async nosession(id) { await store.didntHappen(id); toast("Thanks. We'll check before taking any commission."); },
  async claimpaid(id) { await store.claimPaid(id); toast("Thank you. We'll check and confirm it."); },
  async linkbank() { await store.linkBank(); if (store.preview) toast("In the live site, Stripe's secure page opens here."); return live; },
  async mainphoto(id) { await store.mainPhoto(id); await redrawPhotos(); toast("Main photo changed."); return true; },
  async removephoto(id) { await store.removePhoto(id); await redrawPhotos(); toast("Photo removed."); return true; },
  async deltopic(id) { await store.removeTopic(id); toast("Discussion deleted."); go("forum"); return true; },
  async delreply(id) { await store.removeReply(id); toast("Reply deleted."); },
  async favorite(id) {
    const b = $("[data-act=favorite]"), on = b.getAttribute("aria-pressed") !== "true";
    await store.setFavorite(id, on); toast(on ? "Saved to your favorites." : "Removed from your favorites.");
    b.outerHTML = favButton(id, on); $("[data-act=favorite]")?.focus(); return true;
  },
  async unfavorite(id) { await store.setFavorite(id, false); toast("Removed from your favorites."); },
  async block(id) { await store.block(id); toast("Member blocked."); go("find"); return true; },
  async logout() { await store.logOut(); lastSearch = {}; go("home"); return true; },
  async delete() { await store.deleteAccount(); toast("Account deleted."); go("home"); return true; },
  async reset() { store.reset(); go("home"); return true; }
};
let searchFor = {}, lastSearch = {}, after = null, reminded = false;
// A cuddlee who hasn't saved since they could choose who sees their profile
const undecided = () => me?.role === "cuddlee" && me.details?.listed_chosen === false;
const needProfile = () => { if (!profileDone(me)) throw Error("Complete and save your profile first. Open Profile in the menu."); };
// Greets new members after they confirm their email, and once per visit until the profile is saved
function remindProfile(name) {
  if (!me || (profileDone(me) && !undecided()) || reminded || ["profile", "edit", "newpass", "rules", "terms", "contact"].includes(name)) return;
  reminded = true;
  $("#finish-title").textContent = profileDone(me) ? "Choose who can see your profile" : "Welcome! One more step";
  $("#finish-text").textContent = profileDone(me) ? "Open your profile, choose who can see it, and save. It can be everyone, signed-in members only, or no one." : me.role === "connoisseur" ? "You must complete your profile and save it before it can become active. We then review it before cuddlees can see you."
    : "You must complete your profile and save it before it becomes active. Then you can message and book specialists.";
  $("#finish").showModal();
}

/* ---------- Drawing the page ---------- */
async function render() {
  const mine = ++turn, name = location.hash.slice(1) || "home";
  clearInterval(timer); after = null;
  let html;
  try {
    me = await store.me(); admin = await store.isAdmin();
    html = name.startsWith("c-") ? await pages.connoisseur(name.slice(2)) : name.startsWith("topic-") ? await pages.topic(name.slice(6)) : name.startsWith("chat-") ? await pages.chat(name.slice(5)) :
      name === "join-connoisseur" ? await pages.join("connoisseur") : name === "find" ? await pages.find(0, searchFor) :
      ["home", "join", "login", "forgot", "newpass", "sessions", "messages", "favorites", "visitors", "members", "forum", "newtopic", "contact", "profile", "edit", "rules", "terms", "admin"].includes(name) ? await pages[name]() : await pages.home();
  } catch (e) { html = `<div class="wrap"><h1>This page didn't load</h1><p>${esc(e.message)}</p><button data-act="retry">Try again</button></div>`; after = null; }
  if (mine !== turn) return;
  if (name === "find") searchFor = {};
  view.innerHTML = html; after?.(); drawNav(name); remindProfile(name);
}
async function drawNav(name) {
  const link = (to, text, extra = "") => `<a href="#${to}" ${name === to || (to === "profile" && me && ["edit", "c-" + me.id].includes(name)) ? 'aria-current="page"' : ""}>${text}${extra}</a>`;
  let unread = 0, asks = 0;
  if (me) try { unread = new Set((await store.messages()).filter(m => m.recipient === me.id && !m.read_at).map(m => m.sender)).size; asks = (await store.bookings()).filter(b => b.connoisseur === me.id && b.status === "requested" && !ended(b)).length; } catch {}
  const n = c => c ? ` <span class="count">${c}</span>` : "";
  $("#nav").innerHTML = (me ? link("home", "Home") : "") + link("members", "Members") + link("find", "Find a specialist") + (me ? link("sessions", "Sessions", n(asks)) + link("messages", "Messages", n(unread)) + link("favorites", "Favorites") + link("visitors", "Visitors") + link("forum", "Forum") + link("profile", "Profile") + (admin ? link("admin", "Review desk") : "") + `<button class="link" data-act="logout">Sign out</button>` : link("login", "Sign in") + `<a class="btn" href="#join">Sign up</a>`);
  if (store.preview) { const s = $("#as"); if (s) s.value = ["c1", "s1", "a1"].includes(me?.id) ? me.id : ""; }
}

document.addEventListener("submit", async e => {
  const f = e.target.closest("[data-form]"); if (!f) return; e.preventDefault();
  const b = f.querySelector("button:not([type=button])"); b.disabled = true; f.querySelector(".error")?.remove();
  try { await forms[f.dataset.form](Object.fromEntries(new FormData(f)), f.dataset.id); }
  catch (err) { b.insertAdjacentHTML("beforebegin", `<p class="error" role="alert">${esc(err.message)}</p>`); }
  b.disabled = false;
});
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "retry") return render();
  if (b.dataset.sure) { b.textContent = b.dataset.sure; delete b.dataset.sure; return; } // second click confirms
  b.disabled = true;
  try { if (!await acts[b.dataset.act](b.dataset.id)) await render(); } catch (err) { toast(err.message); b.disabled = false; }
});
document.addEventListener("input", e => { if (e.target.id === "rate" && e.target.type === "number") document.querySelector("[data-keeps]").textContent = keeps(+e.target.value); });
document.addEventListener("change", async e => {
  if (e.target.name === "diamonds") {
    const n = +e.target.value, f = e.target.form;
    f.querySelectorAll(".pick svg").forEach((s, i) => s.setAttribute("class", i < n ? "gem-on" : ""));
    f.querySelector("[data-word]").textContent = words[n - 1];
  }
  if (e.target.id === "photo" && e.target.files[0]) {
    try { await addPhotos(e.target); } catch (err) { toast(err.message); }
  }
  if (e.target.id === "as") { store.as(e.target.value); go(e.target.value === "a1" ? "admin" : e.target.value ? "sessions" : "home"); }
});
addEventListener("hashchange", async () => { await render(); scrollTo(0, 0); view.focus({ preventScroll: true }); });

(async () => {
  // Never show sample members on the real domain
  if (store.preview && /(^|\.)cashmerecuddle\.com$/.test(location.hostname)) { view.innerHTML = `<div class="wrap"><h1>Opening soon</h1><p>Our members area is almost ready. <a href="/">Back to the homepage</a></p></div>`; return; }
  if (store.preview) {
    $("#preview").hidden = false;
    $("#preview").innerHTML = `<span>Preview with sample members. Nothing is sent.</span><label for="as" style="color:#fff">View as</label><select id="as"><option value="">Visitor</option><option value="c1">Sam, a cuddlee</option><option value="s1">Marisol, a specialist</option><option value="a1">Site owner</option></select><button class="link" data-act="reset" style="color:#fff">Start over</button>`;
  }
  try { await store.init(page => location.hash = page); } catch (e) { view.innerHTML = `<div class="wrap"><p>${esc(e.message)}</p></div>`; return; }
  await render();
  if (store.confirmed && me) { // they just confirmed their email
    const c = me.role === "connoisseur";
    if (profileDone(me)) { if (c) tellOwner(me); toast(c ? "Email confirmed. We'll review your profile before it goes live." : me.details?.listed ? "Email confirmed. Your profile is live." : "Email confirmed. Your account is ready."); }
  }
})();
}
