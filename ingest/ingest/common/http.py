"""HTTP with polite retries. Government platforms rate-limit and wobble;
back off and identify ourselves."""

import time

import requests

USER_AGENT = "pipeline-tracker-internal/1.0 (practice internal tool)"


def get_json(url: str, params: dict | None = None, retries: int = 4,
             timeout: int = 60) -> dict:
    delay = 2
    last_error: Exception | None = None
    for attempt in range(retries + 1):
        try:
            resp = requests.get(url, params=params, timeout=timeout,
                                headers={"User-Agent": USER_AGENT,
                                         "Accept": "application/json"})
            if resp.status_code == 429 or resp.status_code >= 500:
                raise requests.HTTPError(f"{resp.status_code} from {url}",
                                         response=resp)
            resp.raise_for_status()
            return resp.json()
        except (requests.RequestException, ValueError) as exc:
            last_error = exc
            if attempt == retries:
                break
            time.sleep(delay)
            delay *= 2
    raise RuntimeError(f"GET {url} failed after {retries + 1} attempts: {last_error}")
