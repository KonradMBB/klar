Make a destination directory an exact copy of a source directory, and report what was done.

`sync_dirs(root)`: `root` is a directory path. The source is `root/src`, the destination is `root/dst`. Both may contain nested subdirectories. Only regular files matter; compare files by their exact content (bytes).
- If `root/src` does not exist, return error `NO_SOURCE` and change nothing.
- If `root/dst` does not exist, create it.
- For every file in the source, with relative path `p` (using `/` as separator):
  - missing in the destination → copy it (create directories as needed): action `copy`;
  - present with different content → overwrite it: action `update`;
  - present with the same content → nothing.
- For every file in the destination whose relative path does not exist in the source → delete it: action `delete`. Then remove every directory inside `root/dst` that is empty at that point, including directories that were already empty before the sync (but not `root/dst` itself). Empty directories in the source are not copied.
- A path can be a directory on one side and a file on the other (e.g. `src/n.txt` is a file, but `dst/n.txt` is a directory with files inside). The destination side gives way: its files are deleted as above (action `delete` for each), the leftover directory or file is removed, and then the source file is copied (action `copy`).
- Files and directories outside `root/src` and `root/dst` must not be touched.

Return the actions as a list of `{ "action": "copy" | "update" | "delete", "path": string }` sorted by path (plain character order).
