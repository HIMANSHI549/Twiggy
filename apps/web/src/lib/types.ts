export interface ApiEnvelope<T> {
  data: T;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

export type DietPreference =
  | "veg"
  | "vegan"
  | "nonveg"
  | "jain"
  | "eggetarian";

export interface UserProfile {
  id: string;
  userId: string;
  diet: DietPreference | Uppercase<DietPreference>;
  allergens: string[];
  city: string | null;
  deliveryAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  defaultBudget: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  profile: UserProfile | null;
}

export interface AuthResponse {
  token: string;
  user: AuthenticatedUser;
}

export interface SessionResponse {
  data: AuthenticatedUser;
}

export interface RestaurantPreview {
  id: string;
  name: string;
  cuisine: string;
  city: string;
  imageUrl: string;
  etaLabel: string;
  isPlaceholder?: true;
}

export interface DeliveryEta {
  preparationMinutes: number;
  distanceKm: number;
  travelMinutes: number;
  totalMinutes: number;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  latitude: number;
  longitude: number;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  deliveryEta: DeliveryEta | null;
}

export interface RestaurantListResponse {
  data: Restaurant[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface RestaurantDetail {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  latitude: number;
  longitude: number;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  createdAt?: string;
  updatedAt?: string;
}

export type VeganStatus =
  | "VERIFIED_VEGAN"
  | "VERIFIED_NON_VEGAN"
  | "UNKNOWN";

export interface MenuDish {
  id: string;
  restaurantId: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  veganStatus: VeganStatus;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  rating: number;
  deliveryEta: DeliveryEta | null;
  orderable: boolean;
}

export interface MenuResponse {
  restaurant: {
    id: string;
    cuisine: string;
    isOpen: boolean;
  };
  data: MenuDish[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CartItem {
  id: string;
  dishId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  restaurant: {
    id: string;
    name: string;
    city: string;
    isOpen: boolean;
  };
  allergens: string[];
}

export interface Cart {
  id: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  validationWarnings: Array<{
    dishId?: string;
    code: string;
    message: string;
  }>;
}

export interface OrderPreview {
  confirmationId?: never;
  expiresAt: string;
  restaurant: { id: string; name: string };
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  deliveryAddress: string;
  deliveryEta: DeliveryEta | null;
  requiresAdditionalConfirmation: boolean;
}

export interface PlacedOrder {
  orderId: string;
  status: string;
  restaurant: { id: string; name: string };
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  deliveryAddress: string;
  createdAt: string;
}
