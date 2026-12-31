"""Pocket Park games, served over a home network."""

import argparse
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from ipaddress import IPv4Address, IPv4Network
from pathlib import Path
import random
import socket
from urllib.parse import parse_qs, urlencode, urlsplit


ROOT = Path(__file__).resolve().parent
PORT = 8097
PRIVATE_NETWORKS = tuple(
    IPv4Network(network)
    for network in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
)

GAMES = {
    "rally": ("Orchard Rally", "Race three laps.", "yellow"),
    "bubbles": ("Bubble Pop", "Point at the bubble and pop it.", "aqua"),
    "glow": ("Wait for the Glow", "Tap when the firefly lights up.", "lilac"),
    "trail": ("Frog Trail", "Hop along the numbered stones.", "mint"),
    "picture": ("Picture Match", "Find the same picture.", "peach"),
    "memory": ("Memory Pairs", "Flip cards to find pairs.", "blue"),
    "train": ("Pattern Train", "Pick the next train car.", "yellow"),
}
PICTURES = ("Sun", "Leaf", "Star", "Berry", "Moon", "Frog")
TRAIN_CARS = ("Sun", "Leaf", "Star")
PATTERNS = (
    ((0, 1, 0, 1), 0),
    ((1, 2, 1, 2), 1),
    ((2, 2, 0, 2, 2), 0),
    ((0, 1, 1, 0, 1), 1),
    ((2, 0, 1, 2, 0), 1),
)
FROG_PATHS = (
    (0, 3, 4, 7, 8),
    (2, 1, 4, 3, 6),
    (6, 7, 4, 5, 2),
    (8, 5, 4, 1, 0),
)


def href(game="", **state):
    if not game:
        return "/"
    return "/?" + escape(urlencode({"game": game, **state}), quote=True)


def art(name, alt="", css=""):
    return f'<img class="{css}" src="/art/{name}.png" alt="{escape(alt, quote=True)}">'


def icon(name, css=""):
    return art(name.lower(), "", css)


def page(body, game=""):
    title = GAMES[game][0] if game else "Pocket Park"
    back = '<a class="back" href="/">&larr; All games</a>' if game else ""
    top = (
        f'<div class="top">{back}<span class="small-name">Pocket Park</span></div>'
        if game else ""
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<link rel="stylesheet" href="/park.css?v=4">
</head>
<body>
<div class="shell {'game' if game else 'home'}">{top}{body}</div>
</body>
</html>"""


def home():
    cards = []
    for game, (title, description, color) in GAMES.items():
        cards.append(
            f'<a class="card {color}" href="{href(game)}">'
            f'{art(game, css="card-art")}<strong>{title}</strong>'
            f'<span>{description}</span></a>'
        )
    return page(
        '<div class="hero"><h1>Pocket Park</h1>'
        '<p>Pick a game.</p></div>'
        '<div class="menu">' + "".join(cards) + '</div>'
        '<p class="controls"><b>D-pad</b> Move &nbsp;&nbsp; '
        '<b>&times;</b> Select</p>'
    )


def number(query, key, low, high, default):
    try:
        value = int(query.get(key, [""])[0])
    except ValueError:
        return default
    return value if low <= value <= high else default


def progress(done, goal):
    lights = "".join(
        '<span class="dot%s"></span>' % (" lit" if index < done else "")
        for index in range(goal)
    )
    return f'<p class="progress">{lights}<span class="count">{done} / {goal}</span></p>'


def header(game, prompt, done, goal):
    title = GAMES[game][0]
    return f"<h1>{title}</h1><p class='prompt'>{prompt}</p>{progress(done, goal)}"


def complete(game, message):
    return page(
        '<div class="finish">'
        f'{icon("Star", "winner")}<h1>{message}</h1>'
        f'<a class="action" href="{href(game)}">Play again</a>'
        '</div>',
        game,
    )


def choice(url, name, extra=""):
    return (
        f'<a class="choice {extra}" href="{url}">'
        f'{icon(name, "token")}<span>{name}</span></a>'
    )


def picture_choices(target, seed, step):
    choices = random.Random(seed * len(PICTURES) + step).sample(
        [name for name in PICTURES if name != target], 2
    )
    choices.insert((seed + step) % 3, target)
    return choices


def picture(query):
    goal = 5
    step = number(query, "step", 0, goal - 1, 0)
    seed = number(query, "seed", 0, 99999, None)
    if seed is None:
        seed = random.randrange(100000)
    targets = random.Random(seed).sample(PICTURES, goal)
    picked = number(query, "pick", 0, 2, None)
    feedback = "Find this picture."
    target = targets[step]
    choices = picture_choices(target, seed, step)
    if picked is not None:
        if choices[picked] != target:
            feedback = "Try another picture."
        else:
            step += 1
            if step == goal:
                return complete("picture", "You found them all!")
            target = targets[step]
            choices = picture_choices(target, seed, step)
            feedback = "Good match! Find this one."
    links = "".join(
        choice(href("picture", step=step, seed=seed, pick=index), name)
        for index, name in enumerate(choices)
    )
    return page(
        header("picture", feedback, step, goal)
        + f'<div class="sample">{icon(target, "token")}</div>'
        + f'<div class="choices">{links}</div>',
        "picture",
    )


def memory(query):
    deck = query.get("deck", [""])[0]
    if sorted(deck) != list("001122"):
        cards = list("001122")
        random.shuffle(cards)
        deck = "".join(cards)
    matched = number(query, "matched", 0, 7, 0)
    first = number(query, "first", -1, 5, -1)
    picked = number(query, "pick", 0, 5, None)
    second = -1
    note = "Flip any card."
    if first != -1 and matched & (1 << int(deck[first])):
        first = -1
    if picked is not None and not matched & (1 << int(deck[picked])):
        if first == -1:
            first = picked
        elif picked != first:
            if deck[picked] == deck[first]:
                matched |= 1 << int(deck[picked])
                first = -1
                note = "A pair! Pick another card."
            else:
                second = picked
                note = "Different pictures. Ready to try again?"
    if second == -1 and first != -1:
        note = "Flip a second card."
    if matched == 7:
        return complete("memory", "You found every pair!")
    links = []
    for index, value in enumerate(deck):
        solved = bool(matched & (1 << int(value)))
        showing = solved or index in (first, second)
        if showing:
            picture_name = PICTURES[int(value)]
            tag = f'<span class="tile face{" solved" if solved else ""}">'
            links.append(
                f'{tag}{icon(picture_name, "token")}'
                f'<span>{picture_name}</span></span>'
            )
        elif second != -1:
            links.append('<span class="tile closed">?</span>')
        else:
            url = href("memory", deck=deck, matched=matched, first=first, pick=index)
            links.append(
                f'<a class="tile closed" href="{url}" aria-label="Flip card {index + 1}">?</a>'
            )
    next_link = ""
    if second != -1:
        url = href("memory", deck=deck, matched=matched)
        next_link = f'<a class="action flip" href="{url}">Turn cards back over</a>'
    return page(
        header("memory", note, sum(bool(matched & (1 << index)) for index in range(3)), 3)
        + '<div class="board"><div>' + "".join(links[:3]) + '</div><div>'
        + "".join(links[3:]) + '</div></div>' + next_link,
        "memory",
    )


def train(query):
    goal = len(PATTERNS)
    step = number(query, "step", 0, goal, 0)
    picked = number(query, "pick", 0, 2, None)
    note = "Which car comes next?"
    if step < goal and picked is not None:
        if picked == PATTERNS[step][1]:
            step += 1
            note = "That's it! Which car comes next now?"
        else:
            note = "Look at the pattern and try another car."
    if step == goal:
        return complete("train", "All aboard!")
    cars = "".join(
        f'<span class="car">{icon(TRAIN_CARS[value])}</span>'
        for value in PATTERNS[step][0]
    )
    links = "".join(
        choice(href("train", step=step, pick=index), name)
        for index, name in enumerate(TRAIN_CARS)
    )
    return page(
        header("train", note, step, goal)
        + '<div class="track"><span class="engine">' + art("engine", "Engine")
        + '</span>' + cars + '<span class="car missing">?</span></div>'
        + f'<div class="choices">{links}</div>',
        "train",
    )


def play_grid(name, cells, columns):
    rows = (
        "<div>" + "".join(cells[index:index + columns]) + "</div>"
        for index in range(0, len(cells), columns)
    )
    return f'<div class="play-grid {name}">' + "".join(rows) + "</div>"


def bubbles(query):
    goal = 5
    step = number(query, "step", 0, goal - 1, 0)
    seed = number(query, "seed", 0, 99999, None)
    if seed is None:
        seed = random.randrange(100000)
    targets = random.Random(seed).sample(range(6), goal)
    picked = number(query, "pick", 0, 5, None)
    note = "Find and pop the bubble."
    if picked == targets[step]:
        step += 1
        if step == goal:
            return complete("bubbles", "You popped every bubble!")
        note = "Pop! Where is the next one?"
    elif picked is not None:
        note = "Try the spot with the bubble."
    cells = []
    for index in range(6):
        occupied = index == targets[step]
        url = href("bubbles", step=step, seed=seed, pick=index)
        name = "Pop the bubble" if occupied else f"Empty spot {index + 1}"
        sprite = art("bubble", css="bubble") if occupied else '<span class="ripple"></span>'
        state = " has-bubble" if occupied else ""
        cells.append(
            f'<a class="grid-cell{state}" href="{url}" aria-label="{name}">{sprite}</a>'
        )
    return page(
        header("bubbles", note, step, goal) + play_grid("bubble-pond", cells, 3),
        "bubbles",
    )


def trail(query):
    path_id = number(query, "path", 0, len(FROG_PATHS) - 1, None)
    if path_id is None:
        path_id = random.randrange(len(FROG_PATHS))
    path = FROG_PATHS[path_id]
    goal = len(path)
    step = number(query, "step", 0, goal - 1, 0)
    picked = number(query, "pick", 0, 8, None)
    correct = picked == path[step]
    if correct:
        step += 1
        if step == goal:
            return complete("trail", "Frog made it across!")
    note = f"Hop to stone {step + 1}." if step else "Hop to stone 1 to begin."
    if picked is not None and not correct:
        note = f"One stone at a time. Try {step + 1}."
    steps = {cell: order for order, cell in enumerate(path)}
    cells = []
    for index in range(9):
        order = steps.get(index)
        if order is None:
            cells.append('<span class="grid-cell water"><span class="ripple"></span></span>')
        elif order < step:
            frog = art("frog", "Frog", css="frog") if order == step - 1 else order + 1
            cells.append(f'<span class="grid-cell hopped">{frog}</span>')
        else:
            url = href("trail", path=path_id, step=step, pick=index)
            cells.append(f'<a class="grid-cell stone" href="{url}">{order + 1}</a>')
    return page(header("trail", note, step, goal) + play_grid("frog-pond", cells, 3), "trail")


def glow(_query):
    return page(
        """<h1>Wait for the Glow</h1>
<p class="prompt" id="glow-prompt" aria-live="polite">Enable JavaScript to play.</p>
<p class="glow-count" id="glow-count">0 / 5 glows</p>
<div class="glow-garden">
  <a id="glow-button" class="glow-button" href="#glow-button" style="display:none">
    <img id="glow-bug" src="/art/firefly.png" alt="">
    <strong id="glow-label">Start</strong>
  </a>
</div>
<script src="/glow.js"></script>""",
        "glow",
    )


def rally(_query):
    return page(
        """<h1 class="race-title">Orchard Rally</h1>
<div class="race">
  <div class="race-hud">
    <span id="race-lap">Lap 1 / 3</span>
    <span id="race-place">4th / 4</span>
    <span id="race-boost">Boosts 0</span>
  </div>
  <div class="race-stage" id="race-stage">
    <canvas id="race-track" width="480" height="254" aria-label="Orchard Rally racetrack">
      This browser needs Canvas to show the racetrack.
    </canvas>
    <div class="race-overlay" id="race-overlay">
      <div class="race-panel">
        <p id="race-message">Enable JavaScript in the browser to race.</p>
        <a class="action" id="race-start" href="#race-stage" style="display:none">Start race</a>
      </div>
    </div>
  </div>
  <div id="race-controls" class="race-controls" style="display:none">
    <a class="steer" id="steer-left" href="#race-stage">&larr; Left</a>
    <a class="steer" id="steer-middle" href="#race-stage">Middle</a>
    <a class="steer" id="steer-right" href="#race-stage">Right &rarr;</a>
    <a class="race-pause" id="race-pause" href="#race-stage">Pause</a>
  </div>
  <p class="race-help">Move the pointer over the track, or select a lane with the D-pad and &times;.</p>
</div>
<script src="/rally.js"></script>""",
        "rally",
    )


PLAY = {
    "rally": rally,
    "bubbles": bubbles,
    "glow": glow,
    "trail": trail,
    "picture": picture,
    "memory": memory,
    "train": train,
}
STATIC = {
    "/park.css": ("text/css; charset=utf-8", (ROOT / "park.css").read_bytes()),
    **{
        f"/{name}": ("application/javascript; charset=utf-8", (ROOT / name).read_bytes())
        for name in ("rally.js", "glow.js")
    },
    **{
        f"/art/{file.name}": ("image/png", file.read_bytes())
        for file in (ROOT / "art").glob("*.png")
    },
}


class ParkHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.respond()

    def do_HEAD(self):
        self.respond(head_only=True)

    def respond(self, head_only=False):
        try:
            url = urlsplit(self.path)
            query = parse_qs(url.query, max_num_fields=20)
        except ValueError:
            self.send_error(400)
            return
        if url.path == "/":
            play = PLAY.get(query.get("game", [""])[0])
            content = (play(query) if play else home()).encode("utf-8")
            mime = "text/html; charset=utf-8"
        elif url.path in STATIC:
            mime, content = STATIC[url.path]
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store" if url.path == "/" else "max-age=3600")
        self.end_headers()
        if not head_only:
            self.wfile.write(content)

    def log_message(self, *_):
        pass


def lan_address():
    # Selecting a UDP route does not send anything to the destination.
    candidates = []
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as route:
        try:
            route.connect(("192.0.2.1", 80))
            candidates.append(route.getsockname()[0])
        except OSError:
            pass
    try:
        candidates.extend(socket.gethostbyname_ex(socket.gethostname())[2])
    except OSError:
        pass
    for address in candidates:
        if any(IPv4Address(address) in network for network in PRIVATE_NETWORKS):
            return address
    return "127.0.0.1"


def main():
    cli = argparse.ArgumentParser(description="Run Pocket Park on your home network.")
    cli.add_argument("--host", type=IPv4Address, help="Local IPv4 interface to listen on")
    cli.add_argument("--port", type=int, default=PORT)
    args = cli.parse_args()
    address = str(args.host) if args.host else lan_address()
    if not 1 <= args.port <= 65535:
        cli.error("--port must be between 1 and 65535")
    try:
        with ThreadingHTTPServer((address, args.port), ParkHandler) as server:
            print("\n  POCKET PARK\n", flush=True)
            if IPv4Address(address).is_loopback:
                print("  No home-network address found. This address works only on this computer.")
            else:
                print("  On your PS3, open Network > Internet Browser and press START.")
            print(f"  Enter http://{address}:{args.port}/\n", flush=True)
            print("  Keep this window open while you play. Press Ctrl+C to stop.", flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
    except OSError as error:
        cli.exit(1, f"Could not start Pocket Park at {address}:{args.port}. {error}\n")


if __name__ == "__main__":
    main()
