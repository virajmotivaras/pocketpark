/* Plain browser events and Canvas 2D for the PS3's older WebKit browser. */
(function () {
    "use strict";

    var W = 480;
    var H = 254;
    var VIEW = 174;
    var LAP = 590;
    var LAPS = 3;
    var FINISH = LAP * LAPS;
    var ROAD_STEP = 6;
    var LANES = [-0.62, 0, 0.62];
    var PICKUPS = [[57, 0], [122, -1], [184, 1], [261, 0], [347, 1], [417, -1], [497, 0]];
    var PLACE = ["1st", "2nd", "3rd", "4th"];
    var KARTS = [
        ["#e66644", "#9d3e2f", "#fff1bd"],
        ["#487cc1", "#244879", "#b6dafe"],
        ["#a678cb", "#624684", "#e7d3ff"],
        ["#45a780", "#26715c", "#b9edaa"]
    ];
    var canvas = document.getElementById("race-track");
    var scene = canvas.getContext ? canvas.getContext("2d") : null;
    var lapLabel = document.getElementById("race-lap");
    var placeLabel = document.getElementById("race-place");
    var boostLabel = document.getElementById("race-boost");
    var overlay = document.getElementById("race-overlay");
    var message = document.getElementById("race-message");
    var start = document.getElementById("race-start");
    var controls = document.getElementById("race-controls");
    var pause = document.getElementById("race-pause");
    var steering = [
        document.getElementById("steer-left"),
        document.getElementById("steer-middle"),
        document.getElementById("steer-right")
    ];
    var race;
    var timer = null;
    var previousTime = 0;
    var sky;

    if (!scene) {
        message.innerHTML = "This browser cannot draw the racetrack.";
        return;
    }

    function box(ctx, color, x, y, width, height) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, width, height);
    }

    function disc(ctx, color, x, y, radius) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2, false);
        ctx.fill();
    }

    function polygon(ctx, color, coords) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(coords[0], coords[1]);
        for (var index = 2; index < coords.length; index += 2) {
            ctx.lineTo(coords[index], coords[index + 1]);
        }
        ctx.closePath();
        ctx.fill();
    }

    function cloud(ctx, x, y, size) {
        box(ctx, "#fff9ee", x, y, size * 3.2, size * 0.65);
        disc(ctx, "#fff9ee", x + size * 0.45, y + size * 0.26, size * 0.62);
        disc(ctx, "#fff9ee", x + size * 1.4, y, size);
        disc(ctx, "#fff9ee", x + size * 2.5, y + size * 0.14, size * 0.77);
        disc(ctx, "#fff9ee", x + size * 3.2, y + size * 0.3, size * 0.45);
    }

    function background() {
        var image = document.createElement("canvas");
        image.width = W;
        image.height = 95;
        var ctx = image.getContext("2d");
        var fade = ctx.createLinearGradient(0, 0, 0, 94);
        fade.addColorStop(0, "#88c8e3");
        fade.addColorStop(1, "#e1f4ec");
        box(ctx, fade, 0, 0, W, 95);
        disc(ctx, "#fff1af", 388, 30, 18);
        cloud(ctx, 37, 26, 10);
        cloud(ctx, 163, 46, 8);
        cloud(ctx, 267, 20, 7);
        cloud(ctx, 422, 43, 8);
        polygon(ctx, "#83b4a1", [0, 80, 55, 59, 91, 64, 128, 52, 200, 80, 247, 66, 302, 70, 355, 51, 403, 66, 480, 59, 480, 95, 0, 95]);
        polygon(ctx, "#94b87b", [0, 81, 60, 75, 96, 81, 150, 70, 204, 83, 281, 77, 345, 80, 426, 72, 480, 78, 480, 95, 0, 95]);
        return image;
    }

    function newRace() {
        return {
            mode: "ready",
            distance: 0,
            speed: 0,
            lane: 0,
            steering: 0,
            countdown: 2.5,
            boost: 0,
            boosts: 0,
            slow: 0,
            grace: 0,
            elapsed: 0,
            finishedAt: null,
            collected: {},
            rivals: [
                { distance: 15, pace: 40.9, lane: -0.62, paint: 1, finishedAt: null },
                { distance: 23, pace: 39.9, lane: 0.62, paint: 2, finishedAt: null },
                { distance: 38, pace: 39.2, lane: 0, paint: 3, finishedAt: null }
            ]
        };
    }

    function bend(at) {
        var angle = at * 2 * Math.PI / LAP;
        return Math.sin(angle * 2) * 55 + Math.sin(angle * 3 + 0.45) * 25;
    }

    function project(ahead) {
        var near = 1 - ahead / VIEW;
        var scale = near * near;
        return {
            y: 83 + 175 * scale,
            x: W / 2 + (bend(race.distance + ahead) - bend(race.distance)) * (ahead / VIEW) * 1.65,
            half: 13 + 190 * scale,
            scale: 0.055 + scale
        };
    }

    function strip(color, near, far, left, right) {
        polygon(scene, color, [
            far.x + left * far.half, far.y,
            far.x + right * far.half, far.y,
            near.x + right * near.half, near.y + 0.65,
            near.x + left * near.half, near.y + 0.65
        ]);
    }

    function road() {
        var world = race.distance;
        var first = Math.floor(world / ROAD_STEP);
        var last = Math.floor((world + VIEW) / ROAD_STEP);
        var far = project(VIEW);
        for (var segment = last; segment >= first; segment--) {
            var near = project(Math.max(0, segment * ROAD_STEP - world));
            var dark = segment % 4 < 2;
            box(scene, dark ? "#acd68c" : "#b9df97", 0, far.y, W, near.y - far.y + 0.65);
            strip(dark ? "#fff2d6" : "#ec896e", near, far, -1.08, 1.08);
            strip(dark ? "#68727b" : "#737d86", near, far, -1, 1);
            if (dark) {
                strip("#efecd3", near, far, -0.344, -0.316);
                strip("#efecd3", near, far, 0.316, 0.344);
            }
            far = near;
        }
        var distanceToLine = LAP - world % LAP;
        if (distanceToLine > 0 && distanceToLine < VIEW - 5) {
            var endNear = project(distanceToLine);
            var endFar = project(distanceToLine + 5);
            for (var square = 0; square < 10; square++) {
                strip(square % 2 ? "#213936" : "#fff8db", endNear, endFar, -1 + square * 0.2, -0.8 + square * 0.2);
            }
        }
    }

    function tree(x, y, size, fruit) {
        box(scene, "#89634b", x - size * 0.12, y - size * 0.9, size * 0.24, size * 0.9);
        disc(scene, "#387858", x - size * 0.34, y - size * 1.04, size * 0.57);
        disc(scene, "#37855d", x + size * 0.35, y - size * 1.02, size * 0.56);
        disc(scene, "#599f64", x, y - size * 1.44, size * 0.60);
        disc(scene, "#76b06b", x - size * 0.25, y - size * 1.37, size * 0.33);
        disc(scene, fruit, x + size * 0.22, y - size * 1.51, size * 0.145);
        disc(scene, fruit, x + size * 0.48, y - size * 0.96, size * 0.145);
    }

    function drawKart(x, y, size, paint, player) {
        var color = KARTS[paint];
        scene.save();
        scene.translate(x, y);
        scene.scale(size, size);
        box(scene, "#343b39", -19, -10, 38, 9);
        box(scene, "#202b32", -21, -19, 9, 17);
        box(scene, "#202b32", 12, -19, 9, 17);
        polygon(scene, color[1], [-19, -20, -12, -30, 12, -30, 19, -20, 18, -6, -18, -6]);
        polygon(scene, color[0], [-16, -24, -10, -31, 10, -31, 16, -24, 16, -13, -16, -13]);
        disc(scene, "#2a3837", 0, -31, 9);
        disc(scene, color[2], 0, -33, 7.5);
        box(scene, "#344b51", -5, -33, 10, 4);
        box(scene, color[2], -16, -22, 32, 4);
        box(scene, "#ffbd91", -13, -12, 6, 3);
        box(scene, "#ffbd91", 7, -12, 6, 3);
        if (player) {
            box(scene, "#f9f0cf", -4, -11, 8, 3);
        }
        if (player && race.boost > 0) {
            polygon(scene, "#fff3a0", [-10, -6, -1, -6, -7, 10, -9, 4]);
            polygon(scene, "#ffba62", [2, -6, 11, -6, 7, 11, 4, 4]);
        }
        scene.restore();
    }

    function bolt(x, y, size) {
        scene.save();
        scene.translate(x, y);
        scene.scale(size, size);
        disc(scene, "#9d691c", 0, -10, 13);
        disc(scene, "#ffd367", 0, -10, 11);
        polygon(scene, "#674b16", [1, -20, -7, -9, -1, -9, -3, 0, 7, -12, 1, -12]);
        scene.restore();
    }

    function pickupLane(lap, index) {
        var lane = PICKUPS[index][1];
        return (lap % 2 ? -lane : lane) * 0.62;
    }

    function traffic() {
        var objects = [];
        var firstTree = Math.ceil((race.distance + 4) / 18);
        var lastTree = Math.floor((race.distance + VIEW) / 18);
        var lap = Math.floor(race.distance / LAP);
        var index;

        for (index = firstTree; index <= lastTree; index++) {
            objects.push({
                type: "tree", ahead: index * 18 - race.distance,
                lane: (index % 2 ? -1 : 1) * (1.22 + 0.22 * (index % 3)),
                color: index % 4 < 2 ? "#de7451" : "#efb858"
            });
        }
        for (var loop = lap; loop <= lap + 1; loop++) {
            for (index = 0; index < PICKUPS.length; index++) {
                var ahead = loop * LAP + PICKUPS[index][0] - race.distance;
                if (loop < LAPS && ahead > 0 && ahead < VIEW && !race.collected[loop + ":" + index]) {
                    objects.push({ type: "bolt", ahead: ahead, lane: pickupLane(loop, index) });
                }
            }
        }
        for (index = 0; index < race.rivals.length; index++) {
            var rival = race.rivals[index];
            var gap = rival.distance - race.distance;
            if (gap > 0 && gap < VIEW && rival.distance < FINISH) {
                objects.push({ type: "kart", ahead: gap, lane: rival.lane, paint: rival.paint });
            }
        }
        objects.sort(function (a, b) { return b.ahead - a.ahead; });
        for (index = 0; index < objects.length; index++) {
            var item = objects[index];
            var spot = project(item.ahead);
            var x = spot.x + spot.half * item.lane;
            if (item.type === "tree") {
                tree(x, spot.y, spot.scale * 35, item.color);
            } else if (item.type === "bolt") {
                bolt(x, spot.y, spot.scale * 1.32);
            } else {
                drawKart(x, spot.y, spot.scale * 1.16, item.paint, false);
            }
        }
    }

    function render() {
        scene.drawImage(sky, 0, 0);
        road();
        traffic();
        var player = project(10);
        drawKart(player.x + player.half * race.steering, player.y, 1.26, 0, true);
        if (race.mode === "countdown") {
            box(scene, "#1b4038", 208, 87, 64, 58);
            scene.fillStyle = "#fff1bd";
            scene.font = "bold 40px Arial";
            scene.textAlign = "center";
            scene.fillText(String(Math.ceil(race.countdown)), W / 2, 130);
        }
    }

    function position() {
        var rank = 0;
        for (var index = 0; index < race.rivals.length; index++) {
            var rival = race.rivals[index];
            var ahead = race.finishedAt === null
                ? rival.distance > race.distance
                : rival.finishedAt !== null && rival.finishedAt <= race.finishedAt;
            if (ahead) {
                rank++;
            }
        }
        return rank;
    }

    function labels() {
        var lap = Math.min(LAPS, 1 + Math.floor(race.distance / LAP));
        var current = "Lap " + lap + " / " + LAPS;
        var rank = PLACE[position()] + " / 4";
        var boost = (race.boost > 0 ? "Boost! " : "Boosts ") + race.boosts;
        if (lapLabel.innerHTML !== current) { lapLabel.innerHTML = current; }
        if (placeLabel.innerHTML !== rank) { placeLabel.innerHTML = rank; }
        if (boostLabel.innerHTML !== boost) { boostLabel.innerHTML = boost; }
    }

    function pickUp(before, after) {
        var lap = Math.floor(after / LAP);
        for (var index = 0; index < PICKUPS.length; index++) {
            var at = lap * LAP + PICKUPS[index][0];
            var key = lap + ":" + index;
            if (at >= before - 4 && at <= after + 4 && !race.collected[key] &&
                    Math.abs(race.steering - pickupLane(lap, index)) < 0.29) {
                race.collected[key] = true;
                race.boost = 2.6;
                race.boosts++;
            }
        }
    }

    function raceStep(dt) {
        var before = race.distance;
        var elapsedBefore = race.elapsed;
        var goal = race.boost > 0 ? 59 : race.slow > 0 ? 26 : 40.5;
        race.speed += (goal - race.speed) * Math.min(1, dt * 3.1);
        race.distance += race.speed * dt;
        race.elapsed += dt;
        race.boost = Math.max(0, race.boost - dt);
        race.slow = Math.max(0, race.slow - dt);
        race.grace = Math.max(0, race.grace - dt);

        for (var index = 0; index < race.rivals.length; index++) {
            var rival = race.rivals[index];
            if (rival.finishedAt !== null) {
                continue;
            }
            var pace = rival.pace + Math.sin(rival.distance / 58 + index) * 2.1;
            var previousDistance = rival.distance;
            rival.distance += pace * dt;
            if (rival.distance >= FINISH) {
                rival.finishedAt = elapsedBefore + (FINISH - previousDistance) / pace;
                rival.distance = FINISH;
            } else if (race.grace === 0 &&
                    Math.abs(rival.distance - race.distance) < 5 &&
                    Math.abs(rival.lane - race.steering) < 0.33) {
                race.slow = 0.55;
                race.grace = 1.6;
            }
        }
        if (race.distance < FINISH) {
            pickUp(before, race.distance);
        } else {
            race.finishedAt = elapsedBefore + (FINISH - before) / race.speed;
            race.distance = FINISH;
            race.mode = "finished";
            stopClock();
            controls.style.display = "none";
            showPanel("Race complete! You placed " + PLACE[position()] + ".", "Race again");
            start.focus();
        }
    }

    function step() {
        var now = new Date().getTime();
        var dt = Math.min(0.11, Math.max(0, (now - previousTime) / 1000));
        previousTime = now;
        race.steering += (LANES[race.lane + 1] - race.steering) * Math.min(1, dt * 8);
        if (race.mode === "countdown") {
            race.countdown -= dt;
            if (race.countdown <= 0) {
                race.mode = "racing";
            }
        } else if (race.mode === "racing") {
            raceStep(dt);
        }
        labels();
        render();
    }

    function clock() {
        previousTime = new Date().getTime();
        timer = window.setInterval(step, 40);
    }

    function stopClock() {
        window.clearInterval(timer);
        timer = null;
    }

    function showPanel(text, action) {
        message.innerHTML = text;
        start.innerHTML = action;
        start.style.display = "inline-block";
        overlay.style.display = "block";
    }

    function selectLane(lane) {
        if (lane !== race.lane) {
            steering[race.lane + 1].className = "steer";
            race.lane = lane;
        }
        steering[lane + 1].className = "steer active";
    }

    function laneLink(lane) {
        return function () {
            if (timer !== null) {
                selectLane(lane);
            }
            return false;
        };
    }

    function steerWithPointer(event) {
        if (timer === null) {
            return;
        }
        var bounds = canvas.getBoundingClientRect();
        var x = ((event || window.event).clientX - bounds.left) / (bounds.right - bounds.left);
        selectLane(x < 0.34 ? -1 : x > 0.66 ? 1 : 0);
    }

    function play() {
        if (race.mode === "paused") {
            race.mode = race.countdown > 0 ? "countdown" : "racing";
        } else {
            steering[race.lane + 1].className = "steer";
            race = newRace();
            race.mode = "countdown";
            selectLane(0);
        }
        overlay.style.display = "none";
        controls.style.display = "block";
        pause.style.visibility = "visible";
        clock();
        step();
        return false;
    }

    start.onclick = play;
    pause.onclick = function () {
        if (timer !== null) {
            stopClock();
            race.mode = "paused";
            pause.style.visibility = "hidden";
            showPanel("Race paused", "Resume");
            start.focus();
        }
        return false;
    };
    canvas.onmousemove = steerWithPointer;
    canvas.onclick = steerWithPointer;
    for (var index = 0; index < steering.length; index++) {
        steering[index].onclick = laneLink(index - 1);
    }
    document.onkeydown = function (event) {
        var key = (event || window.event).keyCode;
        if (timer !== null && (key === 37 || key === 39)) {
            selectLane(Math.max(-1, Math.min(1, race.lane + (key === 37 ? -1 : 1))));
            return false;
        }
    };

    race = newRace();
    sky = background();
    showPanel("Steer through bolts for a boost.", "Start race");
    render();
}());
