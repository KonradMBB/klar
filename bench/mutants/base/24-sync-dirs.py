import os
import shutil


def _files(base):
    out = {}
    for d, _, names in os.walk(base):
        for n in names:
            p = os.path.join(d, n)
            out[os.path.relpath(p, base).replace(os.sep, "/")] = p
    return out


def _read(p):
    with open(p, "rb") as f:
        return f.read()


def sync_dirs(root):
    src, dst = os.path.join(root, "src"), os.path.join(root, "dst")
    if not os.path.isdir(src):
        return {"ok": False, "error": "NO_SOURCE"}
    os.makedirs(dst, exist_ok=True)
    s, d = _files(src), _files(dst)
    actions = []
    for rel in d:
        if rel not in s:
            os.remove(d[rel])
            actions.append({"action": "delete", "path": rel})
    for rel, path in s.items():
        target = os.path.join(dst, *rel.split("/"))
        if rel in d and _read(path) == _read(target):
            continue
        # a directory may stand where a file must go (its files were deleted above)
        if os.path.isdir(target):
            shutil.rmtree(target)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        shutil.copyfile(path, target)
        actions.append({"action": "update" if rel in d else "copy", "path": rel})
    for dirpath, _, _ in sorted(os.walk(dst), key=lambda x: -len(x[0])):
        if dirpath != dst and not os.listdir(dirpath):
            os.rmdir(dirpath)
    return {"ok": True, "value": sorted(actions, key=lambda a: a["path"])}
