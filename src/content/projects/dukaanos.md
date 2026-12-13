---
title: DukaanOS
concept: true
summary: >-
  Billing, stock and customer credit for small clothing shops, run from a phone. Bills keep working when
  the internet drops.
status: In development
services:
  - business-software
  - web-apps
  - mobile-apps
stack:
  - .NET
  - PostgreSQL
  - React
  - TypeScript
cover: ../../assets/projects/dukaanos-billing.webp
coverAlt: >-
  The DukaanOS billing screen in a sample shop: a grid of shirts, kurtas and chinos with sizes and stock left, and a bill of three items totalling ₹3,397 on the right.
featured: true
order: 1
publishedAt: 2026-12-12
---

## The problem

A small clothing shop runs on a billing book, a stock register and a notebook of who owes what. Every
shirt comes in several sizes and colours, so the stock register is never quite right. Customers buy on
credit and pay in parts. Suppliers give discounts and charge freight, so nobody is sure what a piece really
cost. And the shop's internet connection drops at exactly the wrong moment: when there is a queue at the
counter.

Most billing software is built for supermarkets or for accountants. We wanted to see what it takes to build
something that fits a small shop instead.

## What we built

DukaanOS is a web app designed for the phone the shop owner already has. It covers the day-to-day of the shop:

- **Products with sizes and colours.** Each variant has its own stock, barcode and photo, with filters for
  what is running low or has run out.
- **Stock you can trust.** Stock only changes through a sale, a purchase, a return or an adjustment with a
  written reason, and every change is kept in a history. A nightly check confirms the totals still match
  that history.
- **Purchases from suppliers.** The real cost of each piece includes its share of the discount and the
  freight, and the supplier ledger shows what the shop owes.
- **Bills, credit and part payments.** A bill saves the sale, the stock change and the payment together.
  Customers can pay later or in parts, old dues carry over, and the shop can send a private link to the bill
  on WhatsApp.
- **Returns.** Returned goods first reduce what the customer owes; anything left over is refunded or kept as
  credit, which is used automatically on their next bill.
- **Hindi or English.** The whole interface switches language from the account menu.

## Decisions that matter

**The counter never waits for the internet.** Bills are saved on the phone first and sent to the server by
themselves when the connection comes back. The cashier doesn't need to know whether the shop is online.

**Money records are never edited or deleted.** A posted bill, purchase or payment stays as it was. Mistakes
are corrected with a return, a reversal or a cancellation with a reason, so the history always adds up.

**Staff see only what they need.** Cashiers never see cost prices, and profit figures are for the owner only.

**One shop can never see another's data.** Every table is separated by shop, and the database itself enforces
it, not just the app's code.

**No compliance claims we can't back.** DukaanOS stores the shop's GSTIN with its details, but it does
not claim to be GST-compliant software.

## Where it stands
Catalogue, stock, suppliers, purchases, customers, billing, returns, expenses and staff salaries are built,
along with the dashboard and reports: the day's summary, profit (owner only), stock movement and items customers
asked for that the shop didn't have, with spreadsheet downloads for sales, profit, expenses and dues.

## What this means for your project

If your business has a counter, a stock room or a credit notebook, this is the kind of thinking we bring:
start from how the shop actually works, make the busy moments fast, and keep the numbers honest even when
someone makes a mistake.
