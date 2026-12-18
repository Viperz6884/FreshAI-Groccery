import os
import jwt
import requests
from datetime import datetime, timedelta, timezone
from fastapi import Depends, HTTPException, Header
from sqlalchemy.orm import Session
from .database import get_db
from .models import User

JWT_SECRET = os.getenv("JWT_SECRET", "").strip()
FIREBASE_API_KEY = os.getenv("FIREBASE_API_KEY", "").strip()
ALGORITHM = "HS256"

if not JWT_SECRET:
    raise RuntimeError("JWT_SECRET is not set in the environment.")
if not FIREBASE_API_KEY:
    raise RuntimeError("FIREBASE_API_KEY is not set in the environment.")


def verify_firebase_id_token(id_token: str) -> dict:
    """Verify a Firebase ID token via Google Identity Toolkit and require email verification."""
    url = f"https://identitytoolkit.googleapis.com/v1/accounts:lookup?key={FIREBASE_API_KEY}"
    try:
        resp = requests.post(url, json={"idToken": id_token}, timeout=10)
    except requests.RequestException:
        raise HTTPException(status_code=503, detail="Firebase verification temporarily unavailable.")

    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid or expired Firebase token.")

    users = resp.json().get("users") or []
    if not users:
        raise HTTPException(status_code=401, detail="Firebase user not found.")

    fb_user = users[0]
    if not fb_user.get("emailVerified"):
        raise HTTPException(
            status_code=403,
            detail="Email not verified. Please check your inbox and verify your email before signing in.",
        )

    return {
        "uid": fb_user["localId"],
        "email": fb_user.get("email", ""),
        "name": fb_user.get("displayName") or fb_user.get("email", "Shopper").split("@")[0],
    }


def create_token(user_id: int) -> str:
    payload = {
        "sub": str(user_id),
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=ALGORITHM)


def get_current_user(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Please sign in first.")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found.")
    return user
