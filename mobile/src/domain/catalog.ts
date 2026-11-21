/** Shared taxonomy for crafts, products and materials. Used by onboarding, filters and briefs. */
export const CRAFTS = [
  'Block printing', 'Dabu printing', 'Ajrakh', 'Bandhani', 'Natural dyeing', 'Digital printing', 'Screen printing',
  'Handloom weaving', 'Jamdani', 'Chikankari', 'Hand embroidery', 'Machine embroidery', 'Stitching', 'Pattern making',
  'Knitwear', 'Finishing', 'Fabric supply',
] as const;

export const PRODUCT_TYPES = ['Kurta', 'Kurta set', 'Co-ord set', 'Dress', 'Shirt', 'T-shirt', 'Dupatta', 'Saree', 'Tote bag', 'Trousers', 'Jacket', 'Yardage'] as const;

export const BUSINESS_TYPES: { key: import('./types').BusinessType; label: string; icon: string }[] = [
  { key: 'weaver', label: 'Weaver', icon: 'texture' },
  { key: 'dyer', label: 'Dyer', icon: 'palette' },
  { key: 'printer', label: 'Printer', icon: 'style' },
  { key: 'tailor', label: 'Tailor', icon: 'content_cut' },
  { key: 'embroiderer', label: 'Embroiderer', icon: 'eco' },
  { key: 'finisher', label: 'Finisher', icon: 'checkroom' },
  { key: 'pattern_maker', label: 'Pattern maker', icon: 'straighten' },
  { key: 'fabric_supplier', label: 'Fabric supplier', icon: 'inventory_2' },
  { key: 'unit', label: 'Production unit', icon: 'factory' },
];

export const MATERIAL_KINDS = ['Cotton mul', 'Cotton cambric', 'Handloom cotton', 'Chanderi', 'Linen', 'Khadi', 'Silk', 'Modal', 'Rayon', 'Organic cotton jersey'] as const;

export const CITIES = ['Jaipur', 'Bagru', 'Sanganer', 'Bhuj', 'Ajrakhpur', 'Surat', 'Lucknow', 'Maheshwar', 'Shantipur', 'Tirupur', 'Pune', 'Mumbai', 'Delhi', 'Bengaluru', 'Ahmedabad'] as const;

export const VOUCH_STRENGTHS = ['Colour matching', 'Small batches', 'On time', 'Honest about timelines', 'Fine finishing', 'Good communication', 'Fair pricing', 'Sources fabric well'] as const;

export const DESIGNER_INTENTS = [
  { key: 'starting_label', label: 'Starting my own label' },
  { key: 'working_in_fashion', label: 'I work in fashion' },
  { key: 'student', label: 'I am a student' },
] as const;

export const DESIGNER_MAKES = ['Womenswear', 'Menswear', 'Kidswear', 'Accessories', 'Home textiles', 'Bridal', 'Sustainable basics'] as const;
