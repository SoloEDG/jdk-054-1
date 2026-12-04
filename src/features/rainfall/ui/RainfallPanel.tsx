import type { Weather } from "../../../shared/document";
import { rainDescription, rainfallMillimeters } from "../lib/intensity";
export function RainfallPanel({
  weather,
  update,
}: {
  weather: Weather;
  update: (weather: Weather) => void;
}) {
  return (
    <section>
      <h2>
        降雨控制 <span>{rainDescription(weather.rain)}</span>
      </h2>
      <label>
        降雨强度 <output>{rainfallMillimeters(weather.rain)} mm/h</output>
        <input
          aria-label="降雨强度"
          type="range"
          min="0"
          max=".16"
          step=".005"
          value={weather.rain}
          onChange={(event) => update({ ...weather, rain: +event.target.value })}
        />
      </label>
      <label>
        蒸发速率 <output>{(weather.evaporation * 300).toFixed(1)}</output>
        <input
          aria-label="蒸发速率"
          type="range"
          min="0"
          max=".012"
          step=".001"
          value={weather.evaporation}
          onChange={(event) => update({ ...weather, evaporation: +event.target.value })}
        />
      </label>
    </section>
  );
}
