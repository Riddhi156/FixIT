# FixIT - AI-Powered Home Service Marketplace 🛠️✨

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?logo=typescript&logoColor=white)]()
[![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)]()
[![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)]()
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?logo=postgresql&logoColor=white)]()

FixIT is a comprehensive, AI-powered home repair and maintenance marketplace platform. It intelligently bridges the gap between customers facing household issues and certified technicians equipped to solve them. By leveraging Generative AI, FixIT offers instant diagnostics, repair quotes, and even step-by-step DIY guidance. 

## 🌟 Key Features

### 👤 Client Portal
- **AI-Powered Diagnostics:** Upload a photo or describe the issue to instantly receive AI-generated root cause analysis, severity assessment, and an estimated repair quote (powered by Groq/Gemini).
- **Home Health & IoT Integration:** Keep track of household appliances and monitor simulated IoT sensor telemetry (leaks, power surges).
- **Seamless Booking:** Find available professionals and book repairs seamlessly.
- **Real-Time Tracking:** Track technicians' dispatch and live location on a map.
- **Multi-Language Support:** Fully localized application supporting English, Hindi, Marathi, Tamil, and Telugu (i18n).
- **Dynamic Theming:** Premium dark and light mode support across the app.

### 👷 Technician Portal (Pro Console)
- **Job Dispatching:** Receive new booking dispatches based on availability.
- **Analytics Dashboard:** Track daily/weekly/monthly earnings visually.
- **Profile Management:** Manage service area, schedule, and professional skills.
- **Status Updates:** Mark jobs as accepted, en-route, arrived, or complete.

## 📸 Screenshots

<div align="center">
  <img src="./frontend/public/Technician_repairing_wall-mounted_AC_in_living_room_1_2K_202607221418.jpg" alt="Technician Dashboard" width="48%">
  <img src="./frontend/public/Carpenter_crafting_wooden_cabinet_2K_202607212258.jpeg" alt="Carpenter Profile" width="48%">
  <br>
  <em>(Replace these with actual application screenshots in the future)</em>
</div>

## 🛠️ Technology Stack

**Frontend:**
- React 19 + Vite
- TypeScript
- Tailwind CSS v4 + Framer Motion
- Zustand (State Management)
- i18next (Localization)
- React Leaflet (Mapping)
- Recharts (Data Visualization)

**Backend:**
- Node.js + Express
- TypeScript
- PostgreSQL (with embedded support for local dev)
- Socket.io (Real-time events)
- Gemini & Groq SDKs (AI integrations)

## 🚀 Getting Started

### Prerequisites
- Node.js (v20+)
- npm or yarn

### 1. Clone the repository
```bash
git clone https://github.com/your-username/fixit.git
cd fixit
```

### 2. Backend Setup
```bash
cd backend
npm install
```
Configure environment variables. Copy `.env.example` to `.env` and fill in your keys:
```env
DATABASE_URL=postgresql://fixit:fixit@localhost:5432/fixit
JWT_SECRET=your_jwt_secret
API_PORT=5000
GROQ_API_KEY=your_groq_key
GOOGLE_API_KEY=your_gemini_key
```
Initialize the database and start the backend:
```bash
# Starts local embedded postgres
npm run dev:db 

# In a new terminal, run migrations
npm run db:migrate

# Start the dev server
npm run dev
```

### 3. Frontend Setup
Open a new terminal window:
```bash
cd frontend
npm install
```
Start the frontend application:
```bash
npm run dev
```
The application will run on `http://localhost:5173`.

## 📖 Architecture & Workflow

For a detailed breakdown of the internal workings, API tracks (Sandbox vs. Marketplace), and system interactions, please refer to our [Functionality and Workflow Documentation](FUNCTIONALITY_AND_WORKFLOW.md).

## 🤝 Contributing

Contributions are always welcome! 
1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License. - see the LICENSE file for details.
