import { Shield } from "lucide-react";
import { roleDefinitions, roleBadgeColors, type MemberRole } from "./data";

function RoleBadge({ role }: { role: MemberRole }) {
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${roleBadgeColors[role]}`}>
      {role}
    </span>
  );
}

export function RoleDefinitions() {
  return (
    <aside className="h-fit rounded-lg border border-slate-200 bg-white p-4 shadow-sm xl:col-span-1 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-4 flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-700">
        <Shield className="h-4 w-4 text-slate-500" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Role Definitions</h2>
      </div>
      <ul className="flex flex-col gap-5">
        {roleDefinitions.map((r) => (
          <li key={r.name}>
            <div className="mb-1">
              <RoleBadge role={r.name} />
            </div>
            <p className="text-sm leading-relaxed text-slate-500">{r.description}</p>
          </li>
        ))}
      </ul>
    </aside>
  );
}
