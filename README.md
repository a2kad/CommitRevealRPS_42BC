# 🪨📄✂️ Commit-Reveal Rock Paper Scissors

**A fully on-chain, Anti-MEV Rock · Paper · Scissors game built on Base Sepolia.**

[![Network](https://img.shields.io/badge/network-Base%20Sepolia-0052FF?logo=coinbase&logoColor=white)](https://sepolia.basescan.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=next.js)](https://nextjs.org/)
[![Wagmi](https://img.shields.io/badge/wagmi-v2-6b46f7)](https://wagmi.sh/)
[![License](https://img.shields.io/badge/license-MIT-green)](#license)

---

## 📖 About the Project

Rock, Paper, Scissors is trivial to play in person — but naive on-chain, it's trivially exploitable. If both players simply submitted their move in plaintext, the second player (or any bot watching the mempool) could read the first player's move before choosing their own and win every time.

This project solves that with the **Commit-Reveal scheme**, a two-phase pattern that keeps moves private until both players are locked in:

| Phase | What happens | Why it's safe |
|---|---|---|
| **1. Commit** | Each player submits `keccak256(move + secret)` — a cryptographic hash, not the move itself | The hash reveals nothing about the underlying move or secret |
| **2. Reveal** | Once both players have committed, each submits their real move + secret | The contract re-hashes it and checks it matches the original commitment — any mismatch reverts the transaction as cheating |

Because nobody can see the *actual* move until both sides have already committed to a hash, there is no way to front-run, copy, or react to an opponent's choice. This is the same core idea behind commit-reveal auctions and MEV-resistant voting.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 14](https://nextjs.org/) (App Router) |
| Web3 Hooks | [wagmi v2](https://wagmi.sh/) |
| Ethereum Library | [viem](https://viem.sh/) |
| Wallet Connection | [RainbowKit](https://www.rainbowkit.com/) |
| Styling | [Tailwind CSS](https://tailwindcss.com/) |
| UI Components | [shadcn/ui](https://ui.shadcn.com/) |
| Network | [Base Sepolia](https://docs.base.org/) (Testnet) |
| Smart Contract | Solidity `^0.8.24` |

---

## ✅ Prerequisites

Before you begin, make sure you have:

- **[Node.js](https://nodejs.org/)** v18.18 or later
- **[pnpm](https://pnpm.io/)** (`npm install -g pnpm`)
- **[MetaMask](https://metamask.io/)** (or any WalletConnect-compatible wallet)
- **Base Sepolia test ETH** — grab some free from the [Base faucet](https://docs.base.org/tools/network-faucets) or [Coinbase Developer Platform faucet](https://portal.cdp.coinbase.com/products/faucet)

---

## 🚀 Getting Started

Clone the repository and move into the frontend directory:

```bash
git clone https://github.com/a2kad/CommitRevealRPS_42BC.git
cd CommitRevealRPS_42BC/frontend
```

Install dependencies:

```bash
pnpm install
```

Set up your environment variables. Create a `.env.local` file:

```bash
NEXT_PUBLIC_ENABLE_TESTNETS=true
```

Run the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser, connect your wallet, and make sure it's switched to **Base Sepolia**.

---

## 📜 Contract Deployment

The game logic lives entirely on-chain. No backend, no database, no custodial state — the smart contract *is* the game server.

> **Deployed Contract Address (Base Sepolia):**
>
> ```
> 0x6357D2963bceF0361311844e39106587c219a4EA
> ```

You can inspect it directly on [BaseScan Sepolia](https://sepolia.basescan.org/address/0x6357D2963bceF0361311844e39106587c219a4EA).

---

## 🎮 How to Play

Playing a round takes exactly three steps:

1. **🔒 Commit** — Pick your move (Rock, Paper, or Scissors) and enter a secret phrase. The app hashes both together and sends only the hash on-chain. Your move and secret are saved locally so you never lose them mid-game.
2. **🔓 Reveal** — Once both players have committed, a "Reveal" step unlocks. Submit the *same* move and secret you committed with — the contract verifies the hash matches before accepting it.
3. **🏆 Result** — As soon as both players reveal, the contract resolves the round instantly and emits the winner. The UI listens for this in real time and shows **You Won**, **You Lost**, or **Tie**, then lets you jump straight into another round.

---

## 🛡️ Safety Note — Emergency Reset

The frontend includes an **admin-only panel**, hidden from all regular users and rendered only when the connected wallet matches a hardcoded admin address. It exposes an **Emergency Reset** action intended as a circuit-breaker for stuck games (e.g. a player who commits and then disappears without ever revealing).

> **Current status:** this is a front-end safety mechanism, wired and ready to call an `emergencyReset()` function. The presently deployed contract does not yet expose that function on-chain — it needs to be added to the Solidity source (as an `onlyOwner`-gated method) and redeployed before the admin button will succeed rather than revert. This is tracked as a near-term hardening item, not a currently active safeguard.

---

## 📄 License

This project is licensed under the MIT License — see the [`LICENSE`](./LICENSE) file for details.

---

<p align="center">Built with ⚡ on Base Sepolia</p>

Contract address: 0x6357D2963bceF0361311844e39106587c219a4EA