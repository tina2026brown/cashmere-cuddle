// The homepage's sign up, sign in and sign out.
// Accounts live in Supabase and are shared with the members area, so this uses
// the same code: members/js/store-live.js
const settings = window.CASHMERE;
const accountsOpen = Boolean(settings.supabaseUrl && settings.supabaseKey);
const store = accountsOpen ? liveStore(settings) : null;

// Connects as the page loads. Errors show when someone uses a form.
const ready = store ? store.init(() => {}) : Promise.resolve();
ready.catch(() => {});

const signedOutBox = document.getElementById("signed-out");
const signedInBox = document.getElementById("signed-in");

async function showMember() {
  const member = await store.me();
  signedOutBox.hidden = Boolean(member);
  signedInBox.hidden = !member;
  document.getElementById("member-name").textContent = member ? member.display_name : "";
  return member;
}

function openDialog(id) {
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
  document.getElementById(id).showModal();
}

function showMessage(title, text, profileLink = false) {
  document.getElementById("message-profile").hidden = !profileLink;
  document.getElementById("message-title").textContent = title;
  document.getElementById("message-text").textContent = text;
  openDialog("message-dialog");
}

// What each form does when it's sent
const actions = {
  async signUp(form) {
    const email = form.email.value.trim();
    const result = await store.signUp({
      role: "cuddlee",
      display_name: form.username.value.trim(),
      email,
      password: form.password.value,
    });
    if (result.ready) {
      await showMember();
      showMessage(
        "Welcome! One more step",
        "You must complete your profile and save it before it becomes active.",
        true,
      );
    } else {
      showMessage("Check your email", `We sent a link to ${email}. Open it to confirm your account, then complete your profile.`);
    }
  },
  async logIn(form) {
    await store.logIn(form.username.value, form.password.value);
    const member = await showMember();
    document.getElementById("signin-dialog").close();
    if (!profileDone(member)) {
      showMessage(
        "One more step",
        "You must complete your profile and save it before it becomes active.",
        true,
      );
    }
  },
};

// Buttons that open a pop-up form, such as data-open="signup-dialog"
document.querySelectorAll("[data-open]").forEach((button) => {
  button.addEventListener("click", () => {
    if (accountsOpen) openDialog(button.dataset.open);
    else showMessage("Opening soon", "Member accounts are almost ready. You can book a session below.");
  });
});

document.querySelectorAll(".account-dialog").forEach((dialog) => {
  dialog.querySelector(".close-btn").addEventListener("click", () => dialog.close());

  const form = dialog.querySelector("form");
  if (!form) return;
  const error = dialog.querySelector(".account-error");
  const submit = form.querySelector(".submit-btn");
  const { password } = form.elements;

  // Closing keeps what was typed, in case it was closed by accident
  dialog.addEventListener("close", () => {
    password.type = "password";
    form.querySelector("[data-show]").checked = false;
    error.textContent = "";
  });
  form.querySelector("[data-show]").addEventListener("change", (event) => {
    password.type = event.target.checked ? "text" : "password";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    submit.disabled = true;
    try {
      await ready;
      await actions[form.dataset.action](form.elements);
      form.reset();
    } catch (problem) {
      error.textContent = problem.message;
    }
    submit.disabled = false;
  });
});

document.getElementById("signout-btn").addEventListener("click", async () => {
  await store.logOut();
  await showMember();
});

// On page load, check whether this visitor is already signed in
if (store) ready.then(showMember).catch(() => {});
