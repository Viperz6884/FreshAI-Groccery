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
  el.className = `toast-item px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold ${styles}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.2s ease";
    setTimeout(() => el.remove(), 200);
  }, 2600);
}

let fbAuth = null;
try {
  const configRes = await fetch("/api/config");
  if (configRes.ok) {
    const { firebaseApiKey } = await configRes.json();
    const firebaseApp = initializeApp({
      apiKey: firebaseApiKey,
      authDomain: "ai-ecommarce.firebaseapp.com",
      projectId: "ai-ecommarce",
      storageBucket: "ai-ecommarce.firebasestorage.app",
      messagingSenderId: "547198931307",
      appId: "1:547198931307:web:bde69924c39c2e4e18fc2e",
    });
    fbAuth = getAuth(firebaseApp);
  }
} catch { }

let token = localStorage.getItem("token") || "";

// Interactive mini-reviews inside the hero frosted card
const HERO_REVIEWS = [
  { initials: "AS", author: "Ananya Sen, Kolkata", quote: "Top notch quality, highly recommended." },
  { initials: "RD", author: "Rohan Das, Howrah", quote: "Crisp produce delivered in under 30 mins!" },
  { initials: "PN", author: "Priya Nair, Salt Lake", quote: "The AI assistant makes grocery runs effortless." },
];
let heroReviewIndex = 0;

function cycleHeroReview(step) {
  heroReviewIndex = (heroReviewIndex + step + HERO_REVIEWS.length) % HERO_REVIEWS.length;
  const r = HERO_REVIEWS[heroReviewIndex];
  document.getElementById("hero-review-avatar").textContent = r.initials;
  document.getElementById("hero-review-author").textContent = r.author;
  document.getElementById("hero-review-quote").textContent = r.quote;
}

function handleHeroCta() {
  if (!token) {
    toggleSection("auth-modal");
  } else {
    showToast("You're signed in — 3 free deliveries unlocked!");
  }
}

function handleSearchJump() {
  const q = (document.getElementById("search-input")?.value || document.getElementById("search-input-mobile")?.value || "").trim();
  if (!q) return showToast("Type an item to search!", "info");
  showToast(`Searching for "${q}" — catalog section coming next!`, "info");
}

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
  document.getElementById("cart-total-pill").textContent = "₹0.00";
  document.getElementById("header-location-text").textContent = "How do you want your items?";
  document.getElementById("cart-items").innerHTML = `<p class="text-sm text-slate-500 py-6 text-center">Sign in to view your cart.</p>`;
  document.getElementById("cart-summary").innerHTML = "";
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
  if (!fbAuth) return setAuthStatus("Authentication service unavailable.", "error");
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
      setAuthStatus(`Account created! Click the link sent to ${email}, then press "I've Verified — Continue".`, "success");
      return;
    }
    const cred = await signInWithEmailAndPassword(fbAuth, email, password);
    await cred.user.reload();
    if (!cred.user.emailVerified) {
      document.getElementById("verify-actions").classList.remove("hidden");
      setAuthStatus("Email not verified yet. Check your inbox or resend.", "error");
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
    if (!user.emailVerified) return setAuthStatus("Still not verified. Check your email first.", "error");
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

async function addToCart(productId) {
  if (!token) return toggleSection("auth-modal");
  const res = await fetch("/api/cart/add", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ product_id: productId, quantity: 1 }),
  });
  if (!res.ok) return showToast("Could not add item.", "error");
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
  if (cartRes.status === 401) return setSignedOutUI();
  if (!cartRes.ok) return;

  const cart = await cartRes.json();
  const addresses = addrRes.ok ? await addrRes.json() : [];

  document.getElementById("cart-count").textContent = cart.items.reduce((s, i) => s + i.quantity, 0);
  document.getElementById("cart-total-pill").textContent = `₹${cart.total.toFixed(2)}`;

  document.getElementById("cart-items").innerHTML =
    cart.items
      .map(
        (i) => `
      <div class="flex items-center justify-between py-3 gap-3 text-xs">
        <div>
          <p class="font-bold text-slate-900">${escapeHtml(i.name)}</p>
          <p class="text-slate-500 mt-0.5">₹${i.price.toFixed(0)} × ${i.quantity} = <b class="text-forest">₹${i.line_total.toFixed(0)}</b></p>
        </div>
        <button class="px-2.5 py-1 rounded-full bg-rose-50 text-rose-600 font-bold hover:bg-rose-100" onclick="removeCartItem(${i.item_id})">Remove</button>
      </div>`
      )
      .join("") || `<p class="text-sm text-slate-500 py-8 text-center">Your basket is empty.</p>`;

  document.getElementById("cart-summary").innerHTML = `
    <div class="flex justify-between text-xs text-slate-600"><span>Subtotal</span><b class="text-slate-900">₹${cart.subtotal.toFixed(0)}</b></div>
    <div class="flex justify-between text-xs text-slate-600"><span>Delivery</span><b>${cart.delivery_fee === 0 ? "FREE" : "₹" + cart.delivery_fee.toFixed(0)}</b></div>
    <div class="flex justify-between pt-2 border-t border-emerald-200 text-base font-extrabold text-forest"><span>Total</span><span>₹${cart.total.toFixed(0)}</span></div>
  `;

  if (addresses.length > 0) {
    document.getElementById("header-location-text").textContent = `Deliver to ${addresses[0].label}, ${addresses[0].city}`;
  }
  document.getElementById("address-select").innerHTML =
    addresses.map((a) => `<option value="${a.id}">${escapeHtml(a.label)}: ${escapeHtml(a.street)}, ${escapeHtml(a.city)}</option>`).join("") ||
    `<option value="">No address saved yet</option>`;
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
  if (!res.ok) return showToast("Failed to save address.", "error");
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

async function sendChat() {
  const input = document.getElementById("chat-text");
  const msg = input.value.trim();
  if (!msg) return;
  if (!token) return toggleSection("auth-modal");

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
    const productCards = (data.products || [])
      .map(
        (p) => `
        <div class="chat-product">
          <div class="flex items-center gap-2">
            <img class="chat-product-img" src="${escapeHtml(p.image_url || "")}" alt="${escapeHtml(p.name)}" />
            <span><b>${escapeHtml(p.name)}</b><br>₹${p.price.toFixed(0)} • ★ ${p.rating}</span>
          </div>
          <button onclick="addToCart(${p.id})" class="px-2.5 py-1 rounded-full bg-forest text-white text-[11px] font-bold">+ Cart</button>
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

document.addEventListener("click", (event) => {
  const box = document.getElementById("chatbot-box");
  const ball = document.getElementById("chat-ball");
  if (!box || box.classList.contains("hidden")) return;
  if (box.contains(event.target) || ball.contains(event.target) || event.target.closest("[data-open-chat]")) return;
  closeChatbot();
});

window.cycleHeroReview = cycleHeroReview;
window.handleHeroCta = handleHeroCta;
window.handleSearchJump = handleSearchJump;
window.showToast = showToast;
window.toggleSection = toggleSection;
window.openCartDrawer = openCartDrawer;
window.closeCartDrawer = closeCartDrawer;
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
window.sendChat = sendChat;

if (fbAuth) {
  onAuthStateChanged(fbAuth, async (user) => {
    if (user && user.emailVerified) {
      try { await exchangeFirebaseSession(user); } catch { }
    }
  });
}

if (token) loadCart();
