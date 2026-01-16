export const Bus = new EventTarget();
export const emit = (type, detail) =>
  Bus.dispatchEvent(new CustomEvent(type, { detail }));

export const Store = {
  data: null,
  hierarchy: null,
  hierarchyData: null,
  regionMap: null,
  divisionMap: null,
  statesTopo: null,
    colorBlindMode: false,
  // Metro coordinates
  metroCoords: {
    "Chicago-Naperville-Elgin, IL-IN-WI": {
      cities: ["Chicago", "Naperville", "Elgin"],
      lat: 41.900,
      lon: -87.650
    },
    "Los Angeles-Long Beach-Anaheim, CA": {
      cities: ["Los Angeles", "Long Beach", "Anaheim"],
      lat: 33.850,
      lon: -118.135
    },
    "New York-Newark-Jersey City, NY-NJ-PA": {
      cities: ["New York", "Newark", "Jersey City"],
      lat: 40.712,
      lon: -74.006
    },
    "Dallas-Fort Worth-Arlington, TX": {
      cities: ["Dallas", "Fort Worth", "Arlington"],
      lat: 32.776,
      lon: -96.796
    },
    "Houston-The Woodlands-Sugar Land, TX": {
      cities: ["Houston", "The Woodlands", "Sugar Land"],
      lat: 29.760,
      lon: -95.369
    },
    "Philadelphia-Camden-Wilmington, PA-NJ-DE-MD": {
      cities: ["Philadelphia", "Camden", "Wilmington"],
      lat: 39.952,
      lon: -75.165
    },
    "Washington-Arlington-Alexandria, DC-VA-MD-WV": {
      cities: ["Washington", "Arlington", "Alexandria"],
      lat: 38.907,
      lon: -77.036
    },
    "Miami-Fort Lauderdale-West Palm Beach, FL": {
      cities: ["Miami", "Fort Lauderdale", "West Palm Beach"],
      lat: 25.761,
      lon: -80.191
    },
    "Atlanta-Sandy Springs-Roswell, GA": {
      cities: ["Atlanta", "Sandy Springs", "Roswell"],
      lat: 33.748,
      lon: -84.387
    },
    "Boston-Cambridge-Newton, MA-NH": {
      cities: ["Boston", "Cambridge", "Newton"],
      lat: 42.360,
      lon: -71.058
    },
    "San Francisco-Oakland-Hayward, CA": {
      cities: ["San Francisco", "Oakland", "Hayward"],
      lat: 37.774,
      lon: -122.419
    },
    "Phoenix-Mesa-Scottsdale, AZ": {
      cities: ["Phoenix", "Mesa", "Scottsdale"],
      lat: 33.448,
      lon: -112.074
    },
    "Seattle-Tacoma-Bellevue, WA": {
      cities: ["Seattle", "Tacoma", "Bellevue"],
      lat: 47.606,
      lon: -122.332
    },
    "Minneapolis-St. Paul-Bloomington, MN-WI": {
      cities: ["Minneapolis", "St. Paul", "Bloomington"],
      lat: 44.977,
      lon: -93.265
    },
    "San Diego-Carlsbad, CA": {
      cities: ["San Diego", "Carlsbad"],
      lat: 32.715,
      lon: -117.161
    },
    "Denver-Aurora-Lakewood, CO": {
      cities: ["Denver", "Aurora", "Lakewood"],
      lat: 39.739,
      lon: -104.990
    },
    "Riverside-San Bernardino-Ontario, CA": {
      cities: ["Riverside", "San Bernardino", "Ontario"],
      lat: 34.100,
      lon: -117.300
    },
    "Detroit-Warren-Dearborn, MI": {
      cities: ["Detroit", "Warren", "Dearborn"],
      lat: 42.330,
      lon: -83.045
    },
    "Tampa-St. Petersburg-Clearwater, FL": {
      cities: ["Tampa", "St. Petersburg", "Clearwater"],
      lat: 27.950,
      lon: -82.457
    },
    "Baltimore-Columbia-Towson, MD": {
      cities: ["Baltimore", "Columbia", "Towson"],
      lat: 39.290,
      lon: -76.612
    },
    "St. Louis, MO-IL": {
      cities: ["St. Louis"],
      lat: 38.627,
      lon: -90.199
    }
  },


  // pre index
  index: new Map(),
  times: [], 
  categories: [],  
  code2name: new Map(),
  name2code: new Map(),

  // National data cache for comparison
  nationalCache: new Map(),

  // Division-specific cache for division mean calculations
  divisionCache: new Map(),


  // status
  level: 'Division',
  focusCode: null,
  selectedCategory: 'All Items',
  selectedCategories: ['All Items'],
  selectedQuarter: null,
  selectedRange: null,

  showNationalComparison: true,
  useDivisionMean: true, // Use division mean for division level instead of national
};
