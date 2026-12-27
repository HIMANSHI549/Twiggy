export interface GroupSummary {
  id: string;
  restaurantId: string | null;
  status: "OPEN" | "PREVIEWED" | "PLACED" | "CANCELLED";
  organizerId: string;
}
export interface GroupView {
  id: string;
  status: GroupSummary["status"];
  organizer: boolean;
  organizerName?: string;
  inviteToken?: string;
  order: { id: string; status: string; total: number } | null;
  restaurant: { id: string; name: string; isOpen: boolean } | null;
  members: Array<{ id: string; name: string }>;
  items: Array<{ ownerId: string; ownerName: string; mine: boolean; dishId: string; name: string; quantity: number; unitPrice: number; lineTotal: number }>;
  total: number;
}
