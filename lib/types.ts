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

export type CapSeverity = "Extreme" | "Severe" | "Moderate" | "Minor" | "Unknown";
export type CapUrgency = "Immediate" | "Expected" | "Future" | "Past" | "Unknown";
export type CapCertainty = "Observed" | "Likely" | "Possible" | "Unlikely" | "Unknown";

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
  severity: CapSeverity;
  urgency: CapUrgency;
  certainty: CapCertainty;
  senderName: string | null;
  polygons?: Array<Array<[number, number]>>;
};

export type WarningsResponse = {
  warnings: WeatherWarning[];
  updatedAt: string | null;
};

export type BmkgPm25Station = {
  location: string;
  lat: number;
  lon: number;
  time: string;
  pm25: number;
  category: string;
};

export type MaritimeZone = {
  code: string;
  name: string;
  province: string;
};

export type MaritimeSlot = {
  utcDatetime: string;
  localDatetime: string;
  weather: string;
  tempAvg: number | null;
  rhAvg: number | null;
  windFrom: string;
  windSpeed: number | null;
  windGust: number | null;
  waveCat: string;
  waveHeight: number | null;
  currentTo: string;
  currentSpeed: number | null;
};

export type MaritimeForecast = {
  code: string;
  name: string;
  issued: string | null;
  validFrom: string | null;
  validTo: string | null;
  timeZone: string;
  slots: MaritimeSlot[];
  current: MaritimeSlot | null;
  fetchedAt: number;
};

export type Earthquake = {
  id: string;
  datetime: string;
  dateLabel: string;
  timeLabel: string;
  magnitude: string;
  magnitudeValue: number | null;
  depth: string;
  region: string;
  felt: string | null;
  potential: string | null;
  tsunamiPotential: boolean;
  lat: number | null;
  lon: number | null;
  shakemap: string | null;
};

export type EarthquakesResponse = {
  latest: Earthquake | null;
  m5: Earthquake[];
  felt: Earthquake[];
  fetchedAt: number;
  source: {
    name: string;
    url: string;
  };
};
