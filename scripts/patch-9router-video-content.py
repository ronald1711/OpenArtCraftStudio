#!/usr/bin/env python3
"""Pinned 9router OpenRouter video adapter: authenticated binary content retrieval.
Refuses changed upstream anchors; never silently patch another build.
"""
from pathlib import Path
import sys
if len(sys.argv)!=3: raise SystemExit('Usage: patch-9router-video-content.py INPUT_CHUNK OUTPUT_CHUNK')
p=Path(sys.argv[1]);s=p.read_text()
if Path(sys.argv[2]).exists(): raise SystemExit('Output already exists; preserve the previous patch first')
a='url:`${g}/${encodeURIComponent(c)}`,headers:i(a,f)'
b='url:/^[A-Za-z0-9_-]+~content~[0-9]+$/.test(c)?`${g}/${encodeURIComponent(c.split("~content~")[0])}/content?index=${c.split("~content~")[1]}`:`${g}/${encodeURIComponent(c)}`,headers:i(a,f)'
assert s.count(a)==1;s=s.replace(a,b)
a='let D=await w.text().catch(()=>"");'
b='if(a==="openrouter"&&h&&/^[A-Za-z0-9_-]+~content~[0-9]+$/.test(h)&&w.ok)return{success:!0,response:new Response(w.body,{status:w.status,headers:{"Content-Type":w.headers.get("content-type")||"video/mp4","Access-Control-Allow-Origin":"*"}})};'+a
assert s.count(a)==1;s=s.replace(a,b);Path(sys.argv[2]).write_text(s)
