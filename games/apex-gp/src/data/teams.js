// The grid: eleven original teams and twenty-two original drivers (all fictional), the size of the current
// grid. pace: the car before form (1 = the best; the cars are close, and sim/season.js `formed` moves them
// every season, circuit and weekend, so that no team stays in front). suits: what the car likes, each -1..1:
// [fast circuits rather than slow ones, street circuits]. skill, craft (wheel-to-wheel), steady (consistency): 0..1.
// livery: [base, accent, detail] colours and a pattern drawn by sim-independent code in view/car.js.
export const TEAMS = [
  { id: "meridian", name: "Meridian Racing", short: "Meridian", pace: 1.0, suits: [0.2, -0.6], base: "Lisbon", engineer: "Marta", livery: ["#4b1d8f", "#f2c14e", "#120a24"], pattern: "sweep" },
  { id: "halcyon", name: "Halcyon Racing", short: "Halcyon", pace: 0.998, suits: [-0.5, 0.8], base: "Singapore", engineer: "Dev", livery: ["#0f9d94", "#e83f8c", "#062b2b"], pattern: "split" },
  { id: "northwind", name: "Northwind GP", short: "Northwind", pace: 0.997, suits: [0.9, -0.2], base: "Gothenburg", engineer: "Signe", livery: ["#eef3f7", "#19b5e6", "#0b2a3d"], pattern: "chevron" },
  { id: "kestrel", name: "Kestrel Motorsport", short: "Kestrel", pace: 0.994, suits: [-0.8, 0.5], base: "Bristol", engineer: "Owen", livery: ["#b5622b", "#f3e6c8", "#2a1a10"], pattern: "band" },
  { id: "solstice", name: "Solstice Racing", short: "Solstice", pace: 0.993, suits: [0.4, 0.6], base: "Lyon", engineer: "Inès", livery: ["#c2185b", "#cfd4da", "#3a0a1e"], pattern: "fade" },
  { id: "tidewater", name: "Tidewater GP", short: "Tidewater", pace: 0.991, suits: [0.7, 0.1], base: "Charleston", engineer: "Marcus", livery: ["#1746c7", "#ff7a1a", "#08173f"], pattern: "wave" },
  { id: "volta", name: "Volta Dynamics", short: "Volta", pace: 0.989, suits: [1, -0.8], base: "Turin", engineer: "Paolo", livery: ["#f5d400", "#141414", "#f5f5f5"], pattern: "bolt" },
  { id: "aurora", name: "Aurora Racing", short: "Aurora", pace: 0.987, suits: [-0.6, -0.3], base: "Auckland", engineer: "Tane", livery: ["#7fe3b0", "#14264f", "#eafff4"], pattern: "sweep" },
  { id: "ironbark", name: "Ironbark GP", short: "Ironbark", pace: 0.985, suits: [-0.2, 0.9], base: "Adelaide", engineer: "Jess", livery: ["#6b1f2a", "#d9c8a0", "#1c0a0d"], pattern: "band" },
  { id: "cinder", name: "Cinder Motorsport", short: "Cinder", pace: 0.983, suits: [0.5, -0.5], base: "Leipzig", engineer: "Anja", livery: ["#16161a", "#ffab00", "#3b3b42"], pattern: "chevron" },
  { id: "zenith", name: "Zenith Grand Prix", short: "Zenith", pace: 0.981, suits: [-0.9, 0.4], base: "Montreal", engineer: "Noor", livery: ["#b9b4d6", "#9dff3a", "#2b2840"], pattern: "split" },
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
