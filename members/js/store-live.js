// The real thing: accounts, profiles, bookings and messages in Supabase.
// Who may read or change what is enforced in supabase/schema.sql, not here.
window.liveStore = function ({ supabaseUrl, supabaseKey }) {
  let sb, user = null, recovering = false;
  const ok = ({ data, error }) => { if (error) throw Error(plain[error.message] || (error.code === "23505" && error.message.includes("username") ? taken : error.message)); return data; };
  const taken = "That username is taken. Try another.", wrong = "That username or email and password don't match.";
  const plain = { "Invalid login credentials": wrong, "Email not confirmed": "Open the link we emailed you first, then sign in.",
    "User already registered": "That email already has an account. Sign in instead." };
  const withPhoto = p => p && { ...p, photo: p.photo_path ? sb.storage.from("photos").getPublicUrl(p.photo_path).data.publicUrl : "" };
  const missing = r => !!r.error && ["PGRST202", "PGRST205", "42P01"].includes(r.error.code); // its SQL script hasn't been run yet
  const need = () => { if (!user) throw Error("Sign in first."); return user.id; };
  const page = () => location.origin + "/members/"; // where links in emails lead
  const others = async rows => {
    const me = need(), id = r => r.sender ? (r.sender === me ? r.recipient : r.sender) : (r.cuddlee === me ? r.connoisseur : r.cuddlee);
    const ids = [...new Set(rows.map(id).filter(Boolean))];
    const people = ids.length ? ok(await sb.from("profiles").select("*").in("id", ids)).map(withPhoto) : [];
    return rows.map(r => ({ ...r, other: people.find(p => p.id === id(r)) || { id: "", display_name: "Former member" } }));
  };
  return {
    preview: false, full: true, // full turns false if supabase/search-filters.sql hasn't been run
    async init(onRecover) {
      await new Promise((res, rej) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/dist/umd/supabase.js";
        s.onload = res; s.onerror = () => rej(Error("The site couldn't load. Refresh to try again.")); document.head.append(s);
      });
      const url = new URL(location.href);
      recovering = url.searchParams.has("recover");
        const token_hash = url.searchParams.get("token_hash"); // from our own cashmerecuddle.com links in emails
        this.confirmed = !recovering && (!!token_hash || /(^#|&)type=signup(&|$)/.test(location.hash)); // came from the "confirm your email" link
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
      this.badLink = badLink; this.confirmed &&= !badLink && !!user; this.seen();
    },
    seen() { // for "Last online", and the times in emails
      if (!user) return;
      sb.rpc("im_online").then(() => {}, () => {});
      sb.rpc("my_time_zone", { zone: Intl.DateTimeFormat().resolvedOptions().timeZone }).then(() => {}, () => {});
    },
    async me() {
      if (!user) return null;
      const [p, d] = await Promise.all(["profiles", "member_details"].map(t => sb.from(t).select("*").eq("id", user.id).maybeSingle()));
      const mine = withPhoto(ok(p));
      return mine && { ...mine, details: d.error ? null : d.data || {} };
    },
    async signUp(f) {
      if (!ok(await sb.rpc("username_free", { name: f.display_name }))) throw Error(taken);
      const data = ok(await sb.auth.signUp({ email: f.email, password: f.password, options: { emailRedirectTo: page(), data: {
        role: f.role, display_name: f.display_name, city: f.city || "", state: f.state || "", rate: f.rate || null, adult: true, agreed: true, agreed_at: new Date().toISOString() } } }));
      user = data.session?.user || null; return { ready: !!data.session, id: data.user?.id };
    },
    // Holds the profile until the email is confirmed. Says false if it couldn't be kept.
    async keepProfile(member, answers) { try { ok(await sb.rpc("save_signup_profile", { member, answers })); return true; } catch { return false; } },
    async logIn(name, password) {
      let email = name.trim();
      if (!email.includes("@")) { // a username: the database finds its email if the password is right
        email = ok(await sb.rpc("email_for_signin", { name: email, pass: password }));
        if (email === "wait") throw Error("Too many tries. Wait 15 minutes, or sign in with your email.");
        if (!email) throw Error(wrong);
      }
      user = ok(await sb.auth.signInWithPassword({ email, password })).user; this.seen();
    },
    async logOut() { await sb.auth.signOut(); user = null; },
    async forgot(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: page() + "?recover=1" })); },
    async newPassword(password) { ok(await sb.auth.updateUser({ password })); },
    async list() { return ok(await sb.from("connoisseurs").select("*").limit(500)).map(withPhoto); },
    // Everyone the search page can show
    async members() {
      const r = await sb.from("member_search").select("*").limit(1000);
      this.full = !(r.error && ["PGRST205", "42P01"].includes(r.error.code));
      return this.full ? ok(r).map(withPhoto) : this.list();
    },
    async get(id) { return withPhoto((await sb.from("member_search").select("*").eq("id", id).maybeSingle()).data || ok(await sb.from("connoisseurs").select("*").eq("id", id).maybeSingle()) || (user ? ok(await sb.from("profiles").select("*").eq("id", id).maybeSingle()) : null)); },
    async impressions(id) {
      const read = (from, columns) => sb.from(from).select(columns).eq("connoisseur", id).order("created_at", { ascending: false }).limit(100);
      const r = await read("reviews", "*"); // has usernames, once supabase/visitors-and-reviews.sql has been run
      return ok(missing(r) ? await read("impressions", "id,connoisseur,diamonds,words,created_at") : r);
    },
    visit(id) { sb.rpc("record_visit", { member: id }).then(() => {}, () => {}); },
    async visitors() { need(); const r = await sb.rpc("my_visitors"); return missing(r) ? null : ok(r).map(withPhoto); },
    async messages() { need(); return others(ok(await sb.from("messages").select("*").order("created_at", { ascending: false }).limit(500)).reverse()); },
    async send(recipient, body) { ok(await sb.from("messages").insert({ sender: need(), recipient, body })); },
    async markRead(other) { ok(await sb.from("messages").update({ read_at: new Date().toISOString() }).eq("sender", other).eq("recipient", need()).is("read_at", null)); },
    async bookings() { need(); return others(ok(await sb.from("bookings").select("*").order("starts_at"))); },
    async book(b) { ok(await sb.from("bookings").insert({ ...b, cuddlee: need() })); },
    async setBooking(id, status) { ok(await sb.rpc("set_booking", { booking: id, new_status: status })); },
    async leaveImpression(b, diamonds, words) { ok(await sb.from("impressions").insert({ booking_id: b.id, connoisseur: b.connoisseur, diamonds, words, signed: true })); },
    async saveProfile(f) { ok(await sb.from("profiles").update(f).eq("id", need())); },
    async saveDetails(d) { ok(await sb.rpc("save_my_details", { details: d })); },
    async savePhoto(file) {
      const path = `${need()}/${crypto.randomUUID()}`, old = (await this.me()).photo_path;
      ok(await sb.storage.from("photos").upload(path, file, { contentType: file.type }));
      await this.saveProfile({ photo_path: path });
      if (old) await sb.storage.from("photos").remove([old]);
    },
    // null means supabase/favorites.sql hasn't been run, so the save button stays hidden
    async favorites() {
      const r = await sb.from("favorites").select("specialist").eq("member", need());
      return r.error && ["PGRST205", "42P01"].includes(r.error.code) ? null : ok(r).map(x => x.specialist);
    },
    async setFavorite(id, on) {
      const t = sb.from("favorites"), r = await (on ? t.insert({ member: need(), specialist: id }) : t.delete().eq("member", need()).eq("specialist", id));
      if (r.error?.code !== "23505") ok(r); // already saved is fine
    },
    // Everyone's pictures, main photo first. null means supabase/photos.sql hasn't been run.
    async photos(p) {
      if (!user) return [];
      const r = await sb.from("member_photos").select("id,path").eq("member", p.id).order("created_at");
      if (r.error && ["PGRST205", "42P01"].includes(r.error.code)) return null;
      const list = ok(r);
      if (p.photo_path && !list.some(x => x.path === p.photo_path)) list.push({ id: "main", path: p.photo_path });
      return list.map(x => ({ id: x.path, main: x.path === p.photo_path, url: withPhoto({ photo_path: x.path }).photo })).sort((a, b) => b.main - a.main);
    },
    async addPhoto(file) {
      const path = `${need()}/${crypto.randomUUID()}`, files = sb.storage.from("photos");
      ok(await files.upload(path, file, { contentType: file.type }));
      const r = await sb.from("member_photos").insert({ member: user.id, path });
      if (r.error) { await files.remove([path]); ok(r); }
      if (!(await this.me()).photo_path) await this.mainPhoto(path);
    },
    async mainPhoto(path) { await this.saveProfile({ photo_path: path }); },
    async removePhoto(path) {
      const mine = await this.me(), next = (await this.photos(mine)).find(x => x.id !== path);
      if (mine.photo_path === path) await this.mainPhoto(next ? next.id : null);
      ok(await sb.from("member_photos").delete().eq("member", need()).eq("path", path));
      await sb.storage.from("photos").remove([path]);
    },
    // Forum. null means supabase/forum.sql hasn't been run.
    async topics(limit = 100) { need(); const r = await sb.from("forum_list").select("*").order("last_at", { ascending: false }).limit(limit); return missing(r) ? null : ok(r).map(withPhoto); },
    async topic(id) {
      need(); if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const t = ok(await sb.from("forum_list").select("*").eq("id", id).maybeSingle());
      return t && { ...withPhoto(t), posts: ok(await sb.from("forum_posts").select("*").eq("topic", id).order("created_at").limit(500)).map(withPhoto) };
    },
    async addTopic(title, body) { return ok(await sb.from("forum_topics").insert({ author: need(), title, body }).select("id").single()).id; },
    async addReply(topic, body) { ok(await sb.from("forum_replies").insert({ topic, author: need(), body })); },
    async removeTopic(id) { ok(await sb.from("forum_topics").delete().eq("id", id)); },
    async removeReply(id) { ok(await sb.from("forum_replies").delete().eq("id", id)); },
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
      const mine = await this.me(), old = mine ? (await this.photos(mine))?.map(x => x.id) || [mine.photo_path].filter(Boolean) : [];
      if (old.length) await sb.storage.from("photos").remove(old);
      ok(await sb.rpc("delete_my_account")); await sb.auth.signOut({ scope: "local" }); user = null;
    }
  };
};
