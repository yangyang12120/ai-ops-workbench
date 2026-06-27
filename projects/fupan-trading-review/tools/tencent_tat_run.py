from __future__ import annotations

import argparse
import base64
import datetime as dt
import hashlib
import hmac
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")


DEFAULT_CREDENTIALS = Path(
    "C:/Users/Administrator/Desktop/\u684c\u9762\u6574\u7406/"
    "\u6587\u6863\u8d44\u6599/xiaoyingying-cloud-credentials-2026-06-02.md"
)


def load_tencent_credentials(path: Path) -> tuple[str, str]:
    text = path.read_text(encoding="utf-8", errors="ignore")
    ids = re.findall(r"(?im)^\s*SecretId\s*[:：]\s*([A-Z0-9][A-Za-z0-9]+)", text)
    keys = re.findall(r"(?im)^\s*SecretKey\s*[:：]\s*([^\s`\r\n]+)", text)
    for secret_id, secret_key in zip(ids, keys):
        if secret_id and secret_key and "REDACTED" not in secret_key and "<" not in secret_key:
            return secret_id, secret_key
    raise RuntimeError(f"No usable Tencent Cloud SecretId/SecretKey found in {path}")


def call_tc3(
    secret_id: str,
    secret_key: str,
    region: str,
    action: str,
    payload: dict,
    *,
    service: str = "tat",
    host: str = "tat.tencentcloudapi.com",
    version: str = "2020-10-28",
) -> dict:
    timestamp = int(time.time())
    date = dt.datetime.fromtimestamp(timestamp, dt.UTC).strftime("%Y-%m-%d")
    content_type = "application/json; charset=utf-8"
    body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)

    canonical_headers = (
        f"content-type:{content_type}\n"
        f"host:{host}\n"
        f"x-tc-action:{action.lower()}\n"
    )
    signed_headers = "content-type;host;x-tc-action"
    canonical_request = "\n".join(
        [
            "POST",
            "/",
            "",
            canonical_headers,
            signed_headers,
            hashlib.sha256(body.encode("utf-8")).hexdigest(),
        ]
    )
    credential_scope = f"{date}/{service}/tc3_request"
    string_to_sign = "\n".join(
        [
            "TC3-HMAC-SHA256",
            str(timestamp),
            credential_scope,
            hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
        ]
    )

    def sign(key: bytes, message: str) -> bytes:
        return hmac.new(key, message.encode("utf-8"), hashlib.sha256).digest()

    secret_date = sign(("TC3" + secret_key).encode("utf-8"), date)
    secret_service = sign(secret_date, service)
    secret_signing = sign(secret_service, "tc3_request")
    signature = hmac.new(secret_signing, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()
    authorization = (
        f"TC3-HMAC-SHA256 Credential={secret_id}/{credential_scope}, "
        f"SignedHeaders={signed_headers}, Signature={signature}"
    )
    headers = {
        "Authorization": authorization,
        "Content-Type": content_type,
        "Host": host,
        "X-TC-Action": action,
        "X-TC-Timestamp": str(timestamp),
        "X-TC-Version": version,
        "X-TC-Region": region,
    }
    request = urllib.request.Request(
        "https://" + host,
        data=body.encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def decode_output(value: str) -> str:
    if not value:
        return ""
    raw = base64.b64decode(value)
    for encoding in ("utf-8-sig", "utf-16", "utf-16-le", "gb18030", "cp936"):
        try:
            decoded = raw.decode(encoding)
        except UnicodeDecodeError:
            continue
        if decoded.count("\x00") <= max(1, len(decoded) // 80):
            return decoded
    return raw.decode("utf-8", errors="replace")


def run_command(args: argparse.Namespace) -> int:
    secret_id, secret_key = load_tencent_credentials(args.credentials)
    content = args.command
    if args.file:
        content = Path(args.file).read_text(encoding="utf-8")
    if not content:
        raise RuntimeError("Command content is empty.")

    payload = {
        "Content": base64.b64encode(content.encode("utf-8")).decode("ascii"),
        "CommandType": args.command_type,
        "InstanceIds": [args.instance_id],
        "Timeout": args.timeout,
        "SaveCommand": False,
    }
    response = call_tc3(secret_id, secret_key, args.region, "RunCommand", payload).get("Response", {})
    if "Error" in response:
        print(json.dumps(response, ensure_ascii=False, indent=2))
        return 1

    invocation_id = response.get("InvocationId")
    command_id = response.get("CommandId")
    print(f"CommandId={command_id}")
    print(f"InvocationId={invocation_id}")

    filters = [{"Name": "invocation-id", "Values": [invocation_id]}] if invocation_id else []
    last_response: dict | None = None
    for _ in range(args.polls):
        time.sleep(args.interval)
        query = {"Limit": 10, "HideOutput": False}
        if filters:
            query["Filters"] = filters
        elif command_id:
            query["CommandId"] = command_id
        result = call_tc3(secret_id, secret_key, args.region, "DescribeInvocationTasks", query)
        last_response = result.get("Response", {})
        tasks = last_response.get("InvocationTaskSet", [])
        if not tasks:
            continue
        task = tasks[0]
        status = task.get("TaskStatus", "UNKNOWN")
        print(f"TaskStatus={status}")
        if status in {"SUCCESS", "FAILED", "TIMEOUT", "CANCELLED"}:
            task_result = task.get("TaskResult", {})
            print(f"ExitCode={task_result.get('ExitCode')}")
            print("---OUTPUT---")
            sys.stdout.write(decode_output(task_result.get("Output", "")))
            if not str(task_result.get("Output", "")).endswith("\n"):
                print()
            return 0 if status == "SUCCESS" and task_result.get("ExitCode") == 0 else 2

    print("Timed out waiting for invocation task.")
    if last_response:
        print(json.dumps(last_response, ensure_ascii=False, indent=2)[:4000])
    return 3


def main() -> int:
    parser = argparse.ArgumentParser(description="Run a command through Tencent Cloud TAT.")
    parser.add_argument("--credentials", type=Path, default=DEFAULT_CREDENTIALS)
    parser.add_argument("--region", default="ap-shanghai")
    parser.add_argument("--instance-id", default="lhins-bem6gpce")
    parser.add_argument("--command-type", default="POWERSHELL")
    parser.add_argument("--timeout", type=int, default=120)
    parser.add_argument("--polls", type=int, default=24)
    parser.add_argument("--interval", type=int, default=5)
    parser.add_argument("--file")
    parser.add_argument("command", nargs="?", default="")
    return run_command(parser.parse_args())


if __name__ == "__main__":
    raise SystemExit(main())
