# LedgerLab

A private money tracker for a household. It runs in the browser, installs on a phone or computer, and works offline. It has no server of its own and nothing to pay for.

- **Everyday money:** one-line entry, accounts, cards, loans, schedule and budgets
- **Investments:** shares, funds, fixed deposits, schemes, property and vehicles, in rupees and dollars
- **Household:** who earned, spent and saved, without tracking who owes whom
- **Private:** encrypted on your device before it is stored or synced to your own Google Drive

**[Set it up and use it](web/README.md)**

## What's here

| Folder | What it is |
|---|---|
| [web/](web/) | The app, its tests and the setup guide |
| [mockups/](mockups/) | The approved design, as one page with made-up data |

## Run it on your computer

You need [Node.js](https://nodejs.org) 24 or later.

```
cd web
npm install
npm run build
npm start
```

Then open <http://localhost:5173>.

## Branches

| Branch | Use |
|---|---|
| `main` | The released app |
| `dev` | Work in progress. Merge into `main` when it's ready |
| `feature/streamlit-legacy` | The earlier Streamlit and Google Sheets app. Inactive, kept for reference |

## License

[Apache 2.0](LICENSE)
