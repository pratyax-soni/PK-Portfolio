"""Pluggable AI provider (gemini | openai | anthropic) returning JSON plus real token counts.

Model names and prices are settings (LLM_MODEL, LLM_*_USD_PER_M): providers rename models and change prices, so check
their current lists. The daily dollar cap lives in budget.py; this module never decides whether a call is allowed.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass

from .config import Settings
from .http import request


@dataclass
class LlmResult:
    data: dict
    input_tokens: int
    output_tokens: int


class LlmError(RuntimeError):
    pass


def _json_from(text: str) -> dict:
    text = text.strip()
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise LlmError(f"no JSON in answer: {text[:200]}")
    return json.loads(m.group(0))


def complete_json(settings: Settings, system: str, user: str, schema: dict, max_output_tokens: int) -> LlmResult:
    if not settings.llm_api_key:
        raise LlmError("LLM_API_KEY is not set")
    p = settings.llm_provider
    if p == "gemini":
        res = request(
            "POST",
            f"https://generativelanguage.googleapis.com/v1beta/models/{settings.llm_model}:generateContent",
            headers={"x-goog-api-key": settings.llm_api_key},
            json={
                "systemInstruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": user}]}],
                "generationConfig": {
                    "temperature": 0.4,
                    "maxOutputTokens": max_output_tokens,
                    "responseMimeType": "application/json",
                    "responseSchema": schema,
                },
            },
            timeout=45,
        )
        if res.status_code != 200:
            raise LlmError(f"gemini {res.status_code}: {res.text[:300]}")
        body = res.json()
        parts = (body.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        text = "".join(x.get("text", "") for x in parts if not x.get("thought"))
        usage = body.get("usageMetadata", {})
        return LlmResult(
            _json_from(text),
            usage.get("promptTokenCount", 0),
            usage.get("candidatesTokenCount", 0) + usage.get("thoughtsTokenCount", 0),
        )
    if p == "openai":
        res = request(
            "POST",
            "https://api.openai.com/v1/chat/completions",
            headers={"authorization": f"Bearer {settings.llm_api_key}"},
            json={
                "model": settings.llm_model,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                "response_format": {"type": "json_schema", "json_schema": {"name": "lead", "schema": schema, "strict": True}},
                "max_completion_tokens": max_output_tokens,
            },
            timeout=45,
        )
        if res.status_code != 200:
            raise LlmError(f"openai {res.status_code}: {res.text[:300]}")
        body = res.json()
        usage = body.get("usage", {})
        return LlmResult(_json_from(body["choices"][0]["message"]["content"] or ""), usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0))
    if p == "anthropic":
        res = request(
            "POST",
            "https://api.anthropic.com/v1/messages",
            headers={"x-api-key": settings.llm_api_key, "anthropic-version": "2023-06-01"},
            json={
                "model": settings.llm_model,
                "system": system + "\nAnswer with one JSON object only, matching this schema: " + json.dumps(schema),
                "messages": [{"role": "user", "content": user}],
                "max_tokens": max_output_tokens,
            },
            timeout=45,
        )
        if res.status_code != 200:
            raise LlmError(f"anthropic {res.status_code}: {res.text[:300]}")
        body = res.json()
        text = "".join(b.get("text", "") for b in body.get("content", []) if b.get("type") == "text")
        usage = body.get("usage", {})
        return LlmResult(_json_from(text), usage.get("input_tokens", 0), usage.get("output_tokens", 0))
    raise LlmError(f"unknown LLM_PROVIDER {p!r} (use gemini, openai or anthropic)")
