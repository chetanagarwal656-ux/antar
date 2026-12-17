"""Single outbound model integration. Keep keys and input text out of errors."""

import asyncio
import hashlib
import os
from collections import OrderedDict
from pathlib import Path

import httpx
import numpy as np
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = "https://api-3cf4b59f.bharatgen.com/v1/embeddings"
MODEL = "param2-embedding"
BATCH = 12


class ProviderError(Exception):
    pass


def api_key():
    return (
        os.getenv("BHARATGEN_API_KEY")
        or dotenv_values(ROOT / ".env", encoding="utf-8-sig", interpolate=False).get(
            "BHARATGEN_API_KEY"
        )
        or ""
    ).strip()


def vectors(payload, count):
    try:
        data = sorted(payload["data"], key=lambda d: d["index"])
        if [d["index"] for d in data] != list(range(count)):
            raise ValueError
        matrix = np.array([d["embedding"] for d in data], dtype=float)
        if matrix.shape != (count, 2048) or not np.isfinite(matrix).all():
            raise ValueError
        lengths = np.linalg.norm(matrix, axis=1, keepdims=True)
        if np.any(lengths == 0) or not np.isfinite(lengths).all():
            raise ValueError
        return matrix / lengths
    except (ValueError, KeyError, TypeError, OverflowError):
        raise ProviderError(
            "Param returned incomplete embeddings. Please try again."
        ) from None


async def request(client, items):
    for attempt in range(3):
        try:
            response = await client.post(
                ENDPOINT, json={"input": items, "model": MODEL}
            )
        except httpx.RequestError:
            if attempt == 2:
                raise ProviderError(
                    "Cannot reach BharatGen. Check the network and try again."
                ) from None
        else:
            if response.status_code in (401, 403):
                raise ProviderError(
                    "The event key was rejected. Check BHARATGEN_API_KEY in .env."
                )
            if response.is_success:
                try:
                    return vectors(response.json(), len(items))
                except ValueError:
                    raise ProviderError(
                        "Unexpected response from BharatGen. Try again."
                    ) from None
            if response.status_code in (400, 413, 422) and len(items) > 1:
                mid = len(items) // 2
                return np.vstack(
                    [
                        await request(client, items[:mid]),
                        await request(client, items[mid:]),
                    ]
                )
            if response.status_code == 429 and attempt == 2:
                raise ProviderError(
                    "BharatGen rate limit reached. Wait a minute and retry."
                )
            if response.status_code < 500 and response.status_code != 429:
                raise ProviderError(
                    "BharatGen could not process this text. Try shorter passages."
                )
        await asyncio.sleep(2**attempt)
    raise ProviderError("BharatGen is temporarily unavailable. Try again shortly.")


class Param:
    def __init__(self):
        self.cache = OrderedDict()
        self.lock = asyncio.Lock()

    async def encode(self, texts):
        key = api_key()
        if not key or not key.isascii() or not key.isprintable():
            raise ProviderError(
                "Set a valid BHARATGEN_API_KEY in the server .env file."
            )
        keys = [hashlib.sha256(text.encode()).digest() for text in texts]
        async with self.lock:
            missing = {h: t for h, t in zip(keys, texts) if h not in self.cache}
            if missing:
                async with httpx.AsyncClient(
                    headers={"Authorization": "Bearer " + key}, timeout=35
                ) as client:
                    ids = list(missing)
                    for start in range(0, len(ids), BATCH):
                        batch = ids[start : start + BATCH]
                        result = await request(client, [missing[i] for i in batch])
                        self.cache.update(zip(batch, result))
                        # Keep the cache bounded even if a later batch fails.
                        for digest in keys:
                            if digest in self.cache:
                                self.cache.move_to_end(digest)
                        while len(self.cache) > 1500:
                            self.cache.popitem(last=False)
            result = np.stack([self.cache[k] for k in keys])
            for k in keys:
                self.cache.move_to_end(k)
            return result
