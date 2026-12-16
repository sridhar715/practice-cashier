# Cashier Module (React + Django + MySQL)

A point-of-sale module for a shop counter.

**Features**
- Login (token auth) with two roles: **Cashier** and **Manager** (staff)
- Billing screen: search / barcode scan, cart, GST, discount, Cash / UPI / Card, change calculation
- Stock is reduced automatically (with row locking, so two counters cannot oversell)
- Printable receipt, unique invoice numbers (`INV-20250131-00012`)
- Shift & cash drawer: open with float, close with counted cash, shows short / over
- Sales history with search, manager can void a bill (stock goes back)
- Products & categories (manager adds / edits), low-stock list
- Day summary: sales, GST, discounts, payment split, best sellers

```
cashier-project/
├── backend/    Django + Django REST Framework
├── frontend/   React (Vite), plain CSS
└── database/   create_database.sql
```

## 1. Database (MySQL)

```sql
CREATE DATABASE cashier_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```
(or run `database/create_database.sql`)

## 2. Backend

```bash
cd backend
python -m venv venv
# Windows:  venv\Scripts\activate        Linux/Mac:  source venv/bin/activate
pip install -r requirements.txt

cp .env.example .env        # Windows: copy .env.example .env
# open .env and put your MySQL user / password

python manage.py migrate
python manage.py seed_demo  # demo users + 16 sample products
python manage.py runserver  # http://127.0.0.1:8000
```

Demo logins (change them before real use):

| Role    | Username | Password     |
|---------|----------|--------------|
| Manager | admin    | admin123     |
| Cashier | cashier  | cashier123   |

Django admin: http://127.0.0.1:8000/admin/ (manager login).
New users: `python manage.py createsuperuser`, or add a user in the admin
(tick **Staff status** only for managers).

Run tests: `DB_ENGINE=sqlite python manage.py test`

## 3. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```
Vite forwards `/api` to Django on port 8000, so no extra setup is needed in development.
Production: `npm run build`, serve `dist/`, and set `VITE_API_URL` (see `.env.example`).
Set `VITE_STORE_NAME` to show your shop name on screen and receipt.

## Vercel deployment

The repository is configured to deploy the React frontend and Django API as one Vercel project.
Import the repository in Vercel and keep the project root as this repository root.

Add these Vercel Environment Variables:

| Variable | Example / purpose |
|---|---|
| `DJANGO_SECRET_KEY` | A long random secret |
| `DJANGO_DEBUG` | `0` |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1,.vercel.app` |
| `CORS_ALLOWED_ORIGINS` | `https://your-project.vercel.app` |
| `DB_ENGINE` | `mysql` |
| `DB_NAME` | External MySQL database name |
| `DB_USER` | External MySQL user |
| `DB_PASSWORD` | External MySQL password |
| `DB_HOST` | Public external MySQL host |
| `DB_PORT` | `3306` |

Local MySQL is not reachable from Vercel. Use an external MySQL provider that allows connections
from Vercel. Run migrations against that database before the first deployment:

```bash
cd backend
DB_ENGINE=mysql DB_NAME=... DB_USER=... DB_PASSWORD=... DB_HOST=... DB_PORT=3306 python manage.py migrate
DB_ENGINE=mysql DB_NAME=... DB_USER=... DB_PASSWORD=... DB_HOST=... DB_PORT=3306 python manage.py seed_demo
```

## How a day works

1. Cashier signs in -> **Shift & cash** -> *Open shift* with the opening cash.
2. **Billing** -> add items -> choose payment -> *Charge* -> print receipt.
3. End of day: **Shift & cash** -> *Close shift* with the cash counted. It shows whether the drawer is short or over.
4. Manager checks **Day summary** and **Sales**.

## Money rules (edit `backend/cashier/services.py` to change)
- Product price is **excluding GST**. Line GST = line amount x GST %.
- Total = subtotal + GST - discount. The server recalculates everything, so the browser cannot fake prices.
- Cash that should be in the drawer = opening cash + cash sales of the shift (voided bills excluded).

## API (under `/api/`, header `Authorization: Token <token>`)

| Method | URL | Notes |
|---|---|---|
| POST | `auth/login/` | `{username, password}` -> token |
| POST | `auth/logout/` | |
| GET/POST/PATCH/DELETE | `products/` | `?search=&category=&active=1`; writes = manager only |
| GET/POST | `categories/`, `customers/` | |
| GET | `shifts/current/` | open shift of the logged-in cashier, or empty |
| POST | `shifts/open/` | `{opening_cash}` |
| POST | `shifts/{id}/close/` | `{closing_cash, note}` |
| GET | `sales/` | `?from=YYYY-MM-DD&to=&search=` (default: today) |
| POST | `sales/` | `{items:[{product,quantity}], discount, payment_method, amount_paid, customer_phone, customer_name}` |
| POST | `sales/{id}/void/` | manager only, `{reason}` |
| GET | `reports/summary/` | `?date=YYYY-MM-DD` |

## Troubleshooting
- **Access denied for user** -> wrong `DB_USER` / `DB_PASSWORD` in `backend/.env`.
- **Unknown database 'cashier_db'** -> create the database first (step 1).
- **"Cannot reach the server"** in the browser -> start `python manage.py runserver`.
- Prefer the C driver? `pip install mysqlclient` is picked up automatically.
