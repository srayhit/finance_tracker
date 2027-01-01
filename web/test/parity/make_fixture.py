"""Runs made-up entries through the old Python rules and saves the results.

The TypeScript test then checks that the new rules give the same balances.
Everything stays in memory: no Google Sheet, secret or network is touched.

It needs the old app, so run it on the feature/streamlit-legacy branch with this folder copied there.

    py -3 web/test/parity/make_fixture.py
"""

import json
import random
import sys
import types
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
sys.dont_write_bytecode = True

TABS: dict[str, list[dict]] = {}


def read_tab(name):
    rows = [{k: "" if v is None else str(v) for k, v in r.items()} for r in TABS.get(name, [])]
    return pd.DataFrame(rows)


def append_rows(name, rows):
    TABS.setdefault(name, []).extend(dict(r) for r in rows)


def update_row(name, key, value, record):
    for i, row in enumerate(TABS.get(name, [])):
        if str(row.get(key)) == str(value):
            TABS[name][i] = dict(record)
            return True
    return False


repo = types.ModuleType("src.db.repo")
repo.read_tab = repo.read_tab_uncached = read_tab
repo.append_rows = append_rows
repo.update_row = update_row
repo.write_tab = lambda name, rows, headers=None: TABS.__setitem__(name, [dict(r) for r in rows])
repo.clear_cache = lambda *a, **k: None
sys.modules["src.db.repo"] = repo

from src.services import accounts, assets, categories, entries, ledger  # noqa: E402

U = "u"
rng = random.Random(20261231)
TABS["Categories"] = categories.default_category_rows()
spend = categories.category_id("Expenditure", "Groceries")
earn = categories.category_id("Income", "Salary")

ids = [accounts.create_account(U, name, kind, opening_balance_paise=opening)["AccountID"]
       for name, kind, opening in [("Bank", "savings", 50_000_000), ("Wallet", "wallet", 1_234_567),
                                   ("Cash", "cash", 98_765), ("Broker", "brokerage", 80_000_000)]]
card = accounts.create_account(U, "Card", "credit_card", credit_limit_paise=10_000_000)["AccountID"]
everything = [*ids, card]

held: dict[str, float] = {}
reversible: list[str] = []
for step in range(200):
    day = f"2026-{1 + step // 20:02d}-{1 + step % 20:02d}"
    amount = rng.randint(1, 500_000)
    what = rng.choice(["expense"] * 4 + ["income", "transfer", "transfer", "adjust", "buy", "buy", "sell", "reverse"])
    if what == "expense":
        r = entries.post_expense(U, day, amount, rng.choice(everything), spend, "upi")
        reversible += r["entry_ids"]
    elif what == "income":
        reversible += entries.post_income(U, day, amount, rng.choice(ids), earn)["entry_ids"]
    elif what == "transfer":
        a, b = rng.sample(everything, 2)
        reversible += entries.post_transfer(U, day, a, b, amount)["entry_ids"]
    elif what == "adjust":
        a = rng.choice(everything)
        now = ledger.compute_balances(U)[a]
        entries.post_adjustment(U, day, a, now + rng.choice([-1, 1]) * amount, "Other")
    elif what == "buy":
        name = rng.choice(["AAA", "BBB", "CCC"])
        qty = rng.randint(1, 40_000) / 1000
        r = assets.record_buy(U, day, ids[3], "equity", name, qty, rng.randint(1_000, 90_000), rng.randint(0, 2_000))
        held[r["asset_id"]] = round(held.get(r["asset_id"], 0) + qty, 6)
    elif what == "sell" and any(held.values()):
        asset = rng.choice([k for k, v in held.items() if v > 0])
        qty = held[asset] if rng.random() < 0.3 else max(0.001, round(held[asset] * rng.random(), 3))
        assets.record_sell(U, day, asset, qty, rng.randint(5_000, 900_000), ids[3], rng.randint(0, 2_000))
        held[asset] = round(held[asset] - qty, 6)
    elif what == "reverse" and reversible:
        ledger.reverse_entry(U, reversible.pop(rng.randrange(len(reversible))), "parity", day)

assets.rebuild_assets(U)
KEEP = ["EntryID", "Date", "Type", "AccountID", "CounterAccountID", "Amount", "Fees", "LinkedEntryID", "LinkedTradeID"]
fixture = {
    "accounts": [{"id": r["AccountID"], "kind": r["Kind"], "opening": int(r["OpeningBalance"])} for r in TABS["Accounts"]],
    "ledger": [{**{k: r[k] for k in KEEP}, "Amount": int(r["Amount"])} for r in TABS["Ledger"]],
    "trades": {r["TradeID"]: {"asset": r["AssetID"], "quantity": float(r["Quantity"]), "gross": int(r["GrossAmount"]), "fee": int(r["Fees"])}
               for r in TABS["InvestmentLedger"]},
    "expected": {
        "balances": ledger.compute_balances(U),
        "holdings": {r["AssetID"]: {"quantity": float(r["Quantity"]), "avgCost": int(r["AvgCost"]), "realized": int(r["RealizedGain"]),
                                    "proceeds": int(r["SaleProceeds"])} for r in TABS["Assets"]},
    },
}
# Stable names, so running this again produces the same file.
text = json.dumps(fixture, indent=1)
for prefix, values in {
    "account": [a["id"] for a in fixture["accounts"]],
    "entry": [r["EntryID"] for r in fixture["ledger"]],
    "trade": list(fixture["trades"]),
    "asset": list(fixture["expected"]["holdings"]),
}.items():
    for i, value in enumerate(values):
        text = text.replace(f'"{value}"', f'"{prefix}{i}"')
(HERE / "fixture.json").write_text(text + "\n", encoding="utf-8", newline="\n")
print(len(fixture["ledger"]), "entries,", len(fixture["trades"]), "trades")
