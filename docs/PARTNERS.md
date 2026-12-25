# Metraxia partner API

Ask Metraxia whether a trade fits the limits a wallet owner has signed. You get ALLOW, ASK or BLOCK and a signed receipt. Metraxia never holds funds and never trades. The owner confirms every swap in their own wallet.

Base address: https://metraxia-web.vercel.app

## Before you start

1. Get a partner name and key from Metraxia. Keep the key on your server, never in a web page or app.
2. The owner needs a signed mandate, made in the Metraxia app.
3. The owner must allow your product once.

Allowing a partner lets it see what a check returns: the reasons, the owner's cash, portfolio value and the value held in the stock checked. Tell the owner this before they sign.

## Allow a partner

The owner signs this text with personal_sign (three lines, the time in ISO form, valid for 10 minutes):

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
