// Preview data: made-up members, kept only in this browser.
// It has the same functions as store-live.js, so app.js can use either one.
window.previewStore = function () {
  const KEY = "cashmere-preview-12";
  const day = 864e5, now = Date.now();
  const at = (days, hour) => { const d = new Date(now + days * day); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
  const person = (id, display_name, city, state, rate, can_host, can_travel, hours, about, more) => ({
    id, role: "connoisseur", display_name, city, state, rate, can_host, can_travel, hours, about, photo: "", status: "approved", ...more });
  const cut = (rate, hours) => Math.round(rate * hours * window.CASHMERE.commission * 100) / 100;
  const seed = () => ({
    me: null,
    people: [
      person("s1", "Marisol", "Las Vegas", "NV", 120, true, true, "Weekdays after 4 PM, all day Sunday", "Quiet company is my specialty. We can talk, watch a movie or say nothing at all. I'll check in as we go, and we can change position or stop whenever you like.", { facts: { gender: "Female", status: "Single", days: "Sun, Mon, Tue", times: "Evening, Night", music: "Jazz", city2: "Phoenix, AZ", height: "5' 4\"", body: "Average", pets: "One cat", drinks: "Socially", smokes: "No", job: "Teacher" }, birth_date: "1988-04-12", orientation: "Bisexual", ethnicity: "Hispanic/Latino", last_seen: now - 0 * day }),
      person("s2", "Desmond", "Henderson", "NV", 95, false, true, "Evenings and weekends", "Former hospice volunteer with a calm voice and a lot of patience. First session nerves are normal, so we start with a chat.", { birth_date: "1969-09-03", orientation: "Straight", ethnicity: "Black", last_seen: now - 3 * day }),
      person("s3", "June", "Las Vegas", "NV", 140, true, false, "Tuesday to Saturday, 10 AM to 7 PM", "I keep a warm, tidy studio with too many blankets. Bring your own playlist or borrow mine.", { birth_date: "1994-01-25", orientation: "Lesbian", ethnicity: "Asian", last_seen: now - 12 * day }),
      person("s4", "Theo", "Reno", "NV", 85, true, true, "Mornings, every day", "Easygoing and good at listening. I suit people who want a slow start to the day.", { birth_date: "1999-06-18", orientation: "Gay", last_seen: now - 1 * day }),
      person("s5", "Priya", "Phoenix", "AZ", 110, true, true, "Weeknights", "I like clear plans: we agree on what feels comfortable before we begin, then you get to switch off.", { birth_date: "1985-11-07", orientation: "Straight", ethnicity: "Indian", last_seen: now - 90 * day }),
      person("s6", "Walt", "St. George", "UT", 80, false, true, "Weekends", "Big bear hugs and dad jokes, the second one optional.", { birth_date: "1944-02-14", orientation: "Straight", last_seen: now - 20 * day }),
      person("s7", "Noelle", "Las Vegas", "NV", 100, true, false, "Mondays and Fridays", "New to this, and excited to offer a gentle, unhurried hour.", { status: "pending" }),
      { id: "c2", role: "cuddlee", display_name: "Rosa", city: "Henderson", state: "NV", about: "Movie nights and quiet company.", rate: null, can_host: true, can_travel: true, status: "approved", photo: "", listed: true, public: true, facts: { days: "Fri, Sat", times: "Evening", smokes: "No" }, birth_date: "1979-03-30", orientation: "Asexual", ethnicity: "Interracial", last_seen: now },
      { id: "c1", role: "cuddlee", display_name: "Sam", city: "Las Vegas", state: "NV", about: "", rate: null, status: "approved", photo: "" },
      { id: "a1", role: "cuddlee", display_name: "Site owner", city: "Las Vegas", state: "NV", about: "", rate: null, status: "approved", photo: "", admin: true }
    ],
    impressions: [["s1",5,"Kind, calm and right on time."],["s1",5,"I felt at ease within minutes."],["s1",4,"Lovely session. Parking was tricky."],["s2",5,"A great listener."],["s2",4,"Relaxed and respectful."],["s3",5,"The coziest room I've been in."],["s3",4,""],["s3",4,"Would book again."],["s4",4,"Easy to talk to."],["s5",5,"Clear about boundaries, which helped a lot."],["s5",5,""]]
      .map(([connoisseur, diamonds, words], i) => ({ id: "i" + i, connoisseur, diamonds, words, created_at: at(-4 - i * 6, 12), username: ["Jordan_LV", "Rosa", "Kit88", "", "Sam"][i % 5] })),
    banks: { s1: { bank_name: "Sample Bank", last4: "6789" }, s2: { bank_name: "Sample Bank", last4: "1234" }, s4: { bank_name: "Sample Bank", last4: "5555" } },
    bookings: [
      { id: "b3", cuddlee: "c1", connoisseur: "s4", starts_at: at(-9, 9), hours: 1, place: "host", note: "", rate: 85, commission: cut(85, 1), commission_status: "failed", commission_problem: "Not enough money in the account.", status: "accepted", rated: true },
      { id: "b4", cuddlee: "c1", connoisseur: "s2", starts_at: at(-4, 19), hours: 2, place: "travel", note: "", rate: 95, commission: cut(95, 2), commission_status: "review", status: "accepted", rated: true },
      { id: "b1", cuddlee: "c1", connoisseur: "s1", starts_at: at(-2, 17), hours: 1, place: "host", note: "", rate: 120, commission: cut(120, 1), commission_status: "due", status: "accepted", rated: false },
      { id: "b2", cuddlee: "c1", connoisseur: "s1", starts_at: at(3, 18), hours: 2, place: "travel", note: "Movie night?", rate: 120, commission: cut(120, 2), commission_status: "due", status: "requested", rated: false }
    ],
    messages: [
      { id: "m1", sender: "c1", recipient: "s1", body: "Hi Marisol, this would be my first session. What should I expect?", created_at: at(-3, 9), read_at: 1 },
      { id: "m2", sender: "s1", recipient: "c1", body: "Welcome! We start with a chat about what feels comfortable, and nothing happens without a yes from you.", created_at: at(-3, 10), read_at: null }
    ],
    visits: [{ page: "s1", visitor: "c2", at: at(-1, 20) }, { page: "s1", visitor: "c1", at: at(-3, 9) }], topics: [
      { id: "t1", author: "c2", title: "First session tips?", body: "I have my first session next week. What helped you feel at ease?", created_at: at(-3, 10) },
      { id: "t2", author: "s1", title: "Favorite movies for a cozy night", body: "I need new ideas for my list. Nothing scary, please.", created_at: at(-1, 15) }],
    replies: [{ id: "p1", topic: "t1", author: "s2", body: "Start with a chat and bring a hoodie you love.", created_at: at(-2, 11) }, { id: "p2", topic: "t1", author: "c1", body: "Following this, I'm new too.", created_at: at(-1, 9) }],
    blocks: [], reports: [{ id: "r1", reporter: "c1", reported: "s6", reason: "Something else", details: "Sample report, so you can see where they land.", created_at: at(-1, 12), resolved: false }]
  });

  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch {}
  db = db || seed();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
  const uid = () => "x" + Math.random().toString(36).slice(2, 10);
  const find = id => db.people.find(p => p.id === id);
  const scored = p => {
    if (!p) return null;
    const all = db.impressions.filter(i => i.connoisseur === p.id);
    const age = p.birth_date ? Math.floor((Date.now() - new Date(p.birth_date)) / (365.2425 * day)) : null;
    const seen_days = p.last_seen ? Math.floor((Date.now() - p.last_seen) / day) : null;
    return { created_at: at(-20, 12), ...p, city2: p.facts?.city2, age, seen_days, impressions_count: all.length, score: all.length ? all.reduce((t, i) => t + i.diamonds, 0) / all.length : null };
  };
  const wrote = x => { const p = find(x.author); return { ...x, display_name: p.display_name, photo: p.photo, can_open: p.role === "connoisseur" || !!p.listed }; };
  const need = () => { if (!db.me) throw Error("Sign in first."); return db.me; };
  const blocked = (a, b) => db.blocks.some(x => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a));

  return {
    preview: true, full: true,
    async init() {},
    as(id) { db.me = id || null; save(); },
    reset() { db = seed(); save(); },
    async me() { const p = scored(find(db.me)); return p && { ...p, details: p }; },
    async signUp(f) {
      const p = { id: uid(), role: f.role, display_name: f.display_name, city: f.city, state: f.state, about: "", rate: f.role === "connoisseur" ? +f.rate : null, can_host: false, can_travel: true, hours: "", photo: "", status: f.role === "connoisseur" ? "pending" : "approved" };
      db.people.push(p); db.me = p.id; save(); return { ready: true };
    },
    async logIn() { db.me = "c1"; save(); },
    async logOut() { db.me = null; save(); },
    async forgot() {},
    async newPassword() {},
    async list() { return db.people.filter(p => p.role === "connoisseur" && p.status === "approved" && !(db.me && blocked(db.me, p.id))).map(scored); },
    async members() { return db.people.filter(p => p.status === "approved" && (p.role === "connoisseur" || (p.listed && (db.me || p.public))) && !(db.me && blocked(db.me, p.id))).map(scored); },
    async get(id) { const p = find(id); return !p || (!db.me && p.role !== "connoisseur" && !(p.listed && p.public)) ? null : scored(p); },
    visit(id) { const me = db.me; if (!me || me === id) return; db.visits = [{ page: id, visitor: me, at: new Date().toISOString() }, ...(db.visits || []).filter(v => v.page !== id || v.visitor !== me)]; save(); },
    async visitors() { const me = need(); return (db.visits || []).filter(v => v.page === me && find(v.visitor)).slice(0, 20).map(v => { const p = find(v.visitor); return { ...p, visited_at: v.at, can_open: p.role === "connoisseur" || !!p.listed }; }); },
    async impressions(id) { return db.impressions.filter(i => i.connoisseur === id).map(i => db.me ? i : { ...i, username: "" }).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async messages() { const me = need(); return db.messages.filter(m => (m.sender === me || m.recipient === me) && !blocked(m.sender, m.recipient)).map(m => ({ ...m, other: find(m.sender === me ? m.recipient : m.sender) })); },
    async send(recipient, body) { const me = need(); if (blocked(me, recipient)) throw Error("You can't message this member."); db.messages.push({ id: uid(), sender: me, recipient, body, created_at: new Date().toISOString(), read_at: null }); save(); },
    async markRead(other) { db.messages.forEach(m => { if (m.sender === other && m.recipient === db.me) m.read_at = 1; }); save(); },
    async bookings() { const me = need(); return db.bookings.filter(b => b.cuddlee === me || b.connoisseur === me).map(b => ({ ...b, other: find(b.cuddlee === me ? b.connoisseur : b.cuddlee) })); },
    async book(b) { const me = need(); if (blocked(me, b.connoisseur)) throw Error("You can't book this member."); db.bookings.push({ ...b, id: uid(), cuddlee: me, rate: find(b.connoisseur).rate, commission: cut(find(b.connoisseur).rate, b.hours), commission_status: "due", commission_status: "due", status: "requested", rated: false }); save(); },
    async setBooking(id, status) {
      const b = db.bookings.find(x => x.id === id), s = +new Date(b.starts_at), e = s + b.hours * 36e5;
      if (status === "accepted" && db.bookings.some(x => x !== b && x.connoisseur === b.connoisseur && x.status === "accepted" && +new Date(x.starts_at) < e && +new Date(x.starts_at) + x.hours * 36e5 > s)) throw Error("You already have a session at that time.");
      if (status === "accepted" && !db.banks[b.connoisseur]) throw Error("Link your bank account on your Profile page before you accept a session.");
      b.status = status; save();
    },
    async leaveImpression(b, diamonds, words) { db.impressions.push({ id: uid(), connoisseur: b.connoisseur, diamonds, words, username: find(need()).display_name, created_at: new Date().toISOString() }); db.bookings.find(x => x.id === b.id).rated = true; save(); },
    async saveProfile(f) { Object.assign(find(need()), f); save(); },
    async saveDetails(d) {
      if (d.birth_date && new Date(d.birth_date) > new Date().setFullYear(new Date().getFullYear() - 18)) throw Error("Members must be 18 or older. Check your date of birth.");
      Object.assign(find(need()), d, { listed_chosen: true, last_seen: Date.now() }); save();
    },
    async savePhoto(file) { const p = find(need()); p.photo = await new Promise(r => { const x = new FileReader(); x.onload = () => r(x.result); x.readAsDataURL(file); }); save(); },
    async favorites() { const me = need(); return (db.favorites || []).filter(x => x[0] === me).map(x => x[1]); },
    async setFavorite(id, on) { const me = need(); db.favorites = (db.favorites || []).filter(x => x[0] !== me || x[1] !== id); if (on) db.favorites.push([me, id]); save(); },
    async photos(p) { return db.me ? (find(p.id).photos || []).map(x => ({ ...x, main: x.url === find(p.id).photo })).sort((a, b) => b.main - a.main) : []; },
    async addPhoto(file) {
      const p = find(need()), list = p.photos ||= []; if (list.length >= 20) throw Error("You can have up to 20 photos. Remove one to add another.");
      const url = await new Promise(r => { const x = new FileReader(); x.onload = () => r(x.result); x.readAsDataURL(file); });
      list.push({ id: uid(), url }); p.photo ||= url; save();
    },
    async mainPhoto(id) { const p = find(need()); p.photo = p.photos.find(x => x.id === id).url; save(); },
    async removePhoto(id) { const p = find(need()), x = p.photos.find(y => y.id === id); p.photos = p.photos.filter(y => y !== x); if (p.photo === x.url) p.photo = p.photos[0]?.url || ""; save(); },
    async topics(limit = 100) { need(); return db.topics.filter(t => find(t.author) && !blocked(db.me, t.author)).map(t => { const r = db.replies.filter(x => x.topic === t.id); return { ...wrote(t), replies: r.length, last_at: r.at(-1)?.created_at || t.created_at }; }).sort((a, b) => b.last_at.localeCompare(a.last_at)).slice(0, limit); },
    async topic(id) { const t = (await this.topics()).find(x => x.id === id); return t && { ...t, posts: db.replies.filter(r => r.topic === id && find(r.author) && !blocked(db.me, r.author)).map(wrote) }; },
    async addTopic(title, body) { const id = uid(); db.topics.push({ id, author: need(), title, body, created_at: new Date().toISOString() }); save(); return id; },
    async addReply(topic, body) { db.replies.push({ id: uid(), topic, author: need(), body, created_at: new Date().toISOString() }); save(); },
    async removeTopic(id) { db.topics = db.topics.filter(t => t.id !== id); db.replies = db.replies.filter(r => r.topic !== id); save(); },
    async removeReply(id) { db.replies = db.replies.filter(r => r.id !== id); save(); },
    async block(id) { db.blocks.push([need(), id]); save(); },
    async report(reported, reason, details) { db.reports.push({ id: uid(), reporter: need(), reported, reason, details, created_at: new Date().toISOString(), resolved: false }); save(); },
    async isAdmin() { return !!find(db.me)?.admin; },
    async adminData() { return { due: db.bookings.filter(b => b.status === "accepted" && !["paid", "waived"].includes(b.commission_status) && +new Date(b.starts_at) + b.hours * 36e5 < Date.now()).map(b => ({ ...b, display_name: find(b.connoisseur)?.display_name || "Former member", total: b.rate * b.hours, status: b.commission_status, debit_at: new Date(+new Date(b.starts_at) + b.hours * 36e5 + 2 * day).toISOString(), problem: b.commission_problem, auto_debit: true, bank_linked: !!db.banks[b.connoisseur] })), pending: db.people.filter(p => p.status === "pending"), reports: db.reports.filter(r => !r.resolved).map(r => ({ ...r, member: find(r.reported) })) }; },
    async setStatus(id, status) { find(id).status = status; save(); },
    async settle(id, status) { db.bookings.find(b => b.id === id).commission_status = status; save(); },
    async agreeTerms() { find(need()).terms_agreed_at = new Date().toISOString(); save(); },
    async claimPaid(id) { db.bookings.find(b => b.id === id).commission_status = "claimed"; save(); },
    async didntHappen(id) { db.bookings.find(b => b.id === id).commission_status = "review"; save(); },
    async bank() { const b = db.banks[need()]; return { required: true, linked: !!b, ...b }; },
    async linkBank() { db.banks[need()] = { bank_name: "Sample Bank", last4: "0000" }; save(); },
    async resolve(id) { db.reports.find(r => r.id === id).resolved = true; save(); },
    async deleteAccount() { const me = need(); db.people = db.people.filter(p => p.id !== me); db.bookings = db.bookings.filter(b => b.cuddlee !== me && b.connoisseur !== me); db.messages = db.messages.filter(m => m.sender !== me && m.recipient !== me); db.me = null; save(); }
  };
};
