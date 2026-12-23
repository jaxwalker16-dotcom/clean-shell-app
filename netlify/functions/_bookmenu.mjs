// What people can book online: packages, prices, time each one takes, and which add-ons go with it.
// Prices match cleanshelldetailing.com. Change them here and the booking page follows.
// mins = the longest that job usually takes; it decides which arrival windows still fit.
const IMG = 'https://images.squarespace-cdn.com/content/v1/68acfa9f210a037f72633292/';
const P = {
  odyssey: 'b7260b42-071d-4d61-8efd-196f5419174e/Honda-Odyssey_after_front-3q.jpg',
  sequoia: '8567c8e1-e87c-4faf-a6a5-4757e53b632e/Toyota-Sequoia_after_front-3q.jpg',
  jaguar: '9e0a9ed9-e3fd-41c1-9aad-8d58d5be8e91/Jaguar-XKR_after_front.jpg',
  pathfinder: '7ede6177-f7d8-45ac-9f00-c2c9459f092e/Nissan-Pathfinder_after_dash.jpg',
  sequoiaIn: 'd52f4b4b-db5b-44db-b2fa-00226c6576c6/Toyota-Sequoia_after_driver-interior.jpg',
  jaguarIn: '8fe6ce8f-08ed-4c13-9bce-fbf6927564f7/Jaguar-XKR_after_interior-wide.jpg',
  fusion: 'c8c00609-516c-47e4-9962-ce2a5919003b/Ford-Fusion_after_front-3q.jpg',
  silverado: 'b2b656a9-5bec-4f33-ace9-622e6a9fc0a2/Silverado-TrailBoss_after_front-3q.jpg',
  tesla: 'fc0e8e05-0388-4ca4-8433-a5534ae16d7a/Tesla-Model3-black_after_front-3q.jpg',
  spoiler: '89649d0f-90bb-4e8c-b6b8-eb1d123d68c0/Jaguar-XKR_after_spoiler-reflection.jpg',
  palisade: 'b998328e-76f2-4e65-8e0f-905d828dd4f4/Hyundai-Palisade_after_paint-reflection.jpg',
  hood: 'a5a50001-77e5-4c6e-b1da-30732e4306cb/Ford-Expedition_after_hood-gloss.jpg',
  headlight: 'a5de5669-9a36-43d7-83c4-0b5c1ea02fb2/Jaguar-XKR_after_headlight.jpg',
  trimHalf: '95aa6af3-2615-4ef8-a95e-9edf14951b21/Ford-F150_trim-50-50.jpg',
  trimDone: '9846f05a-2633-4de8-bcaa-def10f312079/Ford-F150_trim-restored_fender.jpg',
  engine: 'f398cc15-8e4a-48aa-b4fe-78d0bbb71b82/Chrysler-Pacifica_after_engine-bay.jpg',
};
const sml = (S, M, L) => ({ S, M, L });
const TRIM = sml(59, 89, 119); // S/M/L here = minimal, moderate, extensive trim

export const GROUPS = [
  { id: 'full', name: 'Inside and out' }, { id: 'interior', name: 'Interior' }, { id: 'exterior', name: 'Exterior' },
  { id: 'ceramic', name: 'Ceramic coating' }, { id: 'small', name: 'Headlights and trim' },
];
// id = the service's address on the website (/store/p/<id>), so old links open the right package.
export const PACKAGES = [
  { id: 'basic-package', group: 'full', name: 'Basic', full: 'Basic Package', best: 'Pretty clean already, just due for a refresh.', price: sml(216, 253, 286), mins: 210, img: P.odyssey,
    items: ['Vacuum, air blowout and wipe-down', 'Windows, screens and mats', 'Hand wash, wheels and tires', 'Spray wax, lasts 4 to 6 weeks'], add: ['glass-ceramic-coating', 'headlight-restoration', 'dashboardplastic-protection'] },
  { id: 'premium-detail-package', group: 'full', name: 'Premium', full: 'Premium Package', popular: true, best: 'Stains, built-up dirt or paint that feels gritty.', price: sml(336, 383, 436), mins: 270, img: P.sequoia, plus: 'Everything in Basic, plus:',
    items: ['Carpet and seats steamed and shampooed', 'Leather conditioned', 'Iron, tar and sap removed, then clay bar', '6-month Gtechniq C2 paint sealant'], add: ['carpetfabric-protection', 'leather-protection', 'glass-ceramic-coating'] },
  { id: 'protection-package', group: 'full', name: 'Protection', full: 'Protection Package', best: 'Swirled paint, or you want it to stay clean longer.', price: sml(546, 613, 676), mins: 360, img: P.jaguar, plus: 'Everything in Premium, plus:',
    items: ['Light swirls polished out of the paint', 'C2 on wheels, trim and glass too', 'Leather and dash UV protection', 'Carpet and fabric spill protection'], add: ['headlight-restoration', 'engine-bay-detail', 'trim-restoration'], has: ['leather-protection', 'carpetfabric-protection', 'dashboardplastic-protection'] },

  { id: 'basic-interior-detail', group: 'interior', name: 'Basic', full: 'Basic Interior', best: 'Everyday dust, crumbs and fingerprints. No stains.', price: sml(166, 193, 226), mins: 150, img: P.pathfinder,
    items: ['Full vacuum and air blowout', 'Plastics and leather wiped down', 'Windows, screens and mirrors', 'Rubber mats and door jambs'], add: ['dashboardplastic-protection', 'leather-protection', 'carpetfabric-protection'] },
  { id: 'premium-interior', group: 'interior', name: 'Premium', full: 'Premium Interior', popular: true, best: 'Stains, spills or ground-in dirt in seats and carpet.', price: sml(246, 283, 326), mins: 210, img: P.sequoiaIn, plus: 'Everything in Basic, plus:',
    items: ['Carpet and fabric steam cleaned', 'Carpet and fabric shampooed', 'Leather and plastics steam cleaned', 'Leather conditioned'], add: ['carpetfabric-protection', 'leather-protection', 'dashboardplastic-protection'] },
  { id: 'protection-interior', group: 'interior', name: 'Protection', full: 'Protection Interior', best: 'Kids, pets, or you want it to stay clean.', price: sml(343, 386, 423), mins: 240, img: P.jaguarIn, plus: 'Everything in Premium, plus:',
    items: ['UV protection on all leather', 'Spill protection on carpet and fabric', 'UV protection on dash and plastics'], add: ['glass-ceramic-coating', 'engine-bay-detail', 'headlight-restoration'], has: ['leather-protection', 'carpetfabric-protection', 'dashboardplastic-protection'] },

  { id: 'basic-exterior-detail', group: 'exterior', name: 'Basic', full: 'Basic Exterior', best: 'Just dirty. Needs a proper wash, wheels and wax.', price: sml(116, 133, 146), mins: 120, img: P.fusion,
    items: ['Hand wash, bugs and road grime', 'Wheels, tires and wheel wells', 'Outside windows', 'Spray wax, lasts 4 to 6 weeks'], add: ['glass-ceramic-coating', 'headlight-restoration', 'trim-restoration'] },
  { id: 'premium-exterior', group: 'exterior', name: 'Premium', full: 'Premium Exterior', popular: true, best: 'Paint feels rough from tar, sap or rail dust.', price: sml(193, 216, 233), mins: 180, img: P.silverado, plus: 'Everything in Basic, plus:',
    items: ['Iron, tar and sap removed', 'Clay bar for smooth paint', '6-month Gtechniq C2 paint sealant'], add: ['glass-ceramic-coating', 'wheel-face-ceramic-coating', 'headlight-restoration'] },
  { id: 'protection-exterior', group: 'exterior', name: 'Protection', full: 'Protection Exterior', best: 'Swirls and spider webs you can see in the sun.', price: sml(343, 386, 423), mins: 270, img: P.tesla, plus: 'Everything in Premium, plus:',
    items: ['Light swirls polished out of the paint', 'C2 on wheels, trim and glass too'], add: ['headlight-restoration', 'trim-restoration', 'engine-bay-detail'] },

  { id: 'exo-v5', group: 'ceramic', name: 'EXO v5', full: 'Exo V5 Ceramic Coating', best: 'Strong water beading and gloss at a lower price.', price: sml(649, 749, 849), mins: 600, allDay: true, img: P.hood,
    items: ['Lasts up to 2 years', 'Our strongest water beading', 'Wash, clay bar and machine polish first'], add: ['glass-ceramic-coating', 'wheel-face-ceramic-coating', 'trim-protection'] },
  { id: 'crystal-serum-light', group: 'ceramic', name: 'Crystal Serum Light', full: 'Crystal Serum Light Ceramic Coating', best: 'A hard layer that helps resist wash swirls.', price: sml(899, 999, 1149), mins: 600, allDay: true, img: P.palisade,
    items: ['Lasts up to 5 years', 'Hard coat resists swirls and chemicals', 'Wash, clay bar and machine polish first'], add: ['glass-ceramic-coating', 'wheel-face-ceramic-coating', 'trim-protection'] },
  { id: 'crystal-serum-light-exo-v5', group: 'ceramic', name: 'Crystal Serum Light + EXO v5', full: 'Crystal Serum Light + Exo V5 Ceramic Coating', best: 'Our longest-lasting system, with the most gloss and beading.', price: sml(1149, 1299, 1449), mins: 600, allDay: true, img: P.spoiler,
    items: ['Lasts up to 5 years', 'Hard base coat resists swirls and chemicals', 'EXO v5 top coat for the strongest water beading', 'Wash, clay bar and machine polish first'], add: ['glass-ceramic-coating', 'wheel-face-ceramic-coating', 'trim-protection'] },

  { id: 'headlight-restoration', group: 'small', name: 'Headlight restoration', full: 'Headlight Restoration', best: 'Yellow, cloudy lenses cleared and sealed.', price: 99, mins: 90, img: P.headlight,
    items: ['Yellow layer wet sanded away', 'Lenses machine polished clear', 'UV coating to keep them clear longer'], add: ['glass-ceramic-coating', 'trim-restoration', 'engine-bay-detail'] },
  { id: 'trim-restoration', group: 'small', name: 'Trim restoration', full: 'Trim Restoration', trim: true, best: 'Faded, gray or chalky trim that needs bringing back.', price: TRIM, mins: 90, img: P.trimHalf,
    items: ['Brings faded gray back to black', 'Natural finish, not a greasy dressing', 'Lasts 8 to 12+ months'], add: ['headlight-restoration', 'glass-ceramic-coating', 'engine-bay-detail'], has: ['trim-protection'] },
  { id: 'trim-protection', group: 'small', name: 'Trim protection', full: 'Trim Protection', trim: true, best: 'New or lightly faded trim you want to keep black.', price: TRIM, mins: 90, img: P.trimDone,
    items: ['Gtechniq C4 coating bonds to the plastic', 'Helps block sun fading', 'Lasts up to 2 years'], add: ['headlight-restoration', 'glass-ceramic-coating', 'engine-bay-detail'], has: ['trim-restoration'] },
  { id: 'engine-bay-detail', group: 'small', name: 'Engine bay detail', full: 'Engine Bay Detail', best: 'Good before selling, or just to see what you have.', price: 79, mins: 60, img: P.engine,
    items: ['Electronics covered', 'Degreased and rinsed', 'Plastics and hoses dressed'], add: ['headlight-restoration', 'glass-ceramic-coating', 'trim-restoration'] },
];
export const ADDONS = [
  { id: 'glass-ceramic-coating', name: 'Windshield coating', full: 'Windshield Glass Ceramic Coating', desc: 'Rain beads up and blows off as you drive.', price: 99, mins: 45 },
  { id: 'headlight-restoration', name: 'Headlight restoration', full: 'Headlight Restoration', desc: 'Clears yellow, cloudy headlights.', price: 99, mins: 60 },
  { id: 'carpetfabric-protection', name: 'Carpet and fabric protection', full: 'Carpet/Fabric Protection', desc: 'Spills bead up instead of soaking in.', price: sml(69, 79, 99), mins: 30 },
  { id: 'leather-protection', name: 'Leather protection', full: 'Leather Protection', desc: 'Helps stop fading and blue jean stains.', price: sml(59, 69, 79), mins: 30 },
  { id: 'dashboardplastic-protection', name: 'Dash and plastic protection', full: 'Dashboard/Plastic Protection', desc: 'UV protection with a matte finish, no greasy shine.', price: 49, mins: 15 },
  { id: 'engine-bay-detail', name: 'Engine bay detail', full: 'Engine Bay Detail', desc: 'Degreased, rinsed and dressed.', price: 79, mins: 45 },
  { id: 'trim-restoration', name: 'Trim restoration', full: 'Trim Restoration', trim: true, desc: 'Faded gray plastic back to black.', price: TRIM, mins: 45 },
  { id: 'trim-protection', name: 'Trim protection', full: 'Trim Protection', trim: true, desc: 'Keeps black trim from fading for up to 2 years.', price: TRIM, mins: 45 },
  { id: 'wheel-face-ceramic-coating', name: 'Wheel face coating', full: 'Wheel Face Ceramic Coating', desc: 'Brake dust rinses off easier.', price: 179, mins: 60 },
  { id: 'side-glass-ceramic-coating', name: 'Side and rear glass coating', full: 'Side Glass Ceramic Coating', desc: 'Clearer side windows in the rain.', price: 129, mins: 45 },
  { id: 'adhesive-removal', name: 'Sticker and residue removal', full: 'Adhesive Removal', desc: 'Stickers, badges and leftover glue.', price: 50, from: true, mins: 30 },
];
// New Year offers (Dec 2026; ids match the offer kinds in index.html): both come with 6 months of monthly visits. Set OFFERS to {} to end them.
export const VISIT = sml(119, 139, 159);
export const OFFERS = { 'basic-package': { id: 'detail', price: VISIT }, 'crystal-serum-light-exo-v5': { id: 'coating', price: sml(899, 999, 1149) } };

const at = (price, size) => typeof price === 'number' ? price : price[size];
// Works out one booking from ids only, so a price can never come from the visitor's browser. null = not a real choice.
export function priceBooking({ pkg, size, trim = 'S', addons = [], offer = false }) {
  const p = PACKAGES.find(x => x.id === pkg);
  if (!p || !['S', 'M', 'L'].includes(size) || !['S', 'M', 'L'].includes(trim) || !Array.isArray(addons)) return null;
  const list = [...new Set(addons)].map(id => ADDONS.find(a => a.id === id));
  if (list.some(a => !a || a.id === p.id || (p.has || []).includes(a.id))) return null;
  const of = offer ? OFFERS[p.id] : null;
  if (offer && !of) return null;
  const sizeOf = x => x.trim ? trim : size;
  const items = [{ id: p.id, name: p.full, price: at(of ? of.price : p.price, sizeOf(p)), sized: typeof p.price !== 'number' && !p.trim, trim: !!p.trim },
    ...list.map(a => ({ id: a.id, name: a.full, price: at(a.price, sizeOf(a)), sized: typeof a.price !== 'number' && !a.trim, trim: !!a.trim }))];
  return { items, total: items.reduce((n, i) => n + i.price, 0), mins: p.mins + list.reduce((n, a) => n + a.mins, 0), allDay: !!p.allDay, offer: of ? of.id : '' };
}
const out = P2 => ({ ...P2, img: P2.img ? IMG + P2.img : undefined });
export const publicMenu = () => ({ groups: GROUPS, packages: PACKAGES.map(out), addons: ADDONS, offers: OFFERS, visit: VISIT });
