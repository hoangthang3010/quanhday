export type Category = {
  id: string;
  slug: string;
  name: string;
  parent_id: string | null;
  coming_soon: boolean;
  sort_order: number;
};

export type Area = {
  id: string;
  slug: string;
  name: string;
  parent_id: string | null;
};

export type BusinessImage = {
  image_url: string;
  alt_text: string | null;
  sort_order: number;
};

export type BusinessHour = {
  weekday: number;
  opens_at: string;
  closes_at: string;
};

export type MenuItem = {
  id: string;
  name: string;
  category_name: string | null;
  description: string | null;
  price: number | null;
  image_url: string | null;
};

export type ServiceMode = "dine_in" | "takeaway" | "delivery" | "online_only";
export type OpeningStatus = "open" | "not_yet_open" | "closed" | "unknown";
export type BusinessLinkKind = "social" | "review";

export type BusinessLink = {
  id: string;
  kind: BusinessLinkKind;
  label: string;
  url: string;
  sort_order: number;
};

export type BusinessLinkInput = Omit<BusinessLink, "id">;

export type Business = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  address: string | null;
  sub_area: string | null;
  category_slug: string;
  category_name?: string;
  category_ids?: string[];
  area_slug: string;
  phone: string | null;
  zalo: string | null;
  facebook: string | null;
  website: string | null;
  price_level: number | null;
  price_min: number | null;
  price_max: number | null;
  menu_min_price?: number | null;
  menu_max_price?: number | null;
  service_modes?: ServiceMode[];
  delivery_available?: boolean | null;
  delivery_info?: string | null;
  permanently_closed?: boolean;
  links: BusinessLink[];
  is_open_now?: boolean | null;
  opening_status?: OpeningStatus;
  lat: number | null;
  lng: number | null;
  has_location: boolean;
  images: BusinessImage[];
  hours: BusinessHour[];
};

export type BusinessPage = {
  items: Business[];
  total: number;
  page: number;
  page_size: number;
  missing_location_count: number;
};

export type BusinessFilters = {
  q?: string;
  menu_q?: string;
  category?: string;
  area?: string;
  sub_area?: string;
  min_price?: number;
  max_price?: number;
  open_now?: boolean;
  has_location?: boolean;
  lat?: number;
  lng?: number;
  radius_m?: number;
  west?: number;
  south?: number;
  east?: number;
  north?: number;
  sort?: "name" | "newest" | "distance";
  page?: number;
  page_size?: number;
};

export type AuthUser = {
  id: string;
  email: string;
  role: "owner" | "admin";
  is_active: boolean;
  created_at: string;
};

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
  user: AuthUser;
};

export type ManagedBusiness = Business & {
  category_id: string;
  category_name: string;
  area_id: string;
  area_name: string;
  status: "pending" | "approved" | "hidden";
};

export type ManagedBusinessPage = {
  items: ManagedBusiness[];
  total: number;
  page: number;
  page_size: number;
};

export type MenuItemInput = {
  name: string;
  category_name?: string | null;
  description?: string | null;
  price?: number | null;
  image_url?: string | null;
  sort_order?: number;
};

export type BusinessInput = {
  name: string;
  category_id: string;
  category_ids?: string[];
  area_id: string;
  description?: string | null;
  address?: string | null;
  sub_area?: string | null;
  phone?: string | null;
  zalo?: string | null;
  facebook?: string | null;
  website?: string | null;
  links?: BusinessLinkInput[];
  price_level?: number | null;
  price_min?: number | null;
  price_max?: number | null;
  service_modes?: ServiceMode[];
  delivery_available?: boolean | null;
  delivery_info?: string | null;
  lat?: number | null;
  lng?: number | null;
  hours?: BusinessHour[];
  images?: { image_url: string; alt_text?: string | null; sort_order?: number }[];
  menu?: MenuItemInput[];
};

export type MenuItemProposalInput = {
  name: string;
  category_name?: string | null;
  description?: string | null;
  price?: number | null;
};

export type MenuOcrResult = {
  name: string | null;
  address: string | null;
  phone: string | null;
  menu: MenuItemProposalInput[];
};

export type BusinessProposalInput = {
  name?: string;
  category_id?: string;
  category_ids?: string[];
  area_id?: string;
  description?: string | null;
  address?: string | null;
  sub_area?: string | null;
  phone?: string | null;
  price_level?: number | null;
  price_min?: number | null;
  price_max?: number | null;
  service_modes?: ServiceMode[];
  delivery_available?: boolean | null;
  delivery_info?: string | null;
  lat?: number | null;
  lng?: number | null;
  links?: BusinessLinkInput[];
  menu?: MenuItemProposalInput[];
  submitter_name?: string;
  submitter_contact?: string;
  note?: string;
};

export type BusinessSuggestion = {
  id: string;
  kind: "new_business" | "edit_business" | "closed_business" | "quality_complaint";
  business_id: string | null;
  business_name: string | null;
  payload: Record<string, unknown>;
  submitter_name: string | null;
  submitter_contact: string | null;
  note: string | null;
  status: "pending" | "approved" | "rejected";
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
};

export type AddressResult = {
  display_name: string;
  lat: number;
  lng: number;
};
