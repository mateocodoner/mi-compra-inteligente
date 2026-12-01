# Imita las 3 funciones de supabase/opiniones.sql para probar la app sin cuenta
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
U={}; O=[]
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def cors(self):
        self.send_header('Access-Control-Allow-Origin','*'); self.send_header('Access-Control-Allow-Headers','*'); self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
    def do_OPTIONS(self): self.send_response(204); self.cors(); self.end_headers()
    def out(self,code,obj=None):
        self.send_response(code); self.cors(); self.send_header('Content-Type','application/json'); self.end_headers()
        if obj is not None: self.wfile.write(json.dumps(obj).encode())
    def do_POST(self):
        if self.headers.get('apikey')!='sb_publishable_PRUEBA': return self.out(401,{'message':'sin clave'})
        b=json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))) or b'{}'); fn=self.path.rsplit('/',1)[-1]
        if fn=='apuntar_uso':
            if b.get('p_evento') not in ('abre','lista','compra'): return self.out(400,{'message':'uso no válido'})
            u=U.setdefault(b['p_id'],{'aperturas':0,'listas':0,'compras':0}); k={'abre':'aperturas','lista':'listas','compra':'compras'}[b['p_evento']]; u[k]+=1; u['super']=b.get('p_super')
            return self.out(204)
        if fn=='dejar_opinion':
            if not 1<=int(b.get('p_nota') or 0)<=5: return self.out(400,{'message':'nota no válida'})
            O.append(b); return self.out(204)
        if fn=='resumen':
            return self.out(200,{'usuarios':len(U),'opiniones':len(O),'nota_media':round(sum(o['p_nota'] for o in O)/len(O),2) if O else None,'hicieron_lista':sum(1 for u in U.values() if u['listas']),'terminaron_compra':sum(1 for u in U.values() if u['compras']),'_usuarios':U,'_opiniones':O})
        self.out(404,{'message':'no existe'})
ThreadingHTTPServer(('127.0.0.1',8790),H).serve_forever()
