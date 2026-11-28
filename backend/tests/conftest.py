import os

# Settings are read at import time, so set these before the app is imported.
os.environ.setdefault("JWT_SECRET", "test-secret-that-is-at-least-32-characters")
os.environ.setdefault("COOKIE_SECURE", "false")
