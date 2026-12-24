import type { RestaurantPreview } from "./types";

export const placeholderRestaurants: RestaurantPreview[] = [
  {
    id: "preview-1",
    name: "Saffron & Stone",
    cuisine: "Modern Indian",
    city: "Illustrative location",
    imageUrl:
      "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=900&q=85",
    etaLabel: "Preview delivery estimate",
    isPlaceholder: true,
  },
  {
    id: "preview-2",
    name: "Garden Table",
    cuisine: "Fresh Mediterranean",
    city: "Illustrative location",
    imageUrl:
      "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=85",
    etaLabel: "Preview delivery estimate",
    isPlaceholder: true,
  },
  {
    id: "preview-3",
    name: "Crisp & Bowl",
    cuisine: "Healthy bowls",
    city: "Illustrative location",
    imageUrl:
      "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=85",
    etaLabel: "Preview delivery estimate",
    isPlaceholder: true,
  },
];

export const cuisineCategories = [
  { name: "Indian", icon: "🍛" },
  { name: "Mediterranean", icon: "🥗" },
  { name: "Healthy", icon: "🥑" },
  { name: "Desserts", icon: "🍰" },
  { name: "Street food", icon: "🥙" },
  { name: "Asian", icon: "🍜" },
];
