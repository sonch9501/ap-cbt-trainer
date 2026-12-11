#!/bin/bash
cd "$(dirname "$0")/web"
(sleep 1; open "http://127.0.0.1:8770") &
python3 -m http.server 8770 --bind 127.0.0.1
