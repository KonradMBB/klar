def department_summary(employees):
    groups = {}
    for e in employees:
        groups.setdefault(e["department"], []).append(e)
    out = []
    for dept in sorted(groups):
        members = groups[dept]
        top = min(members, key=lambda e: (-e["salary"], e["name"]))
        out.append({"department": dept, "headcount": len(members),
                    "total_salary": sum(e["salary"] for e in members), "top_earner": top["name"]})
    return out
