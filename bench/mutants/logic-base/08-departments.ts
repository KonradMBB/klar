import fc from "fast-check";

type Employee = { name: string; department: string; salary: number };
type DepartmentStats = {
  department: string;
  headcount: number;
  total_salary: number;
  top_earner: string;
};
type Group = { headcount: number; total_salary: number; top: Employee };

function compareText(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

function compareDepartments(a: DepartmentStats, b: DepartmentStats): number {
  return compareText(a.department, b.department);
}

// Equal salaries go to the name that sorts first, as the task's tie rule requires.
function isBetterEarner(candidate: Employee, current: Employee): boolean {
  if (candidate.salary !== current.salary) {
    return candidate.salary > current.salary;
  }
  return compareText(candidate.name, current.name) < 0;
}

function addEmployee(group: Group | undefined, employee: Employee): Group {
  if (group === undefined) {
    return { headcount: 1, total_salary: employee.salary, top: employee };
  }
  return {
    headcount: group.headcount + 1,
    total_salary: group.total_salary + employee.salary,
    top: isBetterEarner(employee, group.top) ? employee : group.top,
  };
}

function employeeArb(): fc.Arbitrary<Employee> {
  return fc.record({
    name: fc.string({ maxLength: 4 }),
    department: fc.constantFrom("HR", "IT", "Ops", "ops"),
    salary: fc.integer({ min: 0, max: 10_000 }),
  });
}

function employeeList(): fc.Arbitrary<Employee[]> {
  return fc.array(employeeArb(), { maxLength: 30 });
}

// Independent, slower recomputation of one department's totals.
function matchesSlowTotals(employees: readonly Employee[], stats: DepartmentStats): boolean {
  let headcount = 0;
  let total = 0;
  for (const employee of employees) {
    if (employee.department === stats.department) {
      headcount += 1;
      total += employee.salary;
    }
  }
  return headcount === stats.headcount && total === stats.total_salary;
}

// Independent recomputation of the top earner: highest salary, then first name in plain order.
function isSlowTopEarner(employees: readonly Employee[], stats: DepartmentStats): boolean {
  let best: Employee | null = null;
  for (const employee of employees) {
    if (employee.department !== stats.department) {
      continue;
    }
    if (best === null || employee.salary > best.salary) {
      best = employee;
    } else if (employee.salary === best.salary && employee.name < best.name) {
      best = employee;
    }
  }
  return best !== null && best.name === stats.top_earner;
}

/** Returns one summary per department, sorted by department name. */
export function departmentSummary(employees: readonly Employee[]): DepartmentStats[] {
  const groups = new Map<string, Group>();
  for (const employee of employees) {
    groups.set(employee.department, addEmployee(groups.get(employee.department), employee));
  }
  const stats: DepartmentStats[] = [];
  for (const [department, group] of groups) {
    stats.push({
      department,
      headcount: group.headcount,
      total_salary: group.total_salary,
      top_earner: group.top.name,
    });
  }
  return stats.sort(compareDepartments);
}

export function prop_headcountsSumToInputSize(): void {
  fc.assert(
    fc.property(employeeList(), (employees: Employee[]): boolean => {
      let total = 0;
      for (const item of departmentSummary(employees)) {
        total += item.headcount;
      }
      return total === employees.length;
    }),
  );
}

export function prop_departmentsStrictlyAscending(): void {
  fc.assert(
    fc.property(employeeList(), (employees: Employee[]): boolean => {
      const stats = departmentSummary(employees);
      for (let i = 1; i < stats.length; i += 1) {
        if (compareDepartments(stats[i - 1], stats[i]) >= 0) {
          return false;
        }
      }
      return true;
    }),
  );
}

export function prop_totalsMatchSlowSum(): void {
  fc.assert(
    fc.property(employeeList(), (employees: Employee[]): boolean => {
      for (const item of departmentSummary(employees)) {
        if (!matchesSlowTotals(employees, item)) {
          return false;
        }
      }
      return true;
    }),
  );
}

export function prop_topEarnerMatchesSlowRule(): void {
  fc.assert(
    fc.property(employeeList(), (employees: Employee[]): boolean => {
      for (const item of departmentSummary(employees)) {
        if (!isSlowTopEarner(employees, item)) {
          return false;
        }
      }
      return true;
    }),
  );
}
