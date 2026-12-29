# Metraxia partner API

Ask Metraxia whether a trade fits the limits a wallet owner has signed. You get ALLOW, ASK or BLOCK and a signed receipt. Metraxia never holds funds and never trades. The owner confirms every swap in their own wallet.

Base address: https://metraxia-web.vercel.app

## Market warning: no setup

For products where the user always decides. No key, no wallet, no rules.

`POST /api/v1/warn` with `{ "side": "buy", "ticker": "AAPL", "amountUsd": 100 }` (`amountUsd` is optional).

The answer has `level`, `warnings`, `notChecked` and a signed `receipt`.

| Level | Meaning |
| --- | --- |
| CLEAR | These market checks found nothing. |
| CAUTION | Show the warnings to the user. |
| WARNING | A serious problem, such as a paused token or a price far from the reference. |
| UNKNOWN | Something could not be checked. Do not show it as clear. |

It looks at corporate actions and pauses, price freshness, the gap between pool and reference price, liquidity, and keldrin on buys. It does not check the user's limits or funds, and it is not advice. Limit: 10 calls a minute from one address, 30 in total.

The rest of this guide is for checking trades against an owner's signed rules.

## Before you start

1. Get a partner name and key from Metraxia. Keep the key on your server, never in a web page or app.
2. Each owner either sets rules inside your app (below), or allows you if they already use Metraxia.

In both cases you can see what a check returns: the reasons, the owner's cash, portfolio value and the value held in the stock checked. Tell the owner this before they sign.

## A new user: set rules inside your app

No key is needed for these two calls, so your web page can make them.

1. The owner writes their rules in plain English. The rules must say how much one stock can be and when to ask them, for example "No single stock above 20%." and "Ask me before any trade above $500."
2. Send `POST /api/v1/preview` with `{ "address", "partnerId", "text" }`. You get `readBack`, `rules` and `message`. A rule that cannot be read safely returns status 422 with the reason.
3. Show the owner what was understood. Then they sign `message` exactly as it is, with personal_sign.
4. Send `POST /api/v1/setup` with `{ "address", "partnerId", "text", "message", "signature" }` within 10 minutes.

That one signature saves the rules, allows your product and records that the owner is eligible. You must also block users in places where tokenized stocks are not allowed.

To change the rules, run the same steps again. Rules set this way are only used to check trades. Metraxia's own agent stays off until the owner signs rules in the Metraxia app.

## An existing Metraxia user: allow your product

If preview returns status 409, the wallet already has rules you cannot replace. Ask the owner to sign this with personal_sign (three lines, valid for 10 minutes):

    Metraxia allow-YOURNAME
    Owner: 0xTHEIR_WALLET
    Time: 2026-01-01T12:00:00.000Z

Then send `POST /api/v1/allow` with `{ "address", "partnerId", "message", "signature" }`.

To remove access, the owner signs `Metraxia revoke-YOURNAME` the same way and it is sent to `POST /api/v1/revoke`.

## Check a trade

`POST /api/v1/check` with the header `Authorization: Bearer YOUR_KEY`

    { "wallet": "0x...", "side": "buy", "ticker": "AAPL", "amountUsd": 25, "reference": "your-order-id" }

The answer has `decision`, `reasons`, `validUntil`, `signerPublicKey` and `receipt`.

| Decision | What you must do |
| --- | --- |
| ALLOW | The trade is within the owner's rules. The owner still confirms the swap. |
| ASK | Show the reasons to the owner and continue only if they agree. |
| BLOCK | Do not offer the trade. |

Treat any error, timeout or unknown answer as BLOCK. An answer is good for 60 seconds (`validUntil`). Check again after that.

`receipt.coverage` lists which checks ran, which did not run and which did not apply. ALLOW means the rules passed. It is not advice and not a guarantee of safety.

Tickers: AAPL, NVDA, TSLA, MSFT, GOOGL, AMZN.

## Receipts

Each receipt is hashed, signed (ed25519) and linked to your previous receipt for that wallet. Receipts are kept for 90 days, so store your own copy.

- Fetch one: `GET /api/v1/receipt?hash=HASH` with your key.
- Verify one: `POST /api/v1/verify` with `{ "receipt": ... }`.

## Limits

30 requests a minute and 1000 a day for each partner. One check at a time for each wallet. Over the limit returns status 429.
