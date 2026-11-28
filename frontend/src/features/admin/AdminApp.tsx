import { Navigate, Route, Routes } from "react-router-dom";
import { AdminEventList } from "./AdminEventList";
import { AuthProvider, RequireAuth } from "./auth";
import { EventWizard } from "./EventWizard";
import { Login } from "./Login";

export default function AdminApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route element={<RequireAuth />}>
          <Route index element={<AdminEventList />} />
          <Route path="events/:id" element={<EventWizard />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AuthProvider>
  );
}
