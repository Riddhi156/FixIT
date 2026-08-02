import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";

import Home from "./pages/Home";
import NotFound from "./pages/NotFound";

import ClientDashboard from "./pages/client/Dashboard";
import ClientDiagnose from "./pages/client/Diagnose";
import ClientBooking from "./pages/client/Booking";
import ClientHomeHealth from "./pages/client/HomeHealth";
import ClientProfile from "./pages/client/Profile";
import ClientSettings from "./pages/client/Settings";
import Installations from "./pages/client/Installations";
import InstallationBooking from "./pages/client/InstallationBooking";

import TechnicianDashboard from "./pages/technician/TechnicianDashboard";
import TechnicianProfile from "./pages/technician/TechnicianProfile";
import TechnicianSettings from "./pages/technician/TechnicianSettings";
import AvailableJobs from "./pages/technician/AvailableJobs";
import JobExecution from "./pages/technician/JobExecution";

function App() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
      >
        <Routes location={location}>
          <Route path="/" element={<Home />} />

          {/* Client Portal */}
          <Route path="/client/dashboard" element={<ClientDashboard />} />
          <Route path="/client/diagnose" element={<ClientDiagnose />} />
          <Route path="/client/installations" element={<Installations />} />
          <Route path="/client/installation-booking" element={<InstallationBooking />} />
          <Route path="/client/booking" element={<ClientBooking />} />
          <Route path="/client/home-health" element={<ClientHomeHealth />} />
          <Route path="/client/profile" element={<ClientProfile />} />
          <Route path="/client/settings" element={<ClientSettings />} />

          {/* Technician Portal */}
          <Route path="/technician/dashboard" element={<TechnicianDashboard />} />
          <Route path="/technician/available-jobs" element={<AvailableJobs />} />
          <Route path="/technician/profile" element={<TechnicianProfile />} />
          <Route path="/technician/settings" element={<TechnicianSettings />} />
          <Route path="/technician/job-execution" element={<JobExecution />} />

          {/* Legacy path redirects */}
          <Route path="/dashboard" element={<Navigate to="/client/dashboard" replace />} />
          <Route path="/diagnose" element={<Navigate to="/client/diagnose" replace />} />
          <Route path="/installations" element={<Navigate to="/client/installations" replace />} />
          <Route path="/installation-booking" element={<Navigate to="/client/installation-booking" replace />} />
          <Route path="/booking" element={<Navigate to="/client/booking" replace />} />
          <Route path="/home-health" element={<Navigate to="/client/home-health" replace />} />
          <Route path="/profile" element={<Navigate to="/client/profile" replace />} />
          <Route path="/settings" element={<Navigate to="/client/settings" replace />} />
          <Route path="/pro-dashboard" element={<Navigate to="/technician/dashboard" replace />} />
          <Route path="/job-execution" element={<Navigate to="/technician/job-execution" replace />} />

          {/* Fallback */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export default App;
