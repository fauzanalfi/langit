export type Village = {
  adm4: string;
  desa: string;
  kecamatan: string;
  kotkab: string;
  provinsi: string;
  lat: number;
  lon: number;
};

export type ForecastSlot = {
  datetime: string;
  localDatetime: string;
  temperature: number;
  humidity: number;
  weather: number;
  weatherDesc: string;
  windSpeed: number;
  windFrom: string;
  windTo: string;
  windDeg: number;
  cloudCover: number;
  visibility: string | null;
  image: string | null;
};

export type ForecastDay = {
  date: string;
  label: string;
  minTemp: number;
  maxTemp: number;
  weather: number;
  weatherDesc: string;
  slots: ForecastSlot[];
};

export type ForecastResponse = {
  location: Village & { timezone: string };
  analysisDate: string | null;
  fetchedAt: number;
  current: ForecastSlot;
  slots: ForecastSlot[];
  days: ForecastDay[];
  summary: string;
  source: {
    name: string;
    url: string;
  };
};

export type WeatherWarning = {
  id: string;
  headline: string;
  event: string;
  description: string;
  province: string;
  effective: string | null;
  expires: string | null;
  infographic: string | null;
  url: string;
};

export type WarningsResponse = {
  warnings: WeatherWarning[];
  updatedAt: string | null;
};

export type Earthquake = {
  datetime: string;
  dateLabel: string;
  timeLabel: string;
  magnitude: string;
  depth: string;
  region: string;
  felt: string | null;
  potential: string | null;
  lat: number | null;
  lon: number | null;
  shakemap: string | null;
};
