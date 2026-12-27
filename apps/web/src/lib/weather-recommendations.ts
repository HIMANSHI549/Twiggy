export const WEATHER_CITIES = {
  Bengaluru: [12.97, 77.59],
  Mumbai: [19.08, 72.88],
  Delhi: [28.61, 77.21],
  Hyderabad: [17.39, 78.49],
  Chennai: [13.08, 80.27],
  Pune: [18.52, 73.86],
} as const;

export type WeatherCity = keyof typeof WEATHER_CITIES;

export function weatherRecommendation(temperature: number, code: number) {
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 99)) {
    return { description: "Rainy weather", cuisines: ["North Indian", "South Indian"] };
  }
  if (temperature >= 32) {
    return { description: "Hot weather", cuisines: ["Healthy", "South Indian"] };
  }
  if (temperature <= 20 || (code >= 71 && code <= 77)) {
    return { description: "Cool weather", cuisines: ["North Indian", "Biryani"] };
  }
  return { description: "Mild weather", cuisines: ["South Indian", "Chinese"] };
}
