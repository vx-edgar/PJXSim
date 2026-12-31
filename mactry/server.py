import http.server, subprocess, urllib.parse
class H(http.server.BaseHTTPRequestHandler):
  def do_GET(s):
    u=urllib.parse.urlparse(s.path); q=urllib.parse.parse_qs(u.query); out=''
    if u.path=='/drag': out=subprocess.run(['mactry/drag',*q['a'][0].split(',')],capture_output=True,text=True); out=out.stdout+out.stderr
    if u.path=='/shot': subprocess.run(['screencapture','-x',f"shots/{q['n'][0]}.png"])
    if u.path=='/log': print(q['m'][0],flush=True)
    if u.path=='/done': open('done','w').write('1')
    s.send_response(200); s.send_header('Access-Control-Allow-Origin','*'); s.end_headers(); s.wfile.write(out.encode())
  def log_message(s,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1',8123),H).serve_forever()
