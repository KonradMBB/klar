from typing import TypedDict


class Employee(TypedDict):
    name: str
    department: str
    salary: int


class DepartmentStats(TypedDict):
    department: str
    headcount: int
    total_salary: int
    top_earner: str


def _is_better_earner(candidate: Employee, current: DepartmentStats, top_salary: int) -> bool:
    # Higher salary wins; on a tie the alphabetically first name (plain character order) wins.
    if candidate["salary"] != top_salary:
        return candidate["salary"] > top_salary
    return candidate["name"] < current["top_earner"]


def department_summary(employees: list[Employee]) -> list[DepartmentStats]:
    """Return per-department headcount, total salary and top earner, sorted by department."""
    stats: dict[str, DepartmentStats] = {}
    top_salaries: dict[str, int] = {}
    for employee in employees:
        department = employee["department"]
        current = stats.get(department)
        if current is None:
            stats[department] = {
                "department": department,
                "headcount": 1,
                "total_salary": employee["salary"],
                "top_earner": employee["name"],
            }
            top_salaries[department] = employee["salary"]
            continue
        top_earner = current["top_earner"]
        if _is_better_earner(employee, current, top_salaries[department]):
            top_earner = employee["name"]
            top_salaries[department] = employee["salary"]
        stats[department] = {
            "department": department,
            "headcount": current["headcount"] + 1,
            "total_salary": current["total_salary"] + employee["salary"],
            "top_earner": top_earner,
        }
    return [stats[name] for name in sorted(stats)]
