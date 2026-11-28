from fastapi import HTTPException, UploadFile

_CHUNK = 1024 * 1024


async def read_upload(upload: UploadFile, max_bytes: int) -> bytes:
    """Read an upload, stopping as soon as it exceeds the size limit."""
    buffer = bytearray()
    while chunk := await upload.read(_CHUNK):
        buffer.extend(chunk)
        if len(buffer) > max_bytes:
            raise HTTPException(
                413, f"The file is larger than the {max_bytes // (1024 * 1024)} MB limit."
            )
    if not buffer:
        raise HTTPException(422, "The file is empty.")
    return bytes(buffer)
