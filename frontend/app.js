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


const configRes = await fetch("/api/config");
if (!configRes.ok) {
  throw new Error("Failed to load public app configuration.");
}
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
const fbAuth = getAuth(firebaseApp);

let token = localStorage.getItem("token") || "";

function headers() {
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function setAuthStatus(message, type = "") {
  const el = document.getElementById("auth-status");
  if (!message) {
    el.className = "auth-status hidden";
    el.textContent = "";
    return;
  }
  el.className = `auth-status ${type}`.trim();
  el.textContent = message;
}

function toggleSection(id) {
  document.getElementById(id).classList.toggle("hidden");
}

async function exchangeFirebaseSession(fbUser) {
  const idToken = await fbUser.getIdToken(true);
  const res = await fetch("/api/auth/firebase", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token: idToken }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || "Backend authentication failed.");
  }
  token = data.token;
  localStorage.setItem("token", token);
  document.getElementById("user-label").textContent = data.user.name;
  document.getElementById("auth-nav-btn").classList.add("hidden");
  document.getElementById("signout-btn").classList.remove("hidden");
  document.getElementById("verify-actions").classList.add("hidden");
  setAuthStatus("");
  loadCart();
}

async function loadProducts() {
  const res = await fetch("/api/products");
  const products = await res.json();
  document.getElementById("product-grid").innerHTML = products
    .map(
      (p) => `
      <div class="product-card">
        <img class="product-img" src="${p.image_url || ""}" alt="${p.name}" />
        <small>${p.category}</small>
        <h4>${p.name}</h4>
        <p>₹${p.price.toFixed(0)} / ${p.unit} • ★ ${p.rating}</p>
        <button onclick="addToCart(${p.id})">Add to Cart</button>
      </div>`
    )
    .join("");
}

async function auth(mode) {
  const name = document.getElementById("auth-name").value.trim();
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-pass").value;

  if (!email || !password) {
    return setAuthStatus("Please enter both email and password.", "error");
  }

  try {
    if (mode === "signup") {
      const cred = await createUserWithEmailAndPassword(fbAuth, email, password);
      if (name) {
        await updateProfile(cred.user, { displayName: name });
      }
      await sendEmailVerification(cred.user);
      document.getElementById("verify-actions").classList.remove("hidden");
      setAuthStatus(
        `Account created! A verification email was sent to ${email}. Please verify your email, then click "I've Verified — Continue".`,
        "success"
      );
      return;
    }

    const cred = await signInWithEmailAndPassword(fbAuth, email, password);
    await cred.user.reload();
    if (!cred.user.emailVerified) {
      document.getElementById("verify-actions").classList.remove("hidden");
      setAuthStatus(
        "Your email is not verified yet. Please check your inbox or resend the verification email.",
        "error"
      );
      return;
    }

    await exchangeFirebaseSession(cred.user);
    toggleSection("auth-modal");
  } catch (err) {
    setAuthStatus(err.message || "Authentication failed.", "error");
  }
}

async function resendVerification() {
  const user = fbAuth.currentUser;
  if (!user) return setAuthStatus("Please sign in first.", "error");
  try {
    await sendEmailVerification(user);
    setAuthStatus(`Verification email resent to ${user.email}.`, "success");
  } catch (err) {
    setAuthStatus(err.message, "error");
  }
}

async function refreshVerification() {
  const user = fbAuth.currentUser;
  if (!user) return setAuthStatus("Please sign in first.", "error");
  try {
    await user.reload();
    if (!user.emailVerified) {
      return setAuthStatus("Still not verified. Please click the link in your email first.", "error");
    }
    await exchangeFirebaseSession(user);
    toggleSection("auth-modal");
  } catch (err) {
    setAuthStatus(err.message, "error");
  }
}

async function signOutUser() {
  await signOut(fbAuth);
  token = "";
  localStorage.removeItem("token");
  document.getElementById("user-label").textContent = "Guest";
  document.getElementById("auth-nav-btn").classList.remove("hidden");
  document.getElementById("signout-btn").classList.add("hidden");
  document.getElementById("cart-count").textContent = "0";
  document.getElementById("cart-items").innerHTML = "";
  document.getElementById("cart-summary").innerHTML = "";
}

async function addToCart(productId) {
  if (!token) return toggleSection("auth-modal");
  const res = await fetch("/api/cart/add", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ product_id: productId, quantity: 1 }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return alert(data.detail || "Could not add item to cart.");
  }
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
    token = "";
    localStorage.removeItem("token");
    return;
  }


  const cart = await cartRes.json();
  const addresses = await addrRes.json();

  document.getElementById("cart-count").textContent = cart.items.reduce((s, i) => s + i.quantity, 0);
  document.getElementById("cart-items").innerHTML =
    cart.items
      .map(
        (i) => `
      <div class="row space-between" style="margin:8px 0">
        <span>${i.name} (x${i.quantity}) — ₹${i.line_total.toFixed(0)}</span>
        <button class="secondary" onclick="removeCartItem(${i.item_id})">Remove</button>
      </div>`
      )
      .join("") || "<p>Your cart is empty.</p>";

  document.getElementById("cart-summary").innerHTML = `
    <div>Subtotal: <b>₹${cart.subtotal.toFixed(0)}</b></div>
    <div>Delivery Fee: <b>${cart.delivery_fee === 0 ? "FREE" : "₹" + cart.delivery_fee.toFixed(0)}</b> (Free over ₹${cart.free_delivery_threshold.toFixed(0)})</div>
    <div>Estimated Delivery: <b>${cart.estimated_delivery}</b></div>
    <div>Total: <b>₹${cart.total.toFixed(0)}</b></div>
  `;

  document.getElementById("address-select").innerHTML =
    addresses.map((a) => `<option value="${a.id}">${a.label}: ${a.street}, ${a.city}</option>`).join("") ||
    `<option value="">No address saved yet</option>`;
}

async function saveAddress() {
  const label = document.getElementById("addr-label").value.trim() || "Home";
  const street = document.getElementById("addr-street").value.trim();
  const city = document.getElementById("addr-city").value.trim();
  const postal_code = document.getElementById("addr-zip").value.trim();

  if (!street || !city || !postal_code) {
    return alert("Please fill in street, city, and postal code.");
  }

  const res = await fetch("/api/addresses", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ label, street, city, postal_code }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return alert(data.detail || "Failed to save address.");
  }

  document.getElementById("addr-label").value = "";
  document.getElementById("addr-street").value = "";
  document.getElementById("addr-city").value = "";
  document.getElementById("addr-zip").value = "";
  loadCart();
}

async function placeOrder() {
  const addressId = Number(document.getElementById("address-select").value);
  if (!addressId) return alert("Please add and select a delivery address first.");
  const res = await fetch("/api/orders", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ address_id: addressId }),
  });
  const data = await res.json();
  if (!res.ok) return alert(data.detail);
  alert(`Order #${data.order_id} placed! Total: ₹${data.total} | ETA: ${data.eta}`);
  loadCart();
}

async function sendChat() {
  const input = document.getElementById("chat-text");
  const msg = input.value.trim();
  if (!msg) return;

  if (!token) {
    toggleSection("auth-modal");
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

    if (!res.ok) {
      box.innerHTML += `<div class="bot-msg">${escapeHtml(data.detail || "Please sign in first.")}</div>`;
      box.scrollTop = box.scrollHeight;
      return;
    }

    const productCards = (data.products || [])
      .map(
        (p) => `
        <div class="chat-product">
          <div class="row">
            <img class="chat-product-img" src="${escapeHtml(p.image_url || "")}" alt="${escapeHtml(p.name)}" />
            <span><b>${escapeHtml(p.name)}</b><br>₹${p.price.toFixed(0)} • ★ ${p.rating}</span>
          </div>
          <button onclick="addToCart(${p.id})">+ Cart</button>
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

document.addEventListener("click", (event) => {
  const box = document.getElementById("chatbot-box");
  const ball = document.getElementById("chat-ball");
  if (!box.classList.contains("hidden") && !box.contains(event.target) && !ball.contains(event.target)) {
    closeChatbot();
  }
});

// Expose handlers for inline HTML onclick attributes
window.openChatbot = openChatbot;
window.toggleSection = toggleSection;
window.auth = auth;
window.resendVerification = resendVerification;
window.refreshVerification = refreshVerification;
window.signOutUser = signOutUser;
window.addToCart = addToCart;
window.removeCartItem = removeCartItem;
window.loadCart = loadCart;
window.saveAddress = saveAddress;
window.placeOrder = placeOrder;
window.sendChat = sendChat;

onAuthStateChanged(fbAuth, async (user) => {
  if (user && user.emailVerified) {
    try {
      await exchangeFirebaseSession(user);
    } catch {
      // Ignore silent auto-refresh errors
    }
  }
});

loadProducts();
if (token) loadCart();
