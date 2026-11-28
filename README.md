\# RouteLock – Real-Time Bus Seat Reservation System



RouteLock is a full-stack bus seat reservation application designed to prevent double booking, manage temporary seat holds, and maintain accurate seat availability under concurrent requests.



\## Features



\### Customer

\- Secure registration and login

\- Browse available bus trips

\- Real-time seat availability

\- Interactive numbered-seat selection

\- Temporary seat reservation with a 120-second countdown

\- Booking confirmation

\- Booking cancellation

\- Personal booking history



\### Organiser

\- Secure organiser authentication

\- Create and manage trip inventory through trip creation

\- Configure routes, departure times, fares and seat capacity

\- Monitor available, held and confirmed seat counts



\## Technology Stack



| Layer | Technology |

|---|---|

| Frontend | React, Vite |

| Backend | Python, FastAPI |

| Database | Neon PostgreSQL |

| ORM | SQLAlchemy |

| Authentication | JWT |

| Password Security | Argon2 |

| API Communication | Axios |

| Icons | Lucide React |

| Testing | Pytest |

| Version Control | Git |



\## System Architecture



```text

Customer / Organiser

&#x20;        |

&#x20;   React Frontend

&#x20;        |

&#x20;    REST API

&#x20;        |

&#x20;  FastAPI Backend

&#x20;        |

&#x20;    SQLAlchemy

&#x20;        |

&#x20;  Neon PostgreSQL

```



\## Database Design



The application uses five main database tables:



\- `users` – Customer and organiser accounts.

\- `trips` – Trip details and seat inventory.

\- `reservations` – Booking information and reservation status.

\- `idempotency\_records` – Duplicate confirmation protection.

\- `seat\_assignments` – Individual numbered-seat assignments.



\## Reservation Lifecycle



```text

Available Seat

&#x20;     |

&#x20;     v

&#x20;    HELD

&#x20;     |

&#x20;     +------> CONFIRMED

&#x20;     |             |

&#x20;     |             v

&#x20;     +------> CANCELLED

&#x20;     |

&#x20;     +------> EXPIRED

```



Cancelled and expired reservations release their seats back into available inventory.



\## Core Engineering Guarantees



| Guarantee | Implementation |

|---|---|

| G1 – No Overselling | PostgreSQL transaction row locks and database constraints |

| G2 – Hold Expiration | Database timestamps and automatic expiration reconciliation |

| G3 – Idempotency | User-scoped idempotency keys and stored responses |

| G4 – Ownership Validation | Server-side authentication and reservation ownership checks |

| G5 – Inventory Reconciliation | Consistent tracking of available, held and confirmed seats |



Individual seat assignments are additionally protected by a unique active-seat database index.



\## Project Structure



```text

RouteLock/

├── backend/

│   ├── app/

│   │   ├── main.py

│   │   ├── database.py

│   │   ├── models.py

│   │   ├── schemas.py

│   │   ├── auth.py

│   │   ├── booking.py

│   │   └── seats.py

│   ├── tests/

│   │   ├── conftest.py

│   │   ├── test\_guarantees.py

│   │   └── test\_numbered\_seats.py

│   ├── .env.example

│   ├── pytest.ini

│   └── requirements.txt

├── frontend/

│   ├── public/

│   ├── src/

│   ├── .env.example

│   ├── package.json

│   └── vite.config.js

├── .gitignore

├── PROMPTS.md

└── README.md

```



\## Local Installation



\### Prerequisites



\- Python 3.12

\- Node.js and npm

\- PostgreSQL or Neon PostgreSQL account

\- Git



\### 1. Backend Setup



Open a terminal inside the project directory.



```powershell

cd backend

python -m venv venv

.\\venv\\Scripts\\python.exe -m pip install -r requirements.txt

Copy-Item .env.example .env

```



Configure the backend `.env` file:



```env

DATABASE\_URL=your\_postgresql\_connection\_string

JWT\_SECRET=your\_secure\_random\_secret

HOLD\_TTL\_SECONDS=120

```



Start the backend:



```powershell

.\\venv\\Scripts\\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

```



Backend: http://localhost:8000



API Documentation: http://localhost:8000/docs



Health Check: http://localhost:8000/health



\### 2. Frontend Setup



Open a separate terminal inside the project directory.



```powershell

cd frontend

npm.cmd install

Copy-Item .env.example .env

```



Configure the frontend environment using the variables provided in `.env.example` and point the API URL to the local backend.



```powershell

npm.cmd run dev

```



Frontend: http://localhost:5173



\## Automated Testing



The application includes PostgreSQL integration tests using an isolated test schema.



Run the tests from the backend directory:



```powershell

.\\venv\\Scripts\\python.exe -m pytest -v

```



\### Verified Test Results



| Test | Result |

|---|---|

| Authentication and trip creation | PASS |

| Concurrent overselling prevention | PASS |

| Automatic hold expiration | PASS |

| Idempotent confirmation | PASS |

| Reservation ownership validation | PASS |

| Inventory reconciliation | PASS |

| Concurrent same-seat requests | PASS |

| Out-of-range seat validation | PASS |

| Invalid zero seat validation | PASS |

| Duplicate seat selection validation | PASS |

| Confirmation, cancellation and rebooking | PASS |

| Exact seat expiration | PASS |

| Database-level duplicate seat prevention | PASS |



Latest verified test run:



```text

13 passed, 2 warnings in 104.29s

```



All 13 automated tests passed. The two warnings are dependency deprecation warnings.



\## Security Features



\- Argon2 password hashing

\- JWT-based authentication

\- Role-based access control

\- Server-side reservation ownership validation

\- Database-level seat uniqueness

\- Transactional inventory updates

\- Environment-based secret management

\- Isolated database testing



\## Deployment



Planned deployment platforms:



\- Frontend: Vercel

\- Backend: Render

\- Database: Neon PostgreSQL



Live application URL will be added after deployment.



\## AI-Assisted Development
 ## Live Deployment

- **Live Website:** https://route-lock-dusky.vercel.app/
- **Backend API:** https://routelock-x8of.onrender.com
- **API Documentation:** https://routelock-x8of.onrender.com/docs
- **Health Check:** https://routelock-x8of.onrender.com/health

### Deployment Status

- Frontend: Vercel
- Backend: Render
- Database: Neon PostgreSQL
- Automated Tests: 13/13 passed
- Live Application Testing: Successful

**Note:** The Render free instance may take 50 seconds or more to respond after inactivity.


AI tools were used to assist with implementation, debugging, testing and documentation.



Actual prompts, technical issues and corrections are recorded in \[PROMPTS.md](PROMPTS.md).



\## Future Improvements



\- Payment gateway integration

\- Downloadable booking tickets

\- Email booking notifications

\- Improved organiser analytics



\## Conclusion



RouteLock demonstrates a reliable reservation system that handles concurrent booking requests, temporary seat holds, idempotent confirmations and accurate seat inventory using PostgreSQL transactions and database constraints.

