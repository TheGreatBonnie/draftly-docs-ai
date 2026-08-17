"use client";

import { Search, UserPlus, ChevronLeft, ChevronRight, MoreVertical } from "lucide-react";
import { members, roleBadgeColors, type MemberRole } from "./data";

function RoleBadge({ role }: { role: MemberRole }) {
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${roleBadgeColors[role]}`}>
      {role}
    </span>
  );
}

function MemberRow({ member }: { member: (typeof members)[number] }) {
  const isPending = member.status === "pending";

  return (
    <tr className="group transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <div className={`flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 font-bold text-[12px] dark:border-slate-700 ${member.avatarColor}`}>
            {member.initials}
          </div>
          <div>
            <div className="font-medium text-slate-900 dark:text-slate-100">{member.name}</div>
            <div className="text-[11px] text-slate-500">{member.email}</div>
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <RoleBadge role={member.role} />
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5">
          <div className={`h-2 w-2 rounded-full ${isPending ? "bg-amber-500" : "bg-emerald-500"}`} />
          <span className={isPending ? "text-slate-500" : ""}>{isPending ? "Pending" : "Active"}</span>
        </div>
      </td>
      <td className="px-4 py-3 text-right">
        <span className={`font-mono text-xs ${member.lastActive === "Never" ? "text-slate-400" : "text-slate-500"}`}>
          {member.lastActive}
        </span>
      </td>
      <td className="px-4 py-3 text-right">
        <button className="text-slate-400 opacity-0 transition-opacity hover:text-slate-700 group-hover:opacity-100 dark:hover:text-slate-300">
          <MoreVertical className="h-5 w-5" />
        </button>
      </td>
    </tr>
  );
}

export function MembersTable() {
  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white xl:col-span-2 dark:border-slate-700 dark:bg-slate-900">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-800">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
          <input
            className="w-full rounded border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            placeholder="Search members..."
            type="text"
          />
        </div>
        <button className="flex shrink-0 items-center gap-2 rounded bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-blue-700">
          <UserPlus className="h-4 w-4" /> Invite Member
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Last Active</th>
              <th className="w-10 px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {members.map((m) => (
              <MemberRow key={m.id} member={m} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800">
        <span>Showing 1 to 5 of 12 members</span>
        <div className="flex gap-2">
          <button className="rounded border border-slate-200 bg-white p-1 opacity-50 dark:border-slate-700 dark:bg-slate-900" disabled>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button className="rounded border border-slate-200 bg-white p-1 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
