"use strict";

const byId = id => document.getElementById(id);
const locate = byId("locate");
const label = byId("locate-label");
const status = byId("status");
const art = byId("sample-art");
const icon = byId("weather-icon");
let hasLiveResult = false;

const setText = (id, value) => { byId(id).textContent = value; };
const degrees = value => Number.isFinite(value) ? Math.round(value) + " °C" : "–";
const timeFormat = new Intl.DateTimeFormat("en-AU", {
  hour: "numeric", minute: "2-digit", timeZone: "UTC"
});

function localTime(isoTime) {
  // Open-Meteo already returns local wall-clock times with timezone=auto.
  const time = typeof isoTime === "string" && isoTime.match(/T(\d{2}):(\d{2})$/);
  if (!time || Number(time[1]) > 23 || Number(time[2]) > 59) return null;
  return timeFormat.format(Date.UTC(2000, 0, 1, Number(time[1]), Number(time[2])));
}

function conditionsFor(code, isDay) {
  if (code === 0) return [isDay ? "Clear sky" : "Clear night", isDay ? "☀️" : "🌙"];
  if (code === 1) return ["Mostly clear", isDay ? "🌤️" : "🌙"];
  if (code === 2) return ["Partly cloudy", isDay ? "⛅" : "☁️"];
  if (code === 3) return ["Overcast", "☁️"];
  if ([45, 48].includes(code)) return ["Fog", "🌫️"];
  if ([51, 53, 55].includes(code)) return ["Drizzle", "🌦️"];
  if ([56, 57].includes(code)) return ["Freezing drizzle", "🌧️"];
  if ([61, 63, 65].includes(code)) return ["Rain", "🌧️"];
  if ([66, 67].includes(code)) return ["Freezing rain", "🌧️"];
  if ([71, 73, 75, 77].includes(code)) return ["Snow", "❄️"];
  if ([80, 81, 82].includes(code)) return ["Rain showers", "🌧️"];
  if ([85, 86].includes(code)) return ["Snow showers", "❄️"];
  if ([95, 96, 99].includes(code)) return ["Thunderstorms", "⛈️"];
  return ["Conditions unavailable", "–"];
}

// Use the device clock until live weather supplies the location's solar times.
let solarClock = null;

function solarMinutes(value) {
  const match = typeof value === "string" && value.match(/T([01]\d|2[0-3]):([0-5]\d)$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function clockMinutes(now, formatter) {
  if (!formatter) return now.getHours() * 60 + now.getMinutes();
  const parts = formatter.formatToParts(now);
  const time = kind => Number(parts.find(part => part.type === kind)?.value);
  return time("hour") * 60 + time("minute");
}

function themeAt(now, clock) {
  const minute = clockMinutes(now, clock?.formatter);
  if (clock?.sunrise != null && clock.sunset != null && clock.sunrise < clock.sunset) {
    const { sunrise, sunset } = clock;
    if (minute >= sunset || minute < sunrise - 30) return "night";
    return minute < sunrise + 90 ? "morning" : "day";
  }
  if (minute < 5 * 60 || minute >= 18 * 60) return "night";
  return minute < 9 * 60 ? "morning" : "day";
}

function applyTheme() {
  const phase = themeAt(new Date(), solarClock);
  if (document.documentElement.dataset.theme !== phase) {
    document.documentElement.dataset.theme = phase;
  }
}

function setSolarClock(data) {
  let formatter;
  if (typeof data.timezone === "string") {
    try {
      formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: data.timezone, hourCycle: "h23", hour: "2-digit", minute: "2-digit"
      });
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  solarClock = formatter ? {
    formatter,
    sunrise: solarMinutes(data.daily?.sunrise?.[0]),
    sunset: solarMinutes(data.daily?.sunset?.[0])
  } : null;
  applyTheme();
}

applyTheme();
window.setInterval(applyTheme, 30_000);
document.addEventListener("visibilitychange", applyTheme);

const forecastWeekday = new Intl.DateTimeFormat("en-AU", { weekday: "short", timeZone: "UTC" });
const forecastDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

function forecastNode(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function renderForecast(daily) {
  const list = byId("forecast-days");
  const note = byId("forecast-note");
  list.replaceChildren();
  const dates = Array.isArray(daily?.time) ? daily.time.slice(0, 5) : [];
  let shown = 0;
  dates.forEach((iso, i) => {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const date = new Date(iso + "T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return;
    const [condition, emoji] = conditionsFor(daily.weather_code?.[i], true);
    const high = daily.temperature_2m_max?.[i];
    const low = daily.temperature_2m_min?.[i];
    const probability = daily.precipitation_probability_max?.[i];
    const card = document.createElement("li");
    card.className = "forecast-card";
    const day = forecastNode("h3", "", i === 0 ? "Today" : forecastWeekday.format(date));
    const dayDate = forecastNode("time", "", forecastDate.format(date));
    dayDate.dateTime = iso;
    const symbol = forecastNode("span", "forecast-icon", emoji);
    symbol.setAttribute("aria-hidden", "true");
    const temps = "High " + degrees(high) + " / Low " + degrees(low);
    const chance = Number.isFinite(probability) && probability >= 0 && probability <= 100
      ? Math.round(probability) + "% precip. chance" : "Precip. chance unavailable";
    card.append(day, dayDate, symbol, forecastNode("p", "forecast-condition", condition),
      forecastNode("p", "forecast-temperatures", temps), forecastNode("p", "forecast-chance", chance));
    list.append(card);
    shown++;
  });
  list.hidden = shown === 0;
  note.textContent = shown > 0
    ? "Local dates and daily highs/lows. Precipitation includes rain, showers or snow."
    : "Daily forecast unavailable for this location.";
}

function renderWeather(data, place) {
  const current = data?.current;
  if (!Number.isFinite(current?.temperature_2m)) {
    throw new Error("Weather data was incomplete.");
  }
  const [description, symbol] = conditionsFor(current.weather_code, current.is_day === 1);
  const time = localTime(current.time);
  setText("mode", "Current conditions");
  setText("city", place);
  setText("updated", time ? "From " + time + " local time" : "Local weather");
  setText("temperature", Math.round(current.temperature_2m));
  setText("condition", description);
  setText("feels", degrees(current.apparent_temperature));
  setText("humidity", Number.isFinite(current.relative_humidity_2m) ? current.relative_humidity_2m + "%" : "–");
  setText("wind", Number.isFinite(current.wind_speed_10m) ? Math.round(current.wind_speed_10m) + " km/h" : "–");
  setText("dew", degrees(current.dew_point_2m));
  setText("sunrise", localTime(data.daily?.sunrise?.[0]) ?? "–");
  setText("sunset", localTime(data.daily?.sunset?.[0]) ?? "–");
  art.hidden = true;
  icon.textContent = symbol;
  icon.hidden = false;
  setSolarClock(data);
  renderForecast(data.daily);
}

function position() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location is unavailable in this browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000, maximumAge: 60000 });
  });
}

function forecastURL(latitude, longitude) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: latitude.toFixed(2),
    longitude: longitude.toFixed(2),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,dew_point_2m,weather_code,is_day",
    daily: "sunrise,sunset,weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    timezone: "auto",
    forecast_days: "5"
  });
  return url;
}

const searchForm = byId("city-search");
const queryInput = byId("city-query");
const searchButton = byId("city-submit");
const placesList = byId("city-results");
let busy = false;
let lastPlace = null;

function message(text, error = false) {
  status.toggleAttribute("data-error", error);
  status.textContent = text;
}

function begin(text) {
  if (busy) return false;
  busy = true;
  locate.disabled = searchButton.disabled = true;
  placesList.setAttribute("inert", "");
  message(text);
  return true;
}

function end() {
  busy = false;
  locate.disabled = searchButton.disabled = false;
  placesList.removeAttribute("inert");
  label.textContent = lastPlace === "Near you" ? "Refresh my weather" : "Use my location";
}

async function loadConditions(latitude, longitude, place) {
  const response = await fetch(forecastURL(latitude, longitude), { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error("Weather unavailable");
  renderWeather(await response.json(), place);
  hasLiveResult = true;
  lastPlace = place;
  message(place === "Near you" ? "Showing current conditions for your area." : "Showing current conditions for " + place + ".");
}

function weatherError(error) {
  const reason = error?.code === 1 ? "Location access was denied. You can search for a city instead."
    : error?.code === 2 || error?.code === 3 ? "Couldn't get your location. Try city search instead."
    : "Couldn't load weather. Check your connection and try again.";
  message(reason + (hasLiveResult ? " Showing the previous result." : " Showing sample weather."), true);
}

locate.addEventListener("click", async () => {
  if (!begin("Finding your location and loading weather…")) return;
  label.textContent = "Finding weather…";
  try {
    const { coords } = await position();
    await loadConditions(coords.latitude, coords.longitude, "Near you");
    placesList.hidden = true;
  } catch (error) {
    weatherError(error);
  } finally {
    end();
  }
});

function regionFor(place) {
  return [...new Set([place.admin1, place.country])].filter(part => typeof part === "string" && part && part !== place.name).join(", ");
}

function addPlace(place) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  const name = document.createElement("strong");
  const region = document.createElement("span");
  const regionName = regionFor(place);
  const displayName = [place.name, regionName].filter(Boolean).join(", ");
  button.type = "button";
  name.textContent = place.name;
  region.className = "city-region";
  region.textContent = regionName;
  button.append(name, region);
  item.append(button);
  placesList.append(item);
  button.addEventListener("click", async () => {
    if (!begin("Loading weather for " + displayName + "…")) return;
    try {
      await loadConditions(place.latitude, place.longitude, displayName);
      placesList.hidden = true;
      byId("city").focus();
    } catch (error) {
      weatherError(error);
    } finally {
      end();
      if (!placesList.hidden) button.focus();
    }
  });
}

searchForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (busy) return;
  const query = queryInput.value.trim();
  if (query.length < 2) {
    message("Enter at least two characters to search.", true);
    return;
  }
  begin("Searching for " + query + "…");
  placesList.replaceChildren();
  placesList.hidden = true;
  let shown = false;
  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.search = new URLSearchParams({ name: query, count: "6", language: "en", format: "json" });
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error("Search unavailable");
    const { results } = await response.json();
    const places = Array.isArray(results)
      ? results.filter(place => typeof place?.name === "string" &&
        Number.isFinite(place.latitude) && Number.isFinite(place.longitude)) : [];
    if (!places.length) {
      message("No cities found for “" + query + "”. Check the spelling or try a nearby city.");
      return;
    }
    places.forEach(addPlace);
    placesList.hidden = false;
    shown = true;
    message(places.length + (places.length === 1 ? " match. " : " matches. ") + "Choose a city to load its weather.");
  } catch {
    message("City search is unavailable right now. Check your connection and try again.", true);
  } finally {
    end();
    if (shown) placesList.querySelector("button")?.focus();
  }
});
