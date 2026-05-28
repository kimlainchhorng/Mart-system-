# Wint Mart POS + Inventory System

Web-based starter system for Wint Mart with cashier POS, barcode checkout, inventory, employees, suppliers, payments, offline sale queueing, receipt printing, settings, and reports.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3000`.

## Database

The app includes a PostgreSQL-ready Prisma schema in `prisma/schema.prisma`.

```bash
copy .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

Update `DATABASE_URL` in `.env` before running migrations.

## Current V1 Features

- POS checkout with barcode/SKU entry, product search, cart quantity controls, discounts, cash received, change, QR manual payment, and receipt print layout.
- USD + KHR totals using the configurable exchange-rate model.
- Offline queue using IndexedDB for basic local sale capture and sync simulation.
- Inventory dashboard with suppliers, cost/price fields, low-stock alerts, and movement history.
- Employee role view with cashier, manager, owner/admin, and inventory staff examples.
- Reports for daily sales, cashier shift totals, payment mix, and role-gated margin visibility.

## Payment Path

QR payment is provider-ready but manual in v1. After Wint Mart receives ABA PayWay or KHQR gateway credentials, add a payment adapter that creates dynamic QR codes and confirms payments through webhook or polling before marking the sale paid.
