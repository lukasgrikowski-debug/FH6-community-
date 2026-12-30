P=de.fh6community.app
cat > srv.py <<'PY'
from http.server import *
class H(BaseHTTPRequestHandler):
    def do_POST(s):
        b=s.rfile.read(int(s.headers['content-length']));print(s.path,s.headers.get('apikey'),len(b),flush=True);r='{"new":[{"k":"nl","n":3,"by":"Mika"},{"k":"nm","n":1,"by":"Tarek"}]}'.encode()
        s.send_response(200);s.send_header('content-length',str(len(r)));s.end_headers();s.wfile.write(r)
    def log_message(s,*a): pass
HTTPServer(('0.0.0.0',8099),H).serve_forever()
PY
python3 srv.py > server.txt 2>&1 &
SP=$!
adb install android/out/FH6-Community.apk > install.txt 2>&1
adb shell am start -W -n $P/.MainActivity; sleep 15; adb exec-out screencap -p > 1.png
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb shell am force-stop $P
adb push push.xml /data/local/tmp/push.xml; adb shell chmod 644 /data/local/tmp/push.xml
adb shell run-as $P mkdir -p shared_prefs; adb shell run-as $P cp /data/local/tmp/push.xml shared_prefs/push.xml; adb shell run-as $P cat shared_prefs/push.xml > prefs.txt 2>&1
adb shell am start -W -n $P/.MainActivity; sleep 8
adb shell cmd jobscheduler run -f $P 7 > job.txt 2>&1; sleep 4; echo "App sichtbar: $(wc -l < server.txt)" >> job.txt
adb shell input keyevent HOME; sleep 3
adb shell cmd jobscheduler run -f $P 7 >> job.txt 2>&1; sleep 8; echo "im Hintergrund: $(wc -l < server.txt)" >> job.txt
adb shell am kill $P; sleep 2; echo "pid: $(adb shell pidof $P)" >> job.txt; adb shell cmd jobscheduler run -f $P 7 >> job.txt 2>&1; sleep 8; echo "App beendet: $(wc -l < server.txt)" >> job.txt
adb shell dumpsys notification --noredact | grep -E "android.text=|android.title=" > note.txt
adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p > 2.png
adb logcat -d | grep -E "AndroidRuntime|FATAL|chromium.*Uncaught" | tail -30 > log.txt
kill $SP; true
