import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ToastNotification } from './components/ToastNotification';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { PublicLayout } from './layouts/PublicLayout';
import { BookingConfirmationPage } from './pages/BookingConfirmationPage';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrganiserDashboardPage } from './pages/OrganiserDashboardPage';
import { RegisterPage } from './pages/RegisterPage';
import { ReserveTripPage } from './pages/ReserveTripPage';

function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route
                path="/trips/:tripId/reserve"
                element={
                  <ProtectedRoute>
                    <ReserveTripPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings/:reservationId/confirmed"
                element={
                  <ProtectedRoute>
                    <BookingConfirmationPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute allowedRoles={['customer']}>
                  <CustomerDashboardPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/my-bookings"
              element={
                <ProtectedRoute>
                  <MyBookingsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/organiser"
              element={
                <ProtectedRoute allowedRoles={['organiser']}>
                  <OrganiserDashboardPage />
                </ProtectedRoute>
              }
            />
          </Routes>
          <ToastNotification />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
