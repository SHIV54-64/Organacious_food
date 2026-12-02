const qs = (selector, scope = document) => scope.querySelector(selector);
const qsa = (selector, scope = document) => [
  ...scope.querySelectorAll(selector),
];
const formatINR = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

function loadSavedCart() {
  const savedCart = sessionStorage.getItem("organacious-cart");
  if (!savedCart) return [];

  try {
    const cart = JSON.parse(savedCart);
    if (
      !Array.isArray(cart) ||
      cart.some(
        (item) =>
          !item ||
          typeof item.name !== "string" ||
          !Number.isSafeInteger(item.price) ||
          item.price < 0 ||
          !Number.isInteger(item.qty) ||
          item.qty < 1 ||
          typeof item.image !== "string",
      )
    ) {
      throw new TypeError("Saved cart data is invalid.");
    }
    return cart;
  } catch (error) {
    console.error("Could not restore the saved cart:", error);
    sessionStorage.removeItem("organacious-cart");
    return [];
  }
}

const state = {
  cart: loadSavedCart(),
  wishlist: new Set(),
  testimonialsIndex: 0,
  selectedPlan: null,
};

const loader = qs("#loader");
const header = qs("#siteHeader");
const navToggle = qs("#navToggle");
const navMenu = qs("#navMenu");
const scrollProgress = qs("#scrollProgress");
const backToTop = qs("#backToTop");
const toast = qs("#toast");
const cartSidebar = qs("#cartSidebar");
const cartItems = qs("#cartItems");
const cartTotal = qs("#cartTotal");
const cartCount = qs("#cartCount");
const wishlistCount = qs("#wishlistCount");

window.addEventListener("load", () => {
  setTimeout(() => loader.classList.add("hidden"), 550);
  revealOnScroll();
});

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function updateChrome() {
  const scrolled = window.scrollY > 40;
  header.classList.toggle("scrolled", scrolled);
  backToTop.classList.toggle("show", window.scrollY > 650);

  const height = document.documentElement.scrollHeight - window.innerHeight;
  const progress = height > 0 ? (window.scrollY / height) * 100 : 0;
  scrollProgress.style.width = `${progress}%`;

  document.documentElement.style.setProperty(
    "--parallax",
    `${window.scrollY * 0.08}px`,
  );
}

window.addEventListener("scroll", updateChrome, { passive: true });
updateChrome();

navToggle.addEventListener("click", () => {
  const isOpen = navMenu.classList.toggle("open");
  navToggle.classList.toggle("active", isOpen);
  navToggle.setAttribute("aria-expanded", String(isOpen));
  document.body.classList.toggle("menu-open", isOpen);
});

qsa(".nav-menu a").forEach((link) => {
  link.addEventListener("click", () => {
    navMenu.classList.remove("open");
    navToggle.classList.remove("active");
    navToggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("menu-open");
  });
});

qs("#darkToggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem(
    "organacious-theme",
    document.body.classList.contains("dark") ? "dark" : "light",
  );
});

if (localStorage.getItem("organacious-theme") === "dark") {
  document.body.classList.add("dark");
}

qsa(".ripple").forEach((button) => {
  button.addEventListener("click", (event) => {
    const dot = document.createElement("span");
    const rect = button.getBoundingClientRect();
    dot.className = "ripple-dot";
    dot.style.left = `${event.clientX - rect.left}px`;
    dot.style.top = `${event.clientY - rect.top}px`;
    button.appendChild(dot);
    setTimeout(() => dot.remove(), 720);
  });
});

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.14 },
);

function revealOnScroll() {
  qsa(".reveal").forEach((element) => revealObserver.observe(element));
}

const counterObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const counter = entry.target;
      const target = Number(counter.dataset.counter);
      let current = 0;
      const step = Math.max(1, Math.ceil(target / 60));
      const tick = () => {
        current = Math.min(target, current + step);
        counter.textContent = `${current}${target === 98 ? "%" : "+"}`;
        if (current < target) requestAnimationFrame(tick);
      };
      tick();
      counterObserver.unobserve(counter);
    });
  },
  { threshold: 0.6 },
);

qsa("[data-counter]").forEach((counter) => counterObserver.observe(counter));

const additionalProducts = [
  {
    name: "Heirloom Tomato Crate",
    category: "vegetables",
    price: 99,
    badge: "Fresh",
    image: "https://images.unsplash.com/photo-1506806732259-39c2d0268443?auto=format&fit=crop&w=700&q=80",
    alt: "Fresh heirloom tomatoes",
  },
  {
    name: "Baby Spinach Bunch",
    category: "vegetables",
    price: 49,
    badge: "Local",
    image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=700&q=80",
    alt: "Fresh leafy greens",
  },
  {
    name: "Rainbow Bell Pepper Pack",
    category: "vegetables",
    price: 149,
    badge: "Seasonal",
    image: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=700&q=80",
    alt: "Colorful fresh vegetables",
  },
  {
    name: "Farm Broccoli Crown",
    category: "vegetables",
    price: 89,
    badge: "Fresh",
    image: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=700&q=80",
    alt: "Fresh green vegetables",
  },
  {
    name: "Persian Cucumber Bundle",
    category: "vegetables",
    price: 69,
    badge: "Local",
    image: "https://images.unsplash.com/photo-1471193945509-9ad0617afabf?auto=format&fit=crop&w=700&q=80",
    alt: "Fresh farm produce",
  },
  {
    name: "Organic Avocado Duo",
    category: "vegetables",
    price: 199,
    badge: "Popular",
    image: "https://images.unsplash.com/photo-1484723091739-30a097e8f929?auto=format&fit=crop&w=700&q=80",
    alt: "Avocado toast made with fresh ingredients",
  },
  {
    name: "Sweet Potato Crate",
    category: "vegetables",
    price: 79,
    badge: "Harvest",
    image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=700&q=80",
    alt: "Seasonal vegetable grain bowl",
  },
  {
    name: "Seasonal Squash Pair",
    category: "vegetables",
    price: 149,
    badge: "Fresh",
    image: "https://images.unsplash.com/photo-1466637574441-749b8f19452f?auto=format&fit=crop&w=700&q=80",
    alt: "Fresh seasonal cooking ingredients",
  },
  {
    name: "Blueberry Basket",
    category: "fruits",
    price: 299,
    badge: "Fresh",
    image: "https://images.unsplash.com/photo-1505576399279-565b52d4ac71?auto=format&fit=crop&w=700&q=80",
    alt: "Fresh fruit breakfast bowl",
  },
  {
    name: "Strawberry Basket",
    category: "fruits",
    price: 149,
    badge: "Seasonal",
    image: "https://images.unsplash.com/photo-1506368249639-73a05d6f6488?auto=format&fit=crop&w=700&q=80",
    alt: "Fresh organic grocery basket",
  },
  {
    name: "Organic Banana Bunch",
    category: "fruits",
    price: 59,
    badge: "Value",
    image: "https://images.unsplash.com/photo-1490818387583-1baba5e638af?auto=format&fit=crop&w=700&q=80",
    alt: "Fresh fruit and nutrition ingredients",
  },
  {
    name: "Seedless Grape Cluster",
    category: "fruits",
    price: 129,
    badge: "Fresh",
    image: "https://images.unsplash.com/photo-1543352634-a1c51d9f1fa7?auto=format&fit=crop&w=700&q=80",
    alt: "Fresh organic bowl",
  },
  {
    name: "Tropical Mango Box",
    category: "fruits",
    price: 399,
    badge: "Seasonal",
    image: "https://images.unsplash.com/photo-1601493700631-2b16ec4b4716?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=700",
    alt: "Fresh mangoes",
  },
  {
    name: "Dried Fruit Medley",
    category: "fruits",
    price: 249,
    badge: "Pantry",
    image: "https://images.unsplash.com/photo-1606923829579-0cb981a83e2e?auto=format&fit=crop&w=700&q=80",
    alt: "A selection of dried fruit",
  },
  {
    name: "Free-Range Eggs",
    category: "pantry",
    price: 99,
    badge: "Farm fresh",
    image: "https://images.unsplash.com/photo-1639194335563-d56b83f0060c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=700",
    alt: "Free-range eggs",
  },
  {
    name: "Creamy Greek Yogurt",
    category: "dairy",
    price: 99,
    badge: "New",
    image: "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=700&q=80",
    alt: "Greek yogurt with fresh fruit",
  },
  {
    name: "Aged Cheddar Wedge",
    category: "dairy",
    price: 249,
    badge: "Artisan",
    image: "https://images.unsplash.com/photo-1683314573422-649a3c6ad784?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=700",
    alt: "A wedge of aged cheddar cheese",
  },
  {
    name: "Cultured Butter Roll",
    category: "dairy",
    price: 129,
    badge: "Farm fresh",
    image: "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=700",
    alt: "Slices of cultured butter",
  },
  {
    name: "Creamy Goat Cheese",
    category: "dairy",
    price: 299,
    badge: "Artisan",
    image: "https://images.unsplash.com/photo-1624806992066-5ffcf7ca186b?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=700",
    alt: "Fresh goat cheese",
  },
  {
    name: "Fresh Juice Sampler",
    category: "drinks",
    price: 199,
    badge: "Fresh",
    image: "https://images.unsplash.com/photo-1622597467836-f3285f2131b8?auto=format&fit=crop&w=700&q=80",
    alt: "An assortment of freshly pressed juices",
  },
  {
    name: "Mixed Berry Smoothie",
    category: "drinks",
    price: 149,
    badge: "Fresh blend",
    image: "https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=700&q=80",
    alt: "Berry smoothie topped with fresh berries",
  },
  {
    name: "Vanilla Oat Milk",
    category: "drinks",
    price: 179,
    badge: "Dairy free",
    image: "https://images.unsplash.com/photo-1639151082235-406d8eb262b9?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=700",
    alt: "A bottle and glass of oat milk",
  },
  {
    name: "Berry Kefir Smoothie",
    category: "drinks",
    price: 149,
    badge: "New",
    image: "https://images.unsplash.com/photo-1575159249868-df58bf5e09ec?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=700",
    alt: "A fruit smoothie in a glass",
  },
  {
    name: "Mint Green Tea",
    category: "drinks",
    price: 99,
    badge: "Caffeine light",
    image: "https://images.unsplash.com/photo-1627435601361-ec25f5b1d0e5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=700",
    alt: "A glass cup of green tea with leaves",
  },
];

const productGrid = qs("#productGrid");
productGrid.insertAdjacentHTML(
  "beforeend",
  additionalProducts
    .map(
      (product) => `
        <article class="product-card reveal" data-category="${product.category}" data-name="${product.name}" data-price="${product.price}">
          <button class="wish-btn" aria-label="Add ${product.name} to wishlist">♡</button>
          <span class="discount">${product.badge}</span>
          <img src="${product.image}" alt="${product.alt}" loading="lazy" decoding="async">
          <div>
            <span class="stars">★★★★★</span>
            <h3>${product.name}</h3>
            <p>${formatINR(product.price)}</p>
          </div>
          <div class="product-actions">
            <button class="quick-view">Quick View</button>
            <button class="add-cart">Add to Cart</button>
          </div>
        </article>
      `,
    )
    .join(""),
);

qsa(".filter-btn").forEach((button) => {
  button.addEventListener("click", () => {
    qsa(".filter-btn").forEach((btn) => btn.classList.remove("active"));
    button.classList.add("active");

    const filter = button.dataset.filter;
    qsa(".product-card").forEach((card) => {
      card.classList.toggle(
        "hide",
        filter !== "all" && card.dataset.category !== filter,
      );
    });
  });
});

function renderCart() {
  sessionStorage.setItem("organacious-cart", JSON.stringify(state.cart));
  cartCount.textContent = state.cart.reduce((sum, item) => sum + item.qty, 0);
  const total = state.cart.reduce(
    (sum, item) => sum + item.price * item.qty,
    0,
  );
  cartTotal.textContent = formatINR(total);

  if (!state.cart.length) {
    cartItems.innerHTML = "<p>Your cart is empty.</p>";
    return;
  }

  cartItems.innerHTML = state.cart
    .map(
      (item) => `
    <div class="cart-item">
      <img src="${item.image}" alt="${item.name}">
      <div>
        <strong>${item.name}</strong>
        <p>${formatINR(item.price)} × ${item.qty}</p>
      </div>
      <button class="icon-btn remove-cart" data-name="${item.name}" aria-label="Remove ${item.name}">×</button>
    </div>
  `,
    )
    .join("");

  qsa(".remove-cart", cartItems).forEach((button) => {
    button.addEventListener("click", () => {
      state.cart = state.cart.filter(
        (item) => item.name !== button.dataset.name,
      );
      renderCart();
      showToast("Item removed from cart");
    });
  });
}

qsa(".add-cart").forEach((button) => {
  button.addEventListener("click", () => {
    const card = button.closest(".product-card");
    const product = {
      name: card.dataset.name,
      price: Number(card.dataset.price),
      image: qs("img", card).src,
      qty: 1,
    };
    const existing = state.cart.find((item) => item.name === product.name);
    if (existing) existing.qty += 1;
    else state.cart.push(product);
    renderCart();
    showToast(`${product.name} added to cart`);
  });
});

qsa(".select-plan").forEach((button) => {
  button.addEventListener("click", () => {
    const planCard = button.closest("article");
    const plan = {
      name: qs("h3", planCard).textContent.trim(),
      price: qs("strong", planCard).textContent.trim(),
    };
    state.selectedPlan = plan;

    qsa(".select-plan").forEach((planButton) => {
      const selected = planButton === button;
      planButton.setAttribute("aria-pressed", String(selected));
      planButton.textContent = selected ? "Selected" : "Select";
      planButton.closest("article").classList.toggle("selected", selected);
    });

    qs("#selectedPlanMessage").textContent =
      `${plan.name} selected at ${plan.price}.`;
    showToast(`${plan.name} plan selected`);
  });
});

qsa(".wish-btn").forEach((button) => {
  button.addEventListener("click", () => {
    const card = button.closest(".product-card");
    const name = card.dataset.name;
    if (state.wishlist.has(name)) {
      state.wishlist.delete(name);
      button.classList.remove("active");
      button.textContent = "♡";
    } else {
      state.wishlist.add(name);
      button.classList.add("active");
      button.textContent = "♥";
    }
    wishlistCount.textContent = state.wishlist.size;
    showToast(
      state.wishlist.has(name) ? "Saved to wishlist" : "Removed from wishlist",
    );
  });
});

qs("#cartOpen").addEventListener("click", () => {
  cartSidebar.classList.add("open");
  cartSidebar.setAttribute("aria-hidden", "false");
  document.body.classList.add("cart-open");
});

qs("#cartClose").addEventListener("click", closeCart);

function closeCart() {
  cartSidebar.classList.remove("open");
  cartSidebar.setAttribute("aria-hidden", "true");
  document.body.classList.remove("cart-open");
}

qsa(".quick-view").forEach((button) => {
  button.addEventListener("click", () => {
    const card = button.closest(".product-card");
    showToast(`${card.dataset.name}: fresh, organic, and ready for delivery`);
  });
});

function updateCountdown() {
  const now = new Date();
  const target = new Date();
  target.setDate(now.getDate() + 9);
  target.setHours(23, 59, 59, 999);
  const diff = target - now;

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  qs("[data-days]").textContent = String(days).padStart(2, "0");
  qs("[data-hours]").textContent = String(hours).padStart(2, "0");
  qs("[data-minutes]").textContent = String(minutes).padStart(2, "0");
  qs("[data-seconds]").textContent = String(seconds).padStart(2, "0");
}

updateCountdown();
setInterval(updateCountdown, 1000);

const testimonials = qsa(".testimonial");
setInterval(() => {
  testimonials[state.testimonialsIndex].classList.remove("active");
  state.testimonialsIndex = (state.testimonialsIndex + 1) % testimonials.length;
  testimonials[state.testimonialsIndex].classList.add("active");
}, 4200);

const searchModal = qs("#searchModal");
const productSearch = qs("#productSearch");
const suggestions = qs("#suggestions");
const products = qsa(".product-card").map((card) => ({
  name: card.dataset.name,
  category: card.dataset.category,
  price: card.dataset.price,
  searchText: [
    card.dataset.name,
    card.dataset.category,
    qs("img", card).alt,
  ]
    .join(" ")
    .toLowerCase(),
  card,
}));

qs("#searchOpen").addEventListener("click", () => {
  searchModal.classList.add("open");
  searchModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  setTimeout(() => productSearch.focus(), 100);
});

qs("#searchClose").addEventListener("click", closeSearch);
searchModal.addEventListener("click", (event) => {
  if (event.target === searchModal) closeSearch();
});

function closeSearch() {
  searchModal.classList.remove("open");
  searchModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
  productSearch.value = "";
  suggestions.innerHTML = "";
}

productSearch.addEventListener("input", () => {
  const term = productSearch.value.trim().toLowerCase();
  if (!term) {
    suggestions.innerHTML = "";
    return;
  }

  const searchTerms = term.split(/\s+/).map((searchTerm) => {
    if (searchTerm.endsWith("ies") && searchTerm.length > 4) {
      return `${searchTerm.slice(0, -3)}y`;
    }
    return searchTerm.endsWith("s") && !searchTerm.endsWith("ss")
      ? searchTerm.slice(0, -1)
      : searchTerm;
  });
  const matches = products.filter((product) =>
    searchTerms.every((searchTerm) => product.searchText.includes(searchTerm)),
  );

  suggestions.innerHTML = matches.length
    ? matches
        .map(
          (product) =>
            `<button type="button" data-product-name="${product.name}" aria-label="View ${product.name} for ${formatINR(Number(product.price))}"><span>${product.name}</span><span>${formatINR(Number(product.price))}</span></button>`,
        )
        .join("")
    : "<p>No matching organic products found.</p>";
});

function showSearchResult(product) {
  qs('.filter-btn[data-filter="all"]').click();
  closeSearch();
  product.card.scrollIntoView({ behavior: "smooth", block: "center" });
}

suggestions.addEventListener("click", (event) => {
  const resultButton = event.target.closest("[data-product-name]");
  if (!resultButton) return;

  const product = products.find(
    (item) => item.name === resultButton.dataset.productName,
  );
  if (product) showSearchResult(product);
});

productSearch.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeSearch();
    return;
  }
  if (event.key !== "Enter") return;

  event.preventDefault();
  const firstResult = suggestions.querySelector("[data-product-name]");
  if (firstResult) firstResult.click();
});

qsa(".accordion__trigger").forEach((trigger) => {
  trigger.addEventListener("click", () => {
    const wasActive = trigger.classList.contains("active");
    qsa(".accordion__trigger").forEach((item) =>
      item.classList.remove("active"),
    );
    if (!wasActive) trigger.classList.add("active");
  });
});

function validateEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

qs("#newsletterForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const email = qs("#newsletterEmail").value.trim();
  const message = qs("#newsletterMessage");

  if (!validateEmail(email)) {
    message.textContent = "Please enter a valid email address.";
    showToast("Email needs a quick check");
    return;
  }

  message.textContent = "Welcome to the harvest list.";
  event.target.reset();
  showToast("Subscription confirmed");
});

qs("#contactForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = qs("#name").value.trim();
  const email = qs("#email").value.trim();
  const message = qs("#message").value.trim();

  if (!name || !validateEmail(email) || message.length < 8) {
    showToast("Please complete the contact form correctly");
    return;
  }

  event.target.reset();
  showToast("Message sent. We will reply soon.");
});

const lightbox = qs("#lightbox");
const lightboxImage = qs(".lightbox img");

qsa(".masonry img").forEach((image) => {
  image.addEventListener("click", () => {
    lightboxImage.src = image.src;
    lightboxImage.alt = image.alt;
    lightbox.classList.add("open");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
  });
});

qs("#lightboxClose").addEventListener("click", closeLightbox);
lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) closeLightbox();
});

function closeLightbox() {
  lightbox.classList.remove("open");
  lightbox.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
}

backToTop.addEventListener("click", () =>
  window.scrollTo({ top: 0, behavior: "smooth" }),
);

qs("#chatButton").addEventListener("click", () => {
  showToast("Chat support is online. How can we help?");
});

const cookieBanner = qs("#cookieBanner");
if (localStorage.getItem("organacious-cookies") !== "accepted") {
  setTimeout(() => cookieBanner.classList.add("show"), 1200);
}

const footerActionsObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      document.body.classList.toggle("footer-visible", entry.isIntersecting);
    });
  },
  { threshold: 0 },
);

footerActionsObserver.observe(qs(".footer__bottom"));

const heroActionsObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      document.body.classList.toggle("hero-visible", entry.isIntersecting);
    });
  },
  { threshold: 0 },
);

heroActionsObserver.observe(qs(".hero"));

const contactActionsObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      document.body.classList.toggle("contact-visible", entry.isIntersecting);
    });
  },
  { threshold: 0 },
);

contactActionsObserver.observe(qs("#contact"));

qs("#acceptCookies").addEventListener("click", () => {
  localStorage.setItem("organacious-cookies", "accepted");
  cookieBanner.classList.remove("show");
  showToast("Cookie preferences saved");
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  closeSearch();
  closeLightbox();
  closeCart();
});

renderCart();
