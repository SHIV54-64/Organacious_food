const statusMessage = document.querySelector("#authStatus");
const logoutButton = document.querySelector("#logoutButton");

async function loadAuthenticatedHomepage() {
  try {
    const response = await fetch("/api/session", { cache: "no-store" });
    if (!response.ok)
      throw new Error("The server couldn't check your session.");
    const { user } = await response.json();

    if (!user) {
      window.location.replace("login.html");
      return;
    }

    const firstName = user.fullName.trim().split(/\s+/)[0];
    document.querySelector("#accountName").textContent = `Hi, ${firstName}`;
    document.querySelector("#accountAvatar").textContent =
      firstName.charAt(0).toUpperCase();
    document.body.classList.remove("auth-pending");
  } catch (error) {
    statusMessage.textContent =
      error.message || "Can't reach the authentication server.";
  }
}

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  try {
    const response = await fetch("/api/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Logout failed.");
    window.location.replace("login.html");
  } catch (error) {
    logoutButton.disabled = false;
    statusMessage.textContent =
      error.message || "Can't reach the authentication server.";
    document.body.classList.add("auth-pending");
  }
});

loadAuthenticatedHomepage();
