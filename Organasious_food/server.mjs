import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { createReadStream, mkdirSync } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const rootDirectory = dirname(fileURLToPath(import.meta.url));
const databasePath = resolve(
  process.env.AUTH_DB_PATH ||
    `${rootDirectory}${sep}data${sep}organacious.sqlite`,
);
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const passwordKeyLength = 64;
const passwordSaltLength = 16;
const maximumRequestBytes = 16 * 1024;
const scryptAsync = promisify(scrypt);
const mimeTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webp", "image/webp"],
]);
const rateLimitBuckets = new Map();
const orderProductPrices = new Map([
  ["Organic Kale Basket", 149],
  ["Heritage Apple Box", 349],
  ["Grass-Fed Whole Milk", 89],
  ["Green Vegetable Juice", 129],
  ["Rainbow Carrots", 79],
  ["Mixed Citrus Fruit Pack", 249],
  ["Heirloom Tomato Crate", 99],
  ["Baby Spinach Bunch", 49],
  ["Rainbow Bell Pepper Pack", 149],
  ["Farm Broccoli Crown", 89],
  ["Persian Cucumber Bundle", 69],
  ["Organic Avocado Duo", 199],
  ["Sweet Potato Crate", 79],
  ["Seasonal Squash Pair", 149],
  ["Blueberry Basket", 299],
  ["Strawberry Basket", 149],
  ["Organic Banana Bunch", 59],
  ["Seedless Grape Cluster", 129],
  ["Tropical Mango Box", 399],
  ["Dried Fruit Medley", 249],
  ["Free-Range Eggs", 99],
  ["Creamy Greek Yogurt", 99],
  ["Aged Cheddar Wedge", 249],
  ["Cultured Butter Roll", 129],
  ["Creamy Goat Cheese", 299],
  ["Fresh Juice Sampler", 199],
  ["Mixed Berry Smoothie", 149],
  ["Vanilla Oat Milk", 179],
  ["Berry Kefir Smoothie", 149],
  ["Mint Green Tea", 99],
]);

mkdirSync(dirname(databasePath), { recursive: true });

const database = new DatabaseSync(databasePath);
database.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    address_line TEXT NOT NULL DEFAULT '',
    apartment TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    postal_code TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    address_line TEXT NOT NULL,
    apartment TEXT NOT NULL,
    city TEXT NOT NULL,
    region TEXT NOT NULL,
    postal_code TEXT NOT NULL,
    delivery_notes TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    items_json TEXT NOT NULL,
    total INTEGER NOT NULL,
    status TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS orders_user_created ON orders(user_id, created_at);
`);

const userColumns = new Set(
  database.prepare("PRAGMA table_info(users)").all().map((column) => column.name),
);
for (const [column, definition] of [
  ["phone", "TEXT NOT NULL DEFAULT ''"],
  ["address_line", "TEXT NOT NULL DEFAULT ''"],
  ["apartment", "TEXT NOT NULL DEFAULT ''"],
  ["city", "TEXT NOT NULL DEFAULT ''"],
  ["region", "TEXT NOT NULL DEFAULT ''"],
  ["postal_code", "TEXT NOT NULL DEFAULT ''"],
]) {
  if (!userColumns.has(column)) {
    database.exec(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function setSecurityHeaders(response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
}

function sendJson(response, status, value, additionalHeaders = {}) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
    "Content-Type": "application/json; charset=utf-8",
    ...additionalHeaders,
  });
  response.end(body);
}

function readJson(request) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let totalBytes = 0;
    let bodyTooLarge = false;

    request.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maximumRequestBytes && !bodyTooLarge) {
        bodyTooLarge = true;
        rejectBody(new HttpError(413, "Request body is too large."));
        return;
      }
      if (bodyTooLarge) return;
      chunks.push(chunk);
    });

    request.on("end", () => {
      if (bodyTooLarge) return;
      try {
        const body = Buffer.concat(chunks).toString("utf8");
        resolveBody(body ? JSON.parse(body) : {});
      } catch {
        rejectBody(new HttpError(400, "Send a valid JSON request."));
      }
    });

    request.on("error", rejectBody);
  });
}

function requireJson(request) {
  if (
    !request.headers["content-type"]
      ?.toLowerCase()
      .startsWith("application/json")
  ) {
    throw new HttpError(415, "Content-Type must be application/json.");
  }
}

function assertSameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return;

  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, "The request origin is not allowed.");
  }

  if (originHost !== request.headers.host) {
    throw new HttpError(403, "The request origin is not allowed.");
  }
}

function consumeRateLimit(request, action, maximum = 10) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const key = `${request.socket.remoteAddress || "unknown"}:${action}`;
  const attempts = (rateLimitBuckets.get(key) || []).filter(
    (timestamp) => now - timestamp < windowMs,
  );

  if (attempts.length >= maximum) {
    throw new HttpError(429, "Too many attempts. Wait a while and try again.");
  }

  attempts.push(now);
  rateLimitBuckets.set(key, attempts);

  if (rateLimitBuckets.size > 5000) {
    for (const [bucketKey, timestamps] of rateLimitBuckets) {
      if (!timestamps.some((timestamp) => now - timestamp < windowMs)) {
        rateLimitBuckets.delete(bucketKey);
      }
    }
  }
}

function normalizeEmail(email) {
  if (typeof email !== "string") {
    throw new HttpError(400, "Enter a valid email address.");
  }

  const normalized = email.trim().toLowerCase();
  if (
    normalized.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
  ) {
    throw new HttpError(400, "Enter a valid email address.");
  }
  return normalized;
}

function validatePassword(password) {
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  ) {
    throw new HttpError(400, "Password must be between 8 and 128 characters.");
  }
}

async function derivePasswordHash(password, salt) {
  return scryptAsync(password, salt, passwordKeyLength, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function sessionCookie(
  token,
  maxAgeSeconds = Math.floor(sessionLifetimeMs / 1000),
) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `organacious_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

function readSessionToken(request) {
  const cookies = request.headers.cookie || "";
  const sessionCookiePart = cookies
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("organacious_session="));
  return sessionCookiePart?.slice("organacious_session=".length) || null;
}

function getSessionUser(request) {
  const token = readSessionToken(request);
  if (!token || !/^[A-Za-z0-9_-]{40,}$/.test(token)) return null;

  const tokenHash = hashToken(token);
  const row = database
    .prepare(
      `
    SELECT users.id, users.full_name, users.email, sessions.expires_at
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
  `,
    )
    .get(tokenHash);

  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    database
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .run(tokenHash);
    return null;
  }

  return { id: row.id, fullName: row.full_name, email: row.email };
}

function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = Date.now() + sessionLifetimeMs;

  database
    .prepare("DELETE FROM sessions WHERE expires_at <= ?")
    .run(Date.now());
  database
    .prepare(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    )
    .run(tokenHash, userId, expiresAt);
  return token;
}

function validateRegistration(body) {
  const fullName =
    typeof body.fullName === "string" ? body.fullName.trim() : "";
  if (!fullName || fullName.length > 80) {
    throw new HttpError(400, "Enter a name of 1 to 80 characters.");
  }

  const email = normalizeEmail(body.email);
  validatePassword(body.password);
  if (body.password !== body.confirmPassword) {
    throw new HttpError(400, "Your passwords do not match.");
  }

  return { fullName, email, password: body.password };
}

function requiredOrderText(body, field, label, maximumLength) {
  const value = typeof body[field] === "string" ? body[field].trim() : "";
  if (!value || value.length > maximumLength) {
    throw new HttpError(
      400,
      `${label} is required and must be no more than ${maximumLength} characters.`,
    );
  }
  return value;
}

function optionalOrderText(body, field, label, maximumLength) {
  const value = typeof body[field] === "string" ? body[field].trim() : "";
  if (value.length > maximumLength) {
    throw new HttpError(
      400,
      `${label} must be no more than ${maximumLength} characters.`,
    );
  }
  return value;
}

function normalizeIndianPhone(value, required = false) {
  const rawPhone = typeof value === "string" ? value.trim() : "";
  if (!rawPhone) {
    if (required) {
      throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");
    }
    return "";
  }

  const phone = rawPhone.replace(/[\s()-]/g, "");
  if (
    rawPhone.length > 20 ||
    !/^(?:\+91)?[6-9]\d{9}$/.test(phone)
  ) {
    throw new HttpError(400, "Enter a valid 10-digit Indian mobile number.");
  }
  return phone;
}

function getUserProfile(userId) {
  const row = database
    .prepare(
      `
      SELECT full_name, email, phone, address_line, apartment, city, region, postal_code
      FROM users
      WHERE id = ?
    `,
    )
    .get(userId);

  if (!row) throw new HttpError(404, "Account profile was not found.");
  return {
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    addressLine: row.address_line,
    apartment: row.apartment,
    city: row.city,
    region: row.region,
    postalCode: row.postal_code,
  };
}

function handleGetProfile(request, response) {
  const user = getSessionUser(request);
  if (!user) throw new HttpError(401, "Please log in to view your profile.");
  sendJson(response, 200, { profile: getUserProfile(user.id) });
}

async function handleUpdateProfile(request, response) {
  assertSameOrigin(request);
  requireJson(request);
  consumeRateLimit(request, "profile-update", 10);

  const user = getSessionUser(request);
  if (!user) throw new HttpError(401, "Please log in to update your profile.");

  const body = await readJson(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Send valid profile details.");
  }

  const fullName =
    typeof body.fullName === "string" ? body.fullName.trim() : "";
  if (!fullName || fullName.length > 80) {
    throw new HttpError(400, "Name must be between 1 and 80 characters.");
  }

  const email = normalizeEmail(body.email);
  const phone = normalizeIndianPhone(body.phone);
  const addressLine = optionalOrderText(
    body,
    "addressLine",
    "Street address",
    200,
  );
  const apartment = optionalOrderText(body, "apartment", "Apartment", 100);
  const city = optionalOrderText(body, "city", "City", 80);
  const region = optionalOrderText(body, "region", "State", 80);
  const postalCode = optionalOrderText(body, "postalCode", "PIN code", 6);
  const hasDeliveryAddress = [
    addressLine,
    apartment,
    city,
    region,
    postalCode,
  ].some(Boolean);

  if (
    hasDeliveryAddress &&
    (!addressLine || !city || !region || !postalCode)
  ) {
    throw new HttpError(
      400,
      "To save a delivery address, complete the street, city, state, and PIN code.",
    );
  }
  if (postalCode && !/^[1-9]\d{5}$/.test(postalCode)) {
    throw new HttpError(400, "Enter a valid 6-digit PIN code.");
  }

  if (
    database
      .prepare("SELECT id FROM users WHERE email = ? AND id != ?")
      .get(email, user.id)
  ) {
    throw new HttpError(409, "That email address is already in use.");
  }

  try {
    database
      .prepare(
        `
        UPDATE users
        SET full_name = ?, email = ?, phone = ?, address_line = ?, apartment = ?,
            city = ?, region = ?, postal_code = ?
        WHERE id = ?
      `,
      )
      .run(
        fullName,
        email,
        phone,
        addressLine,
        apartment,
        city,
        region,
        postalCode,
        user.id,
      );
  } catch (error) {
    if (error.code === "ERR_SQLITE_CONSTRAINT_UNIQUE") {
      throw new HttpError(409, "That email address is already in use.");
    }
    throw error;
  }

  sendJson(response, 200, { profile: getUserProfile(user.id) });
}

async function handleCreateOrder(request, response) {
  assertSameOrigin(request);
  requireJson(request);
  consumeRateLimit(request, "order", 10);

  const user = getSessionUser(request);
  if (!user) throw new HttpError(401, "Please log in before placing an order.");

  const body = await readJson(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Send valid checkout details.");
  }

  const fullName = requiredOrderText(body, "fullName", "Name", 80);
  const phone = normalizeIndianPhone(body.phone, true);

  const addressLine = requiredOrderText(body, "addressLine", "Address", 200);
  const apartment = optionalOrderText(body, "apartment", "Apartment", 100);
  const city = requiredOrderText(body, "city", "City", 80);
  const region = requiredOrderText(body, "region", "State", 80);
  const postalCode = requiredOrderText(body, "postalCode", "PIN code", 6);
  if (!/^[1-9]\d{5}$/.test(postalCode)) {
    throw new HttpError(400, "Enter a valid 6-digit PIN code.");
  }
  const deliveryNotes = optionalOrderText(
    body,
    "deliveryNotes",
    "Delivery instructions",
    300,
  );

  const paymentMethod = body.paymentMethod;
  if (!["cash_on_delivery", "upi_on_delivery"].includes(paymentMethod)) {
    throw new HttpError(400, "Choose a supported payment method.");
  }

  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) {
    throw new HttpError(400, "Your cart is empty or contains too many products.");
  }

  const items = body.items.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new HttpError(400, "A cart item is invalid.");
    }

    const price = orderProductPrices.get(item.name);
    if (price === undefined) {
      throw new HttpError(
        400,
        "A product in your cart is no longer available. Please refresh your cart.",
      );
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50) {
      throw new HttpError(400, "Product quantities must be between 1 and 50.");
    }

    return {
      name: item.name,
      quantity: item.quantity,
      unitPrice: price,
      lineTotal: price * item.quantity,
    };
  });
  const total = items.reduce((sum, item) => sum + item.lineTotal, 0);
  if (!Number.isSafeInteger(total)) {
    throw new HttpError(400, "The order total is too large.");
  }

  const orderId = `OF-${randomBytes(8).toString("hex").toUpperCase()}`;
  const createdAt = Date.now();
  database
    .prepare(
      `
      INSERT INTO orders (
        id, user_id, full_name, email, phone, address_line, apartment, city,
        region, postal_code, delivery_notes, payment_method, items_json,
        total, status, payment_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    )
    .run(
      orderId,
      user.id,
      fullName,
      user.email,
      phone,
      addressLine,
      apartment,
      city,
      region,
      postalCode,
      deliveryNotes,
      paymentMethod,
      JSON.stringify(items),
      total,
      "pending",
      "unpaid",
      createdAt,
    );

  sendJson(response, 201, {
    order: {
      id: orderId,
      items,
      total,
      status: "pending",
      paymentStatus: "unpaid",
      paymentMethod,
    },
  });
}

async function handleSignup(request, response) {
  assertSameOrigin(request);
  requireJson(request);
  consumeRateLimit(request, "signup", 8);

  const { fullName, email, password } = validateRegistration(
    await readJson(request),
  );
  if (database.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
    throw new HttpError(
      409,
      "An account with this email already exists. Try logging in.",
    );
  }

  const salt = randomBytes(passwordSaltLength);
  const passwordHash = await derivePasswordHash(password, salt);
  let result;
  try {
    result = database
      .prepare(
        `
      INSERT INTO users (full_name, email, password_salt, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?)
    `,
      )
      .run(
        fullName,
        email,
        salt.toString("hex"),
        passwordHash.toString("hex"),
        Date.now(),
      );
  } catch (error) {
    if (error.code === "ERR_SQLITE_CONSTRAINT_UNIQUE") {
      throw new HttpError(
        409,
        "An account with this email already exists. Try logging in.",
      );
    }
    throw error;
  }

  const user = { id: Number(result.lastInsertRowid), fullName, email };
  const token = createSession(user.id);
  sendJson(response, 201, { user }, { "Set-Cookie": sessionCookie(token) });
}

async function handleLogin(request, response) {
  assertSameOrigin(request);
  requireJson(request);
  consumeRateLimit(request, "login", 10);

  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  validatePassword(body.password);
  const row = database
    .prepare(
      `
    SELECT id, full_name, email, password_salt, password_hash
    FROM users
    WHERE email = ?
  `,
    )
    .get(email);

  const salt = row
    ? Buffer.from(row.password_salt, "hex")
    : Buffer.alloc(passwordSaltLength, 0xa5);
  const expectedHash = row ? Buffer.from(row.password_hash, "hex") : null;
  const passwordHash = await derivePasswordHash(body.password, salt);
  const isValid = Boolean(
    row &&
    expectedHash &&
    expectedHash.length === passwordHash.length &&
    timingSafeEqual(expectedHash, passwordHash),
  );

  if (!isValid) {
    throw new HttpError(401, "The email or password is incorrect.");
  }

  const user = { id: row.id, fullName: row.full_name, email: row.email };
  const token = createSession(user.id);
  sendJson(response, 200, { user }, { "Set-Cookie": sessionCookie(token) });
}

async function handleLogout(request, response) {
  assertSameOrigin(request);
  requireJson(request);
  await readJson(request);
  const token = readSessionToken(request);
  if (token && /^[A-Za-z0-9_-]{40,}$/.test(token)) {
    database
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .run(hashToken(token));
  }

  sendJson(
    response,
    200,
    { ok: true },
    {
      "Set-Cookie": sessionCookie("", 0),
    },
  );
}

async function handleApiRequest(request, response, pathname) {
  if (request.method === "GET" && pathname === "/api/session") {
    sendJson(response, 200, { user: getSessionUser(request) });
    return;
  }

  if (request.method === "GET" && pathname === "/api/profile") {
    handleGetProfile(request, response);
    return;
  }

  if (request.method === "PUT" && pathname === "/api/profile") {
    await handleUpdateProfile(request, response);
    return;
  }

  if (request.method === "GET" && pathname === "/api/order-catalog") {
    if (!getSessionUser(request)) {
      throw new HttpError(401, "Please log in to continue to checkout.");
    }
    sendJson(response, 200, {
      products: [...orderProductPrices].map(([name, price]) => ({
        name,
        price,
      })),
    });
    return;
  }

  if (request.method === "POST" && pathname === "/api/orders") {
    await handleCreateOrder(request, response);
    return;
  }

  if (request.method === "POST" && pathname === "/api/signup") {
    await handleSignup(request, response);
    return;
  }

  if (request.method === "POST" && pathname === "/api/login") {
    await handleLogin(request, response);
    return;
  }

  if (request.method === "POST" && pathname === "/api/logout") {
    await handleLogout(request, response);
    return;
  }

  if (request.method === "POST" && pathname === "/api/password-reset") {
    assertSameOrigin(request);
    requireJson(request);
    consumeRateLimit(request, "password-reset", 5);
    const body = await readJson(request);
    normalizeEmail(body.email);
    throw new HttpError(
      503,
      "Password reset email is unavailable until an SMTP mail server is configured.",
    );
  }

  if (request.method === "GET" && pathname === "/api/health") {
    sendJson(response, 200, { ok: true });
    return;
  }

  sendJson(response, 404, { error: "API endpoint not found." });
}

async function serveStaticFile(request, response, pathname) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    sendJson(
      response,
      405,
      { error: "Method not allowed." },
      { Allow: "GET, HEAD" },
    );
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(response, 400, { error: "Invalid URL path." });
    return;
  }

  if (
    (decodedPath === "/" ||
      decodedPath === "/index.html" ||
      decodedPath === "/checkout.html" ||
      decodedPath === "/profile.html") &&
    !getSessionUser(request)
  ) {
    response.writeHead(302, {
      "Cache-Control": "no-store",
      Location: "/login.html",
    });
    response.end();
    return;
  }

  if (decodedPath === "/") decodedPath = "/index.html";
  const filePath = resolve(rootDirectory, `.${decodedPath}`);
  const relativePath = relative(rootDirectory, filePath);
  if (
    !relativePath ||
    relativePath.startsWith(`..${sep}`) ||
    relativePath === ".." ||
    !extname(filePath)
  ) {
    sendJson(response, 404, { error: "File not found." });
    return;
  }

  const contentType = mimeTypes.get(extname(filePath).toLowerCase());
  if (!contentType) {
    sendJson(response, 404, { error: "File not found." });
    return;
  }

  try {
    const fileInfo = await stat(filePath);
    if (!fileInfo.isFile()) {
      sendJson(response, 404, { error: "File not found." });
      return;
    }

    response.writeHead(200, {
      "Cache-Control": contentType.startsWith("text/")
        ? "no-cache"
        : "public, max-age=3600",
      "Content-Length": fileInfo.size,
      "Content-Type": contentType,
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }

    const stream = createReadStream(filePath);
    stream.on("error", () => response.destroy());
    stream.pipe(response);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") {
      sendJson(response, 404, { error: "File not found." });
      return;
    }
    throw error;
  }
}

const server = createServer(async (request, response) => {
  setSecurityHeaders(response);
  let pathname;
  try {
    pathname = new URL(
      request.url,
      `http://${request.headers.host || "localhost"}`,
    ).pathname;
    if (pathname.startsWith("/api/")) {
      await handleApiRequest(request, response, pathname);
      return;
    }
    await serveStaticFile(request, response, pathname);
  } catch (error) {
    if (response.headersSent) {
      response.destroy();
      return;
    }

    if (error instanceof HttpError) {
      sendJson(response, error.status, { error: error.message });
      return;
    }

    console.error("Request failed:", error);
    sendJson(response, 500, {
      error: "The server could not complete the request.",
    });
  }
});

server.on("close", () => database.close());
server.listen(port, host, () => {
  console.log(`Organacious Food server running at http://${host}:${port}`);
  console.log("Press Ctrl+C to stop the server.");
});
