// Store + demo settings. Change the store here and re-run `npm run seed`
// to regenerate demo data around a new location.

export const STORE = {
  name: 'Ironside Tool & Supply',
  short: 'Ironside',
  tagline: 'Pro tools · Air · Welding · Jobsite',
  street: '2180 Foundry Rd',
  city: 'Columbus',
  state: 'OH',
  zip: '43228',
  phone: '(614) 555-0100',
  lat: 39.9612,
  lng: -82.9988,
};

// Distance rings drawn around the store on the map (miles).
export const RINGS = [5, 10, 25, 50];

// Sales reps (fictional).
export const REPS = ['Dana Ruiz', 'Marcus Bell', 'Priya Natarajan', 'Tom Kowalski'];

// Optional AI interpreter for the "Ask" box. Off by default: the built-in
// rule-based parser handles the demo. See docs/claude-integration.md.
export const AI = {
  enabled: false,
  endpoint: '/api/interpret',
};
