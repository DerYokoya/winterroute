export interface Place {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

// Coordinates come from the demo defaults and clinics.json; entrances are not yet verified.
export const STARTS: Place[] = [
  { id: "vendome", name: "Near Vendôme station", lat: 45.47377, lon: -73.60668 },
  { id: "atwater", name: "Atwater station", lat: 45.48960, lon: -73.58487 },
  { id: "guy", name: "Guy-Concordia station", lat: 45.49571, lon: -73.57928 },
  { id: "st-henri", name: "Place-Saint-Henri station", lat: 45.47715, lon: -73.58650 },
];

export const DESTINATIONS: Place[] = [
  { id: "cedars", name: "Cedars Cancer Centre, Glen site", lat: 45.47424, lon: -73.60107 },
  { id: "segal", name: "Segal Cancer Centre, Jewish General", lat: 45.50491, lon: -73.59964 },
  { id: "mgh", name: "Montreal General Hospital", lat: 45.49692, lon: -73.58879 },
  { id: "vmmed", name: "VM-Med Breast Centre, Sherbrooke St W", lat: 45.49651, lon: -73.58118 },
  { id: "childrens", name: "Montreal Children’s Hospital, Glen site", lat: 45.47252, lon: -73.60165 },
];
