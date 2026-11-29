#!/usr/bin/env python3
"""Small local RiverSSAI CLI for health, task submission and result retrieval."""
from __future__ import annotations
import argparse, json, os, sys, urllib.request, urllib.error

def request(base, path, method="GET", token=None, body=None, timeout=5):
    headers={"Accept":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    data=None
    if body is not None:
        headers["Content-Type"]="application/json"
        data=json.dumps(body,separators=(",",":")).encode()
    req=urllib.request.Request(base.rstrip("/") + path,data=data,headers=headers,method=method)
    try:
        with urllib.request.urlopen(req,timeout=timeout) as response:
            return response.status,json.loads(response.read())
    except urllib.error.HTTPError as exc:
        try: detail=json.loads(exc.read())
        except Exception: detail={"error":"http_error"}
        return exc.code,detail

def main():
    p=argparse.ArgumentParser(description="RiverSSAI loopback runtime client")
    p.add_argument("--base",default=os.environ.get("RIVERSSAI_URL","http://127.0.0.1:8765"))
    sub=p.add_subparsers(dest="command",required=True)
    sub.add_parser("health")
    s=sub.add_parser("submit")
    s.add_argument("capability",choices=["echo","json_validate","metrics_report"])
    s.add_argument("summary")
    s.add_argument("--payload",default="{}",help="JSON object payload")
    s.add_argument("--key",required=True,help="Idempotency key")
    ai=sub.add_parser("ask")
    ai.add_argument("question")
    ai.add_argument("--system",default=None)
    m=sub.add_parser("remember")
    m.add_argument("content")
    m.add_argument("--tags",default="")
    r=sub.add_parser("result")
    r.add_argument("task_id")
    args=p.parse_args()
    if args.command=="health":
        code,data=request(args.base,"/v1/health")
    elif args.command=="submit":
        token=os.environ.get("RIVERSSAI_LOCAL_USER_TOKEN")
        if not token: p.error("RIVERSSAI_LOCAL_USER_TOKEN missing; load .riverssai-dev.env")
        try: payload=json.loads(args.payload)
        except json.JSONDecodeError as e: p.error("invalid --payload JSON: "+str(e))
        if not isinstance(payload,dict): p.error("--payload must be a JSON object")
        code,data=request(args.base,"/v1/tasks","POST",token,{"capability":args.capability,"summary":args.summary,"payload":payload,"request_key":args.key})
    elif args.command=="ask":
        token=os.environ.get("RIVERSSAI_LOCAL_USER_TOKEN")
        if not token: p.error("RIVERSSAI_LOCAL_USER_TOKEN missing; load .riverssai-dev.env")
        code,data=request(args.base,"/v1/ai/ask","POST",token,{"question":args.question,"system":args.system},timeout=90)
    elif args.command=="remember":
        token=os.environ.get("RIVERSSAI_LOCAL_USER_TOKEN")
        if not token: p.error("RIVERSSAI_LOCAL_USER_TOKEN missing; load .riverssai-dev.env")
        code,data=request(args.base,"/v1/ai/memory","POST",token,{"content":args.content,"tags":args.tags})
    elif args.command=="result":
        token=os.environ.get("RIVERSSAI_LOCAL_USER_TOKEN")
        if not token: p.error("RIVERSSAI_LOCAL_USER_TOKEN missing; load .riverssai-dev.env")
        code,data=request(args.base,"/v1/tasks/"+args.task_id+"/result",token=token)
    print(json.dumps({"http_status":code,"response":data},ensure_ascii=False,indent=2))
    return 0 if code < 400 else 1
if __name__=="__main__":
    sys.exit(main())
