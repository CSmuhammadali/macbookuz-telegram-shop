from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle


def _identity(request) -> str | None:
    user = getattr(request, "user", None)
    if not user or not user.is_authenticated:
        return None
    # Customers and staff have independent primary keys; keep their buckets apart.
    return f"{type(user).__name__.lower()}:{user.pk}"


class PrincipalRateThrottle(UserRateThrottle):
    def get_cache_key(self, request, view):
        ident = _identity(request) or self.get_ident(request)
        return self.cache_format % {"scope": self.scope, "ident": ident}


class PrincipalScopedRateThrottle(ScopedRateThrottle):
    def get_cache_key(self, request, view):
        ident = _identity(request) or self.get_ident(request)
        return self.cache_format % {"scope": self.scope, "ident": ident}
