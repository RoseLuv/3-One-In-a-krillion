// Participant-facing strings in English and Slovak.
//
// Only the participant experience is translated: the organiser area is used by a
// handful of people who already work with the app in English.
import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { setTimeLocale } from "./time";

export const LOCALES = ["en", "sk"] as const;
export type Locale = (typeof LOCALES)[number];

/** BCP-47 tags for Intl. The interface language picks how dates are written. */
const INTL_LOCALE: Record<Locale, string> = { en: "en-GB", sk: "sk-SK" };

/** The name of each language in that language, for the switcher. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", sk: "Slovenčina" };

export type Vars = Record<string, string | number>;

const en = {
  "common.allEvents": "All events",
  "common.close": "Close",
  "common.copied": "Copied",
  "common.copyLink": "Copy link",
  "common.download": "Download",
  "common.dismiss": "Dismiss",
  "common.ended": "Ended",
  "common.language": "Language",
  "common.later": "Later",
  "common.live": "Live",
  "common.liveNow": "Live now",
  "common.loading": "Loading…",
  "common.next": "Next",
  "common.offline": "You are offline. Showing the last loaded version.",
  "common.now": "Now",
  "common.refreshFailed": "Could not refresh. Retrying…",
  "common.share": "Share event",
  "common.showOnMap": "Show on map",
  "common.viewRoom": "View room",

  "nav.event": "Event",
  "nav.favorites": "Favorites",
  "nav.map": "Map",
  "nav.rooms": "Rooms",
  "nav.schedule": "Schedule",

  "home.organiser": "Organiser area",
  "home.today": "Today",
  "home.empty": "No events are published yet.",
  "home.description": "Live schedule, rooms and floor plans for published events.",

  "notFound.body": "Page not found.",

  "schedule.day": "Day",
  "schedule.filterRoom": "Filter by room",
  "schedule.filterTrack": "Filter by track",
  "schedule.allRooms": "All rooms",
  "schedule.allTracks": "All tracks",
  "schedule.happeningNow": "Happening now",
  "schedule.list": "List",
  "schedule.timeline": "Rooms timeline",
  "schedule.nothingNow": "Nothing is happening right now.",
  "schedule.notPublished": "The schedule is not published yet.",
  "schedule.noMatch": "No sessions match.",
  "schedule.nowMarker": "NOW · {time}",
  "schedule.timesIn": "times shown in {zone} (event time)",
  "schedule.endTba": "end TBA",
  "schedule.endTimeTba": "end time TBA",
  "schedule.roomTba": "Room to be announced",
  "schedule.addToCalendar": "Add to calendar:",
  "schedule.downloadIcs": "Download .ics",
  "schedule.googleCalendar": "Google Calendar",
  "schedule.inMinutes": "In {count} min",
  "schedule.savedSession": "Saved session",
  "schedule.followedRoom": "Included because you follow this room.",

  "rooms.search": "Search rooms",
  "rooms.searchPlaceholder": "Find a room by name or code",
  "rooms.empty": "No rooms have been added yet.",
  "rooms.noMatch": "No rooms match.",
  "rooms.noneScheduled": "No sessions scheduled.",
  "rooms.timesIn": "times in {zone}",

  "room.todayHere": "Today in this room",
  "room.inThisRoom": "In this room",
  "room.otherDays": "Other days",
  "room.seats": "{count} seats",
  "room.progress": "Session progress",
  "room.minutesLeft": "{count} min left",
  "room.missing": "This room does not exist.",

  "map.title": "Venue map",
  "map.floor": "Floor",
  "map.level": "Level {level}",
  "map.view": "Map view",
  "map.tapRoom": "Tap a room",
  "map.tapRoomHint": "You will see what is on now and what comes next.",
  "map.loading": "Loading map…",
  "map.loading3d": "Loading 3D view…",
  "map.zoomIn": "Zoom in",
  "map.zoomOut": "Zoom out",
  "map.reset": "Reset view",
  "map.rooms": "Rooms on this floor",
  "map.roomsHint": "Use the arrow keys to move between rooms.",
  "map.skipToRoom": "Skip to room details",
  "map.selected": "{name} selected",
  "map.sessionOnNow": ", session on now",

  "panel.label": "Room {name}",
  "panel.close": "Close room panel",
  "panel.fullSchedule": "Full room schedule",
  "panel.emptyNow": "Nothing on right now.",
  "panel.emptyNext": "Nothing else scheduled.",

  "fav.title": "Saved",
  "fav.roomsFollowed": "Rooms you follow",
  "fav.sessionsOn": "Sessions · {day}",
  "fav.empty": "Tap the heart on a session or room to collect it here.",
  "fav.calendarTitle": "Your calendar",
  "fav.calendarBody":
    "Subscribe once. Your calendar picks up room and time changes on its own; how often depends on your calendar app.",
  "fav.subscribe": "Subscribe to my calendar feed",
  "fav.remindMe": "Remind me",
  "fav.atStart": "at the start",
  "fav.minutesBefore": "{count} min before",
  "fav.remindersNote":
    "On-site reminders work only while this site is open. The calendar covers the rest.",
  "fav.allowNotifications": "Allow browser notifications",
  "fav.notificationsBlocked":
    "Browser notifications are blocked. Reminders still appear on this page.",
  "fav.anotherDevice": "Another device",
  "fav.anotherDeviceBody":
    "Anyone with this link or your calendar address can see and change your favorites.",
  "fav.copyFavorites": "Copy my favorites link",
  "fav.importBody": "This link carries saved favorites. Use them on this device?",
  "fav.importReplace": " They replace the favorites currently saved here.",
  "fav.importWarning": "Only accept a link you created yourself.",
  "fav.importAccept": "Use these favorites",
  "fav.importIgnore": "Ignore",
  "fav.add": "Add to favorites: {name}",
  "fav.remove": "Remove from favorites: {name}",
  "fav.followRoom": "Follow this room",
  "fav.followingRoom": "Following this room · all sessions",

  "toast.startsIn": "Starts in {count} min",
  "toast.started": "Started",

  "nowNext.label": "Now and next",
  "nowNext.timeLeft": "{time} left",
  "nowNext.startsIn": "in {time}",

  "qr.title": "QR code",

  "nav.home": "Home",
  "nav.saved": "Saved",
  "materials.title": "Slides and photos",
  "materials.session": "Materials",
  "materials.event": "From the whole event",
  "materials.empty": "Nothing shared yet. Presentations and photos appear here when the organisers add them.",
  "materials.newTab": "(opens in a new tab)",
  "materials.all": "See all",
  "materials.kind.presentation": "Presentation",
  "materials.kind.photos": "Photos",
  "materials.kind.recording": "Recording",
  "materials.kind.document": "Document",
  "materials.kind.link": "Link",
  "session.speakers": "Speakers",
  "session.missing": "This session does not exist.",
  "session.save": "Save to my day",
  "session.saved": "Saved to my day",
  "speaker.link": "More about {name}",
  "parallel.choose": "Choose: {title}",
  "parallel.yourPick": "Your pick",
  "parallel.pickOne": "Parallel sessions · pick one",
  "schedule.title": "Your day",
  "schedule.endOfDay": "{time} · end of the day",
  "today.yourEvent": "Your event",
  "today.date": "Date",
  "today.time": "Time",
  "today.getReady": "Get ready",
  "today.pickSessions": "Pick your sessions",
  "today.addCalendar": "Add to calendar",
  "today.checkRoute": "Check the map",
  "today.checkRooms": "Check the rooms",
  "today.done": "done",
  "today.fullSchedule": "Full schedule",
  "today.live": "Live · {time}",
  "today.morning": "Good morning.",
  "today.afternoon": "Good afternoon.",
  "today.evening": "Good evening.",
  "today.yourSession": "Your session is on.",
  "today.onNow": "Here is what's on.",
  "today.between": "Here is what's next.",
  "today.minLeft": "min left",
  "today.until": "until {time}",
  "today.showWay": "Show me the way",
  "today.alsoNow": "Also now",
  "today.switch": "Switch",
  "today.details": "Details",
  "today.thanks": "Thank you for coming!",
  "today.miniMap": "Map with {name} highlighted",
  "fav.setUpCalendar": "Set up my calendar feed",
  "map.search": "Where to?",
  "map.allRooms": "All rooms",
  "map.live": "Live now",
  "map.start": "Start",
  "map.stepLeave": "Start: {name}",
  "map.stepHead": "Go to: {name}",
  "map.routeNote": "The map marks your start and destination. It does not draw a walking route.",
  "map.otherFloor": "Your start is on another floor.",
  "roomIcon.lecture": "Lecture hall",
  "roomIcon.workshop": "Workshop",
  "roomIcon.meeting": "Meeting room",
  "roomIcon.food": "Food",
  "roomIcon.coffee": "Coffee",
  "roomIcon.wc": "Toilets",
  "roomIcon.games": "Game room",
  "roomIcon.lounge": "Lounge",
  "roomIcon.info": "Info and registration",
  "roomIcon.wardrobe": "Cloakroom",
  "roomIcon.expo": "Exhibition",
  "roomIcon.first_aid": "First aid",
  "screen.welcome": "Welcome",
  "screen.upNext": "Up next",
  "screen.more": "+{count} more",
  "screen.parallel": "{count} in parallel",
  "screen.scanMap": "Scan for schedule and map",
  "screen.scanRooms": "Scan for schedule and rooms",
  "screen.onPhone": "Opens on your phone.",
  "screen.startedEarlier": "Started earlier today",
  "screen.startedAt": "Started at {time}",
  "screen.nextStartsIn": "Next session starts in {time}.",
} as const;

export type MessageKey = keyof typeof en;

const sk: Record<MessageKey, string> = {
  "common.allEvents": "Všetky podujatia",
  "common.close": "Zavrieť",
  "common.copied": "Skopírované",
  "common.copyLink": "Kopírovať odkaz",
  "common.download": "Stiahnuť",
  "common.dismiss": "Zavrieť",
  "common.ended": "Skončilo",
  "common.language": "Jazyk",
  "common.later": "Neskôr",
  "common.live": "Prebieha",
  "common.liveNow": "Prebieha",
  "common.loading": "Načítava sa…",
  "common.next": "Ďalej",
  "common.offline": "Ste offline. Zobrazuje sa naposledy načítaná verzia.",
  "common.now": "Teraz",
  "common.refreshFailed": "Obnovenie zlyhalo. Skúšam znova…",
  "common.share": "Zdieľať podujatie",
  "common.showOnMap": "Zobraziť na mape",
  "common.viewRoom": "Zobraziť miestnosť",

  "nav.event": "Podujatie",
  "nav.favorites": "Obľúbené",
  "nav.map": "Mapa",
  "nav.rooms": "Miestnosti",
  "nav.schedule": "Program",

  "home.organiser": "Zóna organizátora",
  "home.today": "Dnes",
  "home.empty": "Zatiaľ nie je zverejnené žiadne podujatie.",
  "home.description": "Živý program, miestnosti a plány podlaží pre zverejnené podujatia.",

  "notFound.body": "Stránka sa nenašla.",

  "schedule.day": "Deň",
  "schedule.filterRoom": "Filtrovať podľa miestnosti",
  "schedule.filterTrack": "Filtrovať podľa témy",
  "schedule.allRooms": "Všetky miestnosti",
  "schedule.allTracks": "Všetky témy",
  "schedule.happeningNow": "Práve prebieha",
  "schedule.list": "Zoznam",
  "schedule.timeline": "Časová os miestností",
  "schedule.nothingNow": "Práve nič neprebieha.",
  "schedule.notPublished": "Program ešte nie je zverejnený.",
  "schedule.noMatch": "Žiadne prednášky nezodpovedajú filtru.",
  "schedule.nowMarker": "TERAZ · {time}",
  "schedule.timesIn": "časy sú v pásme {zone} (čas podujatia)",
  "schedule.endTba": "koniec neurčený",
  "schedule.endTimeTba": "koniec nie je známy",
  "schedule.roomTba": "Miestnosť bude oznámená",
  "schedule.addToCalendar": "Pridať do kalendára:",
  "schedule.downloadIcs": "Stiahnuť .ics",
  "schedule.googleCalendar": "Google Kalendár",
  "schedule.inMinutes": "O {count} min",
  "schedule.savedSession": "Uložená prednáška",
  "schedule.followedRoom": "Zahrnuté, pretože sledujete túto miestnosť.",

  "rooms.search": "Hľadať miestnosti",
  "rooms.searchPlaceholder": "Nájdite miestnosť podľa názvu alebo kódu",
  "rooms.empty": "Zatiaľ nie sú pridané žiadne miestnosti.",
  "rooms.noMatch": "Žiadne miestnosti nezodpovedajú.",
  "rooms.noneScheduled": "Nie sú naplánované žiadne prednášky.",
  "rooms.timesIn": "časy v pásme {zone}",

  "room.todayHere": "Dnes v tejto miestnosti",
  "room.inThisRoom": "V tejto miestnosti",
  "room.otherDays": "Ďalšie dni",
  "room.seats": "{count} miest",
  "room.progress": "Priebeh prednášky",
  "room.minutesLeft": "zostáva {count} min",
  "room.missing": "Táto miestnosť neexistuje.",

  "map.title": "Mapa priestorov",
  "map.floor": "Podlažie",
  "map.level": "Úroveň {level}",
  "map.view": "Zobrazenie mapy",
  "map.tapRoom": "Kliknite na miestnosť",
  "map.tapRoomHint": "Uvidíte, čo prebieha teraz a čo bude nasledovať.",
  "map.loading": "Načítava sa mapa…",
  "map.loading3d": "Načítava sa 3D zobrazenie…",
  "map.zoomIn": "Priblížiť",
  "map.zoomOut": "Oddialiť",
  "map.reset": "Obnoviť zobrazenie",
  "map.rooms": "Miestnosti na tomto podlaží",
  "map.roomsHint": "Medzi miestnosťami sa pohybujete šípkami.",
  "map.skipToRoom": "Prejsť na detaily miestnosti",
  "map.selected": "Vybrané: {name}",
  "map.sessionOnNow": ", práve prebieha prednáška",

  "panel.label": "Miestnosť {name}",
  "panel.close": "Zavrieť panel miestnosti",
  "panel.fullSchedule": "Celý program miestnosti",
  "panel.emptyNow": "Teraz nič neprebieha.",
  "panel.emptyNext": "Nič ďalšie nie je naplánované.",

  "fav.title": "Uložené",
  "fav.roomsFollowed": "Miestnosti, ktoré sledujete",
  "fav.sessionsOn": "Prednášky · {day}",
  "fav.empty": "Kliknutím na srdiečko pri prednáške alebo miestnosti ich pridáte sem.",
  "fav.calendarTitle": "Váš kalendár",
  "fav.calendarBody":
    "Prihláste sa raz. Zmeny miestností a časov sa do kalendára prejavia samy; ako často, závisí od vašej kalendárovej aplikácie.",
  "fav.subscribe": "Prihlásiť odber môjho kalendára",
  "fav.remindMe": "Pripomenúť",
  "fav.atStart": "na začiatku",
  "fav.minutesBefore": "{count} min pred",
  "fav.remindersNote":
    "Pripomienky na stránke fungujú len pri otvorenej stránke. Zvyšok pokrýva kalendár.",
  "fav.allowNotifications": "Povoliť oznámenia v prehliadači",
  "fav.notificationsBlocked":
    "Oznámenia v prehliadači sú zablokované. Pripomienky sa zobrazia na tejto stránke.",
  "fav.anotherDevice": "Iné zariadenie",
  "fav.anotherDeviceBody":
    "Ktokoľvek s týmto odkazom alebo adresou kalendára vidí a môže meniť vaše obľúbené.",
  "fav.copyFavorites": "Kopírovať odkaz na obľúbené",
  "fav.importBody": "Tento odkaz obsahuje uložené obľúbené. Použiť ich v tomto zariadení?",
  "fav.importReplace": " Nahradia obľúbené uložené v tomto zariadení.",
  "fav.importWarning": "Prijmite len odkaz, ktorý ste vytvorili sami.",
  "fav.importAccept": "Použiť tieto obľúbené",
  "fav.importIgnore": "Ignorovať",
  "fav.add": "Pridať medzi obľúbené: {name}",
  "fav.remove": "Odobrať z obľúbených: {name}",
  "fav.followRoom": "Sledovať túto miestnosť",
  "fav.followingRoom": "Sledujete túto miestnosť · všetky prednášky",

  "toast.startsIn": "Začína o {count} min",
  "toast.started": "Začalo",

  "nowNext.label": "Teraz a ďalej",
  "nowNext.timeLeft": "zostáva {time}",
  "nowNext.startsIn": "o {time}",

  "qr.title": "QR kód",

  "nav.home": "Domov",
  "nav.saved": "Uložené",
  "materials.title": "Prezentácie a fotky",
  "materials.session": "Materiály",
  "materials.event": "Z celého podujatia",
  "materials.empty": "Zatiaľ tu nič nie je. Prezentácie a fotky sa zobrazia, keď ich organizátori pridajú.",
  "materials.newTab": "(otvorí sa na novej karte)",
  "materials.all": "Zobraziť všetko",
  "materials.kind.presentation": "Prezentácia",
  "materials.kind.photos": "Fotky",
  "materials.kind.recording": "Záznam",
  "materials.kind.document": "Dokument",
  "materials.kind.link": "Odkaz",
  "session.speakers": "Rečníci",
  "session.missing": "Táto prednáška neexistuje.",
  "session.save": "Uložiť do môjho dňa",
  "session.saved": "Uložené v mojom dni",
  "speaker.link": "Viac o osobe: {name}",
  "parallel.choose": "Vybrať: {title}",
  "parallel.yourPick": "Váš výber",
  "parallel.pickOne": "Súbežné prednášky · vyberte si",
  "schedule.title": "Váš deň",
  "schedule.endOfDay": "{time} · koniec dňa",
  "today.yourEvent": "Vaše podujatie",
  "today.date": "Dátum",
  "today.time": "Čas",
  "today.getReady": "Pripravte sa",
  "today.pickSessions": "Vyberte si prednášky",
  "today.addCalendar": "Pridať do kalendára",
  "today.checkRoute": "Pozrite si mapu",
  "today.checkRooms": "Pozrite si miestnosti",
  "today.done": "hotovo",
  "today.fullSchedule": "Celý program",
  "today.live": "Naživo · {time}",
  "today.morning": "Dobré ráno.",
  "today.afternoon": "Dobrý deň.",
  "today.evening": "Dobrý večer.",
  "today.yourSession": "Vaša prednáška prebieha.",
  "today.onNow": "Toto práve prebieha.",
  "today.between": "Toto bude nasledovať.",
  "today.minLeft": "min do konca",
  "today.until": "do {time}",
  "today.showWay": "Ukáž mi cestu",
  "today.alsoNow": "Tiež práve teraz",
  "today.switch": "Prepnúť",
  "today.details": "Detaily",
  "today.thanks": "Ďakujeme za účasť!",
  "today.miniMap": "Mapa so zvýraznenou miestnosťou {name}",
  "fav.setUpCalendar": "Nastaviť môj kalendár",
  "map.search": "Kam idete?",
  "map.allRooms": "Všetky miestnosti",
  "map.live": "Prebieha",
  "map.start": "Štart",
  "map.stepLeave": "Štart: {name}",
  "map.stepHead": "Cieľ: {name}",
  "map.routeNote": "Mapa označuje štart a cieľ. Trasu chôdze nekreslí.",
  "map.otherFloor": "Váš štart je na inom podlaží.",
  "roomIcon.lecture": "Poslucháreň",
  "roomIcon.workshop": "Workshop",
  "roomIcon.meeting": "Zasadačka",
  "roomIcon.food": "Jedlo",
  "roomIcon.coffee": "Káva",
  "roomIcon.wc": "Toalety",
  "roomIcon.games": "Herňa",
  "roomIcon.lounge": "Oddychová zóna",
  "roomIcon.info": "Info a registrácia",
  "roomIcon.wardrobe": "Šatňa",
  "roomIcon.expo": "Výstava",
  "roomIcon.first_aid": "Prvá pomoc",
  "screen.welcome": "Vitajte",
  "screen.upNext": "Bude nasledovať",
  "screen.more": "+{count} ďalších",
  "screen.parallel": "{count} paralelne",
  "screen.scanMap": "Naskenujte: program a mapa",
  "screen.scanRooms": "Naskenujte: program a miestnosti",
  "screen.onPhone": "Otvorí sa vo vašom telefóne.",
  "screen.startedEarlier": "Začalo sa dnes skôr",
  "screen.startedAt": "Začiatok o {time}",
  "screen.nextStartsIn": "Ďalšia prednáška začína o {time}.",
};

const MESSAGES: Record<Locale, Record<MessageKey, string>> = { en, sk };

// Counted messages, resolved with Intl.PluralRules so Slovak gets one/few/many right.
type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>>;

const PLURALS: Record<Locale, Record<string, PluralForms>> = {
  en: {
    "rooms.count": { one: "{count} room", other: "{count} rooms" },
    "materials.count": { one: "{count} link", other: "{count} links" },
    "home.inDays": { one: "In {count} day", other: "In {count} days" },
    "parallel.header": {
      one: "{time} · {count} session",
      other: "{time} · {count} sessions at once · choose one",
    },
    "fav.included": { one: "{count} session included", other: "{count} sessions included" },
  },
  sk: {
    "home.inDays": {
      one: "O {count} deň",
      few: "O {count} dni",
      many: "O {count} dňa",
      other: "O {count} dní",
    },
    "materials.count": {
      one: "{count} odkaz",
      few: "{count} odkazy",
      many: "{count} odkazu",
      other: "{count} odkazov",
    },
    "parallel.header": {
      one: "{time} · {count} prednáška",
      few: "{time} · {count} prednášky naraz · vyberte si jednu",
      many: "{time} · {count} prednášky naraz · vyberte si jednu",
      other: "{time} · {count} prednášok naraz · vyberte si jednu",
    },
    "rooms.count": {
      one: "{count} miestnosť",
      few: "{count} miestnosti",
      many: "{count} miestností",
      other: "{count} miestnosti",
    },
    "fav.included": {
      one: "vrátane {count} prednášky",
      few: "vrátane {count} prednášok",
      many: "vrátane {count} prednášok",
      other: "vrátane {count} prednášok",
    },
  },
};

export type PluralKey = keyof (typeof PLURALS)["en"];

function substitute(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}

const pluralRules = new Map<string, Intl.PluralRules>();

function pluralCategory(intlLocale: string, count: number): Intl.LDMLPluralRule {
  let rules = pluralRules.get(intlLocale);
  if (!rules) {
    rules = new Intl.PluralRules(intlLocale);
    pluralRules.set(intlLocale, rules);
  }
  return rules.select(count);
}

export interface I18n {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** Translate a message key. `{name}` placeholders come from `vars`. */
  t: (key: MessageKey, vars?: Vars) => string;
  /** Translate a counted message, using the locale's plural rules. */
  tn: (key: PluralKey, count: number, vars?: Vars) => string;
}

const I18nContext = createContext<I18n | null>(null);

const STORAGE_KEY = "locale";

function isLocale(value: string | null | undefined): value is Locale {
  return LOCALES.includes(value as Locale);
}

/** Saved choice first, then the browser's preference, then English. */
function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // Storage can be unavailable; fall through to the browser's languages.
  }
  for (const language of navigator.languages ?? []) {
    const base = language.split("-")[0].toLowerCase();
    if (isLocale(base)) return base;
  }
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const intlLocale = INTL_LOCALE[locale];

  // Runs during render so that a formatting call in this same pass already uses
  // the new language. The subtree is remounted below, so nothing keeps old text.
  setTimeLocale(intlLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private browsing: the choice lasts for this visit only.
    }
  }, []);

  const value = useMemo<I18n>(
    () => ({
      locale,
      setLocale,
      t: (key, vars) => substitute(MESSAGES[locale][key] ?? MESSAGES.en[key], vars),
      tn: (key, count, vars) => {
        const forms = PLURALS[locale][key] ?? PLURALS.en[key];
        const template =
          forms[pluralCategory(intlLocale, count)] ?? forms.other ?? forms.one ?? "{count}";
        return substitute(template, { count, ...vars });
      },
    }),
    [locale, intlLocale, setLocale],
  );

  return (
    <I18nContext value={value}>
      {/* Remounting on a language change re-renders every date and number. */}
      <Fragment key={locale}>{children}</Fragment>
    </I18nContext>
  );
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
