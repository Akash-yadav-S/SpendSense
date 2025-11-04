from flask import Flask, render_template, request, jsonify
import json, os
from collections import defaultdict
from uuid import uuid4
from datetime import datetime

app = Flask(__name__, static_folder="static", template_folder="templates")
DATA_FILE = 'data.json'

def load_data():
    if not os.path.exists(DATA_FILE):
        return {"budget": 0, "transactions": []}
    with open(DATA_FILE, 'r') as f:
        data = json.load(f)
    changed = False
    for t in data.get("transactions", []):
        if "id" not in t:
            t["id"] = str(uuid4()); changed = True
        if "timestamp" not in t:
            t["timestamp"] = datetime.utcnow().isoformat(); changed = True
    if changed:
        save_data(data)
    return data

def save_data(data):
    with open(DATA_FILE, 'w') as f:
        json.dump(data, f, indent=4)

# Frontend pages (use base template with blocks)
@app.route('/')
def home():
    d = load_data()
    return render_template('home.html', budget=d["budget"], transactions=d["transactions"])

@app.route('/dashboard')
def dashboard():
    d = load_data()
    return render_template('dashboard.html', budget=d["budget"], transactions=d["transactions"])

@app.route('/add')
def add_page():
    return render_template('add.html')

@app.route('/transactions')
def transactions_page():
    d = load_data()
    return render_template('transactions.html', transactions=d["transactions"])

@app.route('/insights')
def insights_page():
    d = load_data()
    return render_template('insights.html', budget=d["budget"], transactions=d["transactions"])

@app.route('/settings')
def settings_page():
    d = load_data()
    return render_template('settings.html', budget=d["budget"])

# API endpoints (same logic, safe)
@app.route('/get_data')
def get_data():
    return jsonify(load_data())

@app.route('/set_budget', methods=['POST'])
def set_budget():
    try:
        new_budget = float(request.form.get('budget', 0))
    except:
        new_budget = 0
    data = load_data()
    data["budget"] = new_budget
    save_data(data)
    return jsonify({"success": True, "budget": new_budget})

@app.route('/add_transaction', methods=['POST'])
def add_transaction():
    t_type = request.form.get('type', 'expense').lower()
    try:
        amount = float(request.form.get('amount', 0))
    except:
        amount = 0.0
    note = request.form.get('note', 'other') or 'other'
    tx = {
        "id": str(uuid4()),
        "type": t_type,
        "amount": amount,
        "note": note,
        "timestamp": datetime.utcnow().isoformat()
    }
    data = load_data()
    data["transactions"].append(tx)
    save_data(data)
    return jsonify({"success": True, "transaction": tx})

@app.route('/delete_transaction', methods=['POST'])
def delete_transaction():
    tx_id = request.form.get('id')
    data = load_data()
    original_len = len(data["transactions"])
    data["transactions"] = [t for t in data["transactions"] if t.get("id") != tx_id]
    if len(data["transactions"]) < original_len:
        save_data(data)
        return jsonify({"success": True})
    else:
        return jsonify({"success": False, "error": "transaction not found"}), 404

@app.route('/get_advice')
def get_advice():
    data = load_data()
    budget = data.get("budget", 0)
    transactions = data.get("transactions", [])

    total_income = sum(t["amount"] for t in transactions if t["type"].lower() == "income")
    total_expense = sum(t["amount"] for t in transactions if t["type"].lower() == "expense")

    if total_income == 0:
        return jsonify({"advice": "Add income entries so SpendSense can give better personalized strategies."})

    remaining = budget - total_expense
    saving_rate = ((total_income - total_expense) / total_income) * 100 if total_income else 0

    # Category breakdown
    category_spending = defaultdict(float)
    for t in transactions:
        if t["type"].lower() == "expense":
            category_spending[t["note"].lower()] += t["amount"]
    sorted_cat = sorted(category_spending.items(), key=lambda x: x[1], reverse=True)
    biggest_category, biggest_amt = (sorted_cat[0] if sorted_cat else (None, 0))

    # Trend: last 7 days vs previous 7 days
    def iso_to_dt(s):
        try:
            return datetime.fromisoformat(s)
        except:
            return None

    now = datetime.utcnow()
    recent_expense = sum(t["amount"] for t in transactions if t["type"].lower() == "expense" and iso_to_dt(t.get("timestamp")) and (now - iso_to_dt(t.get("timestamp"))).days < 7)
    prev_expense = sum(t["amount"] for t in transactions if t["type"].lower() == "expense" and iso_to_dt(t.get("timestamp")) and 7 <= (now - iso_to_dt(t.get("timestamp"))).days < 14)

    trend_note = ""
    if prev_expense > 0:
        change = ((recent_expense - prev_expense) / prev_expense) * 100
        if change > 10:
            trend_note = f"Your expenses increased by {change:.0f}% compared to the previous week — check for recurring charges."
        elif change < -10:
            trend_note = f"Good job — your spending dropped by {abs(change):.0f}% compared to the prior week."
    elif recent_expense > 0:
        trend_note = "You had expenses in the last week but none in the prior window for comparison."

    adv = []
    adv.append(f"Summary — Income ₹{total_income:.0f} • Expenses ₹{total_expense:.0f} • Budget ₹{budget:.0f} • Savings rate {saving_rate:.1f}%.")

    if budget > 0 and total_expense > budget:
        adv.append(f"⚠️ You're over budget by ₹{(total_expense - budget):.0f}. Identify top discretionary categories and reduce them.")
    elif budget > 0:
        adv.append(f"✅ You are within budget by ₹{(budget - total_expense):.0f}. Consider allocating some to savings or investments.")

    if biggest_category:
        pct = (biggest_amt / total_expense) * 100 if total_expense else 0
        adv.append(f"Top category: {biggest_category.title()} — ₹{biggest_amt:.0f} ({pct:.0f}% of expenses). Strategy: aim to reduce this by 10–20% next month (specifics: cook more, use cheaper transport, review subscriptions).")

    if saving_rate >= 40:
        adv.append("Fantastic — your saving rate is high. Consider automated investments or emergency fund contributions.")
    elif 20 <= saving_rate < 40:
        adv.append("Good — push to 30–40% by reviewing subscriptions and dining out.")
    else:
        adv.append("You're saving less than 20%. Start with small wins: set weekly limits, cancel unused subscriptions, and automate small savings transfers.")

    adv.append("Practical steps:\n1) Set a short-term goal (e.g., save ₹5,000 in 2 months).\n2) Automate a small transfer to savings after income.\n3) For top 3 categories, create a 10% reduction plan.\n4) Track discretionary purchases weekly and move them to a 'fun budget'.")

    if trend_note:
        adv.append(trend_note)

    adv.append("Tip: consider the 50/30/20 rule (Needs/Wants/Savings) as a starting point and customize from there.")

    advice_text = "\n\n".join(adv)
    return jsonify({"advice": advice_text})

@app.route('/reset_data', methods=['POST'])
def reset_data():
    data = {"budget": 0, "transactions": []}
    save_data(data)
    return jsonify({"success": True})

if __name__ == '__main__':
    app.run(debug=True)
