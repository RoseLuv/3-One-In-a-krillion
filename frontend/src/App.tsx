import { lazy, Suspense } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { Loading } from "./components/ui";
import { MyFavorites } from "./features/favorites/MyFavorites";
import { Toasts } from "./features/notify/Toasts";
import { useUpcomingNotifier } from "./features/notify/useUpcomingNotifier";
import { RoomList } from "./features/rooms/RoomList";
import { EventSchedule } from "./features/schedule/EventSchedule";
import { EventPage } from "./routes/EventPage";
import { HomePage } from "./routes/HomePage";
import { EventIndex, MapTab, RoomPage } from "./routes/tabs";

// Participants never need the organiser code.
const AdminApp = lazy(() => import("./features/admin/AdminApp"));

function NotFound() {
  return (
    <main className="p-8 text-center">
      <p className="mb-2">Page not found.</p>
      <Link to="/" className="text-indigo-700 hover:underline">
        All events
      </Link>
    </main>
  );
}

export default function App() {
  useUpcomingNotifier();
  return (
    <>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/e/:slug" element={<EventPage />}>
            <Route index element={<EventIndex />} />
            <Route path="map" element={<MapTab />} />
            <Route path="schedule" element={<EventSchedule />} />
            <Route path="rooms" element={<RoomList />} />
            <Route path="rooms/:code" element={<RoomPage />} />
            <Route path="favorites" element={<MyFavorites />} />
          </Route>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Toasts />
    </>
  );
}
