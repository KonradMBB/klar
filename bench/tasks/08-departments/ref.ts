type Employee = { name: string; department: string; salary: number };
type DepartmentStats = { department: string; headcount: number; total_salary: number; top_earner: string };

export function departmentSummary(employees: readonly Employee[]): DepartmentStats[] {
  const groups = new Map<string, Employee[]>();
  for (const e of employees) {
    const g = groups.get(e.department) ?? [];
    g.push(e);
    groups.set(e.department, g);
  }
  const depts = [...groups.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return depts.map((department) => {
    const members = groups.get(department) ?? [];
    let top = members[0]!;
    for (const m of members) {
      if (m.salary > top.salary || (m.salary === top.salary && m.name < top.name)) top = m;
    }
    return { department, headcount: members.length, total_salary: members.reduce((s, m) => s + m.salary, 0), top_earner: top.name };
  });
}
