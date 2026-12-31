/* --- Service endpoints & default config --- */
const GEO_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const FX_ENDPOINT = 'https://api.frankfurter.dev/v1/latest';
const TYPEAHEAD_DELAY_MS = 400;

const CACHE_KEYS = {
  TRIPS: 'voyagegrid_trips_v1',
  ACTIVE_ID: 'voyagegrid_active_trip_v1',
  PINS: 'voyagegrid_pins_v1',
  APPEARANCE: 'voyagegrid_theme_v1',
};

const INITIAL_CITY = {
  id: 2988507,
  name: 'Paris',
  country: 'France',
  country_code: 'FR',
  admin1: 'Île-de-France',
  latitude: 48.8566,
  longitude: 2.3522,
  timezone: 'Europe/Paris',
  population: 2161000,
};

const STARTER_PLANS = [
  {
    id: 'plan-1',
    title: 'Eiffel Tower Summit Visit',
    date: '2027-05-12',
    startTime: '09:30',
    endTime: '11:30',
    location: 'Champ de Mars, 5 Av. Anatole France',
    category: 'Sightseeing',
    cost: 35,
    notes: 'Book skip-the-line tickets in advance.',
  },
  {
    id: 'plan-2',
    title: 'Lunch at Café de Flore',
    date: '2027-05-12',
    startTime: '13:00',
    endTime: '14:30',
    location: '172 Bd Saint-Germain',
    category: 'Food',
    cost: 40,
    notes: 'Classic Parisian bistro lunch.',
  },
];

const REGION_CURRENCY = {
  IN: 'INR',
  US: 'USD',
  GB: 'GBP',
  JP: 'JPY',
  AU: 'AUD',
  CA: 'CAD',
  CH: 'CHF',
  SG: 'SGD',
  TH: 'THB',
  KR: 'KRW',
  FR: 'EUR',
  DE: 'EUR',
  IT: 'EUR',
  ES: 'EUR',
  NL: 'EUR',
  PT: 'EUR',
  AT: 'EUR',
  BE: 'EUR',
  GR: 'EUR',
  IE: 'EUR',
  FI: 'EUR',
};

const TAG_STYLES = {
  Sightseeing: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  Food: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  Shopping: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300',
  Adventure: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  Transport: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300',
  Hotel: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  Other: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300',
};

/* --- In-memory application store --- */
const appStore = {
  activeScreen: 'dashboard',
  colorMode: 'light',
  drawerOpen: false,
  planDialogOpen: false,
  tripDialogOpen: false,

  // City lookup
  lookupTerm: '',
  lookupHits: [],
  lookupPhase: 'idle',
  lookupMsg: null,

  // Active city & pinned list
  currentCity: { ...INITIAL_CITY },
  pinnedCities: [],

  // Forecast data
  forecastPayload: null,
  forecastPhase: 'idle',
  forecastMsg: null,
  forecastStamp: null,

  // Foreign exchange data
  fxPayload: null,
  fxPhase: 'idle',
  fxMsg: null,
  fxInputError: null,
  previousFxRequest: { amount: 100000, from: 'INR', to: 'EUR' },

  // Schedule & spending cap
  spendingCap: 1500,
  targetPlanId: null,
  planFilters: { date: '', category: 'all' },
  planItems: STARTER_PLANS.map((item) => ({ ...item })),

  // Persisted trip records
  savedTripsList: [],
  currentTripId: null,
  targetTripId: null,

  inflightCount: 0,
};

let debounceHandle = null;
let geoAbort = null;
let forecastAbort = null;
let fxAbort = null;

/* --- Cached DOM nodes --- */
const dom = {
  rootEl: document.documentElement,
  drawer: document.getElementById('sidebar'),
  drawerOverlay: document.getElementById('sidebar-backdrop'),
  drawerToggleBtn: document.getElementById('mobile-menu-btn'),
  drawerCloseBtn: document.getElementById('close-drawer-btn'),
  modeToggleBtn: document.getElementById('theme-toggle-btn'),
  modeGlyph: document.getElementById('theme-icon'),
  syncBtn: document.getElementById('refresh-data-btn'),
  spinnerPill: document.getElementById('global-loading-indicator'),
  activeCityPill: document.getElementById('selected-destination-badge'),
  tripBadgeCount: document.getElementById('header-trips-count'),
  drawerTripLabel: document.getElementById('sidebar-trip-name'),
  drawerTripSummary: document.getElementById('sidebar-trip-meta'),
  workspaceStatusPill: document.getElementById('sidebar-trip-status'),
  screens: document.querySelectorAll('[data-view]'),
  mobileNavItems: document.querySelectorAll('#sidebar-nav [data-nav]'),
  desktopNavItems: document.querySelectorAll('#desktop-nav [data-nav]'),

  // Search inputs & containers
  topSearchForm: document.getElementById('header-search-form'),
  topSearchField: document.getElementById('header-search-input'),
  homeSearchForm: document.getElementById('dashboard-search-form'),
  homeSearchField: document.getElementById('destination-search-input'),
  homeSearchBox: document.getElementById('search-results-container'),
  exploreSearchForm: document.getElementById('dedicated-search-form'),
  exploreSearchField: document.getElementById('dedicated-search-input'),
  exploreSearchBox: document.getElementById('dedicated-search-results'),

  // Hero metadata
  cityHeading: document.getElementById('destination-title'),
  cityRegion: document.getElementById('destination-region'),
  cityClock: document.getElementById('destination-local-time'),
  cityGeo: document.getElementById('destination-coords'),
  cityPop: document.getElementById('destination-population'),
  cityIso: document.getElementById('destination-country-code'),
  pinBtn: document.getElementById('toggle-favourite-btn'),

  // Forecast area
  forecastWrap: document.getElementById('weather-section-content'),
  forecastMeta: document.getElementById('weather-updated-label'),

  // FX converter controls
  fxForm: document.getElementById('currency-form'),
  fxAmountField: document.getElementById('currency-amount'),
  fxFromSelect: document.getElementById('source-currency'),
  fxToSelect: document.getElementById('target-currency'),
  fxFlipBtn: document.getElementById('swap-currency-btn'),
  fxSubmitBtn: document.getElementById('convert-currency-btn'),
  fxErrorBox: document.getElementById('currency-validation-error'),
  fxOutputBox: document.getElementById('currency-result'),

  // Spending controls
  capForm: document.getElementById('budget-limit-form'),
  capField: document.getElementById('trip-budget-input'),
  capUsagePill: document.getElementById('budget-used-badge'),
  capSummaryWrap: document.getElementById('budget-summary-content'),

  // Schedule lists & filters
  scheduleMeta: document.getElementById('itinerary-subtitle'),
  scheduleFeed: document.getElementById('itinerary-list'),
  fullScheduleFeed: document.getElementById('dedicated-itinerary-list'),
  homeDateFilter: document.getElementById('filter-date'),
  homeCatFilter: document.getElementById('filter-category'),
  fullDateFilter: document.getElementById('dedicated-filter-date'),
  fullCatFilter: document.getElementById('dedicated-filter-category'),

  // Saved trips & pinned destinations
  tripsGrid: document.getElementById('saved-trips-list'),
  pinsWrap: document.getElementById('favourite-destinations-list'),

  // Activity modal nodes
  planModal: document.getElementById('activity-modal'),
  planModalHeading: document.getElementById('activity-modal-title'),
  planCloseBtn: document.getElementById('close-activity-modal-btn'),
  planCancelBtn: document.getElementById('cancel-activity-modal-btn'),
  planSaveBtn: document.getElementById('submit-activity-btn'),
  planForm: document.getElementById('activity-form'),
  planErrorBox: document.getElementById('activity-form-error'),
  planTitleField: document.getElementById('activity-title'),
  planDateField: document.getElementById('activity-date'),
  planStartField: document.getElementById('activity-start'),
  planEndField: document.getElementById('activity-end'),
  planLocField: document.getElementById('activity-location'),
  planCatField: document.getElementById('activity-category'),
  planCostField: document.getElementById('activity-cost'),
  planNotesField: document.getElementById('activity-notes'),

  // Trip modal nodes
  tripModal: document.getElementById('trip-modal'),
  tripModalHeading: document.getElementById('trip-modal-title'),
  tripCloseBtn: document.getElementById('close-trip-modal-btn'),
  tripCancelBtn: document.getElementById('cancel-trip-modal-btn'),
  tripSaveBtn: document.getElementById('submit-trip-btn'),
  tripForm: document.getElementById('trip-form'),
  tripErrorBox: document.getElementById('trip-form-error'),
  tripNameField: document.getElementById('trip-name-input'),
  tripStartField: document.getElementById('trip-start-date'),
  tripEndField: document.getElementById('trip-end-date'),
  tripCapField: document.getElementById('trip-modal-budget'),
  tripNotesField: document.getElementById('trip-notes-input'),

  // Toast host
  toastHost: document.getElementById('toast-container'),
};

/* --- Safe localStorage helpers --- */
function readCachedJson(storageKey, defaultValue) {
  try {
    const rawText = localStorage.getItem(storageKey);
    if (rawText === null) return defaultValue;
    const decoded = JSON.parse(rawText);
    return decoded ?? defaultValue;
  } catch (error) {
    console.warn(`Invalid cache entry "${storageKey}", clearing it.`, error);
    localStorage.removeItem(storageKey);
    return defaultValue;
  }
}

function writeCachedJson(storageKey, payload) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch (error) {
    console.error(`Unable to save "${storageKey}":`, error);
    notify('Browser storage limit reached or unavailable.', 'error');
  }
}

function checkTripShape(record) {
  return (
    record &&
    typeof record === 'object' &&
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    record.destination &&
    typeof record.destination.latitude === 'number' &&
    typeof record.destination.longitude === 'number' &&
    Array.isArray(record.activities)
  );
}

function checkCityShape(city) {
  return (
    city &&
    typeof city === 'object' &&
    typeof city.name === 'string' &&
    typeof city.latitude === 'number' &&
    typeof city.longitude === 'number'
  );
}

function hydrateFromStorage() {
  let repaired = false;

  const storedMode = localStorage.getItem(CACHE_KEYS.APPEARANCE);
  if (storedMode === 'dark' || storedMode === 'light') {
    appStore.colorMode = storedMode;
  }

  const storedPins = readCachedJson(CACHE_KEYS.PINS, []);
  if (Array.isArray(storedPins)) {
    appStore.pinnedCities = storedPins.filter(checkCityShape);
  } else {
    repaired = true;
    localStorage.removeItem(CACHE_KEYS.PINS);
  }

  const storedTrips = readCachedJson(CACHE_KEYS.TRIPS, []);
  if (Array.isArray(storedTrips)) {
    const cleaned = storedTrips.filter(checkTripShape);
    if (cleaned.length !== storedTrips.length) repaired = true;
    appStore.savedTripsList = cleaned;
  } else {
    repaired = true;
    localStorage.removeItem(CACHE_KEYS.TRIPS);
  }

  const lastActiveId = localStorage.getItem(CACHE_KEYS.ACTIVE_ID);
  const matchedTrip = appStore.savedTripsList.find((t) => t.id === lastActiveId);

  if (matchedTrip) {
    appStore.currentTripId = matchedTrip.id;
    appStore.currentCity = { ...matchedTrip.destination };
    appStore.spendingCap = Number(matchedTrip.budget) > 0 ? Number(matchedTrip.budget) : 1500;
    appStore.planItems = matchedTrip.activities.map((a) => ({ ...a }));
    dom.capField.value = appStore.spendingCap;
  }

  if (repaired) {
    notify('Cleaned up corrupted entries from local storage.', 'info');
  }
}

function saveTripsToCache() {
  writeCachedJson(CACHE_KEYS.TRIPS, appStore.savedTripsList);
  if (appStore.currentTripId) {
    localStorage.setItem(CACHE_KEYS.ACTIVE_ID, appStore.currentTripId);
  } else {
    localStorage.removeItem(CACHE_KEYS.ACTIVE_ID);
  }
}

function savePinsToCache() {
  writeCachedJson(CACHE_KEYS.PINS, appStore.pinnedCities);
}

// Mirror edits back into the active saved trip snapshot
function mirrorActiveTrip() {
  if (!appStore.currentTripId) return;
  const pos = appStore.savedTripsList.findIndex((t) => t.id === appStore.currentTripId);
  if (pos === -1) return;

  appStore.savedTripsList[pos] = {
    ...appStore.savedTripsList[pos],
    destination: { ...appStore.currentCity },
    budget: appStore.spendingCap,
    activities: appStore.planItems.map((a) => ({ ...a })),
  };
  saveTripsToCache();
  paintTrips();
}

/* --- Formatting & display helpers --- */
function clockForZone(tz) {
  if (!tz) return 'Unavailable';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return 'Unavailable';
  }
}

function extractClockTime(isoText) {
  if (!isoText || !isoText.includes('T')) return 'N/A';
  return toTwelveHour(isoText.split('T')[1]);
}

function toTwelveHour(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const hNum = Number(hStr);
  const meridiem = hNum >= 12 ? 'PM' : 'AM';
  const hour12 = hNum % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${mStr} ${meridiem}`;
}

function humanDate(isoDate) {
  if (!isoDate) return 'Unscheduled';
  const [yr, mo, dy] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(yr, mo - 1, dy));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utc);
}

function shortDayName(isoDate, idx) {
  if (idx === 0) return 'Today';
  const [yr, mo, dy] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(yr, mo - 1, dy));
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(utc);
}

function formatLatLon(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lon).toFixed(4)}° ${ew}`;
}

function formatNumber(val) {
  return typeof val === 'number' && val > 0 ? val.toLocaleString('en-US') : 'N/A';
}

function formatMoney(value, isoCode = 'EUR') {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: isoCode,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${Number(value).toFixed(2)} ${isoCode}`;
  }
}

function sanitize(input = '') {
  return String(input)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function resolveWeatherMeta(wmoCode) {
  const lookup = {
    0: { label: 'Clear Sky', icon: '☀️', gradient: 'from-amber-500 to-orange-600' },
    1: { label: 'Mainly Clear', icon: '🌤️', gradient: 'from-cyan-500 to-teal-600' },
    2: { label: 'Partly Cloudy', icon: '⛅', gradient: 'from-teal-600 to-cyan-700' },
    3: { label: 'Overcast', icon: '☁️', gradient: 'from-zinc-600 to-zinc-800' },
    45: { label: 'Foggy', icon: '🌫️', gradient: 'from-zinc-500 to-zinc-700' },
    48: { label: 'Rime Fog', icon: '🌫️', gradient: 'from-zinc-500 to-zinc-700' },
    51: { label: 'Light Drizzle', icon: '🌦️', gradient: 'from-cyan-600 to-teal-700' },
    53: { label: 'Moderate Drizzle', icon: '🌦️', gradient: 'from-cyan-600 to-teal-700' },
    55: { label: 'Dense Drizzle', icon: '🌧️', gradient: 'from-teal-700 to-zinc-800' },
    61: { label: 'Slight Rain', icon: '🌦️', gradient: 'from-cyan-700 to-zinc-700' },
    63: { label: 'Moderate Rain', icon: '🌧️', gradient: 'from-teal-800 to-zinc-800' },
    65: { label: 'Heavy Rain', icon: '🌧️', gradient: 'from-zinc-800 to-teal-950' },
    71: { label: 'Slight Snow', icon: '🌨️', gradient: 'from-sky-600 to-teal-700' },
    73: { label: 'Moderate Snow', icon: '❄️', gradient: 'from-sky-700 to-teal-800' },
    75: { label: 'Heavy Snow', icon: '❄️', gradient: 'from-cyan-800 to-zinc-900' },
    80: { label: 'Rain Showers', icon: '🌦️', gradient: 'from-cyan-600 to-teal-800' },
    81: { label: 'Moderate Showers', icon: '🌧️', gradient: 'from-teal-700 to-zinc-900' },
    82: { label: 'Violent Showers', icon: '⛈️', gradient: 'from-zinc-800 to-teal-950' },
    95: { label: 'Thunderstorm', icon: '⛈️', gradient: 'from-zinc-800 to-slate-950' },
    96: { label: 'Thunderstorm & Hail', icon: '⛈️', gradient: 'from-zinc-900 to-slate-950' },
    99: { label: 'Severe Thunderstorm', icon: '⛈️', gradient: 'from-zinc-900 to-slate-950' },
  };
  return lookup[wmoCode] || { label: 'Unknown', icon: '🌡️', gradient: 'from-teal-600 to-cyan-700' };
}

function adjustSpinner(step) {
  appStore.inflightCount = Math.max(0, appStore.inflightCount + step);
  const busy = appStore.inflightCount > 0;
  dom.spinnerPill.classList.toggle('hidden', !busy);
  dom.spinnerPill.classList.toggle('flex', busy);
}

/* --- Form validation --- */
function checkFxInputs(rawVal, fromCode, toCode) {
  if (rawVal === '' || rawVal === null || rawVal === undefined) return 'Enter an amount to convert.';
  const parsed = Number(rawVal);
  if (Number.isNaN(parsed) || !Number.isFinite(parsed)) return 'Amount must be a valid number.';
  if (parsed <= 0) return 'Amount must be greater than zero.';
  if (!fromCode) return 'Choose a source currency.';
  if (!toCode) return 'Choose a target currency.';
  if (fromCode === toCode) return 'Source and target currencies must differ.';
  return null;
}

function detectOverlap(draft, skipId = null) {
  return appStore.planItems.find((row) => {
    if (row.id === skipId) return false;
    if (row.date !== draft.date) return false;
    return draft.startTime < row.endTime && draft.endTime > row.startTime;
  });
}

function checkPlanDraft(draft, skipId = null) {
  if (!draft.title) return 'Title is required.';
  if (!draft.date) return 'Date is required.';
  if (!draft.startTime) return 'Start time is required.';
  if (!draft.endTime) return 'End time is required.';
  if (draft.endTime <= draft.startTime) return 'End time must be later than start time.';
  if (!draft.location) return 'Location is required.';
  if (Number.isNaN(draft.cost) || draft.cost < 0) return 'Cost cannot be negative.';

  const clash = detectOverlap(draft, skipId);
  if (clash) {
    return `Time overlap with "${clash.title}" (${toTwelveHour(clash.startTime)} – ${toTwelveHour(clash.endTime)}) on ${humanDate(clash.date)}.`;
  }
  return null;
}

function checkTripDraft(draft) {
  if (!draft.name) return 'Trip name is required.';
  if (!draft.startDate) return 'Start date is required.';
  if (!draft.endDate) return 'End date is required.';
  if (draft.endDate < draft.startDate) return 'End date must not precede the start date.';
  if (Number.isNaN(draft.budget) || draft.budget <= 0) return 'Budget must be above zero.';
  return null;
}

/* --- Remote API calls --- */
async function searchCities(rawTerm) {
  const cleaned = rawTerm.trim();

  if (cleaned.length === 0) {
    appStore.lookupTerm = '';
    appStore.lookupHits = [];
    appStore.lookupPhase = 'idle';
    appStore.lookupMsg = null;
    paintLookupResults();
    return;
  }

  if (cleaned.length < 2) {
    appStore.lookupTerm = cleaned;
    appStore.lookupHits = [];
    appStore.lookupPhase = 'error';
    appStore.lookupMsg = 'Type at least 2 characters to search.';
    paintLookupResults();
    return;
  }

  if (geoAbort) geoAbort.abort();
  geoAbort = new AbortController();

  appStore.lookupTerm = cleaned;
  appStore.lookupPhase = 'loading';
  appStore.lookupMsg = null;
  adjustSpinner(1);
  paintLookupResults();

  try {
    const endpoint = `${GEO_ENDPOINT}?name=${encodeURIComponent(cleaned)}&count=8&language=en&format=json`;
    const res = await fetch(endpoint, { signal: geoAbort.signal });
    if (!res.ok) throw new Error(`Geocoding service returned HTTP ${res.status}.`);

    const json = await res.json();
    const list = Array.isArray(json.results) ? json.results : [];
    appStore.lookupHits = list;
    appStore.lookupPhase = list.length > 0 ? 'success' : 'empty';
  } catch (error) {
    if (error.name === 'AbortError') return;
    appStore.lookupHits = [];
    appStore.lookupPhase = 'error';
    appStore.lookupMsg = error.message || 'Unable to reach destination lookup service.';
  } finally {
    adjustSpinner(-1);
    paintLookupResults();
  }
}

function scheduleCityLookup(term) {
  clearTimeout(debounceHandle);
  debounceHandle = setTimeout(() => searchCities(term), TYPEAHEAD_DELAY_MS);
}

async function loadForecast(city) {
  if (!city) return;
  if (forecastAbort) forecastAbort.abort();
  forecastAbort = new AbortController();

  appStore.forecastPhase = 'loading';
  appStore.forecastMsg = null;
  adjustSpinner(1);
  paintForecast();

  try {
    const qs = new URLSearchParams({
      latitude: city.latitude,
      longitude: city.longitude,
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max',
      timezone: city.timezone || 'auto',
    });

    const res = await fetch(`${FORECAST_ENDPOINT}?${qs.toString()}`, {
      signal: forecastAbort.signal,
    });
    if (!res.ok) throw new Error(`Weather API returned HTTP ${res.status}.`);

    const json = await res.json();
    if (!json.current || !json.daily) throw new Error('Incomplete forecast payload received.');

    appStore.forecastPayload = json;
    appStore.forecastPhase = 'success';
    appStore.forecastStamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch (error) {
    if (error.name === 'AbortError') return;
    appStore.forecastPayload = null;
    appStore.forecastPhase = 'error';
    appStore.forecastMsg = error.message || 'Could not retrieve weather data.';
  } finally {
    adjustSpinner(-1);
    paintForecast();
  }
}

async function convertCurrency(rawVal, fromCode, toCode) {
  const errText = checkFxInputs(rawVal, fromCode, toCode);
  appStore.fxInputError = errText;
  if (errText) {
    paintFxPanel();
    return;
  }

  const numericVal = Number(rawVal);
  if (fxAbort) fxAbort.abort();
  fxAbort = new AbortController();

  appStore.previousFxRequest = { amount: numericVal, from: fromCode, to: toCode };
  appStore.fxPhase = 'loading';
  appStore.fxMsg = null;
  adjustSpinner(1);
  paintFxPanel();

  try {
    const qs = new URLSearchParams({ amount: String(numericVal), from: fromCode, to: toCode });
    const res = await fetch(`${FX_ENDPOINT}?${qs.toString()}`, { signal: fxAbort.signal });
    if (!res.ok) throw new Error(`FX API returned HTTP ${res.status}.`);

    const json = await res.json();
    const resultVal = json?.rates?.[toCode];
    if (typeof resultVal !== 'number') {
      throw new Error('Selected currency pair is currently unavailable.');
    }

    appStore.fxPayload = {
      amount: numericVal,
      from: fromCode,
      to: toCode,
      convertedAmount: resultVal,
      unitRate: resultVal / numericVal,
      date: json.date,
    };
    appStore.fxPhase = 'success';
  } catch (error) {
    if (error.name === 'AbortError') return;
    appStore.fxPayload = null;
    appStore.fxPhase = 'error';
    appStore.fxMsg = error.message || 'Currency conversion failed.';
  } finally {
    adjustSpinner(-1);
    paintFxPanel();
  }
}

/* --- DOM painting functions --- */
function paintScreen() {
  dom.screens.forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.view !== appStore.activeScreen);
  });

  dom.desktopNavItems.forEach((btn) => {
    const active = btn.dataset.nav === appStore.activeScreen;
    btn.classList.toggle('bg-white', active);
    btn.classList.toggle('dark:bg-zinc-700', active);
    btn.classList.toggle('text-teal-700', active);
    btn.classList.toggle('dark:text-teal-300', active);
    btn.classList.toggle('shadow-sm', active);
    btn.classList.toggle('text-zinc-600', !active);
    btn.classList.toggle('dark:text-zinc-300', !active);
  });

  dom.mobileNavItems.forEach((btn) => {
    const active = btn.dataset.nav === appStore.activeScreen;
    btn.classList.toggle('bg-teal-50', active);
    btn.classList.toggle('text-teal-700', active);
    btn.classList.toggle('dark:bg-teal-950/60', active);
    btn.classList.toggle('dark:text-teal-300', active);
    btn.classList.toggle('text-zinc-700', !active);
    btn.classList.toggle('dark:text-zinc-300', !active);
  });
}

function paintDrawer() {
  dom.drawer.classList.toggle('-translate-x-full', !appStore.drawerOpen);
  dom.drawerOverlay.classList.toggle('hidden', !appStore.drawerOpen);
}

function paintColorMode() {
  const darkEnabled = appStore.colorMode === 'dark';
  dom.rootEl.classList.toggle('dark', darkEnabled);
  dom.rootEl.classList.toggle('light', !darkEnabled);
  dom.modeGlyph.textContent = darkEnabled ? '☀️' : '🌙';
}

function paintPlanDialog() {
  dom.planModal.classList.toggle('hidden', !appStore.planDialogOpen);
  dom.planModal.classList.toggle('flex', appStore.planDialogOpen);
}

function paintTripDialog() {
  dom.tripModal.classList.toggle('hidden', !appStore.tripDialogOpen);
  dom.tripModal.classList.toggle('flex', appStore.tripDialogOpen);
}

function showPlanError(text) {
  dom.planErrorBox.textContent = text || '';
  dom.planErrorBox.classList.toggle('hidden', !text);
}

function showTripError(text) {
  dom.tripErrorBox.textContent = text || '';
  dom.tripErrorBox.classList.toggle('hidden', !text);
}

function renderLookupHtml() {
  if (appStore.lookupPhase === 'idle') {
    return `<p class="text-sm text-zinc-500 dark:text-zinc-400">Type a city name to search destinations.</p>`;
  }
  if (appStore.lookupPhase === 'loading') {
    return `
      <div class="flex items-center gap-2.5 py-3 text-sm text-teal-600 dark:text-teal-400">
        <span class="w-4 h-4 border-2 border-teal-600 dark:border-teal-400 border-t-transparent rounded-full animate-spin"></span>
        <span>Looking up "${sanitize(appStore.lookupTerm)}"...</span>
      </div>
    `;
  }
  if (appStore.lookupPhase === 'error') {
    return `
      <div class="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p class="text-sm text-rose-700 dark:text-rose-300">${sanitize(appStore.lookupMsg)}</p>
        ${appStore.lookupTerm.length >= 2 ? `<button type="button" data-action="retry-search" class="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white shrink-0">Retry</button>` : ''}
      </div>
    `;
  }
  if (appStore.lookupPhase === 'empty') {
    return `
      <div class="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 text-center space-y-1">
        <p class="text-sm font-semibold">No matching cities</p>
        <p class="text-xs text-zinc-500 dark:text-zinc-400">Nothing found for "${sanitize(appStore.lookupTerm)}".</p>
      </div>
    `;
  }

  const hitCards = appStore.lookupHits
    .map((hit, idx) => {
      const subRegion = hit.admin1 ? `${hit.admin1}, ` : '';
      return `
        <div class="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 hover:border-teal-500 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-0.5 min-w-0">
            <p class="font-semibold text-sm truncate">
              ${sanitize(hit.name)}
              ${hit.country_code ? `<span class="ml-1.5 text-[11px] font-medium px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700">${sanitize(hit.country_code)}</span>` : ''}
            </p>
            <p class="text-xs text-zinc-500 dark:text-zinc-400 truncate">${sanitize(subRegion)}${sanitize(hit.country || 'Unknown country')}</p>
            <p class="text-[11px] text-zinc-400">${formatLatLon(hit.latitude, hit.longitude)} • Pop: ${formatNumber(hit.population)}</p>
          </div>
          <button type="button" data-action="select-destination" data-result-index="${idx}" class="px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition-colors shrink-0">
            Choose
          </button>
        </div>
      `;
    })
    .join('');

  return `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">${hitCards}</div>`;
}

function paintLookupResults() {
  const html = renderLookupHtml();
  if (appStore.lookupPhase === 'idle') {
    dom.homeSearchBox.classList.add('hidden');
    dom.homeSearchBox.innerHTML = '';
  } else {
    dom.homeSearchBox.classList.remove('hidden');
    dom.homeSearchBox.innerHTML = html;
  }
  if (dom.exploreSearchBox) {
    dom.exploreSearchBox.innerHTML = html;
  }
}

function isCityPinned(city) {
  if (!city) return false;
  return appStore.pinnedCities.some(
    (entry) => entry.name === city.name && entry.country_code === city.country_code
  );
}

function paintCityHero() {
  const city = appStore.currentCity;
  if (!city) return;

  const fullTitle = city.country ? `${city.name}, ${city.country}` : city.name;
  dom.cityHeading.textContent = fullTitle;
  dom.cityRegion.textContent = city.admin1 || city.country || 'Region N/A';
  dom.cityClock.textContent = `Local Time: ${clockForZone(city.timezone)} • ${city.timezone || 'N/A'}`;
  dom.cityGeo.textContent = formatLatLon(city.latitude, city.longitude);
  dom.cityPop.textContent = formatNumber(city.population);
  dom.cityIso.textContent = city.country_code || 'N/A';

  const pillLabel = dom.activeCityPill.querySelector('span:last-child');
  if (pillLabel) pillLabel.textContent = fullTitle;

  const pinned = isCityPinned(city);
  dom.pinBtn.innerHTML = pinned
    ? `<span class="text-amber-300">★</span><span>Pinned</span>`
    : `<span>☆</span><span>Save Favourite</span>`;
}

function paintForecast() {
  const host = dom.forecastWrap;

  if (appStore.forecastPhase === 'loading') {
    dom.forecastMeta.textContent = 'Refreshing forecast...';
    host.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 animate-pulse">
        <div class="h-44 rounded-2xl bg-zinc-200 dark:bg-zinc-800"></div>
        <div class="lg:col-span-2 h-44 rounded-2xl bg-zinc-200 dark:bg-zinc-800"></div>
      </div>
    `;
    return;
  }

  if (appStore.forecastPhase === 'error') {
    dom.forecastMeta.textContent = 'Forecast unavailable';
    host.innerHTML = `
      <div class="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="space-y-1">
          <p class="font-semibold text-sm text-rose-700 dark:text-rose-300">Could not load weather forecast.</p>
          <p class="text-xs text-rose-600/90 dark:text-rose-400">${sanitize(appStore.forecastMsg)}</p>
        </div>
        <button type="button" data-action="retry-weather" class="px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white shrink-0">Retry</button>
      </div>
    `;
    return;
  }

  if (appStore.forecastPhase !== 'success' || !appStore.forecastPayload) {
    host.innerHTML = `<div class="p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center text-sm text-zinc-500">Pick a city to view live conditions.</div>`;
    return;
  }

  const { current, daily } = appStore.forecastPayload;
  const meta = resolveWeatherMeta(current.weather_code);
  const rainChance = daily.precipitation_probability_max?.[0] ?? 0;
  const sunriseTime = extractClockTime(daily.sunrise?.[0]);
  const sunsetTime = extractClockTime(daily.sunset?.[0]);

  dom.forecastMeta.textContent = `Updated ${appStore.forecastStamp} • Open-Meteo`;

  const dayTiles = daily.time
    .slice(0, 7)
    .map((dateText, idx) => {
      const tileMeta = resolveWeatherMeta(daily.weather_code[idx]);
      return `
        <div class="min-w-[120px] lg:min-w-0 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 text-center space-y-1.5">
          <p class="text-xs font-semibold">${shortDayName(dateText, idx)}</p>
          <p class="text-2xl" aria-hidden="true">${tileMeta.icon}</p>
          <p class="text-xs text-zinc-500 dark:text-zinc-400 truncate" title="${sanitize(tileMeta.label)}">${sanitize(tileMeta.label)}</p>
          <p class="text-sm font-bold">${Math.round(daily.temperature_2m_max[idx])}° <span class="text-zinc-400 font-normal">/ ${Math.round(daily.temperature_2m_min[idx])}°</span></p>
          <p class="text-[11px] text-teal-600 dark:text-teal-400">💧 ${daily.precipitation_probability_max?.[idx] ?? 0}%</p>
        </div>
      `;
    })
    .join('');

  host.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-4 bg-gradient-to-br ${meta.gradient} text-white rounded-2xl p-6 shadow-sm flex flex-col justify-between">
        <div class="flex items-start justify-between">
          <div>
            <p class="text-xs uppercase tracking-wider text-white/80">Now</p>
            <p class="text-5xl font-extrabold mt-1">${Math.round(current.temperature_2m)}°C</p>
            <p class="text-sm font-medium mt-1 text-white/95">${sanitize(meta.label)}</p>
          </div>
          <span class="text-5xl" aria-hidden="true">${meta.icon}</span>
        </div>
        <div class="mt-6 pt-3 border-t border-white/20 flex items-center justify-between text-xs text-white/90">
          <span>Rise: ${sunriseTime}</span>
          <span>Set: ${sunsetTime}</span>
        </div>
      </div>

      <div class="lg:col-span-8 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm grid grid-cols-2 sm:grid-cols-4 gap-3 items-center">
        <div class="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/70">
          <p class="text-xs text-zinc-500">Humidity</p>
          <p class="text-xl font-bold mt-1">${current.relative_humidity_2m}%</p>
        </div>
        <div class="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/70">
          <p class="text-xs text-zinc-500">Wind</p>
          <p class="text-xl font-bold mt-1">${Math.round(current.wind_speed_10m)} km/h</p>
        </div>
        <div class="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/70">
          <p class="text-xs text-zinc-500">Precip.</p>
          <p class="text-xl font-bold mt-1">${rainChance}%</p>
        </div>
        <div class="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/70">
          <p class="text-xs text-zinc-500">Feels Like</p>
          <p class="text-xl font-bold mt-1">${Math.round(current.apparent_temperature)}°C</p>
        </div>
      </div>
    </div>

    <div class="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm">
      <h3 class="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">7-Day Outlook</h3>
      <div class="flex lg:grid lg:grid-cols-7 gap-3 overflow-x-auto pb-2 lg:pb-0">${dayTiles}</div>
    </div>
  `;
}

function paintFxPanel() {
  dom.fxErrorBox.textContent = appStore.fxInputError || '';
  dom.fxErrorBox.classList.toggle('hidden', !appStore.fxInputError);

  const busy = appStore.fxPhase === 'loading';
  dom.fxSubmitBtn.disabled = busy;
  dom.fxSubmitBtn.textContent = busy ? 'Converting...' : 'Convert';

  if (busy) {
    dom.fxOutputBox.innerHTML = `
      <div class="flex items-center gap-2 py-2 text-sm text-teal-600 dark:text-teal-400">
        <span class="w-4 h-4 border-2 border-teal-600 dark:border-teal-400 border-t-transparent rounded-full animate-spin"></span>
        <span>Fetching exchange rate...</span>
      </div>
    `;
    return;
  }

  if (appStore.fxPhase === 'error') {
    dom.fxOutputBox.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="space-y-0.5">
          <p class="text-xs font-semibold text-rose-600 dark:text-rose-400">Conversion failed.</p>
          <p class="text-xs text-zinc-500">${sanitize(appStore.fxMsg)}</p>
        </div>
        <button type="button" data-action="retry-currency" class="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white shrink-0">Retry</button>
      </div>
    `;
    return;
  }

  if (appStore.fxPhase === 'success' && appStore.fxPayload) {
    const { amount, from, to, convertedAmount, unitRate, date } = appStore.fxPayload;
    dom.fxOutputBox.innerHTML = `
      <p class="text-xs text-zinc-500">${sanitize(formatMoney(amount, from))} equals</p>
      <p class="text-2xl font-extrabold text-teal-700 dark:text-teal-400">${sanitize(formatMoney(convertedAmount, to))}</p>
      <p class="text-xs text-zinc-500">1 ${sanitize(from)} = ${unitRate.toFixed(4)} ${sanitize(to)} • As of ${sanitize(date || 'Latest')}</p>
    `;
    return;
  }

  dom.fxOutputBox.innerHTML = `<p class="text-xs text-zinc-500">Enter an amount and click Convert.</p>`;
}

function paintBudgetPanel() {
  const cap = appStore.spendingCap;
  const spent = appStore.planItems.reduce((acc, row) => acc + (Number(row.cost) || 0), 0);
  const balance = cap - spent;
  const dayCount = new Set(appStore.planItems.map((row) => row.date)).size;
  const avgPerDay = dayCount > 0 ? spent / dayCount : 0;
  const ratio = cap > 0 ? (spent / cap) * 100 : 0;
  const barWidth = Math.min(100, Math.max(0, ratio));
  const exceeded = balance < 0;

  const byTag = appStore.planItems.reduce((map, row) => {
    const price = Number(row.cost) || 0;
    if (price > 0) map[row.category] = (map[row.category] || 0) + price;
    return map;
  }, {});

  dom.capUsagePill.textContent = `${Math.round(ratio)}% Used`;
  dom.capUsagePill.className = `text-xs font-semibold px-2.5 py-1 rounded-full ${
    exceeded
      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
      : ratio >= 80
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
  }`;

  const barTone = exceeded ? 'bg-rose-600' : ratio >= 80 ? 'bg-amber-500' : 'bg-teal-600';

  const breakdownChips = Object.entries(byTag)
    .sort((a, b) => b[1] - a[1])
    .map(([tag, sum]) => `<span class="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">${sanitize(tag)}: ${formatMoney(sum, 'EUR')}</span>`)
    .join('');

  dom.capSummaryWrap.innerHTML = `
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div class="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/70">
        <p class="text-xs text-zinc-500">Total Cap</p>
        <p class="text-base font-bold mt-0.5">${formatMoney(cap, 'EUR')}</p>
      </div>
      <div class="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/70">
        <p class="text-xs text-zinc-500">Planned</p>
        <p class="text-base font-bold mt-0.5 text-teal-700 dark:text-teal-400">${formatMoney(spent, 'EUR')}</p>
      </div>
      <div class="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/70">
        <p class="text-xs text-zinc-500">${exceeded ? 'Over By' : 'Left'}</p>
        <p class="text-base font-bold mt-0.5 ${exceeded ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">${formatMoney(Math.abs(balance), 'EUR')}</p>
      </div>
      <div class="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/70">
        <p class="text-xs text-zinc-500">Daily Avg</p>
        <p class="text-base font-bold mt-0.5">${formatMoney(avgPerDay, 'EUR')}</p>
      </div>
    </div>

    <div class="space-y-1.5">
      <div class="flex justify-between text-xs text-zinc-500">
        <span>Utilization</span>
        <span>${formatMoney(spent, 'EUR')} / ${formatMoney(cap, 'EUR')}</span>
      </div>
      <div class="w-full h-2.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
        <div class="h-full ${barTone} rounded-full transition-all duration-300" style="width: ${barWidth}%"></div>
      </div>
    </div>

    <div class="flex flex-wrap gap-2 text-xs">
      ${breakdownChips || '<span class="text-zinc-400">No expenses logged yet.</span>'}
    </div>
  `;

  const currentRecord = appStore.savedTripsList.find((t) => t.id === appStore.currentTripId);
  const daysText = dayCount === 1 ? '1 Day' : `${dayCount} Days`;
  dom.drawerTripLabel.textContent = currentRecord ? currentRecord.name : `${appStore.currentCity.name} Draft`;
  dom.drawerTripSummary.textContent = `${daysText} • Budget: ${formatMoney(cap, 'EUR')}`;
  dom.workspaceStatusPill.textContent = currentRecord ? 'Saved' : 'Unsaved';
  dom.workspaceStatusPill.className = currentRecord
    ? 'text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
    : 'text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300';
}

function paintSchedule() {
  const { date: dateQuery, category: catQuery } = appStore.planFilters;

  const visibleItems = appStore.planItems.filter((row) => {
    const okDate = !dateQuery || row.date === dateQuery;
    const okCat = catQuery === 'all' || row.category === catQuery;
    return okDate && okCat;
  });

  const total = appStore.planItems.length;
  dom.scheduleMeta.textContent =
    visibleItems.length === total
      ? `${total} ${total === 1 ? 'activity' : 'activities'} scheduled`
      : `Showing ${visibleItems.length} of ${total} activities`;

  let html = '';

  if (visibleItems.length === 0) {
    const filtered = Boolean(dateQuery || catQuery !== 'all');
    html = `
      <div class="p-8 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-dashed border-zinc-300 dark:border-zinc-700 text-center space-y-2">
        <p class="text-sm font-semibold">${filtered ? 'No activities match these filters.' : 'Your schedule is empty.'}</p>
        <p class="text-xs text-zinc-500">${filtered ? 'Reset the date or category filter to view all items.' : 'Use "+ Add Activity" to start planning.'}</p>
        ${filtered ? `<button type="button" data-action="clear-itinerary-filters" class="mt-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white">Reset Filters</button>` : ''}
      </div>
    `;
  } else {
    const buckets = visibleItems.reduce((map, row) => {
      if (!map[row.date]) map[row.date] = [];
      map[row.date].push(row);
      return map;
    }, {});

    const orderedDates = Object.keys(buckets).sort((a, b) => a.localeCompare(b));

    html = orderedDates
      .map((isoDate, idx) => {
        const dayList = buckets[isoDate].sort((a, b) => a.startTime.localeCompare(b.startTime));
        const dayCost = dayList.reduce((acc, row) => acc + (Number(row.cost) || 0), 0);

        const rowHtml = dayList
          .map((row) => {
            const badgeTone = TAG_STYLES[row.category] || TAG_STYLES.Other;
            return `
              <article data-activity-id="${sanitize(row.id)}" class="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="space-y-1 min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-semibold px-2 py-0.5 rounded-md bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">${toTwelveHour(row.startTime)} – ${toTwelveHour(row.endTime)}</span>
                    <span class="text-xs font-medium px-2 py-0.5 rounded-md ${badgeTone}">${sanitize(row.category)}</span>
                  </div>
                  <h4 class="font-semibold text-base break-words">${sanitize(row.title)}</h4>
                  <p class="text-xs text-zinc-500 dark:text-zinc-400 break-words">📍 ${sanitize(row.location)}${row.notes ? ` • ${sanitize(row.notes)}` : ''}</p>
                </div>

                <div class="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span class="font-bold text-sm">${formatMoney(row.cost, 'EUR')}</span>
                  <div class="flex items-center gap-1.5">
                    <button type="button" data-action="edit-activity" data-activity-id="${sanitize(row.id)}" class="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-600 hover:bg-zinc-200 dark:hover:bg-zinc-700">Edit</button>
                    <button type="button" data-action="delete-activity" data-activity-id="${sanitize(row.id)}" class="px-2.5 py-1.5 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/50">Delete</button>
                  </div>
                </div>
              </article>
            `;
          })
          .join('');

        return `
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-sm font-bold text-zinc-700 dark:text-zinc-200">Day ${idx + 1} — ${humanDate(isoDate)}</h3>
              <span class="text-xs font-semibold text-zinc-500">${dayList.length} ${dayList.length === 1 ? 'Item' : 'Items'} • Total: ${formatMoney(dayCost, 'EUR')}</span>
            </div>
            <div class="space-y-2.5">${rowHtml}</div>
          </div>
        `;
      })
      .join('');
  }

  dom.scheduleFeed.innerHTML = html;
  if (dom.fullScheduleFeed) dom.fullScheduleFeed.innerHTML = html;
}

function paintTrips() {
  dom.tripBadgeCount.textContent = String(appStore.savedTripsList.length);

  if (appStore.savedTripsList.length === 0) {
    dom.tripsGrid.innerHTML = `
      <div class="md:col-span-2 p-8 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-dashed border-zinc-300 dark:border-zinc-700 text-center space-y-2">
        <p class="text-sm font-semibold">No saved trips yet.</p>
        <p class="text-xs text-zinc-500">Click "+ Save Current Trip" to store a snapshot locally.</p>
      </div>
    `;
  } else {
    dom.tripsGrid.innerHTML = appStore.savedTripsList
      .map((trip) => {
        const isCurrent = trip.id === appStore.currentTripId;
        const totalCost = trip.activities.reduce((acc, a) => acc + (Number(a.cost) || 0), 0);
        const cityText = trip.destination.country
          ? `${trip.destination.name}, ${trip.destination.country}`
          : trip.destination.name;

        return `
          <article class="p-5 rounded-2xl border ${isCurrent ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/20' : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60'} flex flex-col justify-between gap-4">
            <div class="space-y-2">
              <div class="flex items-start justify-between gap-2">
                <h3 class="font-bold text-base break-words">${sanitize(trip.name)}</h3>
                ${isCurrent ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-600 text-white shrink-0">Active</span>` : ''}
              </div>
              <p class="text-xs font-medium text-teal-700 dark:text-teal-400">📍 ${sanitize(cityText)}</p>
              <p class="text-xs text-zinc-500">🗓️ ${humanDate(trip.startDate)} → ${humanDate(trip.endDate)}</p>
              <div class="flex flex-wrap gap-2 text-xs pt-1">
                <span class="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700">${trip.activities.length} items</span>
                <span class="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700">Cap: ${formatMoney(trip.budget, 'EUR')}</span>
                <span class="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700">Spent: ${formatMoney(totalCost, 'EUR')}</span>
              </div>
              ${trip.notes ? `<p class="text-xs text-zinc-500 line-clamp-2 pt-1">${sanitize(trip.notes)}</p>` : ''}
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-700">
              <span class="text-[11px] text-zinc-400">Saved ${humanDate(trip.createdAt)}</span>
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" data-action="open-trip" data-trip-id="${sanitize(trip.id)}" class="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white">Open</button>
                <button type="button" data-action="edit-trip" data-trip-id="${sanitize(trip.id)}" class="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-600 hover:bg-zinc-200 dark:hover:bg-zinc-700">Edit</button>
                <button type="button" data-action="duplicate-trip" data-trip-id="${sanitize(trip.id)}" class="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-600 hover:bg-zinc-200 dark:hover:bg-zinc-700">Clone</button>
                <button type="button" data-action="delete-trip" data-trip-id="${sanitize(trip.id)}" class="px-2.5 py-1.5 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/50">Delete</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  if (appStore.pinnedCities.length === 0) {
    dom.pinsWrap.innerHTML = `<p class="text-xs text-zinc-500">No pinned cities yet. Star any city from the dashboard banner.</p>`;
  } else {
    dom.pinsWrap.innerHTML = appStore.pinnedCities
      .map(
        (pin, idx) => `
          <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs">
            <button type="button" data-action="load-favourite" data-fav-index="${idx}" class="font-semibold hover:text-teal-600 dark:hover:text-teal-400">
              ★ ${sanitize(pin.name)}${pin.country ? `, ${sanitize(pin.country)}` : ''}
            </button>
            <button type="button" data-action="remove-favourite" data-fav-index="${idx}" aria-label="Unpin" class="text-zinc-400 hover:text-rose-500">✕</button>
          </div>
        `
      )
      .join('');
  }
}

function notify(message, kind = 'info') {
  const palette = {
    info: 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900',
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
  };

  const bubble = document.createElement('div');
  bubble.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-sm font-medium transition-opacity duration-200 ${palette[kind] || palette.info}`;
  bubble.textContent = message;
  dom.toastHost.appendChild(bubble);

  setTimeout(() => {
    bubble.classList.add('opacity-0');
    setTimeout(() => bubble.remove(), 200);
  }, 3000);
}

/* --- State mutations & workflows --- */
function switchScreen(screenKey) {
  appStore.activeScreen = screenKey;
  appStore.drawerOpen = false;
  paintScreen();
  paintDrawer();
}

function setDrawerState(explicit) {
  appStore.drawerOpen = typeof explicit === 'boolean' ? explicit : !appStore.drawerOpen;
  paintDrawer();
}

function flipColorMode() {
  appStore.colorMode = appStore.colorMode === 'light' ? 'dark' : 'light';
  localStorage.setItem(CACHE_KEYS.APPEARANCE, appStore.colorMode);
  paintColorMode();
}

function toggleCityPin() {
  const city = appStore.currentCity;
  if (!city) return;

  if (isCityPinned(city)) {
    appStore.pinnedCities = appStore.pinnedCities.filter(
      (entry) => !(entry.name === city.name && entry.country_code === city.country_code)
    );
    notify(`Unpinned ${city.name}.`);
  } else {
    appStore.pinnedCities = [...appStore.pinnedCities, { ...city }];
    notify(`Pinned ${city.name}.`, 'success');
  }

  savePinsToCache();
  paintCityHero();
  paintTrips();
}

function openNewPlanDialog() {
  appStore.targetPlanId = null;
  dom.planForm.reset();
  showPlanError(null);
  dom.planModalHeading.textContent = 'Add Activity';
  dom.planSaveBtn.textContent = 'Save Activity';
  dom.planDateField.value =
    appStore.planFilters.date ||
    appStore.planItems[0]?.date ||
    new Date().toISOString().split('T')[0];

  appStore.planDialogOpen = true;
  paintPlanDialog();
  dom.planTitleField.focus();
}

function openEditPlanDialog(planId) {
  const item = appStore.planItems.find((row) => row.id === planId);
  if (!item) return;

  appStore.targetPlanId = item.id;
  showPlanError(null);
  dom.planModalHeading.textContent = 'Edit Activity';
  dom.planSaveBtn.textContent = 'Update Activity';

  dom.planTitleField.value = item.title;
  dom.planDateField.value = item.date;
  dom.planStartField.value = item.startTime;
  dom.planEndField.value = item.endTime;
  dom.planLocField.value = item.location;
  dom.planCatField.value = item.category;
  dom.planCostField.value = item.cost;
  dom.planNotesField.value = item.notes || '';

  appStore.planDialogOpen = true;
  paintPlanDialog();
  dom.planTitleField.focus();
}

function dismissPlanDialog() {
  appStore.planDialogOpen = false;
  appStore.targetPlanId = null;
  dom.planForm.reset();
  showPlanError(null);
  paintPlanDialog();
}

function commitPlanForm() {
  const rawCost = dom.planCostField.value.trim();
  const draft = {
    title: dom.planTitleField.value.trim(),
    date: dom.planDateField.value,
    startTime: dom.planStartField.value,
    endTime: dom.planEndField.value,
    location: dom.planLocField.value.trim(),
    category: dom.planCatField.value,
    cost: rawCost === '' ? 0 : Number(rawCost),
    notes: dom.planNotesField.value.trim(),
  };

  const problem = checkPlanDraft(draft, appStore.targetPlanId);
  if (problem) {
    showPlanError(problem);
    return;
  }

  if (appStore.targetPlanId) {
    appStore.planItems = appStore.planItems.map((row) =>
      row.id === appStore.targetPlanId ? { ...row, ...draft } : row
    );
    notify(`Updated "${draft.title}".`, 'success');
  } else {
    appStore.planItems = [...appStore.planItems, { id: `plan-${Date.now()}`, ...draft }];
    notify(`Added "${draft.title}".`, 'success');
  }

  dismissPlanDialog();
  paintSchedule();
  paintBudgetPanel();
  mirrorActiveTrip();
}

function removePlanItem(planId) {
  const match = appStore.planItems.find((row) => row.id === planId);
  if (!match) return;

  appStore.planItems = appStore.planItems.filter((row) => row.id !== planId);
  paintSchedule();
  paintBudgetPanel();
  mirrorActiveTrip();
  notify(`Removed "${match.title}".`, 'info');
}

function openTripDialog(editId = null) {
  showTripError(null);
  dom.tripForm.reset();

  if (editId) {
    const trip = appStore.savedTripsList.find((t) => t.id === editId);
    if (!trip) return;
    appStore.targetTripId = trip.id;
    dom.tripModalHeading.textContent = 'Edit Trip';
    dom.tripSaveBtn.textContent = 'Update Trip';
    dom.tripNameField.value = trip.name;
    dom.tripStartField.value = trip.startDate;
    dom.tripEndField.value = trip.endDate;
    dom.tripCapField.value = trip.budget;
    dom.tripNotesField.value = trip.notes || '';
  } else {
    appStore.targetTripId = null;
    dom.tripModalHeading.textContent = 'Save Trip';
    dom.tripSaveBtn.textContent = 'Save Trip';
    const sorted = appStore.planItems.map((a) => a.date).sort();
    const todayIso = new Date().toISOString().split('T')[0];
    dom.tripNameField.value = `${appStore.currentCity.name} Trip`;
    dom.tripStartField.value = sorted[0] || todayIso;
    dom.tripEndField.value = sorted[sorted.length - 1] || todayIso;
    dom.tripCapField.value = appStore.spendingCap;
  }

  appStore.tripDialogOpen = true;
  paintTripDialog();
  dom.tripNameField.focus();
}

function dismissTripDialog() {
  appStore.tripDialogOpen = false;
  appStore.targetTripId = null;
  dom.tripForm.reset();
  showTripError(null);
  paintTripDialog();
}

function commitTripForm() {
  const draft = {
    name: dom.tripNameField.value.trim(),
    startDate: dom.tripStartField.value,
    endDate: dom.tripEndField.value,
    budget: Number(dom.tripCapField.value),
    notes: dom.tripNotesField.value.trim(),
  };

  const problem = checkTripDraft(draft);
  if (problem) {
    showTripError(problem);
    return;
  }

  if (appStore.targetTripId) {
    appStore.savedTripsList = appStore.savedTripsList.map((t) =>
      t.id === appStore.targetTripId ? { ...t, ...draft } : t
    );
    if (appStore.currentTripId === appStore.targetTripId) {
      appStore.spendingCap = draft.budget;
      dom.capField.value = draft.budget;
    }
    notify(`Updated "${draft.name}".`, 'success');
  } else {
    const entry = {
      id: `trip-${Date.now()}`,
      ...draft,
      destination: { ...appStore.currentCity },
      activities: appStore.planItems.map((a) => ({ ...a })),
      createdAt: new Date().toISOString().split('T')[0],
    };
    appStore.savedTripsList = [entry, ...appStore.savedTripsList];
    appStore.currentTripId = entry.id;
    appStore.spendingCap = draft.budget;
    dom.capField.value = draft.budget;
    notify(`Saved "${entry.name}".`, 'success');
  }

  saveTripsToCache();
  dismissTripDialog();
  paintTrips();
  paintBudgetPanel();
}

function loadTripRecord(tripId) {
  const trip = appStore.savedTripsList.find((t) => t.id === tripId);
  if (!trip) return;

  appStore.currentTripId = trip.id;
  appStore.currentCity = { ...trip.destination };
  appStore.spendingCap = Number(trip.budget) || 1500;
  appStore.planItems = trip.activities.map((a) => ({ ...a }));
  dom.capField.value = appStore.spendingCap;

  saveTripsToCache();
  paintCityHero();
  paintSchedule();
  paintBudgetPanel();
  paintTrips();
  switchScreen('dashboard');

  loadForecast(appStore.currentCity);
  autoSelectCityCurrency(appStore.currentCity);
  notify(`Loaded "${trip.name}".`, 'success');
}

function cloneTripRecord(tripId) {
  const origin = appStore.savedTripsList.find((t) => t.id === tripId);
  if (!origin) return;

  const duplicate = {
    ...origin,
    id: `trip-${Date.now()}`,
    name: `${origin.name} (Copy)`,
    destination: { ...origin.destination },
    activities: origin.activities.map((a, i) => ({ ...a, id: `plan-${Date.now()}-${i}` })),
    createdAt: new Date().toISOString().split('T')[0],
  };

  appStore.savedTripsList = [duplicate, ...appStore.savedTripsList];
  saveTripsToCache();
  paintTrips();
  notify(`Cloned "${origin.name}".`, 'success');
}

function removeTripRecord(tripId) {
  const target = appStore.savedTripsList.find((t) => t.id === tripId);
  if (!target) return;

  appStore.savedTripsList = appStore.savedTripsList.filter((t) => t.id !== tripId);
  if (appStore.currentTripId === tripId) {
    appStore.currentTripId = null;
  }

  saveTripsToCache();
  paintTrips();
  paintBudgetPanel();
  notify(`Deleted "${target.name}".`, 'info');
}

function wipeLocalCache() {
  Object.values(CACHE_KEYS).forEach((k) => localStorage.removeItem(k));
  appStore.savedTripsList = [];
  appStore.currentTripId = null;
  appStore.pinnedCities = [];
  appStore.currentCity = { ...INITIAL_CITY };
  appStore.spendingCap = 1500;
  appStore.planItems = STARTER_PLANS.map((a) => ({ ...a }));
  dom.capField.value = 1500;

  paintCityHero();
  paintSchedule();
  paintBudgetPanel();
  paintTrips();
  loadForecast(appStore.currentCity);
  notify('Local storage cleared.', 'info');
}

function syncFilterControls(dateVal, catVal) {
  appStore.planFilters.date = dateVal;
  appStore.planFilters.category = catVal;
  dom.homeDateFilter.value = dateVal;
  dom.homeCatFilter.value = catVal;
  if (dom.fullDateFilter) dom.fullDateFilter.value = dateVal;
  if (dom.fullCatFilter) dom.fullCatFilter.value = catVal;
  paintSchedule();
}

function mirrorSearchFields(val, originInput) {
  [dom.topSearchField, dom.homeSearchField, dom.exploreSearchField].forEach((field) => {
    if (field && field !== originInput) field.value = val;
  });
}

function autoSelectCityCurrency(city) {
  const code = REGION_CURRENCY[city?.country_code];
  if (!code) return;
  const fromVal = dom.fxFromSelect.value;
  if (code !== fromVal) {
    dom.fxToSelect.value = code;
    convertCurrency(dom.fxAmountField.value, fromVal, code);
  }
}

function activateCity(city) {
  if (!city) return;
  appStore.currentCity = { ...city };
  appStore.lookupPhase = 'idle';
  appStore.lookupHits = [];
  appStore.lookupTerm = '';

  mirrorSearchFields('', null);
  paintCityHero();
  paintLookupResults();
  mirrorActiveTrip();

  if (appStore.activeScreen !== 'dashboard') switchScreen('dashboard');

  notify(`Switched to ${city.name}${city.country ? `, ${city.country}` : ''}.`, 'success');
  loadForecast(city);
  autoSelectCityCurrency(city);
}

/* --- Wire up events --- */
function bindEvents() {
  document.addEventListener('click', (evt) => {
    const navBtn = evt.target.closest('[data-nav]');
    if (navBtn) {
      evt.preventDefault();
      switchScreen(navBtn.dataset.nav);
      return;
    }

    const trigger = evt.target.closest('[data-action]');
    if (!trigger) return;

    const cmd = trigger.dataset.action;

    if (cmd === 'select-destination') {
      activateCity(appStore.lookupHits[Number(trigger.dataset.resultIndex)]);
    } else if (cmd === 'retry-search') {
      searchCities(appStore.lookupTerm);
    } else if (cmd === 'retry-weather') {
      loadForecast(appStore.currentCity);
    } else if (cmd === 'retry-currency') {
      const { amount, from, to } = appStore.previousFxRequest;
      convertCurrency(amount, from, to);
    } else if (cmd === 'open-add-activity') {
      openNewPlanDialog();
    } else if (cmd === 'edit-activity') {
      openEditPlanDialog(trigger.dataset.activityId);
    } else if (cmd === 'delete-activity') {
      removePlanItem(trigger.dataset.activityId);
    } else if (cmd === 'clear-itinerary-filters') {
      syncFilterControls('', 'all');
    } else if (cmd === 'toggle-favourite') {
      toggleCityPin();
    } else if (cmd === 'load-favourite') {
      activateCity(appStore.pinnedCities[Number(trigger.dataset.favIndex)]);
    } else if (cmd === 'remove-favourite') {
      const idx = Number(trigger.dataset.favIndex);
      appStore.pinnedCities.splice(idx, 1);
      savePinsToCache();
      paintCityHero();
      paintTrips();
    } else if (cmd === 'open-save-trip') {
      openTripDialog(null);
    } else if (cmd === 'open-trip') {
      loadTripRecord(trigger.dataset.tripId);
    } else if (cmd === 'edit-trip') {
      openTripDialog(trigger.dataset.tripId);
    } else if (cmd === 'duplicate-trip') {
      cloneTripRecord(trigger.dataset.tripId);
    } else if (cmd === 'delete-trip') {
      removeTripRecord(trigger.dataset.tripId);
    } else if (cmd === 'reset-storage') {
      wipeLocalCache();
    }
  });

  // Drawer & color mode
  dom.drawerToggleBtn.addEventListener('click', () => setDrawerState());
  dom.drawerCloseBtn.addEventListener('click', () => setDrawerState(false));
  dom.drawerOverlay.addEventListener('click', () => setDrawerState(false));
  dom.modeToggleBtn.addEventListener('click', flipColorMode);

  // Manual data refresh
  dom.syncBtn.addEventListener('click', () => {
    paintCityHero();
    loadForecast(appStore.currentCity);
    convertCurrency(dom.fxAmountField.value, dom.fxFromSelect.value, dom.fxToSelect.value);
    notify('Refreshing live weather and FX rates...');
  });

  // Linked city search inputs
  [dom.topSearchField, dom.homeSearchField, dom.exploreSearchField].forEach((field) => {
    if (!field) return;
    field.addEventListener('input', (evt) => {
      mirrorSearchFields(evt.target.value, field);
      scheduleCityLookup(evt.target.value);
    });
  });

  [
    { form: dom.topSearchForm, field: dom.topSearchField },
    { form: dom.homeSearchForm, field: dom.homeSearchField },
    { form: dom.exploreSearchForm, field: dom.exploreSearchField },
  ].forEach(({ form, field }) => {
    if (!form || !field) return;
    form.addEventListener('submit', (evt) => {
      evt.preventDefault();
      clearTimeout(debounceHandle);
      if (appStore.activeScreen !== 'dashboard' && appStore.activeScreen !== 'search') {
        switchScreen('dashboard');
      }
      searchCities(field.value);
    });
  });

  // Currency converter events
  dom.fxForm.addEventListener('submit', (evt) => {
    evt.preventDefault();
    convertCurrency(dom.fxAmountField.value, dom.fxFromSelect.value, dom.fxToSelect.value);
  });

  dom.fxFlipBtn.addEventListener('click', () => {
    const oldFrom = dom.fxFromSelect.value;
    const oldTo = dom.fxToSelect.value;
    dom.fxFromSelect.value = oldTo;
    dom.fxToSelect.value = oldFrom;
    convertCurrency(dom.fxAmountField.value, oldTo, oldFrom);
  });

  [dom.fxAmountField, dom.fxFromSelect, dom.fxToSelect].forEach((ctrl) => {
    ctrl.addEventListener('input', () => {
      if (appStore.fxInputError) {
        appStore.fxInputError = null;
        paintFxPanel();
      }
    });
  });

  // Spending cap update
  dom.capForm.addEventListener('submit', (evt) => {
    evt.preventDefault();
    const numeric = Number(dom.capField.value);
    if (Number.isNaN(numeric) || numeric <= 0) {
      notify('Enter a budget limit greater than zero.', 'error');
      return;
    }
    appStore.spendingCap = numeric;
    paintBudgetPanel();
    mirrorActiveTrip();
    notify(`Spending cap set to ${formatMoney(numeric, 'EUR')}.`, 'success');
  });

  // Filter controls
  dom.homeDateFilter.addEventListener('change', (e) => syncFilterControls(e.target.value, appStore.planFilters.category));
  dom.homeCatFilter.addEventListener('change', (e) => syncFilterControls(appStore.planFilters.date, e.target.value));
  if (dom.fullDateFilter) {
    dom.fullDateFilter.addEventListener('change', (e) => syncFilterControls(e.target.value, appStore.planFilters.category));
  }
  if (dom.fullCatFilter) {
    dom.fullCatFilter.addEventListener('change', (e) => syncFilterControls(appStore.planFilters.date, e.target.value));
  }

  // Activity modal listeners
  dom.planCloseBtn.addEventListener('click', dismissPlanDialog);
  dom.planCancelBtn.addEventListener('click', dismissPlanDialog);
  dom.planModal.addEventListener('click', (e) => {
    if (e.target === dom.planModal) dismissPlanDialog();
  });
  dom.planForm.addEventListener('submit', (e) => {
    e.preventDefault();
    commitPlanForm();
  });

  // Trip modal listeners
  dom.tripCloseBtn.addEventListener('click', dismissTripDialog);
  dom.tripCancelBtn.addEventListener('click', dismissTripDialog);
  dom.tripModal.addEventListener('click', (e) => {
    if (e.target === dom.tripModal) dismissTripDialog();
  });
  dom.tripForm.addEventListener('submit', (e) => {
    e.preventDefault();
    commitTripForm();
  });

  // Close overlays on Escape
  document.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape') {
      if (appStore.planDialogOpen) dismissPlanDialog();
      if (appStore.tripDialogOpen) dismissTripDialog();
      if (appStore.drawerOpen) setDrawerState(false);
    }
  });
}

/* --- Bootstrapping --- */
function startApp() {
  hydrateFromStorage();
  paintScreen();
  paintColorMode();
  paintDrawer();
  paintPlanDialog();
  paintTripDialog();
  paintCityHero();
  paintLookupResults();
  paintSchedule();
  paintBudgetPanel();
  paintTrips();
  bindEvents();

  loadForecast(appStore.currentCity);
  convertCurrency(dom.fxAmountField.value, dom.fxFromSelect.value, dom.fxToSelect.value);
}

document.addEventListener('DOMContentLoaded', startApp);