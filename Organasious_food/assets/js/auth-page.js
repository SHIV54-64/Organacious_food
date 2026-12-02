const form = document.querySelector("#authForm");
const message = document.querySelector("#authMessage");
const submitButton = document.querySelector("#authSubmit");
const isSignup = form.dataset.mode === "signup";

function showMessage(text, type = "error") {
  message.textContent = text;
  message.className = `auth-message ${type}`;
}

async function requestJson(url, payload) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      "Can't reach the server. Start it with npm start and try again.",
    );
  }

  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "The request could not be completed.");
  return result;
}

async function redirectIfLoggedIn() {
  try {
    const response = await fetch("/api/session", { cache: "no-store" });
    if (!response.ok)
      throw new Error("The server couldn't check your session.");
    const { user } = await response.json();
    if (user) window.location.replace("index.html");
  } catch (error) {
    showMessage(error.message || "Can't reach the authentication server.");
  }
}

document.querySelectorAll("[data-password-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.passwordToggle);
    const shouldShow = input.type === "password";
    input.type = shouldShow ? "text" : "password";
    button.textContent = shouldShow ? "Hide" : "Show";
    button.setAttribute(
      "aria-label",
      `${shouldShow ? "Hide" : "Show"} password`,
    );
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  const payload = {
    email: form.elements.email.value.trim(),
    password: form.elements.password.value,
  };

  if (isSignup) {
    payload.fullName = form.elements.fullName.value.trim();
    payload.confirmPassword = form.elements.confirmPassword.value;

    if (!payload.fullName) {
      showMessage("Enter your full name.");
      return;
    }
    if (payload.password !== payload.confirmPassword) {
      showMessage("Your passwords do not match.");
      return;
    }
  }

  submitButton.disabled = true;
  submitButton.textContent = isSignup ? "Creating account…" : "Logging in…";

  try {
    await requestJson(isSignup ? "/api/signup" : "/api/login", payload);
    window.location.replace("index.html");
  } catch (error) {
    showMessage(error.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = isSignup ? "Create account" : "Log in";
  }
});

const resetButton = document.querySelector("#forgotPassword");
if (resetButton) {
  resetButton.addEventListener("click", async () => {
    const email = form.elements.email.value.trim();
    if (!email) {
      form.elements.email.focus();
      showMessage(
        "Enter your email address above, then choose Forgot password.",
      );
      return;
    }
    if (!form.elements.email.checkValidity()) {
      form.elements.email.reportValidity();
      return;
    }

    resetButton.disabled = true;
    try {
      const result = await requestJson("/api/password-reset", { email });
      showMessage(result.message, "success");
    } catch (error) {
      showMessage(error.message);
    } finally {
      resetButton.disabled = false;
    }
  });
}

redirectIfLoggedIn();
