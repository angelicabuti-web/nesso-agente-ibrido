"""Ingresso JSON per analizzare i ticket una volta o in un processo persistente."""

import json
import sys

from .analysis import analyze


REQUEST_ERRORS = (ValueError, OSError, KeyError, TypeError)


def handle_line(line):
    request = None
    try:
        request = json.loads(line)
        result = analyze(request)
        return {"id": request.get("id"), "result": result}
    except REQUEST_ERRORS as error:
        return {
            "id": request.get("id") if isinstance(request, dict) else None,
            "error": str(error),
        }


def main():
    if "--serve" in sys.argv:
        for line in sys.stdin:
            print(json.dumps(handle_line(line), ensure_ascii=False), flush=True)
    else:
        try:
            print(json.dumps(analyze(json.load(sys.stdin)), ensure_ascii=False))
        except REQUEST_ERRORS as error:
            print(json.dumps({"error": str(error)}, ensure_ascii=False))
            sys.exit(1)


if __name__ == "__main__":
    main()
