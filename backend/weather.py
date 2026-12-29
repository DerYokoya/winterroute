"""Open-Meteo forecast. apparent_temperature approximates wind chill."""
import httpx

URL = "https://api.open-meteo.com/v1/forecast"
SAMPLE = {"temperature_c": -12.0, "wind_kmh": 20.0, "apparent_c": -20.5,
          "time": None, "source": "SAMPLE DATA - live forecast unavailable",
          "sample": True}


def forecast(lat, lon, hours_ahead=0):
    params = {"latitude": lat, "longitude": lon, "timezone": "America/Toronto",
              "hourly": "temperature_2m,apparent_temperature,wind_speed_10m",
              "forecast_hours": hours_ahead + 1}
    try:
        r = httpx.get(URL, params=params, timeout=8)
        r.raise_for_status()
        h = r.json()["hourly"]
        return {"temperature_c": float(h["temperature_2m"][-1]),
                "wind_kmh": float(h["wind_speed_10m"][-1]),
                "apparent_c": float(h["apparent_temperature"][-1]),
                "time": h["time"][-1], "source": "Open-Meteo forecast",
                "sample": False}
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
        return SAMPLE
