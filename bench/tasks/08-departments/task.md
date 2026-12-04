Summarize employees by department.

Input: `employees`, a list of records `{ "name": string, "department": string, "salary": integer }`.

Return one record per department that appears in the input:
`{ "department": string, "headcount": integer, "total_salary": integer, "top_earner": string }`
- `headcount`: number of employees in the department;
- `total_salary`: sum of their salaries;
- `top_earner`: name of the employee with the highest salary in the department; if several share the highest salary, the name that comes first alphabetically (plain character order, so uppercase letters come before lowercase).

Sort the records by `department` ascending (plain character order). For an empty input return an empty list. Department names are compared exactly (case-sensitive).
