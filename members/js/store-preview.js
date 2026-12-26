// Preview data: made-up members, kept only in this browser.
// It has the same functions as store-live.js, so app.js can use either one.
window.previewStore = function () {
  const KEY = "cashmere-preview-3";
  const day = 864e5, now = Date.now();
  const at = (days, hour) => { const d = new Date(now + days * day); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
  const person = (id, display_name, city, state, rate, can_host, can_travel, hours, about, more) => ({
    id, role: "connoisseur", display_name, city, state, rate, can_host, can_travel, hours, about, photo: "", status: "approved", ...more });
  const cut = (rate, hours) => Math.round(rate * hours * window.CASHMERE.commission * 100) / 100;
  const seed = () => ({
    me: null,
    people: [
      person("s1", "Marisol", "Las Vegas", "NV", 120, true, true, "Weekdays after 4 PM, all day Sunday", "Quiet company is my specialty. We can talk, watch a movie or say nothing at all. I'll check in as we go, and we can change position or stop whenever you like."),
      person("s2", "Desmond", "Henderson", "NV", 95, false, true, "Evenings and weekends", "Former hospice volunteer with a calm voice and a lot of patience. First session nerves are normal, so we start with a chat."),
      person("s3", "June", "Las Vegas", "NV", 140, true, false, "Tuesday to Saturday, 10 AM to 7 PM", "I keep a warm, tidy studio with too many blankets. Bring your own playlist or borrow mine."),
      person("s4", "Theo", "Reno", "NV", 85, true, true, "Mornings, every day", "Easygoing and good at listening. I suit people who want a slow start to the day."),
      person("s5", "Priya", "Phoenix", "AZ", 110, true, true, "Weeknights", "I like clear plans: we agree on what feels comfortable before we begin, then you get to switch off."),
      person("s6", "Walt", "St. George", "UT", 80, false, true, "Weekends", "Big bear hugs and dad jokes, the second one optional."),
      person("s7", "Noelle", "Las Vegas", "NV", 100, true, false, "Mondays and Fridays", "New to this, and excited to offer a gentle, unhurried hour.", { status: "pending" }),
      { id: "c1", role: "cuddlee", display_name: "Sam", city: "Las Vegas", state: "NV", about: "", rate: null, status: "approved", photo: "" },
      { id: "a1", role: "cuddlee", display_name: "Site owner", city: "Las Vegas", state: "NV", about: "", rate: null, status: "approved", photo: "", admin: true }
    ],
    impressions: [["s1",5,"Kind, calm and right on time."],["s1",5,"I felt at ease within minutes."],["s1",4,"Lovely session. Parking was tricky."],["s2",5,"A great listener."],["s2",4,"Relaxed and respectful."],["s3",5,"The coziest room I've been in."],["s3",4,""],["s3",4,"Would book again."],["s4",4,"Easy to talk to."],["s5",5,"Clear about boundaries, which helped a lot."],["s5",5,""]]
      .map(([connoisseur, diamonds, words], i) => ({ id: "i" + i, connoisseur, diamonds, words, created_at: at(-4 - i * 6, 12) })),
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
    return { ...p, impressions_count: all.length, score: all.length ? all.reduce((t, i) => t + i.diamonds, 0) / all.length : null };
  };
  const need = () => { if (!db.me) throw Error("Sign in first."); return db.me; };
  const blocked = (a, b) => db.blocks.some(x => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a));

  return {
    preview: true,
    async init() {},
    as(id) { db.me = id || null; save(); },
    reset() { db = seed(); save(); },
    async me() { return scored(find(db.me)); },
    async signUp(f) {
      const p = { id: uid(), role: f.role, display_name: f.display_name, city: f.city, state: f.state, about: "", rate: f.role === "connoisseur" ? +f.rate : null, can_host: false, can_travel: true, hours: "", photo: "", status: f.role === "connoisseur" ? "pending" : "approved" };
      db.people.push(p); db.me = p.id; save(); return { ready: true };
    },
    async logIn() { db.me = "c1"; save(); },
    async logOut() { db.me = null; save(); },
    async forgot() {},
    async newPassword() {},
    async list() { return db.people.filter(p => p.role === "connoisseur" && p.status === "approved" && !(db.me && blocked(db.me, p.id))).map(scored); },
    async get(id) { return scored(find(id)); },
    async impressions(id) { return db.impressions.filter(i => i.connoisseur === id).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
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
    async leaveImpression(b, diamonds, words) { db.impressions.push({ id: uid(), connoisseur: b.connoisseur, diamonds, words, created_at: new Date().toISOString() }); db.bookings.find(x => x.id === b.id).rated = true; save(); },
    async saveProfile(f) { Object.assign(find(need()), f); save(); },
    async savePhoto(file) { const p = find(need()); p.photo = await new Promise(r => { const x = new FileReader(); x.onload = () => r(x.result); x.readAsDataURL(file); }); save(); },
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
