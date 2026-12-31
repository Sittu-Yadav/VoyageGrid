VoyageGrid — Travel & Itinerary Hub

VoyageGrid is a modern, browser-based travel planning dashboard designed to help travelers research destinations, monitor live weather and exchange rates, track budgets, and build conflict-free day-by-day itineraries—all within a single responsive interface.

Problem Statement

Planning a trip often involves juggling multiple disconnected tools: a weather app for forecasts, a currency converter for exchange rates, a spreadsheet for budgeting, and a notes app for daily schedules. Switching between these tools makes it easy to miss schedule overlaps, miscalculate trip costs, or lose track of travel ideas.

VoyageGrid solves this by consolidating destination discovery, real-time travel data, budget tracking, and itinerary management into one unified, offline-persistent web workspace.

Features

Global City Search: Search destinations worldwide with debounced typeahead lookup, displaying coordinates, population, and country details.

Live Weather & 7-Day Outlook: View current conditions (temperature, humidity, wind speed, precipitation probability, feels-like temperature, sunrise/sunset) and a 7-day forecast for the selected city.

Real-Time FX Currency Converter: Convert travel budgets across 11 major currencies (INR, USD, EUR, GBP, JPY, AUD, CAD, CHF, SGD, THB, KRW) with automatic destination currency syncing, swap controls, and input validation.

Spending & Budget Tracker: Set a total trip budget cap and automatically monitor planned spending, remaining balance, daily average cost, utilization progress bar, and category breakdowns.

Day-Wise Itinerary Planner: Add, edit, and delete activities organized chronologically by date and time, complete with:

Automatic time-conflict detection to prevent overlapping activities.

Filtering by date and category (Sightseeing, Food, Shopping, Adventure, Transport, Hotel, Other).

Saved Trips & Pinned Destinations: Save complete trip snapshots (destination, dates, budget, notes, and activities) to localStorage. Open, edit, clone, or delete trips anytime, and pin favourite cities for quick switching.

Light & Dark Theme: Toggle smoothly between light and dark modes with preference persistence.

Zero-Backend Persistence: All trips, pinned cities, and theme preferences are stored locally in the browser with automatic corruption recovery.

APIs Used

VoyageGrid integrates three free, no-key-required public APIs:

API

Endpoint

Purpose

Open-Meteo Geocoding API

https://geocoding-api.open-meteo.com/v1/search

City search, coordinates, timezone, country code, and population data.

Open-Meteo Weather Forecast API

https://api.open-meteo.com/v1/forecast

Current weather metrics, WMO weather codes, sunrise/sunset, and 7-day daily forecasts.

Frankfurter FX API

https://api.frankfurter.dev/v1/latest

Live currency exchange rates and conversions between supported currencies.

How to Run the Project

No build tools, package managers, or API keys are required.

Clone or download the repository containing:

travelplannerVI.html

appVI.js

README.md

Open the application:

Option A (Direct): Double-click travelplannerVI.html to open it directly in any modern web browser.

Option B (Local Server - Recommended): Use the Live Server extension in VS Code, or run a quick local server from the project folder:

# Using Python 3
python -m http.server 8000


Then navigate to http://localhost:8000/travelplannerVI.html.

Internet connection: An active internet connection is needed to load Tailwind CSS (via CDN) and fetch live weather, geocoding, and currency data.

Screenshots

Replace the placeholder paths below with your actual screenshot files (e.g., inside an assets/ folder).

View

Preview

Dashboard Overview (Light Mode)



Dashboard Overview (Dark Mode)



Saved Trips & Pinned Cities



Mobile Navigation & Responsive View



Responsive Behaviour

VoyageGrid is built with Tailwind CSS using a mobile-first layout strategy:

Desktop (lg and above):

Horizontal pill-based top navigation bar for instant view switching.

12-column bento grid pairing the FX Converter (5 cols) with the Spending & Budget Tracker (7 cols).

Full 7-column grid for the 7-day weather forecast.

Tablet (sm / md):

Stacked hero metadata and adaptive 2-column grids for search results and saved trip cards.

Horizontally scrollable weather forecast strip to preserve card readability.

Mobile (< 640px):

Top navigation collapses into a slide-over drawer menu with a dimmed backdrop.

Forms, filter bars, and activity cards stack vertically for comfortable touch interaction.

Modals scale cleanly within viewport height (max-h-[90vh] overflow-y-auto).

Future Improvements

Compare Destinations View: Implement side-by-side comparison of weather, timezone differences, population, and currency rates for two selected cities.

Dynamic Budget Currency: Allow the Trip Budget Tracker and activity costs to switch dynamically from EUR to any user-selected base currency.

Export / Import Trips: Add JSON, CSV, or printable PDF export options so users can back up or share itineraries across devices.

Interactive Map Integration: Display pinned activities and city coordinates on an interactive map view.

Offline Caching: Add a Service Worker for caching the app shell and the last fetched weather/FX data.

Known Limitations

Local-Only Storage: Data is saved exclusively in the browser's localStorage (voyagegrid_*_v1). Clearing browser site data removes saved trips, and data does not sync across devices.

Fixed Budget Base Currency: Activity costs and the trip spending cap are currently formatted and calculated in Euros (EUR), regardless of the destination's local currency.

API & Rate Availability: Currency conversions rely on the Frankfurter API (European Central Bank reference rates), so some smaller regional currencies may not be available.

No User Authentication: The app does not include accounts or cloud storage.

Tailwind CDN Dependency: Styling requires an internet connection unless Tailwind CSS is compiled locally for production.
