"""Authenticate Clerk session tokens and map verified subjects to finance owners."""

from functools import lru_cache
import logging
import re
from urllib.error import HTTPError

import jwt
import requests
from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import (
    APIException,
    AuthenticationFailed,
    PermissionDenied,
)

from .models import User

logger = logging.getLogger(__name__)

# Clerk's session-token category (jwtCategories in the pinned Clerk backend SDK).
CLERK_SESSION_CATEGORY = "cl_B7d4PD111AAA"


class ClerkUnavailable(APIException):
    status_code = 503
    default_code = "clerk_unavailable"
    default_detail = "Sign-in is temporarily unavailable."


class IdentityConflict(APIException):
    status_code = 409
    default_code = "identity_conflict"
    default_detail = "This identity needs to be linked by the installation operator."


@lru_cache(maxsize=4)
def signing_keys(secret_key, proxy_url):
    if proxy_url:
        return jwt.PyJWKClient(proxy_url, timeout=5)
    # App-origin proxy deployments may not have a reachable issuer hostname.
    # The instance's Backend API serves its signing keys independently of DNS.
    return jwt.PyJWKClient(
        "https://api.clerk.com/v1/jwks",
        headers={"Authorization": "Bearer " + secret_key},
        timeout=5,
    )


def valid_subject(value):
    return isinstance(value, str) and re.fullmatch(r"user_[A-Za-z0-9]{1,240}", value)


def verified_subject(token):
    issuer = settings.CLERK_ISSUER
    proxy_url = settings.CLERK_JWKS_URL
    if (
        not issuer
        or not settings.CLERK_AUTHORIZED_PARTIES
        or not settings.CLERK_SECRET_KEY
    ):
        logger.warning("Clerk verification is missing required settings: issuer=%s origins=%s secret=%s",
                       bool(issuer), bool(settings.CLERK_AUTHORIZED_PARTIES), bool(settings.CLERK_SECRET_KEY))
        raise ClerkUnavailable()
    try:
        header = jwt.get_unverified_header(token)
        if (
            header.get("alg") != "RS256"
            or header.get("typ", "JWT") != "JWT"
            or header.get("cat") != CLERK_SESSION_CATEGORY
        ):
            raise AuthenticationFailed("Expected a Clerk session token.")
        key = signing_keys(settings.CLERK_SECRET_KEY, proxy_url).get_signing_key_from_jwt(token).key
        # Clerk may issue session tokens from the explicitly configured frontend proxy.
        issuers = [issuer]
        if proxy_url:
            issuers.append(proxy_url.removesuffix("/.well-known/jwks.json"))
        claims = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            issuer=issuers,
            leeway=5,
            options={"require": ["sub", "sid", "azp", "iat", "nbf", "exp"]},
        )
    except jwt.PyJWKClientConnectionError as exc:
        upstream = exc.__cause__
        if isinstance(upstream, HTTPError):
            logger.warning("Clerk signing key request failed: HTTP %s", upstream.code)
        else:
            logger.warning("Clerk signing key request failed: %s", type(upstream).__name__)
        raise ClerkUnavailable() from None
    except (jwt.PyJWTError, ValueError, TypeError) as exc:
        logger.warning("Clerk session validation failed: %s", type(exc).__name__)
        raise AuthenticationFailed("Invalid or expired Clerk session.") from None
    if (
        not valid_subject(claims["sub"])
        or not isinstance(claims["sid"], str)
        or not claims["sid"].startswith("sess_")
        or claims["azp"] not in settings.CLERK_AUTHORIZED_PARTIES
        or claims.get("sts", "active") != "active"
    ):
        logger.warning(
            "Clerk session claims rejected: subject=%s session=%s origin=%s active=%s",
            bool(valid_subject(claims["sub"])),
            isinstance(claims["sid"], str) and claims["sid"].startswith("sess_"),
            claims["azp"] in settings.CLERK_AUTHORIZED_PARTIES,
            claims.get("sts", "active") == "active",
        )
        raise AuthenticationFailed("Invalid Clerk session.")
    return claims["sub"]


def fetch_profile(subject):
    if not valid_subject(subject):
        raise AuthenticationFailed("Invalid Clerk identity.")
    if not settings.CLERK_SECRET_KEY:
        raise ClerkUnavailable()
    try:
        response = requests.get(
            f"https://api.clerk.com/v1/users/{subject}",
            headers={"Authorization": "Bearer " + settings.CLERK_SECRET_KEY},
            timeout=(3, 6),
            allow_redirects=False,
        )
        if response.status_code == 404:
            logger.warning("Clerk profile request could not find the verified session user")
            raise PermissionDenied("This Clerk account is unavailable.")
        if response.status_code != 200:
            logger.warning("Clerk profile request failed: HTTP %s", response.status_code)
            raise ClerkUnavailable()
        data = response.json()
        if data["id"] != subject or data.get("banned") or data.get("locked"):
            logger.warning("Clerk profile is unavailable for the verified session")
            raise PermissionDenied("This Clerk account is unavailable.")
        primary = next(
            (
                entry
                for entry in data["email_addresses"]
                if entry["id"] == data["primary_email_address_id"]
            ),
            None,
        )
        if (
            not primary
            or (primary.get("verification") or {}).get("status") != "verified"
        ):
            logger.warning("Clerk profile has no verified primary email")
            raise PermissionDenied(
                "Verify your primary email address in your Clerk profile."
            )
        email = primary["email_address"].strip().casefold()
        validate_email(email)
        if len(email) > 254:
            raise PermissionDenied("The verified email is too long.")
        name = " ".join(filter(None, [data.get("first_name"), data.get("last_name")]))
        return {
            "email": email,
            "name": name[:255],
            "image_url": data.get("image_url") or "",
        }
    except (
        requests.RequestException,
        ValueError,
        TypeError,
        KeyError,
        AttributeError,
        ValidationError,
    ) as exc:
        logger.warning("Clerk profile could not be loaded: %s", type(exc).__name__)
        raise ClerkUnavailable() from None


def owner_for(subject):
    # Profile freshness is independent of token verification, which runs on every request.
    cache_key = f"clerk-profile:{subject}"
    user = User.objects.filter(clerk_id=subject).first()
    if user and not user.is_active:
        raise PermissionDenied("This account is disabled.")
    if user and cache.get(cache_key):
        return user
    profile = fetch_profile(subject)
    try:
        with transaction.atomic():
            user, created = User.objects.select_for_update().get_or_create(
                clerk_id=subject, defaults={**profile, "password": make_password(None)}
            )
            if not user.is_active:
                raise PermissionDenied("This account is disabled.")
            if not created:
                changed = [
                    field
                    for field, value in profile.items()
                    if getattr(user, field) != value
                ]
                for field in changed:
                    setattr(user, field, profile[field])
                if changed:
                    user.updated_at = timezone.now()
                    user.save(update_fields=[*changed, "updated_at"])
    except IntegrityError:
        logger.warning("Clerk finance owner could not be saved", exc_info=False)
        # An equal email on another owner is insufficient evidence to claim their ledger.
        raise IdentityConflict() from None
    cache.set(cache_key, True, timeout=60)
    return user


class ClerkAuthentication(BaseAuthentication):
    def authenticate_header(self, request):
        return "Bearer"

    def authenticate(self, request):
        header = get_authorization_header(request)
        if not header:
            return None
        parts = header.split()
        if len(parts) != 2 or parts[0].lower() != b"bearer" or len(parts[1]) > 16384:
            raise AuthenticationFailed("Expected a Clerk session bearer token.")
        return owner_for(verified_subject(parts[1])), None
