export type Tone = "green" | "blue" | "amber" | "purple" | "red" | "slate";

export function toneClasses(tone: Tone) {
  return {
    green: {
      soft: "bg-emerald-50 dark:bg-emerald-950/60",
      text: "text-emerald-600 dark:text-emerald-400",
      border: "border-emerald-100 dark:border-emerald-900",
      surface: "bg-emerald-50/50 dark:bg-emerald-950/20",
    },
    blue: {
      soft: "bg-blue-50 dark:bg-blue-950/60",
      text: "text-blue-600 dark:text-blue-400",
      border: "border-blue-100 dark:border-blue-900",
      surface: "bg-blue-50/50 dark:bg-blue-950/20",
    },
    amber: {
      soft: "bg-amber-50 dark:bg-amber-950/60",
      text: "text-amber-600 dark:text-amber-400",
      border: "border-amber-100 dark:border-amber-900",
      surface: "bg-amber-50/50 dark:bg-amber-950/20",
    },
    purple: {
      soft: "bg-purple-50 dark:bg-purple-950/60",
      text: "text-purple-600 dark:text-purple-400",
      border: "border-purple-100 dark:border-purple-900",
      surface: "bg-purple-50/50 dark:bg-purple-950/20",
    },
    red: {
      soft: "bg-red-50 dark:bg-red-950/60",
      text: "text-red-600 dark:text-red-400",
      border: "border-red-100 dark:border-red-900",
      surface: "bg-red-50/50 dark:bg-red-950/20",
    },
    slate: {
      soft: "bg-slate-100 dark:bg-slate-800",
      text: "text-slate-600 dark:text-slate-400",
      border: "border-slate-200 dark:border-slate-700",
      surface: "bg-slate-50 dark:bg-slate-900",
    },
  }[tone];
}

export function barClass(tone: Tone) {
  return {
    green: "bg-emerald-500",
    blue: "bg-blue-500",
    amber: "bg-amber-500",
    purple: "bg-purple-500",
    red: "bg-red-500",
    slate: "bg-slate-400",
  }[tone];
}

export function dotClass(tone: Tone) {
  return {
    green: "bg-emerald-500",
    blue: "bg-blue-500",
    amber: "bg-amber-500",
    purple: "bg-purple-500",
    red: "bg-red-500",
    slate: "bg-slate-300",
  }[tone];
}

export function badgeClass(tone: Tone) {
  return {
    green:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    blue: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    purple:
      "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
    red: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  }[tone];
}
