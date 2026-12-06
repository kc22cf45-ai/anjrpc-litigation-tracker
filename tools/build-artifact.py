#!/usr/bin/env python3
"""Builds the Artifact-tool fragment from the canonical tracker (no doctype/html/head/body tags).
Usage: python3 build-artifact.py <canonical.html> <out.html>   Content is otherwise byte-identical."""
import re,sys
s=open(sys.argv[1],encoding='utf-8').read()
s=re.sub(r'^\s*<!DOCTYPE[^>]*>\s*','',s,flags=re.I)
s=re.sub(r'<html[^>]*>\s*','',s,count=1,flags=re.I)
s=re.sub(r'<head>\s*','',s,count=1,flags=re.I)
s=re.sub(r'<meta charset[^>]*>\s*','',s,count=1,flags=re.I)
s=re.sub(r'<meta name="viewport"[^>]*>\s*','',s,count=1,flags=re.I)
s=re.sub(r'</head>\s*','',s,count=1,flags=re.I)
s=re.sub(r'<body[^>]*>\s*','',s,count=1,flags=re.I)
s=re.sub(r'\s*</body>\s*</html>\s*$','\n',s,flags=re.I)
assert '<title>' in s[:8000] and '<html' not in s.lower() and '<body' not in s.lower() and '</body' not in s.lower()
open(sys.argv[2],'w',encoding='utf-8').write(s)
print(len(s))
