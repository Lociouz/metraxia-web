Metraxia

Policy-controlled AI portfolio management for tokenized stocks on Base.

Metraxia is an AI-powered stock agent that monitors tokenized stock portfolios, evaluates potential trades against user-defined mandates, and presents approved proposals for the wallet owner to execute.

The agent proposes. The policy engine evaluates. The owner authorizes.

Metraxia gives users a structured way to delegate portfolio monitoring and trade recommendations without handing an AI agent control of their funds or private keys.

<p align="center">
  <a href="https://metraxia-web.vercel.app">Live Application</a> ·
  <a href="https://x.com/MetraxiaHQ">X / Twitter</a>
</p><p align="center">
  <strong>Built for Base Stocks Maxxing</strong><br>
  Agentic Stock Finance · Base Builder Code: <code>bc_9fh2y7w1</code>
</p>---

Why Metraxia?

AI agents are becoming capable of monitoring markets and recommending financial actions. Giving an agent access to a portfolio, however, introduces an important question:

How do you let an agent manage decisions without giving it unrestricted authority over your money?

Metraxia approaches this through separation of responsibilities.

The agent handles monitoring and trade proposals. An independent, deterministic policy layer evaluates each proposal against the owner's signed mandate. The owner remains in control of execution through their own wallet.

This architecture creates a clear boundary between generating a recommendation, deciding whether it complies with the user's rules, and authorizing an actual transaction.

How it works

<details>
<summary><strong>1. Connect a wallet</strong></summary>Users connect an eligible wallet using supported options such as passkey smart wallets, MetaMask, Coinbase Wallet or WalletConnect.

Metraxia checks jurisdiction eligibility before enabling the relevant functionality.

</details><details>
<summary><strong>2. Create a trading mandate</strong></summary>Users describe how they want their portfolios managed in plain English.

Examples:

- "No single stock above 20%."
- "Sell half of NVDA when its price reaches $250."
- "Sell all AAPL when its price falls to $140."

The mandate compiler converts supported instructions into structured rules. The wallet owner reviews and signs the resulting mandate.

</details><details>
<summary><strong>3. The agent monitors the portfolio</strong></summary>A hosted agent checks wallets with signed mandates every five minutes.

It reads real USDC and tokenized stock balances on Base, evaluates available market data and can propose at most one trade at a time.

Proposals must be at least 30 minutes apart and expire after 15 minutes.

</details><details>
<summary><strong>4. The policy engine evaluates the proposal</strong></summary>Every proposal passes through 14 independent policy checks.

The engine can allow, block or escalate a proposal depending on the applicable rules. Missing or stale data can cause a trade to be blocked.

Each evaluation produces a signed decision receipt.

</details><details>
<summary><strong>5. The owner reviews and executes</strong></summary>The owner receives a notification and can review a proposed trade inside Metraxia.

To execute, the owner taps Review trade, then Swap, and confirms the transaction through their wallet.

Swaps are routed through KyberSwap on Base. Metraxia does not custody user funds or private keys, and the agent cannot execute trades independently.

</details><details>
<summary><strong>6. Every decision leaves a receipt</strong></summary>Metraxia records the policy evaluation, its inputs, individual check outcomes, mandate hash and previous receipt hash.

The receipt is signed and hash-chained, providing an auditable record of why a proposal was allowed or blocked.

</details>---

The policy engine

Metraxia separates the agent's ability to propose a trade from the authority to approve it.

The policy engine evaluates every proposal against 14 checks:

#| Check| Purpose
01| Halt| Enforces the owner's kill switch
02| Jurisdiction| Checks regional eligibility
03| Allowlist| Restricts trades to permitted stocks
04| Funds| Checks available balances
05| Token state| Checks whether a token is tradable
06| Reference staleness| Checks reference-price freshness
07| Deviation| Compares onchain and reference prices
08| Off-hours size| Restricts trade size outside US market hours
09| Liquidity| Checks available pool liquidity
10| Position cap| Enforces per-stock allocation limits
11| Price floor| Enforces configured sell-price floors
12| Trade limit| Enforces the hard per-trade limit
13| Rebalance cooldown| Enforces spacing between rebalances
14| Approval threshold| Escalates trades above the owner's configured limit

Each check reports its outcome and reason. Checks can pass, block, escalate to the owner or be marked not applicable.

Fail-closed evaluation

When required information is missing or cannot be trusted, the policy engine does not assume that a proposal is safe.

It blocks the trade instead.

This keeps the policy layer independent from the agent's reasoning and prevents an AI-generated recommendation from overriding the owner's signed restrictions.

Owner-controlled kill switch

The owner can sign a halt request to stop further proposals.

When activated:

- New proposals are stopped.
- Open offers are cancelled.
- The agent remains halted until the owner explicitly resumes it.

---

Mandate compiler

The mandate compiler translates supported natural-language instructions into structured portfolio rules.

It uses fixed sentence forms rather than a chat model to interpret trading instructions.

Its responsibilities include:

- Recognizing supported mandate instructions.
- Converting them into structured rules.
- Rejecting unsupported or conflicting instructions.
- Preserving negation rather than silently reversing a user's intent.
- Displaying the compiled rules in plain English before the wallet signs.

For example, Metraxia does not currently support selling based on percentage gains or losses because it does not record the user's purchase price.

A request such as "Sell 50% of my AAPL holdings to take profit" is rejected. Users can instead specify a price-based condition.

The compiler does not guess what an unsupported instruction means.

---

Verifiable decision receipts

Every policy evaluation produces a receipt containing:

- Evaluation inputs.
- Individual policy check outcomes and reasons.
- The mandate hash.
- The decision hash.
- The hash of the previous receipt.
- An Ed25519 signature.

Receipts are represented as canonical JSON, hashed using SHA-256 and linked together through their previous-receipt hashes.

This creates a tamper-evident decision history: missing or modified receipt data can break the chain.

The Receipts screen exposes the checks, hashes, signature and relevant BaseScan transaction link.

---

Market data

Metraxia uses live market and onchain data rather than displaying fabricated portfolio values or sample market activity.

Base Tokenized Stocks API

Used for:

- Reference prices.
- Corporate-action multipliers.
- Token addresses.

GeckoTerminal

Used for:

- Onchain prices.
- Liquidity and pool information.
- Large trades.
- Candlestick data.

When real data is unavailable, the application displays an empty state rather than inventing a value.

Supported stocks

Stock| Token
Apple| AAPLc
NVIDIA| NVDAc
Alphabet| GOOGLc
Amazon| AMZNc
Tesla| TSLAc
Microsoft| MSFTc

---

Trade execution

Metraxia is non-custodial.

The agent monitors and proposes trades, while the owner remains responsible for authorizing each swap from their wallet.

Execution safeguards include:

- KyberSwap Meta Aggregation Router v2 on Base.
- A minimum quote-value acceptance threshold of 97%.
- 1% slippage setting.
- Builder Code attribution attached to transactions.
- Wallet confirmation for every swap.

Metraxia does not hold user funds, store user private keys or independently execute trades.

Mainnet activity: Metraxia has completed two successful Base Mainnet swaps:

Input| Output
0.81 USDC| AAPLc
0.81 USDC| 0.00633179 NVDAc

Total swap input: 1.62 USDC.

---

Bankr integration

Metraxia is a Bankr launch partner.

The Bankr LLM Gateway is used to generate plain-English explanations for policy decisions. It does not determine whether a trade is allowed, modify policy outcomes or execute transactions.

The integration is optional and remains inactive until "BANKR_API_KEY" is configured with available credits. Built-in decision explanations are displayed otherwise.

---

Application features

Area| Features
Overview| Product introduction and portfolio-management concept
How it works| Explanation of the agent and policy architecture
Live activity| Recent application activity
Safety| Policy and execution safeguards
Portfolio| Connected wallet holdings
Stocks| Supported stocks and real market candles
Mandate| Create and manage signed trading rules
Receipts| Inspect policy evaluations and decision history
Settings| Account preferences, data export and deletion
Notifications| Telegram alerts for proposed trades

The interface supports laptop, tablet and mobile layouts.

---

Architecture and technology

Metraxia uses a serverless application architecture with a hosted monitoring agent and a separate policy evaluation layer.

Stack

Component| Technology
Frontend| Vite, React, plain CSS
Deployment| Vercel
Backend| Vercel Serverless Functions
State and storage| Upstash Redis
Wallet and signatures| viem, "@base-org/account", WalletConnect
Market data| Base Tokenized Stocks API, GeckoTerminal
Swap routing| KyberSwap
Notifications| Telegram Bot API
Agent scheduling| cron-job.org
AI explanations| Bankr LLM Gateway (optional)

Backend API

The application exposes serverless functions for the following operations:

Function| Responsibility
"stocks"| Stock and token data
"tape"| Market activity
"candles"| Candlestick data
"receipts"| Decision receipts
"state"| Application state
"mandate"| Mandate management
"approvals"| Trade approval handling
"agent-run"| Agent evaluation cycle
"agent-status"| Agent status
"swap-build"| Swap construction
"swap-confirm"| Swap confirmation
"account"| Account and user operations

Account operations include halt, notifications, Telegram settings, profile deletion and agent debugging.

Shared backend logic lives in "api/_lib/", with agent implementation in "api/_lib/agent/".

---

Getting started

Requirements

- Node.js and npm.
- A compatible wallet for live application use.
- Environment variables for the backend services you intend to run.

Installation

Clone the repository:

git clone https://github.com/Lociouz/metraxia-web.git
cd metraxia-web

Install dependencies:

npm install

Start the local development server:

npm run dev

Run the available test command:

npm test

Environment variables

Configure the following variables in your local environment or Vercel project.

Variable| Purpose
"INGEST_KEY"| Authenticates the scheduled agent trigger
"AGENT_SEED"| 64-character hexadecimal agent signing seed
"KV_REST_API_URL"| Upstash Redis REST endpoint
"KV_REST_API_TOKEN"| Upstash Redis authentication token
"BASE_RPC_URL"| Optional Base RPC endpoint
"BANKR_API_KEY"| Optional Bankr API access
"BANKR_MODEL"| Optional Bankr model selection
"TELEGRAM_BOT_TOKEN"| Telegram bot authentication
"TELEGRAM_BOT_USERNAME"| Telegram bot username
"TELEGRAM_WEBHOOK_SECRET"| Telegram webhook verification
"VITE_WALLETCONNECT_PROJECT_ID"| WalletConnect project ID

Security notes

- Never commit ".env" files or secret values.
- Keep "AGENT_SEED", "INGEST_KEY", API tokens and bot credentials private.
- Only expose variables prefixed with "VITE_" when they are intended for client-side use.
- Configure production secrets through your deployment environment.

---

Development status

Metraxia is live on Base Mainnet.

Capability| Status
Wallet connection| Implemented
Signed trading mandates| Implemented
Fixed-form mandate compiler| Implemented
Hosted five-minute agent monitoring| Implemented
14-check policy evaluation| Implemented
Signed, hash-chained decision receipts| Implemented
User-controlled trade proposals and approvals| Implemented
KyberSwap execution on Base| Implemented
Telegram trade notifications| Implemented
Six tokenized stocks| Integrated
Two successful mainnet swaps| Completed
Bankr explanations| Optional; requires API configuration
Legal screen| Not built
Receipt verification button| Not built

The original policy engine prototype is maintained in a separate repository and has 86 automated tests.

---

Important limitations

- Metraxia is currently designed for eligible users outside the United States.
- The agent proposes trades; it does not autonomously execute them.
- The mandate compiler supports a defined set of sentence forms, not arbitrary instructions.
- Percentage-based profit and loss rules are unsupported because purchase-price tracking is not currently implemented.
- Bankr-generated explanations require an API key and available credits.
- Market data availability and liquidity can affect whether a proposal passes policy evaluation.
- Metraxia has no project token.

Metraxia is software for portfolio monitoring and trade management. It is not investment advice and does not guarantee returns.

---

Contributing

Contributions, technical feedback and discussions around policy-controlled agent infrastructure are welcome.

When proposing changes, please keep the separation between agent recommendations, deterministic policy evaluation and wallet-owner authorization intact.

---

Links

- Application: https://metraxia-web.vercel.app
- X: https://x.com/MetraxiaHQ
- Network: Base
- Builder Code: "bc_9fh2y7w1"
- Track: Agentic Stock Finance
- Competition: Base Stocks Maxxing

---

<p align="center">
  <strong>Metraxia</strong><br>
  Autonomous portfolio monitoring. Deterministic policy enforcement. Owner-controlled execution.
</p>
