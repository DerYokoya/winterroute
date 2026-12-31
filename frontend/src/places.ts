export interface Place {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

// Coordinates come from the demo defaults and clinics.json; entrances are not yet verified.
export const STARTS: Place[] = [
  { id: "vendome", name: "Near Vendôme station", lat: 45.47377, lon: -73.60668 },
];

export const DESTINATIONS: Place[] = [
  { id: "cedars", name: "Cedars Cancer Centre, Glen site", lat: 45.47424, lon: -73.60107 },
  { id: "segal", name: "Segal Cancer Centre, Jewish General", lat: 45.50491, lon: -73.59964 },
];
