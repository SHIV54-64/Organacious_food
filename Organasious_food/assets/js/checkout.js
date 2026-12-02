const checkoutForm = document.querySelector("#checkoutForm");
const checkoutLayout = document.querySelector("#checkoutLayout");
const checkoutError = document.querySelector("#checkoutError");
const orderError = document.querySelector("#orderError");
const placeOrderButton = document.querySelector("#placeOrder");
const checkoutItems = document.querySelector("#checkoutItems");
const checkoutTotal = document.querySelector("#checkoutTotal");
const itemCount = document.querySelector("#itemCount");
const emptyCheckout = document.querySelector("#emptyCheckout");
const orderConfirmation = document.querySelector("#orderConfirmation");
const formatINR = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

let cart = [];
let catalog = new Map();

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function readCart() {
  const savedCart = sessionStorage.getItem("organacious-cart");
  if (!savedCart) return [];

  let parsedCart;
  try {
    parsedCart = JSON.parse(savedCart);
  } catch (error) {
    throw new Error("Your saved cart could not be read. Please return to the store.");
  }

  if (
    !Array.isArray(parsedCart) ||
    parsedCart.some(
      (item) =>
        !item ||
        typeof item.name !== "string" ||
        !Number.isInteger(item.qty) ||
        item.qty < 1 ||
        typeof item.image !== "string",
    )
  ) {
    throw new Error("Your saved cart is invalid. Please return to the store.");
  }

  return parsedCart;
}

function renderOrderSummary() {
  let total = 0;
  checkoutItems.replaceChildren();

  for (const item of cart) {
    const unitPrice = catalog.get(item.name);
    if (!Number.isSafeInteger(unitPrice)) {
      throw new Error(
        `${item.name} is no longer available. Return to the store and refresh your cart.`,
      );
    }

    const lineTotal = unitPrice * item.qty;
    total += lineTotal;

    const row = document.createElement("li");
    row.className = "checkout-item";
    const image = document.createElement("img");
    image.src = item.image;
    image.alt = "";
    image.loading = "lazy";

    const details = document.createElement("div");
    const name = document.createElement("strong");
    name.className = "checkout-item-name";
    name.textContent = item.name;
    const quantity = document.createElement("span");
    quantity.className = "checkout-item-quantity";
    quantity.textContent = `${formatINR(unitPrice)} × ${item.qty}`;
    details.append(name, quantity);

    const price = document.createElement("span");
    price.className = "checkout-item-price";
    price.textContent = formatINR(lineTotal);
    row.append(image, details, price);
    checkoutItems.append(row);
  }

  checkoutTotal.textContent = formatINR(total);
  const quantityTotal = cart.reduce((sum, item) => sum + item.qty, 0);
  itemCount.textContent = `${quantityTotal} ${
    quantityTotal === 1 ? "item" : "items"
  } in your basket`;
}

async function loadCheckout() {
  try {
    const [profileResponse, catalogResponse] = await Promise.all([
      fetch("/api/profile", { cache: "no-store" }),
      fetch("/api/order-catalog", { cache: "no-store" }),
    ]);

    if (profileResponse.status === 401 || catalogResponse.status === 401) {
      window.location.replace("login.html");
      return;
    }
    if (!profileResponse.ok) {
      const result = await profileResponse.json();
      throw new Error(result.error || "Your profile could not be loaded.");
    }

    if (!catalogResponse.ok) {
      const result = await catalogResponse.json();
      throw new Error(result.error || "Product prices could not be loaded.");
    }
    const { profile } = await profileResponse.json();
    const catalogResult = await catalogResponse.json();
    catalog = new Map(
      catalogResult.products.map((product) => [product.name, product.price]),
    );

    checkoutForm.elements.namedItem("fullName").value = profile.fullName;
    checkoutForm.elements.namedItem("email").value = profile.email;
    checkoutForm.elements.namedItem("phone").value = profile.phone;
    checkoutForm.elements.namedItem("addressLine").value =
      profile.addressLine;
    checkoutForm.elements.namedItem("apartment").value = profile.apartment;
    checkoutForm.elements.namedItem("city").value = profile.city;
    checkoutForm.elements.namedItem("region").value = profile.region;
    checkoutForm.elements.namedItem("postalCode").value = profile.postalCode;
    document.querySelector("#checkoutGreeting").textContent =
      `Hello ${profile.fullName}, please confirm your delivery details.`;

    cart = readCart();
    if (!cart.length) {
      emptyCheckout.hidden = false;
      return;
    }

    renderOrderSummary();
    checkoutLayout.hidden = false;
  } catch (error) {
    showError(
      checkoutError,
      error.message || "Checkout could not be loaded. Please try again.",
    );
  }
}

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  orderError.hidden = true;
  if (!checkoutForm.reportValidity()) return;

  placeOrderButton.disabled = true;
  placeOrderButton.textContent = "Placing order…";

  const formData = new FormData(checkoutForm);
  const payload = {
    fullName: formData.get("fullName"),
    phone: formData.get("phone"),
    addressLine: formData.get("addressLine"),
    apartment: formData.get("apartment"),
    city: formData.get("city"),
    region: formData.get("region"),
    postalCode: formData.get("postalCode"),
    deliveryNotes: formData.get("deliveryNotes"),
    paymentMethod: formData.get("paymentMethod"),
    items: cart.map((item) => ({
      name: item.name,
      quantity: item.qty,
    })),
  };

  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "Your order could not be placed.");
    }
    if (!result.order || !result.order.id) {
      throw new Error("The server returned an invalid order confirmation.");
    }

    sessionStorage.removeItem("organacious-cart");
    checkoutLayout.hidden = true;
    document.querySelector("#confirmationName").textContent =
      payload.fullName.trim();
    document.querySelector("#confirmationId").textContent = result.order.id;
    const paymentLabel =
      payload.paymentMethod === "upi_on_delivery"
        ? "UPI to the delivery partner"
        : "cash on delivery";
    document.querySelector("#confirmationPayment").textContent =
      `Order total: ${formatINR(result.order.total)}. Payment: ${paymentLabel}. No online payment was taken.`;
    orderConfirmation.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (error) {
    showError(
      orderError,
      error.message || "Your order could not be placed. Please try again.",
    );
  } finally {
    placeOrderButton.disabled = false;
    placeOrderButton.textContent = "Place order";
  }
});

loadCheckout();
