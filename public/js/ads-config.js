/**
 * Monetization & Sponsor Configuration
 * ------------------------------------
 * 1. In-World 3D Sponsor Hoardings: Customize the 3 billboards placed around the Ulsavam grounds.
 * 2. HTML Overlay Banner: Plug in Google AdSense or custom sponsor HTML in index.html / below.
 */
export const SPONSOR_BILLBOARDS = [
  {
    id: 'hoarding-east',
    title: 'MALABAR HERITAGE SILKS',
    subtitle: 'Handloom Kasavu Mundu & Set Sarees',
    badge: 'FESTIVAL SPONSOR',
    bgGradient: ['#451a03', '#78350f'],
    accent: '#fbbf24',
    position: { x: 18, y: 0, z: 12 },
    rotationY: -Math.PI * 0.32
  },
  {
    id: 'hoarding-west',
    title: 'SPICE COAST KITCHEN',
    subtitle: 'Authentic Sadya · Pazham Pori · Sulaimani',
    badge: 'FOOD PARTNER',
    bgGradient: ['#064e3b', '#0f766e'],
    accent: '#fde68a',
    position: { x: -18, y: 0, z: 12 },
    rotationY: Math.PI * 0.32
  },
  {
    id: 'hoarding-plaza',
    title: 'YOUR BRAND HERE',
    subtitle: 'Sponsor this 3D Ulsavam Hoarding · Contact Us',
    badge: 'AD SPACE 3D',
    bgGradient: ['#3b0764', '#6d28d9'],
    accent: '#fcd34d',
    position: { x: 22, y: 0, z: -12 },
    rotationY: -Math.PI * 0.65
  }
];

export const HTML_AD_CONFIG = {
  enabled: true,
  badge: 'SPONSOR',
  headline: 'Kerala Ulsavam Live Festival Grounds',
  description: 'Sponsor slot ready for Google AdSense or local brand banners.',
  ctaText: 'Advertise Here',
  ctaHref: '#advertise-ulsavam'
  // Optional: set customHtml to inject an AdSense <ins> or custom HTML snippet directly
  // customHtml: ''
};
