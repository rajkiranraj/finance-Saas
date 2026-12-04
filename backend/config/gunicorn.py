import os

bind = "0.0.0.0:8000"
workers = 2 if os.environ["APP_MODE"] == "cloud" else 1
timeout = 45
umask = 0o077
# The gateway caps request bodies and replaces forwarded headers.
accesslog = None
