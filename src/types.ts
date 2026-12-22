export type SectorId = 'india' | 'europe' | 'north-america' | 'global';
export type GlobeMode = 'satellite' | 'tactical';

export interface AirspaceSector {
  id: SectorId;
  label: string;
  code: string;
  bounds: { lamin: number; lomin: number; lamax: number; lomax: number } | null;
  focusLatLon: [number, number];
}

export const AIRSPACE_SECTORS: AirspaceSector[] = [
  {
    id: 'india',
    label: 'India',
    code: 'IN-FIR',
    bounds: { lamin: 6.0, lomin: 68.0, lamax: 36.0, lomax: 98.0 },
    focusLatLon: [20.5, 78.9],
  },
  {
    id: 'europe',
    label: 'Europe',
    code: 'EU-CTL',
    bounds: { lamin: 36.0, lomin: -10.0, lamax: 60.0, lomax: 30.0 },
    focusLatLon: [48.5, 10.0],
  },
  {
    id: 'north-america',
    label: 'N. America',
    code: 'US-NAS',
    bounds: { lamin: 24.0, lomin: -125.0, lamax: 50.0, lomax: -66.0 },
    focusLatLon: [38.0, -96.0],
  },
  {
    id: 'global',
    label: 'Global',
    code: 'ALL-FIR',
    bounds: null,
    focusLatLon: [20.0, 40.0],
  },
];

export interface AirportHub {
  iata: string;
  city: string;
  lat: number;
  lon: number;
}

export const MAJOR_HUBS: AirportHub[] = [
  { iata: 'DEL', city: 'New Delhi', lat: 28.5562, lon: 77.1 },
  { iata: 'BOM', city: 'Mumbai', lat: 19.0896, lon: 72.8656 },
  { iata: 'MAA', city: 'Chennai', lat: 12.9941, lon: 80.1709 },
  { iata: 'BLR', city: 'Bengaluru', lat: 13.1986, lon: 77.7066 },
  { iata: 'HYD', city: 'Hyderabad', lat: 17.2403, lon: 78.4294 },
  { iata: 'CCU', city: 'Kolkata', lat: 22.652, lon: 88.4463 },
  { iata: 'DXB', city: 'Dubai', lat: 25.2532, lon: 55.3657 },
  { iata: 'DOH', city: 'Doha', lat: 25.2731, lon: 51.6081 },
  { iata: 'SIN', city: 'Singapore', lat: 1.3644, lon: 103.9915 },
  { iata: 'NRT', city: 'Tokyo', lat: 35.772, lon: 140.3929 },
  { iata: 'LHR', city: 'London', lat: 51.47, lon: -0.4543 },
  { iata: 'FRA', city: 'Frankfurt', lat: 50.0379, lon: 8.5622 },
  { iata: 'CDG', city: 'Paris', lat: 49.0097, lon: 2.5479 },
  { iata: 'AMS', city: 'Amsterdam', lat: 52.3105, lon: 4.7683 },
  { iata: 'ZRH', city: 'Zurich', lat: 47.4582, lon: 8.5555 },
  { iata: 'DUB', city: 'Dublin', lat: 53.4264, lon: -6.2499 },
  { iata: 'MAD', city: 'Madrid', lat: 40.4983, lon: -3.5676 },
  { iata: 'GDN', city: 'Gdansk', lat: 54.3776, lon: 18.4662 },
  { iata: 'BUD', city: 'Budapest', lat: 47.4298, lon: 19.2611 },
  { iata: 'JFK', city: 'New York', lat: 40.6413, lon: -73.7781 },
  { iata: 'BOS', city: 'Boston', lat: 42.3656, lon: -71.0096 },
  { iata: 'ORD', city: 'Chicago', lat: 41.9742, lon: -87.9073 },
  { iata: 'DFW', city: 'Dallas', lat: 32.8998, lon: -97.0403 },
  { iata: 'LAX', city: 'Los Angeles', lat: 33.9416, lon: -118.4085 },
  { iata: 'SFO', city: 'San Francisco', lat: 37.6213, lon: -122.379 },
  { iata: 'YYZ', city: 'Toronto', lat: 43.6777, lon: -79.6248 },
];

export interface FlightState {
  icao24: string;
  callsign: string;
  originCountry: string;
  lat: number;
  lon: number;
  altitudeM: number;
  velocityMs: number;
  headingDeg: number;
  onGround: boolean;
  route?: string;
  aircraftType?: string;
}
