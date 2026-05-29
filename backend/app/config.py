"""Application settings loaded from environment / .env file."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All configuration fields read from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file="../.env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # LLM providers
    gemini_api_key: str = ""
    gemini_maps_api_key: str = ""
    gemini_image_model: str = "gemini-2.5-flash-image"
    openai_api_key: str = ""

    # Provider routing
    provider_primary: str = "gemini-2.5-pro"
    provider_fallback: str = "gpt-5"
    provider_fallback_killswitch: bool = False
    provider_use_mocks: bool = True

    # Database
    database_url: str = "postgresql+asyncpg://tata:tata@localhost:5432/tata_concierge"
    langgraph_checkpoint_pg_url: str = "postgresql://tata:tata@localhost:5432/tata_concierge"

    # Application
    log_level: str = "INFO"
    auth_provider: str = "placeholder"
    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"
    environment: str = "development"

    # Phase F — Auth
    auth_jwt_secret: str = "dev-secret-do-not-use-in-production-change-me-now"
    admin_phone_numbers: str = "+91 90000 00000,+91 90000 00001"
    cors_origins: str = "http://localhost:3000"

    # Phase H — ElevenLabs TTS (kept as fallback only)
    elevenlabs_api_key: str = ""
    elevenlabs_voice_id: str = "21m00Tcm4TlvDq8ikWAM"  # Rachel voice

    # Sarvam — primary TTS, native Indian voices.
    sarvam_api_key: str = ""
    sarvam_voice: str = "anushka"
    sarvam_language: str = "en-IN"
    sarvam_model: str = "bulbul:v2"


settings = Settings()
