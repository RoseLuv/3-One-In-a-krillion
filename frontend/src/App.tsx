import { lazy, Suspense } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { Loading } from "./components/ui";
import { MyFavorites } from "./features/favorites/MyFavorites";
import { EventHome } from "./features/home/EventHome";
import { MaterialsPage } from "./features/materials/MaterialList";
import { Toasts } from "./features/notify/Toasts";
import { useUpcomingNotifier } from "./features/notify/useUpcomingNotifier";
import { RoomList } from "./features/rooms/RoomList";
import { EventSchedule } from "./features/schedule/EventSchedule";
import { SessionPage } from "./features/schedule/SessionPage";
import { useI18n } from "./lib/i18n";
import { usePageMeta } from "./lib/pageMeta";
import { EventPage } from "./routes/EventPage";
import { HomePage } from "./routes/HomePage";
import { MapTab, RoomPage } from "./routes/tabs";

// Participants never need the organiser code.
const AdminApp = lazy(() => import("./features/admin/AdminApp"));

function NotFound() {
  const { t } = useI18n();
  usePageMeta({ title: t("notFound.body"), noIndex: true });
  // A mistyped address inside an event must not lead to the other events.
  const inEvent = useLocation().pathname.startsWith("/e/");
  return (
    <main className="p-8 text-center">
      <p className="mb-3">{t("notFound.body")}</p>
      {!inEvent && (
        <Link to="/" className="btn-outline">
          {t("common.allEvents")}
        </Link>
      )}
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
            <Route index element={<EventHome />} />
            <Route path="map" element={<MapTab />} />
            <Route path="schedule" element={<EventSchedule />} />
            <Route path="sessions/:id" element={<SessionPage />} />
            <Route path="materials" element={<MaterialsPage />} />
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
