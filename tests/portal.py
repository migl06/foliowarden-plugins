"""An invented stand-in for the Traders Place portal: login with SMS code, a notice, two depots, paged bookings, a mailbox."""

import http.server
import threading

OPT = lambda s: "".join(f"<option value='{v}' {'selected' if v == s else ''}>{n}</option>" for v, n in (("1", "Hauptdepot"), ("2", "Zweitdepot")))
LOGIN = """<select name=countrycode id=countrycode><option value=0049>DE<option value=0043>AT</select><input id=c_loginPhoneNo><input id=c_loginPin type=password>
<button onclick="tan.hidden=false">SMS-TAN anfordern</button><div id=tan hidden><input id=c_loginTan placeholder=TAN><button onclick="if(c_loginTan.value=='123456'&&countrycode.value=='0043'&&c_loginPhoneNo.value=='6601234567'&&c_loginPin.value=='11111')location='/notice';else location='/wrong'">Anmelden</button></div>"""


def home(d):
    rows = {
        "1": [("MUSTER AG NA O.N.", "10,00 Stk.", "1.200,00 EUR", "20,00 %"), ("Beispiel Corp. DL-,01", "2,5 Stk.", "250,00 EUR", "-50,00 %")],
        "2": [("MUSTER AG NA O.N.", "5 Stk.", "600,00 EUR", "20,00 %")],
    }[d]
    return (
        f"""<select id=secAccountId onchange="location='/group/guest/home?d='+this.value">{OPT(d)}</select><a href='/post?goToPostbox=1'>Postbox</a>
<div id=x_SEC_ACCOUNT_BALANCE_1>"""
        + "".join(
            f"<div class=c_widgetDataRow1><a id=q_selectItemFactSheetActionURL>{n}</a><span id=q_formattedNumbers>{s}</span><span id=q_formattedClosedTradeAmount>{v}</span><span id=q_formattedRelativeProfit>{g}</span> Stk</div>"
            for n, s, v, g in rows
        )
        + f"""</div>
<button id=secAccountTransactionWidget_goToSecAccountTransactionButton onclick="location='/tx?d={d}'">Mehr</button>"""
    )


def tx(d, all, p):
    R = {
        ("1", "1"): [("05.01.2026", "MUSTER AG NA O.N. XX0000000001", "10 Stk. 100,00", "0,00 EUR 0,99 EUR", "x", "Kauf 111.222")],
        ("1", "2"): [("06.01.2026", "Beispiel Corp. DL-,01 XX0000000002", "2,5 Stk. 200,00", "0,00 EUR 0,99 EUR", "x", "Kauf 111.333")],
        ("2", "1"): [("07.01.2026", "MUSTER AG NA O.N. XX0000000001", "5 Stk. 100,00", "0,00 EUR 0,99 EUR", "x", "Kauf 111.444")],
    }
    rows = R.get((d, p), []) if all else []
    tot = {"111.222": "1.000,99", "111.333": "500,99", "111.444": "500,99"}
    body = "".join("<tr>" + "".join(f"<td>{c if c!='x' else '1.000,00 EUR '+tot[r[5].split()[1]]+' EUR'}</td>" for c in r) + "</tr>" for r in rows)
    nxt = f"<div class=c_paginationNext><a href='/tx?d={d}&all=1&p=2'>Nächste</a></div>" if all and d == "1" and p == "1" else ""
    sel = "selected" if all else ""
    return f"""<select id=c_accountTimeFrame onchange="location='/tx?d={d}&all='+this.value"><option value=''>1 Monat<option value=1 {sel}>Gesamt</select><table id=c_depotumsaetzeTable>{body}</table>{nxt}"""


class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s):
        from urllib.parse import urlsplit, parse_qs

        u = urlsplit(s.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        ct = "text/html; charset=utf-8"
        if u.path.endswith("/login"):
            b = LOGIN
        elif u.path == "/notice":
            b = "<button id=readNotificationBtn onclick=\"location='/group/guest/home'\">Gelesen</button>"
        elif u.path == "/wrong":
            b = "<div class=c_error>TAN falsch</div>"
        elif u.path == "/group/guest/home":
            b = home(q.get("d", "1"))
        elif u.path == "/tx":
            b = tx(q["d"], q.get("all") == "1", q.get("p", "1"))
        elif u.path == "/post":
            b = "<select id=filterPostboxFolder><option value=1>Posteingang<option value=2>Archiv</select><input id=c_timeFrameDateStart><button id=eBoxFormFilterSubmit onclick='return false'></button><table><tr><td>Abrechnung</td><td>Kauf per 05.01.2026</td><td><button id=DETAILS_77 data-url='/doc'>Details</button></td></tr></table>"
        elif u.path == "/doc":
            b = "<a href='/doc?action=delete'>x</a><a href='/file'>PDF</a>"
        elif u.path == "/file":
            b = "%PDF-1.4 invented"
            ct = "application/pdf"
        else:
            b = ""
        s.server.seen.append(s.path)
        s.send_response(200)
        s.send_header("Content-Type", ct)
        s.end_headers()
        s.wfile.write(b.encode())

    def log_message(s, *a):
        pass


def serve():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    srv.seen = []
    srv.handle_error = lambda *a: None
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv
