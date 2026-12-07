import base64
import os
import re
from pathlib import Path
from urllib.parse import unquote, urlsplit

from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent
APP_MODE = os.getenv("APP_MODE")
if APP_MODE not in ("offline", "cloud"):
    raise ImproperlyConfigured("Select APP_MODE=cloud or offline")
CLOUD = APP_MODE == "cloud"
SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]
if len(SECRET_KEY) < 50:
    raise ImproperlyConfigured("Persist a generated secret of at least 50 characters.")
DEBUG = False
ALLOWED_HOSTS = os.getenv(
    "DJANGO_ALLOWED_HOSTS", "" if CLOUD else "localhost,127.0.0.1"
).split(",")
CSRF_TRUSTED_ORIGINS = list(
    filter(None, os.getenv("DJANGO_CSRF_TRUSTED_ORIGINS", "").split(","))
)
if CLOUD and (
    not all(ALLOWED_HOSTS)
    or any("*" in x for x in ALLOWED_HOSTS + CSRF_TRUSTED_ORIGINS)
    or any(not x.startswith("https://") for x in CSRF_TRUSTED_ORIGINS)
):
    raise ImproperlyConfigured("Configure specific public hosts and origins.")
if CLOUD:
    db = urlsplit(os.environ["DATABASE_URL"])
    if (
        db.scheme not in ("postgresql", "postgres")
        or not db.hostname
        or not db.path.strip("/")
    ):
        raise ImproperlyConfigured("A PostgreSQL connection URL is required.")
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": unquote(db.path[1:]),
            "HOST": db.hostname,
            "PORT": db.port or 5432,
            "USER": unquote(db.username or ""),
            "PASSWORD": unquote(db.password or ""),
            "CONN_MAX_AGE": 30,
            "CONN_HEALTH_CHECKS": True,
            "OPTIONS": {
                "connect_timeout": 5,
                "sslmode": "verify-full",
                "sslrootcert": os.getenv("PGSSLROOTCERT", "system"),
                "options": "-c search_path=welth",
            },
        }
    }
else:
    path = Path(os.environ["SQLITE_PATH"]).resolve()
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": path,
            "OPTIONS": {
                "timeout": 8,
                "transaction_mode": "IMMEDIATE",
                "init_command": "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;",
            },
            "TEST": {"NAME": str(path) + ".test"},
        }
    }

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "rest_framework",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "config.common.PrivateResponses",
]
ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
    }
]
TIME_ZONE = os.getenv("APP_TIME_ZONE", "Asia/Kolkata")
USE_TZ = True
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = CLOUD
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = CSRF_COOKIE_SAMESITE = "Lax"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https") if CLOUD else None
SECURE_SSL_REDIRECT = CLOUD
SECURE_HSTS_SECONDS = 31536000 if CLOUD else 0
SECURE_HSTS_INCLUDE_SUBDOMAINS = SECURE_HSTS_PRELOAD = CLOUD
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "finance.clerk.ClerkAuthentication"
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "EXCEPTION_HANDLER": "config.common.errors",
    "NUM_PROXIES": 0,
}
INSTALLED_APPS += ["django.contrib.auth", "finance"]
MIDDLEWARE.insert(3, "django.contrib.auth.middleware.AuthenticationMiddleware")
AUTH_USER_MODEL = "finance.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation." + validator}
    for validator in (
        "UserAttributeSimilarityValidator",
        "MinimumLengthValidator",
        "CommonPasswordValidator",
        "NumericPasswordValidator",
    )
]
PASSWORD_RESET_TIMEOUT = 3600
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"] = {
    "auth": "30/hour",
    "finance": "120/hour",
    "transactions": "10/hour",
    "scan": "10/hour",
    "payment": "10/hour",
}
CSRF_FAILURE_VIEW = "config.common.csrf_failed"
ENABLE_ADMIN = os.getenv("ENABLE_ADMIN") == "1"
INSTALLED_APPS += [
    "django.contrib.admin",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]
MIDDLEWARE += [
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")
TEMPLATES[0]["OPTIONS"] = {
    "context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]
}
STATIC_ROOT = BASE_DIR / "staticfiles"
STATIC_URL = "/api/v1/admin-static/"
CLERK_ISSUER = os.getenv("CLERK_ISSUER", "").rstrip("/")
if not CLERK_ISSUER:
    key = os.getenv("CLERK_PUBLISHABLE_KEY") or os.getenv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY")
    if key:
        try:
            _, mode, encoded = key.split("_", 2)
            hostname = base64.urlsafe_b64decode(encoded + "===").decode("ascii")
            if not key.startswith("pk_") or mode not in ("live", "test") or not re.fullmatch(r"(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}\$", hostname):
                raise ValueError
            CLERK_ISSUER = "https://" + hostname[:-1]
        except (ValueError, UnicodeError):
            raise ImproperlyConfigured("Invalid Clerk publishable key.") from None
CLERK_SECRET_KEY = os.getenv("CLERK_SECRET_KEY", "")
CLERK_AUTHORIZED_PARTIES = tuple(CSRF_TRUSTED_ORIGINS)
CLERK_JWKS_URL = os.getenv("CLERK_JWKS_URL", "")
if CLERK_JWKS_URL:
    jwks = urlsplit(CLERK_JWKS_URL)
    if (
        jwks.scheme != "https"
        or not jwks.hostname
        or jwks.username is not None
        or jwks.password is not None
        or jwks.query
        or jwks.fragment
        or f"{jwks.scheme}://{jwks.netloc}" not in CLERK_AUTHORIZED_PARTIES
        or jwks.path != "/__clerk/.well-known/jwks.json"
    ):
        raise ImproperlyConfigured("CLERK_JWKS_URL must use the Clerk proxy on a trusted frontend origin.")
if CLERK_ISSUER:
    issuer = urlsplit(CLERK_ISSUER)
    if issuer.scheme != "https" or not issuer.hostname or issuer.username or issuer.password or issuer.path or issuer.query or issuer.fragment:
        raise ImproperlyConfigured("CLERK_ISSUER must be the HTTPS origin of the Clerk instance.")
if CLOUD:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.db.DatabaseCache",
            "LOCATION": "finance_throttlecache",
        }
    }
if os.getenv("TRUST_GATEWAY") == "1":
    REST_FRAMEWORK["NUM_PROXIES"] = 1
DATA_UPLOAD_MAX_MEMORY_SIZE = 6 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 1024 * 1024
FILE_UPLOAD_PERMISSIONS = 0o600
