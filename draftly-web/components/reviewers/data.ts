export type MemberRole = "Admin" | "Editor" | "Reviewer" | "Operator" | "Viewer";
export type MemberStatus = "active" | "pending";

export interface Member {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: MemberRole;
  status: MemberStatus;
  lastActive: string;
  avatarColor: string;
}

export interface RoleDef {
  name: MemberRole;
  badgeColor: string;
  textColor: string;
  borderColor: string;
  description: string;
}

export const members: Member[] = [
  {
    id: "1",
    name: "Alice Smith",
    email: "alice.smith@editorial.eng",
    initials: "AS",
    role: "Admin",
    status: "active",
    lastActive: "2023-10-27 14:32:01Z",
    avatarColor: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  },
  {
    id: "2",
    name: "Bob Jones",
    email: "bob.jones@editorial.eng",
    initials: "BJ",
    role: "Editor",
    status: "active",
    lastActive: "2023-10-26 09:15:22Z",
    avatarColor: "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  },
  {
    id: "3",
    name: "Charlie Brown",
    email: "charlie.b@editorial.eng",
    initials: "CB",
    role: "Reviewer",
    status: "pending",
    lastActive: "Never",
    avatarColor: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-dashed",
  },
  {
    id: "4",
    name: "Diana Prince",
    email: "diana.p@external.vendor",
    initials: "DP",
    role: "Operator",
    status: "active",
    lastActive: "2023-10-27 11:05:45Z",
    avatarColor: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
  },
  {
    id: "5",
    name: "Eve Davis",
    email: "eve.davis@editorial.eng",
    initials: "ED",
    role: "Viewer",
    status: "active",
    lastActive: "2023-10-25 16:44:10Z",
    avatarColor: "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  },
];

export const roleBadgeColors: Record<MemberRole, string> = {
  Admin: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800",
  Editor: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  Reviewer: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800",
  Operator: "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  Viewer: "bg-white text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700",
};

export const roleDefinitions: RoleDef[] = [
  {
    name: "Admin",
    badgeColor: "bg-blue-50 dark:bg-blue-950",
    textColor: "text-blue-700 dark:text-blue-300",
    borderColor: "border-blue-200 dark:border-blue-800",
    description:
      "Unrestricted access. Can manage workspace settings, billing, invite members, and administer all underlying technical workflows and evaluations.",
  },
  {
    name: "Editor",
    badgeColor: "bg-slate-100 dark:bg-slate-800",
    textColor: "text-slate-700 dark:text-slate-300",
    borderColor: "border-slate-200 dark:border-slate-700",
    description:
      "Core operational role. Can create, edit, and publish engineering workflows and run evaluations. Cannot invite new members or manage billing.",
  },
  {
    name: "Reviewer",
    badgeColor: "bg-indigo-50 dark:bg-indigo-950",
    textColor: "text-indigo-700 dark:text-indigo-300",
    borderColor: "border-indigo-200 dark:border-indigo-800",
    description:
      "Quality control. Can view all operational states and holds the authority to approve or reject critical workflow transitions. Cannot author new logic.",
  },
  {
    name: "Operator",
    badgeColor: "bg-slate-50 dark:bg-slate-800",
    textColor: "text-slate-600 dark:text-slate-400",
    borderColor: "border-slate-200 dark:border-slate-700",
    description:
      "Execution focus. Permitted to manually trigger predefined, approved workflows and monitor active deployment logs. Cannot alter workflow definitions.",
  },
  {
    name: "Viewer",
    badgeColor: "bg-white dark:bg-slate-900",
    textColor: "text-slate-600 dark:text-slate-400",
    borderColor: "border-slate-200 dark:border-slate-700",
    description:
      "Read-only visibility. Can access dashboard metrics, audit logs, and workflow status pages for monitoring purposes only. No execution rights.",
  },
];
