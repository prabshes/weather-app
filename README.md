# Weatherboard

A responsive weather dashboard by Prabin Shrestha. Search for a city to see current conditions and a five-day forecast, or use your browser location to check the weather near you.

Built with HTML, CSS, and vanilla JavaScript. No build step, package install, or API key is required for this non-commercial demo.

## Features

- **City search:** Choose a match by city, region, and country without sharing your device location.
- **Current conditions:** See temperature, feels-like temperature, humidity, wind speed, dew point, sunrise, and sunset.
- **Five-day forecast:** View today and the next four days, including conditions, highs, lows, and the peak hourly chance of precipitation for each day.
- **Automatic themes:** A golden sunrise theme, bright daytime colours, and deep navy at night. The dashboard uses your device clock before weather loads, then follows the chosen location's sunrise and sunset when available.
- **Sample preview:** Clearly labelled sample conditions appear before the first live request.

## Run locally

1. Clone the repository:

   ```sh
   git clone https://github.com/prabshes/weather-app.git
   cd weather-app
   ```

2. Open [`weather_app/index.html`](weather_app/index.html) in a modern browser.
3. Search for **Melbourne** or **Kathmandu** and pick a match. Live weather needs an internet connection.

If your browser blocks location access when the file is opened directly, serve the app on localhost. With Python 3 installed on Windows, run this from the repository root:

```powershell
py -m http.server 8000 --bind 127.0.0.1 --directory weather_app
```

Then open [http://localhost:8000](http://localhost:8000) and choose **Use my location**. City search still works if you deny permission.

## Project files

| File | Purpose |
| --- | --- |
| [`index.html`](weather_app/index.html) | Dashboard layout, search form, and forecast section |
| [`weather.css`](weather_app/weather.css) | Responsive layout, colour themes, and keyboard focus styles |
| [`weather.js`](weather_app/weather.js) | City lookup, weather requests, date formatting, and theme switching |

## Location and data

City search sends the text you enter to [Open-Meteo's geocoding API](https://open-meteo.com/en/docs/geocoding-api), not your device coordinates. Selecting a result sends that city's coordinates to the forecast API. **Use my location** requests browser permission and, if granted, sends coordinates rounded to two decimal places to Open-Meteo. The app does not continuously track or store your location.

Weather data comes from the [Open-Meteo Forecast API](https://open-meteo.com/en/docs) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Values are formatted and rounded for display.
