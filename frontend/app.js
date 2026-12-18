import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  const styles =
    type === "error"
      ? "bg-rose-600 text-white"
      : type === "info"
        ? "bg-slate-900 text-white"
        : "bg-forest text-white";
  el.className = `toast-item px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 ${styles}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.2s ease";
    setTimeout(() => el.remove(), 200);
  }, 2600);
}

// Safely fetch public config so storefront still renders even if config endpoint fails
let fbAuth = null;
try {
  const configRes = await fetch("/api/config");
  if (configRes.ok) {
    const { firebaseApiKey } = await configRes.json();
    const firebaseConfig = {
      apiKey: firebaseApiKey,
      authDomain: "ai-ecommarce.firebaseapp.com",
      projectId: "ai-ecommarce",
      storageBucket: "ai-ecommarce.firebasestorage.app",
      messagingSenderId: "547198931307",
      appId: "1:547198931307:web:bde69924c39c2e4e18fc2e",
    };
    const firebaseApp = initializeApp(firebaseConfig);
    fbAuth = getAuth(firebaseApp);
  }
} catch {
  // Storefront still loads in read-only mode
}

let token = localStorage.getItem("token") || "";
let allProducts = [];
let activeCategory = "All";
let showAllCategories = false;
let showAllFeatured = false;
let testimonialPage = 0;

// Pastel Category Palette matching the reference layout (image bg + darker label strip)
const CATEGORY_META = [
  { name: "Vegetables", img: "/images/fruits_vegetables.png", bg: "#E7F9E8", bar: "#C8F1CC" },
  { name: "Pantry", img: "/images/pantry_staples.png", bg: "#FCE9EE", bar: "#F9D0DB" },
  { name: "Bakery", img: "/images/bakery.png", bg: "#FCEEE3", bar: "#F8DEC8" },
  { name: "Dairy", img: "/images/dairy_eggs.png", bg: "#E5F3FB", bar: "#C8E6F7" },
  { name: "Beverages", img: "/images/drinks.png", bg: "#ECEAFD", bar: "#D7D2FA" },
  { name: "Fruits", img: "/images/apples.svg", bg: "#FEF2E8", bar: "#FCE0C6" },
  { name: "Snacks", img: "/images/snacks.png", bg: "#E3F6F4", bar: "#C4ECE7" },
];

const TESTIMONIALS = [
  {
    name: "Ananya Sen",
    role: "Verified Shopper • Weekly Order",
    initials: "AS",
    text: "I've been ordering all my weekly groceries here and everything arrives super fresh. Using the AI assistant to find high-rated dairy under ₹500 saves me so much time.",
  },
  {
    name: "Rohan Das",
    role: "Verified Shopper • Express Delivery",
    initials: "RD",
    text: "Great experience from browsing to checkout. The sourdough bread and organic apples always look handpicked, and my last basket reached in 35 minutes.",
  },
  {
    name: "Priya Nair",
    role: "Verified Shopper • Repeat Customer",
    initials: "PN",
    text: "Clean layout, zero clutter, and accurate ratings. I just type what I'm cooking into freshAI and add all the matching pantry staples in one click.",
  },
  {
    name: "Sourav Roy",
    role: "Verified Shopper • Pantry Bundles",
    initials: "SR",
    text: "The quality of the basmati rice, wildflower honey, and olive oil is consistently top notch. Easily my go-to store for quick grocery top-ups.",
  },
];

function headers() {
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function setAuthStatus(message, type = "") {
  const el = document.getElementById("auth-status");
  if (!el) return;
  if (!message) {
    el.className = "auth-status hidden";
    el.textContent = "";
    return;
  }
  el.className = `auth-status ${type}`.trim();
  el.textContent = message;
}

function toggleSection(id) {
  document.getElementById(id)?.classList.toggle("hidden");
}

function openCartDrawer() {
  document.getElementById("cart-backdrop").classList.remove("hidden");
  document.getElementById("cart-drawer").classList.remove("hidden");
  if (token) loadCart();
}

function closeCartDrawer() {
  document.getElementById("cart-backdrop").classList.add("hidden");
  document.getElementById("cart-drawer").classList.add("hidden");
}

function scrollToSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

function getSearchQuery() {
  const desktop = (document.getElementById("search-input")?.value || "").trim();
  const mobile = (document.getElementById("search-input-mobile")?.value || "").trim();
  return (desktop || mobile).toLowerCase();
}

function renderCategories() {
  const list = showAllCategories ? CATEGORY_META : CATEGORY_META.slice(0, 5);
  const grid = document.getElementById("category-grid");
  grid.className = showAllCategories
    ? "grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3.5"
    : "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5";

  grid.innerHTML = list
    .map(
      (c) => `
      <button
        onclick="selectCategory('${c.name}')"
        class="rounded-xl overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-md ${activeCategory === c.name ? "ring-2 ring-forest ring-offset-2" : ""
        }"
        style="background:${c.bg}"
      >
        <div class="h-32 sm:h-36 flex items-center justify-center p-3">
          <img src="${c.img}" alt="${escapeHtml(c.name)}" class="max-h-24 sm:max-h-28 w-auto object-contain" />
        </div>
        <div class="py-2 text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-900" style="background:${c.bar}">
          ${escapeHtml(c.name)}
        </div>
      </button>`
    )
    .join("");

  const btn = document.getElementById("categories-toggle-btn");
  if (btn) btn.textContent = showAllCategories ? "Show Less" : "View All";
}

function toggleAllCategories() {
  showAllCategories = !showAllCategories;
  renderCategories();
}

function productCardHtml(p) {
  return `
    <article class="product-card bg-white rounded-xl border border-slate-100 p-3 flex flex-col justify-between">
      <div>
        <div class="h-36 flex items-center justify-center bg-white rounded-lg p-2 mb-2">
          <img
            src="${escapeHtml(p.image_url || "")}"
            alt="${escapeHtml(p.name)}"
            class="max-h-28 w-auto object-contain"
          />
        </div>

        <!-- Price Left + Lime Circular + Button Right (Matches Reference) -->
        <div class="flex items-center justify-between gap-2 mt-1">
          <span class="text-[17px] font-extrabold text-forest leading-none">₹${p.price.toFixed(0)}</span>
          <button
            onclick="addToCart(${p.id}, this)"
            aria-label="Add ${escapeHtml(p.name)} to cart"
            class="w-7 h-7 rounded-full bg-lime-brand hover:bg-forest text-forest-dark hover:text-white font-black text-base flex items-center justify-center transition shrink-0 shadow-sm"
          >+</button>
        </div>

        <h3 class="text-[13px] font-bold text-slate-900 mt-1.5 leading-snug line-clamp-2">${escapeHtml(p.name)}</h3>
        <p class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(p.unit)}</p>
      </div>

      <div class="flex items-center justify-between mt-3 pt-2 border-t border-slate-50 text-[11px]">
        <span class="flex items-center gap-1 font-bold text-slate-700">
          <span class="text-amber-400">★</span>
          <span>${Number(p.rating).toFixed(1)}</span>
        </span>
        <span class="text-slate-400 font-medium">${escapeHtml(p.stock > 0 ? `${p.stock} left` : "Out of stock")}</span>
      </div>
    </article>`;
}

function renderFeatured() {
  const query = getSearchQuery();
  const sort = document.getElementById("sort-select")?.value || "default";

  let filtered = allProducts.filter((p) => {
    const matchCat = activeCategory === "All" || p.category.toLowerCase() === activeCategory.toLowerCase();
    const matchQuery =
      !query ||
      p.name.toLowerCase().includes(query) ||
      p.category.toLowerCase().includes(query);
    return matchCat && matchQuery;
  });

  if (sort === "rating") filtered.sort((a, b) => b.rating - a.rating);
  if (sort === "price-asc") filtered.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") filtered.sort((a, b) => b.price - a.price);

  const visible = showAllFeatured || query || activeCategory !== "All" ? filtered : filtered.slice(0, 10);

  const subtitle = document.getElementById("featured-subtitle");
  if (activeCategory !== "All") {
    subtitle.innerHTML = `Showing ${filtered.length} items in <b>${escapeHtml(activeCategory)}</b> • <button onclick="selectCategory('All')" class="text-forest underline font-semibold">Reset</button>`;
  } else if (query) {
    subtitle.textContent = `Showing ${filtered.length} results for "${query}"`;
  } else {
    subtitle.textContent = `Showing ${visible.length} of ${allProducts.length} fresh groceries`;
  }

  const toggleBtn = document.getElementById("featured-toggle-btn");
  if (toggleBtn) {
    toggleBtn.textContent = showAllFeatured ? "Show Less" : `View All (${allProducts.length})`;
  }

  document.getElementById("product-grid").innerHTML =
    visible.map(productCardHtml).join("") ||
    `<p class="col-span-full text-center text-sm text-slate-500 py-10">No groceries match your filter. Try clearing the search or category.</p>`;
}

function renderTopPicks() {
  const top = [...allProducts].sort((a, b) => b.rating - a.rating).slice(0, 10);
  document.getElementById("top-picks-grid").innerHTML = top.map(productCardHtml).join("");
}

function selectCategory(cat) {
  activeCategory = activeCategory === cat && cat !== "All" ? "All" : cat;
  renderCategories();
  renderFeatured();
  scrollToSection("featured");
}

function toggleShowAllFeatured() {
  showAllFeatured = !showAllFeatured;
  renderFeatured();
}

function viewTopRated() {
  activeCategory = "All";
  showAllFeatured = true;
  const sortEl = document.getElementById("sort-select");
  if (sortEl) sortEl.value = "rating";
  renderCategories();
  renderFeatured();
  scrollToSection("featured");
}

function renderTestimonials() {
  const perPage = 2;
  const totalPages = Math.ceil(TESTIMONIALS.length / perPage);
  const start = testimonialPage * perPage;
  const slice = TESTIMONIALS.slice(start, start + perPage);

  document.getElementById("testimonials-grid").innerHTML = slice
    .map(
      (t) => `
      <div class="rounded-2xl bg-quote-bg p-6 sm:p-7 flex flex-col justify-between shadow-sm">
        <div>
          <div class="flex items-center justify-between gap-2 mb-4">
            <div class="w-10 h-10 rounded-lg bg-forest text-lime-brand font-extrabold text-xs flex items-center justify-center">
              ${escapeHtml(t.initials)}
            </div>
            <div class="text-amber-500 text-sm tracking-wide">★★★★★</div>
          </div>
          <div class="text-3xl leading-none font-black text-forest/30 mb-2">“</div>
          <p class="text-[13px] text-stone-800 leading-relaxed font-medium">${escapeHtml(t.text)}</p>
        </div>
        <div class="mt-5 pt-3 border-t border-amber-200/70">
          <p class="text-xs font-extrabold text-stone-900">${escapeHtml(t.name)}</p>
          <p class="text-[11px] text-stone-600">${escapeHtml(t.role)}</p>
        </div>
      </div>`
    )
    .join("");

  document.getElementById("testimonials-dots").innerHTML = Array.from({ length: totalPages })
    .map(
      (_, i) => `
      <button
        onclick="goToTestimonial(${i})"
        aria-label="Reviews page ${i + 1}"
        class="h-1.5 rounded-full transition ${i === testimonialPage ? "w-6 bg-stone-800" : "w-1.5 bg-stone-800/30"}"
      ></button>`
    )
    .join("");
}

function prevTestimonial() {
  const totalPages = Math.ceil(TESTIMONIALS.length / 2);
  testimonialPage = (testimonialPage - 1 + totalPages) % totalPages;
  renderTestimonials();
}

function nextTestimonial() {
  const totalPages = Math.ceil(TESTIMONIALS.length / 2);
  testimonialPage = (testimonialPage + 1) % totalPages;
  renderTestimonials();
}

function goToTestimonial(i) {
  testimonialPage = i;
  renderTestimonials();
}

function handleNewsletter(event) {
  event.preventDefault();
  const input = document.getElementById("newsletter-email");
  if (!input.value.trim()) return;
  showToast("Subscribed to weekly freshAI offers!");
  input.value = "";
}

async function loadProducts() {
  try {
    const res = await fetch("/api/products");
    if (!res.ok) throw new Error("Failed to fetch products");
    allProducts = await res.json();
    renderCategories();
    renderFeatured();
    renderTopPicks();
  } catch {
    document.getElementById("product-grid").innerHTML =
      `<p class="col-span-full text-center text-sm text-rose-600 py-8">Could not load groceries right now. Please refresh.</p>`;
  }
}

function setSignedInUI(userName) {
  document.getElementById("user-label").textContent = userName || "Shopper";
  document.getElementById("auth-nav-btn").classList.add("hidden");
  document.getElementById("user-pill").classList.remove("hidden");
  document.getElementById("verify-actions").classList.add("hidden");
}

function setSignedOutUI() {
  token = "";
  localStorage.removeItem("token");
  document.getElementById("auth-nav-btn").classList.remove("hidden");
  document.getElementById("user-pill").classList.add("hidden");
  document.getElementById("cart-count").textContent = "0";
  document.getElementById("cart-total-pill").textContent = "₹0";
  document.getElementById("header-location-text").textContent = "Delivery: 30–45 mins";
  document.getElementById("cart-items").innerHTML = `<p class="text-sm text-slate-500 py-6 text-center">Sign in to view your cart.</p>`;
  document.getElementById("cart-summary").innerHTML = "";
  document.getElementById("delivery-progress-wrap").innerHTML = "";
}

async function exchangeFirebaseSession(fbUser) {
  const idToken = await fbUser.getIdToken(true);
  const res = await fetch("/api/auth/firebase", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token: idToken }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Backend authentication failed.");

  token = data.token;
  localStorage.setItem("token", token);
  setSignedInUI(data.user.name);
  setAuthStatus("");
  loadCart();
}

async function auth(mode) {
  if (!fbAuth) return setAuthStatus("Authentication service is unavailable right now.", "error");

  const name = document.getElementById("auth-name").value.trim();
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-pass").value;

  if (!email || !password) return setAuthStatus("Please enter both email and password.", "error");

  try {
    if (mode === "signup") {
      const cred = await createUserWithEmailAndPassword(fbAuth, email, password);
      if (name) await updateProfile(cred.user, { displayName: name });
      await sendEmailVerification(cred.user);
      document.getElementById("verify-actions").classList.remove("hidden");
      setAuthStatus(`Account created! Please click the verification link sent to ${email}, then click "I've Verified — Continue".`, "success");
      return;
    }

    const cred = await signInWithEmailAndPassword(fbAuth, email, password);
    await cred.user.reload();
    if (!cred.user.emailVerified) {
      document.getElementById("verify-actions").classList.remove("hidden");
      setAuthStatus("Email not verified yet. Check your inbox or resend verification.", "error");
      return;
    }

    await exchangeFirebaseSession(cred.user);
    toggleSection("auth-modal");
    showToast("Signed in successfully!");
  } catch (err) {
    setAuthStatus(err.message || "Authentication failed.", "error");
  }
}

async function resendVerification() {
  const user = fbAuth?.currentUser;
  if (!user) return setAuthStatus("Please sign in first.", "error");
  try {
    await sendEmailVerification(user);
    setAuthStatus(`Verification email resent to ${user.email}.`, "success");
  } catch (err) {
    setAuthStatus(err.message, "error");
  }
}

async function refreshVerification() {
  const user = fbAuth?.currentUser;
  if (!user) return setAuthStatus("Please sign in first.", "error");
  try {
    await user.reload();
    if (!user.emailVerified) return setAuthStatus("Still not verified. Click the link in your email first.", "error");
    await exchangeFirebaseSession(user);
    toggleSection("auth-modal");
    showToast("Email verified — welcome!");
  } catch (err) {
    setAuthStatus(err.message, "error");
  }
}

async function signOutUser() {
  if (fbAuth) await signOut(fbAuth);
  setSignedOutUI();
  showToast("Signed out.", "info");
}

async function addToCart(productId, btnEl) {
  if (!token) {
    toggleSection("auth-modal");
    showToast("Please sign in to add items to your basket.", "info");
    return;
  }

  const res = await fetch("/api/cart/add", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ product_id: productId, quantity: 1 }),
  });

  if (res.status === 401) {
    setSignedOutUI();
    toggleSection("auth-modal");
    return;
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    showToast(data.detail || "Could not add item.", "error");
    return;
  }

  if (btnEl) {
    const prev = btnEl.textContent;
    btnEl.textContent = "✓";
    btnEl.classList.add("bg-forest", "text-white");
    setTimeout(() => {
      btnEl.textContent = prev;
      btnEl.classList.remove("bg-forest", "text-white");
    }, 650);
  }
  showToast("Added to your basket!");
  loadCart();
}

async function removeCartItem(itemId) {
  await fetch(`/api/cart/${itemId}`, { method: "DELETE", headers: headers() });
  loadCart();
}

async function loadCart() {
  if (!token) return;
  const [cartRes, addrRes] = await Promise.all([
    fetch("/api/cart", { headers: headers() }),
    fetch("/api/addresses", { headers: headers() }),
  ]);
  if (cartRes.status === 401) {
    setSignedOutUI();
    return;
  }
  if (!cartRes.ok) return;

  const cart = await cartRes.json();
  const addresses = addrRes.ok ? await addrRes.json() : [];

  const totalCount = cart.items.reduce((s, i) => s + i.quantity, 0);
  document.getElementById("cart-count").textContent = totalCount;
  document.getElementById("cart-total-pill").textContent = `₹${cart.total.toFixed(0)}`;

  // Free delivery progress bar
  const threshold = cart.free_delivery_threshold || 4616;
  const remaining = Math.max(0, threshold - cart.subtotal);
  const pct = Math.min(100, Math.round((cart.subtotal / threshold) * 100));
  document.getElementById("delivery-progress-wrap").innerHTML = `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-100 text-[11px] font-medium text-slate-700">
      ${cart.subtotal === 0
      ? `Add items worth <b>₹${threshold.toFixed(0)}</b> for FREE delivery`
      : remaining === 0
        ? `<span class="text-forest font-bold">🎉 You unlocked FREE delivery!</span>`
        : `Add <b>₹${remaining.toFixed(0)}</b> more for <b>FREE delivery</b>`
    }
      <div class="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mt-2">
        <div class="h-full bg-forest transition-all duration-300" style="width:${pct}%"></div>
      </div>
    </div>`;

  document.getElementById("cart-items").innerHTML =
    cart.items
      .map(
        (i) => `
      <div class="flex items-center justify-between py-3 gap-3 text-xs">
        <div>
          <p class="font-bold text-slate-900">${escapeHtml(i.name)}</p>
          <p class="text-slate-500 mt-0.5">₹${i.price.toFixed(0)} × ${i.quantity} = <b class="text-forest">₹${i.line_total.toFixed(0)}</b></p>
        </div>
        <button class="px-2.5 py-1 rounded-full bg-rose-50 text-rose-600 font-bold hover:bg-rose-100 transition" onclick="removeCartItem(${i.item_id})">Remove</button>
      </div>`
      )
      .join("") || `<p class="text-sm text-slate-500 py-8 text-center">Your basket is empty.</p>`;

  document.getElementById("cart-summary").innerHTML = `
    <div class="flex justify-between text-xs text-slate-600"><span>Subtotal</span><b class="text-slate-900">₹${cart.subtotal.toFixed(0)}</b></div>
    <div class="flex justify-between text-xs text-slate-600"><span>Delivery Fee</span><b class="${cart.delivery_fee === 0 ? "text-forest" : "text-slate-900"}">${cart.delivery_fee === 0 ? "FREE" : "₹" + cart.delivery_fee.toFixed(0)}</b></div>
    <div class="flex justify-between text-[11px] text-slate-500"><span>Estimated Delivery</span><span>${escapeHtml(cart.estimated_delivery)}</span></div>
    <div class="flex justify-between pt-2 border-t border-emerald-200 text-base font-extrabold text-forest"><span>Total</span><span>₹${cart.total.toFixed(0)}</span></div>
  `;

  if (addresses.length > 0) {
    document.getElementById("header-location-text").textContent = `${addresses[0].label}: ${addresses[0].city}`;
  }

  document.getElementById("address-select").innerHTML =
    addresses
      .map(
        (a) =>
          `<option value="${a.id}">${escapeHtml(a.label)}: ${escapeHtml(a.street)}, ${escapeHtml(a.city)} (${escapeHtml(a.postal_code)})</option>`
      )
      .join("") || `<option value="">No address saved yet</option>`;
}

async function saveAddress() {
  const label = document.getElementById("addr-label").value.trim() || "Home";
  const street = document.getElementById("addr-street").value.trim();
  const city = document.getElementById("addr-city").value.trim();
  const postal_code = document.getElementById("addr-zip").value.trim();
  if (!street || !city || !postal_code) return showToast("Fill in street, city, and postal code.", "error");

  const res = await fetch("/api/addresses", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ label, street, city, postal_code }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return showToast(data.detail || "Failed to save address.", "error");
  }
  document.getElementById("addr-label").value = "";
  document.getElementById("addr-street").value = "";
  document.getElementById("addr-city").value = "";
  document.getElementById("addr-zip").value = "";
  showToast("Address saved!");
  loadCart();
}

async function placeOrder() {
  const addressId = Number(document.getElementById("address-select").value);
  if (!addressId) return showToast("Add and select a delivery address first.", "error");

  const res = await fetch("/api/orders", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ address_id: addressId }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.detail || "Could not place order.", "error");
  showToast(`Order #${data.order_id} placed! ETA: ${data.eta}`);
  loadCart();
}

function openChatbot(event) {
  if (event) event.stopPropagation();
  document.getElementById("chat-ball").classList.add("hidden");
  document.getElementById("chatbot-box").classList.remove("hidden");
  document.getElementById("chat-text").focus();
}

function closeChatbot() {
  document.getElementById("chatbot-box").classList.add("hidden");
  document.getElementById("chat-ball").classList.remove("hidden");
}

function askPreset(prompt) {
  openChatbot();
  const input = document.getElementById("chat-text");
  input.value = prompt;
  if (token) sendChat();
}

async function sendChat() {
  const input = document.getElementById("chat-text");
  const msg = input.value.trim();
  if (!msg) return;
  if (!token) {
    toggleSection("auth-modal");
    showToast("Sign in to chat with freshAI.", "info");
    return;
  }

  input.value = "";
  const box = document.getElementById("chat-messages");
  box.innerHTML += `<div class="user-msg">${escapeHtml(msg)}</div>`;

  const loadingEl = document.createElement("div");
  loadingEl.className = "bot-msg";
  loadingEl.textContent = "Thinking...";
  box.appendChild(loadingEl);
  box.scrollTop = box.scrollHeight;

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ message: msg }),
    });
    const data = await res.json();
    loadingEl.remove();

    if (res.status === 401) {
      setSignedOutUI();
      box.innerHTML += `<div class="bot-msg">Please sign in to use the AI assistant.</div>`;
      return;
    }

    if (!res.ok) {
      box.innerHTML += `<div class="bot-msg">${escapeHtml(data.detail || "Something went wrong.")}</div>`;
      return;
    }

    const productCards = (data.products || [])
      .map(
        (p) => `
        <div class="chat-product">
          <div class="flex items-center gap-2">
            <img class="chat-product-img" src="${escapeHtml(p.image_url || "")}" alt="${escapeHtml(p.name)}" />
            <span><b>${escapeHtml(p.name)}</b><br>₹${p.price.toFixed(0)} • ★ ${p.rating}</span>
          </div>
          <button onclick="addToCart(${p.id}, this)" class="px-2.5 py-1 rounded-full bg-forest text-white text-[11px] font-bold hover:bg-forest-dark shrink-0">+ Cart</button>
        </div>`
      )
      .join("");

    box.innerHTML += `<div class="bot-msg">${escapeHtml(data.reply || "No response.")}${productCards}</div>`;
  } catch {
    loadingEl.remove();
    box.innerHTML += `<div class="bot-msg">Network error. Please try again.</div>`;
  }
  box.scrollTop = box.scrollHeight;
}

// Keep search inputs synced
document.getElementById("search-input")?.addEventListener("input", (e) => {
  const m = document.getElementById("search-input-mobile");
  if (m) m.value = e.target.value;
  renderFeatured();
});
document.getElementById("search-input-mobile")?.addEventListener("input", (e) => {
  const d = document.getElementById("search-input");
  if (d) d.value = e.target.value;
  renderFeatured();
});
document.getElementById("sort-select")?.addEventListener("change", renderFeatured);

// Close chatbot when clicking outside (ignore explicit open buttons)
document.addEventListener("click", (event) => {
  const box = document.getElementById("chatbot-box");
  const ball = document.getElementById("chat-ball");
  if (!box || box.classList.contains("hidden")) return;
  if (box.contains(event.target) || ball.contains(event.target) || event.target.closest("[data-open-chat]")) return;
  closeChatbot();
});

// Expose inline handlers
window.toggleSection = toggleSection;
window.openCartDrawer = openCartDrawer;
window.closeCartDrawer = closeCartDrawer;
window.scrollToSection = scrollToSection;
window.selectCategory = selectCategory;
window.toggleAllCategories = toggleAllCategories;
window.toggleShowAllFeatured = toggleShowAllFeatured;
window.viewTopRated = viewTopRated;
window.prevTestimonial = prevTestimonial;
window.nextTestimonial = nextTestimonial;
window.goToTestimonial = goToTestimonial;
window.handleNewsletter = handleNewsletter;
window.auth = auth;
window.resendVerification = resendVerification;
window.refreshVerification = refreshVerification;
window.signOutUser = signOutUser;
window.addToCart = addToCart;
window.removeCartItem = removeCartItem;
window.loadCart = loadCart;
window.saveAddress = saveAddress;
window.placeOrder = placeOrder;
window.openChatbot = openChatbot;
window.closeChatbot = closeChatbot;
window.askPreset = askPreset;
window.sendChat = sendChat;

if (fbAuth) {
  onAuthStateChanged(fbAuth, async (user) => {
    if (user && user.emailVerified) {
      try {
        await exchangeFirebaseSession(user);
      } catch { }
    }
  });
}

renderTestimonials();
loadProducts();
if (token) loadCart();
