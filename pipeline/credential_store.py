"""Local credential protection: Windows user DPAPI; owner-only files on Unix."""
import base64
import ctypes
import os


def protect(value: str) -> str:
    if not value or os.name != "nt":
        return value
    return "dpapi:" + base64.b64encode(_crypt(value.encode(), False)).decode()


def unprotect(value: str) -> str:
    if not value.startswith("dpapi:"):
        return value  # Legacy plaintext is migrated on the next settings save.
    if os.name != "nt":
        raise ValueError("These credentials belong to a Windows user. Reconnect on this computer.")
    return _crypt(base64.b64decode(value[6:]), True).decode()


def _crypt(value: bytes, decrypt: bool) -> bytes:
    from ctypes import wintypes
    class Blob(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("data", ctypes.POINTER(ctypes.c_ubyte))]
    buf = ctypes.create_string_buffer(value)
    source = Blob(len(value), ctypes.cast(buf, ctypes.POINTER(ctypes.c_ubyte)))
    target = Blob()
    crypt = ctypes.windll.crypt32
    # UI_FORBIDDEN: background setup must never display credential dialogs.
    if decrypt:
        ok = crypt.CryptUnprotectData(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(target))
    else:
        ok = crypt.CryptProtectData(ctypes.byref(source), "Faecherbuendel", None, None, None, 1, ctypes.byref(target))
    if not ok:
        raise ValueError("Cannot protect or unlock local credentials. Reconnect using this OS account.")
    try:
        return ctypes.string_at(target.data, target.size)
    finally:
        ctypes.windll.kernel32.LocalFree(target.data)
