/* Keep the same link focused from the wait cue through the glow. */
(function () {
    "use strict";

    var GOAL = 5;
    var prompt = document.getElementById("glow-prompt");
    var count = document.getElementById("glow-count");
    var button = document.getElementById("glow-button");
    var bug = document.getElementById("glow-bug");
    var label = document.getElementById("glow-label");
    var litImage = new Image();
    var state = "ready";
    var lit = 0;
    litImage.src = "/art/firefly-lit.png";

    function show(next, message, action) {
        state = next;
        prompt.innerHTML = message;
        label.innerHTML = action;
        button.className = "glow-button " + next;
    }

    function updateCount() {
        count.innerHTML = lit + " / " + GOAL + " glows";
    }

    function wait(message) {
        bug.src = "/art/firefly.png";
        show("waiting", message, "Wait");
        window.setTimeout(function () {
            bug.src = litImage.src;
            show("lit", "The firefly is glowing!", "Tap now");
        }, 1700 + Math.floor(Math.random() * 1700));
    }

    button.onclick = function () {
        if (state === "waiting") {
            prompt.innerHTML = "Almost. Wait for the light.";
        } else if (state === "lit") {
            lit++;
            updateCount();
            if (lit === GOAL) {
                show("finished", "You caught all the glows!", "Play again");
            } else {
                wait("Nice! Wait for the next glow.");
            }
        } else {
            lit = 0;
            updateCount();
            wait("Wait for the firefly to light up.");
        }
        return false;
    };

    show("ready", "Wait for the firefly to light up. Then tap.", "Start");
    button.style.display = "block";
}());
