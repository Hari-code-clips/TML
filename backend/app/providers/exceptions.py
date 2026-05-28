"""Provider exception hierarchy."""


class ProviderUnavailable(Exception):
    """Raised when a provider is down, misconfigured, or unreachable."""


class ProviderRateLimited(ProviderUnavailable):
    """Raised when a provider returns a rate-limit / quota exceeded response."""
