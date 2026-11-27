# KaveriERP – Integrated ERP System for Traditional Food Manufacturing

**Kaveri Traditional Foods | Enterprise Resource Planning System**

KaveriERP is a role-based Enterprise Resource Planning (ERP) system designed for a small-scale traditional snacks manufacturing business. It integrates purchasing, inventory management, production planning, sales order processing, GST invoicing, payments, batch costing, and business reporting into a centralized platform.

The system aims to reduce manual record-keeping, improve operational visibility, maintain accurate stock records, and support better business decisions.

---

## 1. Project Overview

In a typical small-scale manufacturing business, sales orders, raw material purchases, production details, stock records, invoices, and payments may be maintained separately.

KaveriERP connects these operations through a single system.

The application supports the complete business workflow:

1. Salesmen create customer orders.
2. Administrators review and approve orders.
3. Approved orders are converted into GST invoices.
4. Production supervisors manage production batches and material consumption.
5. Inventory is updated based on purchases, production, and dispatch.
6. Payments and outstanding balances are recorded.
7. Owners and accountants monitor business performance through reports.

## 2. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, Django |
| API | Django REST Framework |
| Database | PostgreSQL 16 |
| Database Containerization | Docker |
| API Communication | REST API |
| Development Environment | Windows |

## 3. System Architecture

The application follows a frontend–backend architecture.

```text
          USERS
            |
            v
     React + TypeScript
       (Frontend)
            |
            | REST API
            v
      Django Backend
            |
            v
    Django REST Framework
            |
            v
       PostgreSQL
       (Database)
            |
            v
    Business Data Storage
```

**Frontend:** Provides the user interface for salesmen, administrators, production supervisors, and owners.

**Backend:** Handles business logic, authentication, order processing, production operations, inventory updates, costing, and reporting.

**Database:** Stores users, products, customers, purchases, production records, stock movements, invoices, payments, and related business information.

**Docker:** Runs the PostgreSQL database in an isolated container.

## 4. Main Modules and Features

### 4.1 User Authentication and Role-Based Access

The system provides separate access based on user roles.

- Salesman – Creates and submits customer orders.
- Admin – Manages orders, purchases, invoices, dispatches, and payments.
- Production Supervisor – Manages BOMs, production runs, material consumption, and batch costing.
- Owner/Accountant – Monitors business performance and accesses reports.

### 4.2 Master Data Management

The system maintains essential business information, including:

- Products and product details.
- Customers and customer locations.
- Raw materials and packaging materials.
- Suppliers.
- Bill of Materials (BOM).
- Product selling prices and material costs.

### 4.3 Purchase Management

The purchase module records raw material purchases and updates inventory.

For example, a purchase of 60 kg of flour at ₹45 per kg increases the flour stock and updates its weighted-average valuation.

### 4.4 Inventory Management

The inventory module tracks raw materials, packaging materials, and finished goods.

It supports:

- Raw material stock summaries.
- Finished goods stock summaries.
- Stock movement tracking.
- Purchase and production-related stock updates.
- Dispatch-related stock deductions.
- Weighted-average material valuation.

### 4.5 Production Management

The production supervisor manages production using predefined Bills of Materials.

A production run records:

- Product and BOM details.
- Planned material requirements.
- Actual material consumption.
- Good production output.
- Damaged packaging.
- Carton usage.
- Labour and utility overheads.

The system compares planned and actual production values to identify deviations.

### 4.6 Sales Order Management

Salesmen can create customer orders through their accounts.

The administrator can review submitted orders, approve them, generate invoices, and process dispatches.

The system also checks finished-goods availability before dispatch.

### 4.7 GST Invoicing

The system supports GST invoice generation based on the customer's location.

- Intra-state transactions: CGST and SGST.
- Inter-state transactions: IGST.

Invoice details include taxable value, applicable taxes, invoice total, and payment status.

### 4.8 Payment Management

The admin can record customer payments against invoices.

The system tracks:

- Invoice amount.
- Amount collected.
- Outstanding balance.
- Payment method.
- Payment reference.
- Payment status.

### 4.9 Production Batch Costing

The costing module calculates the production cost using:

- Raw material cost.
- Packaging material cost.
- Labour cost.
- Gas and electricity expenses.

It provides total batch cost, cost per good packet, selling price, and gross margin.

### 4.10 Reports and Exports

The Owner/Accountant can access reports such as:

1. Sales Register.
2. Customer-wise Sales.
3. Product-wise Sales.
4. GST Summary.
5. Purchase Register.
6. Raw Material Stock Summary.
7. Finished Goods Stock Summary.
8. Stock Movement Ledger.
9. Production and Variance Report.
10. Cost-Per-Packet Report.
11. Collections and Outstanding.
12. Production Material Consumption.

The available report actions include printing and supported export formats such as CSV, Excel, and PDF.

---

## 5. Benchmark Demonstration Workflow

The following sample scenario demonstrates how different ERP modules work together.

**Business:** Kaveri Traditional Foods  
**Product:** Murukku 200 g

### Step 1 – Purchase Entry

Record a purchase of 60 kg of flour at ₹45 per kg.

- Opening flour stock: 100 kg
- Purchased quantity: 60 kg
- Purchase value: ₹2,700
- Stock after purchase: 160 kg

The weighted-average cost is updated based on the existing stock valuation and the new purchase.

### Step 2 – Production

The predefined BOM for one production batch of 200 packets contains:

| Material | Planned Quantity |
|---|---:|
| Flour | 40 kg |
| Cooking Oil | 10 L |
| Salt/Spice Mix | 1.2 kg |
| 200 g Pouches | 200 |
| Cartons | 10 |

A production run is created with reference:

`PR-2026-0001`

The recorded production details are:

- Flour consumed: 40 kg
- Cooking oil entered: 10.5 L
- Spice mix consumed: 1.2 kg
- Good packets produced: 188
- Damaged pouches: 6
- Cartons used: 9
- Labour cost: ₹1,200
- Gas and electricity cost: ₹600

The production report records 188 good packets against the expected output of 200 packets, resulting in a yield variance of -6%.

### Step 3 – Sales Order from Salesman A

Salesman A creates an order for Retailer A in Tamil Nadu.

- Product: Murukku 200 g
- Quantity: 150 packets
- Selling price: ₹50 per packet
- Taxable value: ₹7,500

### Step 4 – Admin Approval and Invoice

The administrator reviews and approves the submitted order.

The system generates invoice:

`INV/2026-27/0001`

As the transaction is within Tamil Nadu, CGST and SGST are applied.

| Description | Amount |
|---|---:|
| Taxable Value | ₹7,500 |
| CGST (2.5%) | ₹187.50 |
| SGST (2.5%) | ₹187.50 |
| Total Invoice Value | ₹7,875 |

### Step 5 – Dispatch

The finished-goods stock before dispatch is:

- Opening finished goods: 50 packets
- Production output: 188 packets
- Total available: 238 packets

After dispatching 150 packets to Retailer A, the expected remaining finished-goods stock is 88 packets.

### Step 6 – Stock Availability Validation

Salesman B submits an order for 120 packets for Distributor B in Karnataka.

The available stock is 88 packets.

The system identifies a shortage of 32 packets, demonstrating stock availability validation.

### Step 7 – Payment Recording

The administrator records a payment of ₹4,000 against Retailer A's invoice.

- Invoice amount: ₹7,875
- Amount received: ₹4,000
- Outstanding amount: ₹3,875
- Payment method: NEFT
- Reference: `NEFT-RETA-001`

The invoice is displayed as partially paid.

### Step 8 – Reports and Costing

The owner/accountant reviews the reports generated from the recorded transactions.

The demonstrated batch costing report contains:

| Cost Component | Amount |
|---|---:|
| Raw Material Cost | ₹3,365 |
| Packaging Cost | ₹620 |
| Labour Cost | ₹1,200 |
| Gas/Power Cost | ₹600 |
| Total Batch Cost | ₹5,785 |

- Good packets: 188
- Cost per packet: approximately ₹30.77
- Selling price: ₹50
- Gross margin: 38.46%

The reports provide an overview of sales, inventory, production, GST, collections, and manufacturing costs.

---

## 6. Project Directory Structure

The project is organized into separate frontend and backend directories.

```text
KaveriERP/
│
├── backend/
│   ├── manage.py
│   ├── apps/
│   │   ├── accounts/
│   │   ├── inventory/
│   │   ├── sales/
│   │   ├── production/
│   │   ├── purchasing/
│   │   └── ...
│   └── ...
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
│
├── .venv/
├── docker-compose.yml
├── .env
└── README.md
```

*Note: The directory structure above shows the main project organization. Refer to the actual project files for the complete application structure.*

---

## 7. Prerequisites

Install the following before running the project:

- Python 3.12
- Node.js and npm
- Docker Desktop
- Git

Ensure Docker Desktop is running before starting the database.

## 8. Installation and Setup

### Step 1 – Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd KaveriERP
```

If you already have the project locally, open PowerShell and navigate to:

```powershell
cd D:\KaveriERP
```

### Step 2 – Start PostgreSQL

Only the PostgreSQL database service is required in Docker.

```powershell
docker compose up -d db
```

Verify that the database container is running:

```powershell
docker ps
```

The KaveriERP PostgreSQL database uses host port `5433`.

### Step 3 – Set Up the Python Environment

Create the virtual environment if it does not already exist:

```powershell
python -m venv .venv
```

Activate it:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install backend dependencies:

```powershell
pip install -r backend\requirements.txt
```

Configure the required database and Django environment variables using the provided environment template or project configuration.

Do not commit passwords, secret keys, or private environment files to GitHub.

### Step 4 – Run Database Migrations

```powershell
python .\backend\manage.py migrate
```

Check the backend configuration:

```powershell
python .\backend\manage.py check
```

### Step 5 – Start the Django Backend

```powershell
python .\backend\manage.py runserver 127.0.0.1:8000
```

Backend address:

`http://127.0.0.1:8000/`

### Step 6 – Start the React Frontend

Open another PowerShell terminal:

```powershell
cd D:\KaveriERP\frontend
```

Install frontend dependencies:

```powershell
npm install
```

Start the frontend:

```powershell
npm run dev
```

Open the Vite URL displayed in the terminal. In the demonstrated local setup, it was:

`http://localhost:3003/`

The frontend port may differ if the configured port is unavailable.

---

## 9. Demonstration Login Credentials

The following benchmark accounts were configured for the local demonstration.

| Role | Username | Password |
|---|---|---|
| Administrator | `admin` | `kaveri@2026` |
| Salesman A | `salesman_a` | `kaveri@2026` |
| Salesman B | `salesman_b` | `kaveri@2026` |
| Production Supervisor | `supervisor` | `kaveri@2026` |
| Owner/Accountant | `owner` | `kaveri@2026` |

Additional salesman accounts are available:

` sales man_3 ` through ` sales man_10 `

Use the exact usernames configured in the database, without spaces.

**Security note:** These are demonstration credentials only. Change the passwords and use secure environment configuration before deploying the application publicly. Never publish production credentials in a public repository.

---

## 10. Testing and Validation

The following development checks were performed during implementation:

- Django system check completed successfully.
- PostgreSQL database connectivity was verified.
- Database migrations were executed.
- Frontend production build completed successfully.
- Frontend-to-backend API communication was tested.
- Role-based login was tested.
- Purchase and inventory updates were demonstrated.
- Production posting and finished-goods updates were demonstrated.
- Sales order approval and GST invoice generation were demonstrated.
- Stock shortage validation was demonstrated.
- Customer payment recording was demonstrated.
- Batch costing and business reports were reviewed.

---

## 11. Future Enhancements

Possible future improvements include:

- Deployment to a cloud hosting platform.
- More manufacturing product categories and configurable BOMs.
- Advanced demand forecasting.
- Mobile-friendly progressive web application.
- Automated low-stock notifications.
- More detailed financial and accounting integrations.
- Enhanced audit trails and operational analytics.

---

## 12. Conclusion

KaveriERP demonstrates how an integrated ERP system can connect purchasing, inventory, manufacturing, sales, GST invoicing, payments, costing, and reporting within a traditional food manufacturing business.

By centralizing business operations and providing role-based access, the system helps reduce manual work, improve stock visibility, monitor production performance, and support informed business decisions.

**Developed as an ERP prototype for Kaveri Traditional Foods.**