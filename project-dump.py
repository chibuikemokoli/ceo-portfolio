#!/usr/bin/env python3
"""
project_dump.py

Walks a project folder and writes a single .txt file containing:
  1. The file/folder structure (tree view)
  2. The full text content of every text file

Usage (run from your project's root folder, or pass a path):
    python project_dump.py
    python project_dump.py path/to/project
    python project_dump.py . -o my_dump.txt --max-kb 500

No third-party packages needed.
"""

import argparse
import os
import sys
from datetime import datetime

# Folders that are never useful to dump
IGNORE_DIRS = {
    ".git", ".github_cache", "node_modules", ".vercel", ".next", ".nuxt",
    ".svelte-kit", ".astro", "dist", "build", "out", "coverage",
    "__pycache__", ".venv", "venv", "env", ".idea", ".vscode", ".cache",
}

# Files to skip by exact name (lock files are huge and rarely useful)
IGNORE_FILES = {
    ".DS_Store", "Thumbs.db", "package-lock.json", "yarn.lock",
    "pnpm-lock.yaml", "bun.lockb",
}

# Extensions treated as binary / not worth reading
BINARY_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico", ".bmp", ".tiff",
    ".pdf", ".zip", ".tar", ".gz", ".rar", ".7z",
    ".woff", ".woff2", ".ttf", ".otf", ".eot",
    ".mp3", ".mp4", ".mov", ".avi", ".webm", ".wav",
    ".exe", ".dll", ".so", ".dylib", ".bin", ".pyc",
    ".psd", ".ai", ".sketch", ".fig",
}


def is_binary(path):
    """Heuristic: a null byte in the first 4 KB means binary."""
    try:
        with open(path, "rb") as f:
            return b"\x00" in f.read(4096)
    except OSError:
        return True


def build_tree(root, out_name):
    """Return (tree_lines, list_of_file_paths) for the project."""
    lines = [os.path.basename(os.path.abspath(root)) + "/"]
    files = []

    def walk(directory, prefix):
        try:
            entries = sorted(
                os.listdir(directory),
                key=lambda n: (not os.path.isdir(os.path.join(directory, n)), n.lower()),
            )
        except OSError:
            return

        entries = [
            e for e in entries
            if not (os.path.isdir(os.path.join(directory, e)) and e in IGNORE_DIRS)
            and e not in IGNORE_FILES
            and e != out_name
        ]

        for i, name in enumerate(entries):
            full = os.path.join(directory, name)
            last = i == len(entries) - 1
            connector = "└── " if last else "├── "
            if os.path.isdir(full):
                lines.append(f"{prefix}{connector}{name}/")
                walk(full, prefix + ("    " if last else "│   "))
            else:
                lines.append(f"{prefix}{connector}{name}")
                files.append(full)

    walk(root, "")
    return lines, files


def main():
    parser = argparse.ArgumentParser(description="Dump project structure and text content to a .txt file.")
    parser.add_argument("path", nargs="?", default=".", help="Project folder (default: current folder)")
    parser.add_argument("-o", "--output", default="project_dump.txt", help="Output file name")
    parser.add_argument("--max-kb", type=int, default=1000,
                        help="Skip text files larger than this many KB (default: 1000)")
    args = parser.parse_args()

    root = os.path.abspath(args.path)
    if not os.path.isdir(root):
        sys.exit(f"Error: '{root}' is not a folder.")

    out_path = os.path.join(root, args.output)
    tree_lines, files = build_tree(root, args.output)

    included, skipped = 0, []

    with open(out_path, "w", encoding="utf-8") as out:
        out.write(f"PROJECT DUMP: {root}\n")
        out.write(f"Generated: {datetime.now():%Y-%m-%d %H:%M:%S}\n")
        out.write("=" * 80 + "\n\n")

        out.write("FILE STRUCTURE\n")
        out.write("-" * 80 + "\n")
        out.write("\n".join(tree_lines) + "\n\n")

        out.write("=" * 80 + "\n")
        out.write("FILE CONTENTS\n")
        out.write("=" * 80 + "\n\n")

        for path in files:
            rel = os.path.relpath(path, root).replace(os.sep, "/")
            ext = os.path.splitext(path)[1].lower()

            if ext in BINARY_EXTENSIONS or is_binary(path):
                skipped.append((rel, "binary"))
                continue
            if os.path.getsize(path) > args.max_kb * 1024:
                skipped.append((rel, f"larger than {args.max_kb} KB"))
                continue

            try:
                with open(path, "r", encoding="utf-8", errors="replace") as f:
                    content = f.read()
            except OSError as e:
                skipped.append((rel, f"unreadable ({e})"))
                continue

            out.write("#" * 80 + "\n")
            out.write(f"# FILE: {rel}\n")
            out.write("#" * 80 + "\n")
            out.write(content)
            if not content.endswith("\n"):
                out.write("\n")
            out.write("\n\n")
            included += 1

        if skipped:
            out.write("=" * 80 + "\n")
            out.write("SKIPPED FILES\n")
            out.write("=" * 80 + "\n")
            for rel, reason in skipped:
                out.write(f"{rel}  [{reason}]\n")

    print(f"Done. {included} files written, {len(skipped)} skipped.")
    print(f"Output: {out_path}")


if __name__ == "__main__":
    main()