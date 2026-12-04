Summarize error counts from log files on disk.

`summarize_logs(root)`: `root` is the path of a directory. Read the log files in `root/logs`: every regular file directly in that directory whose name ends with `.log` (not in subdirectories). Process the files in order of their names (plain character order) and their lines in order.
- If `root/logs` does not exist, return error `NO_LOGS` and write nothing.
- Lines are separated by `\n`; a trailing `\r` is removed. Empty lines are ignored.
- A valid line is `YYYY-MM-DDTHH:MM:SS LEVEL message`: a timestamp of exactly that shape (digits in the digit places; the values are not checked), one space, a level that is exactly `INFO`, `WARN` or `ERROR`, then either the end of the line or one space followed by any message. Any other non-empty line is skipped and counted as skipped.
- Count `ERROR` lines per hour; the hour is the first 13 characters of the timestamp (`YYYY-MM-DDTHH`).

Write the file `root/report.txt` (replace it if it exists): one line `HOUR COUNT` per hour that has errors, sorted by hour, then a last line `skipped N`. Every line ends with `\n`.

Return `{ "hours": integer, "errors": integer, "skipped": integer }`: the number of hours with errors, the total number of ERROR lines and the number of skipped lines.
