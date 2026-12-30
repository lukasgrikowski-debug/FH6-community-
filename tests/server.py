"""Nachgebauter Supabase-Server für Playwright-Tests, dahinter ein echtes Postgres mit den echten SQL-Dateien.

    from server import Fake
    with sync_playwright() as p, Fake() as fake:
        b = p.chromium.launch(); g = fake.phone(b)      # eigenes Handy mit leerem Speicher
        g.set_input_files('input[type=file]', fake.jpg())
        fake.offline = True; fake.delay_ms = 800; fake.anon_enabled = False
        print(fake.sql('select count(*) from public.posts'), fake.log[-1], fake.problems(g))

Selbsttest: python3 tests/server.py
"""
import ast, atexit, base64, ctypes, ctypes.util, json, mimetypes, os, pathlib, re, shutil, subprocess, tempfile, time, traceback, uuid
from urllib.parse import parse_qsl, quote, unquote, urlparse
from playwright.sync_api import Error as PlaywrightError

ROOT = pathlib.Path(__file__).resolve().parent.parent
BIN = '/usr/lib/postgresql/16/bin'
APP = 'app.fh6community.invalid'


def stub():
    """STUB aus supabase/test2.py lesen, ohne die Datei auszuführen (sie startet beim Import eine Datenbank)."""
    for n in ast.parse((ROOT / 'supabase/test2.py').read_text('utf-8')).body:
        if isinstance(n, ast.Assign) and getattr(n.targets[0], 'id', '') == 'STUB':
            return ast.literal_eval(n.value)
    raise RuntimeError('STUB fehlt in supabase/test2.py')


class SqlError(Exception):
    def __init__(self, code, message, details=None, hint=None):
        super().__init__(f'{code}: {message}')
        self.code, self.message, self.details, self.hint = code, message, details, hint


class Reply(Exception):
    """Fertige Antwort, darf von überall geworfen werden."""
    def __init__(self, status, data=None, body=None, type='application/json', headers=None):
        super().__init__(f'{status} {data}')
        self.status, self.type, self.headers = status, type, headers or {}
        self.data = data
        self.body = body if body is not None else b'' if data is None else json.dumps(data).encode()


class Pg:
    """Eine dauerhafte Verbindung über libpq, es ist kein Python-Treiber installiert."""
    def __init__(self, dsn):
        L = self.L = ctypes.CDLL(ctypes.util.find_library('pq') or 'libpq.so.5')
        V, I, C = ctypes.c_void_p, ctypes.c_int, ctypes.c_char_p
        for name, res, args in [
            ('PQconnectdb', V, [C]), ('PQstatus', I, [V]), ('PQerrorMessage', C, [V]), ('PQfinish', None, [V]), ('PQexec', V, [V, C]),
            ('PQexecParams', V, [V, C, I, V, ctypes.POINTER(C), V, V, I]), ('PQresultStatus', I, [V]), ('PQresultErrorField', C, [V, I]),
            ('PQntuples', I, [V]), ('PQnfields', I, [V]), ('PQgetisnull', I, [V, I, I]), ('PQgetvalue', C, [V, I, I]), ('PQclear', None, [V])]:
            f = getattr(L, name); f.restype, f.argtypes = res, args
        self.c = L.PQconnectdb((dsn + " client_encoding=UTF8 options='-c client_min_messages=error'").encode())
        if L.PQstatus(self.c):
            raise RuntimeError(L.PQerrorMessage(self.c).decode())

    def run(self, sql, *params):
        """Zeilen als Listen von Texten. Ohne Parameter sind mehrere Befehle erlaubt, es zählt das letzte Ergebnis."""
        L = self.L
        if params:
            vals = [None if p is None else str(p).encode() for p in params]
            r = L.PQexecParams(self.c, sql.encode(), len(vals), None, (ctypes.c_char_p * len(vals))(*vals), None, None, 0)
        else:
            r = L.PQexec(self.c, sql.encode())
        try:
            if L.PQresultStatus(r) not in (0, 1, 2):
                e = [L.PQresultErrorField(r, ord(k)) for k in 'CMDH']
                e = [x.decode() if x else None for x in e]
                raise SqlError(e[0] or 'XX000', e[1] or L.PQerrorMessage(self.c).decode(), *e[2:])
            return [[None if L.PQgetisnull(r, i, j) else L.PQgetvalue(r, i, j).decode() for j in range(L.PQnfields(r))] for i in range(L.PQntuples(r))]
        finally:
            L.PQclear(r)

    def close(self):
        if self.c: self.L.PQfinish(self.c)
        self.c = None


ident = lambda s: '"' + s.replace('"', '""') + '"'
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def split(s):
    """An Kommas trennen, Anführungszeichen wie bei PostgREST beachten."""
    return [re.sub(r'\\(.)', r'\1', a) if a else b for a, b in re.findall(r'"((?:[^"\\]|\\.)*)"|([^,"]+)', s)]


def make_jpg(path, w=640, h=480, color=(200, 40, 60)):
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (w, h), color); d = ImageDraw.Draw(im)
    for i in range(0, max(w, h), 40): d.line((i, 0, w - i, h), fill=(255 - i % 200, i % 255, 120), width=4)
    im.save(path, 'JPEG', quality=88)
    return str(path)


def make_mp4(path, seconds=2, w=320, h=240, audio=True):
    c = ['ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i', f'testsrc2=s={w}x{h}:r=25:d={seconds}']
    if audio: c += ['-f', 'lavfi', '-i', f'sine=440:d={seconds}', '-c:a', 'aac']
    subprocess.run(c + ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(path)], check=True)
    return str(path)


class Fake:
    def __init__(self):
        self.anon_enabled, self.offline, self.delay_ms, self.expires_in = True, False, 0, 3600
        # Echtes Supabase Storage meldet viele Fehler als HTTP 400 und den eigentlichen Status nur als "statusCode" im JSON.
        self.storage_errors_as_400 = False
        self.log, self.crashes = [], []             # Anfragen {method,path,status,uid,code} und Fehler dieses Servers
        self.access, self.refresh, self.signed, self.blobs, self.pages = {}, {}, {}, {}, []
        self.db, self.dir = None, pathlib.Path(tempfile.mkdtemp(prefix='fh6-'))
        self.tmp = self.dir / 'files'; self.tmp.mkdir()
        atexit.register(self.close)
        try:
            if os.geteuid() == 0: shutil.chown(self.dir, 'postgres')
            self._pg(f'{BIN}/initdb -D {self.dir}/db -U postgres -A trust -E UTF8 --no-sync')
            self._pg(f"{BIN}/pg_ctl -D {self.dir}/db -l {self.dir}/log -o \"-k {self.dir} -c listen_addresses='' -c fsync=off\" -w start")
            self.db = Pg(f'host={self.dir} user=postgres dbname=postgres')
            self.db.run(stub())
            for f in ('schema.sql', '02_community.sql', '03_admin.sql', '04_push.sql'): self.db.run((ROOT / 'supabase' / f).read_text('utf-8'))
        except BaseException:
            self.close(); raise

    def _pg(self, cmd, check=True):
        cmd = ['su', 'postgres', '-c', cmd] if os.geteuid() == 0 else ['sh', '-c', cmd]
        r = subprocess.run(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, cwd='/')
        if check and r.returncode: raise RuntimeError(r.stderr)

    def close(self):
        if not self.dir: return
        if self.db: self.db.close()
        if (self.dir / 'db').exists(): self._pg(f'{BIN}/pg_ctl -D {self.dir}/db -m immediate stop', False)
        shutil.rmtree(self.dir, True); self.dir = self.db = None
        atexit.unregister(self.close)

    def __enter__(self): return self
    def __exit__(self, *a): self.close()

    # ---- Helfer für Tests ----
    def sql(self, text, uid=None):
        """Als Datenbank-Chef (oder als Nutzer uid) ausführen, Ausgabe wie psql -At. Wirft SqlError."""
        if uid: return self._out(self._as(uid, lambda: self.db.run(text)))
        try: return self._out(self.db.run(text))
        finally: self.db.run('rollback;reset role;reset t.uid')

    @staticmethod
    def _out(rows): return '\n'.join('|'.join('' if c is None else c for c in r) for r in rows)

    def jpg(self, name='bild.jpg', **k): return make_jpg(self.tmp / name, **k)
    def mp4(self, name='clip.mp4', **k): return make_mp4(self.tmp / name, **k)

    def expire(self):
        """Alle Zugangstoken sofort ablaufen lassen."""
        for a in self.access.values(): a['exp'] = 0

    def phone(self, browser, files=None, path='index.html', **context):
        """Neues Handy: eigener Speicher, Dateien aus android/assets. files={'name':inhalt} ergänzt oder ersetzt."""
        o = dict(viewport={'width': 393, 'height': 730}, has_touch=True, locale='de-DE', service_workers='block'); o.update(context)
        ctx = browser.new_context(**o)
        ctx.route('**/*', lambda r: self._web(r, files or {}))
        self.attach(ctx)
        g = ctx.new_page()
        g.goto(f'https://{APP}/{path}')
        return g

    def attach(self, target):
        """Nur Supabase nachbauen, für eine Seite oder einen Kontext mit eigenen Dateien."""
        target.route(re.compile(r'^https://[a-z0-9-]+\.supabase\.co/'), self.handle)
        if hasattr(target, 'new_page'): target.on('page', self._watch)
        else: self._watch(target)

    def _watch(self, g):
        if hasattr(g, 'errors'): return
        g.errors, g.csp, g.foreign = [], [], []
        g.on('pageerror', lambda e: g.errors.append(str(e)))
        g.on('console', lambda m: g.csp.append(m.text) if 'Content Security Policy' in m.text else None)
        self.pages.append(g)

    def problems(self, *pages):
        """Alles, was nicht passieren darf: Seitenfehler, CSP-Verstöße, fremde Anfragen, Fehler im Testserver."""
        return self.crashes + [f'{k}: {x}' for g in pages or self.pages for k in ('errors', 'csp', 'foreign') for x in getattr(g, k)]

    def _web(self, r, files):
        u = urlparse(r.request.url); name = unquote(u.path).lstrip('/') or 'index.html'
        try:
            if u.hostname != APP:
                try: self._page(r).foreign.append(f'{r.request.method} {r.request.url}')
                except (PlaywrightError, AttributeError): self.crashes.append('foreign: ' + r.request.url)
                return r.abort('blockedbyclient')
            body, base = files.get(name), (ROOT / 'android/assets').resolve()
            if body is None:
                f = (base / name).resolve()
                if f.is_relative_to(base) and f.is_file(): body = f.read_bytes()
            if isinstance(body, pathlib.Path): body = body.read_bytes()
            if body is None: return r.fulfill(status=404, content_type='text/plain', body='')
            t = mimetypes.guess_type(name)[0] or 'application/octet-stream'
            r.fulfill(body=body, content_type=t + ('; charset=utf-8' if t.startswith('text/') else ''))
        except PlaywrightError: pass                # Seite inzwischen geschlossen

    @staticmethod
    def _page(r): return r.request.frame.page

    # ---- Anfragen ----
    def handle(self, r):
        q = r.request
        try:
            if self.offline: return r.abort('internetdisconnected')
            if self.delay_ms:
                # Lässt Playwright weiterlaufen, time.sleep würde alle Seiten anhalten.
                self._page(r).wait_for_timeout(self.delay_ms)
                if self.offline: return r.abort('internetdisconnected')
            h = q.headers
            a = self.answer(q.method, q.url, h, (q.post_data_buffer or b'') if q.method not in ('GET', 'HEAD', 'OPTIONS') else b'')
            head = {'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Range, Content-Length, Accept-Ranges, Content-Type',
                    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS', 'access-control-max-age': '3600',
                    'access-control-allow-headers': h.get('access-control-request-headers') or 'authorization, apikey, content-type, prefer, range, x-upsert, x-client-info, cache-control'}
            if a.body or a.status not in (201, 204): head['content-type'] = a.type
            head.update(a.headers)
            r.fulfill(status=a.status, headers=head, body=a.body)
        except PlaywrightError: pass

    def answer(self, method, url, headers, body=b''):
        """Die eigentliche Antwort, unabhängig von Playwright."""
        u = urlparse(url); headers = {k.lower(): v for k, v in headers.items()}; uid = None
        try:
            if method == 'OPTIONS': return Reply(204)
            args = parse_qsl(u.query, keep_blank_values=True); path = u.path
            if path.startswith('/auth/v1/'): self._auth(method, path[9:], dict(args), headers, body)
            if path.startswith('/storage/v1/object/sign/') and method in ('GET', 'HEAD'): self._signed(path[24:], dict(args), headers)
            uid = self._uid(headers, path)
            if path.startswith('/rest/v1/rpc/'): self._rpc(uid, method, unquote(path[13:]), args, body)
            if path.startswith('/rest/v1/'): self._rest(uid, method, unquote(path[9:]), args, headers, body)
            if path.startswith('/storage/v1/object'): self._storage(uid, method, path[18:].lstrip('/'), headers, body)
            raise Reply(404, {'message': 'no Route matched with those values'})
        except Reply as x: a = x
        except SqlError as e: a = self._sqlreply(e, uid, u.path)
        except Exception:
            self.crashes.append(f'server: {method} {url}\n{traceback.format_exc()}')
            a = Reply(500, {'code': 'FAKE', 'message': 'Fehler im Testserver, siehe fake.crashes'})
        self.log.append({'method': method, 'path': u.path, 'status': a.status, 'uid': uid, 'code': a.data.get('code') or a.data.get('error_code') if isinstance(a.data, dict) else None})
        return a

    def _sqlreply(self, e, uid, path):
        s = {'23505': 409, '23503': 409, '42501': 403 if uid else 401, '42883': 404, '42P01': 404}.get(e.code, 400)
        if path.startswith('/storage/'):
            if e.code == '42501': return self._sterr(403, 'Unauthorized', 'new row violates row-level security policy')
            if e.code == '23505': return self._sterr(409, 'Duplicate', 'The resource already exists')
        return Reply(s, {'code': e.code, 'message': e.message, 'details': e.details, 'hint': e.hint})

    def _as(self, uid, fn):
        """fn in einer Transaktion als dieser Nutzer (None = anon) ausführen."""
        self.db.run('begin')
        try:
            self.db.run(f"set local role {'authenticated' if uid else 'anon'}")
            self.db.run("select set_config('t.uid',$1,true)", uid or '')
            x = fn(); self.db.run('commit')
            return x
        except BaseException:
            self.db.run('rollback'); raise

    @staticmethod
    def _json(body, default=None):
        try: return json.loads(body) if body else default
        except ValueError: raise Reply(400, {'code': 'PGRST102', 'message': 'Empty or invalid json', 'details': None, 'hint': None})

    # ---- Anmeldung ----
    def _uid(self, h, path=''):
        t = h.get('authorization', '')[7:]
        if not t or t == h.get('apikey'): return None
        a = self.access.get(t)
        if a and a['exp'] > time.time(): return a['uid']
        if path.startswith('/storage/'): raise self._sterr(403, 'Unauthorized', '"exp" claim timestamp check failed' if a else 'Invalid Compact JWS')
        raise Reply(401, {'code': 'PGRST303' if a else 'PGRST301', 'message': 'JWT expired' if a else 'JWT invalid', 'details': None, 'hint': None})

    def session(self, uid=None):
        """Neue Sitzung. Ohne uid entsteht ein neues Konto."""
        if not uid:
            uid = str(uuid.uuid4()); self.db.run('insert into auth.users values($1)', uid)
        exp = int(time.time()) + self.expires_in
        claims = {'sub': uid, 'role': 'authenticated', 'is_anonymous': True, 'exp': exp, 'jti': uuid.uuid4().hex}
        t = '.'.join((b64(b'{"alg":"HS256","typ":"JWT"}'), b64(json.dumps(claims).encode()), b64(os.urandom(32)))); f = uuid.uuid4().hex[:12]
        self.access[t] = {'uid': uid, 'exp': exp}; self.refresh[f] = {'uid': uid, 'used': None}
        return {'access_token': t, 'token_type': 'bearer', 'expires_in': self.expires_in, 'expires_at': exp, 'refresh_token': f, 'user': self._user(uid)}

    @staticmethod
    def _user(uid): return {'id': uid, 'aud': 'authenticated', 'role': 'authenticated', 'is_anonymous': True, 'app_metadata': {}, 'user_metadata': {}}

    def _auth(self, method, path, args, h, body):
        err = lambda s, c, m: Reply(s, {'code': s, 'error_code': c, 'msg': m})
        try: b = json.loads(body or b'{}')
        except ValueError: raise err(400, 'bad_json', 'Could not parse request body as JSON')
        if method == 'POST' and path == 'signup':
            if b.get('email') or b.get('phone'): raise err(422, 'email_provider_disabled', 'Email signups are disabled')
            if not self.anon_enabled: raise err(422, 'anonymous_provider_disabled', 'Anonymous sign-ins are disabled')
            raise Reply(200, self.session())
        if method == 'POST' and path == 'token':
            if args.get('grant_type') == 'password':
                u = self.db.run('select id from auth.users where email=$1 and encrypted_password=extensions.crypt($2, encrypted_password)', b.get('email', ''), b.get('password', ''))
                if not u: raise err(400, 'invalid_credentials', 'Invalid login credentials')
                raise Reply(200, self.session(str(u[0][0])))
            if args.get('grant_type') != 'refresh_token': raise err(400, 'unsupported_grant_type', 'unsupported_grant_type')
            f = self.refresh.get(b.get('refresh_token'))
            if not f or not self.db.run('select 1 from auth.users where id=$1', f['uid']): raise err(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found')
            if f['used'] and time.time() - f['used'] > 10: raise err(400, 'refresh_token_already_used', 'Invalid Refresh Token: Already Used')
            f['used'] = f['used'] or time.time()
            raise Reply(200, self.session(f['uid']))
        a = self.access.get(h.get('authorization', '')[7:])
        if path in ('user', 'logout'):
            if not a or a['exp'] <= time.time(): raise err(403, 'bad_jwt', 'invalid JWT')
            if path == 'user': raise Reply(200, self._user(a['uid']))
            self.refresh = {k: v for k, v in self.refresh.items() if v['uid'] != a['uid']}
            raise Reply(204)
        raise err(404, 'not_found', 'Not found')

    # ---- Tabellen und Funktionen ----
    def _where(self, table, args, vals):
        w, ops = [], dict(eq='=', neq='<>', gt='>', gte='>=', lt='<', lte='<=', like='like', ilike='ilike')
        for k, v in args:
            c, neg = f'{table}.{ident(k)}', v.startswith('not.')
            op, _, v = (v[4:] if neg else v).partition('.')
            if op in ops:
                vals.append(v.replace('*', '%') if op.endswith('like') else v); x = f'{c} {ops[op]} ${len(vals)}'
            elif op == 'in' and v[:1] == '(' and v[-1:] == ')':
                n = len(vals); vals += split(v[1:-1]); x = f"{c} in ({','.join(f'${i + 1}' for i in range(n, len(vals)))})" if len(vals) > n else 'false'
            elif op == 'is' and v in ('null', 'true', 'false'): x = f'{c} is {v}'
            else: raise Reply(400, {'code': 'PGRST100', 'message': f'vom Testserver nicht unterstützter Filter {k}={op}.{v}'})
            w.append(f'not ({x})' if neg else x)
        return ' where ' + ' and '.join(w) if w else ''

    def _rest(self, uid, method, name, args, h, body):
        cols = [c for c, in self.db.run("select attname from pg_attribute a join pg_class c on c.oid=attrelid where relnamespace='public'::regnamespace and relname=$1 and relkind in ('r','v') and attnum>0 and not attisdropped", name)]
        if not cols: raise Reply(404, {'code': 'PGRST205', 'message': f"Could not find the table 'public.{name}' in the schema cache", 'details': None, 'hint': None})
        t = 'public.' + ident(name); prefer = h.get('prefer', ''); par = dict(args); vals = []
        flt = [(k, v) for k, v in args if k not in ('select', 'limit', 'offset', 'order', 'on_conflict', 'columns')]
        sel = []
        for c in split(par.get('select') or '*'):
            alias, _, c = c.strip().rpartition(':')
            if c != '*' and not re.fullmatch(r'\w+', c): raise Reply(400, {'code': 'PGRST100', 'message': f'vom Testserver nicht unterstützt: select={c}'})
            sel.append(f'{t}.*' if c == '*' else f'{t}.{ident(c)} as {ident(alias or c)}')
        sel = ','.join(sel); full = method == 'GET' or 'return=representation' in prefer
        if method in ('POST', 'PATCH'):
            b = self._json(body, {}); rows = b if isinstance(b, list) else [b]
            if not rows: raise Reply(201 if method == 'POST' else 204, [] if full else None)
            keys = list(rows[0])
            if any(set(x) != set(keys) for x in rows): raise Reply(400, {'code': 'PGRST102', 'message': 'All object keys must match', 'details': None, 'hint': None})
            for k in keys:
                if k not in cols: raise Reply(400, {'code': 'PGRST204', 'message': f"Could not find the '{k}' column of '{name}' in the schema cache", 'details': None, 'hint': None})
            vals.append(json.dumps(rows)); src = f'json_populate_recordset(null::{t},$1::json) b'; ks = ','.join(map(ident, keys))
        if method == 'POST':
            s = f"insert into {t}({ks}) select {','.join('b.' + ident(k) for k in keys)} from {src}" if keys else f'insert into {t} default values'
            m = re.search(r'resolution=(ignore|merge)-duplicates', prefer)
            if m:
                # Wie PostgREST: ohne on_conflict zählt nur der Primärschlüssel, andere eindeutige Indizes melden weiter 23505.
                pk = split(par.get('on_conflict', '')) or [c for c, in self.db.run("select attname from pg_index i join pg_attribute a on a.attrelid=i.indrelid and attnum=any(indkey) where indisprimary and indrelid=$1::regclass", t)]
                if pk: s += f" on conflict({','.join(map(ident, pk))}) do " + ('nothing' if m[1] == 'ignore' or not keys else 'update set ' + ','.join(f'{ident(k)}=excluded.{ident(k)}' for k in keys))
        elif method == 'PATCH':
            if not keys: raise Reply(200 if full else 204, [] if full else None)
            s = f"update {t} set {','.join(f'{ident(k)}=b.{ident(k)}' for k in keys)} from {src}" + self._where(t, flt, vals)
        elif method == 'DELETE': s = f'delete from {t}' + self._where(t, flt, vals)
        elif method == 'GET':
            s = f'select {sel} from {t}' + self._where(t, flt, vals)
            if par.get('order'):
                o = [x.split('.') for x in split(par['order'])]
                s += ' order by ' + ','.join(f"{t}.{ident(x[0])}{' desc' if 'desc' in x else ''}{' nulls first' if 'nullsfirst' in x else ' nulls last' if 'nullslast' in x else ''}" for x in o)
            s += f" limit {min(int(par.get('limit', 1000)), 1000)} offset {int(par.get('offset', 0))}"
        else: raise Reply(405, {'message': 'Method not allowed'})
        if method in ('PATCH', 'DELETE') and not flt:       # Erweiterung safeupdate, bei Supabase für die API an
            raise Reply(400, {'code': '21000', 'message': f"{'UPDATE' if method == 'PATCH' else 'DELETE'} requires a WHERE clause", 'details': None, 'hint': None})
        if full: s = f"with x as ({s}{'' if method == 'GET' else ' returning ' + sel}) select coalesce(json_agg(x),'[]') from x"
        one = 'vnd.pgrst.object' in h.get('accept', '')

        def go():
            rows = self.db.run(s, *vals)
            if not full: return None
            out = json.loads(rows[0][0])
            if one and len(out) != 1: raise Reply(406, {'code': 'PGRST116', 'message': 'Cannot coerce the result to a single JSON object', 'details': f'The result contains {len(out)} rows', 'hint': None})
            return out[0] if one else out
        out = self._as(uid, go)
        raise Reply(201 if method == 'POST' else 200 if full else 204, out)

    def _rpc(self, uid, method, name, args, body):
        if method not in ('POST', 'GET'): raise Reply(405, {'message': 'Method not allowed'})
        b = dict(args) if method == 'GET' else self._json(body, {})
        for names, types, ndef, ret, many in self.db.run("""select coalesce(to_json(proargnames[1:pronargs]),'[]'),(select coalesce(json_agg(format_type(x,null) order by n),'[]') from unnest(proargtypes::oid[]) with ordinality u(x,n)),
                pronargdefaults,prorettype::regtype,proretset from pg_proc where pronamespace='public'::regnamespace and prokind='f' and proname=$1 and prorettype<>'trigger'::regtype""", name):
            names, types = json.loads(names), json.loads(types); need = names[:len(names) - int(ndef)]
            if len(names) != len(types) or not set(need) <= set(b) <= set(names): continue
            sig = dict(zip(names, types)); vals = []; src = ''
            if b:
                vals = [json.dumps(b)]; src = f" from json_to_record($1::json) a({','.join(f'{ident(k)} {sig[k]}' for k in b)})"
            call = f"public.{ident(name)}({','.join(f'{ident(k)} => a.{ident(k)}' for k in b)})"
            if ret == 'void':
                self._as(uid, lambda: self.db.run(f'select {call}{src}', *vals)); raise Reply(204)
            s = f"select coalesce(json_agg(x),'[]') from (select {call} x{src}) y" if many == 't' else f'select to_json({call}){src}'
            out = self._as(uid, lambda: self.db.run(s, *vals))[0][0]
            raise Reply(200, body=(out or 'null').encode())
        raise Reply(404, {'code': 'PGRST202', 'message': f"Could not find the function public.{name}({', '.join(b)}) in the schema cache", 'details': None, 'hint': None})

    # ---- Dateien ----
    def _sterr(self, status, error, message):
        return Reply(400 if self.storage_errors_as_400 else status, {'statusCode': str(status), 'error': error, 'message': message})

    def _visible(self, uid, bucket, names=None):
        rows = self._as(uid, lambda: self.db.run("select name from storage.objects where bucket_id=$1 and ($2::json is null or name in (select json_array_elements_text($2::json))) order by name", bucket, None if names is None else json.dumps(names)))
        return [n for n, in rows]

    def _storage(self, uid, method, path, h, body):
        head, _, rest = path.partition('/')
        special = head if head in ('sign', 'list', 'authenticated', 'info', 'public', 'copy', 'move', 'upload') else ''
        bucket, _, name = (rest if special else path).partition('/'); bucket, name = unquote(bucket), unquote(name)
        k = self.db.run('select file_size_limit,to_json(allowed_mime_types) from storage.buckets where id=$1', bucket)
        if not k: raise self._sterr(404, 'Bucket not found', 'Bucket not found')
        missing = self._sterr(404, 'not_found', 'Object not found')
        if method == 'POST' and special == 'sign':
            b = self._json(body, {}); ttl = b.get('expiresIn')
            if not isinstance(ttl, int) or ttl < 1: raise self._sterr(400, 'Error', "body must have required property 'expiresIn'")
            def link(n):
                tok = uuid.uuid4().hex; self.signed[tok] = (bucket, n, time.time() + ttl)
                return f'/object/sign/{quote(bucket)}/{quote(n)}?token={tok}'
            if name:
                if not self._visible(uid, bucket, [name]): raise missing
                raise Reply(200, {'signedURL': link(name)})
            ok = set(self._visible(uid, bucket, b.get('paths') or []))
            raise Reply(200, [{'error': None, 'path': n, 'signedURL': link(n)} if n in ok else {'error': 'Either the object does not exist or you do not have access to it', 'path': n, 'signedURL': None} for n in b.get('paths') or []])
        if method == 'POST' and special == 'list':
            b = self._json(body, {}); pre = (b.get('prefix') or '').strip('/'); pre += '/' if pre else ''; out = {}
            for n in self._visible(uid, bucket):
                if not n.startswith(pre): continue
                first, _, more = n[len(pre):].partition('/')
                if b.get('search') and b['search'].lower() not in first.lower(): continue
                m = self.blobs.get((bucket, n))
                out[first] = {'name': first, 'id': None, 'created_at': None, 'updated_at': None, 'metadata': None} if more else \
                    {'name': first, 'id': str(uuid.uuid5(uuid.NAMESPACE_URL, bucket + '/' + n)), 'created_at': m and m['at'], 'updated_at': m and m['at'], 'metadata': m and {'size': len(m['data']), 'mimetype': m['type']}}
            o = int(b.get('offset') or 0); srt = b.get('sortBy') or {}
            l = sorted(out.values(), key=lambda x: str(x.get(srt.get('column') or 'name') or ''), reverse=srt.get('order') == 'desc')
            raise Reply(200, l[o:o + int(b.get('limit') or 100)])
        if method == 'DELETE' and not special:
            names = [name] if name else self._json(body, {}).get('prefixes')
            if not names: raise self._sterr(400, 'Error', "body must have required property 'prefixes'")
            gone = [n for n, in self._as(uid, lambda: self.db.run('delete from storage.objects where bucket_id=$1 and name in (select json_array_elements_text($2::json)) returning name', bucket, json.dumps(names)))]
            for n in gone: self.blobs.pop((bucket, n), None)
            if name and not gone: raise missing
            raise Reply(200, {'message': 'Successfully deleted'} if name else [{'name': n, 'bucket_id': bucket} for n in gone])
        if method == 'GET' and special in ('', 'authenticated') and name:
            if not self._visible(uid, bucket, [name]): raise missing
            self._send(bucket, name, h)
        if method in ('POST', 'PUT') and not special and name:
            t = h.get('content-type', 'application/octet-stream').split(';')[0].strip().lower(); limit, types = k[0]
            if not re.fullmatch(r"[\w/!\-.*'() &$@=;:+,?]+", name, re.A): raise self._sterr(400, 'InvalidKey', f'Invalid key: {name}')
            if types and not any(t == x or x.endswith('/*') and t.startswith(x[:-1]) for x in json.loads(types)): raise self._sterr(415, 'invalid_mime_type', f'mime type {t} is not supported')
            if limit and len(body) > int(limit): raise self._sterr(413, 'Payload too large', 'The object exceeded the maximum allowed size')
            if method == 'PUT' and not self._visible(uid, bucket, [name]): raise missing
            up = method == 'PUT' or h.get('x-upsert') == 'true'
            self._as(uid, lambda: self.db.run('insert into storage.objects(bucket_id,name) values($1,$2)' + (' on conflict(bucket_id,name) do update set name=excluded.name' if up else ''), bucket, name))
            self.blobs[bucket, name] = {'data': body, 'type': t, 'at': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())}
            raise Reply(200, {'Key': f'{bucket}/{name}', 'Id': str(uuid.uuid5(uuid.NAMESPACE_URL, f'{bucket}/{name}'))})
        raise Reply(404, {'statusCode': '404', 'error': 'Not Found', 'message': f'Route {method}:/object/{path} not found'})

    def _signed(self, path, args, h):
        bucket, _, name = unquote(path).partition('/'); s = self.signed.get(args.get('token'))
        if not s or s[:2] != (bucket, name): raise self._sterr(400, 'InvalidJWT', 'Invalid Compact JWS')
        if s[2] < time.time(): raise self._sterr(400, 'InvalidJWT', '"exp" claim timestamp check failed')
        if not self.db.run('select 1 from storage.objects where bucket_id=$1 and name=$2', bucket, name): raise self._sterr(404, 'not_found', 'Object not found')
        self._send(bucket, name, h)

    def _send(self, bucket, name, h):
        f = self.blobs.get((bucket, name))
        if not f: raise self._sterr(404, 'not_found', 'Object not found')
        d, n = f['data'], len(f['data']); head = {'accept-ranges': 'bytes', 'cache-control': 'max-age=3600'}
        m = re.fullmatch(r'bytes=(\d*)-(\d*)', h.get('range', '').strip())
        if not m or not (m[1] or m[2]): raise Reply(200, body=d, type=f['type'], headers=head)
        a, z = (int(m[1]), min(int(m[2] or n - 1), n - 1)) if m[1] else (max(0, n - int(m[2])), n - 1)
        if a > z: raise Reply(416, body=b'', headers={**head, 'content-range': f'bytes */{n}'})
        raise Reply(206, body=d[a:z + 1], type=f['type'], headers={**head, 'content-range': f'bytes {a}-{z}/{n}'})


def selfcheck():
    from playwright.sync_api import sync_playwright
    t0, bad, N = time.time(), 0, 0

    def ok(name, got, want):
        nonlocal bad, N
        N += 1; bad += got != want
        print('ok    ' if got == want else 'FEHLER', name, '' if got == want else f'-> {str(got)[:300]} statt {want}')
    JS = """async([m,p,b,h,raw])=>{try{const o={method:m,headers:{apikey:'k',...h}};
      if(raw!=null)o.body=typeof raw=='number'?new Blob([new Uint8Array(raw)]):new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))]);
      else if(b!=null){o.body=JSON.stringify(b);o.headers['Content-Type']='application/json'}
      const r=await fetch('https://test.supabase.co'+p,o),x=await r.text();let d=null;try{d=JSON.parse(x)}catch(e){d=x||null}
      return {s:r.status,d,c:d&&(d.error_code||d.code),n:x.length,range:r.headers.get('content-range')}}catch(e){return {s:0}}}"""
    with Fake() as fake, sync_playwright() as p:
        print(f'Start {time.time() - t0:.1f}s'); br = p.chromium.launch(); blank = {'index.html': '<!doctype html><title>x</title>'}
        g = fake.phone(br, blank); tok = {}

        def call(who, m, path, b=None, raw=None, **h):
            h = {k.replace('_', '-'): v for k, v in h.items()}
            if who: h['Authorization'] = 'Bearer ' + tok.get(who, who)
            return g.evaluate(JS, [m, path, b, h, base64.b64encode(raw).decode() if isinstance(raw, bytes) else raw])
        mini = {'prefer': 'return=minimal'}; ign = {'prefer': 'return=minimal,resolution=ignore-duplicates'}
        fake.anon_enabled = False; r = call(None, 'POST', '/auth/v1/signup', {'data': {}}); ok('Anmeldung aus', (r['s'], r['c']), (422, 'anonymous_provider_disabled')); fake.anon_enabled = True
        U, ref = {}, {}
        for n in 'abc':
            r = call(None, 'POST', '/auth/v1/signup', {'data': {}})['d']; tok[n], U[n], ref[n] = r['access_token'], r['user']['id'], r['refresh_token']
            ok('Profil ' + n, call(n, 'POST', '/rest/v1/profiles', {'id': U[n], 'username': 'User_' + n, 'age_ok': True, 'privacy_ok': True}, **mini)['s'], 201)
        a, b, c = U['a'], U['b'], U['c']; prof = lambda **k: {'id': c, 'username': 'x_y', 'age_ok': True, 'privacy_ok': True, **k}
        r = call('b', 'PATCH', f'/rest/v1/profiles?id=eq.{b}', {'username': 'USER_A'}, **mini); ok('Name vergeben', (r['s'], r['c']), (409, '23505'))
        r = call('b', 'PATCH', f'/rest/v1/profiles?id=eq.{b}', {'username': 'Admin'}, **mini); ok('Name verboten', (r['s'], r['c']), (400, '23514'))
        ok('Profil ändern', call('b', 'PATCH', f'/rest/v1/profiles?id=eq.{b}&select=bio', {'bio': "Hé 'x' 🚗"}, prefer='return=representation')['d'], [{'bio': "Hé 'x' 🚗"}])
        ok('fremdes Profil ändern', call('b', 'PATCH', f'/rest/v1/profiles?id=eq.{a}&select=bio', {'bio': 'x'}, prefer='return=representation')['d'], [])
        ok('ilike + neq + limit', call('a', 'GET', f'/rest/v1/profiles?select=username&username=ilike.user%5C_%25&id=neq.{a}&order=username.desc&limit=1')['d'], [{'username': 'User_c'}])
        ok('in', len(call('a', 'GET', f'/rest/v1/profiles?select=id&id=in.({a},{b})')['d']), 2)
        r = call(None, 'GET', '/rest/v1/profiles?select=id'); ok('ohne Anmeldung', (r['s'], r['c']), (401, '42501'))
        r = call('a', 'GET', '/rest/v1/profiles?select=*'); ok('gesperrte Spalten', (r['s'], r['c']), (403, '42501'))
        r = call('Quatsch', 'GET', '/rest/v1/profiles?select=id'); ok('falsches Token', r['s'], 401)
        ok('unbekannte Spalte', call('a', 'POST', '/rest/v1/likes', {'nix': 1})['c'], 'PGRST204'); ok('unbekannte Tabelle', call('a', 'GET', '/rest/v1/nix')['s'], 404)
        ok('Löschen ohne Filter', call('a', 'DELETE', '/rest/v1/likes')['c'], '21000')

        jpg = pathlib.Path(fake.jpg()).read_bytes(); mp4 = pathlib.Path(fake.mp4()).read_bytes(); img = {'Content-Type': 'image/jpeg'}
        S = '/storage/v1/object/'; put = lambda who, path, raw=jpg, **h: call(who, 'POST', S + path, raw=raw, **{**img, **h})
        ok('Upload', put('a', f'posts/{a}/1.jpg')['s'], 200); ok('Bytes unverändert', fake.blobs['posts', f'{a}/1.jpg']['data'] == jpg, True)
        ok('Upload doppelt', put('a', f'posts/{a}/1.jpg')['s'], 409); ok('fremder Ordner', put('b', f'posts/{a}/2.jpg')['s'], 403); ok('ohne Anmeldung', put(None, f'posts/{a}/2.jpg')['s'], 403)
        ok('falscher Typ', put('a', f'posts/{a}/x.svg', **{'Content-Type': 'image/svg+xml'})['s'], 415); ok('zu groß', put('a', f'posts/{a}/big.jpg', 52428801)['s'], 413); ok('falscher Bucket', put('a', f'nix/{a}/1.jpg')['s'], 404)
        fake.storage_errors_as_400 = True; r = put('a', f'posts/{a}/1.jpg'); ok('Fehler als 400', (r['s'], r['d']['statusCode']), (400, '409')); fake.storage_errors_as_400 = False
        put('a', f'chat/{a}/g.jpg'); put('a', f'posts/{a}/v/c.mp4', mp4, **{'Content-Type': 'video/mp4'})
        sign = lambda who, bucket, *ps: call(who, 'POST', S + 'sign/' + bucket, {'expiresIn': 60, 'paths': list(ps)})['d']
        r = sign('b', 'posts', f'{a}/1.jpg', f'{a}/nix.jpg'); ok('signieren', [bool(x['signedURL']) for x in r] + [bool(x['error']) for x in r], [True, False, False, True])
        ok('signiert laden', call(None, 'GET', '/storage/v1' + r[0]['signedURL'])['s'], 200); ok('falsche Signatur', call(None, 'GET', '/storage/v1' + r[0]['signedURL'] + 'x')['s'], 400)
        v = '/storage/v1' + sign('b', 'posts', f'{a}/v/c.mp4')[0]['signedURL']; n = len(mp4)
        r = call(None, 'GET', v, Range='bytes=0-9'); ok('Range', (r['s'], r['range']), (206, f'bytes 0-9/{n}')); ok('Range Ende', call(None, 'GET', v, Range='bytes=-5')['range'], f'bytes {n - 5}-{n - 1}/{n}'); ok('Range daneben', call(None, 'GET', v, Range=f'bytes={n}-')['s'], 416)
        ok('Video läuft und springt', g.evaluate("""u=>new Promise(r=>{const v=document.createElement('video');v.muted=true;v.onloadedmetadata=()=>v.currentTime=1.5;v.onseeked=()=>r([v.videoWidth,v.currentTime]);v.onerror=()=>r(v.error.message);v.src=u})""", 'https://test.supabase.co' + v), [320, 1.5])
        l = call('a', 'POST', S + 'list/posts', {'prefix': a, 'limit': 100})['d']; ok('auflisten', [(x['name'], bool(x['id'])) for x in l], [('1.jpg', True), ('v', False)])

        post = lambda f, **k: {'kind': 'shot', 'caption': 'Süß, "GT3"', 'cat': 0, 'media': [f'{f}/1.jpg', f'{f}/a,b.jpg'], 'thumb': f'{f}/1.jpg', **k}
        ok('Post mit Array', call('a', 'POST', '/rest/v1/posts', post(a), **mini)['s'], 201); ok('Post fremde Datei', call('b', 'POST', '/rest/v1/posts', post(a), **mini)['s'], 403)
        ok('mehrere Posts', call('a', 'POST', '/rest/v1/posts', [post(a, comp=True, sig='s1'), post(a, comp=True, sig='s2')], **mini)['s'], 201); ok('Turnierbild doppelt', call('b', 'POST', '/rest/v1/posts', post(b, comp=True, sig='s1'), **mini)['c'], '23505')
        f = call('b', 'POST', '/rest/v1/rpc/load_feed', {}); ok('Feed', (f['s'], len(f['d']['posts'])), (200, 3)); pid = next(x for x in f['d']['posts'] if not x['comp']); ok('Array zurück', pid['media'][1], f'{a}/a,b.jpg'); pid = pid['id']; cid = fake.sql('select id from public.posts where comp limit 1')
        r = call('b', 'POST', '/rest/v1/likes', {'post': pid}, **mini); ok('Like, leere Antwort', (r['s'], r['n']), (201, 0)); ok('Like doppelt', call('b', 'POST', '/rest/v1/likes', {'post': pid}, **mini)['s'], 409); ok('Like doppelt ignoriert', call('b', 'POST', '/rest/v1/likes', {'post': pid}, **ign)['s'], 201)
        call('b', 'DELETE', f'/rest/v1/likes?post=eq.{pid}'); ok('Like weg', fake.sql('select count(*) from public.likes'), '0')
        ok('Vote', call('b', 'POST', '/rest/v1/votes', {'post': cid, 'value': 1}, **mini)['s'], 201); ok('Super eigener Post', call('a', 'POST', '/rest/v1/supers', {'post': cid}, **mini)['s'], 403)
        ok('Kommentar', call('b', 'POST', '/rest/v1/comments', {'post': pid, 'body': 'Yo'}, **mini)['s'], 201); ok('rpc mit Argument', call('a', 'POST', '/rest/v1/rpc/load_comments', {'p': pid})['d'][0]['by']['username'], 'User_b')
        ok('rpc falsches Argument', call('a', 'POST', '/rest/v1/rpc/load_comments', {'q': pid})['c'], 'PGRST202'); ok('rpc ohne Anmeldung', call(None, 'POST', '/rest/v1/rpc/load_feed', {})['s'], 401)
        call('a', 'POST', '/rest/v1/follows', {'target': b}, **mini); call('b', 'POST', '/rest/v1/follows', {'target': a}, **mini)
        ok('Chatbild vorher', sign('b', 'chat', f'{a}/g.jpg')[0]['signedURL'], None); ok('privat', call('a', 'POST', '/rest/v1/messages', {'peer': b, 'body': 'geheim', 'media': f'{a}/g.jpg'}, **mini)['s'], 201)
        ok('Chatbild Empfänger/Dritter', [bool(sign(w, 'chat', f'{a}/g.jpg')[0]['signedURL']) for w in 'bc'], [True, False]); ok('Chat', [len(call(w, 'POST', '/rest/v1/rpc/load_chat', {'with_user': a})['d']['list']) for w in 'bc'], [1, 0])
        ok('globaler Chat ohne Argument', call('c', 'POST', '/rest/v1/rpc/load_chat', {})['d']['list'], [])
        r = [call('c', 'POST', '/rest/v1/messages', {'body': 'x'}, **mini) for _ in range(21)][-1]; ok('Spam-Bremse', (r['s'], r['c']), (400, 'P0429'))
        ok('melden doppelt ohne on_conflict', [call('c', 'POST', '/rest/v1/reports', {'kind': 'post', 'target': pid}, **ign)['s'] for _ in '12'][1] in (403, 409), True)

        fake.delay_ms = 300; t = time.time(); call('a', 'POST', '/rest/v1/rpc/load_notes', {}); ok('Verzögerung', time.time() - t >= .3, True); fake.delay_ms = 0
        fake.offline = True; ok('offline', call('a', 'GET', '/rest/v1/profiles?select=id')['s'], 0); fake.offline = False
        fake.expire(); r = call('a', 'GET', '/rest/v1/profiles?select=id'); ok('abgelaufen', (r['s'], r['c']), (401, 'PGRST303'))
        for n in 'abc': tok[n] = call(None, 'POST', '/auth/v1/token?grant_type=refresh_token', {'refresh_token': ref[n]})['d']['access_token']
        ok('erneuert', call('a', 'GET', '/rest/v1/profiles?select=id')['s'], 200)
        ok('fremde Datei löschen', call('b', 'DELETE', S + 'posts', {'prefixes': [f'{a}/1.jpg']})['d'], []); ok('Datei löschen', len(call('a', 'DELETE', S + 'posts', {'prefixes': [f'{a}/1.jpg', f'{a}/nix']})['d']), 1)
        ok('Konto löschen', call('a', 'POST', '/rest/v1/rpc/delete_my_account', {})['s'], 204); ok('Posts weg', fake.sql('select count(*) from public.posts'), '0'); ok('Token tot', call(None, 'POST', '/auth/v1/token?grant_type=refresh_token', {'refresh_token': ref['a']})['s'], 400)
        ok('keine Probleme', fake.problems(g), [])

        x = fake.phone(br, {'index.html': '<!doctype html><meta http-equiv="Content-Security-Policy" content="img-src \'none\'"><img src="https://boese.example/1.png"><script>fetch("https://boese.example/2").catch(()=>{});nix()</script>'})
        x.wait_for_timeout(200); ok('Fehler, CSP und Fremdes erkannt', (len(x.errors), len(x.csp), x.foreign), (1, 1, ['GET https://boese.example/2'])); fake.pages.remove(x)
        h = fake.phone(br); h.wait_for_selector('#un'); h.fill('#un','Lukas_H2r');h.fill('#up','test-passwort'); h.check('#c1'); h.check('#c2'); h.click('#ug'); h.wait_for_selector('nav button')
        ok('echte App meldet sich an', fake.sql("select count(*) from public.profiles where username='Lukas_H2r'"), '1'); ok('echte App sauber', fake.problems(h), [])
        br.close()
    print(f'{N} Prüfungen in {time.time() - t0:.1f}s:', 'ALLES OK' if not bad else f'{bad} FEHLER')
    return bad


if __name__ == '__main__':
    raise SystemExit(1 if selfcheck() else 0)
