from .database import SessionLocal, engine, Base
from .models import Product

USD_TO_INR = 92.31

SAMPLE_PRODUCTS = [
    {"name": "Organic Honeycrisp Apples", "category": "Fruits", "price": round(6.50 * USD_TO_INR), "rating": 4.8, "unit": "1 kg", "image_url": "/images/apples.png"},
    {"name": "Fresh Baby Spinach", "category": "Vegetables", "price": round(3.20 * USD_TO_INR), "rating": 4.6, "unit": "250 g", "image_url": "/images/spinach.png"},
    {"name": "Greek Yogurt Plain", "category": "Dairy", "price": round(5.40 * USD_TO_INR), "rating": 4.7, "unit": "500 g", "image_url": "/images/yogurt.png"},
    {"name": "Artisan Sourdough Bread", "category": "Bakery", "price": round(4.80 * USD_TO_INR), "rating": 4.9, "unit": "1 loaf", "image_url": "/images/bread.png"},
    {"name": "Extra Virgin Olive Oil", "category": "Pantry", "price": round(16.99 * USD_TO_INR), "rating": 4.8, "unit": "750 ml", "image_url": "/images/olive_oil.png"},
    {"name": "Raw Wildflower Honey", "category": "Pantry", "price": round(12.50 * USD_TO_INR), "rating": 4.6, "unit": "500 g", "image_url": "/images/honey.png"},
    {"name": "Almond Milk Unsweetened", "category": "Dairy", "price": round(3.99 * USD_TO_INR), "rating": 4.3, "unit": "1 L", "image_url": "/images/almond_milk.png"},
    {"name": "Premium Saffron Threads", "category": "Pantry", "price": round(24.00 * USD_TO_INR), "rating": 4.9, "unit": "2 g", "image_url": "/images/saffron.svg"},
    {"name": "Basmati Rice Aged", "category": "Pantry", "price": round(14.00 * USD_TO_INR), "rating": 4.7, "unit": "5 kg", "image_url": "/images/rice.svg"},
    {"name": "Avocados Hass", "category": "Fruits", "price": round(7.00 * USD_TO_INR), "rating": 4.5, "unit": "4 pcs", "image_url": "/images/avocado.svg"},
    {"name": "Cheddar Cheese Block", "category": "Dairy", "price": round(8.50 * USD_TO_INR), "rating": 4.2, "unit": "400 g", "image_url": "/images/cheese.svg"},
    {"name": "Dark Chocolate 70%", "category": "Snacks", "price": round(4.50 * USD_TO_INR), "rating": 4.6, "unit": "100 g", "image_url": "/images/chocolate.svg"},
    {"name": "Sweet Cavendish Bananas", "category": "Fruits", "price": round(2.80 * USD_TO_INR), "rating": 4.7, "unit": "1 bunch", "image_url": "/images/bananas.svg"},
    {"name": "Ripe Strawberries", "category": "Fruits", "price": round(5.20 * USD_TO_INR), "rating": 4.8, "unit": "400 g", "image_url": "/images/strawberries.svg"},
    {"name": "Organic Carrots", "category": "Vegetables", "price": round(2.60 * USD_TO_INR), "rating": 4.5, "unit": "1 kg", "image_url": "/images/carrots.svg"},
    {"name": "Vine-Ripened Tomatoes", "category": "Vegetables", "price": round(4.10 * USD_TO_INR), "rating": 4.6, "unit": "500 g", "image_url": "/images/tomatoes.svg"},
    {"name": "Fresh Broccoli Crowns", "category": "Vegetables", "price": round(3.50 * USD_TO_INR), "rating": 4.4, "unit": "500 g", "image_url": "/images/broccoli.svg"},
    {"name": "Pasture-Raised Eggs", "category": "Dairy", "price": round(6.20 * USD_TO_INR), "rating": 4.9, "unit": "12 pcs", "image_url": "/images/eggs.svg"},
    {"name": "Butter Croissants", "category": "Bakery", "price": round(5.90 * USD_TO_INR), "rating": 4.8, "unit": "4 pcs", "image_url": "/images/croissant.svg"},
    {"name": "Blueberry Muffins", "category": "Bakery", "price": round(6.40 * USD_TO_INR), "rating": 4.7, "unit": "4 pcs", "image_url": "/images/muffin.svg"},
    {"name": "Fresh Orange Juice", "category": "Beverages", "price": round(4.90 * USD_TO_INR), "rating": 4.7, "unit": "1 L", "image_url": "/images/orange_juice.svg"},
    {"name": "Ceremonial Matcha Green Tea", "category": "Beverages", "price": round(18.50 * USD_TO_INR), "rating": 4.9, "unit": "50 g", "image_url": "/images/matcha.svg"},
    {"name": "Roasted Almonds Sea Salt", "category": "Snacks", "price": round(8.90 * USD_TO_INR), "rating": 4.7, "unit": "250 g", "image_url": "/images/almonds.svg"},
    {"name": "Sea Salt Kettle Chips", "category": "Snacks", "price": round(3.80 * USD_TO_INR), "rating": 4.4, "unit": "150 g", "image_url": "/images/chips.svg"},
]


def seed_products():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    existing_by_name = {p.name: p for p in db.query(Product).all()}
    for item in SAMPLE_PRODUCTS:
        if item["name"] in existing_by_name:
            existing_by_name[item["name"]].image_url = item["image_url"]
            existing_by_name[item["name"]].price = item["price"]
        else:
            db.add(Product(**item))
    db.commit()
    db.close()


if __name__ == "__main__":
    seed_products()
    print("Database seeded with sample groceries.")
