// The real thing: accounts, profiles, bookings and messages in Supabase.
// Who may read or change what is enforced in supabase/schema.sql, not here.
window.liveStore = function ({ supabaseUrl, supabaseKey }) {
  let sb, user = null, recovering = false;
  const ok = ({ data, error }) => { if (error) throw Error(plain[error.message] || (error.code === "23505" && error.message.includes("username") ? taken : error.message)); return data; };
  const taken = "That username is taken. Try another.", wrong = "That username or email and password don't match.";
  const plain = { "Invalid login credentials": wrong, "Email not confirmed": "Open the link we emailed you first, then sign in.",
    "User already registered": "That email already has an account. Sign in instead." };
  const withPhoto = p => p && { ...p, photo: p.photo_path ? sb.storage.from("photos").getPublicUrl(p.photo_path).data.publicUrl : "" };
  const need = () => { if (!user) throw Error("Sign in first."); return user.id; };
  const page = () => location.origin + "/members/"; // where links in emails lead
  const others = async rows => {
    const me = need(), id = r => r.sender ? (r.sender === me ? r.recipient : r.sender) : (r.cuddlee === me ? r.connoisseur : r.cuddlee);
    const ids = [...new Set(rows.map(id).filter(Boolean))];
    const people = ids.length ? ok(await sb.from("profiles").select("*").in("id", ids)).map(withPhoto) : [];
    return rows.map(r => ({ ...r, other: people.find(p => p.id === id(r)) || { id: "", display_name: "Former member" } }));
  };
  return {
    preview: false,
    async init(onRecover) {
      await new Promise((res, rej) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/dist/umd/supabase.js";
        s.onload = res; s.onerror = () => rej(Error("The site couldn't load. Refresh to try again.")); document.head.append(s);
      });
      const url = new URL(location.href);
      recovering = url.searchParams.has("recover");
        const token_hash = url.searchParams.get("token_hash"); // from our own cashmerecuddle.com links in emails
        let badLink =
          /(^|[#&?])error(_code|_description)?=/.test(
            location.hash + location.search,
          ) ||
          (recovering &&
            !token_hash &&
            !location.hash.includes("access_token"));
        sb = supabase.createClient(supabaseUrl, supabaseKey, {
          auth: { flowType: "implicit" },
        }); // so links in emails work in any browser
        if (token_hash) {
          history.replaceState(null, "", location.pathname); // take the one-time code out of the address bar
          const { error } = await sb.auth.verifyOtp({
            token_hash,
            type: recovering ? "recovery" : "email",
          });
          if (error) badLink = true;
        }
      // so links in emails work in any browser
      user = (await sb.auth.getSession()).data.session?.user || null;
      sb.auth.onAuthStateChange((_e, session) => { user = session?.user || null; });
      if (recovering) { history.replaceState(null, "", location.pathname); onRecover(!badLink && user ? "newpass" : "forgot"); }
      else if (badLink) { history.replaceState(null, "", location.pathname); onRecover("login"); }
      this.badLink = badLink;
    },
    async me() { return user ? withPhoto(ok(await sb.from("profiles").select("*").eq("id", user.id).maybeSingle())) : null; },
    async signUp(f) {
      if (!ok(await sb.rpc("username_free", { name: f.display_name }))) throw Error(taken);
      const data = ok(await sb.auth.signUp({ email: f.email, password: f.password, options: { emailRedirectTo: page(), data: {
        role: f.role, display_name: f.display_name, city: f.city || "", state: f.state || "", rate: f.rate || null, adult: true, agreed: true } } }));
      user = data.session?.user || null; return { ready: !!data.session };
    },
    async logIn(name, password) {
      let email = name.trim();
      if (!email.includes("@")) { // a username: the database finds its email if the password is right
        email = ok(await sb.rpc("email_for_signin", { name: email, pass: password }));
        if (email === "wait") throw Error("Too many tries. Wait 15 minutes, or sign in with your email.");
        if (!email) throw Error(wrong);
      }
      user = ok(await sb.auth.signInWithPassword({ email, password })).user;
    },
    async logOut() { await sb.auth.signOut(); user = null; },
    async forgot(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: page() + "?recover=1" })); },
    async newPassword(password) { ok(await sb.auth.updateUser({ password })); },
    async list() { return ok(await sb.from("connoisseurs").select("*").limit(500)).map(withPhoto); },
    async get(id) { return withPhoto(ok(await sb.from("connoisseurs").select("*").eq("id", id).maybeSingle()) || ok(await sb.from("profiles").select("*").eq("id", id).maybeSingle())); },
    async impressions(id) { return ok(await sb.from("impressions").select("id,connoisseur,diamonds,words,created_at").eq("connoisseur", id).order("created_at", { ascending: false }).limit(100)); },
    async messages() { need(); return others(ok(await sb.from("messages").select("*").order("created_at", { ascending: false }).limit(500)).reverse()); },
    async send(recipient, body) { ok(await sb.from("messages").insert({ sender: need(), recipient, body })); },
    async markRead(other) { ok(await sb.from("messages").update({ read_at: new Date().toISOString() }).eq("sender", other).eq("recipient", need()).is("read_at", null)); },
    async bookings() { need(); return others(ok(await sb.from("bookings").select("*").order("starts_at"))); },
    async book(b) { ok(await sb.from("bookings").insert({ ...b, cuddlee: need() })); },
    async setBooking(id, status) { ok(await sb.rpc("set_booking", { booking: id, new_status: status })); },
    async leaveImpression(b, diamonds, words) { ok(await sb.from("impressions").insert({ booking_id: b.id, connoisseur: b.connoisseur, diamonds, words })); },
    async saveProfile(f) { ok(await sb.from("profiles").update(f).eq("id", need())); },
    async savePhoto(file) {
      const path = `${need()}/${crypto.randomUUID()}`, old = (await this.me()).photo_path;
      ok(await sb.storage.from("photos").upload(path, file, { contentType: file.type }));
      await this.saveProfile({ photo_path: path });
      if (old) await sb.storage.from("photos").remove([old]);
    },
    async block(id) { ok(await sb.from("blocks").insert({ blocker: need(), blocked: id })); },
    async report(reported, reason, details) { ok(await sb.from("reports").insert({ reporter: need(), reported, reason, details })); },
    async isAdmin() { return user ? ok(await sb.rpc("am_i_admin")) : false; },
    async adminData() {
      const pending = ok(await sb.from("profiles").select("*").eq("status", "pending")).map(withPhoto);
      const reports = ok(await sb.from("reports").select("*").eq("resolved", false).order("created_at"));
      const ids = reports.map(r => r.reported).filter(Boolean);
      const people = ids.length ? ok(await sb.from("profiles").select("*").in("id", ids)) : [];
      const due = ok(await sb.rpc("commissions_due"));
      return { pending, due, reports: reports.map(r => ({ ...r, member: people.find(p => p.id === r.reported) })) };
    },
    async setStatus(id, status) { ok(await sb.rpc("set_member_status", { member: id, new_status: status })); },
    async settle(id, status) { ok(await sb.rpc("settle_commission", { booking: id, new_status: status })); },
    async agreeTerms() { ok(await sb.rpc("agree_to_terms")); },
    async claimPaid(id) { ok(await sb.rpc("claim_paid", { booking: id })); },
    async didntHappen(id) { ok(await sb.rpc("session_didnt_happen", { booking: id })); },
    async bank() { return ok(await sb.rpc("my_bank")); },
    async linkBank() {
      const token = (await sb.auth.getSession()).data.session?.access_token;
      const r = await fetch("/api/link-bank", { method: "POST", headers: { Authorization: "Bearer " + token } });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(out.error || "The bank page didn't open. Try again in a minute.");
      location.href = out.url; // Stripe's own page collects the bank details
    },
    async resolve(id) { ok(await sb.rpc("resolve_report", { report: id })); },
    async deleteAccount() {
      const old = (await this.me())?.photo_path;
      if (old) await sb.storage.from("photos").remove([old]);
      ok(await sb.rpc("delete_my_account")); await sb.auth.signOut({ scope: "local" }); user = null;
    }
  };
};
