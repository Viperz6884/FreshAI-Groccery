from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy.orm import Session
from .database import Base, engine, get_db
from .models import User, Address, Product, CartItem, Order
from .auth import verify_firebase_id_token, create_token, get_current_user
from .ai_chatbot import ask_shopping_assistant
from .seed import seed_products

Base.metadata.create_all(bind=engine)
seed_products()

app = FastAPI(title="AI Grocery E-Commerce")


# --- Request Schemas ---
class FirebaseAuthReq(BaseModel):
    id_token: str


class AddressReq(BaseModel):
    label: str = "Home"
    street: str
    city: str
    postal_code: str


class CartAddReq(BaseModel):
    product_id: int
    quantity: int = 1


class OrderReq(BaseModel):
    address_id: int


class ChatReq(BaseModel):
    message: str


# --- Auth Routes ---
@app.post("/api/auth/firebase")
def firebase_auth(req: FirebaseAuthReq, db: Session = Depends(get_db)):
    fb_user = verify_firebase_id_token(req.id_token)
    user = db.query(User).filter(User.firebase_uid == fb_user["uid"]).first()
    if not user:
        user = User(
            firebase_uid=fb_user["uid"],
            name=fb_user["name"],
            email=fb_user["email"],
        )
        db.add(user)
    else:
        user.name = fb_user["name"]
        user.email = fb_user["email"]
    db.commit()
    db.refresh(user)
    return {
        "token": create_token(user.id),
        "user": {"id": user.id, "name": user.name, "email": user.email},
    }


# --- Product Routes ---
@app.get("/api/products")
def list_products(db: Session = Depends(get_db)):
    return db.query(Product).all()


# --- Address Routes ---
@app.get("/api/addresses")
def get_addresses(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Address).filter(Address.user_id == user.id).all()


@app.post("/api/addresses")
def add_address(req: AddressReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    addr = Address(user_id=user.id, **req.model_dump())
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return addr


# --- Cart & Delivery Routes ---
@app.get("/api/cart")
def get_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(CartItem).filter(CartItem.user_id == user.id).all()
    cart_list = [
        {
            "item_id": i.id,
            "product_id": i.product.id,
            "name": i.product.name,
            "price": i.product.price,
            "quantity": i.quantity,
            "line_total": round(i.product.price * i.quantity, 2),
        }
        for i in items
    ]
    subtotal = round(sum(x["line_total"] for x in cart_list), 2)
    free_threshold = 4616.0  # $50 equivalent at ₹92.31/$
    delivery_fee = 0.0 if subtotal == 0 or subtotal >= free_threshold else 462.0  # $5 equivalent
    return {
        "items": cart_list,
        "subtotal": subtotal,
        "delivery_fee": delivery_fee,
        "free_delivery_threshold": free_threshold,
        "estimated_delivery": "30–45 mins",
        "total": round(subtotal + delivery_fee, 2),
    }


@app.post("/api/cart/add")
def add_to_cart(req: CartAddReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    existing = db.query(CartItem).filter(
        CartItem.user_id == user.id, CartItem.product_id == req.product_id
    ).first()
    if existing:
        existing.quantity += req.quantity
    else:
        db.add(CartItem(user_id=user.id, product_id=req.product_id, quantity=req.quantity))
    db.commit()
    return {"message": "Added to cart"}


@app.delete("/api/cart/{item_id}")
def remove_from_cart(item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.query(CartItem).filter(CartItem.id == item_id, CartItem.user_id == user.id).first()
    if item:
        db.delete(item)
        db.commit()
    return {"message": "Removed"}


@app.post("/api/orders")
def place_order(req: OrderReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart = get_cart(user, db)
    if not cart["items"]:
        raise HTTPException(status_code=400, detail="Cart is empty.")
    addr = db.query(Address).filter(Address.id == req.address_id, Address.user_id == user.id).first()
    if not addr:
        raise HTTPException(status_code=400, detail="Valid delivery address required.")
    order = Order(
        user_id=user.id,
        address_id=addr.id,
        subtotal=cart["subtotal"],
        delivery_fee=cart["delivery_fee"],
        total=cart["total"],
    )
    db.add(order)
    db.query(CartItem).filter(CartItem.user_id == user.id).delete()
    db.commit()
    db.refresh(order)
    return {"order_id": order.id, "total": order.total, "status": order.status, "eta": "30–45 mins"}


# --- AI Chatbot Route ---
@app.post("/api/chat")
def chat_with_ai(req: ChatReq, db: Session = Depends(get_db)):
    try:
        return ask_shopping_assistant(req.message, db)
    except ValueError as exc:
        return {"reply": str(exc), "products": []}
    except Exception as exc:
        return {
            "reply": f"AI assistant is temporarily unavailable ({exc}). Please try again in a moment.",
            "products": [],
        }


# Serve Frontend (must stay at the bottom)
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")
