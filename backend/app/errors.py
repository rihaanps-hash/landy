"""Readable error types for missing setup or missing Earth Engine data."""


class LandyError(Exception):
    """Base class for errors that are safe to show in the interface."""

    status_code = 400
    code = "landy_error"

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class EarthEngineSetupError(LandyError):
    status_code = 503
    code = "earth_engine_setup"


class DataUnavailableError(LandyError):
    status_code = 422
    code = "data_unavailable"


class InvalidAreaError(LandyError):
    status_code = 400
    code = "invalid_area"


class NotFoundError(LandyError):
    status_code = 404
    code = "not_found"


class UploadError(LandyError):
    status_code = 400
    code = "invalid_upload"
