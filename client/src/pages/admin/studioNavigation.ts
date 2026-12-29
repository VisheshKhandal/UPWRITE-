import { Archive, Bug, CircleHelp, FileEdit, Flag, Inbox, LayoutDashboard, LifeBuoy, Lightbulb, Mail, MessageSquarePlus, MessagesSquare, Send } from "lucide-react";
import type { MailCategory, MailSummary } from "../../features/admin/adminApi";
import type { CommunicationsSummary, OutboundDeliveryStatus } from "../../features/admin/communicationsApi";
import type { SubmissionSummary } from "../../features/admin/submissionsApi";

type Folder = {
  id: string;
  label: string;
  icon: typeof Inbox;
  category?: MailCategory;
  count?: (summary: MailSummary, comm?: CommunicationsSummary, submissions?: SubmissionSummary) => number | undefined;
};

export const categories = [
  { id: "support", category: "support", label: "Support", icon: LifeBuoy },
  { id: "feedback", category: "feedback", label: "Feedback", icon: MessagesSquare },
  { id: "bugs", category: "bug_reports", label: "Bug reports", icon: Bug },
  { id: "general", category: "general_enquiries", label: "General enquiries", icon: Mail },
  { id: "unclassified", category: "unclassified", label: "Unclassified", icon: CircleHelp }
] as const;

export const navGroups: { label: string; folders: Folder[] }[] = [
  { label: "Workspace", folders: [{ id: "", label: "Overview", icon: LayoutDashboard }] },
  {
    label: "Inbox",
    folders: [
      { id: "inbox", label: "All inboxes", icon: Inbox, count: (summary) => summary.activeTotal },
      { id: "unread", label: "Unread", icon: Flag, count: (summary) => summary.unreadTotal },
      { id: "submissions", label: "In-app feedback", icon: MessageSquarePlus, count: (_s, _c, sub) => sub?.unreadTotal },
      { id: "submissions/type/feature_request", label: "Feature requests", icon: Lightbulb, count: (_s, _c, sub) => sub?.types.feature_request.count },
      { id: "sent", label: "Sent", icon: Send, count: (_summary, comm) => comm?.sentTotal },
      { id: "drafts", label: "Drafts", icon: FileEdit, count: (_summary, comm) => comm?.draftsTotal },
      { id: "archived", label: "Archived", icon: Archive, count: (summary) => summary.archivedTotal }
    ]
  },
  {
    label: "Categories",
    folders: categories.map((folder) => ({
      ...folder, count: (summary) => summary.categories[folder.category].count
    }))
  }
];

export const findFolder = (id: string) =>
  navGroups.flatMap((group) => group.folders).find((folder) => folder.id === id);

export const folderPath = (folder: string) => folder ? `/admin/${folder}` : "/admin";
export const categoryLabel = (category: MailCategory) =>
  categories.find((folder) => folder.category === category)?.label ?? "Unclassified";

const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const shortTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const longDate = new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeStyle: "short" });
export const formatReceived = (value: string, full = false) => {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "Unknown date";
  if (full) return longDate.format(date);
  return date.toDateString() === new Date().toDateString() ? shortTime.format(date) : shortDate.format(date);
};

export const formatCount = (count: number) => count.toLocaleString();

export const deliveryStatusLabels: Record<OutboundDeliveryStatus, string> = {
  draft: "Draft",
  pending: "Pending",
  sending: "Sending",
  accepted: "Accepted",
  sent: "Sent",
  delivered: "Delivered",
  delivery_delayed: "Delayed",
  bounced: "Bounced",
  complained: "Complained",
  failed: "Failed",
  uncertain_delivery: "Uncertain"
};

export const suggestSenderForCategory = (category?: MailCategory, matchedRecipients?: readonly string[]) => {
  const matched = matchedRecipients?.[0]?.toLowerCase();
  if (
    matched === "support@upwrite.dev" ||
    matched === "feedback@upwrite.dev" ||
    matched === "bugs@upwrite.dev" ||
    matched === "hello@upwrite.dev"
  ) {
    return matched;
  }
  switch (category) {
    case "feedback":
      return "feedback@upwrite.dev";
    case "bug_reports":
      return "bugs@upwrite.dev";
    case "general_enquiries":
    case "unclassified":
      return "hello@upwrite.dev";
    default:
      return "support@upwrite.dev";
  }
};
