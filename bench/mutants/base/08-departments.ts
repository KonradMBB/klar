type Employee = { name: string; department: string; salary: number };

type DepartmentStats = {
  department: string;
  headcount: number;
  total_salary: number;
  top_earner: string;
};

type Accumulator = {
  headcount: number;
  totalSalary: number;
  topEarner: string;
  topSalary: number;
};

function compareText(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

// Higher salary wins; on equal salary the alphabetically first name wins.
function isBetterEarner(employee: Employee, current: Accumulator): boolean {
  if (employee.salary !== current.topSalary) {
    return employee.salary > current.topSalary;
  }
  return compareText(employee.name, current.topEarner) < 0;
}

/** Returns one summary record per department, sorted by department name. */
export function departmentSummary(employees: readonly Employee[]): DepartmentStats[] {
  const groups = new Map<string, Accumulator>();
  for (const employee of employees) {
    const current = groups.get(employee.department);
    if (current === undefined) {
      groups.set(employee.department, {
        headcount: 1,
        totalSalary: employee.salary,
        topEarner: employee.name,
        topSalary: employee.salary,
      });
      continue;
    }
    const isBetter = isBetterEarner(employee, current);
    groups.set(employee.department, {
      headcount: current.headcount + 1,
      totalSalary: current.totalSalary + employee.salary,
      topEarner: isBetter ? employee.name : current.topEarner,
      topSalary: isBetter ? employee.salary : current.topSalary,
    });
  }
  const departments = [...groups.keys()].sort(compareText);
  const summary: DepartmentStats[] = [];
  for (const department of departments) {
    const stats = groups.get(department);
    if (stats === undefined) {
      continue;
    }
    summary.push({
      department,
      headcount: stats.headcount,
      total_salary: stats.totalSalary,
      top_earner: stats.topEarner,
    });
  }
  return summary;
}
