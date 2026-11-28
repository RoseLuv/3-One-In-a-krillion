const ASKED_KEY = "notification-permission-asked";

export const notificationsSupported = () => "Notification" in window;

/**
 * Ask once, when the first favorite is added. Browsers require this to be called
 * directly from a click handler, so call it before any await.
 */
export function askForNotificationsOnce(): void {
  if (!notificationsSupported() || Notification.permission !== "default") return;
  try {
    if (localStorage.getItem(ASKED_KEY)) return;
    localStorage.setItem(ASKED_KEY, "1");
  } catch {
    // Without storage we may ask again on the next visit.
  }
  void Notification.requestPermission();
}
