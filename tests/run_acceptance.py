#!/usr/bin/env python3
"""اختبارات القبول عبر Firefox Marionette. استخدم ملف تعريف منفصلًا."""
import json, os, re, socket, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, 'src', 'index.html')
PROFILE = os.environ.get('MIZAN_TEST_PROFILE', os.path.join(ROOT, '.test-profile'))
TEST = os.path.join(ROOT, 'tests', 'acceptance.js')

def rp(s):
    buf = b''
    while b':' not in buf:
        c = s.recv(1)
        if not c: raise ConnectionError('closed')
        buf += c
    n, _, rest = buf.partition(b':'); n = int(n); data = rest
    while len(data) < n: data += s.recv(n - len(data))
    return json.loads(data.decode())

def send(s, i, name, params):
    p = json.dumps([0, i, name, params]).encode()
    s.sendall(str(len(p)).encode() + b':' + p)

def main():
    os.makedirs(PROFILE, exist_ok=True)
    with open(os.path.join(PROFILE, 'user.js'), 'w', encoding='utf-8') as f:
        f.write('user_pref("marionette.enabled", true);\nuser_pref("marionette.port", 2828);\n')
    proc = subprocess.Popen(['firefox','--headless','--marionette','--no-remote','--profile',PROFILE,'about:blank'],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    s = None
    for _ in range(60):
        try: s = socket.create_connection(('127.0.0.1', 2828), timeout=1); break
        except Exception: time.sleep(0.25)
    if not s:
        print('تعذّر الاتصال بـ Marionette'); proc.kill(); sys.exit(1)
    s.settimeout(90); rp(s)
    send(s, 0, 'WebDriver:NewSession', {'capabilities': {}}); rp(s)
    send(s, 1, 'WebDriver:Navigate', {'url': 'file://' + HTML}); rp(s); time.sleep(2)
    script = open(TEST, encoding='utf-8').read()
    send(s, 2, 'WebDriver:ExecuteAsyncScript', {'script': script, 'args': [], 'timeout': 60000})
    resp = rp(s); proc.kill()
    result = resp[3]
    if isinstance(result, dict) and 'value' in result: result = result['value']
    tests = json.loads(result)
    passed = sum(1 for t in tests if t['pass'])
    for t in tests:
        print(('PASS ' if t['pass'] else 'FAIL ') + t['name'] + ((' :: ' + t['info']) if t['info'] and not t['pass'] else ''))
    print(f'\n=== {passed}/{len(tests)} passed ===')
    sys.exit(0 if passed == len(tests) else 1)

if __name__ == '__main__': main()
