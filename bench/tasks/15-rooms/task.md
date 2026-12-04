Book meeting rooms for a year of 52 weeks. Split the code into two modules: `timeutil` (parsing and checking times) and `booking` (the public functions).

A request is `{ "id": string, "room": string, "day": string, "start": string, "end": string, "week": integer, "weekly": boolean }`.
- `day` is one of `Mon Tue Wed Thu Fri Sat Sun` exactly, otherwise `INVALID_DAY`.
- `start` and `end` are `HH:MM` with two digits each, hours 00–23 and minutes 00–59, minutes a multiple of 15; `end` may also be `24:00`, `start` may not. `start` must be earlier than `end`. Anything else is `INVALID_TIME`.
- `week` is an integer from 1 to 52, otherwise `INVALID_WEEK`.
- Check in this order: `INVALID_DAY`, `INVALID_TIME`, `INVALID_WEEK`.
- A one-off request (`weekly` false) occupies only its `week`. A weekly request occupies its week and every later week up to 52.

`book_all(requests)` processes the requests in order and returns one result per request, in the same order: `{ "id": string, "status": "booked" | "rejected", "reason": null | string, "conflict_with": null | string }`.
- An invalid request is rejected with its error as `reason`.
- A valid request conflicts with an already booked request when they use the same room and the same day, their times overlap (times are half-open: `10:00–11:00` and `11:00–12:00` do not overlap), and they share at least one week. A conflicting request is rejected with reason `CONFLICT` and `conflict_with` set to the id of the earliest booked request (in input order) it conflicts with.
- Otherwise it is booked (`reason` and `conflict_with` are null).

`room_schedule(requests, room, week)` runs the same booking and returns the booked requests that occupy `room` in `week`, as `{ "day": string, "start": string, "end": string, "id": string }`, sorted by day (Monday first) and then by start time.
