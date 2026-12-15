"""Same-origin local lab: isolated Uno builds and one fixed QEMU experiment."""
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import time
from http.server import SimpleHTTPRequestHandler, HTTPServer
from pathlib import Path
from pads import Pads

HOST='127.0.0.1:4397'
ORIGIN='http://'+HOST
IMAGE='circuitbench-uno:1.8.7'
FLASH=Path('build/pad/PadC3.ino.merged.bin')
ROOT=Path('dist').resolve()

def available():
    return bool(shutil.which('docker')) and subprocess.run(
        ['docker','image','inspect',IMAGE],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=8).returncode==0

def compile_uno(source):
    if not isinstance(source,str) or not 0<len(source.encode())<=65536:
        raise ValueError("Supply one Uno .ino sketch of at most 64 KiB")
    # No mounts, inherited environment, command strings, hardware or network.
    args=['docker','run','--rm','--pull=never','-i','--read-only','--network','none',
          '--cap-drop','ALL','--security-opt','no-new-privileges','--memory','512m',
          '--cpus','1','--pids-limit','48','--tmpfs','/tmp:rw,nosuid,nodev,size=150m',
          '--ulimit','fsize=20971520:20971520',IMAGE]
    with tempfile.TemporaryFile() as log:
        job=subprocess.run(args,input=source.encode(),stdout=subprocess.PIPE,stderr=log,timeout=40)
        log.seek(0)
        msg=log.read(8192).decode(errors='replace')
    if job.returncode or len(job.stdout)>150000:
        raise ValueError(msg or "Uno compilation failed")
    return dict(image=job.stdout.decode('ascii'),diagnostics=msg,hash=hashlib.sha256(job.stdout).hexdigest())

class Server(HTTPServer):
    pads=None
    last=0
    def stop_pads(self):
        if self.pads is not None:
            self.pads.stop()
            self.pads=None
    def service_actions(self):
        if time.monotonic()-self.last>60:
            self.stop_pads()

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):
        super().__init__(*args,directory=str(ROOT),**kw)
    def setup(self):
        super().setup()
        self.connection.settimeout(8)
    def end_headers(self):
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def reply(self,data,status=200):
        payload=json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)
    def do_GET(self):
        if self.headers.get('Host')!=HOST:
            return self.send_error(403)
        if self.path=='/api/capabilities':
            return self.reply({'version':1,'uno':self.server.uno,'c3':self.server.c3})
        super().do_GET()
    def do_POST(self):
        if (self.headers.get('Origin')!=ORIGIN or self.headers.get('Host')!=HOST or
                self.headers.get('Content-Type')!='application/json' or self.headers.get('X-CircuitBench')!='1'):
            return self.send_error(403)
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<=131072:
                raise ValueError('Invalid payload size')
            req=json.loads(self.rfile.read(size))
            if self.path=='/api/compile' and self.server.uno:
                return self.reply(compile_uno(req['source']))
            if self.path=='/api/pads' and self.server.c3:
                if req.get('stop') is True:
                    self.server.stop_pads()
                    return self.reply({})
                if not isinstance(req['low'],bool):
                    raise ValueError('Expected a contact state')
                if self.server.pads is None:
                    self.server.pads=Pads()
                self.server.last=time.monotonic()
                return self.reply(self.server.pads.settle(req['low']))
            self.send_error(404)
        except (ValueError,TypeError,AttributeError,KeyError,TimeoutError,RuntimeError,OSError,subprocess.TimeoutExpired) as error:
            self.server.stop_pads()
            self.reply({'error':str(error)[:8192]},422)

if __name__=='__main__':
    if not (ROOT/'index.html').exists():
        raise SystemExit('Run npm run build first.')
    with Server(('127.0.0.1',4397),Handler) as server:
        server.uno=available()
        server.c3=bool(os.environ.get('QEMU_C3') and FLASH.is_file() and FLASH.stat().st_size==4194304)
        print('CircuitBench',ORIGIN,'Uno compiler:',server.uno,'C3 pads:',server.c3,flush=True)
        try:
            server.serve_forever()
        finally:
            server.stop_pads()
