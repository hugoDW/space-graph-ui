// =========================================================================
// Buildings, rooms and objects: the sample data and the graph made from it
//
// One made-up campus, frozen on a Tuesday at 10:42. What the fields mean:
//   short     name on the small tag, 77 px wide at most (66 with an open issue)
//   v         five measures from 0 (idle) to 1 (at its limit), in BASIS order
//   claim     what is going on right now
//   factors   why, with weights that add up to 1
//   precedent facts on file
//   tension   true when it needs attention (shown in coral)
//   noun      what a link calls it, as in "Air Valve, Seminar 2 chokes this room"
//   place     where it is, when that is not the name of its area on the map
// =========================================================================

// The world has two shapes: tall for phones and the narrow frame, wide for a full window.
const TALL = [480, 780];
const WIDE = [1180, 640];
export let [WORLD_W, WORLD_H] = TALL;
export let isWide = false;

// Moves every tag and area name to its place in the other shape. Returns true when the shape changed.
export function setWorldShape({ nodes, domains }, wide) {
  if (wide === isWide) return false;
  isWide = wide;
  [WORLD_W, WORLD_H] = wide ? WIDE : TALL;
  for (const n of nodes) {
    [n.homeX, n.homeY] = wide ? n.wide : n.tall;
    [n.customX, n.customY] = [n.homeX, n.homeY];
  }
  for (const d of domains) [d.x, d.y] = wide ? d.wide : d.tall;
  return true;
}

export const LAYOUTS = ["constellation", "sunburst", "grid", "spectra"];
export const LAYOUT_NAMES = {
  constellation: "Map",
  sunburst: "Orbit",
  grid: "Grid",
  spectra: "List",
};

export const TOUR_PATH = ["A102", "VAV-102", "AHU-A1", "TK-1", "HP-2", "BMS-1", "R-2", "UPS-1", "MSB-1"];

export const BASIS = [
  { name: "Temperature" },
  { name: "Air quality" },
  { name: "Occupancy" },
  { name: "Power" },
  { name: "Wear" },
];

const DOMAINS = [
  { id: "D1", deck: 0, label: "Tannery, offices", tall: [420, 256], wide: [502, 287] },
  { id: "D2", deck: 1, label: "Tannery, server room", tall: [150, 198], wide: [855, 24] },
  { id: "D3", deck: 2, label: "Boiler House", tall: [240, 24], wide: [1032, 258] },
  { id: "D4", deck: 3, label: "Annex, teaching", tall: [60, 430], wide: [237, 83] },
  { id: "D5", deck: 4, label: "Annex, labs", tall: [420, 590], wide: [148, 463] },
];

const RAW_NODES = [
  // Deck 0: Tannery, offices
  {
    id: "BLD-T", deck: 0, short: "Tannery", title: "Tannery", kind: "BUILDING", tension: false,
    tall: [420, 466], wide: [502, 382],
    v: [0.46, 0.44, 0.59, 0.52, 0.48],
    claim: "Four floors of offices, a library and a café. 213 people are in, and one air unit runs weak.",
    factors: [["People in the building", 0.42], ["T2 air unit running weak", 0.35], ["Server room load", 0.23]],
    precedent: "3,456 m², 4 floors",
  },
  {
    id: "T001", deck: 0, short: "Café", title: "Café", kind: "ROOM", tension: false,
    tall: [420, 524], wide: [502, 323],
    v: [0.34, 0.41, 0.46, 0.38, 0.14],
    claim: "11 of 24 seats taken. It fills up when the lecture in the Annex lets out at 11:45.",
    factors: [["Lunch rush from the Annex", 0.5], ["Ovens and coffee machine", 0.3], ["Door open to the quay", 0.2]],
    precedent: "104 m², 24 seats",
  },
  {
    id: "T212", deck: 0, short: "Design", title: "Design Team", kind: "ROOM", tension: true,
    tall: [420, 408], wide: [502, 440],
    v: [0.96, 0.62, 0.62, 0.3, 0.22],
    claim: "25.8 °C against a set point of 21.4 °C. Weak supply air and sun from the south keep pushing it up.",
    factors: [["Weak supply air", 0.48], ["Sun on the south windows", 0.32], ["Desks and screens in use", 0.2]],
    precedent: "120 m², 24 desks",
  },
  {
    id: "AHU-T2", deck: 0, short: "Air Unit T2", title: "Air Handling Unit T2", kind: "OBJECT", tension: true,
    tall: [420, 350], wide: [678, 382],
    v: [0.32, 0.7, 0.28, 0.92, 0.99],
    claim: "The filter is at 247 of 250 Pa, so the offices get 30% less air than they ask for.",
    factors: [["Clogged filter", 0.56], ["Fans already flat out", 0.28], ["Leaky ductwork", 0.16]],
    precedent: "Installed 2018, filter due now",
  },
  {
    id: "T201", deck: 0, short: "Library", title: "Library", kind: "ROOM", tension: false,
    tall: [420, 292], wide: [678, 440],
    v: [0.16, 0.24, 0.47, 0.18, 0.1],
    claim: "14 of 30 seats taken. Heat, air and light all sit close to where they should be.",
    factors: [["Readers at the tables", 0.46], ["Lighting", 0.3], ["Daylight from the north", 0.24]],
    precedent: "168 m², 30 seats",
  },

  // Deck 1: Tannery, server room
  {
    id: "T108", deck: 1, short: "Server Room", title: "Server Room", kind: "ROOM", place: "Tannery, level 1", tension: false,
    tall: [90, 292], wide: [943, 60],
    v: [0.61, 0.14, 0.04, 0.78, 0.36],
    claim: "Four racks in 40 m². One cooling unit holds it at 23.5 °C, with nothing to take over if it stops.",
    factors: [["Heat from the racks", 0.54], ["Only one cooling unit", 0.3], ["Door left ajar", 0.16]],
    precedent: "40 m², 4 racks",
  },
  {
    id: "R-2", deck: 1, short: "Rack 2", title: "Server Rack 2", kind: "OBJECT", noun: "rack", tension: false,
    tall: [150, 350], wide: [767, 60],
    v: [0.54, 0.08, 0.06, 0.95, 0.28],
    claim: "Draws 7.6 of its 8 kW and runs the control system. All of it ends up as heat in the room.",
    factors: [["Processor load", 0.52], ["Disk shelves", 0.28], ["Power supply losses", 0.2]],
    precedent: "Installed 2021, 42U",
  },
  {
    id: "CU-1", deck: 1, short: "Cooling Unit", title: "Cooling Unit 1", kind: "OBJECT", tension: false,
    tall: [60, 234], wide: [943, 119],
    v: [0.69, 0.2, 0.04, 0.66, 0.44],
    claim: "Moves 31 kW of heat out of the server room day and night. It can manage 45 kW.",
    factors: [["Heat from the racks", 0.6], ["Fan running hours", 0.22], ["Dirty cooling coil", 0.18]],
    precedent: "Installed 2019, serviced in October",
  },
  {
    id: "BMS-1", deck: 1, short: "Controls", title: "Building Control System", kind: "SYSTEM", tension: false,
    tall: [240, 408], wide: [590, 119],
    v: [0.42, 0.48, 0.3, 0.28, 0.14],
    claim: "Reads 612 points every minute and tells the valves, pumps and fans on campus what to do.",
    factors: [["Air valve that does not answer", 0.45], ["Alarm from Heat Pump 2", 0.3], ["Morning schedules", 0.25]],
    precedent: "612 points, 5 years of history",
  },
  {
    id: "UPS-1", deck: 1, short: "Backup", title: "Backup Power", kind: "OBJECT", tension: true,
    tall: [240, 234], wide: [767, 119],
    v: [0.4, 0.04, 0.04, 0.86, 0.98],
    claim: "The battery lasts 6 minutes, down from 15 when new. A clean server shutdown needs 10.",
    factors: [["Battery from 2019", 0.58], ["Load close to its limit", 0.26], ["Warm battery cabinet", 0.16]],
    precedent: "36 kW, battery fitted 2019",
  },

  // Deck 2: Boiler House
  {
    id: "TK-1", deck: 2, short: "Buffer Tank", title: "Buffer Tank", kind: "OBJECT", noun: "tank", tension: false,
    tall: [240, 118], wide: [943, 470],
    v: [0.72, 0.02, 0.1, 0.2, 0.3],
    claim: "3,000 litres of hot water that even out the heat supply. Down from 50 to 46 °C since 07:30.",
    factors: [["Heat Pump 2 is down", 0.52], ["Morning heat demand", 0.34], ["Heat lost through the shell", 0.14]],
    precedent: "Installed 2017, 3,000 litres",
  },
  {
    id: "BLD-B", deck: 2, short: "Boiler House", title: "Boiler House", kind: "BUILDING", tension: false,
    tall: [420, 60], wide: [1120, 353],
    v: [0.71, 0.1, 0.12, 0.63, 0.66],
    claim: "Heat and power for all three buildings start here. One of its two heat pumps is down.",
    factors: [["Heat demand on campus", 0.44], ["One heat pump down", 0.36], ["Power from the grid", 0.2]],
    precedent: "1,440 m², 2 floors",
  },
  {
    id: "HP-2", deck: 2, short: "Pump 2", title: "Heat Pump 2", kind: "OBJECT", noun: "pump", tension: true,
    tall: [420, 118], wide: [943, 411],
    v: [0.12, 0.02, 0.02, 0.04, 0.99],
    claim: "Stopped at 07:30 on high pressure. Until it restarts, Heat Pump 1 has no backup.",
    factors: [["High pressure in the circuit", 0.54], ["Blocked water strainer", 0.3], ["Service overdue", 0.16]],
    precedent: "120 kW, installed 2017",
  },
  {
    id: "MSB-1", deck: 2, short: "Switchboard", title: "Main Switchboard", kind: "OBJECT", noun: "board", tension: false,
    tall: [60, 118], wide: [943, 294],
    v: [0.26, 0.02, 0.08, 0.63, 0.18],
    claim: "Every circuit on campus starts here. It carries 302 kW now and can take 480.",
    factors: [["Heat pump and cooling", 0.42], ["Lighting and sockets", 0.34], ["Labs and kitchen", 0.24]],
    precedent: "480 kW, inspected in May",
  },
  {
    id: "PV-1", deck: 2, short: "Solar Array", title: "Solar Array", kind: "OBJECT", noun: "array", tension: false,
    tall: [60, 60], wide: [1120, 294],
    v: [0.22, 0.02, 0.04, 0.68, 0.1],
    claim: "80 panels give 23 of their 34 kW. That covers 8% of what the campus uses right now.",
    factors: [["Sunlight", 0.62], ["Passing clouds", 0.24], ["Dust on the panels", 0.14]],
    precedent: "80 panels, installed 2022",
  },
  {
    id: "HP-1", deck: 2, short: "Pump 1", title: "Heat Pump 1", kind: "OBJECT", noun: "pump", tension: false,
    tall: [240, 60], wide: [1120, 470],
    v: [0.95, 0.04, 0.06, 0.88, 0.42],
    claim: "Has carried the whole campus alone since 07:30: 114 of its 120 kW, with little left to give.",
    factors: [["Heat Pump 2 is down", 0.5], ["Cold morning", 0.32], ["Hot water for the kitchen", 0.18]],
    precedent: "120 kW, installed 2017",
  },

  // Deck 3: Annex, teaching
  {
    id: "VAV-102", deck: 3, short: "Air Valve", title: "Air Valve, Seminar 2", kind: "OBJECT", noun: "valve", tension: true,
    tall: [60, 626], wide: [237, 236],
    v: [0.1, 0.9, 0.3, 0.06, 0.96],
    claim: "Stuck at 12% open since 08:15. It lets through 104 of the 320 m³/h that Seminar 2 asks for.",
    factors: [["Jammed damper motor", 0.6], ["No answer to commands", 0.26], ["Dust in the duct", 0.14]],
    precedent: "Installed 2021, 80 to 720 m³/h",
  },
  {
    id: "RS-102", deck: 3, short: "Sensor", title: "Room Sensor, Seminar 2", kind: "SENSOR", tension: false,
    tall: [60, 466], wide: [237, 119],
    v: [0.3, 0.99, 0.64, 0.02, 0.19],
    claim: "Measures temperature, CO₂ and motion every minute. It raised the CO₂ alarm at 10:31.",
    factors: [["CO₂ at 1,290 ppm", 0.5], ["26 people in the room", 0.28], ["Air valve stuck at 12%", 0.22]],
    precedent: "Installed 2021, battery 81%",
  },
  {
    id: "BLD-A", deck: 3, short: "Annex", title: "Annex", kind: "BUILDING", tension: false,
    tall: [60, 756], wide: [60, 236],
    v: [0.42, 0.68, 0.73, 0.47, 0.52],
    claim: "Labs on the ground floor, teaching above. 225 people are in, and two rooms need attention.",
    factors: [["People in the building", 0.46], ["Air for the fume hoods", 0.32], ["Two rooms with faults", 0.22]],
    precedent: "2,160 m², 3 floors",
  },
  {
    id: "A102", deck: 3, short: "Seminar 2", title: "Seminar 2", kind: "ROOM", tension: true,
    tall: [60, 524], wide: [237, 177],
    v: [0.44, 0.99, 0.93, 0.24, 0.3],
    claim: "CO₂ is at 1,290 ppm, and the limit is 1,000. The 26 people in here get a third of the air they need.",
    factors: [["Air valve stuck at 12%", 0.58], ["26 of 28 seats taken", 0.3], ["Windows kept shut", 0.12]],
    precedent: "80 m², 28 seats",
  },
  {
    id: "A201", deck: 3, short: "Lecture Hall", title: "Lecture Hall", kind: "ROOM", tension: false,
    tall: [60, 698], wide: [325, 294],
    v: [0.46, 0.76, 0.89, 0.4, 0.16],
    claim: "118 of 132 seats taken until 11:45. The air keeps up at 860 ppm, but only just.",
    factors: [["People in the seats", 0.56], ["Supply air from unit A1", 0.28], ["Projector and lights", 0.16]],
    precedent: "136 m², 132 seats",
  },

  // Deck 4: Annex, labs
  {
    id: "A001", deck: 4, short: "Wet Lab", title: "Wet Lab", kind: "ROOM", tension: false,
    tall: [240, 742], wide: [60, 499],
    v: [0.3, 0.52, 0.79, 0.58, 0.24],
    claim: "11 of 14 places taken. The fume hoods pull out most of the air that unit A1 brings in.",
    factors: [["Open fume hoods", 0.48], ["People at the benches", 0.32], ["Lab equipment", 0.2]],
    precedent: "96 m², 14 places",
  },
  {
    id: "AHU-A1", deck: 4, short: "Air Unit A1", title: "Air Handling Unit A1", kind: "OBJECT", tension: false,
    tall: [240, 684], wide: [237, 499],
    v: [0.36, 0.89, 0.4, 0.74, 0.3],
    claim: "Moves 8,000 of its 9,000 m³/h. The labs come first, and the teaching rooms share the rest.",
    factors: [["Fume hoods in the labs", 0.46], ["Full lecture hall", 0.36], ["Heating the supply air", 0.18]],
    precedent: "Installed 2021, new filter in May",
  },
  {
    id: "A004", deck: 4, short: "Cold Room", title: "Cold Room", kind: "ROOM", tension: true,
    tall: [420, 684], wide: [60, 557],
    v: [0.88, 0.04, 0.34, 0.6, 0.5],
    claim: "−13 °C and rising, against a set point of −20 °C. The samples have to move at −12 °C.",
    factors: [["Cooler losing ground", 0.6], ["Door opened often", 0.26], ["Worn door seal", 0.14]],
    precedent: "30 m², set point −20 °C",
  },
  {
    id: "CR-1", deck: 4, short: "Cooler", title: "Cold Room Cooler", kind: "OBJECT", tension: true,
    tall: [420, 626], wide: [237, 616],
    v: [0.82, 0.06, 0.02, 0.99, 0.8],
    claim: "Has run flat out since 09:50 and still loses ground. The coil is probably iced over.",
    factors: [["Ice on the coil", 0.56], ["Missed defrost cycle", 0.28], ["Low on refrigerant", 0.16]],
    precedent: "Installed 2016, defrosts every 8 h",
  },
  {
    id: "FZ-1", deck: 4, short: "Freezer", title: "−80 °C Freezer", kind: "OBJECT", noun: "freezer", tension: false,
    tall: [420, 742], wide: [237, 557],
    v: [0.12, 0.02, 0.74, 0.42, 0.2],
    claim: "Holds −80 °C and is 74% full. It has room for the most sensitive samples from the cold room.",
    factors: [["Samples on the shelves", 0.5], ["Door openings", 0.28], ["Compressor hours", 0.22]],
    precedent: "720 litres, alarm above −70 °C",
  },
];

// [from, to, verb, weight, note]. The weight says how strong the link is, and below zero it is a problem.
// A verb has to read well both ways: "Air Valve, Seminar 2 chokes this room" and "Chokes Seminar 2".
const EDGES = [
  ["BLD-T", "T001", "contains", +0.42, "ground floor, by the main door"],
  ["BLD-T", "T201", "contains", +0.46, "level 2, facing north"],
  ["BLD-T", "T212", "contains", +0.44, "level 2, facing south"],
  ["BLD-T", "T108", "contains", +0.48, "level 1, beside the riser"],
  ["AHU-T2", "T212", "barely reaches", -0.84, "30% less air than it asks for"],
  ["AHU-T2", "T201", "supplies", +0.62, "enough air for a quiet morning"],
  ["TK-1", "AHU-T2", "heats", +0.58, "hot water for the heating coil"],
  ["A201", "T001", "fills", +0.66, "118 people break for lunch at 11:45"],

  ["R-2", "T108", "heats", +0.78, "7.6 kW into the room, all day"],
  ["CU-1", "T108", "cools", +0.82, "31 kW out, no second unit"],
  ["UPS-1", "R-2", "barely covers", -0.8, "6 minutes, where 10 are needed"],
  ["MSB-1", "UPS-1", "powers", +0.72, "feeds the server circuit"],
  ["MSB-1", "CU-1", "powers", +0.56, "stops if the grid power fails"],
  ["R-2", "BMS-1", "runs", +0.74, "the control server sits in this rack"],

  ["RS-102", "BMS-1", "reports to", +0.7, "temperature, CO₂ and motion"],
  ["BMS-1", "VAV-102", "cannot move", -0.86, "asks for 100%, valve stays at 12%"],
  ["BMS-1", "AHU-T2", "controls", +0.6, "fan speed and temperature"],
  ["HP-2", "BMS-1", "alerts", -0.76, "high-pressure fault at 07:30"],

  ["BLD-B", "MSB-1", "contains", +0.5, "switch room, ground floor"],
  ["BLD-B", "HP-1", "contains", +0.46, "energy centre, ground floor"],
  ["BLD-B", "HP-2", "contains", +0.46, "energy centre, ground floor"],
  ["BLD-B", "TK-1", "contains", +0.44, "energy centre, ground floor"],
  ["BLD-B", "PV-1", "carries", +0.4, "on the roof"],
  ["PV-1", "MSB-1", "feeds", +0.52, "23 kW of solar power right now"],
  ["MSB-1", "HP-1", "powers", +0.76, "29 kW in, 114 kW of heat out"],
  ["HP-1", "TK-1", "heats", +0.88, "114 kW, all the heat there is"],
  ["HP-2", "TK-1", "no longer heats", -0.9, "stopped at 07:30"],
  ["TK-1", "AHU-A1", "heats", +0.66, "hot water for the heating coil"],

  ["BLD-A", "A102", "contains", +0.44, "level 1, facing north"],
  ["BLD-A", "A201", "contains", +0.46, "level 2, top floor"],
  ["BLD-A", "A001", "contains", +0.44, "ground floor, north side"],
  ["BLD-A", "A004", "contains", +0.42, "ground floor, beside the labs"],
  ["AHU-A1", "A001", "supplies", +0.72, "first in line for fresh air"],
  ["AHU-A1", "A201", "supplies", +0.7, "3,300 m³/h for 118 people"],
  ["AHU-A1", "VAV-102", "supplies", +0.56, "plenty of air up to the valve"],
  ["VAV-102", "A102", "chokes", -0.92, "104 of 320 m³/h gets through"],
  ["RS-102", "A102", "watches", +0.68, "on the wall by the door"],

  ["CR-1", "A004", "fails to cool", -0.82, "flat out, and 7 °C short"],
  ["A001", "A004", "stores samples in", +0.6, "from six benches"],
  ["FZ-1", "A004", "can help", +0.54, "space for the most sensitive samples"],
  ["A001", "FZ-1", "stores samples in", +0.48, "the ones kept for years"],
];

export function createGraphData() {
  const domains = DOMAINS.map((d) => ({ ...d, x: d.tall[0], y: d.tall[1] }));
  const nodes = RAW_NODES.map((raw) => ({
    ...raw,
    kindName: raw.kind[0] + raw.kind.slice(1).toLowerCase(),
    noun: raw.noun ?? (raw.kind === "OBJECT" ? "unit" : raw.kind.toLowerCase()),
    place: raw.place ?? (raw.kind === "BUILDING" ? "" : DOMAINS[raw.deck].label),
    homeX: raw.tall[0],
    homeY: raw.tall[1],
    customX: raw.tall[0],
    customY: raw.tall[1],
    att: 0,
    detail: 0,
    surge: 0,
    sx: 0,
    sy: 0,
    curW: 104,
    curH: 26,
    inited: false,
  }));

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const inDeg = new Map(nodes.map((n) => [n.id, 0]));
  const outDeg = new Map(nodes.map((n) => [n.id, 0]));
  const neighbors = new Map(nodes.map((n) => [n.id, new Set()]));
  const adjList = new Map(nodes.map((n) => [n.id, []]));

  for (const [a, b] of EDGES) {
    outDeg.set(a, outDeg.get(a) + 1);
    inDeg.set(b, inDeg.get(b) + 1);
    neighbors.get(a).add(b);
    neighbors.get(b).add(a);
    adjList.get(a).push(b);
    adjList.get(b).push(a);
  }

  let maxDeg = 1;
  for (const n of nodes) maxDeg = Math.max(maxDeg, inDeg.get(n.id) + outDeg.get(n.id));

  for (const n of nodes) {
    const deg = inDeg.get(n.id) + outDeg.get(n.id);
    n.sigma = Math.min(0.99, 0.36 + 0.56 * (deg / maxDeg) + (n.kind === "BUILDING" ? 0.06 : 0));
  }

  return { nodes, edges: EDGES, domains, nodeMap, inDeg, outDeg, neighbors, adjList };
}
