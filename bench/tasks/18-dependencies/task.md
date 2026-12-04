Plan a project from tasks with durations and dependencies. Split the code into two modules: `graph` (ordering and cycle detection) and `schedule` (the public function).

`plan(tasks)`: each task is `{ "id": string, "duration": integer, "deps": [string] }`; a task can start only when all its dependencies have finished. A dependency may be listed more than once.

Errors, checked in this order over the whole input:
1. `DUPLICATE_TASK`: two tasks with the same id;
2. `INVALID_DURATION`: a duration below 0;
3. `UNKNOWN_DEPENDENCY`: a dependency that is not a task id;
4. `CYCLE`: the dependencies contain a cycle (a task depending on itself counts).

On success return `{ "order": [...], "start": {...}, "total": integer, "critical_path": [...] }`:
- `order`: all task ids in an order where every task comes after its dependencies; when several tasks are available, take the smallest id first (plain character order).
- `start`: maps each id to its earliest start time: 0 without dependencies, otherwise the latest finish (start + duration) of its dependencies.
- `total`: the latest finish of all tasks (0 for an empty input).
- `critical_path`: start from the task with the latest finish (ties: smallest id) and repeatedly step to its dependency with the latest finish (ties: smallest id) until a task without dependencies; return the ids from the first task to the last. Empty list for an empty input.
