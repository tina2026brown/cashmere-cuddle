// The rules, in one place. The homepage and the members area both use this file.
window.CASHMERE_RULES = `<div class="split"><div><h2>Every session</h2>
      <p><strong>Platonic, always.</strong> No sexual touch, requests or messages. Breaking this rule ends your membership.</p><p><strong>Clothes stay on.</strong> Wear something comfortable that covers you.</p><p><strong>Ask first.</strong> Agree on what feels comfortable before you begin. A yes can become a no at any moment.</p><p><strong>Anyone can stop.</strong> Either person can pause or end a session at any time, for any reason.</p><p><strong>Adults only.</strong> Everyone must be 18 or older.</p><p><strong>Show up fresh and sober.</strong> Clean, on time, and never under the influence.</p></div>
      <div class="rope"><h2>Meeting someone new</h2><p>Message first, and ask any question you have. If something feels off, decline.</p><p>Consider meeting in a public place before your first session.</p><p>Tell a friend where you'll be, who you're with and when you'll be done.</p><p>Share your address only after a session is accepted.</p><p>Use Report on any profile or chat to tell us about a problem. Use Block to stop contact.</p><p><strong>In danger? Call 911.</strong></p></div></div>
      <p style="margin-top:32px">Cashmere Cuddle offers companionship. It isn't medical care, massage or therapy.</p>`;

// A profile is active once these are filled in and saved
window.profileDone = (p) => Boolean(p.city && p.state && (p.role !== "connoisseur" || (p.about && p.terms_agreed_at)));

window.CASHMERE_TERMS = `
  <p><strong>The commission is 12%</strong> of the booked price of each session that takes place. You keep the rest, and all tips.</p>
  <p><strong>You collect the full price in cash</strong> from the client at the session.</p>
  <p><strong>4 hours after the session ends,</strong> we email you a request for the commission.</p>
  <p><strong>You have 48 hours</strong> from that email to pay it to $Cashmerecuddle on Cash App. Then choose “I've paid” on your Sessions page.</p>
  <p><strong>If it isn't paid in time,</strong> your account is suspended until we receive it. You're hidden from search and can't accept new sessions. Sessions you already accepted are still on.</p>
  <p><strong>If the session didn't happen,</strong> or the client didn't pay you, tell us on your Sessions page or by email before the 48 hours are up. We'll check whether the commission applies.</p>
  <p><strong>If we can't find a payment</strong> you told us about, we'll ask again and give you 24 hours.</p>`;

// Any button with data-rules or data-terms opens that text on top of the page,
// so a half-filled form underneath stays exactly as it was.
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-rules], [data-terms]");
  if (!button) return;
  const terms = button.hasAttribute("data-terms");
  let dialog = document.getElementById("rules-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "rules-dialog";
    dialog.style.cssText =
      "box-sizing:border-box;width:min(640px,calc(100% - 32px));max-height:85vh;overflow:auto;padding:24px;" +
      "border:3px solid #d9963b;border-radius:16px;background:#f8f1e7;color:#26305e;font:1rem/1.6 Roboto,Arial,sans-serif";
    document.body.append(dialog);
  }
  dialog.setAttribute("aria-label", terms ? "Commission terms" : "Rules and safety");
  dialog.innerHTML =
    (terms ? "<h2>Commission terms</h2>" + window.CASHMERE_TERMS : window.CASHMERE_RULES.replace('class="split"', "").replace('class="rope"', "")) +
    '<form method="dialog"><button class="submit-btn">Back to the form</button></form>';
  dialog.showModal();
  dialog.scrollTop = 0;
});
