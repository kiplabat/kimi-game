// The grid: eleven original teams and twenty-two original drivers (all fictional), the size of the current
// grid. pace: the car (1 = the best). skill, craft (wheel-to-wheel), steady (consistency): 0..1.
// livery: [base, accent, detail] colours and a pattern drawn by sim-independent code in view/car.js.
export const TEAMS = [
  { id: "meridian", name: "Meridian Racing", short: "Meridian", pace: 1.0, base: "Lisbon", engineer: "Marta", livery: ["#4b1d8f", "#f2c14e", "#120a24"], pattern: "sweep", sponsor: "ORBITAL" },
  { id: "halcyon", name: "Halcyon Racing", short: "Halcyon", pace: 0.992, base: "Singapore", engineer: "Dev", livery: ["#0f9d94", "#e83f8c", "#062b2b"], pattern: "split", sponsor: "LUMEN" },
  { id: "northwind", name: "Northwind GP", short: "Northwind", pace: 0.987, base: "Gothenburg", engineer: "Signe", livery: ["#eef3f7", "#19b5e6", "#0b2a3d"], pattern: "chevron", sponsor: "FJORD" },
  { id: "kestrel", name: "Kestrel Motorsport", short: "Kestrel", pace: 0.975, base: "Bristol", engineer: "Owen", livery: ["#b5622b", "#f3e6c8", "#2a1a10"], pattern: "band", sponsor: "HALDEN" },
  { id: "solstice", name: "Solstice Racing", short: "Solstice", pace: 0.97, base: "Lyon", engineer: "Inès", livery: ["#c2185b", "#cfd4da", "#3a0a1e"], pattern: "fade", sponsor: "VANTA" },
  { id: "tidewater", name: "Tidewater GP", short: "Tidewater", pace: 0.964, base: "Charleston", engineer: "Marcus", livery: ["#1746c7", "#ff7a1a", "#08173f"], pattern: "wave", sponsor: "PELAGIC" },
  { id: "volta", name: "Volta Dynamics", short: "Volta", pace: 0.958, base: "Turin", engineer: "Paolo", livery: ["#f5d400", "#141414", "#f5f5f5"], pattern: "bolt", sponsor: "AMPERE" },
  { id: "aurora", name: "Aurora Racing", short: "Aurora", pace: 0.95, base: "Auckland", engineer: "Tane", livery: ["#7fe3b0", "#14264f", "#eafff4"], pattern: "sweep", sponsor: "KIMIOS" },
  { id: "ironbark", name: "Ironbark GP", short: "Ironbark", pace: 0.944, base: "Adelaide", engineer: "Jess", livery: ["#6b1f2a", "#d9c8a0", "#1c0a0d"], pattern: "band", sponsor: "REDGUM" },
  { id: "cinder", name: "Cinder Motorsport", short: "Cinder", pace: 0.938, base: "Leipzig", engineer: "Anja", livery: ["#16161a", "#ffab00", "#3b3b42"], pattern: "chevron", sponsor: "EMBER" },
  { id: "zenith", name: "Zenith Grand Prix", short: "Zenith", pace: 0.93, base: "Montreal", engineer: "Noor", livery: ["#b9b4d6", "#9dff3a", "#2b2840"], pattern: "split", sponsor: "APOGEE" },
];
export const DRIVERS = [
  { id: "vrana", name: "Tomas Vrana", code: "VRA", no: 7, team: "meridian", cc: "CZE", skill: 0.99, craft: 0.95, steady: 0.95, helmet: ["#f2c14e", "#4b1d8f"] },
  { id: "okafor", name: "Idris Okafor", code: "OKA", no: 19, team: "meridian", cc: "NGA", skill: 0.95, craft: 0.9, steady: 0.9, helmet: ["#0a8f4f", "#ffffff"] },
  { id: "bellandi", name: "Luca Bellandi", code: "BEL", no: 5, team: "halcyon", cc: "ITA", skill: 0.98, craft: 0.97, steady: 0.9, helmet: ["#e83f8c", "#101820"] },
  { id: "menon", name: "Aarav Menon", code: "MEN", no: 71, team: "halcyon", cc: "IND", skill: 0.94, craft: 0.88, steady: 0.93, helmet: ["#ff8a00", "#0f9d94"] },
  { id: "lindqvist", name: "Elias Lindqvist", code: "LIN", no: 12, team: "northwind", cc: "SWE", skill: 0.97, craft: 0.9, steady: 0.97, helmet: ["#19b5e6", "#ffd400"] },
  { id: "arakawa", name: "Kenji Arakawa", code: "ARA", no: 36, team: "northwind", cc: "JPN", skill: 0.95, craft: 0.93, steady: 0.9, helmet: ["#ffffff", "#d81e2c"] },
  { id: "rivas", name: "Mateo Rivas", code: "RIV", no: 9, team: "kestrel", cc: "ARG", skill: 0.96, craft: 0.96, steady: 0.86, helmet: ["#6cc5ff", "#ffffff"] },
  { id: "whitlock", name: "Jonah Whitlock", code: "WHI", no: 28, team: "kestrel", cc: "GBR", skill: 0.93, craft: 0.88, steady: 0.94, helmet: ["#f3e6c8", "#b5622b"] },
  { id: "marchand", name: "Julien Marchand", code: "MAR", no: 29, team: "solstice", cc: "FRA", skill: 0.95, craft: 0.9, steady: 0.92, helmet: ["#1b3fa0", "#c2185b"] },
  { id: "mensah", name: "Kofi Mensah", code: "MNS", no: 39, team: "solstice", cc: "GHA", skill: 0.93, craft: 0.94, steady: 0.86, helmet: ["#f7c400", "#0c0c0c"] },
  { id: "marlowe", name: "Ethan Marlowe", code: "MRL", no: 26, team: "tidewater", cc: "USA", skill: 0.94, craft: 0.9, steady: 0.9, helmet: ["#ff7a1a", "#1746c7"] },
  { id: "monteiro", name: "Rafael Monteiro", code: "MON", no: 13, team: "tidewater", cc: "BRA", skill: 0.93, craft: 0.95, steady: 0.84, helmet: ["#ffe14d", "#0b7a3b"] },
  { id: "dahl", name: "Henrik Dahl", code: "DAH", no: 8, team: "volta", cc: "NOR", skill: 0.94, craft: 0.88, steady: 0.95, helmet: ["#141414", "#f5d400"] },
  { id: "akhmetov", name: "Daniyar Akhmetov", code: "AKH", no: 47, team: "volta", cc: "KAZ", skill: 0.92, craft: 0.9, steady: 0.88, helmet: ["#37c7e8", "#f5d400"] },
  { id: "serrano", name: "Diego Serrano", code: "SER", no: 21, team: "aurora", cc: "MEX", skill: 0.93, craft: 0.92, steady: 0.9, helmet: ["#14264f", "#7fe3b0"] },
  { id: "chen", name: "Chen Haoran", code: "CHE", no: 88, team: "aurora", cc: "CHN", skill: 0.92, craft: 0.86, steady: 0.92, helmet: ["#d81e2c", "#ffd400"] },
  { id: "tennant", name: "Jack Tennant", code: "TEN", no: 15, team: "ironbark", cc: "AUS", skill: 0.93, craft: 0.93, steady: 0.87, helmet: ["#d9c8a0", "#6b1f2a"] },
  { id: "botha", name: "Ruan Botha", code: "BOT", no: 62, team: "ironbark", cc: "RSA", skill: 0.91, craft: 0.88, steady: 0.9, helmet: ["#0a8f4f", "#f7c400"] },
  { id: "brandt", name: "Felix Brandt", code: "BRA", no: 17, team: "cinder", cc: "GER", skill: 0.93, craft: 0.87, steady: 0.94, helmet: ["#ffab00", "#16161a"] },
  { id: "demir", name: "Yusuf Demir", code: "DEM", no: 54, team: "cinder", cc: "TUR", skill: 0.91, craft: 0.9, steady: 0.86, helmet: ["#e03131", "#ffffff"] },
  { id: "nieminen", name: "Oskar Nieminen", code: "NIE", no: 66, team: "zenith", cc: "FIN", skill: 0.92, craft: 0.86, steady: 0.95, helmet: ["#ffffff", "#1c4fd8"] },
  { id: "castellano", name: "Leo Castellano", code: "CAS", no: 41, team: "zenith", cc: "ESP", skill: 0.9, craft: 0.9, steady: 0.85, helmet: ["#9dff3a", "#2b2840"] },
];
export const team = (id) => TEAMS.find((t) => t.id === id);
export const POINTS = { race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], sprint: [8, 7, 6, 5, 4, 3, 2, 1] };
// trackside and car sponsors: invented brands (KimiOS is the house one)
export const BRANDS = ["ORBITAL", "LUMEN", "FJORD", "HALDEN", "VANTA", "PELAGIC", "AMPERE", "KIMIOS", "REDGUM", "EMBER", "APOGEE", "NOVA COLA", "SUMMIT DATA", "KIMI/GAME"];
