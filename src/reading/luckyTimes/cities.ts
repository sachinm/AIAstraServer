/**
 * Cities a person can choose for Happy Hours (docs/happy-hours/02 §3), beside the pre-pulled reference places. Each has
 * its own day table, pulled when someone there first opens a day. Coordinates are city centres; no geocoder is called.
 */
type CityRow = readonly [key: string, name: string, lat: number, lon: number, tz: string];

const IST = 'Asia/Kolkata';
const ET = 'America/New_York';
const CT = 'America/Chicago';
const PT = 'America/Los_Angeles';

export const CITIES: readonly CityRow[] = [
  ['mumbai', 'Mumbai, IN', 19.076, 72.8777, IST], ['delhi', 'Delhi, IN', 28.6139, 77.209, IST],
  ['bengaluru', 'Bengaluru, IN', 12.9716, 77.5946, IST], ['hyderabad', 'Hyderabad, IN', 17.385, 78.4867, IST],
  ['chennai', 'Chennai, IN', 13.0827, 80.2707, IST], ['kolkata', 'Kolkata, IN', 22.5726, 88.3639, IST],
  ['ahmedabad', 'Ahmedabad, IN', 23.0225, 72.5714, IST], ['surat', 'Surat, IN', 21.1702, 72.8311, IST],
  ['jaipur', 'Jaipur, IN', 26.9124, 75.7873, IST], ['lucknow', 'Lucknow, IN', 26.8467, 80.9462, IST],
  ['kanpur', 'Kanpur, IN', 26.4499, 80.3319, IST], ['nagpur', 'Nagpur, IN', 21.1458, 79.0882, IST],
  ['indore', 'Indore, IN', 22.7196, 75.8577, IST], ['bhopal', 'Bhopal, IN', 23.2599, 77.4126, IST],
  ['patna', 'Patna, IN', 25.5941, 85.1376, IST], ['vadodara', 'Vadodara, IN', 22.3072, 73.1812, IST],
  ['varanasi', 'Varanasi, IN', 25.3176, 82.9739, IST], ['ujjain', 'Ujjain, IN', 23.1765, 75.7885, IST],
  ['chandigarh', 'Chandigarh, IN', 30.7333, 76.7794, IST], ['amritsar', 'Amritsar, IN', 31.634, 74.8723, IST],
  ['nashik', 'Nashik, IN', 19.9975, 73.7898, IST], ['rajkot', 'Rajkot, IN', 22.3039, 70.8022, IST],
  ['coimbatore', 'Coimbatore, IN', 11.0168, 76.9558, IST], ['madurai', 'Madurai, IN', 9.9252, 78.1198, IST],
  ['kochi', 'Kochi, IN', 9.9312, 76.2673, IST], ['thiruvananthapuram', 'Thiruvananthapuram, IN', 8.5241, 76.9366, IST],
  ['visakhapatnam', 'Visakhapatnam, IN', 17.6868, 83.2185, IST], ['bhubaneswar', 'Bhubaneswar, IN', 20.2961, 85.8245, IST],
  ['guwahati', 'Guwahati, IN', 26.1445, 91.7362, IST], ['ranchi', 'Ranchi, IN', 23.3441, 85.3096, IST],
  ['dehradun', 'Dehradun, IN', 30.3165, 78.0322, IST], ['mysuru', 'Mysuru, IN', 12.2958, 76.6394, IST],
  ['boston', 'Boston, US', 42.3601, -71.0589, ET], ['edison', 'Edison, US', 40.5187, -74.4121, ET],
  ['philadelphia', 'Philadelphia, US', 39.9526, -75.1652, ET], ['washington', 'Washington DC, US', 38.9072, -77.0369, ET],
  ['atlanta', 'Atlanta, US', 33.749, -84.388, ET], ['charlotte', 'Charlotte, US', 35.2271, -80.8431, ET],
  ['raleigh', 'Raleigh, US', 35.7796, -78.6382, ET], ['miami', 'Miami, US', 25.7617, -80.1918, ET],
  ['orlando', 'Orlando, US', 28.5383, -81.3792, ET], ['tampa', 'Tampa, US', 27.9506, -82.4572, ET],
  ['detroit', 'Detroit, US', 42.3314, -83.0458, 'America/Detroit'], ['columbus', 'Columbus, US', 39.9612, -82.9988, ET],
  ['pittsburgh', 'Pittsburgh, US', 40.4406, -79.9959, ET], ['houston', 'Houston, US', 29.7604, -95.3698, CT],
  ['dallas', 'Dallas, US', 32.7767, -96.797, CT], ['austin', 'Austin, US', 30.2672, -97.7431, CT],
  ['minneapolis', 'Minneapolis, US', 44.9778, -93.265, CT], ['stlouis', 'St. Louis, US', 38.627, -90.1994, CT],
  ['nashville', 'Nashville, US', 36.1627, -86.7816, CT], ['phoenix', 'Phoenix, US', 33.4484, -112.074, 'America/Phoenix'],
  ['saltlake', 'Salt Lake City, US', 40.7608, -111.891, 'America/Denver'], ['seattle', 'Seattle, US', 47.6062, -122.3321, PT],
  ['portland', 'Portland, US', 45.5152, -122.6784, PT], ['sanfrancisco', 'San Francisco, US', 37.7749, -122.4194, PT],
  ['fremont', 'Fremont, US', 37.5485, -121.9886, PT], ['sacramento', 'Sacramento, US', 38.5816, -121.4944, PT],
  ['losangeles', 'Los Angeles, US', 34.0522, -118.2437, PT], ['sandiego', 'San Diego, US', 32.7157, -117.1611, PT],
  ['lasvegas', 'Las Vegas, US', 36.1699, -115.1398, PT], ['honolulu', 'Honolulu, US', 21.3069, -157.8583, 'Pacific/Honolulu'],
  ['toronto', 'Toronto, CA', 43.6532, -79.3832, 'America/Toronto'], ['montreal', 'Montreal, CA', 45.5017, -73.5673, 'America/Toronto'],
  ['calgary', 'Calgary, CA', 51.0447, -114.0719, 'America/Edmonton'], ['vancouver', 'Vancouver, CA', 49.2827, -123.1207, 'America/Vancouver'],
  ['london', 'London, UK', 51.5074, -0.1278, 'Europe/London'], ['birmingham', 'Birmingham, UK', 52.4862, -1.8904, 'Europe/London'],
  ['leicester', 'Leicester, UK', 52.6369, -1.1398, 'Europe/London'], ['manchester', 'Manchester, UK', 53.4808, -2.2426, 'Europe/London'],
  ['dublin', 'Dublin, IE', 53.3498, -6.2603, 'Europe/Dublin'], ['dubai', 'Dubai, AE', 25.2048, 55.2708, 'Asia/Dubai'],
  ['abudhabi', 'Abu Dhabi, AE', 24.4539, 54.3773, 'Asia/Dubai'], ['doha', 'Doha, QA', 25.2854, 51.531, 'Asia/Qatar'],
  ['singapore', 'Singapore, SG', 1.3521, 103.8198, 'Asia/Singapore'], ['kualalumpur', 'Kuala Lumpur, MY', 3.139, 101.6869, 'Asia/Kuala_Lumpur'],
  ['kathmandu', 'Kathmandu, NP', 27.7172, 85.324, 'Asia/Kathmandu'], ['sydney', 'Sydney, AU', -33.8688, 151.2093, 'Australia/Sydney'],
  ['melbourne', 'Melbourne, AU', -37.8136, 144.9631, 'Australia/Melbourne'], ['auckland', 'Auckland, NZ', -36.8509, 174.7645, 'Pacific/Auckland'],
];
