// Adverts inside games. Every game shows the house brands by default, offline. When the computer is
// online the engine reads a small manifest that the operator publishes (a JSON file and a folder of
// pictures); each advertiser in it is given a share of the ad space, and the house brands keep the rest.
// The same manifest gives the same layout on every machine: slots are shared out by count, not by chance.
//
//   ads.configure({ game: "my-game" }); await ads.start();
//   const boards = ads.atlas(20, { w: 512, rh: 64, parts: [["board", 12], ["bridge", 4], ["stand", 4]] });
//   const wings = ads.plan(11, "cars", "car.wing");         // one advert per team, for the rear wings
//   const bought = ads.teams(["zenith", "cinder"]);         // teams an advertiser has taken over: name and colours
//
// What an advertiser can choose (manifest v2, see ads/README.md):
//   placements  where it appears: boards, walls, billboards, buildings, bridges, stands, the podium, parts of
//               the cars, tyres, helmets, vehicles in traffic, the screen, or a whole team under its name and colours
//   exclusive   to be the only advertiser on a placement
//   category    and the categories it will not stand beside (a bank that will not share boards with another bank)
//   target      who sees it: regions and countries, languages, a circuit or district, hours of the day, the platform
//
// Targeting is decided on the device. The same manifest goes to everybody; the device works out its own region
// from the clock's time zone and the language of the system, and picks. Nothing about the player is sent anywhere.
// The manifest and its pictures are kept on the device, so that the adverts last seen stay until the next time
// it is online. Viewable impressions are counted on the device (ads.report()), per advertiser and per placement.

import { load, save } from "./storage";

export type Creative = {
  /** The advertiser's name as it should be written. */
  brand: string;
  /** A shorter form for tight places (a car's sidepod). */
  short?: string;
  tagline?: string;
  bg?: string; fg?: string; accent?: string;
  /** A small logo drawn beside the name: a data URL, or a path beside the manifest. */
  mark?: string | null;
  /** Finished artwork per shape, as paths beside the manifest: board 8:1, billboard 2:1, square 1:1. */
  board?: string; billboard?: string; square?: string; image?: string;
  url?: string;
  /** Set by the engine: the campaign it belongs to ("house" for the defaults). */
  campaign?: string;
};
/** Who a campaign is for. Every part that is given must match; a part left out matches everybody. */
export type Target = {
  /** Countries (two capital letters: "KE") and regions ("africa", "east-africa", "europe"…: see REGIONS). */
  regions?: string[]; notRegions?: string[];
  /** Languages of the system: "en", "sw", "pt-br". */
  languages?: string[];
  /** Places inside the game: a circuit ("monaco"), a district of a city. */
  scenes?: string[];
  /** Local hours of the day, from and until: [18, 23], or across midnight [22, 4]. */
  hours?: [number, number];
  /** "web", "desktop" (the installed game) or "kimilm" (inside KimiLM). */
  platforms?: string[];
};
/**
 * A team taken over by an advertiser: its name, its three colours [base, accent, detail] and, when it has one, its
 * logo (a square picture beside the manifest; without it the campaign's mark is the logo). id: which team (the game
 * chooses when left out).
 */
export type TeamBuy = { id?: string; name: string; short?: string; livery: [string, string, string]; logo?: string };
export type Campaign = {
  id: string; advertiser?: string;
  /** The percentage of the space it takes, on every placement it runs on… */
  share: number;
  /** …unless a placement is given its own: { "board": 30, "podium": 100 }. */
  shares?: Record<string, number>;
  /** Where it runs (see PLACEMENTS). Left out: everywhere except whole teams. "car" covers "car.wing" and the other parts. */
  placements?: string[];
  /** Placements on which it is the only advertiser. */
  exclusive?: string[];
  /** What it sells ("bank"), and the categories it will not share a placement with. */
  category?: string; excludes?: string[];
  /** Who goes first when two campaigns cannot both have a placement. Higher first; 0 when left out. */
  priority?: number;
  target?: Target; team?: TeamBuy;
  from?: string; until?: string; games?: string[]; creatives: Creative[];
};
export type Manifest = { v: number; updated?: string; ttlDays?: number; campaigns: Campaign[]; house?: { creatives?: Creative[] } };
export type AdSlot = { x: number; y: number; z: number; nx: number; ny: number; nz: number; w: number; h: number; creative: Creative; placement?: string; t?: number; counted?: boolean };
/** What the device knows of where and when it is. It never leaves the device. */
export type Audience = { game: string; now?: number; country?: string; regions?: string[]; language?: string; hour?: number; scene?: string; platform?: string };

/** The kinds of ad space a game can offer. A game lists the ones it has with ads.inventory(). */
export const PLACEMENTS: Record<string, string> = {
  board: "Boards standing beside the track or the road",
  wall: "Along the walls and barriers of a circuit",
  billboard: "Billboards on posts",
  building: "On the sides and roofs of buildings",
  bridge: "Bridges and gantries over the track",
  stand: "Grandstands: the front of the roof",
  pit: "The pit lane",
  podium: "The wall behind the podium",
  screen: "On screen: with the results and the standings",
  "car.wing": "Cars: across the rear wing",
  "car.sidepod": "Cars: on both sidepods",
  "car.nose": "Cars: the nose and the front wing",
  tyre: "The sidewalls of every tyre (one supplier at a time)",
  wheel: "Cars: the wheel covers",
  helmet: "Drivers' helmets",
  vehicle: "Vans, buses and trucks in traffic",
  team: "A whole team: its name and its colours, on the cars, the garage and the timing screens",
};
const AFRICA = { "east-africa": "KE UG TZ RW BI ET SO SS DJ ER", "west-africa": "NG GH SN CI ML BF NE TG BJ GM GN GW LR SL CV MR", "north-africa": "EG MA DZ TN LY SD", "southern-africa": "ZA NA BW ZW ZM MW MZ LS SZ AO MG MU SC", "central-africa": "CD CG CM GA TD CF GQ ST" };
const SOUTH = "BR AR CL CO PE VE EC BO PY UY GY SR";
/** The regions a campaign can name, each a list of countries. */
export const REGIONS: Record<string, string[]> = Object.fromEntries(Object.entries({
  ...AFRICA, africa: Object.values(AFRICA).join(" "),
  "middle-east": "AE SA QA BH KW OM IL JO LB IQ IR TR YE SY PS",
  europe: "GB IE FR DE ES PT IT NL BE LU CH AT SE NO DK FI IS PL CZ SK HU RO BG GR HR SI RS BA ME MK AL EE LV LT UA BY MD RU MT CY MC",
  asia: "IN PK BD LK NP CN JP KR TW HK MO SG MY ID TH VN PH KH LA MM MN KZ UZ KG TJ TM AZ GE AM BN",
  "north-america": "US CA MX", "south-america": SOUTH, "latin-america": SOUTH + " MX CR PA GT HN SV NI CU DO PR JM TT HT",
  oceania: "AU NZ FJ PG",
}).map(([k, v]) => [k, v.split(" ")]));
// the country a time zone is in, for the zones most people's clocks are set to (a zone that is not here still gives its continent)
const ZONES = "Africa/Nairobi KE Africa/Kampala UG Africa/Dar_es_Salaam TZ Africa/Kigali RW Africa/Bujumbura BI Africa/Addis_Ababa ET Africa/Mogadishu SO Africa/Juba SS Africa/Djibouti DJ Africa/Asmara ER " +
  "Africa/Lagos NG Africa/Accra GH Africa/Dakar SN Africa/Abidjan CI Africa/Bamako ML Africa/Ouagadougou BF Africa/Niamey NE Africa/Lome TG Africa/Porto-Novo BJ Africa/Banjul GM Africa/Conakry GN Africa/Monrovia LR Africa/Freetown SL Africa/Nouakchott MR " +
  "Africa/Cairo EG Africa/Casablanca MA Africa/Algiers DZ Africa/Tunis TN Africa/Tripoli LY Africa/Khartoum SD " +
  "Africa/Johannesburg ZA Africa/Windhoek NA Africa/Gaborone BW Africa/Harare ZW Africa/Lusaka ZM Africa/Blantyre MW Africa/Maputo MZ Africa/Maseru LS Africa/Mbabane SZ Africa/Luanda AO Indian/Antananarivo MG Indian/Mauritius MU " +
  "Africa/Kinshasa CD Africa/Lubumbashi CD Africa/Brazzaville CG Africa/Douala CM Africa/Libreville GA Africa/Ndjamena TD Africa/Bangui CF " +
  "Asia/Dubai AE Asia/Riyadh SA Asia/Qatar QA Asia/Bahrain BH Asia/Kuwait KW Asia/Muscat OM Asia/Jerusalem IL Asia/Amman JO Asia/Beirut LB Asia/Baghdad IQ Asia/Tehran IR Europe/Istanbul TR " +
  "Europe/London GB Europe/Dublin IE Europe/Paris FR Europe/Berlin DE Europe/Madrid ES Europe/Lisbon PT Europe/Rome IT Europe/Amsterdam NL Europe/Brussels BE Europe/Luxembourg LU Europe/Zurich CH Europe/Vienna AT Europe/Stockholm SE Europe/Oslo NO " +
  "Europe/Copenhagen DK Europe/Helsinki FI Atlantic/Reykjavik IS Europe/Warsaw PL Europe/Prague CZ Europe/Bratislava SK Europe/Budapest HU Europe/Bucharest RO Europe/Sofia BG Europe/Athens GR Europe/Zagreb HR Europe/Ljubljana SI Europe/Belgrade RS " +
  "Europe/Sarajevo BA Europe/Tallinn EE Europe/Riga LV Europe/Vilnius LT Europe/Kyiv UA Europe/Kiev UA Europe/Minsk BY Europe/Chisinau MD Europe/Moscow RU Europe/Malta MT Asia/Nicosia CY Europe/Monaco MC " +
  "Asia/Kolkata IN Asia/Calcutta IN Asia/Karachi PK Asia/Dhaka BD Asia/Colombo LK Asia/Kathmandu NP Asia/Shanghai CN Asia/Tokyo JP Asia/Seoul KR Asia/Taipei TW Asia/Hong_Kong HK Asia/Singapore SG Asia/Kuala_Lumpur MY Asia/Jakarta ID Asia/Bangkok TH " +
  "Asia/Ho_Chi_Minh VN Asia/Saigon VN Asia/Manila PH Asia/Phnom_Penh KH Asia/Yangon MM Asia/Ulaanbaatar MN Asia/Almaty KZ Asia/Tashkent UZ Asia/Baku AZ Asia/Tbilisi GE Asia/Yerevan AM " +
  "America/New_York US America/Chicago US America/Denver US America/Phoenix US America/Los_Angeles US America/Anchorage US Pacific/Honolulu US America/Detroit US America/Toronto CA America/Vancouver CA America/Edmonton CA America/Winnipeg CA America/Halifax CA America/Montreal CA " +
  "America/Mexico_City MX America/Monterrey MX America/Tijuana MX America/Sao_Paulo BR America/Manaus BR America/Bahia BR America/Fortaleza BR America/Argentina/Buenos_Aires AR America/Buenos_Aires AR America/Santiago CL America/Bogota CO America/Lima PE " +
  "America/Caracas VE America/Guayaquil EC America/La_Paz BO America/Asuncion PY America/Montevideo UY America/Costa_Rica CR America/Panama PA America/Guatemala GT America/Havana CU America/Santo_Domingo DO America/Puerto_Rico PR America/Jamaica JM America/Port_of_Spain TT " +
  "Australia/Sydney AU Australia/Melbourne AU Australia/Brisbane AU Australia/Perth AU Australia/Adelaide AU Australia/Darwin AU Australia/Hobart AU Pacific/Auckland NZ Pacific/Fiji FJ Pacific/Port_Moresby PG";
const ZONE_COUNTRY: Record<string, string> = (() => { const p = ZONES.split(" "), o: Record<string, string> = {}; for (let i = 0; i + 1 < p.length; i += 2) o[p[i]] = p[i + 1]; return o; })();
/**
 * Where a device is, from what it already knows: the time zone of its clock, then the language of the system.
 * No address is looked up and nothing is asked of a server.
 */
export function audienceFrom(zone: string, languages: string[] = []): { country?: string; regions: string[]; language?: string; zone: string } {
  const language = (languages[0] ?? "").toLowerCase() || undefined;
  let country = ZONE_COUNTRY[zone];
  const part = zone.split("/")[0], continent = ({ Africa: "africa", Europe: "europe", Asia: "asia", Australia: "oceania", Pacific: "oceania" } as Record<string, string>)[part];
  if (!country) { // a zone that is not listed: the language's country, when it is on the continent the zone names (or no zone is known)
    const m = /-([a-z]{2})$/.exec(language ?? ""), cand = m ? m[1].toUpperCase() : "";
    if (cand && (!zone || zone === "UTC" || (continent ? REGIONS[continent]?.includes(cand) : part === "America" && [...REGIONS["north-america"], ...REGIONS["latin-america"]].includes(cand)))) country = cand;
  }
  const regions = country ? Object.keys(REGIONS).filter((r) => REGIONS[r].includes(country!)) : continent ? [continent] : [];
  return { country, regions, language, zone };
}

/** The mark shared by Datavera.io, KimiLM and KimiOS. */
export const HOUSE_MARK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAMAAAC8EZcfAAAAYFBMVEX+Xl32jSirVwLfcSp/fwDxgDCqVVX/p1PygDDxgDB/AAD/Px////8A/wB/f3+qqgCqqlX//38AAADtfDD1gTL+fgD/AADufC/vfTDvfTDvey/ufC///wDvfS/vfS//VQA6qn11AAAAIHRSTlMCFQMJAp8DA8xaAgQBAQIDAwIA/v0CAS/QsBFPAY1uA15LKcwAAAsoSURBVHja7Vxrl6u2DhWETDKnvbetsc3LwP//l5V5JGBLxkwgbddK1vlyJg9vJGt7S5YN4l/+gg/AD8APwA/AD8D/LEBj3gVCmZ8AzITQb7NTth9gL5LkXQiLAofbCbAX9b2qtX6H8ZL7vWYRAoevKGXe8A923KsXjZQVa0MaoBnwyfb2hjgx9RWHqmoGCvlXJepK5nkuE/F1Nr5UJLkdChGmsQBnfLm8ns+TWn+PY1UXMpaB+krSDt/J5T0JEMAxDhZJOQ3WXpSOAahT0Y1fwS91aM6TQ2Q5WBoDEKMqn1+ySs5lGq1tiMyjNQQc8CdgkT++kp/NNIAc8zRHXvgOAz9AygU+ZBp9qgGT63I0DGUTBqjVHCDzKznThNZdyxfaww0UcL/RrfEh05wYJko7w/lTCtwnKh2AZXIeQvXgmOdw7jSEtYMvlfNEed6d5+NUfLvDyUqtnQxBBw8+Pk11aZH49kAnKw6g7+ApTE7y8ZcTIqSTVwBvLYFPtlqdNQXp8TIGYLpYQtaPdA5CxmGOk58A9a+6Ij+PayScs4p09HgrJQ+LByINODCNNmfoGMYgaxPCkzPrkvl83pxhwp4zyCBRjAcQDZ6zX7icoGkMa0Ara5QLMAsYMEeVkR4/A4s8ZBHjAEyXuucdTAMkx/iTCmZS5w1+yoLMcsxDd+kVQAgZcGCa/miAXWjAZyCPALUJGdCa8OAiQ9hjdlIlZgmwX+t88on6Y3VMk4df84oMUQY/nGl02ICLSQWTwUu5+UTpezjmYZExPYHgKrecFEadrWPcSfX1BPi/7c+XxXFME+aY2SIjNhiX7c3PM3n/y+WEEHEMPoaRBD00HmJZHhYmhggRee9oJQ/UqoMrh+9zeZimoXSMbF0vTnUhoIQZvlecyDSayB3RXq6VxuUOSJYuSKI/iGlS8ulrf7EdwhKIKYifVqQXTHYaxzTC03tyIBrAdVi7xv0Wv4kLESb1EUyjCM6wa70fCe1oQSNU5RdIyBz+kHImmSthXtb7jrzgJAS3IDhZyi+bjG/8OkPHDMm6x95jCg++sJCV3aVThpwp8LqHqdmNf9bCC+5vHM4C7DySuY2x5ld2LuZVpjEXkh964QOxjrdz0DXVyMhas790PMeApha0wbDgzYm5egOkL7TSZ3BMT0mIIUogc6Me0+YhYTGaCpMXNQ3DMcNujBeXEvcYFbhlYrsqjhMtpZkmfZFjco69tMt3QzIJnrh9sJ01OSeCflyPuVS8V/xUGac8+AlnMxtJm6M1TS++aY5hzIuDwc37ziOBU0drGtwWIZlheuSbF5adSMCH/YgDTQlLfPvryFxpUQ3Etz1GTsF1/LLMwTHNCRwzeUxKNxxAeQCfTKKPZRpufTfc+3Z6IsBKsqLqWKbpGR0jeIDa4EriAzTPjoziuOzJcDpm8QEH4PVPBKgdgKsdx+xApgFOx/AAW9SxWoUA9nTcmR9xDKE+ZLHcZ/BX3QsCNCGAHNP0r2+9zjpGE/0LDwsqTc7BbNMv2WEck4qQixM6SNSycak+hmlCOoYHmJkgD3I5zk+yJ0bH9KGakt1NJ1aSNUBFMs3uZhAd1DHcStIOANm1eN5BCa5PL9Vj3K1hei3uwoPTWUSqD6jHOLUUSs1QetBZyrQ5IHtKGeW2MU2tHuQV9XNj/HVNw3AMOANRiprISWAdAZokiF17TxzHmPU4msgvQRHri9NF0b/MNKFcaUm5d5+S+bx4rePyV5jG6G2OYfNiogjjqZVMxTENNlb1ae+n9gnNMb9vqJ2h0A9EN1TnN0wlRAz2DpDskavA+h2OB8CNdLo2o9y0Tla/67gRvtYzVdRFg6/iItbOo5/P3Z7EuXb1XHmb6oO5W3EwUevA/1cOunRVPhTEqiZxljBS9fZuP7U7Be9jfZDI9r1JiErtHp7l+JjVXK6TebVcI0wMxxBJ/VgkGrYhyOJwDNOky+1VyYCP4hjCznON2v8BefUej6nTzNOIKCMv0v8YjqGWg2ZE5/+6I3SntprAWkX03DzFfGT2D/w+CbnT5PuY1jSa3Q+f0KMB2wiOIfbjHjtNaC1vr87zMemoSdOQDQjYqWj4XCnRftLM7tUN5xE2U9+A4kxDfYAb9ZjAYvP9AOjPTwwTt5z/i8+emJ4WS7NkS5h1kPPr2rgsPae/QDOp9LuTmR2ilO2zm4IwSgn5E2HmOqAjQF41ROzjj60PAYCZieIY8Qs8E02aHUY5lFzl5o9oLnsKuJjhGC221Ii8TiUqrm+GYCo6r8BWekUGybCSEjVfSXCMt5n0DFNgJLmUPtdrRasmKucdaSYqVxoNKJmtX5ilxFVubip9cUzDEjWjY7wDBL03erduLiNbmr20KNMM0xhmqduq+QYo9pHWzg9joJJ+GdBEMY3ixEIfpWOM36CPIeJ2YBJPIRv3p2imsaxLyi2yuOjTAyXlnksN8JVK4rf4Gt9CsMpZsNKrI5jNp8bzAw8mgsAuFZaInThhmMYMqqMeJL/My6oZQhAzmXabY9DBV+9T3891DJ5UREiSxtlV0kxPzqiJnKSpj9pJIxxsZ7/2O9G//PXAOrmP0TSD14yTduoYjlFU7+dS7IAImdBGgArLtuVcRUJLsdqjA/UYp+teUXsnVbKgD9gow7vHBeMrwjEVHf+Ml1c2XJ0n+Wqpn1zVCRhN459GMBE1X5oocW3SO07k4KxZ6XNDM42K21dSKx2cEDIodCLHVkf8H3VGV+E9X/8EK1+XpXuVA2eakJNuFflIv63EeUxFmO4LWj1Hv159GO6F7e5XizAJP/fcEbuZR/frNElunxqAiA5xecd5aMJ7T7Vb0KLLxg/jaNJ+RMnAk2ZUrdLOw0xtME2/h41QzFL4cKUGvXk69k4h7MSytYDUNEaEN0kX4dkL01H4sJ5lts4X90wTdlsvEG7tW3IcM8FHYdHGHluB2IMK9ioElUXuypg0sK9kWxkrGXu4C8g1im4NbyY3a00zjQpzzDOPbOjG9078FXVLAGYYZGs/TsTEPj6raRZH4K5ctQu/j+4l8bUq7paAwHEZ62aBDX0qzDT8vpK6seazDRTZ3psqCCNirKB66P2DwdZDX2EdY6spBWM+T9iF7/ro2SNHskQ/i0Rx2RM3RctCodCuO+bYhf1yv++2FBZhblMOAbymuZEzFOElTZnvxce26KT8sa0RIls31SYldUzdVFLme/GFbuwJnL3Mq67gdreA5JgCnSv5w6Z8Oxjf5PSHqPmDRFKWJVMRJteZkodn4zewtQvBbro2Z1+SPuWjFHn+SAaOSXaX0NYzBPfJRZdvHj7yzgx0e74hMaUI9jEF+9gyI77LHQiHetPWkT5v/VTm5zeX6eUeYcwLzdHse6KlWP/J1WoYzJ2U8QMmt2v8p+30M6/e/YYTsYh3miySHeYrxHZnxnYvpRmiORKibNvYTw7sog+5PQ9JtKn2hfMmPFtCjGpeiupGRSPW3f04hEjzXb0RvTvvH5yEkjwO3o6R43pz+oMgSnlvrXfN4Tc4qsGK5WsQ0XoWXqpOuWLS5iNJ93OI0jp3H7y9d2Dan65tRMufwBulrkpPvaTTOvqC4m4nRlv872x1PVWn3yKa2a8kDWKMBImelVVnjSfAvOWaU91bMyRFVw0gZRAbilWU3xad6vX77mHNBoymbrp2QrkCOv+/rNoRHAZY9u6LYo0aK2V1UViY1ZgDjDDLsrq2XVOM4Ay8cFrwpcOkWsHXNKvqpE6KYaOpsbjwv/MuKmT6n71q16g+IaoqWApNemX+NXcBa2OUSvFfav8Zc9jNIJ/blD8APwA/AD8APwBfe/0NogNFnDwxGBkAAAAASUVORK5CYII=";
/** What every game advertises when nobody has bought the space. */
export const HOUSE: Creative[] = [
  { brand: "Datavera.io", short: "DATAVERA", tagline: "Data, made visible", bg: "#F7F5F2", fg: "#1b1b1f", accent: "#ED7D31", mark: HOUSE_MARK, url: "https://datavera.io" },
  { brand: "KimiLM", short: "KimiLM", tagline: "AI agents on your own computer", bg: "#15171c", fg: "#ffffff", accent: "#ED7D31", mark: HOUSE_MARK, url: "https://github.com/kiplabat/KimiLM" },
  { brand: "KimiOS", short: "KimiOS", tagline: "The LLM-native operating system", bg: "#ED7D31", fg: "#ffffff", accent: "#15171c", mark: null, url: "" },
  { brand: "SemaFacts", short: "SEMAFACTS", tagline: "Hire the right staff · semafacts.com", bg: "#0e3a5f", fg: "#ffffff", accent: "#F0F6FB", mark: null, url: "https://semafacts.com" },
];
export const ADS_URL = "https://raw.githubusercontent.com/kiplabat/kimi-game/main/ads/manifest.json";

const HEX = /^#[0-9a-fA-F]{6}$/, REL = /^[A-Za-z0-9][A-Za-z0-9._\-/]{0,119}\.(png|jpg|jpeg|webp)$/;
const str = (v: any, max: number) => typeof v === "string" && v.length > 0 && v.length <= max;

/** Checks a manifest; returns the cleaned manifest (unknown fields dropped) or the reasons it was refused. */
export function validate(m: any): { ok: boolean; errors: string[]; manifest: Manifest | null } {
  const errors: string[] = [], say = (e: string) => { errors.push(e); };
  if (!m || typeof m !== "object") return { ok: false, errors: ["not an object"], manifest: null };
  if (m.v !== 1 && m.v !== 2) say("v must be 1 or 2");
  const PLACE = /^[a-z][a-z0-9]*(\.[a-z0-9]+)?$/, WORD = /^[a-z0-9][a-z0-9\-]{0,39}$/, REGION = /^([A-Z]{2}|[a-z][a-z\-]{2,29})$/;
  const words = (v: any, re: RegExp, max: number) => Array.isArray(v) && v.length > 0 && v.length <= max && v.every((x: any) => typeof x === "string" && re.test(x));
  const creative = (c: any, where: string): Creative | null => {
    if (!c || !str(c.brand, 40)) { say(`${where}: brand is required (at most 40 characters)`); return null; }
    const out: Creative = { brand: c.brand };
    if (c.short !== undefined) { if (str(c.short, 14)) out.short = c.short; else say(`${where}: short is at most 14 characters`); }
    if (c.tagline !== undefined) { if (str(c.tagline, 60)) out.tagline = c.tagline; else say(`${where}: tagline is at most 60 characters`); }
    for (const k of ["bg", "fg", "accent"] as const) if (c[k] !== undefined) { if (HEX.test(c[k])) out[k] = c[k]; else say(`${where}: ${k} must be a colour like #1a2b3c`); }
    for (const k of ["mark", "board", "billboard", "square", "image"] as const) if (c[k] !== undefined && c[k] !== null) {
      if (typeof c[k] === "string" && REL.test(c[k]) && !c[k].includes("..")) out[k] = c[k]; else say(`${where}: ${k} must be a picture path beside the manifest (png, jpg or webp)`);
    }
    if (c.url !== undefined) { if (typeof c.url === "string" && /^https:\/\/[^\s]{4,200}$/.test(c.url)) out.url = c.url; else say(`${where}: url must start with https://`); }
    return out;
  };
  const campaigns: Campaign[] = [];
  if (!Array.isArray(m.campaigns)) say("campaigns must be a list"); else {
    if (m.campaigns.length > 16) say("at most 16 campaigns");
    const ids = new Set<string>();
    m.campaigns.slice(0, 16).forEach((c: any, i: number) => {
      const where = `campaign ${i + 1}`;
      if (!c || !str(c.id, 40) || !/^[a-z0-9][a-z0-9\-]*$/.test(c.id)) { say(`${where}: id is required (lower-case letters, digits, hyphens)`); return; }
      if (ids.has(c.id)) { say(`${where}: id "${c.id}" is used twice`); return; }
      ids.add(c.id);
      if (typeof c.share !== "number" || !(c.share > 0) || c.share > 100) { say(`${where}: share is a percentage above 0 and up to 100`); return; }
      for (const k of ["from", "until"]) if (c[k] !== undefined && (typeof c[k] !== "string" || Number.isNaN(Date.parse(c[k])))) say(`${where}: ${k} must be a date like 2026-12-31`);
      if (c.games !== undefined && (!Array.isArray(c.games) || c.games.some((g: any) => !str(g, 40)))) say(`${where}: games must be a list of game names`);
      if (!Array.isArray(c.creatives) || !c.creatives.length || c.creatives.length > 8) { say(`${where}: 1 to 8 creatives`); return; }
      const list = c.creatives.map((x: any, k: number) => creative(x, `${where}, creative ${k + 1}`)).filter(Boolean) as Creative[];
      const more: Partial<Campaign> = {};
      for (const k of ["placements", "exclusive"] as const) if (c[k] !== undefined) { if (words(c[k], PLACE, 24)) more[k] = c[k]; else say(`${where}: ${k} is a list of placements such as "board" or "car.wing"`); }
      if (c.shares !== undefined) {
        if (c.shares && typeof c.shares === "object" && !Array.isArray(c.shares) && Object.entries(c.shares).every(([k, v]) => PLACE.test(k) && typeof v === "number" && v > 0 && v <= 100)) more.shares = { ...c.shares };
        else say(`${where}: shares gives a percentage (above 0, up to 100) for a placement: { "board": 30 }`);
      }
      if (c.category !== undefined) { if (typeof c.category === "string" && WORD.test(c.category)) more.category = c.category; else say(`${where}: category is one word in lower case, such as "bank"`); }
      if (c.excludes !== undefined) { if (words(c.excludes, WORD, 16)) more.excludes = c.excludes; else say(`${where}: excludes is a list of categories`); }
      if (c.priority !== undefined) { if (typeof c.priority === "number" && Math.abs(c.priority) <= 1000) more.priority = c.priority; else say(`${where}: priority is a number`); }
      if (c.target !== undefined) {
        const t = c.target, out: Target = {};
        if (!t || typeof t !== "object" || Array.isArray(t)) say(`${where}: target is an object`); else {
          for (const k of ["regions", "notRegions"] as const) if (t[k] !== undefined) {
            if (!words(t[k], REGION, 80)) say(`${where}: target.${k} lists countries ("KE") and regions ("east-africa")`);
            else { const bad = t[k].filter((r: string) => !/^[A-Z]{2}$/.test(r) && !REGIONS[r]); if (bad.length) say(`${where}: target.${k}: unknown region ${bad.join(", ")} (known: ${Object.keys(REGIONS).join(", ")})`); else out[k] = t[k]; }
          }
          if (t.languages !== undefined) { if (words(t.languages, /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/, 40)) out.languages = t.languages; else say(`${where}: target.languages lists languages such as "en" or "pt-br"`); }
          for (const k of ["scenes", "platforms"] as const) if (t[k] !== undefined) { if (words(t[k], WORD, 60)) out[k] = t[k]; else say(`${where}: target.${k} is a list of names in lower case`); }
          if (t.hours !== undefined) { if (Array.isArray(t.hours) && t.hours.length === 2 && t.hours.every((h: any) => Number.isInteger(h) && h >= 0 && h <= 24)) out.hours = [t.hours[0], t.hours[1]]; else say(`${where}: target.hours is [from, until] in hours of the day, such as [18, 23]`); }
          if (Object.keys(out).length) more.target = out;
        }
      }
      if (c.team !== undefined) {
        const t = c.team;
        if (!t || !str(t.name, 28) || !Array.isArray(t.livery) || t.livery.length !== 3 || !t.livery.every((x: any) => HEX.test(x))) say(`${where}: team needs a name (at most 28 characters) and livery: three colours like #1a2b3c`);
        else if (t.id !== undefined && !(typeof t.id === "string" && WORD.test(t.id))) say(`${where}: team.id is the game's name for a team, in lower case`);
        else if (t.short !== undefined && !str(t.short, 12)) say(`${where}: team.short is at most 12 characters`);
        else if (t.logo !== undefined && !(typeof t.logo === "string" && REL.test(t.logo) && !t.logo.includes(".."))) say(`${where}: team.logo must be a picture path beside the manifest (png, jpg or webp)`);
        else more.team = { id: t.id, name: t.name, short: t.short, livery: [t.livery[0], t.livery[1], t.livery[2]], ...(t.logo ? { logo: t.logo } : {}) };
      }
      if (list.length) campaigns.push({ id: c.id, advertiser: str(c.advertiser, 60) ? c.advertiser : undefined, share: c.share, from: c.from, until: c.until, games: c.games, ...more, creatives: list.map((x) => ({ ...x, campaign: c.id })) });
    });
  }
  let house: Manifest["house"];
  if (m.house?.creatives !== undefined) {
    if (!Array.isArray(m.house.creatives) || m.house.creatives.length > 8) say("house.creatives: at most 8");
    else { const list = m.house.creatives.map((x: any, k: number) => creative(x, `house creative ${k + 1}`)).filter(Boolean) as Creative[]; if (list.length) house = { creatives: list }; }
  }
  const manifest: Manifest = { v: m.v === 2 ? 2 : 1, updated: str(m.updated, 40) ? m.updated : undefined, ttlDays: typeof m.ttlDays === "number" && m.ttlDays > 0 ? Math.min(m.ttlDays, 365) : undefined, campaigns, house };
  return { ok: errors.length === 0, errors, manifest: errors.length ? null : manifest };
}

const covers = (list: string[], p: string) => list.some((x) => x === p || x === "*" || p.startsWith(x + "."));
function matches(t: Target | undefined, a: Audience): boolean {
  if (!t) return true;
  const here = [a.country, ...(a.regions ?? [])].filter(Boolean) as string[];
  if (t.regions?.length && !t.regions.some((r) => here.includes(r))) return false;
  if (t.notRegions?.some((r) => here.includes(r))) return false;
  if (t.languages?.length && !(a.language && t.languages.some((l) => a.language === l || a.language!.startsWith(l + "-")))) return false;
  if (t.scenes?.length && !(a.scene && t.scenes.includes(a.scene))) return false;
  if (t.platforms?.length && !(a.platform && t.platforms.includes(a.platform))) return false;
  if (t.hours) { if (a.hour == null) return false; const [f, u] = t.hours, h = a.hour; if (f <= u ? !(h >= f && h < u) : !(h >= f || h < u)) return false; }
  return true;
}
/** The campaigns that run now, in this game, for this audience (a campaign for a region is not shown where the region is not known). */
export function eligible(m: Manifest | null, a: Audience): Campaign[] {
  if (!m) return [];
  const now = a.now ?? Date.now();
  return m.campaigns.filter((c) => (!c.from || Date.parse(c.from) <= now) && (!c.until || Date.parse(c.until) + 86399000 >= now) && (!c.games || !c.games.length || c.games.includes(a.game)) && matches(c.target, a));
}
// who goes first: priority, then the campaign that asked for somebody in particular, then the order of the manifest
const ranked = (list: Campaign[]) => list.map((c, i) => [c, i] as const).sort((x, y) => (y[0].priority ?? 0) - (x[0].priority ?? 0) || (y[0].target ? 1 : 0) - (x[0].target ? 1 : 0) || x[1] - y[1]).map((x) => x[0]);
/**
 * Who shares one placement, and how much of it each has. In order: only the campaigns that run there; if one
 * of them has it to itself, that one alone; a campaign is left out when one that goes before it will not stand
 * beside its category (or it beside theirs); shares come from the campaign (its own figure for the placement
 * first) and are scaled down together if they come to more than 100. The house brands have what is left.
 */
export function lineup(m: Manifest | null, a: Audience, placement: string): Campaign[] {
  let list = ranked(eligible(m, a).filter((c) => (c.placements ? covers(c.placements, placement) : placement !== "team")));
  const parent = placement.split(".")[0], shareOf = (c: Campaign, d = c.share) => c.shares?.[placement] ?? c.shares?.[parent] ?? d;
  const sole = list.find((c) => c.exclusive && covers(c.exclusive, placement));
  if (sole) return [{ ...sole, share: shareOf(sole, 100) }];
  const kept: Campaign[] = [];
  for (const c of list) if (!kept.some((k) => (c.category && k.excludes?.includes(c.category)) || (k.category && c.excludes?.includes(k.category)))) kept.push(c);
  list = kept.map((c) => ({ ...c, share: shareOf(c) }));
  const sum = list.reduce((s, c) => s + c.share, 0);
  return sum > 100 ? list.map((c) => ({ ...c, share: (c.share * 100) / sum })) : list;
}
/** The campaigns that run now in this game for an audience nothing is known of, with shares scaled down if they add up to more than 100. */
export function active(m: Manifest | null, game: string, now = Date.now()): Campaign[] {
  const list = eligible(m, { game, now }).filter((c) => !c.placements || c.placements.some((p) => p !== "team"));
  const sum = list.reduce((a, c) => a + c.share, 0);
  return sum > 100 ? list.map((c) => ({ ...c, share: (c.share * 100) / sum })) : list;
}
/**
 * Teams taken over by advertisers. ids: the teams of the game that can be taken, the first to go first. A
 * campaign that names a team has that one (the first to ask, by rank); the others are given the next free one.
 */
export function teamsFor(m: Manifest | null, a: Audience, ids: string[]): Record<string, TeamBuy & { campaign: string; creative: Creative }> {
  const out: Record<string, TeamBuy & { campaign: string; creative: Creative }> = {}, list = ranked(eligible(m, a).filter((c) => c.team));
  const give = (id: string, c: Campaign) => { out[id] = { ...c.team!, id, campaign: c.id, creative: c.creatives[0] }; };
  const rest: Campaign[] = [];
  for (const c of list) { const id = c.team!.id; if (id && ids.includes(id)) { if (!out[id]) give(id, c); } else if (!id) rest.push(c); }
  for (const c of rest) { const id = ids.find((x) => !out[x]); if (id) give(id, c); }
  return out;
}
/**
 * What an operator should look at before publishing: placements two campaigns each want to themselves, a team
 * asked for twice, shares that come to more than the space, categories that push a campaign out, and
 * placements no game has. Only campaigns that can meet are compared (their dates and games overlap).
 */
export function conflicts(m: Manifest): string[] {
  const out: string[] = [], cs = m.campaigns;
  const span = (c: Campaign) => [c.from ? Date.parse(c.from) : -Infinity, c.until ? Date.parse(c.until) + 86399000 : Infinity];
  const meet = (x: Campaign, y: Campaign) => { const [a0, a1] = span(x), [b0, b1] = span(y); if (a0 > b1 || b0 > a1) return false; if (x.games?.length && y.games?.length && !x.games.some((g) => y.games!.includes(g))) return false; const rx = x.target?.regions, ry = y.target?.regions; if (rx?.length && ry?.length && !rx.some((r) => ry.includes(r)) && !rx.some((r) => ry.some((q) => REGIONS[q]?.includes(r) || REGIONS[r]?.includes(q)))) return false; return true; };
  const runsOn = (c: Campaign, p: string) => (c.placements ? covers(c.placements, p) : p !== "team");
  for (const c of cs) for (const p of [...(c.placements ?? []), ...(c.exclusive ?? []), ...Object.keys(c.shares ?? {})]) if (!PLACEMENTS[p] && !Object.keys(PLACEMENTS).some((k) => k.startsWith(p + "."))) out.push(`${c.id}: "${p}" is not a placement the engine knows (a game may still have it)`);
  for (const c of cs) for (const p of c.exclusive ?? []) if (c.placements && !covers(c.placements, p) && !c.placements.some((q) => q.startsWith(p + "."))) out.push(`${c.id}: exclusive on "${p}" but it does not run there`);
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const x = cs[i], y = cs[j]; if (!meet(x, y)) continue;
    for (const p of x.exclusive ?? []) if ((y.exclusive ?? []).some((q) => q === p || q.startsWith(p + ".") || p.startsWith(q + "."))) out.push(`${x.id} and ${y.id} both want "${p}" to themselves: ${ranked([x, y])[0].id} will have it`);
    if (x.team && y.team && x.team.id && x.team.id === y.team.id) out.push(`${x.id} and ${y.id} both ask for the team "${x.team.id}": ${ranked([x, y])[0].id} will have it`);
    if ((x.category && y.excludes?.includes(x.category)) || (y.category && x.excludes?.includes(y.category))) out.push(`${x.id} and ${y.id} will not share a placement (categories): where both would run, only ${ranked([x, y])[0].id} is shown`);
  }
  for (const p of Object.keys(PLACEMENTS)) if (p !== "team") {
    const on = cs.filter((c) => runsOn(c, p)), parent = p.split(".")[0];
    // the worst case: every campaign that could be on this placement at once
    let worst = 0; for (const c of on) { const sum = on.filter((d) => d === c || meet(c, d)).reduce((s, d) => s + (d.shares?.[p] ?? d.shares?.[parent] ?? d.share), 0); worst = Math.max(worst, sum); }
    if (worst > 100.001) out.push(`"${p}": the shares can come to ${Math.round(worst)}% at once; they will be scaled down together to fit`);
  }
  return [...new Set(out)];
}

/**
 * Shares n slots out: each campaign gets its percentage of them (largest remainders make up the count),
 * the house creatives share what is left equally, and every line is spread evenly along the slots.
 */
export function allocate(n: number, campaigns: Campaign[], house: Creative[], rotate = 0): Creative[] {
  if (n <= 0) return [];
  const paid = campaigns.reduce((a, c) => a + c.share, 0), left = Math.max(0, 100 - paid);
  const lines: { w: number; pick: (k: number) => Creative }[] = campaigns.map((c) => ({ w: c.share, pick: (k: number) => c.creatives[k % c.creatives.length] }));
  if (house.length && (left > 0 || !lines.length)) for (const h of house) lines.push({ w: (left || 100) / house.length, pick: () => h });
  const total = lines.reduce((a, l) => a + l.w, 0) || 1;
  const exact = lines.map((l) => (l.w / total) * n), count = exact.map(Math.floor);
  let short = n - count.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; short > 0; k++, short--) count[order[k % order.length][1]]++;
  const marks: [number, number, number][] = [];
  lines.forEach((_, i) => { for (let k = 0; k < count[i]; k++) marks.push([((k + 0.5) * n) / count[i] + i * 1e-6, i, k]); });
  marks.sort((a, b) => a[0] - b[0]);
  const out = marks.map(([, i, k]) => lines[i].pick(k));
  const r = ((rotate % n) + n) % n;
  return r ? out.slice(r).concat(out.slice(0, r)) : out;
}

/** The share of n slots each campaign ends up with (for the operator's tool and for tests). */
export function shares(plan: Creative[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of plan) { const k = c.campaign ?? "house"; out[k] = (out[k] ?? 0) + 1; }
  return out;
}

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
/** True when sig (base64, ECDSA P-256 with SHA-256) is the key holder's signature of text. */
export async function verify(text: string, sig: string, jwk: any): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64(sig), new TextEncoder().encode(text));
  } catch { return false; }
}

// ------------------------------------------------------------------------------------------ in the game
type Opts = { game?: string; url?: string; key?: any; house?: Creative[]; online?: boolean; refreshMinutes?: number; local?: boolean; platform?: string };
type Atlas = { canvas: any; creatives: Creative[]; rows: number; row: (i: number) => [number, number]; redraw: () => void; onRedraw?: () => void;
  /** The next row of a part (they come round again when the part runs out), and the placement a row belongs to. */
  next: (placement?: string) => number; placement: (row: number) => string };
/** One kind of ad space a game has: how many places, and their shape. */
export type Stock = { placement: string; count: number; shape?: "board" | "billboard" | "square" | "name" | "colours"; note?: string };
declare const __ADS_KEY__: any;
/** The key the build was given (ads/key.json); null when adverts are not signed. */
const BUILT_KEY = typeof __ADS_KEY__ !== "undefined" ? __ADS_KEY__ : null;
const state = {
  game: "game", url: ADS_URL, key: BUILT_KEY as any, house: HOUSE, online: true, refresh: 30,
  manifest: null as Manifest | null, base: "", source: "house", error: "", updated: "",
  images: new Map<string, any>(), atlases: [] as { a: Atlas; group: string; format: string }[], listeners: [] as (() => void)[],
  counts: {} as Record<string, { brand: string; impressions: number; seconds: number; places?: Record<string, { impressions: number; seconds: number }> }>, since: Date.now(), poll: 0, timer: 0 as any, started: false,
  // who is looking, as far as the device itself can tell (never sent): see audienceFrom
  local: true, scene: "", platform: "", where: null as ReturnType<typeof audienceFrom> | null, stock: [] as Stock[], cachedAt: 0,
};
const g: any = globalThis;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** Where and when this device is. With "adverts for my region" off, only the game, the scene and the platform are used. */
function audience(): Audience {
  if (!state.where) {
    let zone = ""; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ""; } catch {}
    const nav: any = typeof navigator !== "undefined" ? navigator : null;
    state.where = audienceFrom(zone, nav ? [...(nav.languages ?? []), nav.language].filter(Boolean) : []);
  }
  if (!state.platform) state.platform = g.kimi?.ads?.get ? "kimilm" : g.kimiDesktop ? "desktop" : "web";
  const a: Audience = { game: state.game, scene: state.scene || undefined, platform: state.platform };
  if (state.local) { a.country = state.where.country; a.regions = state.where.regions; a.language = state.where.language; a.hour = new Date().getHours(); }
  return a;
}
const ALIAS: Record<string, string> = { boards: "board", billboards: "billboard", cars: "car.wing", vans: "vehicle", podium: "podium", helmets: "helmet", tyres: "tyre", wheels: "wheel" };

// Pictures kept on the device (IndexedDB), so that the adverts last seen are still whole with no connection.
const store = {
  db: null as any,
  open(): Promise<any> {
    if (store.db) return Promise.resolve(store.db);
    return new Promise((done) => {
      try {
        const idb: any = g.indexedDB; if (!idb) return done(null);
        const rq = idb.open("kimi-game-ads", 1);
        rq.onupgradeneeded = () => { rq.result.createObjectStore("pictures"); };
        rq.onsuccess = () => { store.db = rq.result; done(store.db); };
        rq.onerror = () => done(null); rq.onblocked = () => done(null);
        setTimeout(() => done(store.db), 2500);
      } catch { done(null); }
    });
  },
  async run<T>(mode: string, fn: (s: any) => any): Promise<T | null> {
    const db = await store.open(); if (!db) return null;
    return new Promise((done) => { try { const rq = fn(db.transaction("pictures", mode).objectStore("pictures")); rq.onsuccess = () => done(rq.result as T); rq.onerror = () => done(null); } catch { done(null); } });
  },
  get: (k: string) => store.run<any>("readonly", (s) => s.get(k)),
  put: (k: string, v: any) => store.run("readwrite", (s) => s.put(v, k)),
  keys: () => store.run<string[]>("readonly", (s) => s.getAllKeys()),
  del: (k: string) => store.run("readwrite", (s) => s.delete(k)),
};
const asDataUrl = (blob: any): Promise<string> => new Promise((done) => { try { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = () => done(""); r.readAsDataURL(blob); } catch { done(""); } });
const show = (url: string): Promise<any> => new Promise((done) => { try { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => done(im); im.onerror = () => done(null); im.src = url; setTimeout(() => done(null), 8000); } catch { done(null); } });

const houseNow = () => (state.manifest?.house?.creatives?.length ? state.manifest.house.creatives.map((c) => ({ ...c, campaign: "house" })) : state.house.map((c) => ({ ...c, campaign: "house" })));
const src = (p: string) => (/^data:|^blob:|^https?:/.test(p) ? p : state.base + p);

/** A picture: fetched when there is a connection (and kept on the device), from the device otherwise. */
async function loadImage(path: string): Promise<void> {
  if (state.images.has(path) || typeof Image === "undefined") return;
  if (/^data:|^blob:/.test(path)) { const im = await show(path); if (im) state.images.set(path, im); return; }
  const key = src(path);
  let url = "";
  if (typeof fetch !== "undefined" && state.online && !(typeof navigator !== "undefined" && navigator.onLine === false)) {
    try {
      const res: any = await Promise.race([fetch(key, { credentials: "omit" }), new Promise((r) => setTimeout(() => r(null), 8000))]);
      if (res && res.ok) { const blob = await res.blob(); if (blob.size <= 2_000_000 && /^image\//.test(blob.type || "image/png")) { url = await asDataUrl(blob); if (url) store.put(key, url); } }
    } catch {}
  }
  if (!url) url = (await store.get(key)) ?? "";
  const im = url ? await show(url) : state.online ? await show(key) : null; // (a picture that cannot be read as data can still be shown)
  if (im) state.images.set(path, im);
}
/** Forget the pictures no campaign of the manifest uses any more. */
async function prune(m: Manifest) {
  const want = new Set<string>();
  for (const c of [...m.campaigns.flatMap((x) => x.creatives), ...(m.house?.creatives ?? [])]) for (const k of ["mark", "board", "billboard", "square", "image"] as const) if (c[k] && !/^data:|^blob:/.test(c[k] as string)) want.add(src(c[k] as string));
  for (const c of m.campaigns) if (c.team?.logo && !/^data:|^blob:/.test(c.team.logo)) want.add(src(c.team.logo));
  for (const k of (await store.keys()) ?? []) if (!want.has(k)) store.del(k);
}
async function preload(list: Creative[]) {
  const paths = new Set<string>();
  for (const c of list) for (const k of ["mark", "board", "billboard", "square", "image"] as const) if (c[k]) paths.add(c[k] as string);
  await Promise.all([...paths].map(loadImage));
}
function changed() {
  for (const { a } of state.atlases) a.redraw();
  for (const f of state.listeners) { try { f(); } catch {} }
}
/** Get the manifest: from KimiLM, from the desktop app's shell, or straight from the address. */
async function fetchManifest(): Promise<{ text: string; sig?: string; images?: Record<string, string>; via: string } | null> {
  const withTimeout = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
  try {
    if (g.kimi?.ads?.get) { const r: any = await withTimeout(Promise.resolve(g.kimi.ads.get(state.url)), 9000); return r && r.text ? { ...r, via: "host" } : null; }
    if (g.kimiDesktop?.ads) { const r: any = await withTimeout(Promise.resolve(g.kimiDesktop.ads(state.url)), 9000); return r && r.text ? { ...r, via: "desktop" } : null; }
    if (typeof fetch === "undefined" || (typeof navigator !== "undefined" && navigator.onLine === false)) return null;
    const res: any = await withTimeout(fetch(state.url, { cache: "no-store", credentials: "omit" }), 7000);
    if (!res || !res.ok) return null;
    const text = await res.text();
    let sig: string | undefined;
    if (state.key) { const s: any = await withTimeout(fetch(state.url.replace(/\.json$/, ".sig"), { cache: "no-store", credentials: "omit" }), 7000); if (s && s.ok) sig = await s.text(); }
    return { text, sig, via: "online" };
  } catch { return null; }
}
async function accept(text: string, sig: string | undefined, via: string, images?: Record<string, string>): Promise<boolean> {
  if (text.length > 60000) { state.error = "the manifest is too large"; return false; }
  if (state.key && !(sig && (await verify(text, sig, state.key)))) { state.error = "the manifest is not signed by the operator's key"; return false; }
  let parsed: any; try { parsed = JSON.parse(text); } catch { state.error = "the manifest is not JSON"; return false; }
  const v = validate(parsed);
  if (!v.ok || !v.manifest) { state.error = v.errors[0] ?? "the manifest was refused"; return false; }
  // pictures handed over by the host (KimiLM, the desktop app) are kept on the device as well
  if (images) for (const [k, url] of Object.entries(images)) if (/^data:image\//.test(url)) { const im = await show(url); if (im) { state.images.set(k, im); if (url.length < 2_800_000) store.put(src(k), url); } }
  state.manifest = v.manifest; state.source = via; state.error = ""; state.updated = v.manifest.updated ?? "";
  // every campaign that could be shown on this device, whatever the hour or the circuit: all of it is there when the connection is not
  const mine = eligible(v.manifest, { ...audience(), hour: undefined, scene: undefined }).concat(v.manifest.campaigns.filter((c) => c.target?.hours || c.target?.scenes));
  await preload([...new Set(mine)].flatMap((c) => c.creatives).concat(houseNow()));
  await Promise.all([...new Set(mine)].map((c) => c.team?.logo).filter(Boolean).map((p) => loadImage(p as string)));
  if (via !== "cache") prune(v.manifest);
  return true;
}
async function refresh() {
  if (!state.online) return;
  const r = await fetchManifest();
  if (!r) return;
  if (await accept(r.text, r.sig, r.via, r.images)) {
    state.cachedAt = Date.now();
    save("ads:" + state.game, { text: r.text, sig: r.sig ?? null, at: state.cachedAt, base: state.base });
    changed();
  }
}

function fit(c: any, text: string, weight: number, size: number, maxW: number) {
  let s = size; c.font = `${weight} ${s}px system-ui, "Segoe UI", Arial, sans-serif`;
  const m = c.measureText(text).width; if (m > maxW) { s *= maxW / m; c.font = `${weight} ${s}px system-ui, "Segoe UI", Arial, sans-serif`; }
  return s;
}
/** Draws one advert into a rectangle of a 2D canvas: the advertiser's own artwork when it has some for this shape, a wordmark otherwise. */
export function drawCreative(c: any, cr: Creative, x: number, y: number, w: number, h: number) {
  const ratio = w / h, shape = ratio > 5 ? "board" : ratio > 1.4 ? "billboard" : "square";
  const art = state.images.get((cr as any)[shape] ?? "") ?? state.images.get(cr.image ?? "");
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = cr.bg ?? "#101418"; c.fillRect(x, y, w, h);
  if (art) {
    const k = Math.min(w / art.width, h / art.height), dw = art.width * k, dh = art.height * k;
    c.drawImage(art, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    c.restore(); return;
  }
  const mark = cr.mark ? state.images.get(cr.mark) : null, fg = cr.fg ?? "#ffffff", acc = cr.accent ?? fg;
  c.textBaseline = "middle";
  if (shape === "square") {
    c.textAlign = "center";
    if (mark) { const s = h * 0.42; c.drawImage(mark, x + (w - s) / 2, y + h * 0.1, s, s); }
    c.fillStyle = fg; fit(c, cr.brand, 900, h * 0.2, w * 0.88); c.fillText(cr.brand, x + w / 2, y + h * (mark ? 0.68 : 0.45));
    if (cr.tagline) { c.fillStyle = acc; fit(c, cr.tagline, 600, h * 0.08, w * 0.88); c.fillText(cr.tagline, x + w / 2, y + h * (mark ? 0.84 : 0.66)); }
  } else {
    const tag = shape === "billboard" && !!cr.tagline, pad = h * 0.14, ms = mark ? (tag ? h * 0.42 : h - pad * 2) : 0; // with a line beneath, the mark stays in the upper part
    c.font = `900 ${h * (tag ? 0.34 : 0.56)}px system-ui, "Segoe UI", Arial, sans-serif`;
    const avail = w - pad * 2 - (mark ? ms + pad : 0);
    const size = fit(c, cr.brand, 900, h * (tag ? 0.34 : 0.56), avail), tw = c.measureText(cr.brand).width;
    const total = tw + (mark ? ms + pad : 0), x0 = x + (w - total) / 2;
    if (mark) c.drawImage(mark, x0, tag ? y + h * 0.4 - ms / 2 : y + pad, ms, ms);
    c.textAlign = "left"; c.fillStyle = fg; c.fillText(cr.brand, x0 + (mark ? ms + pad : 0), y + h * (tag ? 0.4 : 0.53));
    if (tag) { c.fillStyle = acc; c.textAlign = "center"; fit(c, cr.tagline!, 600, h * 0.13, w - pad * 2); c.fillText(cr.tagline!, x + w / 2, y + h * 0.78); }
    else { c.fillStyle = acc; c.fillRect(x, y + h - Math.max(2, h * 0.07), w, Math.max(2, h * 0.07)); }
    void size;
  }
  c.restore();
}

export const ads = {
  HOUSE, PLACEMENTS, REGIONS, validate, active, eligible, lineup, teamsFor, conflicts, audienceFrom, allocate, shares, verify, draw: drawCreative,
  /** Set the game's name (campaigns can name the games they run in), and optionally another address or a signing key. */
  configure(o: Opts) {
    if (o.game) state.game = o.game;
    if (o.url) state.url = o.url;
    if (o.key !== undefined) state.key = o.key;
    if (o.house) state.house = o.house;
    if (o.online !== undefined) state.online = o.online;
    if (o.refreshMinutes) state.refresh = Math.max(5, o.refreshMinutes);
    if (o.local !== undefined) state.local = o.local;
    if (o.platform) state.platform = o.platform;
    state.base = state.url.replace(/[^/]*$/, "");
    return ads;
  },
  /** The kinds of ad space this game has (shown by status(), and by the operator's tool for the games it knows). */
  inventory(list?: Stock[]) { if (list) state.stock = list.map((x) => ({ ...x })); return state.stock.map((x) => ({ ...x, name: PLACEMENTS[x.placement] ?? x.placement })); },
  /** Where the player is inside the game (a circuit, a district): campaigns can ask for it. The adverts are drawn again if it changes who is shown. */
  scene(name: string) { if (name === state.scene) return; const before = JSON.stringify(ads.status().campaigns); state.scene = name; if (JSON.stringify(ads.status().campaigns) !== before) changed(); },
  /** Adverts for the region and language of this device (on), or the same for everybody (off). Nothing is sent either way. */
  setLocal(on: boolean) { if (state.local === on) return; state.local = on; changed(); },
  /** What the device takes itself to be, for the settings screen: { country, regions, language, hour, scene, platform }. */
  audience,
  /** Load the house brands, then the last manifest seen, then (in the background) the current one. */
  async start() {
    if (!state.base) ads.configure({});
    await preload(houseNow());
    if (!state.started) {
      state.started = true;
      const saved: any = await load("ads:" + state.game, null);
      // the manifest last seen stays, with its pictures, until the next time the device is online (each campaign
      // still ends on its own last day); an operator who wants it dropped sooner sets ttlDays in the manifest
      if (saved?.text && state.online) {
        let ttl = 0; try { ttl = JSON.parse(saved.text).ttlDays ?? 0; } catch {}
        if (saved.base) state.base = saved.base;
        if (!ttl || Date.now() - (saved.at ?? 0) < ttl * 86400000) { if (await accept(saved.text, saved.sig ?? undefined, "cache")) state.cachedAt = saved.at ?? 0; }
      }
      const c: any = await load("ads:counts:" + state.game, null);
      if (c?.counts) { state.counts = c.counts; state.since = c.since ?? Date.now(); }
      changed();
      if (typeof setInterval !== "undefined") state.timer = setInterval(refresh, state.refresh * 60000);
    }
    refresh();
    return ads;
  },
  /** Turn the online adverts off (house brands only, and no request is made) or back on. */
  setOnline(on: boolean) {
    state.online = on;
    if (!on) { state.manifest = null; state.source = "house"; changed(); } else if (state.started) refresh();
  },
  /**
   * n adverts for n places, in order. group: a name for this set of places, so that sets do not all start alike.
   * placement: the kind of ad space (see PLACEMENTS); the campaigns that run there share it.
   */
  plan(n: number, group = "", placement = ALIAS[group] ?? "board"): Creative[] { return allocate(n, lineup(state.manifest, audience(), placement), houseNow(), group ? hash(group) % Math.max(1, n) : 0); },
  /** Teams taken over by advertisers: { [team id]: { name, short, livery, logo, creative, campaign } }. ids: the teams that can be taken, the first to go first. */
  teams(ids: string[]) { return teamsFor(state.manifest, audience(), ids); },
  /**
   * A picture of the manifest, once it is loaded (an image to draw), or null: a bought team's logo, a creative's mark.
   * Pictures arrive after the manifest; onChange tells when.
   */
  picture(path?: string | null): any { return (path && state.images.get(path)) || null; },
  /**
   * A canvas holding `rows` adverts stacked top to bottom, kept up to date. Make a texture of `canvas`;
   * row(i) gives the v range of row i (for a flipped canvas texture); set onRedraw to mark the texture dirty.
   */
  atlas(rows: number, o: { w?: number; rh?: number; group?: string; placement?: string; parts?: [string, number][] } = {}): Atlas {
    const w = o.w ?? 512, rh = o.rh ?? 64, canvas: any = document.createElement("canvas");
    canvas.width = w; canvas.height = rh * rows;
    // the rows can be divided between placements (parts: [["board", 12], ["bridge", 4]]), each shared out on its own
    const group = o.group ?? "atlas", parts: [string, number, number][] = [];
    let at = 0; for (const [pl, n] of o.parts ?? [[o.placement ?? ALIAS[group] ?? "board", rows]]) { const k = Math.max(0, Math.min(n, rows - at)); if (k) parts.push([pl, at, k]); at += k; }
    if (at < rows) parts.push([parts[parts.length - 1]?.[0] ?? "board", at, rows - at]);
    const used = parts.map(() => 0);
    const a: Atlas = { canvas, creatives: [], rows, row: (i) => [1 - ((i % rows) + 1) / rows, 1 - (i % rows) / rows],
      next(placement) { let k = parts.findIndex((x) => x[0] === placement); if (k < 0) k = 0; return parts[k][1] + (used[k]++ % parts[k][2]); },
      placement(row) { const r = ((row % rows) + rows) % rows; return (parts.find((x) => r >= x[1] && r < x[1] + x[2]) ?? parts[0])[0]; },
      redraw() {
        a.creatives = parts.flatMap(([pl, , n]) => ads.plan(n, group + ":" + pl, pl));
        const c = canvas.getContext("2d");
        a.creatives.forEach((cr, i) => drawCreative(c, cr, 0, i * rh, w, rh));
        a.onRedraw?.();
      } };
    state.atlases.push({ a, group: o.group ?? "atlas", format: "" });
    a.redraw();
    return a;
  },
  /** Stop keeping an atlas up to date (when its texture is thrown away). */
  release(a: Atlas) { const i = state.atlases.findIndex((x) => x.a === a); if (i >= 0) state.atlases.splice(i, 1); },
  /** Called when the adverts change (a new manifest arrived, or the setting changed). */
  onChange(fn: () => void) { state.listeners.push(fn); return () => { const i = state.listeners.indexOf(fn); if (i >= 0) state.listeners.splice(i, 1); }; },
  /**
   * Count viewable impressions the way the in-game advertising guidelines describe them: at least half of
   * the advert on screen, covering at least 1.5 % of the screen, seen at no more than 55 degrees, for one
   * continuous second. Call every frame with the camera and the adverts near it; it samples five times a
   * second. Things in front of an advert are not checked (occlusion is not measured). Beside the impressions
   * it adds up the seconds each advertiser was on screen at all (half visible, from the front, 0.1 % of the
   * screen): fast games show boards for less than a second, and that time is still worth reporting.
   */
  measure(dt: number, camera: any, slots: AdSlot[], maxDist = 260) {
    state.poll += dt;
    if (state.poll < 0.2 || !camera) return;
    const step = state.poll; state.poll = 0;
    const e = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements, cw = camera.matrixWorld.elements, cx = cw[12], cy = cw[13], cz = cw[14];
    const proj = (x: number, y: number, z: number) => {
      const vx = e[0] * x + e[4] * y + e[8] * z + e[12], vy = e[1] * x + e[5] * y + e[9] * z + e[13], vz = e[2] * x + e[6] * y + e[10] * z + e[14];
      const w = p[3] * vx + p[7] * vy + p[11] * vz + p[15];
      return w <= 0.01 ? null : [(p[0] * vx + p[4] * vy + p[8] * vz + p[12]) / w, (p[1] * vx + p[5] * vy + p[9] * vz + p[13]) / w];
    };
    for (const s of slots) {
      const dx = cx - s.x, dy = cy - s.y, dz = cz - s.z, d2 = dx * dx + dy * dy + dz * dz;
      let seen = false, inView = false;
      if (d2 < maxDist * maxDist && d2 > 0.01) {
        const cos = (dx * s.nx + dy * s.ny + dz * s.nz) / Math.sqrt(d2);
        if (cos >= 0.17) { // from the front
          const rx = s.nz, rz = -s.nx, rl = Math.hypot(rx, rz) || 1, hx = (rx / rl) * s.w * 0.5, hz = (rz / rl) * s.w * 0.5, hy = s.h * 0.5;
          const cs = [proj(s.x - hx, s.y - hy, s.z - hz), proj(s.x + hx, s.y - hy, s.z + hz), proj(s.x + hx, s.y + hy, s.z + hz), proj(s.x - hx, s.y + hy, s.z - hz)];
          if (cs.every(Boolean)) {
            const xs = cs.map((q) => q![0]), ys = cs.map((q) => q![1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
            const area = (x1 - x0) * (y1 - y0), vis = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)) * Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
            inView = area > 0 && vis / area >= 0.5 && vis / 4 >= 0.001; // on screen and large enough to make out
            seen = inView && cos >= 0.5736 && vis / 4 >= 0.015; // the industry's rule: within 55 degrees, 1.5% of the screen
          }
        }
      }
      if (!seen) { s.t = 0; s.counted = false; }
      if (!inView) continue;
      const k = s.creative.campaign ?? "house", key = k === "house" ? "house:" + s.creative.brand : k;
      const row = (state.counts[key] ??= { brand: s.creative.brand, impressions: 0, seconds: 0 });
      const place = ((row.places ??= {})[s.placement ?? "board"] ??= { impressions: 0, seconds: 0 }); // and where it was seen
      row.seconds += step; place.seconds += step; // time on screen, by the looser test
      if (!seen) continue;
      s.t = (s.t ?? 0) + step;
      if (s.t >= 1 && !s.counted) { s.counted = true; row.impressions++; place.impressions++; }
    }
  },
  /** What has been seen on this device: viewable impressions and seconds per campaign (house brands each on their own line). */
  report() {
    save("ads:counts:" + state.game, { counts: state.counts, since: state.since });
    return { game: state.game, since: new Date(state.since).toISOString(), counts: JSON.parse(JSON.stringify(state.counts)) };
  },
  /** Where the adverts came from, who is in them now for this device, and what the device takes itself to be. */
  status() {
    const a = audience(), list = eligible(state.manifest, a), board = lineup(state.manifest, a, "board");
    return { source: state.source, online: state.online, updated: state.updated, error: state.error, signed: !!state.key, local: state.local,
      audience: { country: a.country ?? null, regions: a.regions ?? [], language: a.language ?? null, scene: a.scene ?? null, platform: a.platform ?? null },
      keptSince: state.cachedAt ? new Date(state.cachedAt).toISOString() : null,
      campaigns: list.map((c) => ({ id: c.id, advertiser: c.advertiser ?? c.creatives[0].brand, share: Math.round((board.find((b) => b.id === c.id)?.share ?? c.share) * 10) / 10, until: c.until ?? null,
        placements: c.placements ?? null, exclusive: c.exclusive ?? null, team: c.team?.name ?? null, targeted: !!c.target })),
      houseShare: Math.max(0, Math.round((100 - board.reduce((s, c) => s + c.share, 0)) * 10) / 10), inventory: ads.inventory() };
  },
  /** For tests and tools: use this manifest now. */
  async use(manifest: any, base = "", where?: { zone?: string; languages?: string[] }) { const v = validate(manifest); if (!v.ok || !v.manifest) return v; if (where) state.where = audienceFrom(where.zone ?? "", where.languages ?? []); state.manifest = v.manifest; if (base) state.base = base; state.source = "given"; await preload(eligible(v.manifest, audience()).flatMap((c) => c.creatives)); await Promise.all(v.manifest.campaigns.map((c) => c.team?.logo).filter(Boolean).map((p) => loadImage(p as string))); changed(); return v; },
};
