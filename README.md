# Loan Recovery App - Backend API

## Overview
Node.js/Express backend with Supabase database for the Loan Recovery App.

## Tech Stack
- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: Supabase (PostgreSQL)
- **Auth**: JWT tokens
- **Password**: bcrypt hashing

## Setup

### 1. Create Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new project
2. Note your project URL and API keys

### 2. Configure Environment
```bash
cd backend
cp .env.example .env
```

Edit `.env` with your Supabase credentials:
```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
JWT_SECRET=your_jwt_secret
```

### 3. Create Database Tables
1. Go to Supabase Dashboard → SQL Editor
2. Run `database/schema.sql` to create tables
3. Run `database/seed.sql` to add sample data

### 4. Install & Run
```bash
npm install
npm run dev
```

Server runs on `http://localhost:5000`

## API Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login & get JWT |
| GET | `/api/auth/me` | Get current user |

### Shops (Admin/Financier)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/shops` | Get all shops |
| GET | `/api/shops/:id` | Get single shop |
| POST | `/api/shops` | Create shop (Admin) |
| PUT | `/api/shops/:id` | Update shop |
| DELETE | `/api/shops/:id` | Delete shop (Admin) |
| POST | `/api/shops/:id/assign-qr` | Assign QR |

### Users (Admin only)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/users` | Get all users |
| POST | `/api/users` | Create user |
| PUT | `/api/users/:id` | Update user |
| DELETE | `/api/users/:id` | Delete user |

### Transactions
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/transactions` | Get all (Admin/Financier) |
| GET | `/api/transactions/shop/:shopId` | Get shop transactions |
| POST | `/api/transactions/collection` | Record collection |
| POST | `/api/transactions/payout` | Record payout |
| GET | `/api/transactions/summary/:shopId` | Get summary |

## Demo Credentials

After running seed.sql:
- **Admin**: admin@loanqr.in / admin123
- **Financier**: financier@loanqr.in / demo123
- **Shop Owner**: sharma@shop.com / shop123

## Project Structure
```
backend/
├── database/
│   ├── schema.sql      # Database tables
│   └── seed.sql        # Sample data
├── src/
│   ├── config/
│   │   └── supabase.js # Supabase client
│   ├── middleware/
│   │   └── auth.middleware.js
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── shop.routes.js
│   │   ├── user.routes.js
│   │   └── transaction.routes.js
│   └── index.js        # Server entry
├── .env
├── .env.example
└── package.json
```
