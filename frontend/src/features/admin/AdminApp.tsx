import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { AdminEventList } from "./AdminEventList";
import { AuthProvider, RequireAuth } from "./auth";
import { EventWizard } from "./EventWizard";
import { Login } from "./Login";

/** Switching events must not carry one event's form state into another. */
function WizardRoute() {
  const { id } = useParams();
  return <EventWizard key={id} />;
}

export default function AdminApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route element={<RequireAuth />}>
          <Route index element={<AdminEventList />} />
          <Route path="events/:id" element={<WizardRoute />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AuthProvider>
  );
}
