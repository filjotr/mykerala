/**
 * Full Kerala Geography & 14 Districts Data
 * Shared by the 3D open world (world.js) and the interactive Kerala Map / Minimap.
 * World coordinates: X in [-160, 160] (West Arabian Sea -> East Western Ghats),
 *                    Z in [-250, 250] (North Kasaragod -> South Thiruvananthapuram).
 */

export const KERALA_DISTRICTS = [
  {
    id: 'kasaragod',
    name: 'Kasaragod',
    landmark: 'Bekal Fort & Sea Wall',
    icon: '🏰',
    x: -56,
    z: -212,
    spawnX: -48,
    spawnZ: -202,
    color: '#ef4444'
  },
  {
    id: 'kannur',
    name: 'Kannur',
    landmark: 'Theyyam Sacred Kavu',
    icon: '👺',
    x: -44,
    z: -172,
    spawnX: -36,
    spawnZ: -165,
    color: '#f97316'
  },
  {
    id: 'wayanad',
    name: 'Wayanad',
    landmark: 'Chembra Misty Peaks',
    icon: '⛰️',
    x: 24,
    z: -154,
    spawnX: 16,
    spawnZ: -148,
    color: '#22c55e'
  },
  {
    id: 'kozhikode',
    name: 'Kozhikode',
    landmark: 'Kozhikode Beach & Halwa Street',
    icon: '🏖️',
    x: -38,
    z: -126,
    spawnX: -30,
    spawnZ: -120,
    color: '#eab308'
  },
  {
    id: 'malappuram',
    name: 'Malappuram',
    landmark: 'Nilambur Teak & Riverbank',
    icon: '🌴',
    x: -14,
    z: -90,
    spawnX: -12,
    spawnZ: -86,
    color: '#84cc16'
  },
  {
    id: 'palakkad',
    name: 'Palakkad',
    landmark: 'Palakkad Fort & Paddy Plains',
    icon: '🌾',
    x: 38,
    z: -62,
    spawnX: 28,
    spawnZ: -60,
    color: '#10b981'
  },
  {
    id: 'thrissur',
    name: 'Thrissur',
    landmark: 'Ulsavam Pooram Ground (Center)',
    icon: '🐘',
    x: 0,
    z: -8,
    spawnX: 0,
    spawnZ: 24,
    color: '#fbbf24'
  },
  {
    id: 'ernakulam',
    name: 'Ernakulam (Kochi)',
    landmark: 'Fort Kochi Chinese Fishing Nets',
    icon: '⚓',
    x: -46,
    z: 36,
    spawnX: -34,
    spawnZ: 36,
    color: '#38bdf8'
  },
  {
    id: 'idukki',
    name: 'Idukki (Munnar)',
    landmark: 'Munnar Tea Hills & Waterfall',
    icon: '🍃',
    x: 56,
    z: 48,
    spawnX: 44,
    spawnZ: 48,
    color: '#14b8a6'
  },
  {
    id: 'kottayam',
    name: 'Kottayam',
    landmark: 'Vembanad Lakefront',
    icon: '🚤',
    x: -6,
    z: 84,
    spawnX: -6,
    spawnZ: 80,
    color: '#06b6d4'
  },
  {
    id: 'alappuzha',
    name: 'Alappuzha',
    landmark: 'Backwaters & Houseboats',
    icon: '🛶',
    x: -44,
    z: 108,
    spawnX: -32,
    spawnZ: 108,
    color: '#0ea5e9'
  },
  {
    id: 'pathanamthitta',
    name: 'Pathanamthitta',
    landmark: 'Sabarimala Forest Hills',
    icon: '🌲',
    x: 34,
    z: 132,
    spawnX: 24,
    spawnZ: 130,
    color: '#16a34a'
  },
  {
    id: 'kollam',
    name: 'Kollam',
    landmark: 'Ashtamudi Kayal & Port',
    icon: '⛵',
    x: -20,
    z: 168,
    spawnX: -14,
    spawnZ: 164,
    color: '#6366f1'
  },
  {
    id: 'thiruvananthapuram',
    name: 'Thiruvananthapuram',
    landmark: 'Padmanabha Gopuram & Kovalam Lighthouse',
    icon: '🛕',
    x: 6,
    z: 212,
    spawnX: 6,
    spawnZ: 196,
    color: '#f43f5e'
  }
];

// NH-66 / MC Road Highway waypoints (North -> South, obstruction-free 2-lane corridor)
export const HIGHWAY_WAYPOINTS = [
  [-40, -214], // Kasaragod (east of Bekal Fort)
  [-32, -172], // Kannur (east of Theyyam Kavu)
  [-28, -126], // Kozhikode (east of Beach Pier)
  [-32, -84],  // Malappuram
  [-36, -42],  // Thrissur North Bypass
  [-36, 0],    // Thrissur Ulsavam West Gate
  [-36, 40],   // Thrissur South / Kochi North
  [-34, 68],   // Ernakulam / Kochi (between Chinese Nets & Metro)
  [-20, 108],  // Alappuzha East Bank
  [-10, 166],  // Kollam
  [0, 198]     // Thiruvananthapuram Junction
];

// Kerala Railway Line waypoints running parallel to the Highway (East of Thrissur Plaza -> Ernakulam -> Trivandrum)
export const RAILWAY_WAYPOINTS = [
  [-40, -210],
  [-28, -166],
  [-21, -120],
  [-4, -82],
  [38, -20],   // Thrissur Railway Station (just east of Thrissur Ulsavam courtyard!)
  [38, 18],
  [-16, 48],   // Ernakulam Junction
  [-15, 108],  // Alappuzha / Kottayam rail corridor
  [-3, 166],   // Kollam Junction
  [18, 204]    // Thiruvananthapuram Central
];

// Full Kochi Metro Elevated Corridor (Aluva -> Edappally -> MG Road -> Vyttila -> Tripunithura)
export const METRO_WAYPOINTS = [
  [-45, -18], // Aluva Metro Terminus
  [-44, 0],   // Approaches NH-66 Flyover
  [-25, 22],  // Edappally Metro Station
  [-24, 46],  // MG Road Kochi Metro Hub
  [-14, 72],  // Vyttila Mobility Hub
  [-2, 92]    // Tripunithura Metro Terminus
];

export const TRANSIT_STATIONS = [
  {
    id: 'thrissur-rail',
    name: 'Thrissur Railway Station',
    landmark: 'Kerala Express & Vande Bharat Stop',
    icon: '🚆',
    x: 38,
    z: 0,
    spawnX: 31,
    spawnZ: 0,
    color: '#38bdf8'
  },
  {
    id: 'metro-aluva',
    name: 'Aluva Metro Station',
    landmark: 'Kochi Metro Northern Terminus',
    icon: '🚇',
    x: -45,
    z: -18,
    spawnX: -41,
    spawnZ: -18,
    color: '#2dd4bf'
  },
  {
    id: 'metro-edappally',
    name: 'Edappally Metro Station',
    landmark: 'Elevated Kochi Metro Junction',
    icon: '🚇',
    x: -25,
    z: 22,
    spawnX: -20,
    spawnZ: 22,
    color: '#2dd4bf'
  },
  {
    id: 'kochi-metro',
    name: 'MG Road Kochi Metro',
    landmark: 'Elevated MG Road Metro Hub',
    icon: '🚇',
    x: -24,
    z: 46,
    spawnX: -19,
    spawnZ: 46,
    color: '#2dd4bf'
  },
  {
    id: 'metro-tripunithura',
    name: 'Tripunithura Metro Station',
    landmark: 'Kochi Metro Southern Terminus',
    icon: '🚇',
    x: -2,
    z: 92,
    spawnX: -2,
    spawnZ: 85,
    color: '#2dd4bf'
  },
  {
    id: 'tvm-rail',
    name: 'Trivandrum Central Station',
    landmark: 'Southern Railway Terminus',
    icon: '🚆',
    x: 18,
    z: 196,
    spawnX: 12,
    spawnZ: 196,
    color: '#60a5fa'
  }
];

// Polygon outline of Kerala landmass in world (X, Z) coordinates
export const KERALA_LAND_POLYGON = [
  [-74, -238], // Kasaragod North tip
  [-45, -242],
  [-12, -210],
  [25, -182],
  [54, -158],  // Wayanad east bulge
  [48, -118],
  [68, -74],   // Palakkad gap / east border
  [62, -28],
  [88, 28],    // Idukki / Munnar east bulge
  [84, 86],
  [64, 140],
  [44, 195],
  [28, 238],   // Southern tip near Poovar/Parassala
  [-2, 236],   // Kovalam / Trivandrum coast
  [-26, 194],  // Kollam coast
  [-54, 134],  // Alappuzha coast
  [-58, 70],   // Kochi coast
  [-38, 12],   // Thrissur/Kodungallur coast
  [-46, -54],  // Ponnani coast
  [-54, -118], // Kozhikode coast
  [-64, -178], // Kannur coast
  [-74, -238]
];

export function getDistrictForPos(x, z) {
  let nearest = KERALA_DISTRICTS[6]; // Thrissur default
  let bestDist = Infinity;
  for (let i = 0; i < KERALA_DISTRICTS.length; i++) {
    const d = KERALA_DISTRICTS[i];
    const dist = (d.x - x) * (d.x - x) + (d.z - z) * (d.z - z);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = d;
    }
  }
  return nearest;
}
