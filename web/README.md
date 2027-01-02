# LedgerLab

A private money tracker for a household. It runs in the browser, installs on a phone or computer, works offline, and has no server of its own. Nothing here needs a paid plan or a card.

- The ledger is encrypted on the device (AES-256-GCM) before it is stored or synced.
- Sync uses your own Google Drive, with permission only for files LedgerLab made.
- The optional Google Sheet is a readable copy. It is **not** encrypted.
- Refreshing share and ETF prices makes a second, small Sheet called **LedgerLab prices**. It is not encrypted either, but holds only tickers and prices.

## Set it up

### 1. Put it online (Cloudflare Pages, free)

1. Sign up at <https://dash.cloudflare.com>. Choose the free plan and don't add a card.
2. Open **Workers & Pages**, then **Create application**, **Get started** (under Pages), and **Drag and drop your files**.
3. Choose a project name, then drag in the `web/dist` folder and select **Deploy site**.
4. Your address is `https://<project>.pages.dev`. Open it to check that LedgerLab starts.

Only the empty app is online. Your ledger is never uploaded there.

### 2. Let it use your Google Drive

Use the Google account that should hold the ledger. Every device signs in with this same account.

1. Open <https://console.cloud.google.com>. Create a project called `LedgerLab`. If you are offered a free trial or asked for a card, skip it: **never link a billing account**.
2. Under **APIs & Services > Library**, enable **Google Drive API** and **Google Sheets API**.
3. Open **Google Auth Platform** and select **Get started**. App name `LedgerLab`, your email for support and contact, audience **External**.
4. Under **Audience**, select **Publish app**, so its status is **In production**. If it stays in Testing, access expires every 7 days.
5. Under **Clients**, select **Create client**:
   - Application type: **Web application**
   - Authorized redirect URIs: `https://<project>.pages.dev/signin.html`
6. Copy the **Client ID**, which ends in `apps.googleusercontent.com`. You don't need the client secret.

### 3. Start your ledger on the computer

1. Open your address, choose **Start a new ledger**, and save the recovery key somewhere safe.
2. Open **Sync**, paste the client ID, and select **Save**, then **Sign in and sync**. Allow the Google Drive access.
3. Optional: select **Create my Sheet**.

### 4. Add your Android phone

1. On the computer, open **Sync** and copy the link under **Add your phone or another device**. Send it to your phone.
2. Open it in **Chrome**. Choose **Connect to my ledger in Google Drive**, sign in with the same Google account, and enter your passphrase.
3. Choose **Settings**, then **Install LedgerLab**. Or use Chrome's menu, then **Add to Home screen** and **Install**.

Other people in the household do the same on their own phones.

### 5. Optional: phone reminders

Google Calendar can remind you at 9 in the morning, the day before a payment is due and on the day.

1. In Google Cloud, under **APIs & Services > Library**, enable **Google Calendar API**. It is free without a billing account, like the others.
2. In LedgerLab, open **Sync**, select **Turn on reminders**, and allow the calendar access.
3. On your phone, use the Google Calendar app with the same Google account, with its notifications on.

LedgerLab makes its own calendar, called LedgerLab, and can't see your others. You only need to turn reminders on once, on any device. Your other devices use the same calendar after they sync. Reminders follow your Schedule each time you sync.

### Updating

Upload the new `web/dist` to the same Cloudflare project (**Create new deployment**). Open copies of the app then offer **Update now**. Your data stays where it is.

## Good to know

- Google sign-in lasts about an hour. After that, tap **Sync** to sign in again. Everything keeps working and saving without it.
- **Explore** shows what is inside your savings, debt, income and spending, and a forecast. Until there is a full month of entries, it asks what you usually spend.
- **What changed** in Explore compares savings and debt with the end of an earlier month, and income, spending and card use with the same days of it. Balances are recorded monthly while you use the app, so the first comparison appears in your second month.
- Money set aside in **Goals** is only a label. Nothing moves in your bank.
- **Goals > Cards and points** writes a question for you to paste into Gemini, then reads the answer you paste back. LedgerLab never contacts an AI itself. The answer can be wrong, so check it before saving.
- After an update, open and update LedgerLab on every device before adding goals. An older version can't show them.
- Give a card its statement day (**Accounts > Set statement day**) to see what's due now apart from what you've bought since.
- There is no way to reset a passphrase without the recovery key.
- You can unlock with a fingerprint, face or device PIN: **Settings > Security**, once on each device. It uses a passkey that works only on your LedgerLab address. Your passphrase and recovery key keep working, and a new device still needs the passphrase.
- Keep an encrypted backup (**Settings > Download backup**), and keep it somewhere other than your phone.
- Keep the same web address. The browser ties the ledger on a device to it, so moving means syncing or restoring a backup.
- If the same entry is corrected on two devices while both are offline, the later text wins but both changes to the balance apply. **Update balance** puts it right.

## What leaves the device

| To | What |
|---|---|
| Your Google Drive | Encrypted files, the readable Sheet if you make one, and a small Sheet with the tickers you hold if you refresh share prices |
| Your Google Calendar | Only if you turn on reminders: names and due dates, not encrypted. Never amounts |
| Gemini | Only what you paste there yourself: the names of your cards. Never amounts |
| `api.frankfurter.dev` | A request for the whole US dollar rate table. Nothing about you |
| `api.mfapi.in` | The fund name you search for, and the codes of funds you hold when you refresh prices |
| `mf.captnemo.in` | The public ID (ISIN) of each fund you hold, when you refresh prices |

Each service also sees your internet address, as any website does.

## For developers

Plain JavaScript screens (`src/ui`, joined in order at build), typed and tested rules (`src/domain`, `src/core`), no runtime dependencies.

```
npm install
npm run build       # writes dist/
npm start           # http://localhost:5173
npm test            # rules, encryption, merging
npm run test:app    # the built app in headless Chrome
npm run typecheck
```
