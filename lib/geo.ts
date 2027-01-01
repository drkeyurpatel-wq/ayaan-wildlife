/** Where things are, how far apart, and where the visitor is. Nothing here leaves the phone. */
export interface Spot { lat: number; lng: number }
export interface City extends Spot { name: string; state: string }

const KM = 6371, rad = (d: number) => (d * Math.PI) / 180;
/** Straight-line distance in km, over the curve of the Earth (the haversine formula). */
export function distanceKm(a: Spot, b: Spot): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * KM * Math.asin(Math.sqrt(h));
}

/** The Andaman, Nicobar and Lakshadweep islands. No road goes there. */
export const isIsland = (p: Spot) => (p.lng > 91.5 && p.lat < 15) || (p.lng < 74.2 && p.lat < 12.6);
/** Roads in the Himalaya and the north-east hills wind more and are slower. */
const isHilly = (p: Spot) => (p.lat > 30.5 && p.lng > 75.5) || (p.lat > 29.6 && p.lng > 78.2) || (p.lat > 32.6 && p.lng > 73.5) || (p.lng > 91.5 && (p.lat < 25.9 || p.lat > 27.4)) || (p.lat > 26.95 && p.lng > 88 && p.lng < 93);

/** A rough idea of a drive, from the straight line. Null when there is no road. Always shown with "about". */
export function drive(a: Spot, b: Spot): { km: number; hours: number } | null {
  const [x, y] = [isIsland(a), isIsland(b)], line = distanceKm(a, b);
  if (x !== y || (x && line > 60)) return null;
  // Only the part near a hilly end is slow: up to 130 km in a straight line at each such end. The rest is plains.
  const hills = Math.min(line, 130 * (+isHilly(a) + +isHilly(b))), flat = line - hills, km = hills * 1.6 + flat * 1.3;
  // Short drives are on small roads through towns. Long ones are mostly highway.
  const hours = (hills * 1.6) / 30 + (flat * 1.3) / (flat * 1.3 < 200 ? 40 : 50);
  return { km: km < 100 ? Math.round(km / 5) * 5 : Math.round(km / 10) * 10, hours: Math.max(0.5, Math.round(hours * 2) / 2) };
}

export type Whereabouts = { ok: true; spot: Spot } | { ok: false; why: "denied" | "unavailable" | "unsupported" };
/** Ask the phone where it is. Only ever called after the visitor taps a button. */
export function whereAmI(): Promise<Whereabouts> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve({ ok: false, why: "unsupported" });
  return new Promise((done) => navigator.geolocation.getCurrentPosition(
    (p) => done({ ok: true, spot: { lat: p.coords.latitude, lng: p.coords.longitude } }),
    (e) => done({ ok: false, why: e.code === 1 ? "denied" : "unavailable" }),
    { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }));
}

/** For planning from home, or when the phone will not say where it is. Sorted by name. */
export const CITIES: City[] = ([
  ["Agartala", "Tripura", 23.83, 91.28], ["Agra", "Uttar Pradesh", 27.18, 78.02], ["Ahmedabad", "Gujarat", 23.02, 72.57], ["Aizawl", "Mizoram", 23.73, 92.72],
  ["Amritsar", "Punjab", 31.63, 74.87], ["Aurangabad", "Maharashtra", 19.88, 75.34], ["Bengaluru", "Karnataka", 12.97, 77.59], ["Bhavnagar", "Gujarat", 21.76, 72.15],
  ["Bhopal", "Madhya Pradesh", 23.26, 77.41], ["Bhubaneswar", "Odisha", 20.27, 85.84], ["Bhuj", "Gujarat", 23.25, 69.67], ["Chandigarh", "Chandigarh", 30.74, 76.78],
  ["Chennai", "Tamil Nadu", 13.08, 80.27], ["Coimbatore", "Tamil Nadu", 11.02, 76.96], ["Dehradun", "Uttarakhand", 30.32, 78.03], ["Delhi", "Delhi", 28.61, 77.21],
  ["Dibrugarh", "Assam", 27.48, 94.91], ["Dimapur", "Nagaland", 25.91, 93.73], ["Gangtok", "Sikkim", 27.33, 88.61], ["Gaya", "Bihar", 24.8, 85.0],
  ["Gorakhpur", "Uttar Pradesh", 26.76, 83.37], ["Guwahati", "Assam", 26.14, 91.74], ["Gwalior", "Madhya Pradesh", 26.22, 78.18], ["Haldwani", "Uttarakhand", 29.22, 79.51],
  ["Hubballi", "Karnataka", 15.36, 75.12], ["Hyderabad", "Telangana", 17.39, 78.49], ["Imphal", "Manipur", 24.81, 93.94], ["Indore", "Madhya Pradesh", 22.72, 75.86],
  ["Itanagar", "Arunachal Pradesh", 27.08, 93.61], ["Jabalpur", "Madhya Pradesh", 23.18, 79.99], ["Jaipur", "Rajasthan", 26.91, 75.79], ["Jaisalmer", "Rajasthan", 26.91, 70.91],
  ["Jammu", "Jammu and Kashmir", 32.73, 74.86], ["Jamnagar", "Gujarat", 22.47, 70.06], ["Jamshedpur", "Jharkhand", 22.8, 86.2], ["Jodhpur", "Rajasthan", 26.24, 73.02],
  ["Kanpur", "Uttar Pradesh", 26.45, 80.33], ["Kochi", "Kerala", 9.93, 76.27], ["Kolhapur", "Maharashtra", 16.7, 74.24], ["Kolkata", "West Bengal", 22.57, 88.36],
  ["Kota", "Rajasthan", 25.18, 75.84], ["Kozhikode", "Kerala", 11.25, 75.78], ["Leh", "Ladakh", 34.16, 77.58], ["Lucknow", "Uttar Pradesh", 26.85, 80.95],
  ["Ludhiana", "Punjab", 30.9, 75.86], ["Madurai", "Tamil Nadu", 9.93, 78.12], ["Mangaluru", "Karnataka", 12.91, 74.86], ["Mumbai", "Maharashtra", 19.08, 72.88],
  ["Mysuru", "Karnataka", 12.31, 76.65], ["Nagpur", "Maharashtra", 21.15, 79.09], ["Nashik", "Maharashtra", 20.0, 73.79], ["Panaji", "Goa", 15.5, 73.83],
  ["Patna", "Bihar", 25.59, 85.14], ["Prayagraj", "Uttar Pradesh", 25.44, 81.85], ["Puducherry", "Puducherry", 11.93, 79.83], ["Pune", "Maharashtra", 18.52, 73.86],
  ["Raipur", "Chhattisgarh", 21.25, 81.63], ["Rajkot", "Gujarat", 22.3, 70.8], ["Ranchi", "Jharkhand", 23.34, 85.31], ["Shillong", "Meghalaya", 25.57, 91.88],
  ["Shimla", "Himachal Pradesh", 31.1, 77.17], ["Silchar", "Assam", 24.83, 92.78], ["Siliguri", "West Bengal", 26.73, 88.4], ["Sri Vijaya Puram (Port Blair)", "Andaman and Nicobar Islands", 11.67, 92.74],
  ["Srinagar", "Jammu and Kashmir", 34.08, 74.8], ["Surat", "Gujarat", 21.17, 72.83], ["Thiruvananthapuram", "Kerala", 8.52, 76.94], ["Tiruchirappalli", "Tamil Nadu", 10.79, 78.7],
  ["Tirupati", "Andhra Pradesh", 13.63, 79.42], ["Udaipur", "Rajasthan", 24.58, 73.68], ["Vadodara", "Gujarat", 22.31, 73.18], ["Varanasi", "Uttar Pradesh", 25.32, 83.01],
  ["Vijayawada", "Andhra Pradesh", 16.51, 80.65], ["Visakhapatnam", "Andhra Pradesh", 17.69, 83.22], ["Warangal", "Telangana", 17.97, 79.59],
] as [string, string, number, number][]).map(([name, state, lat, lng]) => ({ name, state, lat, lng }));
