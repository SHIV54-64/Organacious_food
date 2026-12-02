# Organacious Food

Organacious Food is a static HTML, CSS, and JavaScript storefront served by a
small self-hosted Node.js server. The server provides email/password signup,
login, persistent sessions, logout, and server-side protection for the
homepage. It does not use Firebase or require a third-party API key.

## Project structure

```text
Organasious_food/
├── index.html                 # Storefront (requires a signed-in account)
├── checkout.html              # Protected cart review and order placement
├── profile.html               # Protected account and delivery details
├── login.html                 # Public login page
├── signup.html                # Public account creation page
├── assets/
│   ├── css/
│   │   ├── style.css          # Shared storefront, checkout, and profile styles
│   │   ├── checkout.css       # Checkout-specific styles
│   │   ├── profile.css        # Profile-specific styles
│   │   └── auth.css           # Login and signup styles
│   ├── js/
│   │   ├── Hello.js           # Storefront interactions and cart
│   │   ├── checkout.js        # Checkout, validation, and order submission
│   │   ├── profile.js         # Load and update the signed-in profile
│   │   ├── auth-page.js       # Login, signup, and password-reset UI
│   │   └── site-auth.js       # Homepage session check and logout
│   └── images/
│       ├── organacious-mark.svg # Brand mark and favicon
│       ├── apple.jpeg
│       ├── carrot.jpeg
│       ├── earphone.jpeg
│       └── headphone.jpeg
├── data/                      # Local runtime data; ignored by Git
│   ├── organacious.sqlite     # Accounts, sessions, and orders
│   ├── organacious.sqlite-shm # SQLite temporary file (when present)
│   └── organacious.sqlite-wal # SQLite write-ahead log (when present)
├── server.mjs                 # HTTP server, API, and SQLite persistence
├── package.json               # Node engine requirement and start command
├── package-lock.json          # npm lockfile
└── .gitignore                 # Excludes local database and node_modules
```

The `assets/` folders contain browser files grouped by type. The HTML pages
remain in the project root intentionally: the server and page links use stable
root URLs such as `/login.html` and `/checkout.html`. The `data/` directory and
SQLite database are created automatically when the server starts if they do
not already exist. SQLite may also create the `-shm` and `-wal` files while
the database is open.

## Website overview

The site is an organic-food storefront with a local account, profile, cart, and
order flow:

- **Storefront (`/` or `/index.html`)**: landing page with navigation, brand
  information, categories, product cards, recipes, testimonials, gallery,
  blog, newsletter/contact forms, and shopping controls.
- **Login (`/login.html`) and signup (`/signup.html`)**: account access with
  client-side form feedback and server-validated credentials.
- **Profile (`/profile.html`)**: signed-in users can edit their name, email,
  Indian mobile number, and optional default delivery address.
- **Checkout (`/checkout.html`)**: signed-in users review their cart, provide
  delivery details, select cash on delivery or UPI to the delivery partner,
  and submit an order.

### Storefront features

The storefront JavaScript provides responsive navigation, dark mode, product
search, wishlist controls, cart quantity controls, a cart sidebar, recipe and
FAQ interactions, a gallery lightbox, scroll effects, and toast messages.
The cart is stored in the browser's `sessionStorage`, so it is available while
moving between storefront and checkout in the same tab; it is not a permanent
server-side cart. Wishlist and other interactive UI state is not saved to the
account.

The newsletter and contact forms currently validate input and show an on-page
confirmation only. They are not connected to an email service or database.
Likewise, no online payment provider is integrated: orders stay pending and
unpaid until handled outside this website. The site uses remote Google Fonts,
Unsplash images, and a map embed in addition to the local images; those
external resources require an internet connection.

## Requirements

- Node.js **22.5.0 or later** (`node:sqlite` is built into Node)
- No `npm install` or external authentication service is required

Check your Node version:

```powershell
node --version
```

## Start the website

Open a terminal in this project folder and run:

```powershell
npm.cmd start
```

In Command Prompt or a Unix-like terminal, use `npm start` instead. You can
also run the server directly:

```powershell
node server.mjs
```

Open **http://127.0.0.1:3000**. Do not open the HTML files with `file://` or
use a static-only server: the forms and protected homepage need the Node API.
The first visitor can create an account from the signup page; there is no
pre-created account.

## Authentication behavior

1. A visitor opening `/` or `/index.html` without a valid session is redirected
   by the server to `/login.html`. The profile and checkout pages are also
   protected server-side.
2. The login and signup forms send same-origin JSON requests to the Node API.
3. On successful signup or login, the server creates a session and redirects
   the browser to the homepage.
4. The homepage checks the session and displays the account name in the
   navigation bar.
5. Selecting the account name/avatar opens the profile page, where the user
   can update their name, email, phone number, and optional default delivery
   address. Email changes apply to future logins immediately.
6. Logging out revokes the session and returns the visitor to the login page.
7. Checkout is available to signed-in users. The cart is kept in the current
   browser tab while moving between the storefront and checkout.
8. Placing an order stores its delivery details, product snapshot, and pending
   payment status in SQLite. The server verifies product prices before saving.

Checkout supports cash on delivery and UPI to the delivery partner. There is no
online payment gateway configured, so the website does not collect card details
or process online transactions. Orders are recorded as pending and unpaid.

The UI validates required fields, email format, password length, and matching
signup passwords. The server repeats validation and does not trust browser
checks.

Product names, displayed prices, and cart behavior are part of the storefront.
The server has its own trusted product-price catalog used when creating orders.
If you change a product name or price, update both the storefront catalog in
`index.html` and `orderProductPrices` in `server.mjs`; the server rejects
unknown products or quantities and calculates the order total itself.

## API routes

All API responses are JSON. Signup, login, logout, and password reset requests
must use `Content-Type: application/json`.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Check that the server is running |
| `GET` | `/api/session` | Get the current user, or `null` |
| `GET` | `/api/profile` | Get the signed-in user's editable profile |
| `PUT` | `/api/profile` | Update profile, phone, and default delivery address |
| `GET` | `/api/order-catalog` | Get current product prices for signed-in checkout |
| `POST` | `/api/orders` | Validate and record a pending delivery order |
| `POST` | `/api/signup` | Create an account and sign in |
| `POST` | `/api/login` | Verify credentials and sign in |
| `POST` | `/api/logout` | Revoke the current session |
| `POST` | `/api/password-reset` | Password reset endpoint; see limitation below |

Signup request:

```json
{
  "fullName": "Avery Green",
  "email": "avery@example.com",
  "password": "a-long-password",
  "confirmPassword": "a-long-password"
}
```

Login request:

```json
{
  "email": "avery@example.com",
  "password": "a-long-password"
}
```

Orders are linked to the signed-in account. The server calculates totals from
its product price list; clients submit product names and quantities, not
authoritative prices. Mobile numbers must be valid Indian numbers and delivery
PIN codes must contain six digits.
When changing product names or prices, keep the `orderProductPrices` list in
`server.mjs` synchronized with the storefront catalog.

Passwords must be 8–128 characters; names must be 1–80 characters. Emails are
trimmed and normalized to lowercase. Repeated signup attempts for an existing
email return an error; invalid login responses do not disclose whether an
email is registered.

## Storage and session security

- Accounts, sessions, and order delivery details are stored in
  `data/organacious.sqlite`.
- Profile phone and default delivery-address fields are stored with the
  account. On startup, the server adds any missing profile columns to existing
  user tables without deleting account data.
- Passwords are hashed with Node's `scrypt` using a random per-user salt; plain
  text passwords are not stored.
- The browser receives a random session token in an `HttpOnly`, `SameSite=Lax`
  cookie. Only a hash of the token is stored in SQLite.
- Sessions last seven days and remain available across server restarts, as long
  as the database file is preserved.
- Signup and login requests have per-IP rate limits, and the server checks
  same-origin requests.
- The static file handler does not expose the database, package manifest, or
  server source.
- The checkout page is protected by the same server-side session check as the
  storefront. Order records remain pending; no payment is captured online.

The `.gitignore` excludes `data/`. Keep backups of this directory in a secure
location, and do not upload it to a public static-file host.

## Server configuration

All settings are optional:

| Environment variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` | Network interface to bind |
| `AUTH_DB_PATH` | `data/organacious.sqlite` | SQLite database location |
| `NODE_ENV` | unset | Set to `production` to mark session cookies `Secure` |

For example, in PowerShell:

```powershell
$env:PORT = "3001"
npm.cmd start
```

For a public deployment, terminate HTTPS at your hosting platform or reverse
proxy, set `NODE_ENV=production`, and configure the host/port values required
by that platform. The default binding is local-only. If deploying multiple
server instances, use a shared database designed for that deployment instead
of a local SQLite file.

## Password reset limitation

The login page includes a **Forgot password?** action, but the server currently
returns an explicit configuration error for `/api/password-reset`. Sending a
reset link requires an SMTP email account/provider and reset-token handling;
neither is configured in this project. The page will not pretend that an email
was sent.

## Editing the project

- Put page styles in `assets/css/` and browser scripts in `assets/js/`.
- Put local images and icons in `assets/images/`, then reference them from
  root-level HTML with paths such as `assets/images/organacious-mark.svg`.
- Keep page files at the root unless the server's route protection, static
  paths, and all page links are updated together.
- The main storefront is `index.html`, styled by `assets/css/style.css` and
  powered by `assets/js/Hello.js` plus the session integration in
  `assets/js/site-auth.js`.
- The shared stylesheet `assets/css/style.css` is also used by checkout and
  profile pages; their additional styles live in their own CSS files.

To confirm the server is responding during local development, visit
**http://127.0.0.1:3000/api/health**. A healthy server returns JSON similar to
`{"ok":true}`.
