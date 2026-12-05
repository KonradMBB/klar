import string
from typing import TypedDict

from hypothesis import given, assume, strategies as st


class Employee(TypedDict):
    name: str
    department: str
    salary: int


class DepartmentStats(TypedDict):
    department: str
    headcount: int
    total_salary: int
    top_earner: str


def _top_earner(members: list[Employee]) -> str:
    # Highest salary wins; on a tie, the alphabetically first name (plain character order).
    best = min(members, key=lambda member: (-member["salary"], member["name"]))
    return best["name"]


def department_summary(employees: list[Employee]) -> list[DepartmentStats]:
    """Return one summary record per department, sorted by department name."""
    groups: dict[str, list[Employee]] = {}
    for employee in employees:
        groups.setdefault(employee["department"], []).append(employee)
    result: list[DepartmentStats] = []
    for department in sorted(groups):
        members = groups[department]
        result.append(
            {
                "department": department,
                "headcount": len(members),
                "total_salary": sum(member["salary"] for member in members),
                "top_earner": _top_earner(members),
            }
        )
    return result


def _employees() -> st.SearchStrategy[list[Employee]]:
    employee = st.fixed_dictionaries(
        {
            "name": st.text(alphabet=string.ascii_letters, min_size=1, max_size=4),
            "department": st.sampled_from(["HR", "IT", "it", "Ops"]),
            "salary": st.integers(min_value=0, max_value=1_000),
        }
    )
    return st.lists(employee, max_size=30)


@given(_employees())
def prop_one_record_per_present_department(employees: list[Employee]) -> None:
    summary = department_summary(employees)
    present = sorted({employee["department"] for employee in employees})
    assert [row["department"] for row in summary] == present


@given(_employees())
def prop_headcount_and_total_add_up(employees: list[Employee]) -> None:
    summary = department_summary(employees)
    assert sum(row["headcount"] for row in summary) == len(employees)
    assert sum(row["total_salary"] for row in summary) == sum(e["salary"] for e in employees)


@given(_employees())
def prop_stats_match_direct_computation(employees: list[Employee]) -> None:
    for row in department_summary(employees):
        members = [e for e in employees if e["department"] == row["department"]]
        assert row["headcount"] == len(members)
        assert row["total_salary"] == sum(e["salary"] for e in members)


@given(_employees())
def prop_top_earner_has_max_salary_and_first_name(employees: list[Employee]) -> None:
    assume(employees)
    for row in department_summary(employees):
        members = [e for e in employees if e["department"] == row["department"]]
        top_salary = max(e["salary"] for e in members)
        tied_names = sorted(e["name"] for e in members if e["salary"] == top_salary)
        assert row["top_earner"] == tied_names[0]


@given(_employees())
def prop_independent_of_input_order(employees: list[Employee]) -> None:
    assert department_summary(list(reversed(employees))) == department_summary(employees)
