const profileForm = document.querySelector("#profileForm");
const profileMessage = document.querySelector("#profileMessage");
const saveProfileButton = document.querySelector("#saveProfile");

function showProfileMessage(message, isError = false) {
  profileMessage.textContent = message;
  profileMessage.classList.toggle("is-error", isError);
}

function fillProfile(profile) {
  for (const field of [
    "fullName",
    "email",
    "phone",
    "addressLine",
    "apartment",
    "city",
    "region",
    "postalCode",
  ]) {
    profileForm.elements.namedItem(field).value = profile[field] || "";
  }
  const firstName = profile.fullName.trim().charAt(0).toUpperCase();
  document.querySelector("#profileMark").textContent = firstName || "OF";
}

async function loadProfile() {
  try {
    const response = await fetch("/api/profile", { cache: "no-store" });
    if (response.status === 401) {
      window.location.replace("login.html");
      return;
    }

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "Your profile could not be loaded.");
    }

    fillProfile(result.profile);
    saveProfileButton.disabled = false;
  } catch (error) {
    showProfileMessage(
      error.message || "Your profile could not be loaded. Please try again.",
      true,
    );
  }
}

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showProfileMessage("");
  if (!profileForm.reportValidity()) return;

  const formData = new FormData(profileForm);
  const values = Object.fromEntries(formData.entries());
  const hasAddress = [
    values.addressLine,
    values.apartment,
    values.city,
    values.region,
    values.postalCode,
  ].some((value) => value.trim());
  if (
    hasAddress &&
    (!values.addressLine.trim() ||
      !values.city.trim() ||
      !values.region.trim() ||
      !values.postalCode.trim())
  ) {
    showProfileMessage(
      "To save a delivery address, complete the street, city, state, and PIN code.",
      true,
    );
    return;
  }

  saveProfileButton.disabled = true;
  saveProfileButton.textContent = "Saving…";

  try {
    const response = await fetch("/api/profile", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "Your profile could not be saved.");
    }

    fillProfile(result.profile);
    showProfileMessage("Your profile details have been saved.");
    window.setTimeout(() => {
      window.location.assign("index.html");
    }, 900);
  } catch (error) {
    showProfileMessage(
      error.message || "Your profile could not be saved. Please try again.",
      true,
    );
  } finally {
    saveProfileButton.disabled = false;
    saveProfileButton.textContent = "Save changes";
  }
});

loadProfile();
