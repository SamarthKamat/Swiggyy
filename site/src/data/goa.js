// Fictional demo data for the CampusRun prototype. Every restaurant, product, venue, event and person is invented.
// Geography is approximate North Goa: Run Hub in Mapusa, campus at Poriem/Sanquelim (GIM).

export const PLACES = {
  gim: { name: 'Goa Institute of Management', short: 'GIM', area: 'Poriem, Sattari · Sanquelim', lat: 15.5698, lng: 74.0271 },
  hub: { name: 'CampusRun Hub · Mapusa', short: 'Mapusa Run Hub', lat: 15.592, lng: 73.8105 },
  panaji: { name: 'Panaji', lat: 15.4909, lng: 73.8278 },
};

export const ADDRESSES = [
  {
    id: 'addr_gim_shelf', tag: 'CAMPUS', label: 'GIM Gate Shelf', addressLine: 'OTP Drop Shelf, Main Gate, Goa Institute of Management',
    addressLine2: 'Poriem, Sattari', city: 'Sanquelim', postalCode: '403505', lat: 15.5698, lng: 74.0271,
    serviceability: { onDemand: 'UNSERVICEABLE', reason: 'Outside delivery radius (≈30 km from the nearest restaurant hub)', campusRun: 'IN_RANGE' },
  },
  {
    id: 'addr_hub_mapusa', tag: 'RUN_HUB', label: 'CampusRun Hub · Mapusa (for GIM)', addressLine: 'Run Hub Bay 2, Feira Alta',
    addressLine2: 'Mapusa', city: 'Mapusa', postalCode: '403507', lat: 15.592, lng: 73.8105,
    serviceability: { onDemand: 'SERVICEABLE', reason: 'Inside Mapusa delivery zone', campusRun: 'HUB' },
  },
];

export const STUDENT = { name: 'Ananya', fullName: 'Ananya K.', programme: 'PGDM · 2026–28', hostel: 'Block C · Wing 2', room: 'C-214', initials: 'AK' };
export const POD_MEMBERS = [
  { id: 'm_ananya', name: 'Ananya', initials: 'AK', color: '#FF5200', you: true, diet: 'veg' },
  { id: 'm_rohan', name: 'Rohan', initials: 'RS', color: '#5B4BF5', diet: 'nonveg' },
  { id: 'm_kabir', name: 'Kabir', initials: 'KM', color: '#1BA672', diet: 'veg' },
  { id: 'm_meera', name: 'Meera', initials: 'MD', color: '#B4179A', diet: 'veg' },
];

const R = (id, o) => ({ id, availabilityStatus: 'OPEN', runReady: true, ...o });
const I = (id, name, price, veg, role, extra = {}) => ({ id, name, price, veg, role, ...extra });

export const RESTAURANTS = [
  R('rr_102', {
    name: 'Mapusa Masala House', area: 'Mapusa', cuisines: ['North Indian', 'Thalis'], rating: 4.5, ratings: '2.1k', costForTwo: 450, distanceKm: 29.4, prepMins: 18,
    icon: 'utensils', bg: ['#FF7A2F', '#E23D00'], tagline: 'Thalis that travel well',
    menu: [
      { cat: 'Thalis', items: [
        I('rr_102_1', 'Veg Deluxe Thali', 159, true, 'main', { best: true, desc: 'Dal, two sabzis, jeera rice, 3 rotis, salad' }),
        I('rr_102_2', 'Paneer Thali', 189, true, 'main', { desc: 'Paneer butter masala, dal, rice, rotis' }),
        I('rr_102_3', 'Chicken Thali', 209, false, 'main', { best: true, desc: 'Chicken curry, dal, rice, 3 rotis' }),
        I('rr_102_4', 'Fish Curry Rice', 229, false, 'main', { desc: 'Goan-style kingfish curry with rice' }),
      ] },
      { cat: 'Curries & breads', items: [
        I('rr_102_5', 'Paneer Butter Masala', 229, true, 'curry'), I('rr_102_6', 'Dal Makhani', 179, true, 'curry'),
        I('rr_102_7', 'Butter Chicken', 269, false, 'curry', { best: true }), I('rr_102_8', 'Butter Naan', 45, true, 'bread'),
        I('rr_102_9', 'Jeera Rice', 119, true, 'rice'),
      ] },
      { cat: 'Desserts & drinks', items: [
        I('rr_102_10', 'Gulab Jamun (2 pcs)', 49, true, 'dessert', { best: true }), I('rr_102_11', 'Kesar Phirni', 79, true, 'dessert'),
        I('rr_102_12', 'Masala Chaas', 39, true, 'drink'),
      ] },
    ],
  }),
  R('rr_101', {
    name: 'Xacuti & Co.', area: 'Mapusa', cuisines: ['Goan', 'Seafood'], rating: 4.6, ratings: '3.4k', costForTwo: 600, distanceKm: 29.8, prepMins: 20,
    icon: 'fish', bg: ['#F59E0B', '#C2410C'], tagline: 'Goan classics, sealed hot',
    menu: [
      { cat: 'Goan mains', items: [
        I('rr_101_1', 'Goan Fish Thali', 289, false, 'main', { best: true, desc: 'Fish curry, rava fry, rice, sol kadi' }),
        I('rr_101_2', 'Prawn Curry Rice', 319, false, 'main'), I('rr_101_3', 'Chicken Xacuti', 279, false, 'curry', { best: true }),
        I('rr_101_4', 'Veg Xacuti', 219, true, 'curry'), I('rr_101_5', 'Mushroom Cafreal', 229, true, 'curry'),
      ] },
      { cat: 'On the side', items: [
        I('rr_101_6', 'Goan Poi (2)', 30, true, 'bread'), I('rr_101_7', 'Bebinca', 119, true, 'dessert', { best: true }), I('rr_101_8', 'Kokum Sol Kadi', 49, true, 'drink'),
      ] },
    ],
  }),
  R('rr_103', {
    name: 'Bicholim Biryani Bros', area: 'Bicholim', cuisines: ['Biryani', 'Mughlai'], rating: 4.4, ratings: '1.8k', costForTwo: 500, distanceKm: 14.2, prepMins: 15,
    icon: 'soup', bg: ['#EAB308', '#A16207'], tagline: 'Dum biryani, en route pickup',
    menu: [
      { cat: 'Biryani', items: [
        I('rr_103_1', 'Chicken Dum Biryani', 249, false, 'main', { best: true, protein: 32 }), I('rr_103_2', 'Mutton Biryani', 329, false, 'main'),
        I('rr_103_3', 'Egg Biryani', 199, false, 'main'), I('rr_103_4', 'Veg Dum Biryani', 199, true, 'main'), I('rr_103_5', 'Paneer Tikka Biryani', 229, true, 'main', { best: true }),
      ] },
      { cat: 'Sides & sweet', items: [
        I('rr_103_6', 'Boondi Raita', 39, true, 'side'), I('rr_103_7', 'Mirchi Salan', 49, true, 'side'), I('rr_103_8', 'Double ka Meetha', 89, true, 'dessert'),
      ] },
    ],
  }),
  R('rr_107', {
    name: 'Wok on Wheels', area: 'Mapusa', cuisines: ['Indo-Chinese'], rating: 4.3, ratings: '2.6k', costForTwo: 400, distanceKm: 29.6, prepMins: 14,
    icon: 'flame', bg: ['#EF4444', '#991B1B'], tagline: 'Wok-tossed, steam-vented boxes',
    menu: [
      { cat: 'Noodles & rice', items: [
        I('rr_107_1', 'Chicken Hakka Noodles', 199, false, 'main', { best: true }), I('rr_107_2', 'Veg Hakka Noodles', 169, true, 'main'),
        I('rr_107_3', 'Schezwan Fried Rice', 179, true, 'main'),
      ] },
      { cat: 'Starters', items: [
        I('rr_107_4', 'Chilli Chicken Dry', 229, false, 'side', { best: true }), I('rr_107_5', 'Veg Manchurian Gravy', 189, true, 'curry'),
        I('rr_107_6', 'Chicken Momos (8)', 169, false, 'snack'), I('rr_107_7', 'Veg Momos (8)', 139, true, 'snack'),
      ] },
    ],
  }),
  R('rr_106', {
    name: 'Protein Shack', area: 'Porvorim', cuisines: ['Healthy', 'Bowls'], rating: 4.5, ratings: '980', costForTwo: 550, distanceKm: 33.1, prepMins: 12, protein: true,
    icon: 'dumbbell', bg: ['#22C55E', '#15803D'], tagline: 'EatRight · high-protein bowls',
    menu: [
      { cat: 'Protein bowls', items: [
        I('rr_106_1', 'Grilled Chicken Power Bowl', 299, false, 'main', { best: true, protein: 42 }),
        I('rr_106_2', 'Paneer Tikka Protein Bowl', 269, true, 'main', { protein: 31, best: true }),
        I('rr_106_3', 'Soya Pulao Bowl', 219, true, 'main', { protein: 28 }), I('rr_106_4', 'Egg White Wrap', 199, false, 'main', { protein: 26 }),
      ] },
      { cat: 'Light & sides', items: [
        I('rr_106_5', 'Sprouts Salad', 149, true, 'side', { protein: 14 }), I('rr_106_6', 'PB Banana Smoothie', 159, true, 'drink', { protein: 18 }),
        I('rr_106_7', 'Greek Yogurt Parfait', 139, true, 'dessert', { protein: 12 }),
      ] },
    ],
  }),
  R('rr_105', {
    name: 'Café Fontaine Bakes', area: 'Panaji', cuisines: ['Bakery', 'Cakes'], rating: 4.7, ratings: '4.2k', costForTwo: 500, distanceKm: 38.5, prepMins: 25, celebration: true,
    icon: 'cake', bg: ['#EC4899', '#9D174D'], tagline: 'Midnight cakes, pre-ordered',
    menu: [
      { cat: 'Celebration cakes', items: [
        I('rr_105_1', 'Chocolate Truffle Cake · 500 g', 549, true, 'dessert', { best: true, desc: 'Eggless · message on cake' }),
        I('rr_105_2', 'Red Velvet Cake · 500 g', 599, true, 'dessert'), I('rr_105_3', 'Blueberry Cheesecake Slice', 189, true, 'dessert'),
      ] },
      { cat: 'Bakes & coffee', items: [
        I('rr_105_4', 'Chicken Puff', 49, false, 'snack'), I('rr_105_5', 'Veg Puff', 39, true, 'snack'), I('rr_105_6', 'Fudge Brownie', 99, true, 'dessert', { best: true }),
        I('rr_105_7', 'Cold Coffee', 129, true, 'drink'),
      ] },
    ],
  }),
  R('rr_108', {
    name: 'The Pao Project', area: 'Mapusa', cuisines: ['Goan street food'], rating: 4.4, ratings: '1.5k', costForTwo: 300, distanceKm: 29.2, prepMins: 10,
    icon: 'sandwich', bg: ['#F97316', '#9A3412'], tagline: 'Ros omelette & pao, Mapusa style',
    menu: [
      { cat: 'Pao', items: [
        I('rr_108_1', 'Ros Omelette Pao', 129, false, 'main', { best: true }), I('rr_108_2', 'Chorizo Pao', 149, false, 'main'),
        I('rr_108_3', 'Bhaji Pao', 99, true, 'main'), I('rr_108_4', 'Mirchi Bhaji Pao', 89, true, 'snack'), I('rr_108_5', 'Cafreal Chicken Pao', 159, false, 'main', { best: true }),
      ] },
    ],
  }),
  R('rr_109', {
    name: 'Thali Junction', area: 'Mapusa', cuisines: ['South Indian', 'Pure veg'], rating: 4.2, ratings: '1.1k', costForTwo: 350, distanceKm: 29.5, prepMins: 15, pureVeg: true,
    icon: 'leaf', bg: ['#84CC16', '#3F6212'], tagline: 'Pure-veg meals from ₹99',
    menu: [
      { cat: 'Meals', items: [
        I('rr_109_1', 'South Indian Meals', 159, true, 'main', { best: true }), I('rr_109_2', 'Rajasthani Thali', 189, true, 'main'),
        I('rr_109_3', 'Gujarati Thali', 179, true, 'main'), I('rr_109_4', 'Curd Rice', 99, true, 'main'), I('rr_109_5', 'Payasam', 59, true, 'dessert'),
      ] },
    ],
  }),
  R('rr_110', {
    name: 'Midnight Noodle Bar', area: 'Porvorim', cuisines: ['Late night', 'Asian'], rating: 4.3, ratings: '2.0k', costForTwo: 400, distanceKm: 32.7, prepMins: 12,
    icon: 'moon', bg: ['#6D5DF6', '#3730A3'], tagline: 'Built for the 11:45 PM run',
    menu: [
      { cat: 'Bowls', items: [
        I('rr_110_1', 'Chicken Ramen Bowl', 249, false, 'main', { best: true }), I('rr_110_2', 'Veg Miso Ramen', 219, true, 'main'),
        I('rr_110_3', 'Masala Instant Noodles', 99, true, 'main'), I('rr_110_4', 'Chicken Fried Noodles', 189, false, 'main'),
      ] },
      { cat: 'Sides', items: [ I('rr_110_5', 'Loaded Fries', 149, true, 'snack', { best: true }), I('rr_110_6', 'Hot Chocolate', 119, true, 'drink') ] },
    ],
  }),
  R('rr_111', {
    name: 'Slice of Goa Pizzeria', area: 'Porvorim', cuisines: ['Pizza', 'Italian'], rating: 4.2, ratings: '1.7k', costForTwo: 600, distanceKm: 32.9, prepMins: 16,
    icon: 'pizza', bg: ['#DC2626', '#7F1D1D'], tagline: 'Vented boxes, crisp on arrival',
    menu: [
      { cat: 'Pizzas · 10"', items: [
        I('rr_111_1', 'Margherita', 249, true, 'main'), I('rr_111_2', 'Farmhouse', 299, true, 'main', { best: true }),
        I('rr_111_3', 'Chicken Tikka', 349, false, 'main', { best: true }), I('rr_111_4', 'Goan Chorizo', 379, false, 'main'),
      ] },
      { cat: 'Sides', items: [ I('rr_111_5', 'Garlic Bread', 129, true, 'side'), I('rr_111_6', 'Choco Lava Cake', 99, true, 'dessert') ] },
    ],
  }),
  R('rr_112', {
    name: 'Kebab Katta', area: 'Mapusa', cuisines: ['Kebabs', 'Rolls'], rating: 4.4, ratings: '2.3k', costForTwo: 450, distanceKm: 29.7, prepMins: 14,
    icon: 'beef', bg: ['#B45309', '#78350F'], tagline: 'Charcoal kebabs & rolls',
    menu: [
      { cat: 'Rolls', items: [
        I('rr_112_1', 'Chicken Tikka Roll', 149, false, 'main', { best: true }), I('rr_112_2', 'Paneer Tikka Roll', 129, true, 'main'), I('rr_112_3', 'Mutton Seekh Roll', 179, false, 'main'),
      ] },
      { cat: 'Kebabs', items: [ I('rr_112_4', 'Chicken Tikka (6 pcs)', 249, false, 'side', { protein: 36 }), I('rr_112_5', 'Veg Galouti Kebab', 199, true, 'side'), I('rr_112_6', 'Mint Chaas', 39, true, 'drink') ] },
    ],
  }),
  R('rr_113', {
    name: 'Green Bowl Kitchen', area: 'Panaji', cuisines: ['Salads', 'Healthy'], rating: 4.5, ratings: '760', costForTwo: 550, distanceKm: 38.9, prepMins: 12, protein: true, pureVeg: true,
    icon: 'salad', bg: ['#10B981', '#065F46'], tagline: 'EatRight · pure-veg protein',
    menu: [
      { cat: 'Bowls', items: [
        I('rr_113_1', 'Quinoa Buddha Bowl', 289, true, 'main', { best: true, protein: 18 }), I('rr_113_2', 'Falafel Hummus Bowl', 259, true, 'main', { protein: 16 }),
        I('rr_113_3', 'Paneer Salad', 239, true, 'main', { protein: 24 }), I('rr_113_4', 'Greek Salad', 219, true, 'side'), I('rr_113_5', 'Cold-pressed Juice', 129, true, 'drink'),
      ] },
    ],
  }),
  R('rr_114', {
    name: 'Dosa District', area: 'Mapusa', cuisines: ['South Indian'], rating: 4.3, ratings: '1.4k', costForTwo: 250, distanceKm: 29.3, prepMins: 10,
    icon: 'croissant', bg: ['#FACC15', '#A16207'], tagline: 'Crisp dosas in vented sleeves',
    menu: [
      { cat: 'Dosas', items: [
        I('rr_114_1', 'Masala Dosa', 99, true, 'main', { best: true }), I('rr_114_2', 'Ghee Podi Dosa', 119, true, 'main'), I('rr_114_3', 'Mysore Masala Dosa', 119, true, 'main'),
        I('rr_114_4', 'Chicken Chettinad Dosa', 169, false, 'main'), I('rr_114_5', 'Idli Vada Combo', 89, true, 'snack'), I('rr_114_6', 'Filter Coffee', 49, true, 'drink'),
      ] },
    ],
  }),
  R('rr_115', {
    name: 'Burger Barracks', area: 'Panaji', cuisines: ['Burgers', 'Fast food'], rating: 4.1, ratings: '2.9k', costForTwo: 400, distanceKm: 38.2, prepMins: 11,
    icon: 'ham', bg: ['#F43F5E', '#881337'], tagline: 'Smash burgers, late-night',
    menu: [
      { cat: 'Burgers', items: [
        I('rr_115_1', 'Classic Veg Burger', 149, true, 'main'), I('rr_115_2', 'Crispy Chicken Burger', 189, false, 'main', { best: true }),
        I('rr_115_3', 'Double Patty Chicken', 259, false, 'main'), I('rr_115_4', 'Peri-Peri Fries', 119, true, 'snack'), I('rr_115_5', 'Cookie Shake', 149, true, 'drink'),
      ] },
    ],
  }),
  R('rr_116', {
    name: 'Chai & Cutting Café', area: 'Bicholim', cuisines: ['Snacks', 'Chai'], rating: 4.4, ratings: '890', costForTwo: 150, distanceKm: 14.6, prepMins: 8,
    icon: 'coffee', bg: ['#A16207', '#422006'], tagline: 'The 6 PM Snack Run favourite',
    menu: [
      { cat: 'Snacks', items: [
        I('rr_116_1', 'Cutting Chai', 25, true, 'drink', { best: true }), I('rr_116_2', 'Bun Maska', 49, true, 'snack'), I('rr_116_3', 'Vada Pav', 39, true, 'snack', { best: true }),
        I('rr_116_4', 'Samosa (2)', 39, true, 'snack'), I('rr_116_5', 'Kanda Bhaji', 59, true, 'snack'), I('rr_116_6', 'Cold Coffee', 89, true, 'drink'),
      ] },
    ],
  }),
  R('rr_117', {
    name: 'Sweet Serradura', area: 'Panaji', cuisines: ['Desserts', 'Goan'], rating: 4.6, ratings: '1.2k', costForTwo: 300, distanceKm: 38.7, prepMins: 8,
    icon: 'ice-cream-cone', bg: ['#D946EF', '#701A75'], tagline: 'Serradura, bebinca & more',
    menu: [
      { cat: 'Desserts', items: [
        I('rr_117_1', 'Serradura Cup', 129, true, 'dessert', { best: true }), I('rr_117_2', 'Bebinca Slice', 119, true, 'dessert'), I('rr_117_3', 'Dodol', 99, true, 'dessert'),
        I('rr_117_4', 'Mango Mousse', 139, true, 'dessert'), I('rr_117_5', 'Tiramisu Jar', 179, true, 'dessert'),
      ] },
    ],
  }),
  R('rr_118', {
    name: 'Recheado Grill House', area: 'Mapusa', cuisines: ['Goan', 'Grill'], rating: 4.5, ratings: '1.9k', costForTwo: 700, distanceKm: 29.9, prepMins: 22,
    icon: 'drumstick', bg: ['#E11D48', '#7F1D1D'], tagline: 'Recheado masala, charcoal grilled',
    menu: [
      { cat: 'Grill', items: [
        I('rr_118_1', 'Recheado Chicken (half)', 329, false, 'main', { best: true, protein: 48 }), I('rr_118_2', 'Grilled Fish Recheado', 349, false, 'main'),
        I('rr_118_3', 'Paneer Recheado Tikka', 249, true, 'side'), I('rr_118_4', 'Goan Pulao', 179, true, 'rice'), I('rr_118_5', 'Caramel Custard', 89, true, 'dessert'),
      ] },
    ],
  }),
  R('rr_104', {
    name: 'Panjim Prawn Co.', area: 'Panaji', cuisines: ['Seafood', 'Goan'], rating: 4.5, ratings: '2.4k', costForTwo: 700, distanceKm: 38.4, prepMins: 20,
    icon: 'waves', bg: ['#0EA5E9', '#075985'], tagline: 'Rava fry & curry rice',
    menu: [
      { cat: 'Seafood', items: [
        I('rr_104_1', 'Prawn Rava Fry', 329, false, 'side', { best: true }), I('rr_104_2', 'Fish Curry Rice', 249, false, 'main', { best: true }),
        I('rr_104_3', 'Calamari Chilli', 299, false, 'side'), I('rr_104_4', 'Veg Goan Curry Rice', 199, true, 'main'), I('rr_104_5', 'Sol Kadi', 49, true, 'drink'),
      ] },
    ],
  }),
];

export const RESTAURANT_BY_ID = Object.fromEntries(RESTAURANTS.map((r) => [r.id, r]));
export const ITEM_BY_ID = Object.fromEntries(RESTAURANTS.flatMap((r) => r.menu.flatMap((c) => c.items.map((i) => [i.id, { ...i, restaurantId: r.id }]))));

export const PRODUCTS = [
  { productId: 'p_chips', spinId: 'sp_chips_52', skuId: 'sku_101', name: 'Masala Potato Chips', qty: '52 g', price: 20, mrp: 20, icon: 'popcorn', bg: ['#FACC15', '#CA8A04'], tag: 'Go-to' },
  { productId: 'p_coldcoffee', spinId: 'sp_cc_200', skuId: 'sku_102', name: 'Cold Coffee', qty: '200 ml', price: 45, mrp: 50, icon: 'cup-soda', bg: ['#A16207', '#422006'], tag: 'Go-to' },
  { productId: 'p_noodles', spinId: 'sp_nd_4', skuId: 'sku_103', name: 'Instant Noodles · 4-pack', qty: '4 × 70 g', price: 56, mrp: 60, icon: 'soup', bg: ['#F97316', '#C2410C'], tag: 'Exam week' },
  { productId: 'p_protein', spinId: 'sp_pb_60', skuId: 'sku_104', name: 'Protein Bar · Choco', qty: '60 g', price: 99, mrp: 110, icon: 'dumbbell', bg: ['#22C55E', '#15803D'], tag: 'EatRight' },
  { productId: 'p_darkchoc', spinId: 'sp_dc_40', skuId: 'sku_105', name: 'Dark Chocolate 55%', qty: '40 g', price: 60, mrp: 60, icon: 'candy', bg: ['#78350F', '#451A03'] },
  { productId: 'p_peanuts', spinId: 'sp_pn_200', skuId: 'sku_106', name: 'Salted Peanuts', qty: '200 g', price: 55, mrp: 60, icon: 'wheat', bg: ['#D97706', '#92400E'] },
  { productId: 'p_lassi', spinId: 'sp_ls_200', skuId: 'sku_107', name: 'Mango Lassi', qty: '200 ml', price: 30, mrp: 30, icon: 'cup-soda', bg: ['#F59E0B', '#B45309'] },
  { productId: 'p_cookies', spinId: 'sp_ck_120', skuId: 'sku_108', name: 'Choco-chip Cookies', qty: '120 g', price: 40, mrp: 45, icon: 'cookie', bg: ['#B45309', '#78350F'] },
  { productId: 'p_yogurt', spinId: 'sp_gy_100', skuId: 'sku_109', name: 'Greek Yogurt · Plain', qty: '100 g', price: 50, mrp: 55, icon: 'egg', bg: ['#38BDF8', '#0369A1'], tag: 'EatRight' },
  { productId: 'p_partykit', spinId: 'sp_pk_1', skuId: 'sku_110', name: 'Party Plates & Cups Kit', qty: '10 sets', price: 79, mrp: 99, icon: 'party-popper', bg: ['#EC4899', '#9D174D'], tag: 'Celebration' },
  { productId: 'p_candles', spinId: 'sp_cd_1', skuId: 'sku_111', name: 'Birthday Candles + Knife', qty: '1 set', price: 49, mrp: 49, icon: 'cake', bg: ['#D946EF', '#86198F'], tag: 'Celebration' },
  { productId: 'p_bananas', spinId: 'sp_bn_6', skuId: 'sku_112', name: 'Bananas (Robusta)', qty: '6 pcs', price: 48, mrp: 54, icon: 'leaf', bg: ['#84CC16', '#4D7C0F'] },
];
export const PRODUCT_BY_SPIN = Object.fromEntries(PRODUCTS.map((p) => [p.spinId, p]));

export const DINEOUT = [
  { restaurantId: 'do_201', name: 'Tide & Table', locality: 'Panaji', cuisines: ['Goan', 'Seafood'], rating: 4.5, costForTwo: 1400, distanceKm: 38, icon: 'fish', bg: ['#0EA5E9', '#0C4A6E'], studentDeal: 20, highlights: ['River-view deck', 'Student deal: flat 20% off'] },
  { restaurantId: 'do_202', name: 'Assagao Garden Kitchen', locality: 'Assagao', cuisines: ['Mediterranean'], rating: 4.6, costForTwo: 1600, distanceKm: 31, icon: 'trees', bg: ['#22C55E', '#14532D'], studentDeal: 20, highlights: ['Garden seating', 'Live acoustic Sat'] },
  { restaurantId: 'do_203', name: 'Fontainhas Courtyard Café', locality: 'Panaji', cuisines: ['Café', 'Continental'], rating: 4.4, costForTwo: 900, distanceKm: 39, icon: 'coffee', bg: ['#F59E0B', '#78350F'], studentDeal: 20, highlights: ['Heritage quarter', 'Brunch till 4 PM'] },
  { restaurantId: 'do_204', name: 'Calangute Shack Co.', locality: 'Calangute', cuisines: ['Beach shack', 'Seafood'], rating: 4.3, costForTwo: 1200, distanceKm: 36, icon: 'waves', bg: ['#06B6D4', '#164E63'], studentDeal: 15, highlights: ['Sunset tables', 'Group platters'] },
  { restaurantId: 'do_205', name: 'Mapusa Mezze House', locality: 'Mapusa', cuisines: ['Middle Eastern'], rating: 4.2, costForTwo: 1000, distanceKm: 29, icon: 'utensils', bg: ['#F97316', '#7C2D12'], studentDeal: 20, highlights: ['Big tables for pods', 'Near Friday market'] },
];

export const EVENTS = [
  { eventId: 'ev_301', title: 'Sunset Sessions · Live Indie', venue: 'Cliffside Lawn, Vagator', when: 'Sat · 6:00 PM', price: 499, genre: 'Music', icon: 'music', bg: ['#F97316', '#7C2D12'] },
  { eventId: 'ev_302', title: 'Stand-up Night: Campus Edition', venue: 'Black Box Theatre, Panaji', when: 'Sat · 8:30 PM', price: 399, genre: 'Comedy', icon: 'mic', bg: ['#6D5DF6', '#312E81'] },
  { eventId: 'ev_303', title: 'Goa Street Food Trail', venue: 'Friday Market, Mapusa', when: 'Fri · 5:00 PM', price: 299, genre: 'Food', icon: 'utensils', bg: ['#EAB308', '#713F12'] },
  { eventId: 'ev_304', title: 'Dawn Kayak on the Mandovi', venue: 'Ribandar Jetty', when: 'Sun · 6:00 AM', price: 799, genre: 'Outdoors', icon: 'waves', bg: ['#0EA5E9', '#0C4A6E'] },
];

export const RUN_SLOTS = [
  { slotId: 'run_snack', kind: 'snack', name: 'Snack Run', time: [18, 0], cutoff: [17, 15], capacity: 44, icon: 'sunset', color: 'var(--cr-slot-snack)', hex: '#F59E0B' },
  { slotId: 'run_dinner', kind: 'dinner', name: 'Dinner Run', time: [20, 30], cutoff: [19, 45], capacity: 44, icon: 'utensils', color: 'var(--cr-slot-dinner)', hex: '#FF5200' },
  { slotId: 'run_mid', kind: 'mid', name: 'Midnight Run', time: [23, 45], cutoff: [23, 0], capacity: 44, icon: 'moon', color: 'var(--cr-slot-mid)', hex: '#6D5DF6' },
];
// Every run keeps the same timeline. Cut-off is 45 min before the slot and the manifest locks. Run-Ready dishes are
// batch-cooked to the live forecast, so kitchens only pack, and first-mile riders hand the sealed bags to the Mapusa Run Hub.
// The EV van departs 7 min after cut-off (Dinner 7:52 PM), runs the ≈30 km line-haul in about 35 min, reaches the GIM gate
// 3 min before the slot (8:27 PM), and the bags are in the OTP shelf at slot time (8:30 PM).
export const RUN_TIMING = { cutoffBeforeMin: 45, departAfterCutoffMin: 7, lineHaulMin: 35, gateBeforeSlotMin: 3 };
// Run progress (0..1) at which each tracking stage starts; shared by the app and the simulated MCP servers.
// The van leaves the hub at ON_THE_WAY and reaches the gate at AT_GATE (the 3D van drives between the two).
export const RUN_STAGE_P = { CUTOFF: 0, PREPARING: 0.02, AT_HUB: 0.1, ON_THE_WAY: 0.16, AT_GATE: 0.95, AT_SHELF: 0.98 };
export const runStageAt = (p) => (p < RUN_STAGE_P.PREPARING ? 'CUTOFF' : p < RUN_STAGE_P.AT_HUB ? 'PREPARING' : p < RUN_STAGE_P.ON_THE_WAY ? 'AT_HUB' : p < RUN_STAGE_P.AT_SHELF ? 'ON_THE_WAY' : 'AT_SHELF');
