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
const card = p => `<a class="person" href="#c-${esc(p.id)}">${face(p)}<h3>${esc(p.display_name)}</h3><p>${place(p)}</p><p>${scoreLine(p)}</p><p><strong>$${+p.rate}/hour</strong></p></a>`;
const sampleNote = () => store.preview ? `<p class="small">These members and impressions are samples.</p>` : "";
const byScore = (a, b) => (b.score ?? 0) - (a.score ?? 0) || b.impressions_count - a.impressions_count;
const pct = +(cfg.commission * 100).toFixed(2) + "%";
const money = n => "$" + (+n).toLocaleString("en-US", { minimumFractionDigits: +n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const keeps = rate => rate > 0 ? `You keep ${money(rate * (1 - cfg.commission))} per hour after our ${pct} commission.` : "";
const longDay = d => new Date(d).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
// What a connoisseur is told about the commission on one session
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
const ended = b => +new Date(b.starts_at) + b.hours * 36e5 < Date.now();

/* ---------- Pages ---------- */
const pages = {
  async home() {
    const top = (await store.list()).sort(byScore).slice(0, 4);
    return `<section class="wrap hero"><div>
      <h1>Comfort without pressure</h1>
      <p>Book a caring, strictly platonic cuddle with a connoisseur near you, or become a connoisseur and get paid for your warmth.</p>
      <form data-form="search" class="search">${field("Where are you?", "where", input("where", `placeholder="City or state" autocomplete="address-level2"`))}<button>Find a connoisseur</button></form>
      ${me ? "" : `<p style="margin-top:20px"><a href="#join">Sign up to be cuddled</a> or <a href="#join-connoisseur">become a connoisseur</a></p>`}
    </div>
    <svg viewBox="0 26 200 148" role="img" aria-label="Two knitted letter Cs that form a heart"><g fill="none" stroke-width="30" stroke-linecap="round"><path stroke="url(#knit-blue)" d="M80 68C70 48 54 42 40 48 20 57 13 84 24 109 35 134 58 148 82 153"/><path stroke="url(#knit-amber)" d="M120 68C130 48 146 42 160 48 180 57 187 84 176 109 165 134 142 148 118 153"/></g></svg></section>
    <section class="navy"><div class="wrap"><h2>How it works</h2><ol class="steps">
      <li><h3>Choose</h3><p>Browse connoisseurs by city, rate and impression score. Message them before you decide.</p></li>
      <li><h3>Request</h3><p>Pick a day, a time and how long. Your connoisseur accepts or declines.</p></li>
      <li><h3>Cuddle</h3><p>Agree on what feels comfortable first. Either of you can pause or stop at any time.</p></li></ol></div></section>
    <section class="wrap"><h2>Meet the connoisseurs</h2>${sampleNote()}
      ${top.length ? `<div class="grid">${top.map(card).join("")}</div><p style="margin-top:28px"><a class="btn" href="#find">See all connoisseurs</a></p>` : `<p>The first connoisseurs are joining now. <a href="#join-connoisseur">Become one of them.</a></p>`}</section>
    <section class="wrap split" style="padding-top:0"><div><h2>Impressions, in diamonds</h2><p>After a session, cuddlees leave an impression of one to five diamonds. Only someone who had the session can leave one, and names are never shown.</p></div>
      <ul class="scale">${words.map((w, i) => `<li>${gems(i + 1, 26)} ${w}</li>`).reverse().join("")}</ul></section>`;
  },

  async find(_, start = {}) {
    const all = await store.list();
    after = () => {
      const f = $("#filters"), draw = () => {
        const v = Object.fromEntries(new FormData(f)), q = v.q.toLowerCase().trim();
        const list = all.filter(p => (!q || [p.display_name, p.city, p.state, `${p.city}, ${p.state}`, p.about].join(" | ").toLowerCase().includes(q))
          && (!v.rate || p.rate <= +v.rate) && (!v.score || (p.score ?? 0) >= +v.score) && (!v.place || p[v.place]));
        list.sort({ score: byScore, low: (a, b) => a.rate - b.rate, high: (a, b) => b.rate - a.rate }[v.sort]);
        $("#results").innerHTML = list.length ? `<p>${list.length} ${list.length === 1 ? "connoisseur" : "connoisseurs"}</p><div class="grid">${list.map(card).join("")}</div>` : `<p>No connoisseurs match. Try a nearby city or a higher rate.</p>`;
      };
      f.addEventListener("input", draw); f.addEventListener("submit", e => e.preventDefault()); draw();
    };
    return `<div class="wrap"><h1>Find a connoisseur</h1>${sampleNote()}<form id="filters" class="filters">
      ${field("City, state or name", "q", input("q", `type="search" value="${esc(start.where)}"`))}
      ${field("Hourly rate", "rate", `<select id="rate" name="rate">${options([["", "Any"], [90, "Up to $90"], [120, "Up to $120"], [150, "Up to $150"], [200, "Up to $200"]])}</select>`)}
      ${field("Diamonds", "score", `<select id="score" name="score">${options([["", "Any"], [3, "3 and up"], [4, "4 and up"], [4.5, "4.5 and up"]])}</select>`)}
      ${field("Meet", "place", `<select id="place" name="place">${options([["", "Either way"], ["can_host", "At their place"], ["can_travel", "They travel"]])}</select>`)}
      ${field("Sort by", "sort", `<select id="sort" name="sort">${options([["score", "Impressions"], ["low", "Lowest rate"], ["high", "Highest rate"]])}</select>`)}
    </form><div id="results" aria-live="polite"></div></div>`;
  },

  async connoisseur(id) {
    const p = await store.get(id);
    if (!p || p.role !== "connoisseur") return missing();
    const list = await store.impressions(id), mine = me?.id === id;
    after = () => {
      const f = $("[data-form=book]"); if (!f) return;
      const total = () => $("#total").textContent = `$${(p.rate * f.hours.value).toLocaleString()} total, paid in cash at the session`;
      f.addEventListener("change", total); total();
    };
    const times = Array.from({ length: 32 }, (_, i) => { const m = 420 + i * 30, h = Math.floor(m / 60), v = String(h).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); return [v, `${h % 12 || 12}:${v.slice(3)} ${h < 12 ? "AM" : "PM"}`]; });
    const d = new Date(Date.now() + 864e5), min = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");
    const places = [p.can_host && ["host", `${p.display_name}'s place`], p.can_travel && ["travel", "Your place"]].filter(Boolean);
    return `<div class="wrap profile"><div>
      <div class="top">${face(p)}<div><h1>${esc(p.display_name)}</h1><p>Connoisseur in ${place(p)}</p><p>${scoreLine(p)}</p></div></div>
      <p style="white-space:pre-line">${esc(p.about) || "No introduction yet."}</p>
      <dl class="facts"><dt>Rate</dt><dd>$${+p.rate}/hour</dd><dt>Available</dt><dd>${esc(p.hours) || "Ask in a message"}</dd><dt>Meets</dt><dd>${[p.can_host && "at their place", p.can_travel && "at yours"].filter(Boolean).join(" or ") || "Ask in a message"}</dd></dl></div>
      <aside class="rope">${mine ? `<h2>This is you</h2><p>${p.status === "pending" ? "Your profile is waiting for review, so only you can see it." : "This is how cuddlees see your profile."}</p><a class="btn" href="#profile">Edit profile</a>` :
      p.status !== "approved" ? "<p>This connoisseur isn't taking bookings.</p>" :
      !me ? `<h2>Book ${esc(p.display_name)}</h2><p>Sign up free to send a message or request a session.</p><div class="row"><a class="btn" href="#join">Sign up</a><a class="btn quiet" href="#login">Sign in</a></div>` :
      !places.length ? `<h2>Book ${esc(p.display_name)}</h2><p>Send a message to agree on where to meet.</p><a class="btn" href="#chat-${esc(p.id)}">Message</a>` :
      `<h2>Book ${esc(p.display_name)}</h2><form data-form="book" data-id="${esc(p.id)}">
        ${field("Day", "date", input("date", `type="date" min="${min}" required`))}
        <div class="two">${field("Start", "time", `<select id="time" name="time">${options(times, "18:00")}</select>`)}${field("Length", "hours", `<select id="hours" name="hours">${options([1, 1.5, 2, 3, 4].map(h => [h, hrs(h)]))}</select>`)}</div>
        ${field("Where", "where", `<select id="where" name="where">${options(places)}</select>`)}
        ${field("Note (optional)", "note", `<textarea id="note" name="note" rows="3" maxlength="500"></textarea>`)}
        <p class="total" id="total"></p><button>Request session</button> <a class="btn quiet" href="#chat-${esc(p.id)}">Message</a></form>`}</aside>
      <div><h2>Impressions</h2>${list.map(i => `<div class="item">${gems(i.diamonds)}${i.words ? `<p>${esc(i.words)}</p>` : ""}<p class="small">From a booked session, ${month(i.created_at)}</p></div>`).join("") || "<p>No impressions yet. They appear here after a session.</p>"}
      ${me && !mine ? safety(p) : ""}</div>
      </div>`;
  },

  async join(role = "cuddlee") {
    if (me) return signedIn();
    after = () => { const f = $("[data-form=join]"), show = () => { const c = f.role.value === "connoisseur"; $("#rate-box").hidden = !c; f.rate.disabled = !c; }; f.addEventListener("change", show); show(); };
    return `<div class="wrap narrow"><h1>Join Cashmere Cuddle</h1><form data-form="join">
      <fieldset class="roles"><legend class="hint" style="padding-bottom:8px">I want to</legend>
        <label><input type="radio" name="role" value="cuddlee" ${role === "cuddlee" ? "checked" : ""}><span>Be cuddled<small>Find and book connoisseurs. Free to join.</small></span></label>
        <label><input type="radio" name="role" value="connoisseur" ${role !== "cuddlee" ? "checked" : ""}><span>Be a connoisseur<small>Set your rate and keep ${100 - parseFloat(pct)}% of every session.</small></span></label></fieldset>
      ${field("Username", "display_name", input("display_name", `required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" title="Letters, numbers and underscores only" autocomplete="username" autocapitalize="none"`), "3 to 20 letters, numbers or underscores. Other members see this, so leave out your last name.")}
      <div class="two">${field("City", "city", input("city", `required maxlength="60" autocomplete="address-level2"`))}${field("State", "state", input("state", `required maxlength="30" autocomplete="address-level1"`))}</div>
      <div id="rate-box">${field("Hourly rate in dollars", "rate", input("rate", `type="number" min="20" max="500" value="100" required`), `<span data-keeps>${keeps(100)}</span> You collect cash at each session. We email you a request for the commission 4 hours later, and you pay it on Cash App within 48 hours. We review each connoisseur before the profile goes live.`)}</div>
      ${field("Email", "email", input("email", `type="email" required autocomplete="email"`), "Other members never see your email.")}
      ${field("Password", "password", input("password", `type="password" required minlength="8" autocomplete="new-password"`), store.preview ? "This is a preview, so make one up. It isn't saved." : "At least 8 characters.")}
      <label class="check"><input type="checkbox" name="adult" required><span>I am 18 or older.</span></label>
      <label class="check"><input type="checkbox" name="agreed" required><span>I agree to the <button type="button" class="link rules-link" data-rules>rules</button>. Every session is strictly platonic.</span></label>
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
      ${!host && b.status === "accepted" && ended(b) ? b.rated ? "<p>You left an impression. Thank you.</p>" : `<form data-form="impression" data-id="${b.id}" class="rope" style="margin-top:16px"><fieldset><legend>Your impression of ${esc(b.other.display_name)}</legend><div class="pick">${words.map((w, i) => `<label title="${w}"><input type="radio" name="diamonds" value="${i + 1}" required aria-label="${i + 1} ${i ? "diamonds" : "diamond"}: ${w}">${gem()}</label>`).join("")}</div><p class="hint" data-word>Choose one to five diamonds</p></fieldset>${field("A few words (optional)", "w-" + b.id, `<textarea id="w-${b.id}" name="words" rows="2" maxlength="500"></textarea>`, "Shown on their profile without your name.")}<button>Leave impression</button></form>` : ""}</div>`; };
    const next = all.filter(b => !past(b)), old = all.filter(past).reverse();
    return `<div class="wrap narrow"><h1>Sessions</h1>${me.status === "paused" ? `<p class="rope"><strong>Your account is suspended until your commission is paid.</strong> You're hidden from search and can't accept new sessions. Sessions you already accepted are still on.</p>` : ""}${bank?.required && !bank.linked ? bankBox(bank) : ""}<h2>Coming up</h2>${next.map(row).join("") || `<p>Nothing booked. ${me.role === "connoisseur" ? "Requests from cuddlees will appear here." : `<a href="#find">Find a connoisseur</a>`}</p>`}${old.length ? `<h2 style="margin-top:36px">Past</h2>${old.map(row).join("")}` : ""}</div>`;
  },

  async messages() {
    if (!me) return pages.login();
    const last = new Map(); for (const m of await store.messages()) { last.delete(m.other.id); last.set(m.other.id, m); }
    return `<div class="wrap narrow"><h1>Messages</h1>${[...last.values()].reverse().map(m => `<a class="thread" href="#chat-${esc(m.other.id)}">${face(m.other, "tiny")}<div><strong>${esc(m.other.display_name)}</strong><p>${esc(m.body)}</p></div>${m.recipient === me.id && !m.read_at ? `<span class="count">New</span>` : ""}</a>`).join("") || `<p>No messages yet. Start a chat from a <a href="#find">connoisseur's profile</a>.</p>`}</div>`;
  },
  async chat(id) {
    if (!me) return pages.login();
    const p = await store.get(id); if (!p || id === me.id) return missing();
    const log = async () => (await store.messages()).filter(m => m.other.id === id).map(m => `<div class="msg ${m.sender === me.id ? "mine" : ""}">${esc(m.body)}<small>${when(m.created_at)}</small></div>`).join("") || `<p>Say hello and share what you're looking for.</p>`;
    const first = await log(); await store.markRead(id);
    after = () => { const l = $("#log"); l.scrollTop = l.scrollHeight; timer = setInterval(async () => { try { const h = await log(); if (l.isConnected && l.innerHTML !== h && l.dataset.h !== h) { l.innerHTML = l.dataset.h = h; l.scrollTop = l.scrollHeight; store.markRead(id); } } catch {} }, live ? 12000 : 3000); l.dataset.h = first; };
    return `<div class="wrap narrow"><p><a href="#messages">All messages</a></p><div class="row" style="margin-bottom:14px">${face(p, "tiny")}<h1 style="margin:0">${esc(p.display_name)}</h1>${p.role === "connoisseur" ? `<a href="#c-${esc(id)}">View profile</a>` : ""}</div>
      <div id="log" tabindex="0" aria-label="Conversation">${first}</div><form data-form="chat" data-id="${esc(id)}">${field("Message", "body", `<textarea id="body" name="body" rows="3" maxlength="2000" required></textarea>`)}<button>Send</button></form>${safety(p)}</div>`;
  },

  async profile() {
    if (!me) return pages.login();
    const c = me.role === "connoisseur", bank = c ? await store.bank() : null;
    return `<div class="wrap narrow"><h1>Your profile</h1>${profileDone(me) ? "" : `<p class="rope"><strong>Your profile isn't active yet.</strong> Fill in your ${c ? "city, state and introduction, and agree to the commission terms" : "city and state"} below, then choose Save profile.</p>`}${c && me.status === "pending" ? "<p><strong>Waiting for review.</strong> Add a photo and an introduction now. Cuddlees will see you once you're approved.</p>" : ""}${me.status === "suspended" ? "<p><strong>Your account is suspended.</strong> Email us if you think this is a mistake.</p>" : ""}${me.status === "paused" ? `<p class="rope"><strong>Your account is suspended until your commission is paid.</strong> <a href="#sessions">Pay on your Sessions page.</a> You're hidden from search and can't accept new sessions. Sessions you already accepted are still on.</p>` : ""}
      <div class="top">${face(me)}<div>${field("Photo", "photo", `<input id="photo" type="file" accept="image/jpeg,image/png,image/webp">`, "JPG, PNG or WebP, up to 5 MB. A clear, clothed photo of you.")}</div></div>
      ${bankBox(bank)}
      <form data-form="profile">${field("Username", "display_name", input("display_name", `required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" title="Letters, numbers and underscores only" value="${esc(me.display_name)}"`))}
      <div class="two">${field("City", "city", input("city", `required maxlength="60" value="${esc(me.city)}"`))}${field("State", "state", input("state", `required maxlength="30" value="${esc(me.state)}"`))}</div>
      ${field(c ? "Introduction" : "About you (optional)", "about", `<textarea id="about" name="about" rows="5" maxlength="1500" ${c ? "required" : ""}>${esc(me.about)}</textarea>`, c ? "What is a session with you like?" : "Only connoisseurs you contact can see this.")}
      ${c ? `<div class="two">${field("Hourly rate in dollars", "rate", input("rate", `type="number" min="20" max="500" required value="${+me.rate}"`), `<span data-keeps>${keeps(me.rate)}</span>`)}${field("When you're available", "hours", input("hours", `maxlength="120" value="${esc(me.hours)}" placeholder="Weeknights after 6 PM"`))}</div>
      <label class="check"><input type="checkbox" name="can_host" ${me.can_host ? "checked" : ""}><span>I can host at my place</span></label><label class="check"><input type="checkbox" name="can_travel" ${me.can_travel ? "checked" : ""}><span>I can travel to cuddlees</span></label>` : ""}
      ${c ? me.terms_agreed_at ? `<p class="small">You agreed to the <button type="button" class="link rules-link" data-terms>commission terms</button> on ${longDay(me.terms_agreed_at)}.</p>` : `<label class="check"><input type="checkbox" name="terms" required><span>I agree to the <button type="button" class="link rules-link" data-terms>commission terms</button>: ${pct} of each session, paid on Cash App within 48 hours of our request.</span></label>` : ""}
      <p class="row"><button>Save profile</button>${c ? `<a href="#c-${esc(me.id)}">See your profile</a>` : ""}</p></form>
      <div class="item"><button class="link" data-act="delete" data-sure="Yes, delete everything">Delete my account</button><p class="small">This removes your profile, messages and sessions for good.</p></div></div>`;
  },

  async rules() {
    return `<div class="wrap"><h1>Rules and safety</h1>${window.CASHMERE_RULES}</div>`;
  },

  async terms() { return `<div class="wrap narrow"><h1>Commission terms</h1>${window.CASHMERE_TERMS}</div>`; },

  async admin() {
    if (!admin) return missing();
    const { pending, reports, due } = await store.adminData();
    return `<div class="wrap narrow"><h1>Review desk</h1><h2>New connoisseurs</h2>${pending.map(p => `<div class="item"><div class="row">${face(p, "tiny")}<h3 style="margin:0">${esc(p.display_name)}</h3><span>${place(p)}, $${+p.rate}/hour</span></div><p>${esc(p.about) || "No introduction yet."}</p><div class="row"><button data-act="approve" data-id="${esc(p.id)}">Approve</button><button class="quiet" data-act="suspend" data-id="${esc(p.id)}" data-sure="Yes, turn down">Turn down</button><a href="#chat-${esc(p.id)}">Message</a></div></div>`).join("") || "<p>No one is waiting.</p>"}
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
const missing = () => `<div class="wrap"><h1>Page not found</h1><p>This member may have left. <a href="#find">Find a connoisseur</a></p></div>`;
const signedIn = () => `<div class="wrap"><h1>You're signed in as ${esc(me.display_name)}</h1><p><a class="btn" href="#find">Find a connoisseur</a></p></div>`;
const safety = p => `<details style="margin-top:28px"><summary>Report or block ${esc(p.display_name)}</summary><form data-form="report" data-id="${esc(p.id)}" style="margin-top:14px">${field("What happened?", "reason", `<select id="reason" name="reason">${options(["Sexual request or behavior", "Made me feel unsafe", "Fake profile", "Didn't show up", "Something else"].map(x => [x, x]))}</select>`)}${field("Details", "details", `<textarea id="details" name="details" rows="3" maxlength="1500" required></textarea>`)}<div class="row"><button>Send report</button><button type="button" class="quiet" data-act="block" data-id="${esc(p.id)}" data-sure="Yes, block">Block member</button></div></form></details>`;

/* ---------- Emails the owner ---------- */
// Sends the hidden "new-connoisseur" form in members/index.html. Netlify emails it to the owner.
const tellOwner = p => { if (live) fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ "form-name": "new-connoisseur", username: p.display_name, city: p.city, state: p.state, rate: p.rate, introduction: p.about }) }).catch(() => {}); };

/* ---------- What forms do ---------- */
const forms = {
  async search(f) { searchFor = f; go("find"); },
  async join(f) { const r = await store.signUp(f); if (!r.ready) { view.innerHTML = `<div class="wrap narrow"><h1>Check your email</h1><p>We sent a link to ${esc(f.email)}. Open it to finish signing up, then sign in.</p></div>`; return; } toast("Welcome to Cashmere Cuddle."); go(f.role === "connoisseur" ? "profile" : "find"); },
  async login(f) { await store.logIn(f.email, f.password); go("find"); },
  async forgot(f) { await store.forgot(f.email); toast(store.preview ? "Preview only: no email was sent." : "If that email has an account, a link is on its way."); },
  async newpass(f) { await store.newPassword(f.password); toast("Password saved."); go("find"); },
  async book(f, id) { needProfile(); const t = new Date(`${f.date}T${f.time}`); if (t < Date.now()) throw Error("Choose a time in the future."); await store.book({ connoisseur: id, starts_at: t.toISOString(), hours: +f.hours, place: f.where, note: f.note.trim() }); toast("Session requested."); go("sessions"); },
  async chat(f, id) { needProfile(); const b = f.body.trim(); if (!b) return; await store.send(id, b); await render(); $("#body").focus(); },
  async impression(f, id) { const b = (await store.bookings()).find(x => x.id === id); await store.leaveImpression(b, +f.diamonds, f.words.trim()); toast("Impression left. Thank you."); render(); },
  async profile(f) { const out = { display_name: f.display_name, city: f.city, state: f.state, about: f.about }; if (me.role === "connoisseur") Object.assign(out, { rate: +f.rate, hours: f.hours, can_host: !!f.can_host, can_travel: !!f.can_travel }); const newlyDone = me.role === "connoisseur" && me.status === "pending" && !profileDone(me); await store.saveProfile(out); if (f.terms) await store.agreeTerms(); if (newlyDone) tellOwner(out); toast(me.role === "cuddlee" ? "Profile saved. Your profile is active." : me.status === "pending" ? "Profile saved. We'll review it before it goes live." : "Profile saved."); render(); },
  async report(f, id) { await store.report(id, f.reason, f.details); toast("Report sent. We'll look into it."); render(); }
};
/* ---------- What buttons do ---------- */
const acts = {
  accepted: id => store.setBooking(id, "accepted"), declined: id => store.setBooking(id, "declined"), cancelled: id => store.setBooking(id, "cancelled"),
  approve: id => store.setStatus(id, "approved"), suspend: id => store.setStatus(id, "suspended"), resolve: id => store.resolve(id), received: id => store.settle(id, "paid"), waive: id => store.settle(id, "waived"), charge: id => store.settle(id, "due"),
  async nosession(id) { await store.didntHappen(id); toast("Thanks. We'll check before taking any commission."); },
  async claimpaid(id) { await store.claimPaid(id); toast("Thank you. We'll check and confirm it."); },
  async linkbank() { await store.linkBank(); if (store.preview) toast("In the live site, Stripe's secure page opens here."); return live; },
  async block(id) { await store.block(id); toast("Member blocked."); go("find"); return true; },
  async logout() { await store.logOut(); go("home"); return true; },
  async delete() { await store.deleteAccount(); toast("Account deleted."); go("home"); return true; },
  async reset() { store.reset(); go("home"); return true; }
};
let searchFor = {}, after = null, reminded = false;
const needProfile = () => { if (!profileDone(me)) throw Error("Complete and save your profile first. Open Profile in the menu."); };
// Greets new members after they confirm their email, and once per visit until the profile is saved
function remindProfile(name) {
  if (!me || profileDone(me) || reminded || ["profile", "newpass", "rules", "terms"].includes(name)) return;
  reminded = true;
  $("#finish-text").textContent = me.role === "connoisseur" ? "You must complete your profile and save it before it can become active. We then review it before cuddlees can see you."
    : "You must complete your profile and save it before it becomes active. Then you can message and book connoisseurs.";
  $("#finish").showModal();
}

/* ---------- Drawing the page ---------- */
async function render() {
  const mine = ++turn, name = location.hash.slice(1) || "home";
  clearInterval(timer); after = null;
  let html;
  try {
    me = await store.me(); admin = await store.isAdmin();
    html = name.startsWith("c-") ? await pages.connoisseur(name.slice(2)) : name.startsWith("chat-") ? await pages.chat(name.slice(5)) :
      name === "join-connoisseur" ? await pages.join("connoisseur") : name === "find" ? await pages.find(0, searchFor) :
      ["home", "join", "login", "forgot", "newpass", "sessions", "messages", "profile", "rules", "terms", "admin"].includes(name) ? await pages[name]() : await pages.home();
  } catch (e) { html = `<div class="wrap"><h1>This page didn't load</h1><p>${esc(e.message)}</p><button data-act="retry">Try again</button></div>`; after = null; }
  if (mine !== turn) return;
  if (name === "find") searchFor = {};
  view.innerHTML = html; after?.(); drawNav(name); remindProfile(name);
}
async function drawNav(name) {
  const link = (to, text, extra = "") => `<a href="#${to}" ${name === to ? 'aria-current="page"' : ""}>${text}${extra}</a>`;
  let unread = 0, asks = 0;
  if (me) try { unread = new Set((await store.messages()).filter(m => m.recipient === me.id && !m.read_at).map(m => m.sender)).size; asks = (await store.bookings()).filter(b => b.connoisseur === me.id && b.status === "requested" && !ended(b)).length; } catch {}
  const n = c => c ? ` <span class="count">${c}</span>` : "";
  $("#nav").innerHTML = link("find", "Find a connoisseur") + (me ? link("sessions", "Sessions", n(asks)) + link("messages", "Messages", n(unread)) + link("profile", "Profile") + (admin ? link("admin", "Review desk") : "") + `<button class="link" data-act="logout">Sign out</button>` : link("login", "Sign in") + `<a class="btn" href="#join">Sign up</a>`);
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
    const file = e.target.files[0];
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast("Choose a JPG, PNG or WebP photo.");
    if (file.size > 5e6) return toast("Choose a photo under 5 MB.");
    try { await store.savePhoto(file); toast("Photo saved."); render(); } catch (err) { toast(err.message); }
  }
  if (e.target.id === "as") { store.as(e.target.value); go(e.target.value === "a1" ? "admin" : e.target.value ? "sessions" : "home"); }
});
addEventListener("hashchange", async () => { await render(); scrollTo(0, 0); view.focus({ preventScroll: true }); });

(async () => {
  // Never show sample members on the real domain
  if (store.preview && /(^|\.)cashmerecuddle\.com$/.test(location.hostname)) { view.innerHTML = `<div class="wrap"><h1>Opening soon</h1><p>Our members area is almost ready. <a href="/">Book a session in Las Vegas</a></p></div>`; return; }
  if (store.preview) {
    $("#preview").hidden = false;
    $("#preview").innerHTML = `<span>Preview with sample members. Nothing is sent.</span><label for="as" style="color:#fff">View as</label><select id="as"><option value="">Visitor</option><option value="c1">Sam, a cuddlee</option><option value="s1">Marisol, a connoisseur</option><option value="a1">Site owner</option></select><button class="link" data-act="reset" style="color:#fff">Start over</button>`;
  }
  try { await store.init(page => location.hash = page); } catch (e) { view.innerHTML = `<div class="wrap"><p>${esc(e.message)}</p></div>`; return; }
  render();
})();
}
