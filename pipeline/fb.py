"""Compatibility entry point for the public local app.

The old tool-enabled Claude CLI watcher belongs in a separate private workspace.
It is intentionally not part of the public ingestion path.
"""
from local_app import main

if __name__ == "__main__":
    main()
