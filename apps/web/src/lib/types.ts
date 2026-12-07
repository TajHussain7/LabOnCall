export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  icon?: string | null;
}

export interface PublicService {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  shortDescription?: string | null;
  description?: string | null;
  sampleType?: string | null;
  preparation?: string | null;
  turnaroundText?: string | null;
  price: number;
  compareAtPrice?: number | null;
  keywords: string[];
  imageUrl?: string | null;
  isFeatured: boolean;
  category: PublicCategory;
}

export interface PublicPackage {
  id: string;
  name: string;
  slug: string;
  shortDescription?: string | null;
  description?: string | null;
  price: number;
  imageUrl?: string | null;
  sumOfParts: number;
  savings: number;
  items: Array<{
    serviceId: string;
    service: {
      id: string;
      name: string;
      slug: string;
      price: number;
      preparation?: string | null;
    };
  }>;
}

export interface PublicContentItem {
  id: string;
  groupKey: string;
  title: string;
  body?: string | null;
  icon?: string | null;
}

export interface PublicTestimonial {
  id: string;
  authorName: string;
  areaLabel?: string | null;
  body: string;
  rating?: number | null;
}

export interface PublicFaq {
  id: string;
  question: string;
  answer: string;
  groupKey: string;
}

export interface PublicSettings {
  business?: {
    name?: string;
    tagline?: string;
    phone?: string;
    phoneDisplay?: string;
    whatsapp?: string;
    whatsappDisplay?: string;
    email?: string;
    address?: string;
    hours?: string;
  };
  announcement?: {
    text?: string;
    ctaLabel?: string;
    url?: string;
    is_active?: boolean;
  };
  booking_rules?: {
    min_lead_hours?: number;
    max_days_ahead?: number;
    same_day_cutoff?: string;
    max_items?: number;
    max_patients?: number;
  };
  fees?: {
    default_collection_fee?: number;
  };
}

export interface HomeBundle {
  settings: PublicSettings;
  banners: Array<{
    id: string;
    title?: string | null;
    subtitle?: string | null;
    buttonLabel?: string | null;
    buttonUrl?: string | null;
    desktopImageUrl?: string | null;
  }>;
  categories: PublicCategory[];
  featuredServices: PublicService[];
  packages: PublicPackage[];
  howItWorks: PublicContentItem[];
  trustPoints: PublicContentItem[];
  testimonials: PublicTestimonial[];
  faqs: PublicFaq[];
}

export interface PublicArea {
  id: string;
  name: string;
  extraFee?: number | null;
  effectiveFee: number;
}

export interface AvailableSlot {
  id: string;
  startTime: string;
  endTime: string;
  label: string;
  capacity: number;
  booked: number;
  available: number;
}
