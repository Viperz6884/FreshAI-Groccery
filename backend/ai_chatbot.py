import json
import os
import requests
from sqlalchemy.orm import Session
from .models import Product

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL = "openai/gpt-oss-20b"
ALLOWED_SEARCH_KEYS = {"keyword", "category", "min_rating", "max_price", "min_price"}

SEARCH_PRODUCTS_TOOL = {
    "type": "function",
    "function": {
        "name": "search_products",
        "description": "Search the grocery database using filters requested by the shopper.",
        "parameters": {
            "type": "object",
            "properties": {
                "keyword": {
                    "type": "string",
                    "description": "Partial product name (e.g., 'milk', 'apple', 'honey').",
                },
                "category": {
                    "type": "string",
                    "description": "Category name (Fruits, Vegetables, Dairy, Bakery, Pantry, Beverages, Snacks).",
                },
                "min_rating": {
                    "type": "number",
                    "description": "Minimum star rating from 0.0 to 5.0.",
                },
                "max_price": {
                    "type": "number",
                    "description": "Maximum price in Indian Rupees (INR).",
                },
                "min_price": {
                    "type": "number",
                    "description": "Minimum price in Indian Rupees (INR).",
                },
            },
        },
    },
}


def _call_groq(api_key: str, messages: list[dict], tools: list[dict] | None = None) -> dict:
    payload = {
        "model": GROQ_MODEL,
        "messages": messages,
        "temperature": 0.3,
    }
    if tools:
        payload["tools"] = tools
        payload["tool_choice"] = "auto"

    resp = requests.post(
        GROQ_API_URL,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json=payload,
        timeout=20,
    )
    if resp.status_code != 200:
        raise RuntimeError(f"Groq API error {resp.status_code}: {resp.text}")
    return resp.json()["choices"][0]["message"]


def ask_shopping_assistant(user_message: str, db: Session) -> dict:
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        raise ValueError("GROQ_API_KEY is not configured in .env")

    matched_products = []

    def search_products(
        keyword: str | None = None,
        category: str | None = None,
        min_rating: float | None = None,
        max_price: float | None = None,
        min_price: float | None = None,
    ) -> list[dict]:
        query = db.query(Product)
        if keyword:
            query = query.filter(Product.name.ilike(f"%{keyword}%"))
        if category:
            query = query.filter(Product.category.ilike(f"%{category}%"))
        if min_rating is not None:
            query = query.filter(Product.rating >= min_rating)
        if max_price is not None:
            query = query.filter(Product.price <= max_price)
        if min_price is not None:
            query = query.filter(Product.price >= min_price)

        results = query.order_by(Product.rating.desc()).limit(8).all()
        formatted = [
            {
                "id": p.id,
                "name": p.name,
                "category": p.category,
                "price": p.price,
                "rating": p.rating,
                "unit": p.unit,
                "image_url": p.image_url,
            }
            for p in results
        ]
        matched_products.extend(formatted)
        return formatted

    messages = [
        {
            "role": "system",
            "content": (
                "You are a helpful grocery store shopping assistant. "
                "Always use the search_products tool to check real inventory before "
                "recommending items. Prices are in Indian Rupees (₹). Summarize matching items concisely with their price in ₹ and rating. "
                "If nothing matches, suggest relaxing the price or rating filter."
            ),
        },
        {"role": "user", "content": user_message},
    ]

    assistant_msg = _call_groq(api_key, messages, tools=[SEARCH_PRODUCTS_TOOL])

    if assistant_msg.get("tool_calls"):
        messages.append(assistant_msg)
        for tc in assistant_msg["tool_calls"]:
            if tc.get("function", {}).get("name") == "search_products":
                try:
                    raw_args = json.loads(tc["function"].get("arguments") or "{}")
                    safe_args = {k: v for k, v in raw_args.items() if k in ALLOWED_SEARCH_KEYS}
                except (json.JSONDecodeError, AttributeError):
                    safe_args = {}

                result = search_products(**safe_args)
                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc["id"],
                        "content": json.dumps(result),
                    }
                )
        final_msg = _call_groq(api_key, messages)
        reply_text = final_msg.get("content") or "Here is what I found for you."
    else:
        reply_text = assistant_msg.get("content") or "Here is what I found for you."

    unique_products = list({p["id"]: p for p in matched_products}.values())
    return {
        "reply": reply_text,
        "products": unique_products,
    }
