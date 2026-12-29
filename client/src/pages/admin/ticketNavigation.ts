import { Circle, CircleCheck, CircleDot, Clock3, Lock, Tickets } from "lucide-react";
import type { TicketPriority, TicketStatus } from "../../features/admin/ticketApi";

export const ticketRoot = "/admin/tickets";
export const ticketPath = (id: string) => `${ticketRoot}/view/${id}`;
export const ticketStatusPath = (status: TicketStatus) => `${ticketRoot}/status/${status}`;
export const ticketStatusLabels: Record<TicketStatus, string> = {
  open: "Open", in_progress: "In progress", waiting_for_user: "Waiting for user", resolved: "Resolved", closed: "Closed"
};
export const ticketPriorityLabels: Record<TicketPriority, string> = {
  low: "Low", normal: "Normal", high: "High", urgent: "Urgent"
};

export const ticketNavigation = [
  { label: "All tickets", to: ticketRoot, icon: Tickets },
  { label: "Open tickets", to: ticketStatusPath("open"), status: "open", icon: CircleDot },
  { label: "In-progress tickets", to: ticketStatusPath("in_progress"), status: "in_progress", icon: Circle },
  { label: "Waiting for user", to: ticketStatusPath("waiting_for_user"), status: "waiting_for_user", icon: Clock3 },
  { label: "Resolved tickets", to: ticketStatusPath("resolved"), status: "resolved", icon: CircleCheck },
  { label: "Closed tickets", to: ticketStatusPath("closed"), status: "closed", icon: Lock }
] as const;
